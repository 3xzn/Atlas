// Threads are user-drawn connections between two canvas nodes, outside the read-only record graph.
// A thread whose endpoint disappears is never reconnected automatically; the lost endpoint is kept instead.
(function(root){
'use strict';
const MAX_THREADS=200,MAX_REVISIONS=100,MAX_TEXT=300,MAX_ID=200,MAX_TIME=8640000000000000;
const THREAD_KEYS=['id','from','to','lost','revisions'];
const REVISION_KEYS=['by','at','text'];
const AGENT_REVISION_KEYS=['by','session','preset','ticket','at','text'];
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).length===keys.length&&keys.every(key=>Object.hasOwn(x,key));
const validId=v=>typeof v==='string'&&v.length>=1&&v.length<=MAX_ID;
const validRevision=r=>fields(r,REVISION_KEYS)&&r.by==='local'&&
 Number.isSafeInteger(r.at)&&r.at>=0&&r.at<=MAX_TIME&&
 typeof r.text==='string'&&r.text.length<=MAX_TEXT&&/\S/.test(r.text);
const validAgentRevision=r=>fields(r,AGENT_REVISION_KEYS)&&typeof r.text==='string'&&
 r.text.length<=MAX_TEXT&&!!(root.AtlasNotes&&typeof root.AtlasNotes.validAgent==='function'&&
 root.AtlasNotes.validAgent(r));
function validLost(lost,thread,ids){
 if(!Array.isArray(lost))return false;
 const endpoints=[thread.from,thread.to],seen=new Set();
 for(const id of lost){
  if(!endpoints.includes(id)||seen.has(id))return false;
  seen.add(id);
 }
 return endpoints.every(id=>seen.has(id)||ids.has(id));
}
function validate(list,ids,agents=false){
 const seen=new Set();
 if(!Array.isArray(list)||list.length>MAX_THREADS||!(ids instanceof Set)||!list.every(thread=>{
   if(!fields(thread,THREAD_KEYS)||!validId(thread.id)||!validId(thread.from)||!validId(thread.to)||
      !/^thread-[a-z0-9-]+$/.test(thread.id)||seen.has(thread.id)||thread.from===thread.to)return false;
   seen.add(thread.id);
   return validLost(thread.lost,thread,ids)&&
     Array.isArray(thread.revisions)&&thread.revisions.length>=1&&thread.revisions.length<=MAX_REVISIONS&&
     thread.revisions.every(r=>validRevision(r)||(agents===true&&validAgentRevision(r)));
 }))throw Error('连线的内容、修订或端点不符合工作区要求');
 return list;
}
function reconcile(list,ids){
 let count=0;
 for(const thread of list){
  let added=false;
  for(const endpoint of [thread.from,thread.to]){
   if(!ids.has(endpoint)&&!thread.lost.includes(endpoint)){
    thread.lost.push(endpoint);
    added=true;
   }
  }
  if(added)count++;
 }
 return count;
}
root.AtlasThreads={validate,reconcile,MAX_THREADS,MAX_REVISIONS};
})(globalThis);
