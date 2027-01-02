#!/usr/bin/env node
// Self-test + real-disk benchmark CLI for the Atlas library and sample prototype.
// Deterministic synthetic data only. All SQLite files live in a fresh temp dir.
//
//   node lab/library-test.mjs
//   node lab/library-test.mjs --sizes 10000,100000,1000000

import {
  LibraryError,
  backupLibrary,
  openLibrary,
  questionId,
  restoreLibrary,
} from './library.mjs';
import { sample } from './sample.mjs';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const DEFAULT_SIZES = [10000, 100000, 1000000];
const MIN_CUSTOM_SIZE = 512;
const MAIN_QUERY = '可重复审计';
const SHORT_QUERY = '稀缺';
const PAGE_LIMIT = 17;

const tracker = { passed: 0, failed: 0, groups: {} };

function check(condition, message, group) {
  if (!tracker.groups[group]) tracker.groups[group] = { passed: 0, failed: 0 };
  if (condition) {
    tracker.passed += 1;
    tracker.groups[group].passed += 1;
    return;
  }
  tracker.failed += 1;
  tracker.groups[group].failed += 1;
  throw new Error(`ASSERT [${group}] ${message}`);
}

function groupSnapshot() {
  const groups = {};
  for (const [name, counts] of Object.entries(tracker.groups)) {
    groups[name] = { passed: counts.passed, failed: counts.failed, total: counts.passed + counts.failed };
  }
  return { passed: tracker.passed, failed: tracker.failed, total: tracker.passed + tracker.failed, groups };
}

function cloneGroupSnapshot(before, after) {
  return { passed: after.passed - before.passed, failed: after.failed - before.failed };
}

function round(value, digits = 3) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function expectLibraryError(fn, code, message, group, verify) {
  let caught = null;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  check(caught instanceof LibraryError && caught.code === code, `${message} (got ${caught?.code ?? caught})`, group);
  if (verify) check(Boolean(verify(caught)), `${message}: error details did not match`, group);
  return caught;
}

async function rejectionOf(promise) {
  try {
    await promise;
    return null;
  } catch (error) {
    return error;
  }
}

async function expectLibraryRejection(promise, code, message, group, verify) {
  const caught = await rejectionOf(promise);
  check(caught instanceof LibraryError && caught.code === code, `${message} (got ${caught?.code ?? caught})`, group);
  if (verify) check(Boolean(verify(caught)), `${message}: error details did not match`, group);
  return caught;
}

// ---------- Deterministic synthetic academic corpus ----------

const SYNTH_SOURCES = ['科学哲学', '数字史学', '认知科学', '规范伦理学', '知识社会学', '计算语言学'];
const SYNTH_TITLES = [
  '观测误差并存时，重复实验何时足以支持因果解释？',
  '版本彼此冲突时，应如何区分作者意图与传抄偏差？',
  '模型在分布外失效时，何种解释才算可反驳？',
  '福利参数不稳定时，政策还能依据哪些程序约束？',
  '田野参与改变社区表达时，反思记录应写到哪一步？',
  '机器证明依赖计算程序时，数学共同体需要哪些证书？',
  '长篇生成论证进入评议前，应满足哪些检验条件？',
  '跨学科术语看似相同时，怎样建立可追溯的转译？',
  '追踪数据出现样本流失时，如何公开因果识别边界？',
  '区域气候预测存在分歧时，稳健决策如何组合情景？',
  '档案沉默与幸存偏差并存时，反事实推测如何标明强度？',
  '实验只在特定材料下成立时，预注册应细化到哪一层？',
];
const SYNTH_TOPICS = [
  '概念界定', '证据层级', '反例边界', '程序约束', '反思记录',
  '机器验证', '引用责任', '术语转译', '敏感性分析', '稳健决策',
];

function syntheticRecord(index) {
  const number = index + 1;
  const source = `合成·问路学术问题样库·${SYNTH_SOURCES[index % SYNTH_SOURCES.length]}`;
  const sourceId = `synthetic/question/${String(number).padStart(7, '0')}`;
  const title = `【合成 ${number}】${SYNTH_TITLES[index % SYNTH_TITLES.length]}（专题 ${index % 12}）`;
  let body =
    `合成题面：围绕“${SYNTH_TOPICS[index % SYNTH_TOPICS.length]}”比较概念边界、证据类型与反例条件；` +
    `记录组 ${index % 97}。`;
  if (index % 16 === 0) body += '本题关注可重复审计与公开证据链。';
  if (index % 97 === 0) body += '本题讨论证据稀缺时的判断规则。';
  return { source, sourceId, title, body };
}

function syntheticId(index) {
  const record = syntheticRecord(index);
  return questionId(record.source, record.sourceId);
}

function* syntheticRecords(n) {
  for (let index = 0; index < n; index += 1) yield syntheticRecord(index);
}

function* syntheticEdges(n) {
  // Deterministic binary tree: root has two children; every other node has one parent.
  for (let index = 1; index < n; index += 1) {
    yield {
      from: syntheticId(Math.floor((index - 1) / 2)),
      to: syntheticId(index),
      relation: 'extends',
    };
  }
}

