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
const payload=tag=>JSON.stringify({schema:'atlas-workspace/3',sources:[],presentation:{},checksum:tag});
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
async function checkExit(){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-restart-'));
 let service;
 try{
   const {spawnSync}=require('node:child_process');
   const child=spawnSync(process.execPath,[__filename,'--write-then-exit',folder],{
     env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},encoding:'utf8',windowsHide:true,timeout:30000
   });
   if(child.error)throw child.error;
   assert.equal(child.status,0,child.stderr);
   service=make(folder);
   const {boards}=await service.run({action:'vaultList'});
   assert.equal(boards.length,1);
   assert.equal(boards[0].revision,2);
   for(const previous of [false,true]){
     const result=await service.run({action:'vaultRead',id:boards[0].id,revision:2,previous});
     assert.equal(result.text,payload(previous?'first':'last'));
   }
   console.log('PASS acknowledged current and prior versions survive writer process exit without teardown');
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
const run=process.argv[2]==='--write-then-exit'?writeThenExit(process.argv[3]):test().then(checkExit);
run.catch(e=>{console.error(e);process.exitCode=1});
