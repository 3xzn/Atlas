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
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-domain-'));
const make=()=>{
 const json=new JsonStorageBackend(folder);
 const facility=new DomainFacility({storage:{backend:{get:()=>json}},emit(){},logger:console},{backend:'json'});
 const service=archiveService({get:name=>name==='storageDomain'?facility:undefined});
 return {run:(body,allowed=true)=>service.run(body,()=>allowed),close:async()=>{await service.close();await facility.closeAll()}};
};
const payload=tag=>JSON.stringify({schema:'atlas-workspace/3',sources:[],presentation:{},checksum:tag});
async function test(){
 let service=make();
 try{
   assert.equal((await service.run({action:'vaultList'},false)).ok,false);
   assert.deepEqual(fs.readdirSync(folder),[]);
   const first=await service.run({action:'vaultCreate',text:payload('A'),name:'one'});
   assert.ok(first.ok,JSON.stringify(first));
   const id=first.board.id;
   const second=await service.run({action:'vaultCreate',text:payload('X'),name:'two'});
   await service.close();service=make();
   const get=(revision,other=id,previous=false)=>service.run({action:'vaultRead',id:other,revision,previous});
   assert.equal((await get(1)).text,payload('A'));assert.equal((await get(1,second.board.id)).text,payload('X'));
   console.log('PASS DSH DomainFacility + JsonStorageBackend reopen distinct boards after remount');
   const save=tag=>service.run({action:'vaultSave',id,revision:1,text:payload(tag)});
   const writes=await Promise.all([save('B'),save('C')]);
   assert.equal(writes[0].board.revision,2);assert.equal(writes[1].error,'conflict');
   assert.equal((await get(2)).text,payload('B'));assert.equal((await get(2,id,true)).text,payload('A'));
   assert.equal((await service.run({action:'vaultDelete',id,revision:1})).error,'conflict');
   assert.equal((await service.run({action:'vaultDelete',id,revision:2})).ok,true);
   await service.close();service=make();
   assert.equal((await get(2)).ok,false);assert.equal((await get(1,second.board.id)).text,payload('X'));
   console.log('PASS concurrent stale save/delete blocked; prior version retrievable; scoped removal durable');
 }finally{await service.close();fs.rmSync(folder,{recursive:true,force:true})}
}
test().catch(e=>{console.error(e);process.exitCode=1});
