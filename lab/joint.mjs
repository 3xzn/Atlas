#!/usr/bin/env node
// Dual-engine lab for ONE synthetic live v7 SQLite library.
// Writes go through DSH Inquiry's public memory API or Core 0.6's public service.
// No raw SQL writes, no real library path, no external packages.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

if (!process.argv[2]) throw Error('Pass a trusted DSH Inquiry checkout')
const upstream = resolve(process.argv[2])
const mod = (file) => import(pathToFileURL(join(upstream, file)))
const { acquire } = await mod('runtime.js')
const { openMemory, SCHEMA } = await mod('memory.js')
const { openLive } = await mod('runtime-core/compat/live.js')
const { openCore } = await mod('runtime-core/index.js')
const { feedbackProjection } = await mod('core-feedback.js')
const { openLibrary } = await mod('library.js')
const { collect } = await mod('examples/atlas/export.mjs')

const SESSION = 'synthetic-session'
const MESSAGE = 'synthetic-message'
const WRITER = 'atlas-joint-lab'
const CORE = '0.6'
const dir = mkdtempSync(join(tmpdir(), 'atlas-joint-'))
let handle = null,
  memory = null,
  live = null,
  store = null,
  api = null
const ctx = {}
let passed = 0,
  failed = false
const uncovered = []

const check = async (name, fn) => {
  await fn()
  passed++
  console.log(`PASS ${name}`)
}
const call = async (port, op, key, args) => {
  const cmd = { v: CORE, op, args }
  if (key !== undefined && key !== null) cmd.key = key
  const result = await port(cmd)
  if (!result.ok) throw Error(`${op} failed: ${result.error}`)
  return result.result
}
const oldGraph = () => memory.graph({ detail: 'full' })
const oldExport = () => {
  const reader = openLibrary(memory.dbPath, { snapshot: true })
  try {
    return { page: reader.graph({ detail: 'full' }), collected: collect(reader.graph, {}) }
  } finally {
    reader.close()
  }
}
const inspectDb = () => {
  const db = new DatabaseSync(memory.dbPath, { readOnly: true })
  try {
    return {
      userVersion: db.prepare('PRAGMA user_version').get().user_version,
      revisionRows: db.prepare('SELECT count(*) n FROM ic_revision').get().n,
      logRows: db.prepare('SELECT count(*) n FROM ic_log').get().n,
    }
  } finally {
    db.close()
  }
}
const readOnlyRows = (sql, ...args) => {
  const db = new DatabaseSync(memory.dbPath, { readOnly: true })
  try {
    return db.prepare(sql).all(...args)
  } finally {
    db.close()
  }
}
const readAll = (port) => call(port, 'read', null, { after: 0, through: null, limit: 100 })
const head = (port, target, axis) => call(port, 'head', null, { target, aspect: null, axis })

async function openEngines() {
  handle = await acquire({}, { homeDir: dir }, 'preset')
  memory = openMemory(handle.config)
  await handle.config.enterSession({ session: { header: { id: SESSION, agentPreset: 'inquiry' } } })
  live = openLive({ path: memory.dbPath, schema: SCHEMA })
  store = live.openStore({ projection: feedbackProjection })
  api = openCore({ owner: live.owner, space: live.space, store })
  ctx.providerTicket = await api.issue({
    actor: 'legacy.v6',
    role: 'provider',
    via: 'dsh',
    writer: WRITER,
    allowed: ['pin', 'read'],
  })
  ctx.provider = await api.connect(ctx.providerTicket)
  ctx.ownerTicket = await api.issue({
    actor: live.owner,
    role: 'owner',
    via: 'dsh',
    writer: WRITER,
    allowed: ['read', 'say', 'judge', 'amend', 'head'],
  })
  ctx.owner = await api.connect(ctx.ownerTicket)
}

async function closeEngines() {
  try {
    await api?.close()
  } catch {}
  try {
    store?.close?.()
  } catch {}
  try {
    live?.close()
  } catch {}
  try {
    memory?.close()
  } catch {}
  try {
    await handle?.release()
  } catch {}
  api = store = live = handle = memory = null
}

