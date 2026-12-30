const {launch, htmlURL} = require('./test-browser.cjs');
const assert = require('node:assert/strict');
const source = require('./test-data/dsh-v7-density-graph-data.json');

async function test(browser,width) {
  const page = await browser.newPage({viewport:{width,height:width===1024?768:900}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const el = s => page.locator(s);
  const click = s => el(s).click();
  const act = a => click('[data-act="'+a+'"]');
  const state = () => page.evaluate(() => ({locations:map.snapshot().locations,cam:map.camera()}));
  const load = async file => {
    await el('#local-file').setInputFiles('test-data/'+file+'.json');
    await act('dismiss-local');
  };
  await page.goto(htmlURL());
  await load('core-v06-snapshot');
  await load('dsh-v7-density-graph-data');
  const pair=source.relations.find(e=>e.fromLine&&e.from!==e.to);
  await click('#select-mode');
  for (const id of [pair.from,pair.to]) {
    await el('.node[data-id$="::'+id+'"]').press('Enter');
  }
  await act('send-selection');
  assert.equal(await el('.node').count(),2);
  assert.equal(await el('.edge[data-projection=line-to-question]').count(),1);
  const original=await state();
  await click('#compose');
  await click('#layers');
  await act('send-view');
  assert.equal(await el('.node[data-kind=question]').count(),source.questions.length);
  assert.equal(await el('.edge[data-edge-layer=candidate]').count(),0);
  const after=await state();
  assert.deepEqual(after.cam,original.cam);
  for (const [id,pos] of original.locations) assert.deepEqual(new Map(after.locations).get(id),pos);
  await click('#undo-layout');
  assert.deepEqual(await state(), original);
  await click('#redo-layout');
  await click('#fit');
  await page.mouse.move(2,2);
  await el('#toast').waitFor({state:'hidden'});
  const beforeZoom=await state();
  const measure=()=>page.evaluate(()=>{
    const boxes=sel=>Array.from(document.querySelectorAll(sel),e=>e.getBoundingClientRect()).filter(r=>r.height&&r.width);
    const labels=boxes('.density-label:not([display]) .density-label-box');
    const landmarks=boxes('.semantic-landmark:not([visibility=hidden]) .landmark-bg');
    const obstacles=boxes('.node-glyph .dot,.region-handle:not([visibility=hidden]) .region-tag,.morph-card');
    const hits=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    const overlap=labels.filter((a,i)=>[...labels.slice(i+1),...obstacles,...landmarks].some(b=>hits(a,b)));
    return {labels:labels.length,landmarks:landmarks.length,overlap:overlap.length};
  });
  const fitted=await measure();
  console.log(width,'fitted',fitted);
  assert.ok(fitted.landmarks+fitted.labels>0);
  assert.equal(fitted.overlap,0);
  await page.screenshot({path:'dist/reading-'+width+'.png'});
  for(let i=0;i<3;i++) await click('#plus');
  const close=await measure();
  console.log(width,'zoomed',close);
  await page.screenshot({path:'dist/reading-near-'+width+'.png'});
  assert.ok(close.labels>=6, JSON.stringify(close));
  assert.equal(close.overlap,0);
  assert.deepEqual((await state()).locations,beforeZoom.locations);
  await click('#fit');
  await click('#add-block');
  await el('#picker-source').selectOption('local-1');
  await el('[data-pick-id^="local-1::"]').first().check();
  await click('#pick-add');
  assert.equal(await el('.node[data-id^="local-1::"]').count(),1);
  assert.ok(await el('.edge').evaluateAll(edges=>edges.every(e=>e.dataset.from.split('::')[0]===e.dataset.to.split('::')[0])));
  assert.deepEqual(errors,[]);
  console.log('PASS '+width+' 长标题多选、当前图加入、撤销、远近切换、混合源无跨源关系');
  await page.close();
}
(async()=>{
  const browser=await launch();
  try { for (const width of [1024,1440]) await test(browser,width); }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
