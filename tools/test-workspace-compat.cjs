'use strict';
// Independent workspace-format compatibility check across two trusted builds.
// Usage: node tools/test-workspace-compat.cjs <path-to-old-0.14.0-worktree>
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { launch, htmlURL } = require('../test-browser.cjs');

const V7 = 'atlas-workspace/7', V8 = 'atlas-workspace/8', V9 = 'atlas-workspace/9';
const V7_KEYS = ['checksum', 'labels', 'marks', 'notes', 'presentation', 'schema', 'sources', 'threads', 'view'];
const SESSION = 'session-compat-old', PRESET = 'research-compat';
const TICKET = '01234567-89ab-cdef-0123-456789abcdef';
const COPIES = {
  note: '旧版署名便签 · 仅合成数据',
  mark: '旧版署名标记 · 仅合成数据',
  thread: '旧版署名连线 · 仅合成数据',
  local: '合成本地便签 · 保留',
};
const PEN_MARK = {
  id: 'mark-compat-pen', anchor: null, lost: null,
  revisions: [{
    by: 'local', at: 1700000000010, kind: 'pen', color: 'rose', x: 20, y: 30, w: 40, h: 25,
    points: [[0, 0], [0.25, 0.5], [0.5, 0.3], [0.75, 0.8], [1, 1]],
  }],
};

function sign(file) {
  const { checksum, ...payload } = file;
  return {
    ...payload,
    checksum: crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex'),
  };
}

function assertCamera(actual, expected, label) {
  for (const key of ['cx', 'cy', 'scale']) {
    assert.ok(Math.abs(actual[key] - expected[key]) < 1e-6, label + ': camera ' + key + ' drifted');
  }
}

// The trusted old tree is read-only. Its dist must already be the old 0.14.0 build.
function oldHtml() {
  const arg = process.argv[2];
  if (!arg) throw Error('Usage: node tools/test-workspace-compat.cjs <trusted-old-worktree>');
  const root = path.resolve(arg);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '0.14.0', 'old worktree must be Atlas 0.14.0');
  const file = path.join(root, 'dist', 'Atlas-自由画布.html');
  assert.ok(fs.statSync(file).isFile(), 'old worktree needs its built dist HTML');
  return pathToFileURL(file).href;
}

// Build the shared fixture inside the old page. D is the old build's synthetic demo data.
async function createOldBase(page) {
  const ids = await page.evaluate(() => D.personal.nodes.map(n => n.id));
  const result = await page.evaluate(async ({ ids, SESSION, PRESET, TICKET, COPIES }) => {
    const [a, b, c] = ids;
    const snap = map.snapshot();
    const at = id => ({ ...snap.locations.find(entry => entry[0] === id)[1] });
    const agent = text => ({ by: 'agent', session: SESSION, preset: PRESET, ticket: TICKET, at: 1700000000002, text });
    const notes = [
      {
        id: 'note-compat-local', x: 12.5, y: -8.25, anchor: a, lost: null,
        revisions: [
          { by: 'local', at: 1700000000001, text: COPIES.local },
          agent(COPIES.note),
        ],
      },
      {
        id: 'note-compat-text', kind: 'text', x: -30, y: 44, anchor: null, lost: null,
        revisions: [{ by: 'local', at: 1700000000003, text: '合成自由文字' }],
      },
    ];
    const marks = [
      {
        id: 'mark-compat-1', anchor: a, lost: null,
        revisions: [
          { by: 'local', at: 1700000000004, kind: 'highlight', color: 'amber', x: 10, y: 20, w: 30, h: 14 },
          {
            by: 'agent', session: SESSION, preset: PRESET, ticket: TICKET, at: 1700000000005,
            text: COPIES.mark, kind: 'circle', color: 'blue', x: -3, y: 4, w: 12, h: 8,
          },
        ],
      },
      {
        id: 'mark-compat-2', anchor: null, lost: null,
        revisions: [{ by: 'local', at: 1700000000006, kind: 'highlight', color: 'mint', x: 1.5, y: -2, w: 10, h: 4 }],
      },
    ];
    const threads = [{
      id: 'thread-compat-1', from: a, to: b, lost: [],
      revisions: [
        { by: 'local', at: 1700000000007, text: '合成本地连线' },
        {
          by: 'agent', session: SESSION, preset: PRESET, ticket: TICKET, at: 1700000000008,
          text: COPIES.thread,
        },
      ],
    }];
    const layout = {
      composition: {
        map: {
          camera: null, locations: snap.locations, pins: [a, b, c].map(id => [id, at(id)]),
          cardOffsets: [], stamps: [{ id: 'stamp-compat-1', name: '合成图章 · 保留', members: [a, b] }],
        },
        cards: [c], blocked: [], autoPreview: false,
        blocks: [
          { id: 'block-compat-1', name: '范围甲', ids: ids.slice(0, 5) },
          { id: 'block-compat-2', name: '范围乙', ids: ids.slice(5) },
        ],
        notes, marks, threads,
      },
    };
    const active = { dataset: 'personal', composing: true, expanded: false, layers: ['recorded', 'derived'], depth: 1 };
    const camera = { cx: 12.5, cy: -8.25, scale: 1.1 };
    const view = { focus: a, reading: false, camera };
    return await AtlasWorkspace.create(D, layout, active, camera, view);
  }, { ids, SESSION, PRESET, TICKET, COPIES });
  return result;
}