try {
  await openEngines()

  // 1. Old engine creates the synthetic v7 material. Core has not written yet.
  memory.saveSession(SESSION, { topic: '合成双引擎' })
  const q = memory.recordEvent({
    sessionId: SESSION,
    kind: 'question',
    question: '合成问题甲？',
    quote: '合成问题甲？',
    sourceKind: 'he_asked',
  })
  const a = memory.recordEvent({
    sessionId: SESSION,
    kind: 'answer',
    answerTo: q.id,
    result: '合成回答甲',
    messageId: MESSAGE,
  })
  memory.bindAnswerEventsToMessage(SESSION, MESSAGE, 0, [{ id: q.id, text: q.question }])
  const g1 = memory.recordGround({ content: '合成依据一', kind: 'reason', source: '合成旧库' })
  const l1 = memory.recordLine({
    questionId: q.id,
    answerEventId: a.id,
    connection: '合成连接一',
    result: '合成结果一',
    grounds: [{ id: g1.id }],
  })
  const baseline = inspectDb()
  assert.equal(baseline.userVersion, 7)
  assert.equal(baseline.logRows, 0)
  assert.ok(baseline.revisionRows > 0)

  await check('create: DSH question, answer, ground and line materialize in live v7', async () => {
    const graph = await oldGraph()
    assert.equal(graph.nodes.find((n) => n.id === q.id).label, '合成问题甲？')
    assert.equal(graph.nodes.find((n) => n.id === l1.id).status, 'proposed')
    assert.deepEqual(
      memory.lineGrounds(l1.id).map((g) => g.content),
      ['合成依据一'],
    )
    assert.deepEqual(oldExport().page, graph)
    assert.equal(readOnlyRows('SELECT dirty FROM ic_live WHERE singleton=1')[0].dirty, 1)
  })

  // 2. Core pins map to the old rows; pinning itself changes no old judgment.
  const catalog = handle.config.coreTrial.catalog(SESSION, MESSAGE)
  const lineRef = catalog.mapped.find((row) => row.kind === 'line' && row.id === l1.id)
  const messageRef = catalog.mapped.find((row) => row.kind === 'message' && row.id === MESSAGE)
  assert.ok(lineRef && messageRef)
  const linePin = await call(ctx.provider, 'pin', 'pin.initial.line', lineRef.reference)
  const messagePin = await call(ctx.provider, 'pin', 'pin.initial.message', messageRef.reference)
  await check('pin: Core pins target the old line and message without changing old judgments', async () => {
    assert.equal(linePin.op, 'pin')
    assert.equal(messagePin.op, 'pin')
    assert.equal(memory.read('line', l1.id).status, 'proposed')
    assert.equal(memory.boundFeedback(SESSION, MESSAGE).verdict, '')
    assert.deepEqual(inspectDb(), { ...baseline, logRows: 2 })
  })

  // 3. Core understand: yes -> no -> clear, mirrored by the real legacy bridge.
  const understandYes = await call(ctx.owner, 'judge', 'judge.understand.yes', {
    target: linePin.id,
    aspect: null,
    axis: 'understand',
    value: 'yes',
    prev: null,
  })
  assert.equal(memory.read('line', l1.id).status, 'confirmed')
  const understandNo = await call(ctx.owner, 'judge', 'judge.understand.no', {
    target: linePin.id,
    aspect: null,
    axis: 'understand',
    value: 'no',
    prev: understandYes.id,
  })
  assert.equal(memory.read('line', l1.id).status, 'rejected')
  const understandClear = await call(ctx.owner, 'judge', 'judge.understand.clear', {
    target: linePin.id,
    aspect: null,
    axis: 'understand',
    value: 'clear',
    prev: understandNo.id,
  })
  await check('understand: Core yes/no/clear mirrors old status and keeps feedback history', async () => {
    assert.equal(memory.read('line', l1.id).status, 'proposed')
    assert.deepEqual((await oldGraph()).nodes.find((n) => n.id === l1.id).status, 'proposed')
    assert.equal((await head(ctx.owner, linePin.id, 'understand')).id, understandClear.id)
    assert.equal((await head(ctx.owner, linePin.id, 'understand')).args.value, 'clear')
    assert.deepEqual(
      readOnlyRows('SELECT previous, status FROM line_feedback WHERE line_id=? ORDER BY seq', l1.id).map((row) => [
        row.previous,
        row.status,
      ]),
      [
        ['proposed', 'confirmed'],
        ['confirmed', 'rejected'],
        ['rejected', 'proposed'],
      ],
    )
  })

  // 4. Core endorse: yes -> no -> clear on the message.
  const endorseYes = await call(ctx.owner, 'judge', 'judge.endorse.yes', {
    target: messagePin.id,
    aspect: null,
    axis: 'endorse',
    value: 'yes',
    prev: null,
  })
  assert.equal(memory.boundFeedback(SESSION, MESSAGE).verdict, 'accepted')
  const endorseNo = await call(ctx.owner, 'judge', 'judge.endorse.no', {
    target: messagePin.id,
    aspect: null,
    axis: 'endorse',
    value: 'no',
    prev: endorseYes.id,
  })
  assert.equal(memory.boundFeedback(SESSION, MESSAGE).verdict, 'rejected')
  const endorseClear = await call(ctx.owner, 'judge', 'judge.endorse.clear', {
    target: messagePin.id,
    aspect: null,
    axis: 'endorse',
    value: 'clear',
    prev: endorseNo.id,
  })
  await check('endorse: Core yes/no/clear mirrors old verdict and clear removes the verdict row', async () => {
    assert.equal(memory.boundFeedback(SESSION, MESSAGE).verdict, '')
    assert.equal(readOnlyRows('SELECT count(*) n FROM message_feedback WHERE message_id=?', MESSAGE)[0].n, 0)
    assert.equal((await head(ctx.owner, messagePin.id, 'endorse')).id, endorseClear.id)
    assert.equal((await head(ctx.owner, messagePin.id, 'endorse')).args.value, 'clear')
  })

  // 5. DSH revisions: new ground + successor line, then question-level old queries.
  const g2 = memory.recordGround({ content: '合成补充依据二', kind: 'reason', source: '合成补据' })
  const l2 = memory.reviseLine({
    lineId: l1.id,
    connection: '合成连接一（修订）',
    result: '合成结果一（修订）',
    grounds: [{ id: g1.id }, { id: g2.id }],
  })
  await check('revise+grounds: old engine supersedes the line and attaches old plus new grounds', async () => {
    assert.equal(memory.read('line', l1.id).status, 'superseded')
    assert.equal(memory.read('line', l2.id).status, 'proposed')
    assert.deepEqual(
      memory.lineGrounds(l1.id).map((g) => g.id),
      [g1.id],
    )
    assert.deepEqual(
      memory.lineGrounds(l2.id).map((g) => g.id),
      [g1.id, g2.id],
    )
    const graph = await oldGraph()
    const edge = (from, to, kind) => graph.edges.some((e) => e.from === from && e.to === to && e.kind === kind)
    assert.ok(edge(l2.id, l1.id, 'supersedes'))
    assert.ok(edge(l2.id, g1.id, 'uses') && edge(l2.id, g2.id, 'uses'))
    assert.ok(memory.graph({ kind: 'line', query: '合成结果一（修订）' }).nodes.some((n) => n.id === l2.id))
    assert.ok(memory.trace({ query: '合成补充依据二' }).ids.includes(l2.id))
    const { page, collected } = oldExport()
    assert.deepEqual(page, graph)
    const qOut = collected.questions.find((item) => item.id === q.id)
    const newLine = qOut.lines.find((line) => line.id === l2.id)
    assert.deepEqual(newLine.grounds.map((g) => g.id).sort(), [g1.id, g2.id].sort())
    assert.ok(collected.grounds.some((g) => g.id === g2.id && g.text === '合成补充依据二'))
  })

  // 6. The obsolete line cannot be judged through its old pin. New line maps fresh.
  const nextCatalog = handle.config.coreTrial.catalog(SESSION, MESSAGE)
  const revisedRef = nextCatalog.mapped.find((row) => row.kind === 'line' && row.id === l2.id)
  assert.ok(revisedRef)
  assert.ok(nextCatalog.unresolved.some((row) => row.kind === 'line' && row.id === l1.id))
  const line2Pin = await call(ctx.provider, 'pin', 'pin.revised.line', revisedRef.reference)
  const line2Yes = await call(ctx.owner, 'judge', 'judge.revised.line.yes', {
    target: line2Pin.id,
    aspect: null,
    axis: 'understand',
    value: 'yes',
    prev: null,
  })
  assert.equal(memory.read('line', l2.id).status, 'confirmed')
  await check('revision: only the current line is addressable; old superseded pin is unresolved', async () => {
    const graph = await oldGraph()
    assert.equal(graph.nodes.find((n) => n.id === l1.id).status, 'superseded')
    assert.equal(graph.nodes.find((n) => n.id === l2.id).status, 'confirmed')
    assert.equal((await head(ctx.owner, line2Pin.id, 'understand')).id, line2Yes.id)
    assert.equal(memory.boundFeedback(SESSION, MESSAGE).verdict, '')
  })

  // 7. Failed DSH reviseLine rolls back its own transaction and journal trigger rows.
  await check('rollback: failed DSH line revision leaves graph and revision counts unchanged', async () => {
    const beforeGraph = JSON.stringify(await oldGraph())
    const beforeDb = inspectDb()
    assert.throws(
      () =>
        memory.reviseLine({
          lineId: l2.id,
          connection: '不应提交',
          result: '不应提交',
          grounds: [{ id: 'gnd-missing' }],
        }),
      /根据不存在|Unknown ground/,
    )
    assert.equal(memory.read('line', l2.id).status, 'confirmed')
    assert.equal(JSON.stringify(await oldGraph()), beforeGraph)
    assert.deepEqual(inspectDb(), beforeDb)
  })

  // 8. Cross-engine conflict: stale pin and a stale batch must change nothing.
  const stable = {
    graph: JSON.stringify(await oldGraph()),
    read: await readAll(ctx.owner),
    db: inspectDb(),
  }
  await check('conflict: judging through the superseded pin fails STALE with no writes', async () => {
    const reply = await ctx.owner({
      v: CORE,
      op: 'judge',
      key: 'conflict.superseded.pin',
      args: { target: linePin.id, aspect: null, axis: 'understand', value: 'yes', prev: understandClear.id },
    })
    assert.equal(reply.ok, false)
    assert.equal(reply.error, 'STALE')
    assert.deepEqual(await readAll(ctx.owner), stable.read)
    assert.equal(JSON.stringify(await oldGraph()), stable.graph)
    assert.deepEqual(inspectDb(), stable.db)
  })
  await check('rollback: Core batch with a fresh reason and stale judge rolls back together', async () => {
    await assert.rejects(
      api.batch(ctx.ownerTicket, [
        { v: CORE, op: 'say', key: 'rollback.reason', args: { kind: 'reason', text: '应整批回滚', links: [] } },
        {
          v: CORE,
          op: 'judge',
          key: 'rollback.stale.judge',
          args: { target: line2Pin.id, aspect: null, axis: 'understand', value: 'no', prev: null },
        },
      ]),
      (error) => error?.code === 'STALE' || error?.message === 'STALE',
    )
    assert.deepEqual(await readAll(ctx.owner), stable.read)
    assert.equal(JSON.stringify(await oldGraph()), stable.graph)
    assert.deepEqual(inspectDb(), stable.db)
    assert.equal(memory.read('line', l2.id).status, 'confirmed')
    assert.equal(memory.boundFeedback(SESSION, MESSAGE).verdict, '')
  })

  // 9. Snapshot, close every handle, reopen the SAME synthetic directory.
  const beforeReopen = {
    graph: await oldGraph(),
    exported: oldExport(),
    read: await readAll(ctx.owner),
    lineHead: await head(ctx.owner, line2Pin.id, 'understand'),
    endorseHead: await head(ctx.owner, messagePin.id, 'endorse'),
    trace: memory.trace({ query: '合成补充依据二' }),
    openQuestions: memory.openQuestions({ k: 20 }),
    db: inspectDb(),
    oldOwner: ctx.owner,
    oldOwnerTicket: ctx.ownerTicket,
  }
  beforeReopen.trace.ids = [...beforeReopen.trace.ids]
  beforeReopen.openQuestions.ids = [...beforeReopen.openQuestions.ids]
  await closeEngines()
  await openEngines()

  await check('reopen: old graph, public export, search and recall are identical', async () => {
    assert.deepEqual(await oldGraph(), beforeReopen.graph)
    assert.deepEqual(oldExport(), beforeReopen.exported)
    assert.deepEqual(memory.trace({ query: '合成补充依据二' }), beforeReopen.trace)
    assert.deepEqual(memory.openQuestions({ k: 20 }), beforeReopen.openQuestions)
    assert.equal(memory.read('line', l1.id).status, 'superseded')
    assert.equal(memory.read('line', l2.id).status, 'confirmed')
    assert.equal(memory.boundFeedback(SESSION, MESSAGE).verdict, '')
    assert.deepEqual(inspectDb(), beforeReopen.db)
  })

  await check('reopen: Core read/find/heads persist; old ticket is RESET and the next judge works', async () => {
    const reopenedLog = await readAll(ctx.owner)
    assert.deepEqual(reopenedLog, beforeReopen.read)
    const found = await api.find(ctx.ownerTicket, { writer: WRITER }, { after: 0, through: null, limit: 100 })
    assert.deepEqual(found.items, beforeReopen.read.items)
    assert.deepEqual(await head(ctx.owner, line2Pin.id, 'understand'), beforeReopen.lineHead)
    assert.deepEqual(await head(ctx.owner, messagePin.id, 'endorse'), beforeReopen.endorseHead)
    const dead = await beforeReopen.oldOwner({
      v: CORE,
      op: 'read',
      args: { after: 0, through: null, limit: 100 },
    })
    assert.equal(dead.ok, false)
    assert.equal(dead.error, 'RESET')
    const next = await call(ctx.owner, 'judge', 'judge.after.reopen.endorse.yes', {
      target: messagePin.id,
      aspect: null,
      axis: 'endorse',
      value: 'yes',
      prev: endorseClear.id,
    })
    assert.equal(memory.boundFeedback(SESSION, MESSAGE).verdict, 'accepted')
    const nextHead = await head(ctx.owner, messagePin.id, 'endorse')
    assert.equal(nextHead.id, next.id)
    assert.equal(nextHead.args.value, 'yes')
  })

  // 10. Probe unsupported directions. These are observations, never PASS results.
  const beforeCoreGapLog = await readAll(ctx.owner)
  assert.ok(!beforeCoreGapLog.items.some((event) => event.op === 'say' || event.op === 'amend'))
  uncovered.push(
    'Old engine -> Core: DSH question/answer/ground writes are materialized in old tables and ic_revision, not in Core say/amend events (observed: Core log contains only pins and judges).',
  )

  const beforeCoreGap = {
    graph: JSON.stringify(await oldGraph()),
    db: inspectDb(),
    revisionMax: Math.max(0, ...readOnlyRows('SELECT seq FROM ic_revision').map((row) => row.seq)),
  }
  const gapEvents = await api.batch(ctx.ownerTicket, [
    {
      v: CORE,
      op: 'say',
      key: 'gap.core.question',
      args: { kind: 'question', text: '仅 Core 新建的合成问题', links: [] },
    },
    {
      v: CORE,
      op: 'say',
      key: 'gap.core.replacement',
      args: { kind: 'question', text: '仅 Core 修订的合成问题', links: [] },
    },
    {
      v: CORE,
      op: 'amend',
      key: 'gap.core.amend',
      args: { original: { at: 0 }, prev: null, change: 'replace', replacement: { at: 1 } },
    },
    {
      v: CORE,
      op: 'say',
      key: 'gap.core.reason',
      args: { kind: 'reason', text: '仅 Core 新增的合成依据', links: [] },
    },
  ])
  assert.deepEqual(
    gapEvents.map((event) => event.op),
    ['say', 'say', 'amend', 'say'],
  )
  const afterCoreGap = await readAll(ctx.owner)
  assert.ok(afterCoreGap.items.some((event) => event.op === 'amend' && event.args.change === 'replace'))
  assert.ok(afterCoreGap.items.some((event) => event.op === 'say' && event.args.text === '仅 Core 新增的合成依据'))
  const afterCoreGapGraph = JSON.stringify(await oldGraph())
  const afterCoreGapDb = inspectDb()
  if (afterCoreGapGraph === beforeCoreGap.graph && afterCoreGapDb.revisionRows === beforeCoreGap.db.revisionRows) {
    uncovered.push(
      'Core -> old engine: Core say(question/attempt/reason) and amend are visible to Core read only; probe showed old graph and ic_revision unchanged.',
    )
  } else {
    uncovered.push(
      'Core -> old engine probe changed: Core-only writes now affect old graph or ic_revision; add consistency assertions before claiming coverage.',
    )
  }
  uncovered.push(
    'Atomic grounds+revision: DSH recordGround and reviseLine are separate public calls; reviseLine owns a transaction and cannot be wrapped in addTogether. Only reviseLine rollback is tested.',
  )
  uncovered.push(
    'Host admission, peer/agent permissions, revocation, multi-process races, lost receipts and real power loss are not exercised by this isolated two-handle lab.',
  )
} catch (error) {
  failed = true
  console.error('FAIL', error?.stack ?? error)
} finally {
  await closeEngines()
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 })
  } catch (error) {
    failed = true
    console.error('FAIL cleanup:', error?.message ?? error)
  }
}

console.log(`\nSUMMARY PASS=${passed} FAIL=${failed ? 1 : 0} UNCOVERED=${uncovered.length}`)
for (const item of uncovered) console.log(`UNCOVERED ${item}`)
if (failed) process.exitCode = 1
