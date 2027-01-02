// Requires a trusted DSH Inquiry checkout with its bundled runtime-core.
// Only synthetic sessions in a new directory. No installed profile or migration.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {context} from '../adapters/record-context.mjs';
import '../src/importers.js';
import '../src/workspace.js';
import '../src/records.js';
const root=process.argv[2];
if(!root)throw Error('Pass a trusted DSH Inquiry checkout');
const mod=file=>import(pathToFileURL(resolve(root,file)));
const {acquire}=await mod('runtime.js');
const {openMemory}=await mod('memory.js');
const {openLibrary}=await mod('library.js');
const {collect}=await mod('examples/atlas/export.mjs');
const homeDir=mkdtempSync(join(tmpdir(),'atlas-v7-'));
const sources={},registry=AtlasRecords.catalog(sources,{});
const scope={library:'fixture',space:'demo',actor:'owner'};
async function use(action){
 const handle=await acquire({},{homeDir},'preset');
 try{
   const m=openMemory(handle.config);
   try{
     await handle.config.enterSession({session:{header:{id:'s',agentPreset:'inquiry'}}});
     const db=new DatabaseSync(m.dbPath,{readOnly:true});
     try{
       assert.equal(db.prepare('PRAGMA user_version').get().user_version,7);
       const count=()=>db.prepare('SELECT count(*) n FROM ic_revision').get().n;
       const exportGraph=()=>{
         const reader=openLibrary(m.dbPath,{snapshot:true});
         try{return collect(reader.graph,{})}finally{reader.close()}
       };
       await action(m,count,exportGraph);
     }finally{db.close()}
   }finally{m.close()}
 }finally{await handle.release()}
}
const question=text=>({sessionId:'s',kind:'question',question:text,quote:text,sourceKind:'he_asked'});
let ref,first;
try{
 await use(async(m,count,read)=>{
   m.saveSession('s',{topic:'平方'});
   const before=count();
   m.recordEvent(question('怎样展开？'));
   assert.ok(count()>before);
   const n=count(),graph=read();
   assert.equal(graph.questions.length,1);
   assert.throws(()=>m.addTogether(()=>{m.recordEvent(question('事务中断'));throw Error('abort')}),/abort/);
   assert.equal(count(),n);
   assert.deepEqual(read(),graph);
   const d=AtlasWorkspace.source(JSON.stringify(graph),'local-1','合成旧库');
   registry.replace(d.id,d);
   first=graph.questions[0].id;
   const target=d.nodes.find(node=>node.recordId===first).id;
   ref=await registry.reference(target);
   assert.equal(ref.record,first);
   assert.throws(()=>context(scope,d.importView,{target}),/INCOMPLETE/);
   console.log('PASS v7 question and revision committed together, aborted batch left both unchanged');
 });
 registry.clearImports();
 await use(async(m,count,read)=>{
   const reopen=()=>AtlasWorkspace.source(JSON.stringify(read()),'local-2','重开');
   const old=reopen();
   registry.replace(old.id,old);
   const id=await registry.resolve(ref);
   assert.ok(id);
   const n=count();
   m.recordEvent(question('何时适用？'));
   const latest=reopen();
   registry.replace(latest.id,latest);
   assert.ok(count()>n);
   assert.equal(latest.nodes.filter(n=>n.kind==='question').length,2);
   assert.equal(registry.locate(id).record,first);
   assert.equal(await registry.resolve(ref),null);
   console.log('PASS v7 reopened, export retained legacy ID, changed snapshot cannot reuse old reference');
 });
}finally{rmSync(homeDir,{recursive:true,force:true,maxRetries:5})}
