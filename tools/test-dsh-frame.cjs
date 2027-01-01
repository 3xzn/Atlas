// Exercise the emitted Atlas payload in a real browser sandbox, without a DSH shell.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {htmlURL,launch}=require('../test-browser.cjs');
const root=path.resolve(__dirname,'..');
const client=fs.readFileSync(path.join(root,'dist/dsh-atlas/client.js'),'utf8');
const html=JSON.parse(client.match(/const html = (".*");\r?\n/)[1]);
const sandbox=client.match(/setAttribute\('sandbox', '([^']+)'/)[1];
assert.equal(sandbox,'allow-scripts allow-downloads');
assert.doesNotMatch(fs.readFileSync(path.join(root,'dist/Atlas-自由画布.html'),'utf8'),/atlas-connect-v1/);
async function test(browser) {
 const page=await browser.newPage({viewport:{width:1366,height:820}});
 page.setDefaultTimeout(5000);
 const errors=[],requests=[];
 page.on('crash',()=>console.error('crash'));
 page.on('pageerror',error=>{errors.push(error.message);console.error(error.message)});
 await page.route('**/*',r=>{
   if(r.request().url()!=='https://atlas.invalid/'){requests.push(r.request().url());return r.abort()}
   return r.fulfill({contentType:'text/html',body:'<!doctype html><html style="color-scheme:dark"><body style="margin:0"></body></html>'});
 });
 await page.goto('https://atlas.invalid/');
 await page.addScriptTag({path:path.join(root,'adapters/dsh/transport.js')});
 await page.evaluate(({html,sandbox})=>{
   let bridge=atlasTransport(),frame;
   window.mount=(reset=false)=>{
     if(frame){bridge.disconnect();frame.remove()}
     if(reset){bridge.dispose();bridge=atlasTransport()}
     frame=document.createElement('iframe');
     frame.style='width:100vw;height:100vh;border:0';
     frame.setAttribute('sandbox',sandbox);
     frame.srcdoc=html;
     frame.onload=bridge.connect;
     document.body.append(frame);
   };
 },{html,sandbox});
 let frame;
 async function mount(reset=false){
   await page.evaluate(r=>window.mount(r),reset);
   frame=await page.locator('iframe').elementHandle().then(el=>el.contentFrame());
   await frame.waitForFunction(()=>document.body?.classList.contains('dark'));
 }
 const click=sel=>frame.locator(sel).click();
 const act=a=>click('[data-act="'+a+'"]');
 const load=async()=>{
   await frame.locator('#local-file').setInputFiles(path.join(root,'test-data/dsh-v7-scale-graph-data.json'));
   await frame.locator('#dialog-body').filter({hasText:'本窗口'}).waitFor();
   await act('dismiss-local');
 };
 const state=()=>frame.evaluate(()=>({
   entries:Object.keys(D),count:visible.length,composing,focus:S.focus,
   camera:map.camera(),layout:historyString(),undo:historyPast.length,redo:historyFuture.length
 }));
 await mount();
 assert.equal(await frame.evaluate(()=>window.origin),'null');
 assert.equal(await page.evaluate(()=>document.querySelector('iframe').contentDocument),null);
 await load();
 await click('#layers');await act('send-view');await click('#fit');
 await frame.locator('.node').first().press('Enter');
 const before=await state();
 assert.equal(before.count,30);
 assert.ok(before.focus && before.composing && before.undo);
 await mount();
 assert.deepEqual(await state(),before);
 console.log('PASS 隔离面板重建后恢复已导入的来源、画布、选择、坐标、镜头和历史');
 await click('#undo-layout');
 assert.equal((await state()).count,0);
 await mount();
 assert.equal((await state()).redo,1);
 await click('#redo-layout');
 assert.equal((await state()).layout,before.layout);
 await click('#save-presentation');
 await frame.locator('#dialog-title').filter({hasText:'保存呈现方案'}).waitFor();
 const dl=page.waitForEvent('download');
 await act('download-presentation');
 assert.equal(await (await dl).failure(),null);
 console.log('PASS 跨面板撤销、重做与方案下载');
 await frame.evaluate(()=>{clearSelection();for(const id of visible.slice(0,2))choose(id,{multi:true})});
 await act('edition');
 const editionDownload=page.waitForEvent('download');await click('#edition-save');
 const editionPath=path.join(root,'dist','edition-embedded.html');
 await (await editionDownload).saveAs(editionPath);
 const exported=fs.readFileSync(editionPath,'utf8');
 assert.doesNotMatch(exported,/atlas-connect-v1|AtlasWindow|atlas-workspace\/|atlasArchives|postMessage/);
 const reader=await browser.newPage({offline:true});
 await reader.goto(require('node:url').pathToFileURL(editionPath).href);
 assert.equal(await reader.locator('article').count(),2);
 await reader.close();await frame.evaluate(()=>clearSelection());
 console.log('PASS 嵌入画布选编可离线打开，无宿主桥接代码');
 await click('#notes');await click('#new-note');
 await frame.locator('#note-text').fill('复查演示图');
 await click('#save-note');await mount();
 assert.equal(await frame.locator('.atlas-note span').textContent(),'复查演示图');
 await click('#save-presentation');await act('preview-workspace');
 await frame.locator('#workspace-consent').check();
 const documentDownload=page.waitForEvent('download');
 await act('download-workspace');
 const privateFile=await (await documentDownload).path();
 const offline=await browser.newPage({viewport:{width:1366,height:820}});
 offline.setDefaultTimeout(5000);
 await offline.goto(htmlURL());
 await offline.locator('#local-file').setInputFiles(privateFile);
 await offline.locator('[data-act=apply-workspace]').click();
 assert.equal(await offline.locator('.node').count(),30);
 assert.equal(await offline.locator('.atlas-note span').textContent(),'复查演示图');
 assert.deepEqual(await offline.evaluate(()=>map.camera()),(await state()).camera);
 await offline.locator('#save-presentation').click();
 await offline.locator('[data-act=preview-workspace]').click();
 await offline.locator('#workspace-consent').check();
 const back=offline.waitForEvent('download');
 await offline.locator('[data-act=download-workspace]').click();
 const fromOffline=await (await back).path();
 await mount(true);
 await frame.locator('#local-file').setInputFiles(fromOffline);
 await act('apply-workspace');
 assert.equal((await state()).count,30);
 assert.equal(await frame.locator('.atlas-note span').textContent(),'复查演示图');
 await offline.close();
 console.log('PASS 嵌入页与离线版双向保存并恢复私人工作区');
 await click('#close-local');await act('confirm-close-local');
 await mount();
 assert.deepEqual((await state()).entries,['personal','catalog','corefixture']);
 assert.equal(await frame.evaluate(()=>privateSession||!!privateHistory||!!Object.keys(privateLayouts).length),false);
 await load();
 await mount(true);
 assert.deepEqual((await state()).entries,['personal','catalog','corefixture']);
 const reading=require('../ecosystem-test.cjs').book();
 await frame.locator('#local-file').setInputFiles({name:'book.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(reading))});
 await act('dismiss-local');
 await frame.evaluate(()=>choose(V.nodes.find(n=>n.citation).id,{action:'read'}));
 const priorCamera=(await state()).camera;
 await act('inspect-original');
 assert.equal(await frame.locator('#original-body mark').innerText(),reading.citations[0].quote);
 await act('dismiss-local');
 assert.deepEqual((await state()).camera,priorCamera);
 console.log('PASS DSH 沙箱核对第二读者引文，关闭保留镜头');
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('PASS 清除与停用后不恢复私人来源，无外部请求');
}
launch().then(async browser=>{try{await test(browser)}finally{await browser.close()}})
 .catch(e=>{console.error(String(e.stack).slice(0,1000));process.exitCode=1});
