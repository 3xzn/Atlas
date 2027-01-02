// Host-side review context. Never serialized into an Atlas workspace, passed
// to iframe code or accepted as permission. Only verified host reads belong here.
// The eventual writer must still recheck authority and heads in its transaction.
const requireValue=(ok,reason)=>{if(!ok)throw Error(reason)};
export function context(scope,view,{target=null,aspect=null}={}){
 const {library,space,actor}=scope;
 requireValue([library,space,actor].every(v=>typeof v==='string'&&v.trim()),'UNBOUND');
 requireValue(view?.version==='Core 0.6'&&!view.partial&&Number.isSafeInteger(view.through),'INCOMPLETE');
 const find=id=>{
   if(id===null)return null;
   const node=view.byId.get(id);
   requireValue(node&&node.importFormat==='Core 0.6'&&node.recordId,'MISSING');
   return node.recordId;
 };
 const record=find(target),part=find(aspect);
 requireValue(record!==null||part===null,'MISSING');
 const head=axis=>{
   const h=view.heads[JSON.stringify([actor,target,aspect,axis])];
   return h?{id:h.recordId,value:h.value}:null;
 };
 const amendment=view.events.findLast(e=>e.type==='amend'&&e.target===target);
 return {library,space,actor,through:view.through,record,aspect:part,
   amendment:amendment?.recordId??null,understand:head('understand'),endorse:head('endorse')};
}
export function compareContext(reviewed,current){
 if(['library','space','actor'].some(k=>reviewed[k]!==current[k]))return 'UNBOUND';
 if(['record','aspect'].some(k=>reviewed[k]!==current[k]))return 'TARGET_CHANGED';
 if(reviewed.amendment!==current.amendment)return 'REVISED';
 for(const axis of ['understand','endorse']){
   if(reviewed[axis]?.id!==current[axis]?.id||reviewed[axis]?.value!==current[axis]?.value)return 'HEAD_CHANGED';
 }
 return reviewed.through===current.through?'UNCHANGED':'REFRESH';
}
