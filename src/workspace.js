// An explicit private document. Never pass a workspace to browser storage or a model.
// The only accepted data sources are JSON snapshots re-parsed by the normal importers.
(function(root){
'use strict';
const NOTE_VIEW='atlas-workspace/9';
const DRAWING='atlas-workspace/8';
const ATTESTED='atlas-workspace/7';
const LINKED='atlas-workspace/6';
const MARKED='atlas-workspace/5';
const AUTHORED='atlas-workspace/4',WRITING='atlas-workspace/3',SCHEMA='atlas-workspace/2',LEGACY='atlas-workspace/1',MAX_BYTES=24*1024*1024;
const bytes=s=>new TextEncoder().encode(s);
function check(value,message='私人工作区结构无效'){if(!value)throw Error(message)}
const fields=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&
  Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const local=id=>/^local-[1-9]\d{0,8}$/.test(id);
const validLabel=s=>typeof s==='string'&&s.length<=512;
const demo=D=>Object.fromEntries(Object.entries(D).filter(([,d])=>!d.localImport));
async function checksum(payload){
 check(root.crypto?.subtle,'当前环境不支持本地文件校验');
 const digest=await root.crypto.subtle.digest('SHA-256',bytes(JSON.stringify(payload)));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
function source(raw,id,label){
 check(typeof raw==='string'&&bytes(raw).length<=AtlasImport.LIMIT_BYTES,'单份快照超过 8 MiB');
 return {...AtlasImport.parse(raw,id,label),workspaceRaw:raw};
}
function names(before,after,member){
 const index=new Map(before.map(item=>[JSON.stringify(item[member]),item.name]));
 return after.map(item=>index.get(JSON.stringify(item[member]))??item.name);
}
async function create(D,layouts,active,camera,view){
 const sources=Object.values(D).filter(d=>d.localImport).map(d=>({id:d.id,raw:d.workspaceRaw}));
 check(sources.length<=32&&sources.every(s=>typeof s.raw==='string'),'缺少原快照或资料源过多');
 check(sources.reduce((n,s)=>n+s.raw.length,0)<=MAX_BYTES,'工作区超过 24 MiB');
 const presentation=await AtlasPresentation.create(D,layouts,active,camera,!sources.length);
 const plan=await AtlasPresentation.plan(presentation,D,!sources.length);
 const labels=Object.entries(plan.layouts).map(([key,w])=>({
   key,blocks:names(layouts[key].blocks||[],w.blocks||[],'ids'),
   stamps:names(layouts[key].map.stamps||[],w.map.stamps,'members')
 }));
 const notes=layouts.composition?.notes||[];
 const marks=layouts.composition?.marks||[];
 const threads=layouts.composition?.threads||[];
 const attested=marks.some(m=>Array.isArray(m?.revisions)&&m.revisions.some(r=>r?.by==='agent'))||
   threads.some(t=>Array.isArray(t?.revisions)&&t.revisions.some(r=>r?.by==='agent'));
 const manual=notes.some(n=>n.collapsed===true);
 const drawing=manual||notes.some(n=>n.size)||marks.some(m=>m.revisions.some(r=>r.kind==='pen'));
 const schema=manual?NOTE_VIEW:drawing?DRAWING:attested?ATTESTED:threads.length?LINKED:marks.length?MARKED:notes.some(n=>n.revisions.some(r=>r.by==='agent'))?AUTHORED:
    !sources.length||notes.some(n=>n.kind==='text')?WRITING:notes.length?SCHEMA:LEGACY;
 const payload={schema,sources,presentation,labels,view,...(schema!==LEGACY?{notes}:{}),...(drawing||attested||threads.length?{threads}:{}),...(drawing||attested||marks.length||threads.length?{marks}:{})};
 const text=JSON.stringify({...payload,checksum:await checksum(payload)});
 await parse(text,D);
 return text;
}
async function parse(text,D){
 check(bytes(text).length<=MAX_BYTES,'工作区超过 24 MiB');
 const file=JSON.parse(text.replace(/^\uFEFF/,''));
 if(file?.schema==='atlas-workspace/5'&&Object.hasOwn(file,'researchJudgments'))
   throw Error('这是旧研究原型的草稿。请保留原文件，在对应原型中查看；不会覆盖当前画布。');
 const manual=file?.schema===NOTE_VIEW,drawing=manual||file?.schema===DRAWING,attested=file?.schema===ATTESTED||drawing,linked=file?.schema===LINKED||attested,marked=linked||file?.schema===MARKED;
 check(fields(file,['schema','sources','presentation','labels','view','checksum',...(file?.schema!==LEGACY?['notes']:[]),...(marked?['marks']:[]),...(linked?['threads']:[])])&&accepts(file.schema));
 const {checksum:sum,...payload}=file;
 check(await checksum(payload)===sum,'工作区校验失败，内容可能已损坏或改动');
 const {sources,presentation,labels,view}=payload;
 check(Array.isArray(sources)&&(sources.length>0||file.schema===WRITING||file.schema===AUTHORED||marked)&&sources.length<=32);
 const all=demo(D),imports=[];
 let count=0;
 for(const item of sources){
   check(fields(item,['id','raw'])&&typeof item.id==='string'&&local(item.id)&&!Object.hasOwn(all,item.id));
   const d=source(item.raw,item.id,'快照 '+(imports.length+1));
   count+=d.nodes.length;
   check(count<=24000,'工作区超过 24000 个对象');
   all[item.id]=d;imports.push(d);
 }
 const validated=await AtlasPresentation.parse(JSON.stringify(presentation),!sources.length);
 const plan=await AtlasPresentation.plan(validated,all,!sources.length);
 check(plan.report.sources.every(s=>s.exact)&&imports.every(d=>plan.sourceKeys.includes(d.id)),
   '工作区与内含快照不完全一致');
 const scopes=new Set(Object.keys(plan.layouts));
 check(Array.isArray(labels)&&labels.length===scopes.size);
 for(const item of labels){
   check(fields(item,['key','blocks','stamps'])&&typeof item.key==='string'&&scopes.delete(item.key));
   const w=plan.layouts[item.key];
   for(const [kind,items] of [['blocks',w.blocks||[]],['stamps',w.map.stamps]]){
     const list=item[kind];
     check(Array.isArray(list)&&list.length===items.length&&list.every(validLabel),'工作区名称与布局不符');
     items.forEach((entry,i)=>entry.name=list[i]);
   }
 }
 check(fields(view,['focus','reading','camera'])&&typeof view.reading==='boolean');
 const {focus,camera:c}=view;
 check(fields(c,['cx','cy','scale'])&&[c.cx,c.cy,c.scale].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e8)&&c.scale>=.025&&c.scale<=6);
 const {active,layouts}=plan;
 if(file.schema!==LEGACY){
   check(layouts.composition,'便签缺少所属画布');
   const ids=new Set(layouts.composition.blocks.flatMap(b=>b.ids));
   layouts.composition.notes=AtlasNotes.validate(file.notes,ids,marked||file.schema===AUTHORED,drawing,manual);
   if(linked)layouts.composition.threads=AtlasThreads.validate(file.threads,ids,attested);
   if(marked)layouts.composition.marks=AtlasMarks.validate(file.marks,ids,attested,drawing);
 }
 const members=active.composing?layouts.composition.blocks.flatMap(b=>b.ids):all[active.dataset].nodes.map(n=>n.id);
 check(focus===null||members.includes(focus),'选中项不在当前工作区');
 return {imports,layouts,active,view,count};
}
const accepts=s=>s===NOTE_VIEW||s===DRAWING||s===ATTESTED||s===LINKED||s===MARKED||s===AUTHORED||s===WRITING||s===SCHEMA||s===LEGACY;
root.AtlasWorkspace={SCHEMA,accepts,MAX_BYTES,source,create,parse};
})(globalThis);