function sha256File(filePath) {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

// ---------- Sample module suite ----------

function validateSampleCase(n, shape) {
  const group = `sample.${n}.${shape}`;
  const started = performance.now();
  const { nodes, edges } = sample(n, shape);
  const buildMs = performance.now() - started;
  const validateStarted = performance.now();

  check(Array.isArray(nodes) && Array.isArray(edges), 'returns nodes and edges arrays', group);
  check(nodes.length === n, `nodes length is ${n}`, group);

  let fieldsOk = true;
  let idsUnique = true;
  let chineseLongTitles = true;
  let sourcesMarkedSynthetic = true;
  let bodiesOk = true;
  let coordinatesFinite = true;
  let originUsed = false;
  let shortestTitle = Infinity;
  let longestTitle = 0;
  const idSet = new Set();
  for (const node of nodes) {
    if (!node || typeof node !== 'object') fieldsOk = false;
    if (typeof node.id !== 'string' || !/^q-\d{6,}$/.test(node.id)) fieldsOk = false;
    if (idSet.has(node.id)) idsUnique = false;
    idSet.add(node.id);
    if (typeof node.title !== 'string' || typeof node.body !== 'string' || typeof node.source !== 'string') fieldsOk = false;
    if (!chineseLongTitles || typeof node.title !== 'string') {
      // Keep the first failure's flag false; later checks only update lengths for valid strings.
    } else {
      shortestTitle = Math.min(shortestTitle, node.title.length);
      longestTitle = Math.max(longestTitle, node.title.length);
      if (
        node.title.length < 48 || !/[\u4e00-\u9fff]/.test(node.title) ||
        !node.title.startsWith('【合成问题 ') || !node.title.endsWith('？')
      ) chineseLongTitles = false;
    }
    if (typeof node.source !== 'string' || !node.source.includes('合成')) sourcesMarkedSynthetic = false;
    if (typeof node.body !== 'string' || !node.body.includes('合成') || node.body.length < 20) bodiesOk = false;
    if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) coordinatesFinite = false;
    if (node.x === 0 && node.y === 0) originUsed = true;
  }
  check(fieldsOk, 'all required string fields exist with the specified types', group);
  check(idsUnique, 'node IDs are unique', group);
  check(chineseLongTitles, 'every title is a long Chinese synthetic question (>=48 chars)', group);
  check(sourcesMarkedSynthetic, 'every source carries the 合成 marker', group);
  check(bodiesOk, 'every body is non-empty Chinese prose marked 合成', group);
  check(coordinatesFinite && originUsed, 'all coordinates are finite and (0,0) is used as world origin', group);

  // Exact spacing proof: any pair with horizontal gap < 190 must have vertical gap >= 85.
  const byX = [...nodes].sort((a, b) => a.x - b.x || a.y - b.y);
  let spacingViolations = 0;
  let checkedCloseX = 0;
  let minDyCloseX = Infinity;
  for (let left = 0; left < byX.length; left += 1) {
    const a = byX[left];
    for (let right = left + 1; right < byX.length; right += 1) {
      const b = byX[right];
      const dx = b.x - a.x;
      if (dx >= 190) break;
      checkedCloseX += 1;
      const dy = Math.abs(b.y - a.y);
      minDyCloseX = Math.min(minDyCloseX, dy);
      if (dy < 85) spacingViolations += 1;
    }
  }
  const rows = new Map();
  for (const node of nodes) {
    if (!rows.has(node.y)) rows.set(node.y, []);
    rows.get(node.y).push(node.x);
  }
  let minDxSameRow = Infinity;
  for (const xs of rows.values()) {
    xs.sort((a, b) => a - b);
    for (let index = 1; index < xs.length; index += 1) minDxSameRow = Math.min(minDxSameRow, xs[index] - xs[index - 1]);
  }
  check(spacingViolations === 0, `all pairs keep >=190x85 spacing (violations=${spacingViolations})`, group);

  check(edges.length >= n - 1, 'edge count covers at least a spanning tree', group);
  const edgeIds = new Set();
  const pairKeys = new Set();
  const degree = new Array(n).fill(0);
  const indegree = new Array(n).fill(0);
  const parent = Array.from({ length: n }, (_, index) => index);
  const find = (value) => {
    let root = value;
    while (parent[root] !== root) root = parent[root];
    while (parent[value] !== value) {
      const next = parent[value];
      parent[value] = root;
      value = next;
    }
    return root;
  };
  let edgeFieldsOk = true;
  let endpointsOk = true;
  let noSelfLoops = true;
  let noDuplicatePairs = true;
  let cycles = 0;
  let hubLeavesOnly = true;
  for (const edge of edges) {
    if (
      !edge || !['id', 'from', 'to'].every((key) => typeof edge[key] === 'string' && edge[key].length > 0) ||
      edgeIds.has(edge.id)
    ) edgeFieldsOk = false;
    edgeIds.add(edge.id);
    if (typeof edge.from !== 'string' || typeof edge.to !== 'string') continue;
    const fromIndex = Number(edge.from.slice(2)) - 1;
    const toIndex = Number(edge.to.slice(2)) - 1;
    if (!idSet.has(edge.from) || !idSet.has(edge.to)) {
      endpointsOk = false;
      continue;
    }
    if (fromIndex === toIndex) noSelfLoops = false;
    const key = fromIndex < toIndex ? `${fromIndex}:${toIndex}` : `${toIndex}:${fromIndex}`;
    if (pairKeys.has(key)) noDuplicatePairs = false;
    pairKeys.add(key);
    degree[fromIndex] += 1;
    degree[toIndex] += 1;
    indegree[toIndex] += 1;
    if (shape === 'hub' && fromIndex !== 0 && toIndex !== 0) hubLeavesOnly = false;
    const rootFrom = find(fromIndex);
    const rootTo = find(toIndex);
    if (rootFrom === rootTo) cycles += 1;
    else parent[rootFrom] = rootTo;
  }
  check(edgeFieldsOk, 'edge IDs are unique non-empty strings', group);
  check(endpointsOk && noSelfLoops, 'every edge references existing nodes without self-loops', group);
  check(noDuplicatePairs, 'no duplicate undirected edges', group);
  const rootSet = new Set(Array.from({ length: n }, (_, index) => find(index)));
  check(rootSet.size === 1, 'graph is connected', group);

  if (shape === 'chain') {
    check(edges.length === n - 1 && cycles === 0, 'chain is acyclic with n-1 edges', group);
    check(Math.max(...degree) <= 2, 'chain maximum degree is at most 2', group);
    check(n === 1 || degree.filter((value) => value === 1).length === 2, 'chain has exactly two endpoints', group);
  } else if (shape === 'tree') {
    check(edges.length === n - 1 && cycles === 0, 'tree is acyclic with n-1 edges', group);
    check(indegree[0] === 0 && indegree.slice(1).every((value) => value === 1), 'tree is rooted and directed parent-to-child', group);
  } else if (shape === 'hub') {
    check(edges.length === n - 1 && cycles === 0 && hubLeavesOnly, 'hub is a star with n-1 edges', group);
    check(degree[0] === n - 1 && degree.slice(1).every((value) => value === 1), 'hub center touches every leaf directly', group);
  } else {
    check(edges.length > n - 1 && cycles > 0, 'mesh has cycles beyond a spanning tree', group);
    check(degree.every((value) => value >= 1 && value <= 4), 'mesh is a bounded-degree two-dimensional lattice', group);
  }

  return {
    n,
    shape,
    nodes: nodes.length,
    edges: edges.length,
    buildMs: round(buildMs),
    validationMs: round(performance.now() - validateStarted),
    titleChars: { min: shortestTitle, max: longestTitle },
    spacing: {
      violations: spacingViolations,
      checkedPairsWithDxLt190: checkedCloseX,
      minDyWhenDxLt190: Number.isFinite(minDyCloseX) ? minDyCloseX : null,
      minDxOnSameRow: Number.isFinite(minDxSameRow) ? minDxSameRow : null,
    },
    topology: { connected: true, cycles },
  };
}

