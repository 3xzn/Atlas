// Explicit trusted Core checkout. Only synthetic records in a fresh temp directory.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {context,compareContext} from '../adapters/record-context.mjs';
import '../src/importers.js';
import '../src/records.js';
import '../src/workspace.js';
import '../src/presentation.js';
import '../src/refresh.js';
import '../src/notes.js';
import '../src/marks.js';
import '../src/threads.js';
const root=process.argv[2];
if(!root)throw Error('Pass a trusted Inquiry Core checkout');
const load=file=>import(pathToFileURL(resolve(root,'core',file)));
const {openCore,snapshot,version}=await load('index.js');
const {openStore}=await load('sqlite/index.js');
// Verify using Atlas's offline protocol bundle, not an internal Core export.
import {projection} from '../build.mjs';
import {runInThisContext} from 'node:vm';
runInThisContext(projection);
assert.equal(CoreV06Projection.version,version);
const dir=mkdtempSync(join(tmpdir(),'atlas-records-'));
const scope={library:'demo-A',space:'topic',actor:'owner'};
const path=join(dir,'demo.sqlite');
let api,port,ticket,counter=0;
async function start(mode,file=path){
 api=openCore({store:openStore({mode,path:file}),owner:scope.actor,space:scope.space});
 ticket=await api.issue({actor:scope.actor,role:'owner',via:'review',writer:'fixture',allowed:['read','say','judge','amend']});
 port=await api.connect(ticket);
}
const cmd=(op,args)=>({v:version,op,args,key:'op.'+(++counter)});
const say=(kind,text,links=[])=>cmd('say',{kind,text,links});
const read=async(key='local-1')=>AtlasWorkspace.source(JSON.stringify(await snapshot(port)),key,'示例');
const lookup=(d,record)=>d.nodes.find(n=>n.recordId===record).id;
try{
 await start('create');
 const initial=[say('question','问题 A'),say('attempt','本人想法',[{as:'about',id:{at:0}}]),say('reason','依据甲')];
 const result=await api.batch(ticket,initial);
 const [q,idea,basis]=result.map(e=>e.id);
 assert.deepEqual(await api.batch(ticket,initial),result);
 const old=await read(),sources={},registry=AtlasRecords.catalog(sources,{});
 registry.replace(old.id,old);
 const ref=await registry.reference(lookup(old,q));
 const inspect=(d,who=scope,part=basis)=>context(who,d.importView,{target:lookup(d,idea),aspect:part&&lookup(d,part)});
 const before=inspect(old);
 assert.equal(compareContext(before,inspect(old,{...scope,actor:'another'})),'UNBOUND');
 assert.equal(compareContext(before,inspect(old,{...scope,space:'other'})),'UNBOUND');
 assert.equal(compareContext(before,inspect(old,scope,null)),'TARGET_CHANGED');
 // Simulate a restored copy with identical record IDs and initial contents.
 // Simulated trusted host bindings must distinguish even this case.
 await api.close();
 const clone=join(dir,'copy.sqlite');
 copyFileSync(path,clone);
 await start('existing',clone);
 const copy=await read('local-4');
 assert.equal(lookup(copy,q),'local-4::'+q);
 assert.equal(compareContext(before,inspect(copy,{...scope,library:'demo-B'})),'UNBOUND');
 await api.batch(ticket,[say('question','副本中的问题')]);
 assert.equal(compareContext(before,inspect(await read(),{...scope,library:'demo-B'})),'UNBOUND');
 await api.close();await start('existing');
 assert.deepEqual(await api.batch(ticket,initial),result);
 registry.clearImports();
 const reopened=await read('local-5');registry.replace(reopened.id,reopened);
 assert.equal(await registry.resolve(ref),lookup(reopened,q));
 assert.equal(compareContext(before,inspect(reopened)),'UNCHANGED');
 console.log('PASS reopen SQLite, replay, library and aspect separation');
 const judge=(axis,value,prev=null)=>cmd('judge',{target:idea,aspect:basis,axis,value,prev});
 const [yes,no]=await api.batch(ticket,[judge('understand','yes'),judge('endorse','no')]);
 const judged=await read(),review=inspect(judged);
 assert.equal(review.understand.id,yes.id);assert.equal(review.endorse.id,no.id);
 assert.equal(inspect(judged,scope,null).understand,null);
 assert.equal(compareContext(before,review),'HEAD_CHANGED');
 await assert.rejects(api.batch(ticket,[say('reason','应回滚'),judge('endorse','yes')]));
 assert.equal((await snapshot(port)).through,review.through);
 const [cleared]=await api.batch(ticket,[judge('endorse','clear',no.id)]);
 const refreshed=inspect(await read());
 assert.deepEqual(refreshed.endorse,{id:cleared.id,value:'clear'});
 assert.deepEqual(refreshed.understand,review.understand);
 await api.batch(ticket,[say('reason','另一份材料')]);
 assert.equal(compareContext(refreshed,inspect(await read())),'REFRESH');
 console.log('PASS independent heads, stale batch rollback, clear retains history');
 const amend=cmd('amend',{original:q,prev:null,change:'replace',replacement:{at:0}});
 const [next,edit,extra,account]=await api.batch(ticket,[
   say('question','问题 A 修订'),amend,say('reason','新增依据乙'),
   say('account','补充说明',[{as:'responds',id:{at:0}},{as:'basis',id:basis},{as:'basis',id:{at:2}},
     {as:'connection',id:idea},{as:'result',id:idea}])]);
 const latest=await read();
 const question=d=>context(scope,d.importView,{target:lookup(d,q)});
 assert.equal(compareContext(question(old),question(latest)),'REVISED');
 assert.equal(question(latest).amendment,edit.id);
 assert.equal(latest.importView.state.get(lookup(latest,q)).historical,true);
 assert.equal(latest.importView.byId.get(lookup(latest,next.id)).text,'问题 A 修订');
 const links=latest.edges.filter(e=>e.from===lookup(latest,account.id)&&e.role==='basis');
 assert.deepEqual(links.map(e=>e.to),[basis,extra.id].map(k=>lookup(latest,k)));
 const priorId=lookup(old,q),layout={composition:{map:{locations:[[priorId,{x:42,y:7}]],pins:[],stamps:[],cardOffsets:[]},
   blocks:[{ids:[priorId]}],notes:[],marks:[],threads:[]}};
 const plan=await AtlasRefresh.prepare(old.id,latest,{[old.id]:old},layout);
 assert.deepEqual(plan.layouts.composition.map.locations,layout.composition.map.locations);
 assert.deepEqual(plan.conflicts,[]);assert.ok(plan.added.includes(next.id));
 const after=await read('local-5');registry.replace(after.id,after);assert.equal(await registry.resolve(ref),null);
 await api.revoke(ticket);await assert.rejects(snapshot(port));
 console.log('PASS replace, extra basis, old anchor preserved, stale reference refused, read revoked');
}finally{await api?.close();rmSync(dir,{recursive:true,force:true})}
