// Marks live beside notes, outside the read-only record graph.
(function(root){
'use strict';
const MAX_MARKS=200,MAX_REVISIONS=100,MAX_TEXT=200,MAX_AGENT_TEXT=300,MAX_COORD=1e8,MAX_TIME=8640000000000000;
const MARK_KEYS=['id','anchor','lost','revisions'];
const REVISION_KEYS=['by','at','kind','color','x','y','w','h'];
const AGENT_REVISION_KEYS=['by','at','session','preset','ticket','text','kind','color','x','y','w','h'];
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).length===keys.length&&keys.every(key=>Object.hasOwn(x,key));
const validAnchor=v=>typeof v==='string'&&v.length<=MAX_TEXT;
const validCoordinate=n=>Number.isFinite(n)&&Math.abs(n)<=MAX_COORD;
const validSize=n=>Number.isFinite(n)&&n>0&&n<=MAX_COORD;
const validStyle=r=>(r.kind==='highlight'||r.kind==='circle'||r.kind==='pen')&&
 (r.color==='amber'||r.color==='mint'||r.color==='rose'||r.color==='blue')&&
 validCoordinate(r.x)&&validCoordinate(r.y)&&validSize(r.w)&&validSize(r.h);
const validPoints=a=>Array.isArray(a)&&a.length>=2&&a.length<=512&&a.every(q=>Array.isArray(q)&&q.length===2&&q.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
const validRevision=(r,drawing)=>fields(r,r?.kind==='pen'&&drawing?[...REVISION_KEYS,'points']:REVISION_KEYS)&&r.by==='local'&&(r.kind!=='pen'||drawing&&validPoints(r.points))&&
 Number.isSafeInteger(r.at)&&r.at>=0&&r.at<=MAX_TIME&&validStyle(r);
const validAgent=r=>!!(root.AtlasNotes&&typeof root.AtlasNotes.validAgent==='function'&&
 root.AtlasNotes.validAgent({by:r.by,at:r.at,session:r.session,preset:r.preset,ticket:r.ticket,text:r.text}));
const validAgentRevision=r=>fields(r,AGENT_REVISION_KEYS)&&
 typeof r.text==='string'&&r.text.length<=MAX_AGENT_TEXT&&r.kind!=='pen'&&validStyle(r)&&validAgent(r);
function validate(list,ids,agents=false,drawing=false){
 const seen=new Set();
 if(!Array.isArray(list)||list.length>MAX_MARKS||!(ids instanceof Set)||!list.every(mark=>{
   if(!fields(mark,MARK_KEYS)||typeof mark.id!=='string'||mark.id.length>MAX_TEXT||
      !/^mark-[a-z0-9-]+$/.test(mark.id)||seen.has(mark.id))return false;
   seen.add(mark.id);
   return (mark.anchor===null||(validAnchor(mark.anchor)&&ids.has(mark.anchor)))&&
     (mark.lost===null||(mark.anchor===null&&validAnchor(mark.lost)&&mark.lost.length>0))&&
     Array.isArray(mark.revisions)&&mark.revisions.length>=1&&mark.revisions.length<=MAX_REVISIONS&&
     mark.revisions.every(r=>validRevision(r,drawing)||(agents===true&&validAgentRevision(r)))&&
     (!mark.revisions.some(r=>r.kind==='pen')||
       (mark.anchor===null&&mark.lost===null&&mark.revisions.every(r=>r.kind==='pen')));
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
