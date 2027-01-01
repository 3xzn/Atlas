/* Read-only adapters for upstream DSH Atlas v1 and Inquiry Core snapshot 0.6.
 * Inputs remain local. Internal qualified IDs are rendering keys, never rewritten records. */
(function(root){
'use strict';
const LIMIT_NODES=3000,LIMIT_EDGES=22000,LIMIT_BYTES=8*1024*1024;
const bad=msg=>{throw Error(msg)};
const check=(ok,msg)=>{if(!ok)bad(msg||'快照结构不符合协议')};
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const str=x=>typeof x==='string'&&x.length<=100000;
const key=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const list=(x,max=LIMIT_EDGES)=>Array.isArray(x)&&x.length<=max;
const required=(x,k)=>obj(x)&&k.every(y=>Object.hasOwn(x,y));
const canon=x=>Array.isArray(x)?x.map(canon):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const fields=(...pairs)=>pairs.filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([label,value])=>({label,value:typeof value==='string'?value:JSON.stringify(value)}));
const kindMap={pin:'material',judge:'judgment',amend:'amendment'};
function build(keyName,title,format,sample=false){
 const nodes=[],edges=[],byRaw=new Map(),state=new Map(),events=[],heads=Object.create(null),ids=new Set();
 const id=raw=>keyName+'::'+raw;
 const node=(raw,n,st={})=>{check(key(raw)&&!byRaw.has(raw),'无效或重复记录 ID');check(nodes.length<LIMIT_NODES,'本轮对象超过 3000 个，请分批导出');const v={id:id(raw),recordId:raw,localImport:true,importFormat:format,synthetic:sample,seq:0,role:'unknown',author:'未导出署名',topic:'未登记分类',entry:format,status:'',...n};nodes.push(v);ids.add(v.id);byRaw.set(raw,v);state.set(v.id,{historical:false,review:false,unknown:false,resolved:false,hasAccount:false,...st});return v};
 const edge=(from,to,role,note='',layer='recorded',seq=0,rawRole=role)=>{check(byRaw.has(from)&&byRaw.has(to),'关系端点缺失或越出已导出范围');check(str(role)&&role.length>0&&str(note)&&edges.length<LIMIT_EDGES,'关系格式错误或超限');const e={id:keyName+'::edge:'+edges.length,from:id(from),to:id(to),role,rawRole,layer,note,seq};edges.push(e);return e};
 const finish=(through,partial,description)=>{for(const e of edges)if(e.role==='responds'&&e.layer==='recorded')state.get(e.to).hasAccount=true;const view={dataId:keyName,version:format,kind:'local',title,nodes,edges,events,heads,state,byId:new Map(nodes.map(n=>[n.id,n])),through,partial,localImport:true};return {id:keyName,title,description,version:format,kind:'local',synthetic:sample,localImport:true,maxThrough:through??0,excluded:partial,nodes,edges,events,importView:view}};
 return {node,edge,finish,events,heads,state,byRaw,id};
}
function core(data,keyName,title){
 check(required(data,['through','items','heads','statements'])&&int(data.through)&&list(data.items,LIMIT_NODES)&&list(data.heads,LIMIT_NODES)&&list(data.statements,LIMIT_NODES),'不是完整 Core snapshot(0.6) 返回结构');
 check(data.items.length>0,'空 Core 快照没有可核对的事件协议版本；请选非空快照');
 const P=root.CoreV06Projection;check(P?.version==='0.6','Core 0.6 校验器不可用');
 let last=0;const seen=new Set();
 for(const e of data.items){check(obj(e)&&e.v==='0.6','不支持的 Core 事件版本（要求 0.6）');check(Object.keys(e).every(k=>['v','id','seq','at','actor','role','via','writer','op','args'].includes(k)),'不支持的 Core 事件字段');
   try{P.verify(e,seen,last,data.through)}catch{bad('Core 快照序号、角色、参数或引用校验失败；未导入')};seen.add(e.id);last=e.seq}
 const projection=P.project(data.items);
 check(equal(projection.heads,data.heads)&&equal(projection.statements,data.statements),'Core 固定上界投影不一致；可能缺页、混版或修改了判断/状态');
 const b=build(keyName,title,'Core 0.6'),rows=new Map(projection.statements.map(s=>[s.id,s])),headIds=new Set(projection.heads);
 for(const e of data.items){
   const a=e.args,row=rows.get(e.id),isHead=headIds.has(e.id),kind=kindMap[e.op]||a.kind;
   let text,source=null;
   if(e.op==='pin'){text='登记外部原件（不包含全文）\n'+a.label+'\n资源：'+a.resource+'\n版本：'+a.revision+'\n位置：'+a.part;source={title:a.label,edition:a.revision,loc:a.part,excerpt:'仅登记引用，原件未导入',resource:a.resource,origin:e.actor}}
   else if(e.op==='say'){text=a.text;if(a.origin)source={title:a.origin.source,edition:a.origin.revision,loc:a.origin.part,excerpt:a.text,origin:a.origin.authority}}
   else if(e.op==='judge')text='本人判断：'+(a.axis==='understand'?'理解':'认可')+' · '+({yes:'是',no:'否',clear:'撤回'}[a.value])+' · '+(isHead?'截至上界末笔':'历史判断');
   else text='修订：'+(a.change==='withdraw'?'撤回原说法':'替代原说法（保留原编号和内容）');
   const info=fields(['协议版本',e.v],['事件操作',e.op],['原事件 ID',e.id],['实际序号',e.seq],['署名主体',e.actor],['署名资格',e.role],['入口',e.via],['写入方',e.writer],['提交时间（毫秒）',e.at],['原始参数',a],['官方投影（固定上界）',row],['当前判断末笔',e.op==='judge'?isHead:undefined]);
   b.node(e.id,{kind,title:e.op==='pin'?a.label:e.op==='say'?(Array.from(a.text).length>24?Array.from(a.text).slice(0,24).join('')+'…':a.text):text,text,role:e.role,author:e.actor,entry:e.via,seq:e.seq,source,rawKind:e.op==='say'?a.kind:e.op,fields:info,sourceStatus:e.op==='judge'?(isHead?'末笔（可能已清空）':'历史判断'):undefined},
     {historical:!!row?.historical||e.op==='judge'&&!isHead,review:!!row?.review.length,unknown:!!row?.unknown.length,missing:row?.missing||[],issues:row?.issues||[],changed:row?.changed||[],resolved:false});
 }
 for(const e of data.items){
   const a=e.args;const add=(to,role)=>{if(to!==null&&to!==undefined)b.edge(e.id,to,role,'Core 0.6 原记录引用', 'recorded',e.seq)};
   if(e.op==='say')for(const l of a.links)add(l.id,l.as);
   if(e.op==='judge'){
     add(a.target,'judgeTarget');add(a.aspect,'judgeAspect');add(a.prev,'judgePrev');
     const j={type:'judge',id:b.id(e.id),recordId:e.id,seq:e.seq,actor:e.actor,role:e.role,axis:a.axis,value:a.value,target:b.id(a.target),aspect:a.aspect===null?null:b.id(a.aspect),prev:a.prev===null?null:b.id(a.prev)};
     b.events.push(j);if(headIds.has(e.id))b.heads[JSON.stringify([e.actor,j.target,j.aspect,j.axis])]=j;
   }
   if(e.op==='amend'){add(a.original,'amends');add(a.prev,'amendPrev');add(a.replacement,'replacement');b.events.push({type:'amend',id:b.id(e.id),recordId:e.id,seq:e.seq,actor:e.actor,target:b.id(a.original),replacement:a.replacement===null?null:b.id(a.replacement),change:a.change})}
   if(e.op==='say'&&a.kind==='resolution'&&e.role==='owner'&&!rows.get(e.id)?.historical&&!rows.get(e.id)?.review.length)for(const l of a.links)if(l.as==='settles')b.state.get(b.id(l.id)).resolved=true;
 }
 return b.finish(data.through,false,'Core 0.6 snapshot(port) 固定上界返回；官方投影复算一致。只读文件不等于认证来源，原件未包含时仅显示引用。');
}
function dsh(data,keyName,title){
 check(data.version===1,'不支持 DSH Atlas 版本（要求数字 1）');
 check(list(data.questions,300)&&data.questions.length>0&&list(data.grounds,LIMIT_NODES)&&list(data.relations)&&list(data.hints??[])&&(data.more===undefined||typeof data.more==='boolean')&&(data.sample===undefined||typeof data.sample==='boolean'),'DSH Atlas v1 结构或数量不符');
 const b=build(keyName,title,'DSH Atlas v1',data.sample===true),questions=new Set(),lines=new Map();
 for(const g of data.grounds){check(required(g,['id','text','source','status'])&&[g.text,g.source,g.status].every(str),'DSH 根据字段不符');
   b.node(g.id,{kind:'ground',title:g.text||'根据',text:g.text,fields:fields(['根据状态',g.status],['来源（文件未含版本）',g.source]),sourceStatus:g.status,source:g.source?{title:g.source,edition:'版本未导出',loc:g.id,excerpt:'仅存根据正文及来源描述；无原件全文'}:null},{historical:g.status==='superseded'});
 }
 for(const q of data.questions){
   check(required(q,['id','text','tags','source','lines'])&&str(q.text)&&str(q.source)&&list(q.tags,200)&&q.tags.every(str)&&list(q.lines,3000),'DSH 疑问字段不符');
   check(['quote','intent','open','session','group','groupEn','title','object'].every(k=>q[k]===undefined||str(q[k])),'DSH 疑问附加字段不符');questions.add(q.id);
   const sourceKind=({he_asked:'DSH 登记为本人发问',reconstructed:'DSH 提炼候选（未确认）',unknown:'来源未知'}[q.source]||'来源类型：'+q.source);
   const topic=q.tags.find(x=>x.trim())?'导出标签 · '+q.tags.find(x=>x.trim()):'未登记标签';
   const text=[q.text,q.quote?'原话摘录：'+q.quote:'',q.intent?'意向：'+q.intent:'',q.open?'未决：'+q.open:''].filter(Boolean).join('\n\n');
   b.node(q.id,{kind:'question',title:q.text,text,topic,tags:q.tags,sourceKind,status:q.source==='reconstructed'?'candidate':'',rawKind:'question',source:q.quote?{title:'DSH 疑问原话摘录',edition:'未导出原件版本',loc:q.id,excerpt:q.quote}:null,
    fields:fields(['插件来源类型（非 Core actor/role）',q.source],['会话别名（仅本次导出）',q.session],['原导出标签（可能含宿主推断）',q.tags],['上游显示组（非登记分类）',q.group],['上游简题',q.title],['对象',q.object],['原话摘录（非完整会话）',q.quote],['意向',q.intent],['未决',q.open])});
   for(const l of q.lines){
     check(required(l,['id','answer','status','reason','result','open','grounds'])&&[l.answer,l.status,l.reason,l.result,l.open].every(str)&&list(l.grounds,3000),'DSH 理解线字段不符');
     lines.set(l.id,q.id);
     const t=[l.reason?'连接：'+l.reason:'',l.result?'结果：'+l.result:'',l.open?'未决：'+l.open:''].filter(Boolean).join('\n\n')||'该线没有导出文本；仅有记录引用。';
     b.node(l.id,{kind:'account',title:l.result||l.reason||'理解线',text:t,topic,tags:q.tags,rawKind:'line',status:l.status==='open'?'open':'',sourceStatus:l.status,source:{title:'DSH 回答记录引用',edition:'全文及版本未导出',loc:l.answer,excerpt:'仅有回答记录 ID；连接、结果和未决为理解线自身字段。'},fields:fields(['原理解线状态（不是解答报告）',l.status],['回答记录 ID（全文未导出）',l.answer],['连接',l.reason],['结果',l.result],['未决',l.open])},{historical:l.status==='superseded'});
     b.edge(l.id,q.id,'responds','DSH 理解线显式所属疑问（explains）','recorded',0,'explains');
     for(const g of l.grounds){check(required(g,['id','note','role'])&&str(g.note)&&str(g.role)&&b.byRaw.get(g.id)?.kind==='ground','理解线引用了缺失的根据');b.edge(l.id,g.id,'uses',[g.role,g.note].filter(Boolean).join(' · '),'recorded',0,'uses')}
   }
 }
 for(const e of data.relations){
   check(required(e,['from','to','kind'])&&questions.has(e.from)&&questions.has(e.to)&&str(e.kind)&&(e.note===undefined||str(e.note)),'DSH 关系端点或字段不符');
   const lineRef=e.fromLine!==undefined||e.toLine!==undefined;if(lineRef)check(lines.get(e.fromLine)===e.from&&lines.get(e.toLine)===e.to,'理解线关系与所属疑问不一致');
   const record=b.edge(lineRef?e.fromLine:e.from,lineRef?e.toLine:e.to,e.kind,e.note||'',e.kind==='via_answer'?'candidate':'recorded',0,e.kind);
   if(lineRef){record.questionFrom=b.id(e.from);record.questionTo=b.id(e.to);record.fromLine=e.fromLine;record.toLine=e.toLine}
 }
 for(const e of data.hints||[]){check(required(e,['from','to','kind'])&&questions.has(e.from)&&questions.has(e.to)&&str(e.kind)&&(e.note===undefined||str(e.note)),'候选线索端点不符');b.edge(e.from,e.to,e.kind,e.note||'DSH 导出的候选线索','candidate',0,e.kind)}
 if(data.editorial!==undefined){
   check(required(data.editorial,['nodes','links'])&&obj(data.editorial.nodes)&&list(data.editorial.links),'编注结构不符');
   for(const [raw,value] of Object.entries(data.editorial.nodes)){check(questions.has(raw)&&obj(value)&&Object.keys(value).every(k=>['topic','title'].includes(k)&&str(value[k])),'编注疑问或字段不符');b.byRaw.get(raw).fields.push(...fields(['Agent 编注标题（不覆盖原疑问）',value.title],['Agent 编注组（不是登记分类）',value.topic]))}
   for(const e of data.editorial.links){check(required(e,['from','to','kind','note'])&&questions.has(e.from)&&questions.has(e.to)&&e.kind==='agent_hint'&&str(e.note),'编注关系不符');b.edge(e.from,e.to,e.kind,e.note,'editorial')}
 }
 return b.finish(null,!!data.more,'DSH Atlas v1 紧凑导出。只包含导出范围内疑问、理解线和根据；摘录非完整会话，缺失署名、版本、独立判断事件及其他未导出对象不补造。');
}
// Only the interpretation and its explicit references become graph records.
// Original blocks stay in the private snapshot, outside the graph and editions.
function reader(data,keyName,label){
 const text=v=>str(v)&&v.trim()&&v.isWellFormed();
 const unique=(xs,what)=>{
   check(list(xs,LIMIT_NODES)&&xs.every(x=>obj(x)&&text(x.id)),what+'编号无效');
   const ids=new Set(xs.map(x=>x.id));
   check(ids.size===xs.length,what+'编号重复');
   return ids;
 };
 check(text(data.id)&&text(data.title)&&data.books?.length&&data.paragraphs?.length,'读解包缺少书版或读解');
 unique(data.books,'书版');unique(data.paragraphs,'段落');
 const refs=unique(data.citations,'引文'),blocks=new Set();
 for(const book of data.books){
   check(text(book.title)&&list(book.blocks),'书版结构错误');
   for(const block of book.blocks){
     check(text(block?.id)&&text(block.text)&&!blocks.has(block.id),'原文块无效或跨书重复');
     blocks.add(block.id);
   }
 }
 const id=(type,value)=>{
   const bytes=new TextEncoder().encode(JSON.stringify([data.id,value]));
   check(bytes.length<=93,'读解包和条目编号合计过长');
   return type+'.'+btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
 };
 const b=build(keyName,'第二读者 · '+label,'sr.reading/1');
 for(const p of data.paragraphs){
   check(text(p.text)&&text(p.revision)&&list(p.refs)&&p.refs.every(k=>refs.has(k)),'段落或其引文引用无效');
   b.node(id('p',p.id),{kind:'claim',title:Array.from(p.text).slice(0,28).join(''),text:p.text,topic:data.title,
     rawKind:'paragraph',fields:fields(['读解段落',p.id],['修订',p.revision])});
 }
 for(const c of data.citations){
   check(text(c.quote)&&text(c.block)&&(c.source==null||str(c.source))&&(c.translation==null||text(c.translation)),'引文结构错误');
   b.node(id('c',c.id),{kind:'ground',title:Array.from(c.quote).slice(0,28).join(''),text:c.quote,topic:data.title,
     rawKind:'citation',citation:c.id,fields:fields(['引文',c.id],['原文块',c.block],['译文',c.translation]),
     source:{title:data.title,edition:'原文位置待核对',loc:c.source||c.block,excerpt:c.quote}});
 }
 for(const p of data.paragraphs)for(const ref of new Set(p.refs))
   b.edge(id('p',p.id),id('c',ref),'evidence','读解在此处选用的引文');
 return b.finish(null,false,'第二读者读解包。原文块随私人工作区保留，打开引文可核对版本与字句。选据不代表认可。');
}
function parse(text,keyName,fileLabel){
 check(typeof text==='string'&&text.length<=LIMIT_BYTES,'文件超过本轮 8 MiB 限制');
 let data;try{data=JSON.parse(text.replace(/^\uFEFF/,''))}catch{bad('JSON 无效；只接受用户选择的 JSON 快照')}
 check(obj(data),'快照必须是 JSON 对象');check(/^local-[0-9]+$/.test(keyName),'内部资料源编号错误');
 if(data.format==='sr.reading/1')return reader(data,keyName,fileLabel);
 if(Object.hasOwn(data,'items')||Object.hasOwn(data,'statements'))return core(data,keyName,'本地 · Core 0.6 · '+fileLabel);
 if(Object.hasOwn(data,'questions'))return dsh(data,keyName,'本地 · '+(data.sample===true?'合成示例 · ':'')+'DSH v1 · '+fileLabel);
 bad('未识别的文件结构。请选择第二读者 sr.reading/1、DSH graph-data.json 或 Core 0.6 snapshot(port) 返回值；不支持 SQLite、HTML 或内部 demo 格式。')
}
root.AtlasImport={parse,LIMIT_BYTES,LIMIT_NODES,LIMIT_EDGES};
})(globalThis);
