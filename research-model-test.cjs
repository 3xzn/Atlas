'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
require('./src/model.js');
require('./src/importers.js');
require('./src/presentation.js');
require('./src/notes.js');
require('./src/marks.js');
require('./src/threads.js');
require('./src/workspace.js');

const {validate:validateMarks,MAX_MARKS,MAX_REVISIONS}=globalThis.AtlasMarks;
const {validate:validateThreads}=globalThis.AtlasThreads;
const {validAgent}=globalThis.AtlasNotes;
const {create,parse,accepts}=globalThis.AtlasWorkspace;
const ids=new Set(['node-a','node-b','node-c']);
const TICKET='01234567-89ab-cdef-0123-456789abcdef';
const MAX_TIME=8640000000000000;
const isChineseError=error=>error instanceof Error&&/[\u4e00-\u9fff]/.test(error.message);
const without=(object,key)=>{const copy={...object};delete copy[key];return copy};

const agent=over=>({by:'agent',session:'session-atlas-1',preset:'research',ticket:TICKET,at:0,text:'Agent 署名说明',...over});
const markRev=over=>({by:'local',at:0,kind:'highlight',color:'amber',x:1.5,y:-2,w:10,h:4,...over});
const markAgentRev=over=>({...agent(),kind:'circle',color:'blue',x:-3,y:4,w:12,h:8,...over});
const mark=over=>({id:'mark-a',anchor:null,lost:null,revisions:[markRev()],...over});
const threadRev=over=>({by:'local',at:0,text:'相关',...over});
const threadAgentRev=over=>agent(over);
const thread=over=>({id:'thread-a',from:'node-a',to:'node-b',lost:[],revisions:[threadRev()],...over});

test('marks accept valid signed revisions only when the third argument is true',()=>{
 const list=[mark({id:'mark-mixed',revisions:[
   markRev(),
   markAgentRev({text:'字'.repeat(300),at:MAX_TIME,kind:'highlight',color:'rose',x:-1e8,y:1e8,w:1e8,h:1e-6}),
   markAgentRev({at:0,kind:'circle',color:'mint',x:0,y:0,w:0.5,h:2})
 ]})];
 const snapshot=structuredClone(list);
 assert.equal(validateMarks(list,ids,true),list);
 assert.deepEqual(list,snapshot);
 const full=Array.from({length:MAX_MARKS},(_,i)=>mark({id:`mark-${i}`,revisions:Array.from({length:MAX_REVISIONS},(_,j)=>markAgentRev({at:j}))}));
 assert.equal(validateMarks(full,ids,true),full);
 assert.equal(validateMarks([],ids,true).length,0);
 const signed=[mark({revisions:[markAgentRev()]})];
 assert.throws(()=>validateMarks(signed,ids),isChineseError);
 assert.throws(()=>validateMarks(signed,ids,false),isChineseError);
 for(const flag of [null,0,1,'true',{},[]])assert.throws(()=>validateMarks(signed,ids,flag),isChineseError);
});

test('marks reject malformed agent revisions even when enabled',()=>{
 const bad=revisions=>assert.throws(()=>validateMarks([mark({revisions})],ids,true),isChineseError);
 const base=markAgentRev();
 for(const key of Object.keys(base))bad([without(base,key)]);
 bad([{...base,extra:true}]);
 bad([markRev({by:'agent'})]);
 bad([{...markRev(),text:'本地标记没有文字字段'}]);
 bad([{...base,session:'x'.repeat(201)}]);
 for(const by of ['local','AGENT',null])bad([markAgentRev({by})]);
 for(const session of ['','x'.repeat(201),5,null])bad([markAgentRev({session})]);
 for(const preset of ['','x'.repeat(201),5,null])bad([markAgentRev({preset})]);
 for(const ticket of ['a'.repeat(35),'a'.repeat(37),'A'.repeat(36),'z'.repeat(36),123,null])bad([markAgentRev({ticket})]);
 for(const at of [-1,MAX_TIME+1,1.5,NaN,Infinity,'0',null])bad([markAgentRev({at})]);
 for(const text of ['',' \n\t',5,null,'字'.repeat(301)])bad([markAgentRev({text})]);
 for(const kind of ['underline','',null])bad([markAgentRev({kind})]);
 for(const color of ['red','AMBER','violet',null])bad([markAgentRev({color})]);
 for(const key of ['x','y'])
  for(const value of [-1e8-1,1e8+1,Infinity,-Infinity,NaN,'0',null])
   bad([markAgentRev({[key]:value})]);
 for(const key of ['w','h'])
  for(const value of [0,-1,1e8+1,Infinity,-Infinity,NaN,'1',null])
   bad([markAgentRev({[key]:value})]);
 bad(Array.from({length:MAX_REVISIONS+1},(_,i)=>markAgentRev({at:i})));
 const mixed=[mark({revisions:[markRev(),markAgentRev()]})];
 assert.equal(validateMarks(mixed,ids,true),mixed);
});