// Parse with the page's own D and return only workspace data (no runtime objects).
async function parseProjection(page, text) {
  return await page.evaluate(async text => {
    const parsed = await AtlasWorkspace.parse(text, D);
    const c = parsed.layouts.composition;
    return {
      active: parsed.active, view: parsed.view, count: parsed.count,
      layoutKeys: Object.keys(parsed.layouts).sort(),
      map: c.map, blocks: c.blocks, cards: c.cards, blocked: c.blocked, autoPreview: c.autoPreview,
      notes: c.notes, marks: c.marks, threads: c.threads,
    };
  }, text);
}

async function rejection(page, text) {
  return await page.evaluate(async text => {
    try { await AtlasWorkspace.parse(text, D); return null; }
    catch (error) { return String(error && error.message || error); }
  }, text);
}

async function captureState(page, { positions = true } = {}) {
  return await page.evaluate((positions) => ({
    privateSession, active: activePresentation(), focus: S.focus, reading: readingD,
    layout: JSON.stringify(privateLayouts),
    notes: JSON.stringify(notes), marks: JSON.stringify(marks), threads: JSON.stringify(threads),
    blocks: JSON.stringify(blocks), cards: JSON.stringify([...cards]), blocked: JSON.stringify([...blockedAuto]),
    ...(positions ? { snapshot: JSON.stringify(map.snapshot()) } : {}),
    camera: JSON.stringify(map.camera()),
    sources: JSON.stringify(Object.keys(D)), names: JSON.stringify(sourceNames),
    storage: JSON.stringify({ ...localStorage }), visible: visible.length,
    dialogOpen: document.getElementById('dialog').open,
    pending: pendingWorkspace ? 'pending' : null, importing,
  }), positions);
}

async function clearToast(page) {
  await page.evaluate(() => {
    if (typeof timer !== 'undefined') clearTimeout(timer);
    const toast = document.getElementById('toast');
    toast.hidden = true; toast.textContent = '';
  });
}

async function upload(page, name, text) {
  await page.locator('#local-file').setInputFiles({
    name, mimeType: 'application/json', buffer: Buffer.from(text),
  });
}

async function openTrustedWorkspace(page, text) {
  await upload(page, 'trusted-v7.atlas.json', text);
  const apply = page.locator('[data-act="apply-workspace"]');
  await apply.waitFor({ state: 'visible' });
  await apply.click();
  await page.waitForFunction(() => privateSession === true && !document.getElementById('dialog').open);
  await page.locator('#toast').filter({ hasText: '工作区已打开' }).waitFor({ state: 'visible' });
  return await captureState(page);
}

// Old builds must toast an import failure and leave every piece of current session state alone.
async function expectRejectedUpload(page, name, text, label, { positions = true } = {}) {
  await clearToast(page);
  const before = await captureState(page, { positions });
  await upload(page, name, text);
  await page.waitForFunction(() => {
    const toast = document.getElementById('toast');
    return !toast.hidden && toast.textContent.startsWith('未导入：');
  }, null, { timeout: 6000 });
  const message = (await page.locator('#toast').innerText()).trim();
  await page.waitForFunction(() => typeof importing === 'undefined' || importing === false);
  const after = await captureState(page, { positions });
  assert.equal(after.privateSession, before.privateSession, label + ': session mode changed');
  assert.equal(after.dialogOpen, false, label + ': must not offer to open the file');
  assert.equal(after.pending, null, label + ': pending workspace was staged');
  assert.deepEqual(after, before, label + ': existing session content changed');
  console.log('  rejected ' + label + ' -> ' + message);
  return message;
}

