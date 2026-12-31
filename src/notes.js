// Notes belong to Atlas, outside the read-only record graph.
(function(root){
'use strict';
const MAX_NOTES=200,MAX_REVISIONS=100,MAX_TEXT=4000;
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).length===keys.length&&keys.every(key=>Object.hasOwn(x,key));
const validId=id=>typeof id==='string'&&id.length>0&&id.length<=200;
const coordinate=n=>Number.isFinite(n)&&Math.abs(n)<=1e8;
const validRevision=r=>fields(r,['by','at','text'])&&r.by==='local'&&
 Number.isSafeInteger(r.at)&&r.at>=0&&r.at<=8640000000000000&&
 typeof r.text==='string'&&r.text.length<=MAX_TEXT&&!!r.text.trim();
function validate(list,ids){
 const seen=new Set();
 if(!Array.isArray(list)||list.length>MAX_NOTES||!list.every(n=>{
   if(!fields(n,['id','x','y','anchor','lost','revisions',...(n?.kind==='text'?['kind']:[])])||
      !validId(n.id)||!/^note-[a-z0-9-]+$/.test(n.id)||seen.has(n.id))return false;
   seen.add(n.id);
   return coordinate(n.x)&&coordinate(n.y)&&(n.anchor===null||ids.has(n.anchor))&&
     (n.lost===null||(!n.anchor&&validId(n.lost)))&&Array.isArray(n.revisions)&&
     n.revisions.length>0&&n.revisions.length<=MAX_REVISIONS&&n.revisions.every(validRevision);
 }))throw Error('便签内容、修订或锚点不符合工作区要求');
 return list;
}
function detach(list,removed,positions){
 let count=0;
 for(const note of list)if(note.anchor&&removed.has(note.anchor)){
   const p=positions.get(note.anchor);
   if(p){note.x+=p.x;note.y+=p.y}
   note.lost=note.anchor;note.anchor=null;count++;
 }
 return count;
}
root.AtlasNotes={validate,detach,MAX_NOTES,MAX_REVISIONS,MAX_TEXT};
})(globalThis);
