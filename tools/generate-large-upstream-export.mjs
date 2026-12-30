// Test-only records; no real user content or DB access. The output is the
// official DSH v7 export.mjs --db result, not a handwritten Atlas fixture.
import {mkdtempSync,rmSync,mkdirSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
const dsh=process.env.DSH_INQUIRY_DIR,core=process.env.INQUIRY_CORE_DIR;
if(!dsh||!core)throw Error('Set DSH_INQUIRY_DIR and INQUIRY_CORE_DIR to pinned public checkouts.');
const load=(r,p)=>import(pathToFileURL(resolve(r,p)).href);
const {openMemory}=await load(dsh,'memory.js'),{migrateLive}=await load(core,'core/compat/live.js');
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const rev=r=>execFileSync('git',['-C',r,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
const base=mkdtempSync(join(tmpdir(),'atlas-large-dsh-test-')),dest=fileURLToPath(new URL('../test-data',import.meta.url));
mkdirSync(dest,{recursive:true});
try {
 const m=openMemory({homeDir:join(base,'v6')});let db;
 const domains=['数学分析','线性代数','认识论','逻辑学','概率论'];
 try{
  m.saveSession('large-older',{topic:'仅测试：更早未导出的疑问'});
  m.recordEvent({sessionId:'large-older',kind:'question',question:'验收旧记录（应被上界省略）',sourceKind:'he_asked'});
  const qs=[],answers=[],lines=[];let groundCount=0;
  for(let i=0;i<30;i++){
   const sessionId='large-'+Math.floor(i/6),domain=domains[Math.floor(i/6)],prefix=String(i+1).padStart(2,'0');
   if(i%6===0)m.saveSession(sessionId,{topic:'仅测试：'+domain});
   const q=m.recordEvent({sessionId,kind:'question',question:'测试 '+prefix+' · '+domain+' 中如何检验条件？',quote:'测试原话 '+prefix+'：此条件是必要还是充分？',sourceKind:'he_asked',domains:[domain],...(i>0&&i<=11?{follows:answers[i-1]}:{})});qs.push(q.id);
   const a=m.recordEvent({sessionId,kind:'answer',answerTo:q.id,result:'临时测试解释 '+prefix});answers.push(a.id);
   for(let j=0;j<(i<15?2:1);j++){
    const grounds=[];
    for(let k=0;k<(groundCount<9?3:2);k++){
     const g=m.recordGround({content:'临时测试根据 '+(++groundCount)+'：区分定义、条件与证据',source:'测试资料 '+domain});
     grounds.push({id:g.id,role:'basis',note:'测试用据'});
    }
    const l=m.recordLine({questionId:q.id,answerEventId:a.id,connection:'测试连接 '+prefix+'-'+j,result:'测试结果 '+prefix+'-'+j,grounds,links:j===0&&i>0?[{toLine:lines[i-1],kind:'contrasts',note:'实际登记的测试线级关系 '+prefix}]:[]});
    if(j===0)lines.push(l.id);
   }
  }
  db=m.dbPath;
 }finally{m.close()}
 const h6=hash(db),v7=await migrateLive({source:db,directory:join(base,'v7'),review:()=>true});
 const check=new DatabaseSync(v7.path,{readOnly:true});const version=check.prepare('PRAGMA user_version').get().user_version;check.close();
 const before=hash(v7.path),out=join(base,'export');
 execFileSync(process.execPath,[resolve(dsh,'examples/atlas/export.mjs'),'--db',v7.path,'--out',out,'--max','30'],{encoding:'utf8'});
 const f=join(out,'graph-data.json'),x=JSON.parse(readFileSync(f,'utf8'));
 const counts={questions:x.questions.length,grounds:x.grounds.length,accounts:x.questions.flatMap(q=>q.lines).length,relations:x.relations.length,lineRelations:x.relations.filter(e=>e.fromLine&&e.toLine).length,candidates:x.relations.filter(e=>e.kind==='via_answer').length,hints:x.hints.length,more:x.more};
 if(version!==7||h6!==hash(db)||before!==hash(v7.path)||x.sample||counts.questions!==30||counts.grounds<=80||counts.lineRelations!==29||counts.candidates!==11||!counts.more)throw Error('Unexpected actual upstream result: '+JSON.stringify(counts));
 const file=join(dest,'dsh-v7-scale-graph-data.json');copyFileSync(f,file);
 const p={notice:'Disposable test-only content, official upstream v7 --db exporter; no Atlas fixture or user records.',dshCommit:rev(dsh),coreCommit:rev(core),dshDbSchema:version,dbUnchanged:true,counts,sha256:hash(file)};
 writeFileSync(join(dest,'SCALE-PROVENANCE.json'),JSON.stringify(p,null,2));console.log(JSON.stringify(p,null,2));
}finally{rmSync(base,{recursive:true,force:true})}
