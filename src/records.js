// Read model shared by the standalone page and DSH. Sources are replaced
// as units. No database handle, host identity, draft or write grant lives here.
(function(root){
'use strict';
function catalog(sources,names){
 const origins=new Map(),byRecord=new WeakMap();
 let combined=null,generation=0;
 function index(source){
   const records=new Map();
   for(const n of source.nodes){
     const key=n.recordId??n.id;
     if(records.has(key)||origins.has(n.id)&&origins.get(n.id)!==source.id)throw Error('资料源记录编号冲突');
     records.set(key,n);
   }
   byRecord.set(source,records);
 }
 function replace(key,source){
   if(source.id!==key)throw Error('快照标识不匹配');
   index(source);
   if(sources[key])for(const n of sources[key].nodes)origins.delete(n.id);
   sources[key]=source;names[key]=source.title;
   for(const n of source.nodes)origins.set(n.id,key);
   combined=null;generation++;
 }
 function clearImports(){
   for(const [key,d] of Object.entries(sources))if(d.localImport){
     for(const n of d.nodes)origins.delete(n.id);
     delete sources[key];delete names[key];
   }
   combined=null;generation++;
 }
 for(const [key,d] of Object.entries(sources)){
   index(d);
   for(const n of d.nodes)origins.set(n.id,key);
 }
 function view(){
   if(combined)return combined;
   const M=root.AtlasModel;
   const vs=Object.values(sources).map(d=>M.read(d,{through:d.maxThrough??M.MAX_SEQ}));
   const nodes=vs.flatMap(v=>v.nodes);
   return combined={nodes,edges:vs.flatMap(v=>v.edges),events:vs.flatMap(v=>v.events),
     heads:Object.assign({},...vs.map(v=>v.heads)),state:new Map(vs.flatMap(v=>[...v.state])),
     byId:new Map(nodes.map(n=>[n.id,n])),partial:vs.some(v=>v.partial)};
 }
 function locate(id){
   const key=origins.get(id),source=sources[key];
   if(!source?.localImport)return null;
   const n=source.importView.byId.get(id);
   return n?{key,format:source.version,record:n.recordId,kind:n.rawKind||n.kind,
     through:source.importView.through,partial:source.importView.partial,sample:!!source.synthetic}:null;
 }
 // Keys such as local-1 are page-local. Exact snapshot references can be
 // resolved after reordering imports. Ambiguity and stale inputs fail closed.
 const hashes=new WeakMap();
 function digest(d){
   if(!hashes.has(d))hashes.set(d,root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(d.workspaceRaw))
     .then(bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')));
   return hashes.get(d);
 }
 async function reference(id){
   const info=locate(id);
   if(!info)return null;
   const {key,...record}=info,d=sources[key];
   if(typeof d.workspaceRaw!=='string')return null;
   const snapshot=await digest(d);
   return sources[key]===d?{...record,snapshot}:null;
 }
 async function resolve(ref){
   if(!ref)return null;
   const start=generation;
   const candidates=Object.values(sources).filter(d=>d.localImport&&d.version===ref.format&&
     typeof d.workspaceRaw==='string'&&byRecord.get(d)?.has(ref.record));
   const hits=[];
   for(const d of candidates)if(await digest(d)===ref.snapshot)hits.push(d);
   const d=hits[0];
   if(start!==generation||hits.length!==1||sources[d.id]!==d)return null;
   const n=byRecord.get(d).get(ref.record),info=locate(n.id);
   return info&&['kind','through','partial','sample'].every(k=>ref[k]===info[k])?n.id:null;
 }
 return {origins,replace,clearImports,view,locate,reference,resolve};
}
root.AtlasRecords={catalog};
})(globalThis);
