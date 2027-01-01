// Explicit opt-in: pass three trusted source checkouts. No discovery or profile access.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {exportDshOriginal} from './export-dsh-original.mjs';
import {exportCoreSnapshot} from './export-core-snapshot.mjs';
import test from '../ecosystem-test.cjs';
const [dsh,codex,reader]=process.argv.slice(2);
if(!reader)throw Error('Pass DSH Inquiry, Codex Inquiry plugin and Second Reader roots');
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const mod=(root,file)=>import(pathToFileURL(resolve(root,file)));
const {originalFor}=await mod(dsh,'originals.js');
const {collect}=await mod(dsh,'examples/atlas/export.mjs');
const {runtime,digest}=await mod(codex,'private/runtime.mjs');
const {transact}=await mod(codex,'private/library.mjs');
const core=await mod(codex,'runtime-core/core/index.js');
const {prepare}=await mod(reader,'reader/build.mjs');
const dir=mkdtempSync(join(tmpdir(),'atlas-upstream-'));
try{
 const q={id:'q1',kind:'question',session_id:'private-session',quote:'能否确认这条引文？'};
 const graph=collect(({kind})=>({version:1,nodes:kind==='question'?[{id:q.id,sessionId:q.session_id,domains:['选据'],
   label:q.quote,data:{...q,question:q.quote,source_kind:'he_asked'}}]:[],edges:[],nextEdgeOffset:null,nextOffset:null}),{});
 const output=join(dir,'original.json');
 const req={originalFor,mem:{read:(type,id)=>type==='event'&&id===q.id?q:null,sessionState:id=>id===q.session_id},
   load:async()=>[{type:'user/message',data:{id:'m1',source:{kind:'user'},content:[{type:'text',text:'前文。'+q.quote+'后文。'}]}},
   {type:'assistant/message',data:{message:{id:'m2',content:[{type:'text',text:'hidden-answer'}]}}}],
   side:'user',id:q.id,output};
 await assert.rejects(exportDshOriginal({...req,allowed:()=>false}),/DENIED/);
 let ok=true;
 await assert.rejects(exportDshOriginal({...req,allowed:()=>ok,load:()=>{ok=false;return req.load()}}),/DENIED/);
 assert.ok(!existsSync(output));
 await exportDshOriginal({...req,allowed:()=>true});
 assert.doesNotMatch(readFileSync(output,'utf8'),/hidden-answer/);
 console.log('PASS DSH collect + originalFor，拒绝、读取中撤权和单侧导出');
 const rt=await runtime();
 const scope={action:'create',sid:'test',text:'这条证据能否支持结论？',session:'private-session',turn:'private-turn',valid:()=>true};
 await assert.rejects(transact(rt,dir,{...scope,valid:()=>false},{name:'test'}),/DENIED/);
 const {source}=await transact(rt,dir,scope,{name:'test'});
 const store=rt.openStore({path:join(dir,'study.sqlite'),mode:'existing',timeout:150});
 const file=join(dir,'core.json');
 try{
   const instance=rt.openCore({store,space:digest('windows.v1',scope.sid),owner:'learner'});
   const ticket=await instance.issue({actor:'reviewer',via:'codex',writer:'codex.windows',role:'reader',allowed:['read']});
   const port=await instance.connect(ticket);
   await exportCoreSnapshot({core,port,output:file});
   await instance.revoke(ticket);
   const denied=join(dir,'denied.json');
   await assert.rejects(exportCoreSnapshot({core,port,output:denied}));
   assert.ok(!existsSync(denied));
 }finally{store.close()}
 assert.equal(read(file).items[0].id,source);
 console.log('PASS Codex transact + Core SQLite 临时库，导出后撤权拒读');
 const data=prepare(test.book());
 assert.equal(data.citations[0].location.status,'matched');
 assert.equal(data.citations[0].source.split('@')[1].split(':')[0],createHash('sha1').update(data.books[0].blocks[0].text).digest('hex'));
 await test({data,graph,original:read(output),snapshot:read(file)});
 console.log('PASS 使用三个上游实际模块生成的数据完成界面验收');
}finally{rmSync(dir,{recursive:true,force:true})}
