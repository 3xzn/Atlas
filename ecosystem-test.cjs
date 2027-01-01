const {launch,htmlURL}=require('./test-browser.cjs');
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
function book(){
 const text='前文😀这句是原文。未选私有尾段';
 const hash=createHash('sha1').update(text).digest('hex');
 return {format:'sr.reading/1',title:'合成试读',id:'test',
   books:[{id:'b',title:'断句',blocks:[{id:'b/b001-01',text,page:7}]}],
   paragraphs:[{id:'段一',text:'这一段根据何在？',revision:'r1',refs:['c1']}],
   citations:[{id:'c1',block:'b/b001-01',quote:'这句是原文。',source:'ir:v1:b/b001-01@'+hash+':3-9'}]};
}
async function test({data=book(),graph,original,snapshot}={}){
 const b=await launch();
 try{
 const p=await b.newPage({offline:true,viewport:{width:1280,height:840}});
 p.setDefaultTimeout(4500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('network')});
 const file=(selector,data)=>p.locator(selector).setInputFiles({name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 const click=s=>p.click(s),close=()=>click('[data-act="dismiss-local"]');
 const open=async(data,kind)=>{
   await p.goto(htmlURL());await p.reload();
   await file('#local-file',data);await close();
   await p.evaluate(kind=>{
     const node=V.nodes.find(n=>kind==='ground'?n.kind==='ground':n.rawKind===kind);
     if(!node)throw Error(kind);
     choose(node.id,{action:'read'});
   },kind);
 };
 const state=()=>p.evaluate(()=>({focus:S.focus,cam:map.camera(),cards:[...cards],scroll:$('details').scrollTop,readingD}));
 const inspect=async()=>{
   const button=p.locator('[data-act="inspect-original"]');
   await button.scrollIntoViewIfNeeded();const before=await state();await button.click();return before;
 };
 const back=async before=>{
   await close();assert.deepEqual(await state(),before);
   await p.waitForFunction(()=>!document.querySelector('#original-result'));
 };
 const mark=()=>p.locator('#original-body mark').innerText();
 const reject=async value=>{
   await file('#original-file',value);
   await p.locator('#original-result').filter({hasText:'无法核对'}).waitFor();
   assert.equal(await p.locator('#original-note').count(),0);
 };
 await open(data,'citation');
 let before=await inspect();
 assert.equal(await mark(),data.citations[0].quote);
 assert.match(await p.textContent('#original-result'),/这一段根据/);
 await back(before);
 await inspect();await click('#original-note');
 assert.match(await p.inputValue('#note-text'),/原文码点 \[3, 9\)/);
 await click('#save-note');
 assert.equal(await p.evaluate(()=>notes[0].anchor===V.nodes.find(n=>n.citation)?.id),true);
 await click('#save-presentation');await click('[data-act="preview-workspace"]');
 await p.check('#workspace-consent');
 const saved=p.waitForEvent('download');
 await click('[data-act="download-workspace"]');
 const workspace=JSON.parse(require('node:fs').readFileSync(await (await saved).path(),'utf8'));
 await p.reload();await file('#local-file',workspace);await click('[data-act="apply-workspace"]');
 assert.ok(await p.evaluate(()=>notes.length===1&&V.byId.get(notes[0].anchor)?.citation==='c1'));
 assert.doesNotMatch(await p.evaluate(()=>{previewEdition(true);return $('edition-preview').innerText}),/未选私有尾段/);
 for(const mode of ['changed','missing','offset']){
   const copy=structuredClone(data);
   if(mode==='changed')copy.books[0].blocks[0].text+='新';
   if(mode==='missing')copy.books[0].blocks=[];
   if(mode==='offset')copy.citations[0].quote='假';
   await open(copy,'citation');await inspect();
   await p.locator('#original-result').filter({hasText:/版本变化|缺少原文块|不符/}).waitFor();
   assert.equal(await p.locator('#original-body').count(),0);
 }
 console.log('PASS 第二读者按版本和码点核对，回到原视图，起草关联便签，拒绝变化、缺块与错引');
 graph??={version:1,questions:[{id:'q1',text:'问题',quote:'能否确认这条引文？',source:'he_asked',tags:[],lines:[]}],grounds:[],relations:[]};
 original??={version:1,id:'q1',questionId:'q1',sessionId:'private-session',user:{id:'m1',sessionId:'private-session',match:'quote',text:'前文。能否确认这条引文？后文。'}};
 await open(graph,'question');before=await inspect();
 await reject({...original,questionId:'other'});
 await reject({...original,user:{...original.user,match:'candidate'}});
 await file('#original-file',original);assert.equal(await mark(),graph.questions[0].quote);
 await back(before);
 assert.ok(!await p.evaluate(()=>document.body.innerText.includes('后文。')));
 console.log('PASS DSH 对照单条原话，拒绝候选和跨记录结果，关闭清除');
 snapshot??=await p.evaluate(()=>{
   const items=[{v:'0.6',id:'event1',seq:1,at:1,actor:'learner',role:'owner',via:'codex',writer:'codex.windows',
    op:'say',args:{kind:'experience',text:'这条证据能否支持结论？',links:[],origin:{authority:'codex.confirmed',source:'question',revision:'opening',part:'["private-session","private-turn"]'}}}];
   const {heads,statements}=CoreV06Projection.project(items);
   return {through:1,items,heads,statements};
 });
 const answers=structuredClone(graph);
 answers.questions[0].lines=[{id:'l1',answer:'a1',status:'open',reason:'来源',result:'概括',open:'',grounds:[]}];
 await open(answers,'line');before=await inspect();
 const one={version:1,id:'l1',answerId:'a1',messageId:'m2',answerSessionId:'s',
   assistant:{id:'m2',text:'回答原话',sessionId:'s',match:'id'}};
 await reject({...one,answerId:'a2'});
 await reject({...one,assistant:{...one.assistant,match:'candidate'}});
 await file('#original-file',one);assert.equal(await mark(),'回答原话');await back(before);
 console.log('PASS DSH 理解线按回答记录和消息核对，候选回答不作原件');
 const linked=structuredClone(graph);
 linked.grounds=[{id:'ground1',source:data.citations[0].source,status:'active',text:'根据'}];
 await open(linked,'ground');
 before=await inspect();
 await reject({...data,citations:[]});
 await file('#original-file',data);assert.equal(await mark(),data.citations[0].quote);
 await back(before);
 console.log('PASS DSH 根据跨文件核对第二读者原文，缺少引文时拒绝');
 await open(snapshot,'experience');before=await inspect();
 await reject({error:'DENIED'});
 const changed=structuredClone(snapshot);changed.items[0].args.origin.part='["another","turn"]';
 await reject(changed);
 const differentTime=structuredClone(snapshot);differentTime.items[0].at++;
 await reject(differentTime);
 await file('#original-file',snapshot);
 assert.equal(await mark(),snapshot.items[0].args.text);
 await p.evaluate(()=>{
   const node=$('original-body').querySelector('mark').firstChild;
   getSelection().setBaseAndExtent(node,2,node,4);
 });
 await click('#original-note');
 assert.match(await p.inputValue('#note-text'),/^「证据」/);
 assert.doesNotMatch(await p.inputValue('#note-text'),/private-session|private-turn/);
 console.log('PASS Codex 原记录核对，拒绝换会话，手选摘录不包含会话字段');
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
}
module.exports=test;test.book=book;
if(require.main===module)test().catch(e=>{console.error(e);process.exitCode=1});
