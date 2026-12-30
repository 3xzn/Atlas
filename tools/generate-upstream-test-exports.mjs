// Generates *test-only* external inputs via upstream APIs/CLI. Never opens a
// user's database. Supply public checkouts at the documented revisions.
import {mkdtempSync,rmSync,mkdirSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
const dsh=process.env.DSH_INQUIRY_DIR,coreDir=process.env.INQUIRY_CORE_DIR;
if(!dsh||!coreDir)throw Error('Set DSH_INQUIRY_DIR and INQUIRY_CORE_DIR to the upstream checkouts; no existing library is read.');
const base=mkdtempSync(join(tmpdir(),'atlas-r5-upstream-test-')),dest=fileURLToPath(new URL('../test-data',import.meta.url));mkdirSync(dest,{recursive:true});
const load=(root,relative)=>import(pathToFileURL(join(resolve(root),relative)).href);
const {openMemory}=await load(dsh,'memory.js'),{migrateLive}=await load(coreDir,'core/compat/live.js'),C=await load(coreDir,'core/index.js');
const {brief}=await load(dsh,'examples/atlas/curate.mjs');
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const sh=(repo,args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();
try{
 const d=join(base,'dsh-v6'),m=openMemory({homeDir:d});let pathV6;
 try{
  m.saveSession('atlas-test-s',{topic:'仅测试：跨学科求索'});
  const ev=x=>m.recordEvent({sessionId:'atlas-test-s',...x});
  const q1=ev({kind:'question',question:'验收：怎样区分极限与函数值？',quote:'验收原话：极限与函数值为什么可以不同？',intent:'区别定义与具体取值',sourceKind:'he_asked',object:'函数极限',domains:['数学分析','数学']});
  const q2=ev({kind:'question',question:'验收：怎样区分证据与解释？',quote:'验收原话：证据足够就意味着解释成立吗？',intent:'辨认根据',sourceKind:'he_asked',object:'解释与根据',domains:['哲学','认识论'],follows:q1.id});
  const q3=ev({kind:'question',question:'验收：候选的比较问题',quote:'<img src="https://invalid.example/NEVER-PASS"> 验收转义',sourceKind:'reconstructed',object:'候选比较',domains:['数学分析']});
  const q4=ev({kind:'question',question:'验收：未记录解释的问题',sourceKind:'he_asked',domains:['哲学']});
  const a=ev({kind:'answer',answerTo:q1.id,result:'这是测试回答内容，DSH Atlas 紧凑导出只留引用，不能冒称全文。'});
  const ground=m.recordGround({content:'验收根据：逐项区分假设与结论。',source:'验收材料引用（无版本字段）'});
  const l1=m.recordLine({questionId:q1.id,answerEventId:a.id,connection:'验收连接：分别限定定义。',result:'验收结果：二者不必相同。',grounds:[{id:ground.id,role:'basis',note:'验收用据说明'}]});
  m.recordLine({questionId:q2.id,answerEventId:a.id,connection:'验收另一连接：区分支持与推论。',result:'验收结果：证据与解释不是同一项。',open:'仍需另一依据',status:'open',grounds:[ground],links:[{toLine:l1.id,kind:'contrasts',note:'验收记录的线间对照'}]});
  ev({kind:'question',question:'验收：沿着回答继续追问',sourceKind:'he_asked',domains:['数学分析'],follows:a.id});
  pathV6=m.dbPath;
 }finally{m.close()}
 const h6=hash(pathV6),v7=await migrateLive({source:pathV6,directory:join(base,'dsh-v7'),review:()=>true});
 const check=new DatabaseSync(v7.path,{readOnly:true});const dbVersion=check.prepare('PRAGMA user_version').get().user_version;check.close();if(dbVersion!==7)throw Error('not v7');
 const h7=hash(v7.path),rawDir=join(base,'actual-export'),run=(script,args)=>execFileSync(process.execPath,[join(resolve(dsh),'examples','atlas',script),...args],{encoding:'utf8'});
 run('export.mjs',['--db',v7.path,'--out',rawDir,'--max','50']);
 const rawFile=join(rawDir,'graph-data.json'),raw=JSON.parse(readFileSync(rawFile,'utf8'));
 if(raw.sample||raw.version!==1||raw.questions.length<4)throw Error('wrong export');
 const b=brief(raw),qA=b.questions.find(q=>q.question.includes('候选的比较')),qB=b.questions.find(q=>q.question.includes('未记录解释'));
 const planFile=join(base,'plan.json');writeFileSync(planFile,JSON.stringify({snapshot:b.snapshot,topics:{[qA.id]:'验收 Agent 编注组'},titles:{[qA.id]:'验收 Agent 改写标题'},links:[{from:qA.id,to:qB.id,note:'验收候选编注，不是原记录关系'}]}));
 const cur=join(base,'actual-curated');run('curate.mjs',[rawDir,'--apply',planFile,'--out',cur]);
 if(h6!==hash(pathV6)||h7!==hash(v7.path))throw Error('export changed database bytes');
 copyFileSync(rawFile,join(dest,'dsh-v7-graph-data.json'));copyFileSync(join(cur,'graph-data.json'),join(dest,'dsh-v7-curated.json'));
 // A separate actual authoritative Core 0.6 event snapshot. This uses the
 // documented snapshot(port) return value unmodified, not an Atlas fixture.
 const api=await C.openCore({space:'atlas-test',owner:'test-owner'});let inc=0;
 try{
  const get=async(actor,role,via,allowed,extra={})=>api.connect(await api.issue({actor,role,via,writer:via,allowed,...extra}));
  const o=await get('test-owner','owner','reader',['say','judge','amend','read'],{originAuthority:'test.transcript'}),a=await get('test-agent','agent','tutor',['say','amend']),p=await get('test-provider','provider','materials',['pin']),reader=await get('test-reader','reader','atlas-test',['read']);
  const write=async(port,op,args)=>{const r=await port({v:C.version,op,args,key:'test.'+(++inc)});if(!r.ok)throw Error(r.error);return r.result.id};
  const say=(port,kind,text,links=[],extra={})=>write(port,'say',{kind,text,links,...extra});
  const mat=await write(p,'pin',{resource:'test://book/analysis',revision:'rev.2',part:'chapter.1 §2',label:'验收原件：极限的定义（v2）'});
  const exp=await say(o,'experience','验收本人原话：极限和函数值什么时候不同？ <img src="https://invalid.example/NEVER-PASS">',[],{origin:{authority:'test.transcript',source:'test.chat',revision:'r.3',part:'message.5'}});
  const q=await say(o,'question','验收 Core：极限与函数值的区别',[{as:'promptedBy',id:exp}]);
  const q2=await say(a,'question','验收 Core：证据和解释的区别');
  const attempt=await say(o,'attempt','验收本人尝试：先把定义写下来，再检验反例。',[{as:'about',id:q}]);
  const use=await say(a,'use','验收选据：采用这个原件的定义',[{as:'evidence',id:mat}]);
  const conn=await say(a,'reason','验收推导：在去心邻域内检查条件',[{as:'basis',id:attempt}]);
  const result=await say(a,'other','验收结论：两项定义约束不同');
  const ac=await say(a,'account','验收解释：同时比较两个问题的条件。',[{as:'responds',id:q},{as:'responds',id:q2},{as:'basis',id:use},{as:'connection',id:conn},{as:'result',id:result}]);
  await say(o,'resolution','验收本人报告：第一个问题我已想通。',[{as:'settles',id:q},{as:'uses',id:conn}]);
  const understand=await write(o,'judge',{target:ac,aspect:null,axis:'understand',value:'yes',prev:null});
  const oppose=await write(o,'judge',{target:use,aspect:null,axis:'endorse',value:'no',prev:null});
  const suggested=await say(a,'guidance','验收建议：若继续反对选据则重读条件。',[{as:'scope',id:q2},{as:'action',id:conn},{as:'evidence',id:oppose},{as:'requiresJudgment',id:oppose}]);
  await write(o,'judge',{target:use,aspect:null,axis:'endorse',value:'clear',prev:oppose});
  const old=await say(a,'reason','验收旧条件：先前记录');const newer=await say(a,'reason','验收新条件：新增明确限制');
  await write(a,'amend',{original:old,prev:null,change:'replace',replacement:newer});
  await say(a,'x.testExtension','验收未知扩展，不猜语义',[{as:'x.testRelation',id:exp}]);
  const snapshot=await C.snapshot(reader,{limit:2});
  const file=join(dest,'core-v06-snapshot.json');writeFileSync(file,JSON.stringify(snapshot,null,2));
  const summary={notice:'Only disposable test records. Real upstream schema/output, not user data. Generated by scripts over a temporary DSH v6→v7 database and the Core snapshot API; no demo CLI flag or Atlas fixture.',coreCommit:sh(coreDir,['rev-parse','HEAD']),dshCommit:sh(dsh,['rev-parse','HEAD']),node:process.version,dshDbSchema:dbVersion,dshDbUnchanged:true,coreEvents:snapshot.items.length,coreHeads:snapshot.heads.length,coreReview:snapshot.statements.find(s=>s.id===suggested)?.review,files:Object.fromEntries(['dsh-v7-graph-data.json','dsh-v7-curated.json','core-v06-snapshot.json'].map(name=>[name,hash(join(dest,name))]))};
  writeFileSync(join(dest,'PROVENANCE.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
 }finally{await api.close()}
}finally{rmSync(base,{recursive:true,force:true})}
