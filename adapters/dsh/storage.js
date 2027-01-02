import {randomUUID} from 'node:crypto';

const max=8*1024*1024;
const okText=t=>typeof t==='string'&&Buffer.byteLength(t)<=max;
const okName=t=>typeof t==='string'&&t.trim()&&t.length<=60&&!/[\u0000-\u001f]/.test(t);
const valid=s=>s&&Number.isSafeInteger(s.revision)&&s.revision>0&&Number.isSafeInteger(s.at)&&okText(s.text);
const record={parse(row){
 if(!okName(row?.name)||!valid(row)||!(row.previous===null||valid(row.previous)))throw Error('Invalid Atlas archive');
 return row;
}};
const spec={name:'atlas_workspaces',version:1,layout:'per-record',tables:{boards:{valueSchema:record}}};
const meta=(id,{name,at,revision,previous})=>({id,name,at,revision,previous:previous?.revision||null});
const failed=error=>({ok:false,error});

// storageDomain acknowledges writes after durability. Serialize the revision
// check and the write on the same plugin instance, including archive creation.
export function archiveService(ctx){
 let opened,closed=false,tail=Promise.resolve();
 async function handle(input,allowed){
   if(closed||!allowed())return failed('unavailable');
   const storage=ctx.get?.('storageDomain');
   if(!storage)return failed('unavailable');
   opened??=storage.open(spec).catch(e=>{opened=null;throw e});
   const table=(await opened).table('boards');
   if(closed||!allowed())return failed('unavailable');
   const {action,id,revision,name,text}=input;
   if(action==='vaultList'){
     const boards=Array.from(table.entries(),([key,v])=>meta(key,v)).sort((a,b)=>b.at-a.at);
     return {ok:true,boards};
   }
   const fresh=action==='vaultCreate';
   const row=!fresh&&typeof id==='string'&&table.get(id);
   if(!fresh&&(!row||revision!==row.revision))return failed('conflict');
   if(action==='vaultRead'){
     const target=input.previous?row.previous:row;
     return target?{ok:true,board:meta(id,row),text:target.text}:failed('missing');
   }
   if(action==='vaultDelete'){await table.delete(id);return {ok:true}}
   if(!fresh&&action!=='vaultSave')return failed('invalid');
   if(!okText(text))return failed('size');
   if(fresh&&!okName(name))return failed('name');
   const {validate}=await import('./validate.js');
   try{await validate(text)}catch{return failed('invalid')}
   // Parsing can span async digest operations. Recheck the owner before writing.
   if(closed||!allowed())return failed('unavailable');
   if(!fresh&&text===row.text)return {ok:true,board:meta(id,row)};
   const key=fresh?randomUUID():id;
   const next={name:fresh?name.trim():row.name,at:Date.now(),revision:fresh?1:revision+1,text,
     previous:fresh?null:{revision,at:row.at,text:row.text}};
   await table.put(key,record.parse(next));
   return {ok:true,board:meta(key,next)};
 }
 return {
   run(input,allowed){
     const result=tail.then(()=>handle(input,allowed)).catch(()=>failed('storage'));
     tail=result.then(()=>{});
     return result;
   },
   async close(){closed=true;await tail;const domain=await opened;await domain?.close()}
 };
}
