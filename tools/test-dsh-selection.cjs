// Actual emitted page + plugin host callbacks. A disposable loopback HTTP
// transport supplies isolated principals. No DSH account, live client or model.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {launch}=require('../test-browser.cjs');
const root=path.resolve(__dirname,'..');
// Optional argument: another trusted, already-built Atlas checkout.
const previous=process.argv[2]&&path.resolve(process.argv[2]);
function payload(dir){
 const client=fs.readFileSync(path.join(dir,'dist/dsh-atlas/client.js'),'utf8');
 const html=JSON.parse(client.match(/const html = (".*");\r?\n/)[1]);
 const sandbox=client.match(/setAttribute\('sandbox', '([^']+)'/)[1];
 assert.equal(sandbox,'allow-scripts allow-downloads');
 return {html,sandbox};
}
const yes={type:'text',title:'',body:'仅选中'};
const exec=id=>{
 const abort=new AbortController();
 return {agent:{session:{header:{id,cwd:root,createdAt:1000}}},signal:abort.signal,abort};
};
async function test(){
 const {apply}=await import('../dist/dsh-atlas/index.js');
 const cleanups=[];
 let route,tool,writer,owner=true;
 const registrations=[];
 const boards=new Map();
 const storage={open:async()=>({table:()=>({
   entries:()=>boards.entries(),get:k=>boards.get(k),put:(k,v)=>boards.set(k,v),delete:k=>boards.delete(k)
 }),close(){}})};
 const effect=fn=>cleanups.unshift(fn());
 apply({get:key=>key==='storageDomain'?storage:null,effect,tools:{register:t=>{if(t.name==='atlas_propose_annotation'){writer=t;return ()=>writer=null}tool=t;return ()=>tool=null}},
   inject(names,run){assert.deepEqual(names,['webServer']);run({effect,webServer:{
     register:r=>{route=r;return ()=>route=null}
   }})}});
 assert.equal(tool.name,'atlas_read_selection');
 const server=http.createServer((req,res)=>{
   if(req.url==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><body style="margin:0"></body>')}
   if(req.url!==route?.path){res.writeHead(404);return res.end()}
   registrations.push(req.method);
   return route.handler(req,res,{principal:{kind:owner?'owner':'guest'}});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 const call=async(body,origin=url)=>{
   const res=await fetch(url+route.path,{method:'POST',headers:{origin,'x-atlas-view':'1','content-type':'application/json'},body:JSON.stringify(body)});
   return res.json();
 };
 const list=()=>call({action:'list'});
 const deny=async promise=>assert.match((await promise).text,/未提供内容/);
 let browser;
 try{
   assert.deepEqual((await list()).requests,[]);
   await deny(tool.execute({},{}));
   await deny(tool.execute({session:'fake',action:'write'},exec('A')));
   await deny(tool.execute({id:'any'},exec('B')));
   const unauth=exec('blocked');unauth.agent.session.header.origin='subagent';
   await deny(tool.execute({},unauth));
   owner=false;assert.equal((await list()).ok,false);owner=true;
   assert.equal((await call({action:'list'},'https://elsewhere.invalid')).ok,false);
   console.log('PASS 缺少宿主身份、自报会话、枚举、子会话、非所有者和异源请求均拒绝');
   const a=exec('A'),b=exec('B');
   const answerA=tool.execute({},a),answerB=tool.execute({},b);
   await deny(tool.execute({},a));
   const pending=(await list()).requests;
   const id=pending[0].id;
   assert.equal(pending.length,2);
   const deliver=items=>call({action:'approve',id,items});
   assert.equal((await deliver([{...yes,history:'hidden'}])).ok,false);
   assert.equal((await deliver([yes,yes,yes,yes,yes,yes,yes,yes,yes])).ok,false);
   assert.equal((await deliver([{...yes,body:'X'.repeat(2001)}])).ok,false);
   assert.equal((await call({action:'write',id})).ok,false);
   const before=registrations.length;
   browser=await launch();
   const page=await browser.newPage({viewport:{width:1230,height:800}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(5000);
   async function mount(dir){
     await page.goto(url);
     await page.addScriptTag({path:path.join(dir,'adapters/dsh/transport.js')});
     await page.evaluate(({html,sandbox})=>{
       const frame=document.createElement('iframe'),bridge=atlasTransport();
       frame.style='width:100vw;height:100vh;border:0';frame.setAttribute('sandbox',sandbox);
       frame.onload=bridge.connect;frame.srcdoc=html;document.body.append(frame);
     },payload(dir));
     const frame=await page.locator('iframe').elementHandle().then(el=>el.contentFrame());
     await frame.waitForFunction(()=>document.getElementById('vault')?.onclick);
     return frame;
   }
   let frame=await mount(root);
   const el=s=>frame.locator(s),click=s=>el(s).click();
   const review=async()=>{await click('#agent-selection');await click('[data-review="0"]')};
   await el('#agent-selection').waitFor();
   await click('#tool-note');await page.mouse.dblclick(450,240);
   await el('#note-text').fill('旧文字绝不外发');await click('#save-note');
   await click('.atlas-note');await el('#note-text').fill('仅选中');await click('#save-note');
   await click('#tool-text');await page.mouse.dblclick(690,350);
   await el('#note-text').fill('未选择的私密内容');await click('#save-note');
   assert.equal(registrations.length,before);
   await review();
   assert.ok(await el('#agent-send').isDisabled());
   await el('#share-note').selectOption('0');
   const shown=JSON.parse(await el('#agent-preview').textContent());
   assert.deepEqual(shown,[{...yes,type:'note'}]);
   await click('#agent-send');await el('#agent-result').waitFor();
   const response=await answerA;
   assert.deepEqual(JSON.parse(response.text.split('\n')[1]),shown);
   assert.equal((await deliver([yes])).ok,false);
   assert.deepEqual((await list()).requests.map(r=>r.session),['B']);
   await click('[data-act=dismiss-local]');await click('#agent-selection');
   await click('[data-deny="0"]');await el('#agent-result').waitFor();await deny(answerB);
   await click('[data-act=dismiss-local]');
   console.log('PASS 不自动分享，预览与实际回执一致，未选文字和修订不出页，双会话互斥、拒绝和重放保护');
   const c=exec('C'),answerC=tool.execute({},c);
   await click('#compose');
   await el('.node').first().press('Enter');
   await review();
   const record=JSON.parse(await el('#agent-preview').textContent());
   assert.equal(record.length,1);assert.equal(record[0].type,'record');
   await frame.evaluate(()=>clearSelection());
   await click('#agent-send');
   assert.match(await el('#agent-preview').textContent(),/变化/);
   c.abort.abort();await deny(answerC);
   await click('[data-act=dismiss-local]');
   const changed=exec('D'),answerD=tool.execute({},changed);
   const req=(await list()).requests[0];
   changed.agent.session.header.id='other';
   assert.equal((await call({id:req.id,action:'approve',items:[yes]})).ok,false);
   await deny(answerD);
   await page.setViewportSize({width:375,height:747});
   assert.ok(await frame.evaluate(()=>{const b=$('create-dock').getBoundingClientRect();return b.left>=0&&b.right<=innerWidth}));
   assert.deepEqual(errors,[]);
   console.log('PASS 只预览当前选中记录，改选、取消调用、宿主会话改变均使原请求失效');
   assert.equal(boards.size,0);
   await page.setViewportSize({width:1230,height:800});
   await click('#compose');
   await click('#vault');await click('#vault-new');
   assert.ok(await el('#vault-confirm').isDisabled());
   await el('#vault-name').fill('独立测试');
   await el('#vault-auto').check();await el('#vault-consent').check();await click('#vault-confirm');
   await el('#vault').filter({hasText:'已同步'}).waitFor();
   assert.equal(boards.size,1);
   await click('#tool-text');await page.mouse.dblclick(530,480);
   await el('#note-text').fill('仅在自动保存后出现');await click('#save-note');
   await el('#vault').filter({hasText:'已同步'}).waitFor();
   const row=[...boards.values()][0];
   assert.ok(row.text.includes('仅在自动保存后出现')&&!row.previous.text.includes('仅在自动保存后出现'));
   assert.equal((await call({action:'vaultRead',id:[...boards.keys()][0],revision:1})).error,'conflict');
   owner=false;assert.equal((await call({action:'vaultList'})).ok,false);owner=true;
   await click('#close-local');await click('[data-act=confirm-close-local]');
   assert.equal(boards.size,1);
   await click('#vault');await click('[data-load="0"]');
   await click('[data-act=apply-workspace]');
   assert.equal(await el('.atlas-note').count(),3);
   assert.match(await el('#vault').textContent(),/^存档v[0-9]+$/);
   assert.deepEqual(errors,[]);
   console.log('PASS 显式启用后自动保存，拒绝旧版本及非所有者，清除画布后可恢复并默认手动');
   const submit=(text,type='note')=>{
     const ctx=exec('writer-session');ctx.agent.session.header.agentPreset='research';
     return writer.execute({type,text},ctx);
   };
   await deny(writer.execute({text:'forge',type:'note',by:'user'},exec('F')));
   const incoming=submit('署名测试 <svg onload="throw 1">');
   const request=(await list()).requests[0];
   assert.equal((await call({action:'approve',id:request.id,items:[yes]})).ok,false);
   await review();
   assert.equal(await el('#proposal-text svg').count(),0);
   assert.equal(await el('.agent-note').count(),0);
   await click('#proposal-add');
   await el('#dialog').waitFor({state:'hidden'});
   const receipt=await incoming;
   assert.match(receipt.text,/已由用户确认/);
   assert.ok(!receipt.text.includes('仅选中'));
   const recordNote=()=>frame.evaluate(()=>notes.at(-1));
   const signed=await recordNote();
   assert.equal(signed.revisions[0].session,'writer-session');
   assert.equal(signed.revisions[0].preset,'research');
   assert.equal(signed.revisions[0].by,'agent');
   assert.equal(signed.revisions[0].ticket,request.id);
   assert.equal((await call({action:'claim',id:request.id})).ok,false);
   await click('#undo-layout');assert.equal(await el('.agent-note').count(),0);
   await click('#redo-layout');assert.equal(await el('.agent-note').count(),1);
   console.log('PASS Agent 不能冒名或取得原文，提案经确认才写入，拒绝重放，可撤销重做');
   const revise=submit('第二版');
   await review();await el('#proposal-target').selectOption('3');
   assert.match(await el('#proposal-before').textContent(),/署名测试/);
   await click('#proposal-add');await el('#dialog').waitFor({state:'hidden'});await revise;
   assert.equal((await recordNote()).revisions.length,2);
   await click('#notes');await click('[data-note-index="3"]');
   await el('#note-text').fill('第三版本机改写');await click('#save-note');
   assert.deepEqual((await recordNote()).revisions.map(r=>r.by),['agent','agent','local']);
   await click('#vault');await click('#vault-save');await el('#vault-consent').check();
   await click('#vault-confirm');
   await el('#vault').filter({hasText:'v3'}).waitFor();
   const archive=JSON.parse([...boards.values()][0].text);
   assert.equal(archive.schema,'atlas-workspace/4');
   await click('#close-local');await click('[data-act=confirm-close-local]');
   await click('#vault');await click('[data-load="0"]');await click('[data-act=apply-workspace]');
   assert.deepEqual((await recordNote()).revisions.map(r=>r.by),['agent','agent','local']);
   const followup=exec('followup-session');
   const read=tool.execute({},followup);
   await review();
   assert.match(await el('#dialog-body').textContent(),/followup-session/);
   assert.ok(await el('#agent-send').isDisabled());
   await el('#share-note').selectOption('3');
   await click('#agent-send');await el('#agent-result').waitFor();
   assert.deepEqual(JSON.parse((await read).text.split('\n')[1]),[{type:'note',title:'',body:'第三版本机改写'}]);
   await click('[data-act=dismiss-local]');
   const edit=writer.execute({type:'note',text:'新会话补充'},followup);
   await review();await el('#proposal-target').selectOption('3');
   assert.equal((await recordNote()).revisions.length,3);
   await click('#proposal-add');await el('#dialog').waitFor({state:'hidden'});
   assert.match((await edit).text,/已由用户确认/);
   const revisions=(await recordNote()).revisions;
   assert.deepEqual(revisions.slice(0,3),archive.notes.at(-1).revisions);
   assert.equal(revisions[3].session,'followup-session');
   assert.equal(revisions[3].text,'新会话补充');
   await click('#undo-layout');
   assert.deepEqual((await recordNote()).revisions,archive.notes.at(-1).revisions);
   console.log('PASS 新会话恢复后只获准读取当前文字，再次确认才追加独立署名修订，可撤销');
   const refusal=submit('不应留下的内容','text');
   await review();await click('#proposal-deny');await deny(refusal);
   await el('#agent-result').waitFor();await click('[data-act=dismiss-local]');
   const aborted=exec('interrupted');
   const pendingWrite=writer.execute({type:'text',text:'取消后不能写入'},aborted);
   await review();aborted.abort.abort();await deny(pendingWrite);
   await click('#proposal-add');await el('#dialog').waitFor({state:'hidden'});
   assert.equal(await el('.atlas-note').count(),4);
   const changedBoard=submit('不应覆盖新修改');
   await review();await frame.evaluate(()=>historyStep(false));
   // Explicitly vary the view selection while the proposal is open.
   await frame.evaluate(()=>{historyHead='test-changed'});
   await click('#proposal-add');
   assert.match(await el('#proposal-error').textContent(),/变化/);
   await click('#proposal-deny');await deny(changedBoard);
   assert.deepEqual(errors,[]);
   console.log('PASS 署名修订与用户改写并存，恢复后保留来路，拒绝、失效或旧版请求均不写入');
   if(previous){
     const version=dir=>JSON.parse(fs.readFileSync(path.join(dir,'dist/dsh-atlas/package.json'),'utf8')).version;
     assert.notEqual(version(previous),version(root));
     // Recreate the entire page including its transport. Only the loopback
     // host and its in-memory storage survive switching client versions.
     let expected=archive.notes;
     for(const [dir,revision,text] of [[previous,3,'旧版追加'],[root,4,'升级后追加'],[previous,5,null]]){
       frame=await mount(dir);
       assert.equal(await el('.atlas-note').count(),0);
       await click('#vault');await click('[data-load="0"]');await click('[data-act=apply-workspace]');
       assert.deepEqual(await frame.evaluate(()=>notes),expected);
       assert.equal(await el('#vault').textContent(),'存档v'+revision);
       if(!text)continue;
       await click('#notes');await click('[data-note-index="3"]');
       await el('#note-text').fill(text);await click('#save-note');
       const edited=await recordNote();
       assert.deepEqual(edited.revisions.slice(0,-1),expected[3].revisions);
       assert.equal(edited.revisions.at(-1).text,text);
       expected=await frame.evaluate(()=>notes);
       await click('#vault');await click('#vault-save');await el('#vault-consent').check();
       await click('#vault-confirm');await el('#vault').filter({hasText:'v'+(revision+1)}).waitFor();
     }
     assert.deepEqual(errors,[]);
     console.log('PASS DSH 客户端存档往返',version(previous),version(root),version(previous));
   }
   frame=await mount(root);
   await click('#vault');await click('[data-load="0"]');await click('[data-act=apply-workspace]');
   const prior=[...boards.values()][0];
   await click('#tool-mark');await click('[data-mark-kind=circle]');
   await page.mouse.move(490,235);await page.mouse.down();await page.mouse.move(760,360);await page.mouse.up();
   const shapes=await frame.evaluate(()=>marks);
   assert.equal(shapes.length,1);
   await click('#vault');await click('#vault-save');await el('#vault-consent').check();
   await click('#vault-confirm');await el('#vault').filter({hasText:'v'+(prior.revision+1)}).waitFor();
   const marked=[...boards.values()][0];
   assert.equal(JSON.parse(marked.text).schema,'atlas-workspace/5');
   assert.equal(marked.previous.text,prior.text);
   frame=await mount(root);
   await click('#vault');await click('[data-load="0"]');await click('[data-act=apply-workspace]');
   assert.deepEqual(await frame.evaluate(()=>marks),shapes);
   assert.deepEqual(await frame.evaluate(()=>notes),JSON.parse(prior.text).notes);
   assert.deepEqual(errors,[]);
   console.log('PASS DSH 标记存档 v5 重开保留全部修订及上一版 v4');
   await frame.evaluate(()=>{
     addBlock(V.nodes.slice(0,2).map(n=>n.id),'连线测试');
     for(const id of visible.slice(0,2))choose(id,{multi:true});
   });
   await click('[data-act=connect]');await el('#thread-text').fill('临时对照');await click('#thread-save');
   await click('#vault');await click('#vault-save');await el('#vault-consent').check();
   await click('#vault-confirm');await el('#vault').filter({hasText:'v'+(marked.revision+1)}).waitFor();
   const linked=[...boards.values()][0];
   assert.equal(JSON.parse(linked.text).schema,'atlas-workspace/6');
   assert.equal(linked.previous.text,marked.text);
   frame=await mount(root);
   await click('#vault');await click('[data-load="0"]');await click('[data-act=apply-workspace]');
   assert.equal(await frame.evaluate(()=>threads[0].revisions[0].text),'临时对照');
   assert.deepEqual(await frame.evaluate(()=>marks),shapes);
   assert.deepEqual(errors,[]);
   console.log('PASS DSH 临时连线 v6 读回和上一版 v5');
   await require('./research-cases.cjs')({tool,writer,exec,call,list,deny,submit,review,frame,click,el,boards,
     setOwner:value=>owner=value,remount:async()=>{frame=await mount(root);return frame}});
   assert.deepEqual(errors,[]);
   const e=tool.execute({},exec('E'));
   const now=Date.now;
   try{
     const request=(await list()).requests[0];
     Date.now=()=>request.expires+1;
     assert.equal((await call({action:'approve',id:request.id,items:[yes]})).ok,false);
   }finally{Date.now=now}
   while(cleanups.length)cleanups.shift()();
   await deny(e);
   assert.equal(route,null);assert.equal(tool,null);assert.equal(writer,null);
   console.log('PASS 模拟到期时间后拒绝交付，卸载清理等待项、路由和工具');
 }finally{
   while(cleanups.length)cleanups.shift()();
   await browser?.close();server.closeAllConnections();server.close();
 }
}
test().catch(e=>{console.error(String(e.stack).slice(0,900));process.exitCode=1});