test('threads accept valid signed revisions only when enabled and keep local rules',()=>{
 const list=[thread({id:'thread-mixed',from:'node-a',to:'node-b',lost:['node-b'],revisions:[
   threadRev({text:'字'.repeat(300)}),
   threadAgentRev({text:'字'.repeat(300),at:MAX_TIME}),
   threadAgentRev({at:0,text:'\t\n'+'字'.repeat(298)})
 ]})];
 const snapshot=structuredClone(list);
 assert.equal(validateThreads(list,ids,true),list);
 assert.deepEqual(list,snapshot);
 const signed=[thread({revisions:[threadAgentRev()]})];
 assert.throws(()=>validateThreads(signed,ids),isChineseError);
 assert.throws(()=>validateThreads(signed,ids,false),isChineseError);
 for(const flag of [null,0,1,'true',{},[]])assert.throws(()=>validateThreads(signed,ids,flag),isChineseError);
 const localLong=[thread({revisions:[threadRev({text:'x'.repeat(300)})]})];
 assert.equal(validateThreads(localLong,ids,true),localLong);
 assert.throws(()=>validateThreads([thread({revisions:[threadRev({text:'x'.repeat(301)})]})],ids,true),isChineseError);
 assert.throws(()=>validateThreads([thread({revisions:[{...threadRev(),session:'session-atlas-1'}]})],ids,true),isChineseError);
});

test('threads reject malformed agent revisions even when enabled',()=>{
 const bad=revisions=>assert.throws(()=>validateThreads([thread({revisions})],ids,true),isChineseError);
 const base=threadAgentRev();
 for(const key of Object.keys(base))bad([without(base,key)]);
 bad([{...base,extra:true}]);
 bad([{...base,by:'local'}]);
 for(const by of ['local','AGENT',null])bad([threadAgentRev({by})]);
 for(const session of ['','x'.repeat(201),5,null])bad([threadAgentRev({session})]);
 for(const preset of ['','x'.repeat(201),5,null])bad([threadAgentRev({preset})]);
 for(const ticket of ['a'.repeat(35),'a'.repeat(37),'A'.repeat(36),'z'.repeat(36),123,null])bad([threadAgentRev({ticket})]);
 for(const at of [-1,MAX_TIME+1,1.5,NaN,Infinity,'0',null])bad([threadAgentRev({at})]);
 for(const text of ['',' \n\t',5,null,'字'.repeat(301)])bad([threadAgentRev({text})]);
 bad(Array.from({length:MAX_REVISIONS+1},(_,i)=>threadAgentRev({at:i})));
 assert.equal(validAgent(threadAgentRev()),true);
});

