// Runs in the same disposable owner / HTTP / opaque sandbox harness as test-dsh-selection.
const assert=require('node:assert/strict');
module.exports=async function cases({tool,writer,exec,call,list,deny,submit,review,frame,click,el,boards,setOwner,remount}){
 const proposal={type:'thread',text:'越权测试'};
 for(const scope of ['all','archive','__proto__',[],null])await deny(tool.execute({scope},exec('bad')));
 await deny(tool.execute({scope:'range',id:'any'},exec('bad')));
 for(const args of [{...proposal,from:'x'}, {...proposal,text:'x'.repeat(301)}, {...proposal,type:'export'}])
   await deny(writer.execute(args,exec('bad')));
 for(const header of [{cwd:''},{origin:'subagent'},{origin:'side'}]){
   const ctx=exec('bad');Object.assign(ctx.agent.session.header,header);
   await deny(writer.execute(proposal,ctx));
 }
 const ctx=exec('changing'),pending=writer.execute(proposal,ctx);
 await deny(writer.execute(proposal,ctx));
 const {id}= (await list()).requests[0];
 const claim={action:'claim',id,type:'thread'};
 setOwner(false);assert.equal((await call(claim)).ok,false);setOwner(true);
 assert.equal((await call(claim,'https://elsewhere.invalid')).ok,false);
 assert.equal((await call({...claim,type:'circle'})).ok,false);
 ctx.agent.session.header.createdAt++;
 assert.equal((await call(claim)).ok,false);await deny(pending);
 const batch=Array.from({length:8},(_,i)=>exec('batch-'+i));
 const answers=batch.map(x=>writer.execute(proposal,x));
 await deny(writer.execute(proposal,exec('overflow')));
 batch.forEach(x=>x.abort.abort());await Promise.all(answers.map(deny));
 const expiry=writer.execute(proposal,exec('expiry')),req=(await list()).requests[0],now=Date.now;
 try{Date.now=()=>req.expires+1;assert.equal((await call({...claim,id:req.id})).ok,false)}finally{Date.now=now}
 await deny(expiry);
 console.log('PASS 共同研究拒绝未知范围、越权提案、异源、非所有者、过期、身份变化与并发越界');
 const close=()=>click('[data-act=dismiss-local]');
 const settled=()=>frame.waitForFunction(()=>document.getElementById('net').dataset.physicsRunning!=='true');
 const pick=async count=>frame.evaluate(count=>{
   setMultiMode(false);clearSelection();
   for(const id of visible.slice(0,count))choose(id,{multi:true});
 },count);
 const read=async(scope,select,match,stale=false)=>{
   const who=exec('reader-'+scope),answer=tool.execute({scope},who);
   const request=(await list()).requests[0];
   assert.equal(request.scope,scope);
   const fake={action:'approve',id:request.id,items:[{type:'record',title:'hidden',body:''}]};
   assert.equal((await call(fake)).ok,false);
   assert.equal((await call({...fake,scope:'selection'})).ok,false);
   await review();assert.ok(await el('#agent-send').isDisabled());
   if(select!==null)await el('#research-source').selectOption(String(select));
   const inputs=el('#research-options input');
   assert.ok(await inputs.count()>0,'empty '+scope);
   await inputs.first().check();
   const shown=JSON.parse(await el('#agent-preview').textContent());
   assert.equal(shown.length,1);assert.equal(shown[0].type,match);
   if(stale){
     await frame.evaluate(()=>map.zoom(1.15));await click('#agent-send');
     assert.match(await el('#agent-preview').textContent(),/变化/);who.abort.abort();await deny(answer);await close();return;
   }
   await click('#agent-send');await el('#agent-result').waitFor();
   const receipt=await answer;assert.deepEqual(JSON.parse(receipt.text.split('\n')[1]),shown);
   assert.equal((await call({...fake,scope})).ok,false);await close();return shown[0];
 };
 await click('#fit');
 await read('viewport',null,'record',true);
 await read('viewport',null,'record');
 await read('range',0,'record');
 await frame.evaluate(()=>{cards.add(visible[0]);renderMap();map.resumeCamera({...map.point(visible[0]),cx:map.point(visible[0]).x,cy:map.point(visible[0]).y,scale:1.2})});
 await settled();
 const card=await read('expanded',null,'record');
 assert.equal(card.title,await frame.evaluate(()=>V.byId.get(visible[0]).title));
 await frame.evaluate(()=>{cards.clear();renderMap();map.fit()});
 await settled();
 console.log('PASS 视野、展开项和自选范围只发勾选预览，镜头变化拦截交付');
 const accept=async(type,text)=>{
   const answer=submit(text,type);await review();
   assert.equal(await el('#proposal-add').isEnabled(),true,type+' unavailable');
   await click('#proposal-add');await el('#dialog').waitFor({state:'hidden'});
   const result=(await answer).text;assert.match(result,/已由用户确认/);
   assert.ok(!result.includes(text));
 };
 await pick(2);
 const stale=submit('冲突','thread');await review();await pick(1);
 await click('#proposal-add');assert.match(await el('#proposal-error').textContent(),/变化/);
 await click('#proposal-deny');await el('#agent-result').waitFor();await deny(stale);await close();
 await settled();
 const failed=submit('不应保留','circle');await review();
 const oldCount=await frame.evaluate(()=>{
   const orig=showNotes;
   showNotes=()=>{showNotes=orig;throw Error('synthetic render failure')};
   return marks.length;
 });
 await click('#proposal-add');
 await el('#proposal-error').filter({hasText:'未写入'}).waitFor({timeout:5000});
 await deny(failed);
 assert.equal(await frame.evaluate(()=>marks.length),oldCount);
 await click('#dialog-close');await pick(1);
 const pen=await frame.evaluate(()=>{
   const pen={id:'mark-pen',anchor:null,lost:null,revisions:[{by:'local',at:1,kind:'pen',color:'mint',x:4,y:7,w:80,h:60,points:[[0,0],[1,1]]}]};
   marks.push(pen);notes[0].size={w:165,h:90};notes[0].collapsed=true;
   showNotes();persist();return pen;
 });
 await accept('circle','圈出待辨析概念');await accept('highlight','高亮证据');
 const signed=await frame.evaluate(()=>marks.at(-1).revisions[0]);
 assert.equal(signed.by,'agent');assert.equal(signed.session,'writer-session');assert.equal(signed.kind,'highlight');
 await click('#notes');await click('[data-mark-index="3"]');
 await el('#mark-color').selectOption('blue');await click('#mark-save');
 const edited=await frame.evaluate(()=>marks.at(-1).revisions.at(-1));
 assert.equal(edited.by,'local');assert.ok(!('ticket' in edited)&&!('session' in edited));
 await pick(2);await accept('thread','对照依据');
 const t=await frame.evaluate(()=>threads[0]);assert.equal(t.revisions.length,2);
 assert.equal(t.revisions[1].by,'agent');assert.equal(t.revisions[1].text,'对照依据');
 await click('#undo-layout');assert.equal(await frame.evaluate(()=>threads[0].revisions.length),1);
 await click('#redo-layout');assert.equal(await frame.evaluate(()=>threads[0].revisions.length),2);
 console.log('PASS 改选后禁止写入，署名圈画、高亮、连线修订可见，本地修改不继承身份，撤销与重做通过');
 await read('marks',null,'mark');
 const rev=await read('history',0,'revision');
 assert.ok(!JSON.stringify(rev).includes('旧文字绝不外发'));
 await frame.evaluate(()=>{addBlock([V.nodes[2].id],'局部排布外的节点');map.fit()});
 await settled();await pick(2);
 const state=()=>frame.evaluate(()=>({points:visible.map(id=>map.point(id)),count:notes.length}));
 const before=await state();
 const noMove=submit('无法排布','arrange');await review();
 await frame.evaluate(()=>{
   const arrange=map.arrange;
   map.arrange=(ids,preview)=>{
     if(preview)return arrange(ids,true);
     map.arrange=arrange;
     arrange(ids);
     return false;
   };
 });
 await click('#proposal-add');await deny(noMove);
 await el('#proposal-error').filter({hasText:'未写入'}).waitFor();
 assert.deepEqual(await state(),before);
 await click('#dialog-close');await pick(2);
 console.log('PASS 排布失败回滚位置及署名说明，客户端与工具均不报写入成功');
 await accept('arrange','整理证据');
 const after=await state();
 assert.equal(after.count,before.count+1);assert.deepEqual(after.points[0],before.points[0]);
 assert.notDeepEqual(after.points[1],before.points[1]);
 assert.equal(after.points.length,3);
 assert.deepEqual(after.points[2],before.points[2]);
 assert.equal(await frame.evaluate(()=>notes.at(-1).revisions[0].by),'agent');
 await click('#undo-layout');assert.deepEqual(await state(),before);
 await click('#redo-layout');assert.deepEqual(await state(),after);
 console.log('PASS 标记与历史逐项授权，局部排布及署名说明可一次撤销和重做');
 const prior=[...boards.values()][0];
 await click('#vault');await click('#vault-save');await el('#vault-consent').check();await click('#vault-confirm');
 await el('#vault').filter({hasText:'v'+(prior.revision+1)}).waitFor();
 const next=[...boards.values()][0];assert.equal(JSON.parse(next.text).schema,'atlas-workspace/9');
 assert.equal(next.previous.text,prior.text);
 frame=await remount();await click('#vault');await click('[data-load="0"]');await click('[data-act=apply-workspace]');
 assert.deepEqual(await frame.evaluate(()=>threads[0]),t);
 assert.deepEqual(await frame.evaluate(()=>marks.find(m=>m.id==='mark-pen')),pen);
 assert.equal(await frame.evaluate(()=>notes[0].collapsed),true);
 const threadIndex=await frame.evaluate(()=>notes.length+marks.length);
 const shared=await read('history',threadIndex,'revision');
 assert.equal(shared.body,'对照依据');assert.match(shared.title,/Agent/);
 for(const hidden of ['writer-session','临时对照',t.revisions[1].ticket])assert.ok(!JSON.stringify(shared).includes(hidden));
 console.log('PASS v9 实际宿主回调保存和新会话接续，批准一版不泄露其他修订、票据或会话号');
};