function runSampleSuite() {
  const started = performance.now();
  const cases = [];
  const tooFew = expectRangeError(() => sample(0), 'sample(0)');
  const fractional = expectRangeError(() => sample(1.5), 'sample(1.5)');
  const badShape = expectRangeError(() => sample(18, 'ring'), "sample(18, 'ring')");
  check(tooFew && fractional && badShape, 'invalid n and shape throw RangeError', 'sample.inputs');
  const defaultShape = JSON.stringify(sample(18)) === JSON.stringify(sample(18, 'tree'));
  check(defaultShape, 'default shape is tree', 'sample.inputs');
  check(sample(1, 'tree').nodes.length === 1 && sample(1, 'tree').edges.length === 0, 'n=1 tree is a single node', 'sample.inputs');

  const source = fs.readFileSync(new URL('./sample.mjs', import.meta.url), 'utf8');
  check(!/\bnode:/.test(source) && !/\b(?:import|require)\s*\(?\s*['"]/.test(source), 'sample module has no imports or Node built-ins', 'sample.module');
  check(!/\b(?:process|Buffer|fetch|setTimeout|document|window)\b/.test(source), 'sample module uses no host or Node globals', 'sample.module');

  for (const n of [18, 300, 1000, 10000]) {
    for (const shape of ['tree', 'chain', 'hub', 'mesh']) {
      cases.push(validateSampleCase(n, shape));
    }
  }
  return { cases, elapsedMs: round(performance.now() - started) };
}

function expectRangeError(fn, label) {
  try {
    fn();
    return false;
  } catch (error) {
    return error instanceof RangeError && label.length > 0;
  }
}

// ---------- Cross-library identity and recovery ----------

function runIdentityCheck(tempRoot, timings) {
  const group = 'identity.cross-library';
  const started = performance.now();
  const dir = path.join(tempRoot, 'identity');
  fs.mkdirSync(dir, { recursive: true });
  const left = openLibrary(path.join(dir, 'left.db'));
  const right = openLibrary(path.join(dir, 'right.db'));
  try {
    const count = 12;
    const records = Array.from({ length: count }, (_, index) => syntheticRecord(index + 20));
    const leftIngest = left.ingest(records, { batchSize: 5 });
    const rightIngest = right.ingest([...records].reverse(), { batchSize: 4 });
    check(leftIngest.inserted === count && rightIngest.inserted === count, 'both independent libraries insert the same source set', group);
    check(left.libraryId !== right.libraryId && left.epoch !== right.epoch, 'independent libraries have distinct identity and epoch', group);
    check(left.version === right.version, 'independent libraries can have equal numeric versions', group);

    const ids = records.map((record) => questionId(record.source, record.sourceId));
    check(new Set(ids).size === count, 'source namespace + record ID maps to unique public IDs', group);
    let orderIndependent = true;
    for (let index = 0; index < count; index += 1) {
      const a = left.get(ids[index]);
      const b = right.get(ids[index]);
      if (!a || !b || a.id !== b.id || a.sourceId !== records[index].sourceId || b.title !== records[index].title) {
        orderIndependent = false;
      }
    }
    check(orderIndependent, 'same logical source record has the same ID in both libraries despite ingest order', group);

    const leftSearchCursor = left.search('合成', { limit: 1 }).nextCursor;
    check(typeof leftSearchCursor === 'string', 'search emits a cursor for a non-final page', group);
    expectLibraryError(
      () => right.search('合成', { cursor: leftSearchCursor }),
      'CURSOR_LIBRARY_MISMATCH',
      'cursor cannot cross to another independent library even at the same numeric version',
      group,
    );
    const leftChanges = left.changes({ since: left.version });
    expectLibraryError(
      () => right.changes({ cursor: leftChanges.nextCursor }),
      'CURSOR_LIBRARY_MISMATCH',
      'incremental cursor is also bound to its library',
      group,
    );

    const changed = { ...records[1], title: `${records[1].title}（甲库修订）` };
    const updated = left.upsert(changed);
    check(updated.id === ids[1] && updated.status === 'updated' && updated.revision === 2, 'updating content keeps source-derived ID and increments revision', group);
    check(right.get(ids[1]).title === records[1].title && right.get(ids[1]).revision === 1, 'update in one library does not mutate the other', group);
    check(updated.hash !== right.get(ids[1]).contentHash, 'divergent copies keep distinct content hashes under the same ID', group);

    const removed = left.remove(ids[2]);
    const reinserted = left.upsert(records[2]);
    check(removed.removed && reinserted.status === 'inserted' && reinserted.id === ids[2], 'delete then reinsert restores the same cross-library identity', group);
    expectLibraryError(
      () => left.upsert({ ...records[3], id: 'q_not_the_source_identity' }),
      'IDENTITY_MISMATCH',
      'caller cannot override deterministic identity',
      group,
    );

    return {
      recordsPerLibrary: count,
      libraryIdsDistinct: true,
      sameNumericVersion: true,
      stableIdsAcrossOrder: true,
      foreignSearchCursorRejected: true,
      foreignChangesCursorRejected: true,
    };
  } finally {
    left.close();
    right.close();
    timings.identityMs = round(performance.now() - started);
  }
}

async function runRecoveryCheck(tempRoot, timings) {
  const group = 'recovery.backup-restore';
  const started = performance.now();
  const dir = path.join(tempRoot, 'recovery');
  fs.mkdirSync(dir, { recursive: true });
  const activePath = path.join(dir, 'active.db');
  const backupPath = path.join(dir, 'backup.db');
  let active = openLibrary(activePath);
  let recovered = null;
  try {
    const count = 8;
    const records = Array.from({ length: count }, (_, index) => syntheticRecord(index));
    const ids = records.map((record) => questionId(record.source, record.sourceId));
    const ingest = active.ingest(records, { batchSize: 3 });
    check(ingest.inserted === count && active.version === count, 'seed library with synthetic questions', group);
    const graph = active.addEdges(syntheticEdges(count));
    check(graph.added === count - 1, 'seed library with synthetic edges', group);
    const backupVersion = active.version;
    const originalLibraryId = active.libraryId;
    const originalEpoch = active.epoch;

    const page = active.search('合成', { limit: 2 });
    check(page.page.total === count && page.page.hasMore && page.nextCursor, 'backup-version search cursor is available', group);
    const backupSearchCursor = page.nextCursor;
    const beforePoll = active.changes({ since: backupVersion });
    check(beforePoll.changes.length === 0 && beforePoll.nextCursor, 'change-feed cursor starts at backup version', group);

    const backupInfo = await active.backup(backupPath);
    check(
      backupInfo.version === backupVersion && backupInfo.questions === count &&
      backupInfo.edges === count - 1 && backupInfo.integrity === 'ok' && backupInfo.bytes > 0,
      'backup is self-contained, lossless, and passes integrity_check',
      group,
    );
    check(backupInfo.eclipse === undefined && backupInfo.epoch === originalEpoch, 'backup carries the source epoch', group);
    await expectLibraryRejection(
      active.backup(backupPath), 'TARGET_EXISTS', 'backup refuses to overwrite an existing target', group,
    );
    const backupFileHash = sha256File(backupPath);

    const lateUpdate = active.upsert({ ...records[0], body: `${records[0].body}【备份后修订】` });
    const lateRemove = active.remove(ids[1]);
    const lateInsert = active.upsert(syntheticRecord(8));
    check(lateUpdate.status === 'updated' && lateRemove.removed && lateInsert.status === 'inserted', 'mutate live library after backup', group);
    check(active.version === backupVersion + 3, 'live version advanced three steps past backup', group);
    const latePage = active.search('合成', { limit: 2 });
    check(Boolean(latePage.nextCursor), 'post-backup cursor exists for stale-cursor test', group);
    const postBackupSearchCursor = latePage.nextCursor;
    active.close();
    active = null;

    // Simulated loss of the synthetic active file. Only the temp copy is removed.
    fs.rmSync(activePath, { force: true });
    check(!fs.existsSync(activePath), 'simulated loss: active SQLite file is gone', group);
    recovered = await restoreLibrary(backupPath, activePath);
    const recoveredVersion = recovered.version;
    check(
      recoveredVersion === backupVersion && recovered.libraryId === originalLibraryId &&
      recovered.epoch !== originalEpoch,
      'restore preserves data version and library ID, rotates recovery epoch',
      group,
    );
    check(recovered.integrityCheck().join(',') === 'ok', 'restored database passes integrity_check', group);
    const recoveredStats = recovered.stats();
    check(recoveredStats.questions === count && recoveredStats.edges === count - 1 && recoveredStats.ftsRows === count, 'questions, edges and FTS index are recovered', group);
    check(recovered.get(ids[0]).body === records[0].body && recovered.get(ids[0]).revision === 1, 'post-backup update was rolled back by restore', group);
    check(recovered.get(ids[1]) !== null && recovered.get(syntheticId(8)) === null, 'post-backup delete and insert were rolled back by restore', group);
    check(sha256File(backupPath) === backupFileHash, 'restore leaves backup file byte-for-byte unchanged', group);

    expectLibraryError(
      () => recovered.search('合成', { cursor: backupSearchCursor }),
      'STALE_CURSOR',
      'cursor issued before restore is invalidated by the recovery epoch',
      group,
      (error) => error.details.reason === 'epoch' && error.details.currentEpoch === recovered.epoch,
    );
    expectLibraryError(
      () => recovered.search('合成', { cursor: postBackupSearchCursor }),
      'STALE_CURSOR',
      'cursor from post-backup live history is invalid after restore',
      group,
      (error) => error.details.reason === 'epoch',
    );
    const reset = recovered.changes({ cursor: beforePoll.nextCursor, limit: 10 });
    check(
      reset.resetRequired === true && reset.resetReason === 'epoch-changed' &&
      reset.changes.length === 0 && reset.nextCursor === null,
      'incremental poll after restore demands a full resync',
      group,
    );
    const future = recovered.changes({ since: recoveredVersion + 20, limit: 10 });
    check(future.resetRequired === true && future.resetReason === 'version-rollback', 'numeric future version also reports rollback', group);
    const full = recovered.changes({ since: 0, limit: 100 });
    check(!full.resetRequired && full.changes.length === backupVersion && full.nextSince === backupVersion, 'full change replay from restored log is available', group);

    const freshPage = recovered.search('合成', { limit: 2 });
    check(freshPage.epoch === recovered.epoch && freshPage.version === recoveredVersion && freshPage.items.length === 2 && freshPage.nextCursor, 'new search cursor is issued in the recovered epoch', group);
    const freshPage2 = recovered.search('合成', { cursor: freshPage.nextCursor });
    check(
      freshPage2.page.offset === 2 && freshPage2.items.length === 2 &&
      freshPage2.items.every((item) => !freshPage.items.some((first) => first.id === item.id)),
      'new cursor paginates normally after recovery',
      group,
    );
    const after = recovered.upsert(syntheticRecord(8));
    check(after.status === 'inserted' && recovered.version === recoveredVersion + 1, 'recovered library accepts new writes', group);
    expectLibraryError(
      () => recovered.search('合成', { cursor: freshPage.nextCursor }),
      'STALE_CURSOR',
      'normal version bump still invalidates recovered-epoch cursor',
      group,
      (error) => error.details.reason === 'version' && error.details.cursorVersion === recoveredVersion,
    );
    await expectLibraryRejection(
      restoreLibrary(backupPath, activePath), 'TARGET_EXISTS', 'restore refuses to overwrite an existing target', group,
    );

    const result = {
      backupVersion,
      recoveredVersion,
      postBackupLiveVersion: backupVersion + 3,
      libraryIdPreserved: true,
      epochRotated: true,
      backupHashUnchanged: true,
      questionsRecovered: recoveredStats.questions,
      edgesRecovered: recoveredStats.edges,
      oldSearchCursorsRejected: 2,
      incrementalResetRequired: true,
      newCursorWorks: true,
      normalWritesResume: true,
      backupBytes: backupInfo.bytes,
    };
    recovered.close();
    recovered = null;
    return result;
  } finally {
    if (active) active.close();
    if (recovered) recovered.close();
    timings.recoveryMs = round(performance.now() - started);
  }
}

// ---------- Real-disk benchmark ----------

function benchmarkSize(n, tempRoot) {
  const group = `library.${n}`;
  const before = { passed: tracker.passed, failed: tracker.failed };
  const benchStarted = performance.now();
  const timings = {};
  const filePath = path.join(tempRoot, `library-${n}.db`);
  let lib = openLibrary(filePath);
  try {
    let t = performance.now();
    const ingest = lib.ingest(syntheticRecords(n), { batchSize: 2000 });
    timings.ingestMs = round(performance.now() - t);
    check(ingest.inserted === n && ingest.updated === 0 && ingest.unchanged === 0, 'all synthetic questions inserted once', group);
    check(ingest.total === n && ingest.version === n && lib.version === n, 'all question inserts received consecutive versions', group);
    check(ingest.batches === Math.ceil(n / 2000), 'ingest committed the expected number of transactions', group);
    const ingestMs = timings.ingestMs;

    t = performance.now();
    lib.close();
    lib = null;
    timings.closeAfterIngestMs = round(performance.now() - t);
    check(fs.existsSync(filePath) && fs.statSync(filePath).size > 0, 'SQLite database exists on disk after close', group);

    t = performance.now();
    lib = openLibrary(filePath);
    const persisted = lib.stats();
    const integrity = lib.integrityCheck();
    timings.persistVerifyMs = round(performance.now() - t);
    timings.reopenMs = timings.persistVerifyMs;
    check(persisted.questions === n && persisted.ftsRows === n && persisted.changes === n, 'closed and reopened database retains questions, FTS rows, and change log', group);
    check(persisted.version === n && persisted.fileBytes > 0, 'reopened database retains version and non-empty file size', group);
    check(integrity.length === 1 && integrity[0] === 'ok', 'reopened database passes SQLite integrity_check', group);

    t = performance.now();
    const graph = lib.addEdges(syntheticEdges(n));
    timings.graphIngestMs = round(performance.now() - t);
    const versionAfterGraph = lib.version;
    check(graph.added === n - 1 && graph.skipped === 0 && versionAfterGraph === n + 1, 'binary-tree graph committed as one versioned bulk event', group);
    check(lib.stats().edges === n - 1, 'all graph edges are persisted', group);

    // Dual search engine: FTS5 character-phrase for 5 chars, LIKE fallback for 2 chars.
    const expectedMain = Math.ceil(n / 16);
    const expectedShort = Math.ceil(n / 97);
    const pagesToRead = Math.min(6, Math.ceil(expectedMain / PAGE_LIMIT));
    const pageTimes = [];
    const seenIds = new Set();
    let cursor = null;
    let firstPage = null;
    let lastPage = null;
    let firstNextCursor = null;
    for (let pageIndex = 0; pageIndex < pagesToRead; pageIndex += 1) {
      t = performance.now();
      const result = lib.search(MAIN_QUERY, cursor ? { cursor } : { limit: PAGE_LIMIT });
      pageTimes.push(performance.now() - t);
      if (pageIndex === 0) {
        firstPage = result;
        firstNextCursor = result.nextCursor;
      }
      lastPage = result;
      check(result.engine === 'fts5-unicode61-char', 'long Chinese query uses FTS5 character-phrase engine', group);
      check(result.page.total === expectedMain, `FTS total is deterministic at page ${pageIndex + 1}`, group);
      check(result.version === versionAfterGraph, 'every page is bound to the graph-committed snapshot version', group);
      check(result.page.limit === PAGE_LIMIT && result.page.offset === pageIndex * PAGE_LIMIT, 'cursor preserves page size and advances by offset', group);
      const expectedCount = Math.min(PAGE_LIMIT, expectedMain - pageIndex * PAGE_LIMIT);
      check(result.page.count === expectedCount, 'each page returns the expected number of items', group);
      check(result.page.hasMore === (expectedMain > pageIndex * PAGE_LIMIT + expectedCount), 'hasMore matches remaining result count', group);
      check((result.nextCursor !== null) === result.page.hasMore, 'nextCursor exists exactly when another page exists', group);
      let pageItemsOk = true;
      for (const item of result.items) {
        if (!item.id || !item.title.includes('合成') || !item.body.includes('可重复审计') || seenIds.has(item.id)) pageItemsOk = false;
        seenIds.add(item.id);
      }
      check(pageItemsOk, 'page items are complete, matching, and never repeat across pages', group);
      cursor = result.nextCursor;
      if (!cursor) break;
    }
    const itemsRead = seenIds.size;
    check(itemsRead === Math.min(pagesToRead * PAGE_LIMIT, expectedMain), 'pagination traversed the expected distinct rows', group);
    check(typeof firstNextCursor === 'string', 'first full page provides an invalidation-test cursor', group);
    timings.searchPaginationMs = round(pageTimes.reduce((sum, value) => sum + value, 0));

    t = performance.now();
    const shortPage = lib.search(SHORT_QUERY, { limit: 11 });
    timings.shortSearchMs = round(performance.now() - t);
    check(shortPage.engine === 'like' && shortPage.page.total === expectedShort, 'short Chinese query uses LIKE fallback with exact synthetic match count', group);
    check(shortPage.items.length === Math.min(11, expectedShort), 'LIKE fallback returns the expected first page', group);
    check(shortPage.items.every((item) => item.body.includes('稀缺')), 'LIKE fallback items contain the literal query', group);

    // Existing cursor must be rejected after any committed mutation.
    const staleCursor = lastPage.nextCursor ?? firstNextCursor;
    const updateIndex = 1;
    const updateRecord = { ...syntheticRecord(updateIndex), title: `${syntheticRecord(updateIndex).title}（修订）` };
    t = performance.now();
    const updated = lib.upsert(updateRecord);
    timings.cursorMutationMs = round(performance.now() - t);
    const versionAfterUpdate = lib.version;
    check(updated.status === 'updated' && updated.revision === 2 && versionAfterUpdate === versionAfterGraph + 1, 'changed question increments revision and library version', group);
    const stale = expectLibraryError(
      () => lib.search(MAIN_QUERY, { cursor: staleCursor }),
      'STALE_CURSOR',
      'old pagination cursor is rejected after version bump',
      group,
      (error) => error.details.reason === 'version' && error.details.cursorVersion === versionAfterGraph && error.details.currentVersion === versionAfterUpdate,
    );
    check(stale.details.reason === 'version', 'stale cursor reports version reason', group);
    const freshPaged = lib.search(MAIN_QUERY, { limit: PAGE_LIMIT });
    check(freshPaged.version === versionAfterUpdate && freshPaged.page.total === expectedMain, 'new query starts on the new snapshot', group);
    check(typeof freshPaged.nextCursor === 'string', 'fresh query issues a new cursor', group);
    expectLibraryError(
      () => lib.search(SHORT_QUERY, { cursor: freshPaged.nextCursor }),
      'CURSOR_MISMATCH',
      'cursor cannot be replayed with a different query',
      group,
    );
    expectLibraryError(
      () => lib.search(MAIN_QUERY, { cursor: freshPaged.nextCursor, limit: PAGE_LIMIT + 1 }),
      'CURSOR_MISMATCH',
      'cursor cannot silently change page size',
      group,
    );

    // BFS neighborhood over real persisted edges.
    const rootId = syntheticId(0);
    t = performance.now();
    const neighborhood = lib.neighborhood(rootId, { depth: 2, direction: 'both', limit: 50 });
    timings.neighborhoodMs = round(performance.now() - t);
    const neighborhoodNodeIds = new Set(neighborhood.nodes.map((node) => node.id));
    check(neighborhood.nodes.length === 7 && neighborhood.edges.length === 6, 'binary-tree neighborhood depth 2 has the expected 7 nodes and 6 edges', group);
    check(
      neighborhood.nodes[0].id === rootId && neighborhood.nodes[0].distance === 0 &&
      neighborhood.nodes.filter((node) => node.distance === 1).length === 2 &&
      neighborhood.nodes.filter((node) => node.distance === 2).length === 4,
      'neighborhood nodes carry correct BFS distances',
      group,
    );
    check(
      neighborhood.edges.every((edge) => neighborhoodNodeIds.has(edge.from) && neighborhoodNodeIds.has(edge.to)) &&
      neighborhood.truncated === false,
      'neighborhood edges are induced by the returned nodes and not truncated',
      group,
    );
    const incoming = lib.neighborhood(syntheticId(1), { depth: 1, direction: 'in', limit: 10 });
    check(incoming.nodes.length === 2 && incoming.edges.length === 1 && incoming.nodes.some((node) => node.id === rootId && node.distance === 1), 'direction=in follows only parent-to-child edges', group);
    const limited = lib.neighborhood(rootId, { depth: 1, direction: 'out', limit: 2 });
    check(limited.nodes.length === 2 && limited.edges.length === 1 && limited.truncated === true, 'neighborhood limit includes the center and reports truncation', group);
    expectLibraryError(
      () => lib.neighborhood(syntheticId(n + 10), { depth: 1 }),
      'QUESTION_NOT_FOUND',
      'missing neighborhood center is an explicit error',
      group,
    );

    // Batch fetch: 257 requests including duplicates and missing IDs, order preserved.
    const batchIds = [];
    for (let index = 0; index < 250; index += 1) batchIds.push(syntheticId(index % n));
    const missingA = syntheticId(n + 100);
    const missingB = syntheticId(n + 205);
    batchIds.push(missingA, syntheticId(1), syntheticId(2), missingB, syntheticId(1), syntheticId(n - 1), missingA);
    t = performance.now();
    const batch = lib.getMany(batchIds);
    timings.batchGetMs = round(performance.now() - t);
    check(batch.items.length === batchIds.length && batchIds.length === 257, 'batch get returns 257 aligned slots', group);
    check(batch.items.every((item, index) => (item === null ? index >= 250 : item.id === batchIds[index])), 'batch get preserves request order, duplicates, and missing slots', group);
    check(batch.missing.length === 2 && batch.missing[0] === missingA && batch.missing[1] === missingB, 'batch get reports unique missing IDs in first-seen order', group);
    check(batch.version === versionAfterUpdate && batch.items[0].id === syntheticId(0), 'batch get returns the expected snapshot and first item', group);

    // Poll-style incremental feed: cursor at tail, then update + delete + graph add.
    const tail = lib.changes({ since: versionAfterUpdate, limit: 10 });
    check(tail.changes.length === 0 && !tail.resetRequired && typeof tail.nextCursor === 'string', 'empty incremental poll returns a tail cursor', group);
    const incrementalUpdateRecord = { ...syntheticRecord(2), title: `${syntheticRecord(2).title}（增量修订）` };
    t = performance.now();
    const incrementalUpdate = lib.upsert(incrementalUpdateRecord);
    const incrementalDelete = lib.remove(syntheticId(3));
    const incrementalEdge = lib.addEdge({ from: syntheticId(4), to: syntheticId(5), relation: 'cross-check' });
    timings.incrementalMutationsMs = round(performance.now() - t);
    const versionAfterIncremental = versionAfterUpdate + 3;
    check(
      incrementalUpdate.version === versionAfterUpdate + 1 && incrementalDelete.version === versionAfterUpdate + 2 &&
      incrementalEdge.version === versionAfterIncremental && incrementalEdge.added === true,
      'three incremental mutations receive consecutive versions',
      group,
    );
    t = performance.now();
    const feed = lib.changes({ cursor: tail.nextCursor, limit: 10 });
    timings.incrementalFeedMs = round(performance.now() - t);
    check(!feed.resetRequired && feed.changes.length === 3 && feed.latestVersion === versionAfterIncremental, 'incremental cursor returns exactly the three new events', group);
    check(
      feed.changes[0].version === versionAfterUpdate + 1 && feed.changes[0].entity === 'question' &&
      feed.changes[0].op === 'upsert' && feed.changes[0].id === syntheticId(2) && feed.changes[0].revision === 2 &&
      feed.changes[0].sourceId === syntheticRecord(2).sourceId && typeof feed.changes[0].hash === 'string',
      'incremental update event carries identity and revision metadata',
      group,
    );
    check(
      feed.changes[1].version === versionAfterUpdate + 2 && feed.changes[1].entity === 'question' &&
      feed.changes[1].op === 'delete' && feed.changes[1].id === syntheticId(3) &&
      feed.changes[1].sourceId === syntheticRecord(3).sourceId,
      'incremental delete event carries source identity metadata',
      group,
    );
    check(
      feed.changes[2].version === versionAfterIncremental && feed.changes[2].entity === 'graph' &&
      feed.changes[2].op === 'upsert' && feed.changes[2].id === 'graph' && feed.changes[2].detail.edgesAdded === 1,
      'incremental graph event reports the edge addition',
      group,
    );
    check(feed.hasMore === false && feed.nextSince === versionAfterIncremental && typeof feed.nextCursor === 'string', 'incremental feed advances the polling cursor to the latest version', group);
    const idle = lib.changes({ cursor: feed.nextCursor, limit: 10 });
    check(idle.changes.length === 0 && !idle.resetRequired && idle.nextSince === versionAfterIncremental, 'second incremental poll is empty and idempotent', group);
    const future = lib.changes({ since: versionAfterIncremental + 100, limit: 10 });
    check(future.resetRequired === true && future.resetReason === 'version-rollback' && future.nextCursor === null, 'future numeric since reports rollback', group);

    const finalStats = lib.stats();
    check(finalStats.questions === n - 1 && finalStats.ftsRows === n - 1, 'final delete removed the question and its FTS row', group);
    check(finalStats.changes === finalStats.version && finalStats.version === versionAfterIncremental, 'change log is contiguous with the final version', group);

    timings.totalMs = round(performance.now() - benchStarted);
    lib.close();
    lib = null;
    const fileBytes = finalStats.fileBytes;
    const returned = {
      n,
      dataset: 'deterministic synthetic Chinese academic questions',
      timingsMs: timings,
      throughput: {
        questionsPerSecond: round(n / (timings.ingestMs / 1000), 1),
        edgesPerSecond: round((n - 1) / (timings.graphIngestMs / 1000), 1),
      },
      persisted: {
        fileBytes,
        reopened: true,
        sqliteIntegrity: integrity[0],
        questionsAfterIngest: persisted.questions,
        ftsRowsAfterIngest: persisted.ftsRows,
        edgesAfterGraphIngest: n - 1,
        changesAfterIngest: persisted.changes,
      },
      search: {
        ftsQuery: MAIN_QUERY,
        ftsEngine: 'fts5-unicode61-char',
        ftsTotal: expectedMain,
        pageLimit: PAGE_LIMIT,
        pagesRead: pageTimes.length,
        itemsRead,
        pageTimesMs: pageTimes.map((value) => round(value)),
        totalMs: timings.searchPaginationMs,
        likeQuery: SHORT_QUERY,
        likeEngine: 'like',
        likeTotal: expectedShort,
        likeMs: timings.shortSearchMs,
      },
      cursorInvalidation: {
        oldCursorRejected: stale.code,
        reason: stale.details.reason,
        versionBefore: versionAfterGraph,
        versionAfter: versionAfterUpdate,
        newCursorWorks: true,
        crossQueryRejected: 'CURSOR_MISMATCH',
        changedLimitRejected: 'CURSOR_MISMATCH',
      },
      neighborhood: {
        root: 'synthetic question 1',
        depth: 2,
        nodes: neighborhood.nodes.length,
        edges: neighborhood.edges.length,
        directionInNodes: incoming.nodes.length,
        limitTruncated: limited.truncated,
      },
      batchGet: {
        requested: batchIds.length,
        found: batch.items.filter(Boolean).length,
        missing: batch.missing.length,
        duplicatesPreserved: true,
      },
      incremental: {
        events: feed.changes.map((change) => ({ version: change.version, entity: change.entity, op: change.op })),
        resetRequired: false,
        idlePollEmpty: idle.changes.length === 0,
        futureSinceReset: future.resetReason,
      },
      final: {
        version: finalStats.version,
        questions: finalStats.questions,
        ftsRows: finalStats.ftsRows,
        edges: finalStats.edges,
        changes: finalStats.changes,
      },
      assertions: cloneGroupSnapshot(before, tracker),
    };
    fs.rmSync(filePath, { force: true });
    for (const suffix of ['-wal', '-shm', '-journal']) fs.rmSync(`${filePath}${suffix}`, { force: true });
    returned.persisted.removedAfterBenchmark = !fs.existsSync(filePath);
    return returned;
  } finally {
    if (lib) lib.close();
  }
}

// ---------- CLI ----------

function usage() {
  return [
    'Usage: node lab/library-test.mjs [--sizes 10000,100000,1000000]',
    '',
    'Runs deterministic synthetic tests in a fresh OS temp directory.',
    'Prints one JSON object with timings, persisted sizes, and assertions.',
    `Custom benchmark sizes must be integers from ${MIN_CUSTOM_SIZE} to 5000000.`,
    'No repository data, network, or external packages are used.',
  ].join('\n');
}

function parseArgs(argv) {
  let sizes = DEFAULT_SIZES;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') return { help: true, sizes };
    if (arg === '--sizes') {
      const raw = argv[index + 1];
      if (!raw) throw new Error('--sizes needs a comma-separated list');
      index += 1;
      const parsed = raw.split(',').map((part) => Number(part));
      if (
        parsed.length === 0 ||
        parsed.some((value) => !Number.isInteger(value) || value < MIN_CUSTOM_SIZE || value > 5000000)
      ) {
        throw new Error(`Each --sizes value must be an integer from ${MIN_CUSTOM_SIZE} to 5000000`);
      }
      sizes = [...new Set(parsed)];
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { help: false, sizes };
}

function removeTempRoot(dir) {
  const resolved = path.resolve(dir);
  const base = path.resolve(os.tmpdir());
  if (path.dirname(resolved) !== base || !path.basename(resolved).startsWith('atlas-library-test-')) {
    throw new Error(`Refusing to remove non-test path: ${resolved}`);
  }
  fs.rmSync(resolved, { recursive: true, force: true });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return { helpText: usage() };
  const totalStarted = performance.now();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-library-test-'));
  const timings = {};
  let result;
  let failure = null;
  try {
    let t = performance.now();
    const sampleSuite = runSampleSuite();
    timings.sampleSuiteMs = round(performance.now() - t);

    t = performance.now();
    const identity = runIdentityCheck(tempRoot, timings);
    timings.identityMs = timings.identityMs ?? round(performance.now() - t);

    t = performance.now();
    const recovery = await runRecoveryCheck(tempRoot, timings);
    timings.recoveryMs = timings.recoveryMs ?? round(performance.now() - t);

    const benchmarks = [];
    for (const n of args.sizes) benchmarks.push(benchmarkSize(n, tempRoot));
    timings.totalMs = round(performance.now() - totalStarted);
    result = {
      ok: true,
      kind: 'atlas-library-prototype-self-test',
      generatedAt: new Date().toISOString(),
      runtime: { node: process.version, platform: process.platform, dependencies: 'Node built-ins only' },
      data: 'synthetic academic records only',
      timingsMs: timings,
      assertions: groupSnapshot(),
      sample: {
        module: 'standalone browser ES module (no imports or host globals)',
        cases: sampleSuite.cases,
      },
      crossLibraryIdentity: identity,
      recovery,
      benchmarks,
      limitations: [
        'Prototype only: single-writer SQLite, no network service, authentication, or concurrent-write benchmark.',
        'Search: FTS5 unicode61 phrase over single letter/number code-point tokens (3+ tokens; punctuation/space ignored, case-insensitive), LIKE fallback for 0-2 tokens.',
        'Offsets paginate inside one immutable version; cursor tokens are opaque and not encrypted.',
        'Changes cover question events and one event per bulk graph mutation; cascaded edges are not individually logged.',
        'Restore requires a fresh target path and rotates the recovery epoch; old cursors intentionally require resync.',
        'Backup integrity is synchronous SQLite integrity_check; power-loss and crash injection are not tested.',
        'Sample coordinates are synthetic layout positions, not a readability or overlap test in a renderer.',
      ],
    };
    removeTempRoot(tempRoot);
    result.tempDirRemoved = !fs.existsSync(tempRoot);
  } catch (error) {
    failure = error;
  } finally {
    try {
      if (fs.existsSync(tempRoot)) removeTempRoot(tempRoot);
    } catch (cleanupError) {
      if (!failure) failure = cleanupError;
    }
  }
  if (failure) throw failure;
  return result;
}

try {
  const output = await main();
  if (output.helpText) {
    process.stdout.write(`${output.helpText}\n`);
  } else {
    process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
  }
} catch (error) {
  process.stderr.write(`${JSON.stringify({
    ok: false,
    error: { name: error?.name ?? 'Error', message: error?.message ?? String(error) },
    assertions: groupSnapshot(),
  }, null, 2)}\n`);
  process.exitCode = 1;
}
