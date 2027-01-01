// Marks live beside notes, outside the read-only record graph.
(function(root){
'use strict';
const MAX_MARKS=200,MAX_REVISIONS=100,MAX_TEXT=200,MAX_COORD=1e8,MAX_TIME=8640000000000000;
const MARK_KEYS=['id','anchor','lost','revisions'];
const REVISION_KEYS=['by','at','kind','color','x','y','w','h'];
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).length===keys.length&&keys.every(key=>Object.hasOwn(x,key));
const validAnchor=v=>typeof v==='string'&&v.length<=MAX_TEXT;
const validCoordinate=n=>Number.isFinite(n)&&Math.abs(n)<=MAX_COORD;
const validSize=n=>Number.isFinite(n)&&n>0&&n<=MAX_COORD;
const validRevision=r=>fields(r,REVISION_KEYS)&&r.by==='local'&&
 Number.isSafeInteger(r.at)&&r.at>=0&&r.at<=MAX_TIME&&
 (r.kind==='highlight'||r.kind==='circle')&&
 (r.color==='amber'||r.color==='mint'||r.color==='rose'||r.color==='blue')&&
 validCoordinate(r.x)&&validCoordinate(r.y)&&validSize(r.w)&&validSize(r.h);
function validate(list,ids){
 const seen=new Set();
 if(!Array.isArray(list)||list.length>MAX_MARKS||!(ids instanceof Set)||!list.every(mark=>{
   if(!fields(mark,MARK_KEYS)||typeof mark.id!=='string'||mark.id.length>MAX_TEXT||
      !/^mark-[a-z0-9-]+$/.test(mark.id)||seen.has(mark.id))return false;
   seen.add(mark.id);
   return (mark.anchor===null||(validAnchor(mark.anchor)&&ids.has(mark.anchor)))&&
     (mark.lost===null||(mark.anchor===null&&validAnchor(mark.lost)&&mark.lost.length>0))&&
     Array.isArray(mark.revisions)&&mark.revisions.length>=1&&mark.revisions.length<=MAX_REVISIONS&&
     mark.revisions.every(validRevision);
 }))throw Error('标记的内容、修订或锚点不符合工作区要求');
 return list;
}
function detach(list,removed,positions){
 let count=0;
 for(const mark of list)if(mark.anchor!==null&&removed.has(mark.anchor)){
   const anchor=mark.anchor;
   const p=positions&&typeof positions.get==='function'?positions.get(anchor):undefined;
   if(p)for(const revision of mark.revisions){
     revision.x+=p.x;
     revision.y+=p.y;
   }
   mark.lost=anchor;
   mark.anchor=null;
   count++;
 }
 return count;
}
root.AtlasMarks={validate,detach,MAX_MARKS,MAX_REVISIONS};
})(globalThis);
