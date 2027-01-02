// Exercise file installation in an isolated tree. Shell registration is covered
// separately by check-dsh-slots.cjs under the installed Electron runtime.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {packageAtlas} from './package-atlas.mjs';
import browser from '../test-browser.cjs';

const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const html='Atlas-自由画布.html';
const tmp=fs.mkdtempSync(join(tmpdir(),'atlas-install-'));
const old=process.argv[2]&&resolve(process.argv[2]); // optional trusted prior bundle
function verify(root){
 const manifest=read(join(root,'atlas-manifest.json'));
 for(const {path,sha256} of manifest.files){
   assert.ok(path.split('/').every(p=>p&&!/[:\\]/.test(p)&&p!=='.'&&p!=='..'));
   assert.equal(createHash('sha256').update(fs.readFileSync(join(root,path))).digest('hex'),sha256);
 }
 return manifest;
}
let b;
try{
 b=await browser.launch();
 for(const mode of ['standalone','dsh','bundle']){
   const stage=join(tmp,mode);
   const profile=fs.mkdtempSync(join(tmp,'profile-'));
   const app=join(profile,'atlas'),prior=join(profile,'prior'),next=join(profile,'next');
   const sibling=join(profile,'inquiry'),archive=join(profile,'my.atlas.json');
   fs.writeFileSync(sibling,'unrelated');fs.writeFileSync(archive,'personal');
   const {manifest}=packageAtlas(mode,stage);
   if(old){
     const previous=verify(old);
     assert.equal(previous.mode,'bundle');
     assert.notEqual(previous.version,manifest.version);
     // A release can add or remove files. Reconstruct each prior mode from
     // its own verified manifest, never from the next version's file list.
     const files=previous.files.filter(e=>mode==='bundle'||e.path.startsWith('dsh-atlas/')===(mode==='dsh')).map(prev=>{
       const path=mode==='dsh'?prev.path.slice('dsh-atlas/'.length):prev.path;
       fs.mkdirSync(join(app,...path.split('/').slice(0,-1)),{recursive:true});
       fs.copyFileSync(join(old,prev.path),join(app,path));
       return {path,sha256:prev.sha256};
     });
     fs.writeFileSync(join(app,'atlas-manifest.json'),JSON.stringify({mode,version:previous.version,files}));
   }else fs.cpSync(stage,app,{recursive:true});
   async function check(){
     const installed=verify(app);
     if(mode!=='standalone'){
       const dir=mode==='dsh'?app:join(app,'dsh-atlas');
       assert.equal(read(join(dir,'package.json')).version,installed.version);
       assert.match(fs.readFileSync(join(dir,'client.js'),'utf8'),/atlas-connect-v1/);
     }
     if(mode!=='dsh'){
       const p=await b.newPage({offline:true});
       await p.goto(pathToFileURL(join(app,html)).href);
       await p.click('#compose',{timeout:5000});
       assert.equal(await p.evaluate(()=>composing),true);await p.close();
     }
     return installed.version;
   }
   const from=await check();
   fs.cpSync(stage,next,{recursive:true});verify(next);
   fs.renameSync(app,prior);fs.renameSync(next,app);
   assert.equal(await check(),manifest.version);
   fs.rmSync(app,{recursive:true});fs.renameSync(prior,app);
   assert.equal(await check(),from);
   fs.rmSync(app,{recursive:true});
   assert.deepEqual(fs.readdirSync(profile).sort(),['inquiry','my.atlas.json']);
   assert.equal(fs.readFileSync(sibling,'utf8'),'unrelated');
   assert.equal(fs.readFileSync(archive,'utf8'),'personal');
   console.log('PASS',mode,from,'→',manifest.version,'→',from,'卸载保留相邻文件与用户档案');
 }
}finally{
 try{await b?.close()}finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