const D={personal:globalThis.AtlasModel.personal()};
const active={dataset:'personal',composing:true,expanded:false,layers:['recorded','derived'],depth:1};
const camera={cx:0,cy:0,scale:1};
const view={focus:null,reading:false,camera};
const layout=parts=>({composition:{
 map:{locations:[],pins:[],cardOffsets:[],stamps:[],camera:null},
 cards:[],blocked:[],autoPreview:false,blocks:[],...parts
}});
const save=async parts=>JSON.parse(await create(D,layout(parts),active,camera,view));
const sign=file=>{
 const {checksum,...payload}=file;
 return {...payload,checksum:crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')};
};
const noteAgent={id:'note-a',x:0,y:0,anchor:null,lost:null,revisions:[agent({text:'便签的 Agent 署名文字'})]};
const localMark=mark({id:'mark-a'});
const signedMark=mark({id:'mark-signed',revisions:[markRev(),markAgentRev({text:'标记的 Agent 署名文字'})]});
const localThread=thread({id:'thread-a',from:'node-a',to:'node-b',lost:['node-a','node-b']});
const signedThread=thread({id:'thread-signed',from:'node-a',to:'node-b',lost:['node-a','node-b'],revisions:[threadAgentRev({text:'连线的 Agent 署名文字'}),threadRev({at:5})]});

test('workspace saves v7 only when a mark or thread revision is signed by agent',async()=>{
 let file=await save({notes:[noteAgent],marks:[localMark],threads:[localThread]});
 assert.equal(file.schema,'atlas-workspace/6');
 let parsed=await parse(JSON.stringify(file),D);
 assert.deepEqual(parsed.layouts.composition.notes,[noteAgent]);
 assert.deepEqual(parsed.layouts.composition.marks,[localMark]);
 assert.deepEqual(parsed.layouts.composition.threads,[localThread]);

 file=await save({notes:[noteAgent]});
 assert.equal(file.schema,'atlas-workspace/4');
 assert.deepEqual((await parse(JSON.stringify(file),D)).layouts.composition.notes,[noteAgent]);

 const oldSigned=mark({id:'mark-old-signed',revisions:[markAgentRev({text:'旧版由 Agent 修订'}),markRev({at:5})]});
 file=await save({marks:[oldSigned],threads:[]});
 assert.equal(file.schema,'atlas-workspace/7');
 assert.ok(Array.isArray(file.notes)&&Array.isArray(file.marks)&&Array.isArray(file.threads));
 assert.deepEqual(file.notes,[]);
 assert.deepEqual(file.threads,[]);
 assert.deepEqual(file.marks,[oldSigned]);
 parsed=await parse(JSON.stringify(file),D);
 assert.deepEqual(parsed.layouts.composition.notes,[]);
 assert.deepEqual(parsed.layouts.composition.marks,[oldSigned]);
 assert.deepEqual(parsed.layouts.composition.threads,[]);

 file=await save({threads:[signedThread]});
 assert.equal(file.schema,'atlas-workspace/7');
 assert.ok(Array.isArray(file.notes)&&Array.isArray(file.marks)&&Array.isArray(file.threads));
 assert.deepEqual(file.notes,[]);
 assert.deepEqual(file.marks,[]);
 assert.deepEqual(file.threads,[signedThread]);
 parsed=await parse(JSON.stringify(file),D);
 assert.deepEqual(parsed.layouts.composition.notes,[]);
 assert.deepEqual(parsed.layouts.composition.marks,[]);
 assert.deepEqual(parsed.layouts.composition.threads,[signedThread]);

 file=await save({notes:[noteAgent],marks:[localMark,signedMark],threads:[localThread,signedThread]});
 assert.equal(file.schema,'atlas-workspace/7');
 parsed=await parse(JSON.stringify(file),D);
 assert.deepEqual(parsed.layouts.composition.notes,[noteAgent]);
 assert.deepEqual(parsed.layouts.composition.marks,[localMark,signedMark]);
 assert.deepEqual(parsed.layouts.composition.threads,[localThread,signedThread]);
});

test('v7 requires the three arrays, accepts empty ones, and enforces signed revision rules',async()=>{
 const base=await save({notes:[noteAgent],marks:[signedMark],threads:[signedThread]});
 assert.equal(base.schema,'atlas-workspace/7');
 assert.ok(accepts('atlas-workspace/7'));
 for(const key of ['notes','marks','threads']){
  const missing={...base};delete missing[key];
  await assert.rejects(()=>parse(JSON.stringify(sign(missing)),D),isChineseError);
  for(const value of [null,{},'x',4])await assert.rejects(()=>parse(JSON.stringify(sign({...base,[key]:value})),D),isChineseError);
 }
 const empty=sign({...base,notes:[],marks:[],threads:[]});
 const emptyParsed=await parse(JSON.stringify(empty),D);
 assert.deepEqual(emptyParsed.layouts.composition.notes,[]);
 assert.deepEqual(emptyParsed.layouts.composition.marks,[]);
 assert.deepEqual(emptyParsed.layouts.composition.threads,[]);
 await assert.rejects(()=>parse(JSON.stringify(sign({...base,extra:1})),D),isChineseError);

 const longMark=structuredClone(base);
 longMark.marks[0].revisions.find(r=>r.by==='agent').text='字'.repeat(301);
 await assert.rejects(()=>parse(JSON.stringify(sign(longMark)),D),isChineseError);
 const extraMark=structuredClone(base);
 extraMark.marks[0].revisions.find(r=>r.by==='agent').extra=true;
 await assert.rejects(()=>parse(JSON.stringify(sign(extraMark)),D),isChineseError);
 const missingMark=structuredClone(base);
 delete missingMark.marks[0].revisions.find(r=>r.by==='agent').ticket;
 await assert.rejects(()=>parse(JSON.stringify(sign(missingMark)),D),isChineseError);

 const longThread=structuredClone(base);
 longThread.threads[0].revisions.find(r=>r.by==='agent').text='字'.repeat(301);
 await assert.rejects(()=>parse(JSON.stringify(sign(longThread)),D),isChineseError);
 const invalidThread=structuredClone(base);
 invalidThread.threads[0].revisions.find(r=>r.by==='agent').session='';
 await assert.rejects(()=>parse(JSON.stringify(sign(invalidThread)),D),isChineseError);
 const ticketThread=structuredClone(base);
 ticketThread.threads[0].revisions.find(r=>r.by==='agent').ticket='A'.repeat(36);
 await assert.rejects(()=>parse(JSON.stringify(sign(ticketThread)),D),isChineseError);

 const tampered=structuredClone(base);
 tampered.marks[0].revisions[0].x+=1;
 await assert.rejects(()=>parse(JSON.stringify(tampered),D),isChineseError);
});

test('v1 through v6 stay accepted and older versions do not gain agent revisions',async()=>{
 for(let version=1;version<=9;version++)assert.equal(accepts('atlas-workspace/'+version),true);
 for(const version of ['0','10','7x',''])assert.equal(accepts('atlas-workspace/'+version),false);

 const v6=await save({notes:[],marks:[localMark],threads:[localThread]});
 assert.equal(v6.schema,'atlas-workspace/6');
 await parse(JSON.stringify(v6),D);
 await assert.rejects(()=>parse(JSON.stringify(sign({...v6,marks:[signedMark]})),D),isChineseError);
 await assert.rejects(()=>parse(JSON.stringify(sign({...v6,threads:[signedThread]})),D),isChineseError);

 const v5=await save({marks:[localMark]});
 assert.equal(v5.schema,'atlas-workspace/5');
 await parse(JSON.stringify(v5),D);
 await assert.rejects(()=>parse(JSON.stringify(sign({...v5,marks:[signedMark]})),D),isChineseError);
 assert.deepEqual((await parse(JSON.stringify(sign({...v5,notes:[noteAgent]})),D)).layouts.composition.notes,[noteAgent]);

 const v4=await save({notes:[noteAgent]});
 assert.equal(v4.schema,'atlas-workspace/4');
 await assert.rejects(()=>parse(JSON.stringify(sign({...v4,marks:[localMark]})),D),isChineseError);
 const localOnly=await save({notes:[{id:'note-local',x:1,y:2,anchor:null,lost:null,revisions:[{by:'local',at:0,text:'本地便签'}]}]});
 assert.equal(localOnly.schema,'atlas-workspace/3');
 await parse(JSON.stringify(localOnly),D);
 const raw=fs.readFileSync(path.join(__dirname,'test-data/dsh-v7-graph-data.json'),'utf8');
 const localD={...D,'local-1':globalThis.AtlasWorkspace.source(raw,'local-1','快照 1')};
 const localActive={...active,dataset:'local-1'};
 const v2=JSON.parse(await create(localD,layout({notes:[{id:'note-local',x:1,y:2,anchor:null,lost:null,revisions:[{by:'local',at:0,text:'本地便签'}]}]}),localActive,camera,view));
 assert.equal(v2.schema,'atlas-workspace/2');
 await parse(JSON.stringify(v2),localD);
 const v3=await save({notes:[{id:'note-text',kind:'text',x:1,y:2,anchor:null,lost:null,revisions:[{by:'local',at:0,text:'自由文字'}]}]});
 assert.equal(v3.schema,'atlas-workspace/3');
 await parse(JSON.stringify(v3),D);
 const empty=JSON.parse(await create(localD,layout({}),localActive,camera,view));
 assert.equal(empty.schema,'atlas-workspace/1');
 await parse(JSON.stringify(empty),localD);
});

test('DSH validates v1–9, rejects corruption and rechecks permission before commit',async()=>{
 const {archiveService}=await import(pathToFileURL(path.join(__dirname,'dist/dsh-atlas/storage.js')).href);
 const rows=new Map();
 const table={
  get:key=>rows.get(key),
  entries:()=>rows.entries(),
  put:async(key,value)=>{rows.set(key,value)},
  delete:async key=>{rows.delete(key)}
 };
 let openedSpec;
 const storageDomain={open:async spec=>{openedSpec=spec;return {table:()=>table,close:async()=>{}}}};
 const service=archiveService({get:name=>name==='storageDomain'?storageDomain:undefined});
 const run=input=>service.run(input,()=>true);
 try{
  const v7=await save({marks:[signedMark]});
  const text=JSON.stringify(v7);
  const created=await run({action:'vaultCreate',name:'v7 存档',text});
  assert.equal(created.ok,true);
  assert.equal(created.board.revision,1);
  assert.equal(openedSpec.name,'atlas_workspaces');
  const read=await run({action:'vaultRead',id:created.board.id,revision:1});
  assert.equal(read.ok,true);
  assert.equal(read.text,text);
  const updated=JSON.stringify(v7,null,2);
  const saved=await run({action:'vaultSave',id:created.board.id,revision:1,text:updated});
  assert.equal(saved.ok,true);
  assert.equal(saved.board.revision,2);
  const previous=await run({action:'vaultRead',id:created.board.id,revision:2,previous:true});
  assert.equal(previous.text,text);
  const raw=fs.readFileSync(path.join(__dirname,'test-data/dsh-v7-graph-data.json'),'utf8');
  const localD={...D,'local-1':AtlasWorkspace.source(raw,'local-1','快照 1')};
  const local=parts=>create(localD,layout(parts),{...active,dataset:'local-1'},camera,view);
  const note={id:'note-local',x:1,y:2,anchor:null,lost:null,revisions:[{by:'local',at:0,text:'本地便签'}]};
  const sized={...note,size:{w:200,h:90}};
  const pen=mark({revisions:[markRev({kind:'pen',points:[[0,0],[1,1]]})]});
  validateMarks([pen],ids,true,true);
  for(const invalidPen of [{anchor:'node-a'},{lost:'node-a'},{revisions:[...pen.revisions,markRev()]},{revisions:[markAgentRev(),...pen.revisions]}]){
   assert.throws(()=>validateMarks([{...pen,...invalidPen}],ids,true,true),isChineseError);
  }
  const v8=await save({notes:[sized],marks:[pen]});
  const v9=await save({notes:[{...sized,collapsed:true}],marks:[pen]});
  const files=[JSON.parse(await local({})),JSON.parse(await local({notes:[note]})),
    await save({notes:[note]}),await save({notes:[noteAgent]}),await save({marks:[localMark]}),
    await save({threads:[localThread]}),v7,v8,v9];
  for(const [index,file] of files.entries()){
   assert.equal(file.schema,'atlas-workspace/'+(index+1));
   const text=JSON.stringify(file);
   const result=await run({action:'vaultCreate',name:file.schema,text});
   assert.equal(result.ok,true,file.schema+' '+result.error);
   assert.equal((await run({action:'vaultRead',id:result.board.id,revision:1})).text,text);
   await parse(text,D);
  }
  const invalid=[
    {...v9,checksum:'bad'},sign({...v9,schema:v8.schema}),sign({...v8,schema:v7.schema}),
    sign({...v9,notes:[{...sized,collapsed:false}]}),
    sign({...v8,notes:[{...sized,size:{w:63,h:99}}]}),
    sign({...v8,marks:[mark({revisions:[markRev({kind:'pen',points:[[0,0],[1,2]]})]})]}),
    sign({...v8,marks:[mark({revisions:[markAgentRev({kind:'pen'})]})]}),
    sign({...files[0],sources:[{id:'local-1',raw:'{}'}]})
  ];
  for(const file of invalid){
   const text=JSON.stringify(file);
   await assert.rejects(()=>parse(text,D));
   const result=await run({action:'vaultSave',id:created.board.id,revision:2,text});
   assert.equal(result.error,'invalid');
  }
  let checks=0;
  const revoked=await service.run({action:'vaultSave',id:created.board.id,revision:2,text:JSON.stringify(v9)},()=>++checks<3);
  assert.equal(revoked.error,'unavailable');
  assert.equal((await run({action:'vaultRead',id:created.board.id,revision:2})).text,updated);
  assert.equal((await run({action:'vaultRead',id:created.board.id,revision:2,previous:true})).text,text);
  for(const schema of ['atlas-workspace/0','atlas-workspace/10','atlas-workspace/7x']){
   const result=await run({action:'vaultCreate',name:'无效版本',text:JSON.stringify({schema,sources:[],presentation:{},checksum:'x'})});
   assert.equal(result.ok,false);
   assert.equal(result.error,'invalid');
  }
 }finally{await service.close()}
});
