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
const validAgent=r=>fields(r,['by','session','preset','ticket','at','text'])&&r.by==='agent'&&
 validId(r.session)&&validId(r.preset)&&typeof r.ticket==='string'&&/^[a-f0-9-]{36}$/.test(r.ticket)&&
 validRevision({by:'local',text:r.text,at:r.at})&&r.text.length<=2000;
function validate(list,ids,agents=false,drawing=false,manual=false){
 const seen=new Set();
 if(!Array.isArray(list)||list.length>MAX_NOTES||!list.every(n=>{
   if(!fields(n,['id','x','y','anchor','lost','revisions',...(n?.kind==='text'?['kind']:[]),...(drawing&&n?.size!==undefined?['size']:[]),...(manual&&n?.collapsed!==undefined?['collapsed']:[])])||
      !validId(n.id)||!/^note-[a-z0-9-]+$/.test(n.id)||seen.has(n.id))return false;
   seen.add(n.id);
   return (n.collapsed===undefined||manual&&n.collapsed===true)&&(n.size===undefined||drawing&&fields(n.size,['w','h'])&&Number.isFinite(n.size.w)&&n.size.w>=64&&n.size.w<=1200&&Number.isFinite(n.size.h)&&n.size.h>=26&&n.size.h<=1200)&&n.size!==null&&coordinate(n.x)&&coordinate(n.y)&&(n.anchor===null||ids.has(n.anchor))&&
     (n.lost===null||(!n.anchor&&validId(n.lost)))&&Array.isArray(n.revisions)&&
     n.revisions.length>0&&n.revisions.length<=MAX_REVISIONS&&n.revisions.every(r=>validRevision(r)||(agents&&validAgent(r)));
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
root.AtlasNotes={validAgent,validate,detach,MAX_NOTES,MAX_REVISIONS,MAX_TEXT};
})(globalThis);
