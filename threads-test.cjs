const {launch,htmlURL}=require('./test-browser.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const b=await launch();
 try{
 const p=await b.newPage({viewport:{width:1366,height:820}}),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.setDefaultTimeout(4500);
 const click=s=>p.locator(s).click(),act=a=>click('[data-act="'+a+'"]');
 const read=()=>p.evaluate(()=>threads);
 const download=async s=>{
   const pending=p.waitForEvent('download');await click(s);return fs.readFileSync(await (await pending).path(),'utf8');
 };
 await p.goto(htmlURL());
 await click('#compose');
 await p.evaluate(()=>{
   addBlock(V.nodes.slice(0,5).map(n=>n.id),'SECRET_RANGE');map.fit();
   for(const id of visible.slice(0,2))choose(id,{multi:true});
 });
 const before=await p.evaluate(()=>JSON.stringify(V.edges));
 await act('connect');await p.fill('#thread-text','SECRET_HISTORY');await click('#thread-save');
 assert.equal((await read()).length,1);
 assert.equal(await p.evaluate(()=>JSON.stringify(V.edges)),before);
 assert.ok(!await p.evaluate(()=>JSON.stringify(localStorage).includes('SECRET_HISTORY')));
 const draw=()=>p.locator('#thread-layer path').getAttribute('d');
 const d=await draw();assert.ok(d&&!d.includes('NaN'));
 await click('#plus');await p.waitForFunction(d=>document.querySelector('#thread-layer path').getAttribute('d')!==d,d);
 await click('#undo-layout');assert.deepEqual(await read(),[]);
 await click('#redo-layout');assert.equal((await read()).length,1);
 const edit=async()=>{await click('#notes');await click('[data-thread="0"]')};
 await edit();
 // A focused thread editor is a form field: number shortcuts must type, not switch tools.
 await p.keyboard.press('5');
 assert.equal(await p.evaluate(()=>createTool),'select');
 assert.equal(await p.locator('#thread-text').inputValue(),'5SECRET_HISTORY');
 await p.fill('#thread-text','对照两处选据');await click('#thread-save');
 await edit();await click('#dialog summary');await click('[data-thread-revert="0"]');
 assert.equal((await read())[0].revisions.length,3);
 await click('#undo-layout');
 assert.equal((await read())[0].revisions.at(-1).text,'对照两处选据');
 console.log('PASS 临时连线与原关系、缓存隔离，缩放跟随，编辑恢复与撤销重做');
 const file=await p.evaluate(async()=>JSON.parse(await AtlasWorkspace.create(D,privateLayouts,activePresentation(),privateCamera,{focus:null,reading:false,camera:map.camera()})));
 assert.equal(file.schema,'atlas-workspace/6');assert.ok(!JSON.stringify(file.presentation).includes('SECRET_HISTORY'));
 const snapshot=await read();
 await p.reload();
 await p.locator('#local-file').setInputFiles({name:'session.atlas.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await act('apply-workspace');assert.deepEqual(await read(),snapshot);
 await p.evaluate(()=>{choose(threads[0].from,{multi:true})});await act('remove-selected');
 assert.deepEqual((await read())[0].lost,[snapshot[0].from]);
 assert.equal(await p.locator('#thread-layer path').count(),0);
 await edit();await click('#thread-delete');assert.deepEqual(await read(),[]);
 await click('#undo-layout');await click('#undo-layout');assert.deepEqual(await read(),snapshot);
 console.log('PASS v6 私人工作区重开，端点失效、列表移除和恢复');
 await p.evaluate(()=>{
   const {from,to}=threads[0];
   editNote(null,from);$('note-text').value='</textarea></script><script>window.bad=true</script>'; $('save-note').click();
   editNote(null,to);$('note-text').value='SECRET_NOTE';$('save-note').click();
   choose(from,{multi:true});choose(to,{multi:true});
 });
 await act('edition');
 assert.equal(await p.locator('#edition-preview [data-option]:checked').count(),0);
 await click('#edition-clear-all');assert.ok(await p.locator('#edition-save').isDisabled());
 await click('#edition-select-all');
 const link=p.locator('[data-row="0"][data-option="1"]');
 await link.check();await p.locator('.edition-include').nth(1).uncheck();
 assert.ok(await link.isDisabled());assert.ok(!await link.isChecked());
 await click('#edition-select-all');assert.ok(!await link.isChecked());
 await p.check('[data-row="0"][data-option="0"]');await p.check('[data-row="0"][data-option="1"]');
 const html=await download('#edition-save');
 for(const secret of ['SECRET_HISTORY','SECRET_NOTE','SECRET_RANGE','atlas-workspace/',snapshot[0].id,'atlas-connect-v1'])assert.ok(!html.includes(secret),secret);
 const fn=path.join(__dirname,'dist','edition-private-test.html');fs.writeFileSync(fn,html);
 const offline=await b.newPage({offline:true});await offline.goto(pathToFileURL(fn).href);
 assert.equal(await offline.evaluate(()=>window.bad),undefined);
 assert.equal(await offline.locator('blockquote').count(),2);
 assert.match(await offline.locator('body').innerText(),/对照两处选据/);
 assert.match(await offline.locator('body').innerText(),/<script>window.bad/);
 await p.evaluate(()=>{
   const t=threads[0];multi=new Set([visible[2],t.from,t.to]);previewEdition();
 });
 await p.locator('.edition-include').first().uncheck();
 assert.match(await p.locator('.edition-option-text').filter({hasText:'对照两处选据'}).innerText(),/第 2 项/);
 await p.locator('[data-row="1"][data-option="1"]').check();
 const trimmed=await download('#edition-save');
 assert.ok(trimmed.includes('第 2 项')&&!trimmed.includes('第 3 项'));
 assert.deepEqual(errors,[]);
 console.log('PASS 勾选关联批注和临时连线，排除未选文字与旧版修订，脚本当纯文本显示');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
