const assert = require('node:assert/strict');
const { launch, htmlURL } = require('./test-browser.cjs');
const core = require('./test-data/core-v06-snapshot.json');
const scale = require('./test-data/dsh-v7-scale-graph-data.json');
const raw = require('./test-data/dsh-v7-graph-data.json');

async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  const errors = [], downloads = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('download', d => downloads.push(d.suggestedFilename()));
  const el = selector => page.locator(selector);
  const click = selector => el(selector).click();
  const act = name => click('[data-act="' + name + '"]');
  async function load(data) {
    await el('#local-file').setInputFiles({
      name: 'only-in-test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
    });
    await act('dismiss-local');
  }
  async function read(id) {
    await el('#search').fill(id);
    await click('#matches [data-open$="::' + id + '"]');
    await el('#details summary').filter({hasText: '展开解释全文与比较'}).click();
  }
  async function pick(query) {
    await click('#add-block');
    await el('#picker-query').fill(query);
    await click('#pick-check-results');
    await click('#pick-add');
    await click('#fit');
    await page.mouse.move(2, 2);
  }
  await page.goto(htmlURL());
  await click('#compose');
  await load(raw);
  await click('#close-local');
  await act('confirm-close-local');
  const markup = await page.evaluate(() => [...document.body.children]
    .filter(node => node.tagName !== 'SCRIPT').map(node => node.outerHTML).join(''));
  for (const marker of ['only-in-test', 'local-1::', ...raw.questions.map(q => q.text)]) {
    assert.ok(!markup.includes(marker), marker + ' remained in hidden DOM');
  }
  assert.equal(await el('#compose').getAttribute('aria-pressed'), 'true');
  await click('#compose');
  console.log('PASS 从演示画布导入并清除后隐藏导航无文件名、编号或标题');

  const items = structuredClone(core.items.slice(0, 11));
  for (const [i, value] of ['no', 'yes'].entries()) {
    const judge = structuredClone(items[10]);
    Object.assign(judge, {id: 'aspect-' + i, seq: 12 + i, at: judge.at + i + 1});
    Object.assign(judge.args, {axis: 'endorse', aspect: items[5+i].id, value});
    items.push(judge);
  }
  const snapshot = await page.evaluate(items => ({
    through: items.length, items, ...CoreV06Projection.project(items)
  }), items);
  await load(snapshot);
  await read(items[2].id);
  const rows = await el('.account-comparison .judge-row').allTextContents();
  assert.equal(rows.length, 3);
  assert.match(rows[0], /理解 · 整体.*是$/);
  assert.ok(rows[1].includes(items[5].args.text) && rows[1].endsWith('否'));
  assert.ok(rows[2].includes(items[6].args.text) && rows[2].endsWith('是'));
  console.log('PASS 比较保留整体理解、选据不认可、推导认可');

  await page.reload();
  await load(scale);
  await read(scale.questions[0].id);
  for (const g of scale.questions[0].lines[0].grounds) {
    const button = el('.account-comparison [data-open$="::' + g.id + '"]');
    assert.equal(await button.count(), 1);
    assert.equal(await button.evaluate(b => b.nextElementSibling.textContent), g.role + ' · ' + g.note);
  }
  await click('#close');
  console.log('PASS DSH 理解线两条根据均可回查且保留用据备注');

  await load(scale);
  await click('#save-presentation');
  await el('#toast').filter({hasText: '重复或歧义'}).waitFor();
  assert.equal(await el('#dialog').isVisible(), false);
  assert.deepEqual(downloads, []);
  console.log('PASS 不导出重复来源导致无法回读的方案');

  await page.reload();
  const changed = structuredClone(scale);
  for (const q of changed.questions) q.text = 'Rayleigh 散射为什么随波长变化？';
  await load(changed);
  await click('#compose');
  await pick('Rayleigh');
  await click('[data-block-size]');
  await el('[data-semantic-label*="散射"]').first().waitFor();
  assert.equal(await el('[data-semantic-label*="商上界"]').count(), 0);
  console.log('PASS 概览忠于导入的 Rayleigh 散射原题');
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await launch();
  try { await check(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