async function run(browser) {
  const oldUrl = oldHtml();
  const newUrl = htmlURL();
  const oldPage = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  const newPage = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  const pageErrors = [];
  for (const [label, page] of [['old', oldPage], ['new', newPage]]) {
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => pageErrors.push(label + ': ' + error.message));
  }
  try {
    await oldPage.goto(oldUrl);
    await newPage.goto(newUrl);
    await oldPage.locator('#compose').waitFor();
    await newPage.locator('#compose').waitFor();

    // Capability surface first: old knows only through v7; new knows v8/v9 as well.
    const oldAccepts = await oldPage.evaluate(() => [5, 6, 7, 8, 9].map(v => AtlasWorkspace.accepts('atlas-workspace/' + v)));
    const newAccepts = await newPage.evaluate(() => [5, 6, 7, 8, 9].map(v => AtlasWorkspace.accepts('atlas-workspace/' + v)));
    assert.deepEqual(oldAccepts, [true, true, true, false, false], 'old build must stop at v7');
    assert.deepEqual(newAccepts, [true, true, true, true, true], 'new build must accept v5 through v9');

    // 1. The old 0.14.0 build actually creates a v7 workspace from its synthetic demo data.
    const oldText = await createOldBase(oldPage);
    const oldFile = JSON.parse(oldText);
    assert.equal(oldFile.schema, V7);
    assert.deepEqual(Object.keys(oldFile).sort(), V7_KEYS);
    assert.equal(oldFile.sources.length, 0);
    for (const section of ['notes', 'marks', 'threads']) {
      assert.ok(Array.isArray(oldFile[section]) && oldFile[section].length > 0, 'fixture lacks ' + section);
    }
    assert.deepEqual(
      oldFile.notes.flatMap(n => n.revisions).filter(r => r.by === 'agent').map(r => r.text), [COPIES.note]);
    assert.deepEqual(
      oldFile.marks.flatMap(m => m.revisions).filter(r => r.by === 'agent').map(r => r.text), [COPIES.mark]);
    assert.deepEqual(
      oldFile.threads.flatMap(t => t.revisions).filter(r => r.by === 'agent').map(r => r.text), [COPIES.thread]);
    console.log('PASS old 0.14.0 creates v7 from synthetic data with signed note, mark and thread');

    // 2. New build reads that exact old v7 file: layout, labels and signed annotations are intact.
    const oldBase = await parseProjection(oldPage, oldText);
    const newBase = await parseProjection(newPage, oldText);
    assert.deepEqual(newBase, oldBase, 'new build changed the old v7 layout or annotations');
    assert.deepEqual(newBase.layoutKeys, ['composition']);
    assert.equal(newBase.active.composing, true);
    assert.equal(newBase.view.focus, oldFile.view.focus);
    assert.deepEqual(newBase.view.camera, { cx: 12.5, cy: -8.25, scale: 1.1 });
    assert.equal(newBase.map.locations.length, 18);
    assert.equal(newBase.map.pins.length, 3);
    assert.equal(newBase.map.stamps.length, 1);
    assert.equal(newBase.map.stamps[0].name, '合成图章 · 保留');
    assert.equal(newBase.cards.length, 1);
    assert.ok(newBase.blocks.length >= 2 && newBase.blocks.every(b => b.ids.length > 0));
    const signed = [
      ...newBase.notes.flatMap(n => n.revisions),
      ...newBase.marks.flatMap(m => m.revisions),
      ...newBase.threads.flatMap(t => t.revisions),
    ].filter(r => r.by === 'agent');
    assert.deepEqual(signed.map(r => r.text).sort(), Object.values(COPIES).filter(t => t.includes('署名')).sort());
    for (const revision of signed) {
      assert.equal(revision.session, SESSION);
      assert.equal(revision.preset, PRESET);
      assert.equal(revision.ticket, TICKET);
      assert.ok(Number.isSafeInteger(revision.at));
    }
    assert.ok(newBase.notes.some(n => n.revisions.some(r => r.by === 'local' && r.text === COPIES.local)));
    console.log('PASS new build reads old v7 with identical layout, stamps, blocks, camera and signed revisions');

    // 3. New build must keep writing v7 when no v8/v9 feature is used.
    const newSavedText = await newPage.evaluate(async oldText => {
      const parsed = await AtlasWorkspace.parse(oldText, D);
      return await AtlasWorkspace.create(D, structuredClone(parsed.layouts), parsed.active,
        parsed.view.camera, { ...parsed.view });
    }, oldText);
    const newSaved = JSON.parse(newSavedText);
    assert.equal(newSaved.schema, V7, 'plain re-save must stay v7');
    assert.deepEqual(Object.keys(newSaved).sort(), V7_KEYS, 'plain re-save added fields');
    assert.deepEqual(newSaved, oldFile, 'plain re-save differs from the old v7 document');
    assert.deepEqual(newSaved.notes, oldFile.notes);
    assert.deepEqual(newSaved.marks, oldFile.marks);
    assert.deepEqual(newSaved.threads, oldFile.threads);
    const oldReopened = await parseProjection(oldPage, newSavedText);
    assert.deepEqual(oldReopened, oldBase, 'old build cannot reopen the new build plain re-save');

    // Also open the new build's re-save in the old UI; this becomes the existing session to protect.
    await oldPage.reload();
    await oldPage.locator('#compose').waitFor();
    const opened = await openTrustedWorkspace(oldPage, newSavedText);
    assert.equal(opened.privateSession, true);
    const runtime = await oldPage.evaluate(() => ({
      active: activePresentation(), notes, marks, threads, blocks, cards: [...cards],
      camera: map.camera(), focus: S.focus, reading: readingD,
    }));
    assert.deepEqual(runtime.active, oldBase.active);
    assert.deepEqual(runtime.notes, oldBase.notes);
    assert.deepEqual(runtime.marks, oldBase.marks);
    assert.deepEqual(runtime.threads, oldBase.threads);
    assert.deepEqual(runtime.blocks, oldBase.blocks);
    assert.deepEqual(runtime.cards, oldBase.cards);
    assertCamera(runtime.camera, oldBase.view.camera, 'old UI after reopen');
    assert.equal(runtime.focus, oldBase.view.focus);
    assert.equal(runtime.reading, oldBase.view.reading);
    console.log('PASS plain re-save stays v7, matches the old document, and old UI reopens it');

    // 4. New build can write drawing (v8) and collapsed-note (v9) workspaces.
    const variants = await newPage.evaluate(async ({ oldText, PEN_MARK }) => {
      const parsed = await AtlasWorkspace.parse(oldText, D);
      const active = parsed.active, camera = parsed.view.camera, view = { ...parsed.view };
      const note = c => c.notes.find(n => n.id === 'note-compat-local');
      const make = async mutate => {
        const layout = structuredClone(parsed.layouts);
        mutate(layout.composition);
        return await AtlasWorkspace.create(D, layout, structuredClone(active), { ...camera }, { ...view });
      };
      return {
        size: await make(c => { note(c).size = { w: 320, h: 180 }; }),
        pen: await make(c => { c.marks.push(structuredClone(PEN_MARK)); }),
        collapsed: await make(c => { note(c).collapsed = true; }),
        combined: await make(c => {
          note(c).size = { w: 320, h: 180 }; note(c).collapsed = true;
          c.marks.push(structuredClone(PEN_MARK));
        }),
      };
    }, { oldText, PEN_MARK });
    const expectedSchemas = { size: V8, pen: V8, collapsed: V9, combined: V9 };
    for (const [key, schema] of Object.entries(expectedSchemas)) {
      const file = JSON.parse(variants[key]);
      assert.equal(file.schema, schema, key + ' wrote the wrong schema');
      assert.deepEqual(Object.keys(file).sort(), V7_KEYS, key + ' changed top-level fields');
      assert.equal(file.sources.length, 0);
    }
    for (const key of Object.keys(variants)) {
      assert.equal(await newPage.evaluate(schema => AtlasWorkspace.accepts(schema), expectedSchemas[key]), true);
      assert.equal(await oldPage.evaluate(schema => AtlasWorkspace.accepts(schema), expectedSchemas[key]), false);
      const actual = await parseProjection(newPage, variants[key]);
      const expected = structuredClone(newBase);
      const note = expected.notes.find(n => n.id === 'note-compat-local');
      if (key === 'size' || key === 'combined') note.size = { w: 320, h: 180 };
      if (key === 'pen' || key === 'combined') expected.marks.push(PEN_MARK);
      if (key === 'collapsed' || key === 'combined') note.collapsed = true;
      assert.deepEqual(actual, expected, 'new build did not preserve ' + key + ' workspace');
    }
    assert.equal(JSON.parse(variants.size).notes.find(n => n.id === 'note-compat-local').size.w, 320);
    console.log('PASS new build writes v8 size/pen and v9 collapsed, and rereads them exactly');

    // 5. Old build explicitly rejects every v8/v9 file and keeps the loaded session byte-for-byte stable.
    for (const [key, text] of Object.entries(variants)) {
      const message = await rejection(oldPage, text);
      assert.ok(message, 'old build silently accepted ' + expectedSchemas[key]);
      assert.match(message, /[\u4e00-\u9fff]/, 'old build rejection should be explicit');
      await expectRejectedUpload(oldPage, key + '.atlas.json', text, 'old build / ' + key + ' (' + expectedSchemas[key] + ')');
    }
    const stable = await oldPage.evaluate(() => ({
      session: privateSession, notes, marks, threads, blocks, camera: map.camera(),
      names: Object.keys(sourceNames),
    }));
    assert.equal(stable.session, true);
    assert.equal(stable.notes.length, oldBase.notes.length);
    assert.equal(stable.marks.length, oldBase.marks.length);
    assert.equal(stable.threads.length, oldBase.threads.length);
    assert.deepEqual(stable.notes, oldBase.notes);
    assert.deepEqual(stable.marks, oldBase.marks);
    assert.deepEqual(stable.threads, oldBase.threads);
    assertCamera(stable.camera, oldBase.view.camera, 'old UI after rejected imports');
    console.log('PASS old build rejects v8 size/pen and v9 collapsed without changing existing content');

    // 6. Current v5 stays valid; an old research-prototype draft claiming schema/5 is never loaded as v5.
    const v5Text = await newPage.evaluate(async oldText => {
      const parsed = await AtlasWorkspace.parse(oldText, D);
      const layout = structuredClone(parsed.layouts), c = layout.composition;
      c.notes = c.notes.map(n => ({ ...n, revisions: n.revisions.filter(r => r.by === 'local') })).filter(n => n.revisions.length);
      c.marks = c.marks.map(m => ({ ...m, revisions: m.revisions.filter(r => r.by === 'local') })).filter(m => m.revisions.length);
      delete c.threads;
      return await AtlasWorkspace.create(D, layout, parsed.active, parsed.view.camera, { ...parsed.view });
    }, oldText);
    const v5File = JSON.parse(v5Text);
    assert.equal(v5File.schema, 'atlas-workspace/5');
    assert.ok(Array.isArray(v5File.marks) && !('threads' in v5File));
    const v5New = await parseProjection(newPage, v5Text);
    const v5Old = await parseProjection(oldPage, v5Text);
    assert.deepEqual(v5New, v5Old, 'both builds must still read an authentic v5 workspace');
    assert.equal(v5New.notes.some(n => n.revisions.some(r => r.by === 'agent')), false);
    assert.equal(v5New.marks.some(m => m.revisions.some(r => r.by === 'agent')), false);
    console.log('PASS both builds still read an authentic current v5 workspace');

    const { checksum, ...v5Payload } = v5File;
    const judgments = [{ id: 'judgment-compat-1', text: '旧研究原型草稿 · 仅合成数据' }];
    const drafts = {
      'old research draft (researchJudgments only)': JSON.stringify(sign({ schema: 'atlas-workspace/5', researchJudgments: judgments })),
      'old research draft (researchJudgments replacing marks)': JSON.stringify((() => {
        const payload = structuredClone(v5Payload); delete payload.marks; payload.researchJudgments = judgments;
        return sign(payload);
      })()),
      'current v5 with injected researchJudgments': JSON.stringify(sign({ ...structuredClone(v5Payload), researchJudgments: judgments })),
    };
    for (const [label, text] of Object.entries(drafts)) {
      const file = JSON.parse(text);
      assert.equal(file.schema, 'atlas-workspace/5');
      assert.ok(Object.hasOwn(file, 'researchJudgments'));
      const oldMessage = await rejection(oldPage, text);
      const newMessage = await rejection(newPage, text);
      assert.ok(oldMessage, 'old build silently accepted ' + label);
      assert.ok(newMessage, 'new build silently loaded ' + label + ' as current v5');
      assert.match(newMessage, /研究原型|草稿|私人工作区结构无效|便签|标记/, label + ' needs an explicit rejection');
      console.log('  rejected in both builds: ' + label + ' -> old: ' + oldMessage + ' | new: ' + newMessage);
      await expectRejectedUpload(oldPage, 'draft.json', text, 'old UI / ' + label);
      const freshState = await captureState(newPage);
      assert.equal(freshState.privateSession, false, label + ': new UI must not open a draft session');
      await expectRejectedUpload(newPage, 'draft.json', text, 'new UI / ' + label);
    }
    assert.equal(await newPage.evaluate(() => privateSession), false);
    console.log('PASS schema/5 researchJudgments drafts are rejected, including when injected into a valid v5');

    assert.deepEqual(pageErrors, [], 'page errors occurred');
    console.log('PASS workspace compatibility review completed without page errors');
  } finally {
    await oldPage.close();
    await newPage.close();
  }
}

module.exports={createOldBase,sign};
if(require.main===module)(async () => {
  const browser = await launch();
  try { await run(browser); }
  finally { await browser.close(); }
})().catch(error => {
  console.error(String(error && error.stack || error).slice(0, 4000));
  process.exitCode = 1;
});
