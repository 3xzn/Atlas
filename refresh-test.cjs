const {launch,htmlURL}=require('./test-browser.cjs');
const assert=require('node:assert/strict');
const source=require('./test-data/dsh-v7-scale-graph-data.json');
const core=require('./test-data/core-v06-snapshot.json');
const other=require('./test-data/dsh-v7-graph-data.json');

async function test(browser){
 const page=await browser.newPage({viewport:{width:1366,height:820}});
 const errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(!r.url().startsWith('file:'))requests.push(r.url())});
 await page.goto(htmlURL());
 const el=s=>page.locator(s);
 const click=s=>el(s).click();
 const act=a=>click('[data-act="'+a+'"]');
 const snap=(data,name)=>({name:name+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 async function load(data,name){
   await el('#local-file').setInputFiles(snap(data,name));
   await act('dismiss-local');
 }
 const state=()=>page.evaluate(()=>JSON.stringify({names:sourceNames,layouts:privateLayouts,blocks,cam:map.camera(),active:activePresentation(),history:historyPast,storage:{...localStorage}}));
 async function update(data,key='local-2'){
   await click('#layers');
   await el('#update-source').selectOption(key);
   const chooser=page.waitForEvent('filechooser');
   await act('update-file');
   await (await chooser).setFiles(snap(data,'revision'));
   await el('#dialog-title').filter({hasText:/更新快照/}).waitFor();
   return el('#dialog-title').textContent();
 }
 await load(core,'original-core');
 await el('#search').fill(core.items[2].id);
 await click('#matches [data-open$="::'+core.items[2].id+'"]');
 await el('#details summary').filter({hasText:'来源回查'}).click();
 const trace=await el('.trace-source').allTextContents();
 assert.ok(trace.some(t=>t.includes('test://book/analysis')&&t.includes('rev.2')&&t.includes('chapter.1')));
 assert.ok(trace.some(t=>t.includes('test.chat')&&t.includes('message.5')));
 await click('.trace-source [data-open$="::'+core.items[0].id+'"]');
 assert.match(await el('#details').innerText(),/原件未导入/);
 await click('#close');
 console.log('PASS 沿记录回查原话片段和原件版本，能定位登记且不加载外部资源');
 await load(source,'original-dsh');
 const storage=await page.evaluate(()=>JSON.stringify(localStorage));
 await click('#compose');
 await click('#add-block');
 for(const q of source.questions.slice(0,5))await el('[data-pick-id$="::'+q.id+'"]').check();
 await el('#block-name').fill('保留我的研究范围');
 await click('#pick-add');
 await click('#fit');
 const choose=async(i,key)=>el('.node[data-id$="::'+source.questions[i].id+'"]').press(key);
 await choose(0,'Enter');await choose(1,'Shift+Enter');await act('lock');
 await el('#stamp-name').fill('测试图章');await act('confirm-lock');
 const anchor='local-2::'+source.questions[0].id;
 await page.evaluate(id=>markSelected(id),anchor);
 await page.evaluate(id=>{editThread(null,[id,[...included()].find(k=>k!==id)]);$('thread-text').value='快照对照';$('thread-save').click()},anchor);
 const originalMark=await page.evaluate(()=>markPoint(marks[0]));
 const before=await state();
 for(const data of [core,other,{version:9,questions:[]}]){
   assert.equal(await update(data),'未更新快照');
   await act('dismiss-local');
   assert.equal(await state(),before);
 }
 console.log('PASS 快照格式错误、跨协议与无关来源均拒绝，原画布不变');
 const next=structuredClone(source);
 const removed=next.questions.shift();
 next.relations=next.relations.filter(e=>e.from!==removed.id&&e.to!==removed.id);
 next.hints=next.hints.filter(e=>e.from!==removed.id&&e.to!==removed.id);
 next.questions[1].source=next.questions[1].source==='he_asked'?'reconstructed':'he_asked';
 next.questions[2].text='修订后的疑问';
 next.questions.push({...next.questions[3],id:'new-question',text:'新增问题',lines:[]});
 assert.equal(await update(next),'更新快照 · 核对变化');
 const preview=await el('#dialog-body').textContent();
 assert.ok(preview.includes(removed.id)&&preview.includes('new-question')&&preview.includes(next.questions[1].id));
 assert.match(preview,/解除 1 个图章/);
 assert.match(preview,/标记 1 个/);
 assert.equal(await state(),before);
 await act('dismiss-local');
 assert.equal(await state(),before);
 console.log('PASS 更新前预览缺失、身份冲突、新增和图章损失，取消保留全部状态');
 await update(next);await act('apply-update');
 const old=JSON.parse(before),now=JSON.parse(await state());
 assert.equal(now.layouts.composition.marks[0].lost,anchor);
 assert.ok(now.layouts.composition.threads[0].lost.includes(anchor));
 assert.equal(await page.locator('#thread-layer path').count(),0);
 assert.deepEqual(await page.evaluate(()=>markPoint(marks[0])),originalMark);
 assert.equal(now.blocks[0].name,old.blocks[0].name);
 assert.equal(now.blocks[0].ids.length,3);
 assert.deepEqual(now.cam,old.cam);
 assert.deepEqual(now.layouts['local-1'],old.layouts['local-1']);
 const points=x=>new Map(x.layouts.composition.map.locations);
 for(const id of now.blocks[0].ids)assert.deepEqual(points(old).get(id),points(now).get(id));
 assert.equal(now.layouts.composition.map.stamps.length,0);
 assert.equal(await el('.node').count(),3);
 assert.equal(await el('.node[aria-label*="修订后的疑问"]').count(),1);
 assert.equal(await el('#undo-layout').isDisabled(),true);
 assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),storage);
 await click('#save-presentation');
 await el('[data-act=download-presentation]').waitFor();
 await click('#dialog-close');
 assert.equal(await update(core,'local-1'),'更新快照 · 核对变化');
 await act('apply-update');
 await click('#close-local');await act('confirm-close-local');
 assert.equal(await page.evaluate(()=>document.body.innerText.includes('修订后的疑问')),false);
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('PASS 确认后保留匹配坐标、名称、镜头及独立工作区，失效图章解除，双源可再次更新与保存');
}
(async()=>{const browser=await launch();try{await test(browser)}finally{await browser.close()}})()
 .catch(e=>{console.error(e);process.exitCode=1});
