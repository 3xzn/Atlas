// Reconcile one in-memory snapshot. Source keys stay stable during this page
// session. Keep presentation names locally, never serialize them for export.
(function(root) {
'use strict';
function trimLayout(layouts, invalid) {
 const result = structuredClone(layouts);
 const losses = {ranges:0, stamps:0, positions:0, notes:0, marks:0, threads:0};
 const keep = id => !invalid.has(id);
 for (const workspace of Object.values(result)) {
   const map = workspace.map;
   if(workspace.threads)losses.threads+=AtlasThreads.reconcile(workspace.threads,new Set(workspace.blocks.flatMap(b=>b.ids).filter(keep)));
   if(workspace.marks)losses.marks+=AtlasMarks.detach(workspace.marks,invalid,new Map(map.locations));
   if(workspace.notes)losses.notes+=AtlasNotes.detach(workspace.notes,invalid,new Map(map.locations));
   for (const item of ['locations','pins','cardOffsets']) {
     const old = map[item] || [];
     map[item] = old.filter(([id]) => keep(id));
     if(item==='locations')losses.positions += old.length-map[item].length;
   }
   for (const item of ['cards','blocked']) workspace[item]=(workspace[item]||[]).filter(keep);
   map.stamps=(map.stamps||[]).filter(stamp=>{
     stamp.members=stamp.members.filter(keep);
     if(stamp.members.length>=2)return true;
     losses.stamps++;
     return false;
   });
   if(workspace.blocks)workspace.blocks=workspace.blocks.filter(block=>{
     block.ids=block.ids.filter(keep);
     if(block.ids.length)return true;
     losses.ranges++;
     return false;
   });
 }
 return {layouts:result,losses};
}

async function prepare(dataset, replacement, sources, layouts) {
 const previous=sources[dataset];
 if(!previous?.localImport||replacement.id!==dataset||!replacement.localImport||
    previous.version!==replacement.version||previous.synthetic!==replacement.synthetic)
   throw Error('来源格式或样本类型不一致');
 const {manifest,compare}=root.AtlasPresentation;
 const [a,b]=await Promise.all([manifest(previous),manifest(replacement)]);
 const score=compare(a,b);
 if(!score.exact&&!score.plausible)throw Error('共同记录不足，无法确认是同一来源的更新。可单独导入查看。');
 for(const [key,other] of Object.entries(sources)){
   if(key===dataset||!other.localImport||other.version!==replacement.version)continue;
   if((await manifest(other)).fingerprint===b.fingerprint)
     throw Error('已有相同结构的来源，更新将造成方案恢复歧义');
 }
 const oldByKey=new Map(previous.nodes.map(n=>[n.recordId,n]));
 const newByKey=new Map(replacement.nodes.map(n=>[n.recordId,n]));
 const invalid=new Set(), removed=[], conflicts=[], added=[], edited=[];
 for(const [key,old] of oldByKey){
   if(!score.same.has(key)){
     invalid.add(old.id);
     (newByKey.has(key)?conflicts:removed).push(key);
   } else {
     const next=newByKey.get(key);
     if(old.text!==next.text||old.title!==next.title||old.sourceStatus!==next.sourceStatus||
        JSON.stringify(old.fields)!==JSON.stringify(next.fields))edited.push(key);
   }
 }
 for(const key of newByKey.keys())if(!oldByKey.has(key))added.push(key);
 return {dataset,replacement,matched:score.matched,removed,conflicts,added,edited,
   relationsChanged:a.relations!==b.relations,...trimLayout(layouts,invalid)};
}
root.AtlasRefresh={prepare};
})(globalThis);
