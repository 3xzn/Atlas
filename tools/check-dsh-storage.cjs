// Run with the installed DSH Desktop Electron in Node mode. Only an isolated
// temporary directory is used, never the active profile.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const os=require('node:os');
const org=path.join(path.dirname(process.execPath),'resources/app.asar/node_modules/@deepseek-ai');
const {JsonStorageBackend}=require(path.join(org,'dsh-storage-json/lib/index.js'));
const {DomainFacility}=require(path.join(org,'dsh-storage-domain/lib/index.js'));
const {archiveService}=require('../dist/dsh-atlas/storage.js');
const make=folder=>{
 const json=new JsonStorageBackend(folder);
 const facility=new DomainFacility({storage:{backend:{get:()=>json}},emit(){},logger:console},{backend:'json'});
 const service=archiveService({get:name=>name==='storageDomain'?facility:undefined});
 return {run:(body,allowed=true)=>service.run(body,()=>allowed),close:async()=>{await service.close();await facility.closeAll()}};
};
const samples=new Map();
async function prepare(){
 for(const name of ['model','importers','presentation','notes','marks','threads','workspace'])require('../src/'+name+'.js');
 const camera={cx:0,cy:0,scale:1};
 const active={dataset:'personal',composing:true,expanded:false,layers:['recorded'],depth:1};
 const note={id:'note-local',x:1,y:2,anchor:null,lost:null,collapsed:true,size:{w:100,h:40},revisions:[{by:'local',at:0,text:'sample'}]};
 const composition={map:{locations:[],pins:[],cardOffsets:[],stamps:[],camera:null},cards:[],blocked:[],autoPreview:false,blocks:[],notes:[note]};
 for(const tag of ['first','last','interrupted','retry','A','B','C','X']){
   note.revisions[0].text=tag;
   samples.set(tag,await AtlasWorkspace.create({personal:AtlasModel.personal()},{composition},active,camera,{focus:null,reading:false,camera}));
 }
}
const payload=tag=>{assert.ok(samples.has(tag));return samples.get(tag)};
// Interrupt only a dedicated child writing a synthetic third revision.
// Never intercept the desktop process or write outside the fresh fixture.
const interruptions=['partial','before-rename','after-rename'];
async function interruptSave(folder,stage){
 assert.equal(path.dirname(folder),path.resolve(os.tmpdir()));
 assert.match(path.basename(folder),/^atlas-restart-[a-zA-Z0-9]{6}$/);
 assert.ok(interruptions.includes(stage));
 const service=make(folder);
 const {boards}=await service.run({action:'vaultList'});
 assert.equal(boards.length,1);
 const {id,revision}=boards[0];
 assert.equal(revision,2);
 assert.equal((await service.run({action:'vaultRead',id,revision})).text,payload('last'));
 const io=require('node:fs/promises'),{open,rename}=io;
 const temporary=file=>path.resolve(file).startsWith(folder+path.sep)&&file.endsWith('.tmp');
 io.open=async(file,...args)=>{
   const handle=await open(file,...args);
   if(stage==='partial'&&temporary(file)){
     const write=handle.writeFile.bind(handle);
     handle.writeFile=async data=>{
       assert.match(data,/interrupted/);
       await write(data.slice(0,Math.floor(data.length/2)));
       await handle.sync();
       process.exit(71);
     };
   }
   return handle;
 };
 io.rename=async(from,to)=>{
   if(!temporary(from))return rename(from,to);
   assert.match(fs.readFileSync(from,'utf8'),/interrupted/);
   if(stage==='before-rename')process.exit(72);
   await rename(from,to);
   if(stage==='after-rename')process.exit(73);
 };
 require('node:module').syncBuiltinESMExports();
 await service.run({action:'vaultSave',id,revision,text:payload('interrupted')});
 throw Error('Expected a JSON backend interruption at '+stage);
}
// A fresh Electron/Node process exits immediately after the host reports
// success. Do not run plugin cleanup or flush again before reopening.
async function writeThenExit(folder){
 assert.equal(path.dirname(folder),path.resolve(os.tmpdir()));
 assert.match(path.basename(folder),/^atlas-restart-[a-zA-Z0-9]{6}$/);
 assert.deepEqual(fs.readdirSync(folder),[]);
 const service=make(folder);
 const created=await service.run({action:'vaultCreate',name:'checkpoint',text:payload('first')});
 assert.equal(created.ok,true);
 const saved=await service.run({action:'vaultSave',id:created.board.id,revision:1,text:payload('last')});
 assert.equal(saved.board.revision,2);
 process.exit(0);
}
async function checkExit(stage){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-restart-'));
 let service;
 try{
   const {spawnSync}=require('node:child_process');
   function runChild(args,expected){
     const child=spawnSync(process.execPath,[__filename,...args],{
       env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},encoding:'utf8',windowsHide:true,timeout:30000
     });
     if(child.error)throw child.error;
     assert.equal(child.status,expected,child.stderr);
   }
   runChild(['--write-then-exit',folder],0);
   if(stage)runChild(['--interrupt',folder,stage],71+interruptions.indexOf(stage));
   service=make(folder);
   const {boards}=await service.run({action:'vaultList'});
   assert.equal(boards.length,1);
   const revision=stage==='after-rename'?3:2,id=boards[0].id;
   assert.equal(boards[0].revision,revision);
   const expected=revision===3?['interrupted','last']:['last','first'];
   for(const previous of [false,true]){
     const result=await service.run({action:'vaultRead',id,revision,previous});
     assert.equal(result.text,payload(expected[Number(previous)]));
   }
   const retry={action:'vaultSave',id,revision:2,text:payload('retry')};
   if(revision===3)assert.equal((await service.run(retry)).error,'conflict');
   const saved=await service.run({...retry,revision});
   assert.equal(saved.board.revision,revision+1);
   assert.equal((await service.run({action:'vaultRead',id,revision:revision+1,previous:true})).text,payload(expected[0]));
   console.log('PASS writer exit ('+(stage||'acknowledged')+'), recovered both revisions and resumed saving');
 }finally{await service?.close();fs.rmSync(folder,{recursive:true,force:true})}
}
async function test(){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-domain-'));
 let service=make(folder);
 try{
   assert.equal((await service.run({action:'vaultList'},false)).ok,false);
   assert.deepEqual(fs.readdirSync(folder),[]);
   const first=await service.run({action:'vaultCreate',text:payload('A'),name:'one'});
   assert.ok(first.ok,JSON.stringify(first));
   const id=first.board.id;
   const second=await service.run({action:'vaultCreate',text:payload('X'),name:'two'});
   await service.close();service=make(folder);
   const get=(revision,other=id,previous=false)=>service.run({action:'vaultRead',id:other,revision,previous});
   assert.equal((await get(1)).text,payload('A'));assert.equal((await get(1,second.board.id)).text,payload('X'));
   console.log('PASS DSH DomainFacility + JsonStorageBackend reopen distinct boards after remount');
   const save=tag=>service.run({action:'vaultSave',id,revision:1,text:payload(tag)});
   const writes=await Promise.all([save('B'),save('C')]);
   assert.equal(writes[0].board.revision,2);assert.equal(writes[1].error,'conflict');
   assert.equal((await get(2)).text,payload('B'));assert.equal((await get(2,id,true)).text,payload('A'));
   assert.equal((await service.run({action:'vaultDelete',id,revision:1})).error,'conflict');
   assert.equal((await service.run({action:'vaultDelete',id,revision:2})).ok,true);
   await service.close();service=make(folder);
   assert.equal((await get(2)).ok,false);assert.equal((await get(1,second.board.id)).text,payload('X'));
   console.log('PASS concurrent stale save/delete blocked; prior version retrievable; scoped removal durable');
 }finally{await service.close();fs.rmSync(folder,{recursive:true,force:true})}
}
const run=prepare().then(()=>process.argv[2]==='--write-then-exit'?writeThenExit(process.argv[3]):
 process.argv[2]==='--interrupt'?interruptSave(process.argv[3],process.argv[4]):
 test().then(async()=>{await checkExit();for(const stage of interruptions)await checkExit(stage)}));
run.catch(e=>{console.error(e);process.exitCode=1});
