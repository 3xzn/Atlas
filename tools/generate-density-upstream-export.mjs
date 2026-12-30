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
const base=mkdtempSync(join(tmpdir(),'atlas-density-dsh-test-')),dest=fileURLToPath(new URL('../test-data',import.meta.url));
mkdirSync(dest,{recursive:true});
try {
 const m=openMemory({homeDir:join(base,'v6')});let db;
 const domains=['数学分析','线性代数','认识论','现象学','逻辑学','概率论'];
 const titles=[
 '一致收敛为什么可以保证连续函数列的极限仍然连续，而逐点收敛却不能保证这一性质？',
 '在定义黎曼积分时，上下和趋于同一个数与函数的间断点集合之间到底有什么联系？',
 '为什么极限的定义需要对任意正数都能找到邻域，而不是只检查某个固定的误差范围？',
 '当函数在一点可导但导数不连续时，我们应当怎样区分局部线性近似和邻域中的变化规律？',
 '无穷级数的交换求和次序需要怎样的条件，绝对收敛与条件收敛在这里扮演什么角色？',
 '从紧致性出发证明连续函数的一致连续性时，有限子覆盖究竟在哪个步骤发挥了作用？',
 '为什么矩阵的特征向量能够描述线性变换保持方向不变的部分，而不是描述全部几何行为？',
 '线性无关与正交性之间究竟有怎样的区别，为什么两个概念在投影问题中不能互相替代？',
 '在对称矩阵的谱分解中，实特征值与正交特征向量分别依赖了矩阵的哪些具体性质？',
 '当线性映射不是满射时，最小二乘解为什么还能通过把目标向量投影到像空间得到？',
 '如何理解一个线性变换在不同基底下具有不同的矩阵表示，但其秩与特征值却保持不变？',
 '二次型取得极值时为什么会自然出现瑞利商，这个推导和普通的约束优化有什么联系？',
 '当我能够重复说出一个概念的定义却不能辨认它的适用条件时，是否真的已经理解了这个概念？',
 '对于同一个现象，两种解释都能预测相同结果时，我们还能根据什么来判断解释是否充分？',
 '为什么一个论证所使用的根据可以是真实的，却仍然不足以支持论证者最终提出的判断？',
 '当一个问题的措辞已经预设某种结论时，我们怎样把问题本身与提问者实际寻求的对象区分开？',
 '通过反例否定一条普遍命题之后，我们能否直接认为原先支持这条命题的所有理由都失效了？',
 '在知识的形成过程中，能否把实际经历、对经历的理解和事后表达出来的判断明确地区分？',
 '当我们说一个事物呈现为某种意义时，哪些内容属于它的被给予方式而非对它的理论推断？',
 '对一个熟悉对象的重新观看为什么会改变它在经验中的显现，而不意味着对象本身已经发生变化？',
 '如果暂时悬置关于外部世界的通常信念，我们仍然能够在什么意义上对正在经历的事物作出描述？',
 '如何区分意识所指向的对象与使这个对象得以被理解的背景，而不把两者都简单归入主观印象？',
 '在对时间经验进行描述时，刚刚过去的内容和对将要发生的事情的期待怎样共同构成当前经验？',
 '当同一个词在不同语境中唤起不同的经验时，研究者怎样避免把词语的同一性误认为意义的同一性？',
 '为什么从前提能够有效推出结论并不表示这些前提在现实中成立，形式有效性与真实性有什么区别？',
 '在一个包含全称量词和存在量词的命题中，交换两个量词的次序为何会改变命题所表达的内容？',
 '如果某个命题的否定可以导出矛盾，那么这种证明与直接给出该命题成立的具体构造有什么差异？',
 '如何依据必要条件与充分条件的区别检查一段自然语言推理，而不是依靠结论听起来是否合理？',
 '当两个概念在已有的有限案例中拥有完全相同的外延时，我们能否据此认定它们的内涵也完全相同？',
 '为什么在一个形式系统内部证明某条语句不可判定，并不等于说这条语句在任何扩展系统中都无法判定？',
 '条件概率中已知事件的变化为什么会改变我们对同一结果的判断，而不意味着过去的事件已经被改变？',
 '在一次随机试验中，不独立的两个事件仍有可能在统计上呈现接近独立的频率吗，又应该怎样检验？',
 '大数定律与中心极限定理分别描述大量重复试验中的什么现象，为什么不能把它们理解成同一个结论？',
 '为什么样本的平均值看起来已经稳定，并不意味着我们已经掌握了总体分布的尾部行为和极端风险？',
 '用贝叶斯公式比较两种竞争解释时，先验概率、似然和归一化常数分别代表了哪些不同的信息？',
 '当我们根据有限观察推断一种统计规律时，如何把测量误差、抽样误差与模型本身的假设区别开来？'
 ];
 try{
  m.saveSession('large-older',{topic:'仅测试：更早未导出的疑问'});
  m.recordEvent({sessionId:'large-older',kind:'question',question:'验收旧记录（应被上界省略）',sourceKind:'he_asked'});
  const qs=[],answers=[],lines=[];let groundCount=0;
  for(let i=0;i<titles.length;i++){
   const sessionId='large-'+Math.floor(i/6),domain=domains[Math.floor(i/6)],prefix=String(i+1).padStart(2,'0');
   if(i%6===0)m.saveSession(sessionId,{topic:'仅测试：'+domain});
   const q=m.recordEvent({sessionId,kind:'question',question:titles[i],quote:titles[i],sourceKind:'he_asked',domains:[domain],...(i>0&&i<=11?{follows:answers[i-1]}:{})});qs.push(q.id);
   const a=m.recordEvent({sessionId,kind:'answer',answerTo:q.id,result:'临时测试解释 '+prefix});answers.push(a.id);
   for(let j=0;j<(i%3===0?2:1);j++){
    const grounds=[];
    for(let k=0;k<(groundCount<9?3:2);k++){
     const g=m.recordGround({content:'临时测试根据 '+(++groundCount)+'：区分定义、条件与证据',source:'测试资料 '+domain});
     grounds.push({id:g.id,role:'basis',note:'测试用据'});
    }
    const l=m.recordLine({questionId:q.id,answerEventId:a.id,connection:'在公开测试问题中区分必要条件、论证依据和所求结论。',result:j?'另一理解线：保留尚待验证的解释及适用范围。':'第一理解线：检验定义与具体论证之间的连接。',grounds,links:j===1?[{toLine:lines[i],kind:'contrasts',note:'同一疑问的实际测试线关系'}]:[...(i>0?[{toLine:lines[i-1],kind:'contrasts',note:'实际登记的测试线级关系 '+prefix}]:[]),...(i>3&&i%3===2?[{toLine:lines[i-4],kind:'contrasts',note:'实际登记的测试跨问题线关系'}]:[])]});
    if(j===0)lines.push(l.id);
   }
  }
  db=m.dbPath;
 }finally{m.close()}
 const h6=hash(db),v7=await migrateLive({source:db,directory:join(base,'v7'),review:()=>true});
 const check=new DatabaseSync(v7.path,{readOnly:true});const version=check.prepare('PRAGMA user_version').get().user_version;check.close();
 const before=hash(v7.path),out=join(base,'export');
 execFileSync(process.execPath,[resolve(dsh,'examples/atlas/export.mjs'),'--db',v7.path,'--out',out,'--max','36'],{encoding:'utf8'});
 const f=join(out,'graph-data.json'),x=JSON.parse(readFileSync(f,'utf8'));
 const counts={questions:x.questions.length,grounds:x.grounds.length,accounts:x.questions.flatMap(q=>q.lines).length,relations:x.relations.length,lineRelations:x.relations.filter(e=>e.fromLine&&e.toLine).length,candidates:x.relations.filter(e=>e.kind==='via_answer').length,hints:x.hints.length,more:x.more};
 if(version!==7||h6!==hash(db)||before!==hash(v7.path)||x.sample||counts.questions!==36||counts.grounds<=80||counts.lineRelations<45||counts.candidates!==11||!counts.more)throw Error('Unexpected actual upstream result: '+JSON.stringify(counts));
 counts.sameQuestionRelations=x.relations.filter(e=>e.fromLine&&e.from===e.to).length;counts.titleLengths=x.questions.map(q=>Array.from(q.text).length);const file=join(dest,'dsh-v7-density-graph-data.json');copyFileSync(f,file);
 const p={notice:'Disposable test-only content, official upstream v7 --db exporter; no Atlas fixture or user records.',dshCommit:rev(dsh),coreCommit:rev(core),dshDbSchema:version,dbUnchanged:true,counts,sha256:hash(file)};
 writeFileSync(join(dest,'DENSITY-PROVENANCE.json'),JSON.stringify(p,null,2));console.log(JSON.stringify(p,null,2));
}finally{rmSync(base,{recursive:true,force:true})}
