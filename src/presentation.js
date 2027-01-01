/* Portable, explicitly exported presentation plans. No record body, title,
   source filename, arbitrary user label, query, history or credential is serialized.
   All matching and integrity checking run locally. */
(function(root){
'use strict';
const SCHEMA='atlas-presentation/1',MAX_BYTES=8*1024*1024,MAX_RECORDS=24000,MAX_SOURCES=32;
const ok=(v,msg)=>{if(!v)throw Error(msg||'呈现方案结构不符合版本 1')};
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const own=(o,k)=>Object.hasOwn(o,k);
const fields=(o,ks)=>object(o)&&Object.keys(o).length===ks.length&&ks.every(k=>own(o,k));
const list=(a,n=MAX_RECORDS)=>Array.isArray(a)&&a.length<=n;
const identifier=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
const alias=x=>typeof x==='string'&&/^s[1-9][0-9]{0,2}$/.test(x);
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const num=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e8;
const bool=x=>typeof x==='boolean';
const cleanLayers=['recorded','derived','candidate','editorial'];
const sorted=(a,b)=>a<b?-1:a>b?1:0;
const canon=x=>Array.isArray(x)?x.map(canon):object(x)?Object.fromEntries(Object.keys(x).sort(sorted).map(k=>[k,canon(x[k])])):x;
const stable=x=>JSON.stringify(canon(x));
async function hash(x){
 ok(root.crypto?.subtle,'当前浏览器缺少本地 SHA-256 校验能力，未保存或应用方案');
 const a=await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(x)));
 return Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,'0')).join('')
}
const rid=n=>n.recordId||n.id;
const format=d=>d.localImport?d.version:'demo:'+d.id+':'+d.version;
const manifestCache=new WeakMap();
function manifest(d){
 if(manifestCache.has(d))return manifestCache.get(d);
 const result=(async()=>{
  const fmt=format(d),byId=new Map(d.nodes.map(n=>[n.id,n])),owners=new Map();
  for(const e of d.edges)if(e.role==='responds')owners.set(e.from,rid(byId.get(e.to)));
  const records=await Promise.all(d.nodes.map(async n=>{
   const k=rid(n);ok(identifier(k)&&identifier(n.kind),'资料源记录键不符合可携带方案规范');
   let proof;
   if(fmt==='Core 0.6'){
    // Core events are immutable. Hash their canonical original parameter
    // object and statement provenance; never store its text or parameters.
    const p=n.fields?.find(f=>f.label==='原始参数');
    proof=[fmt,k,n.kind,n.rawKind,n.seq,n.role,n.author,n.entry,p?JSON.parse(p.value):null]
   }else if(fmt==='DSH Atlas v1'){
    // No library UUID exists in graph-data v1. Stable record IDs and their
    // role/owner/source fingerprint are the conservative continuity anchor.
    proof=[fmt,k,n.kind,n.rawKind,n.kind==='question'?n.sourceKind:null,n.kind==='account'?(owners.get(n.id)||null):null,n.kind==='account'?n.source?.loc||null:null,n.kind==='ground'?n.source?.title||null:null]
   }else if(fmt==='sr.reading/1'){
    // Do not reattach an excerpt to another edition or a re-used paragraph ID.
    proof=[fmt,k,n.kind,n.text,n.source?.loc??null,n.fields];
   }else proof=[fmt,k,n.kind];
   return [k,n.kind,await hash(proof)]
  }));
  records.sort((a,b)=>sorted(a[0],b[0]));
  const edges=d.edges.map(e=>[rid(byId.get(e.from)),rid(byId.get(e.to)),e.rawRole||e.role,e.layer,e.questionFrom?rid(byId.get(e.questionFrom)):null,e.questionTo?rid(byId.get(e.questionTo)):null]).map(stable).sort(sorted);
  const relations=await hash(edges),signature={format:fmt,synthetic:!!d.synthetic,records,relations};
  return {...signature,fingerprint:await hash(signature)}
 })();
 manifestCache.set(d,result);return result
}
function refsOf(w){
 return [...(w.map?.locations||[]).map(x=>x[0]),...(w.map?.pins||[]).map(x=>x[0]),...(w.map?.cardOffsets||[]).map(x=>x[0]),...(w.map?.stamps||[]).flatMap(s=>s.members),...(w.cards||[]),...(w.blocked||[]),...(w.blocks||[]).flatMap(b=>b.ids)]
}
async function create(D,layouts,active,camera,allowDemo=false){
 const byId=new Map(Object.entries(D).flatMap(([k,d])=>d.nodes.map(n=>[n.id,[k,rid(n)]])));
 const keys=new Set([active.dataset]);
 for(const [k,w] of Object.entries(layouts)){
  if(k!=='composition'&&own(D,k))keys.add(k);
  for(const id of refsOf(w)){const found=byId.get(id);if(found)keys.add(found[0])}
 }
 ok(allowDemo||[...keys].some(k=>D[k]?.localImport),'先导入本地只读快照，再保存呈现方案');
 ok(keys.size<=MAX_SOURCES,'本次方案资料源过多，请缩小范围');
 const aliases=new Map([...keys].map((k,i)=>[k,'s'+(i+1)]));
 const sources=await Promise.all([...keys].map(async k=>({key:aliases.get(k),...await manifest(D[k])})));
 ok(sources.reduce((a,b)=>a+b.records.length,0)<=MAX_RECORDS,'本次方案记录索引过大');
 const ref=id=>{const x=byId.get(id);return x&&aliases.has(x[0])?aliases.get(x[0])+'::'+x[1]:null};
 const workspaces=[];
 for(const [k,w] of Object.entries(layouts)){
  if(k!=='composition'&&!aliases.has(k))continue;
  const scope=aliases.get(k),members=k==='composition'?new Set((w.blocks||[]).flatMap(b=>b.ids)):null;
  const allowed=id=>{const x=byId.get(id);return x&&(members?members.has(id):x[0]===k)&&ref(id)};
  const positions=(w.map?.locations||[]).filter(([id])=>allowed(id)).map(([id,p])=>{ok(p&&num(p.x)&&num(p.y),'布局坐标超出可保存范围，未下载方案');return [ref(id),p.x,p.y]});
  const pos=new Set(positions.map(t=>t[0])),has=id=>allowed(id)&&pos.has(ref(id));
  const points=a=>(a||[]).filter(([id])=>has(id)).map(([id,p])=>{ok(p&&num(p.x)&&num(p.y),'固定点或偏移超出可保存范围');return [ref(id),p.x,p.y]});
  const refs=a=>[...new Set((a||[]).filter(has).map(ref))];
  const workspace={source:k==='composition'?'composition':scope,positions,pins:points(w.map?.pins),offsets:points(w.map?.cardOffsets),stamps:(w.map?.stamps||[]).map(s=>refs(s.members)).filter(a=>a.length>=2),cards:refs(w.cards),blocked:refs(w.blocked),autoPreview:!!w.autoPreview,camera:k==='composition'?(camera||w.map?.camera||null):null};
  if(k==='composition')workspace.blocks=(w.blocks||[]).map(b=>({members:refs(b.ids),compact:!!b.compact})).filter(b=>b.members.length);
  workspaces.push(workspace)
 }
 const payload={schema:SCHEMA,sources,workspaces,active:{source:aliases.get(active.dataset),composition:!!active.composing,expanded:!!active.expanded,layers:active.layers.filter(x=>cleanLayers.includes(x)),depth:active.depth}};
 const file={...payload,checksum:await hash(payload)};
 // Apply the same source uniqueness and byte checks as the actual download/restore.
 await plan(file,D,allowDemo);
 ok(new TextEncoder().encode(JSON.stringify(file,null,2)).length<=MAX_BYTES,'方案超过 8 MiB，未下载');
 return file
}
async function validate(f,allowDemo=false){
 ok(fields(f,['schema','sources','workspaces','active','checksum'])&&f.schema===SCHEMA,'不支持的呈现方案版本或附加字段');
 ok(hex(f.checksum),'方案校验码无效');
 const {checksum,...payload}=f;ok(await hash(payload)===checksum,'方案校验失败：文件已损坏或改动');
 ok(list(f.sources,MAX_SOURCES)&&f.sources.length>0&&list(f.workspaces,MAX_SOURCES+1)&&f.workspaces.length>0,'方案资料源或工作区数量不符');
 const sources=new Map(),refSet=new Set();let count=0;
 for(const s of f.sources){
  ok(fields(s,['key','format','synthetic','records','relations','fingerprint'])&&alias(s.key)&&!sources.has(s.key)&&typeof s.format==='string'&&/^(DSH Atlas v1|Core 0\.6|sr\.reading\/1|demo:[a-z0-9-]+:[A-Za-z0-9_.:-]+)$/.test(s.format)&&bool(s.synthetic)&&hex(s.relations)&&hex(s.fingerprint)&&list(s.records)&&s.records.length>0,'资料源标识不合法');
  const keys=new Set();for(const r of s.records){ok(Array.isArray(r)&&r.length===3&&identifier(r[0])&&identifier(r[1])&&hex(r[2])&&!keys.has(r[0]),'资料源记录索引无效或重复');keys.add(r[0]);refSet.add(s.key+'::'+r[0])}
  count+=s.records.length;ok(count<=MAX_RECORDS,'记录索引超过限制');
  const {key,fingerprint,...sig}=s;ok(await hash(sig)===fingerprint,'资料源结构指纹不一致');
  sources.set(s.key,s)
 }
 ok(allowDemo||[...sources.values()].some(s=>!s.format.startsWith('demo:')),'此功能只接受含本地快照的方案');
 const scopes=new Set();
 for(const w of f.workspaces){
  const comp=w?.source==='composition',props=['source','positions','pins','offsets','stamps','cards','blocked','autoPreview','camera',...(comp?['blocks']:[])];
  ok(fields(w,props)&&!scopes.has(w.source)&&(comp||sources.has(w.source))&&bool(w.autoPreview),'工作区类型或字段无效');scopes.add(w.source);
  const validRef=r=>typeof r==='string'&&refSet.has(r)&&(comp||r.startsWith(w.source+'::'));
  const pts=(a,allowed)=>{ok(list(a),'坐标数量超限');const set=new Set();for(const x of a){ok(Array.isArray(x)&&x.length===3&&validRef(x[0])&&(!allowed||allowed.has(x[0]))&&!set.has(x[0])&&num(x[1])&&num(x[2]),'无效或重复记录坐标');set.add(x[0])}return set};
  const positions=pts(w.positions),pins=pts(w.pins,positions);pts(w.offsets,positions);
  const refs=a=>{ok(list(a)&&a.every(r=>validRef(r)&&positions.has(r))&&new Set(a).size===a.length,'方案含越界、缺失或重复记录键');return new Set(a)};
  refs(w.cards);refs(w.blocked);
  ok(list(w.stamps),'图章数量超限');const allStampMembers=new Set();
  for(const members of w.stamps){const m=refs(members);ok(m.size>=2&&[...m].every(r=>pins.has(r)&&!allStampMembers.has(r)),'图章成员缺少固定坐标或重复');m.forEach(r=>allStampMembers.add(r))}
  ok(w.camera===null||(comp&&fields(w.camera,['cx','cy','scale'])&&num(w.camera.cx)&&num(w.camera.cy)&&num(w.camera.scale)&&w.camera.scale>=.025&&w.camera.scale<=6),'镜头参数错误');
  if(comp){ok(list(w.blocks),'自由画布范围超限');const union=new Set();for(const b of w.blocks){ok(fields(b,['members','compact'])&&bool(b.compact)&&refs(b.members).size>0,'范围成员或呈现粒度无效');b.members.forEach(r=>union.add(r))}ok(positions.size===union.size&&[...positions].every(r=>union.has(r)),'自由画布位置与成员不一致')}
 }
 const a=f.active;ok(fields(a,['source','composition','expanded','layers','depth'])&&sources.has(a.source)&&bool(a.composition)&&bool(a.expanded)&&list(a.layers,4)&&new Set(a.layers).size===a.layers.length&&a.layers.every(x=>cleanLayers.includes(x))&&[1,2,3].includes(a.depth)&&scopes.has(a.composition?'composition':a.source),'当前视图或偏好无效');
 return f
}
async function parse(text,allowDemo=false){ok(typeof text==='string'&&new TextEncoder().encode(text).length<=MAX_BYTES,'方案文件超过 8 MiB');let f;try{f=JSON.parse(text.replace(/^\uFEFF/,''))}catch{throw Error('不是有效的方案 JSON')}return validate(f,allowDemo)}
function compare(s,c){
 const now=new Map(c.records.map(r=>[r[0],r])),same=new Set();
 let conflicts=0;
 for(const [id,kind,proof] of s.records){
  const v=now.get(id);
  if(v&&kind===v[1]&&proof===v[2])same.add(id);
  else if(v)conflicts++;
 }
 const matched=same.size;
 const plausible=!s.format.startsWith('demo:')&&matched>=2&&matched>=Math.ceil(Math.min(s.records.length,c.records.length)/2);
 return {c,same,matched,conflicts,exact:c.fingerprint===s.fingerprint,plausible};
}
async function plan(file,D,allowDemo=false){
 await validate(file,allowDemo);
 const wanted=new Set(file.sources.map(s=>s.format+'|'+s.synthetic));
 const current=await Promise.all(Object.entries(D).filter(([key,d])=>wanted.has(format(d)+'|'+!!d.synthetic)).map(async ([key,d])=>({key,d,...await manifest(d)})));
 const mapped=new Map(),used=new Set(),translate=new Map();
 const report={sources:[],matched:0,missing:0,added:0,conflicts:0,positions:0,droppedStamps:0,droppedRanges:0,partialStamps:0,partialRanges:0};
 for(const s of file.sources){
  const candidates=current.filter(c=>c.format===s.format&&c.synthetic===s.synthetic);
  const scored=candidates.map(c=>compare(s,c));const exact=scored.filter(x=>x.exact);
  // No stable store identity exists in DSH v1 or Core snapshot. Require a
  // unique exact structural match or strong, unique shared record continuity.
  // An ambiguity is a refusal, never solved by filename or title similarity.
  const plausible=scored.filter(x=>x.plausible);
  const choices=exact.length?exact:plausible;
  ok(choices.length===1,choices.length?'存在重复或歧义的资料源，请清除并仅重新导入对应快照':'找不到兼容资料源：请重新导入原快照或具有足够相同记录键的更新版');
  const x=choices[0];ok(!used.has(x.c.key),'同一当前资料源不能替代两个不同保存来源');used.add(x.c.key);mapped.set(s.key,x.c.key);
  const liveByRaw=new Map(x.c.d.nodes.map(n=>[rid(n),n.id]));
  for(const id of x.same)translate.set(s.key+'::'+id,liveByRaw.get(id));
  const row={key:s.key,current:x.c.key,format:s.format,exact:x.exact,matched:x.matched,missing:s.records.length-x.matched,added:x.c.records.length-x.matched,conflicts:x.conflicts};
  report.sources.push(row);for(const k of ['matched','missing','added','conflicts'])report[k]+=row[k]
 }
 const result={};
 for(const w of file.workspaces){
  const comp=w.source==='composition',key=comp?'composition':mapped.get(w.source),ref=r=>translate.get(r),refs=a=>a.map(ref).filter(Boolean);
  const points=a=>a.filter(t=>ref(t[0])).map(t=>[ref(t[0]),{x:t[1],y:t[2]}]);
  const stamps=[];w.stamps.forEach((group,i)=>{const members=refs(group);if(members.length>=2){stamps.push({id:'stamp-presentation-'+(i+1),name:'图章 '+(i+1),members});if(members.length!==group.length)report.partialStamps++}else report.droppedStamps++});
  const map={camera:w.camera,locations:points(w.positions),pins:points(w.pins),cardOffsets:points(w.offsets),stamps};
  const layout={map,cards:refs(w.cards),blocked:refs(w.blocked),autoPreview:w.autoPreview};report.positions+=map.locations.length;
  if(comp){layout.blocks=[];w.blocks.forEach((b,i)=>{const ids=refs(b.members);if(ids.length){layout.blocks.push({id:'range-presentation-'+(i+1),name:'范围 '+(i+1),ids,compact:b.compact});if(ids.length!==b.members.length)report.partialRanges++}else report.droppedRanges++})}
  result[key]=layout
 }
 const a=file.active;return {layouts:result,active:{dataset:mapped.get(a.source),composing:a.composition,expanded:a.expanded,layers:[...a.layers],depth:a.depth},report,sourceKeys:[...mapped.values()]}
}
root.AtlasPresentation={SCHEMA,MAX_BYTES,create,parse,plan,manifest,compare};
})(globalThis);
