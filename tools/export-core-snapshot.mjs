/* Trusted host helper only. It never opens a database or issues an authorization.
   Caller must provide the already authorized Core read port and official module.
   The file is exactly the native snapshot(port) result, with no Atlas format. */
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
export async function exportCoreSnapshot({core,port,output,through=null}){
 if(core?.version!=='0.6'||typeof core.snapshot!=='function'||typeof port!=='function'||typeof output!=='string'||!output.trim())throw Error('Requires official Core 0.6, authorized read port, and explicit new local file path.');
 const snapshot=await core.snapshot(port,{through,limit:100});
 const file=resolve(output);writeFileSync(file,JSON.stringify(snapshot,null,2)+'\n',{flag:'wx',mode:0o600});return {file,through:snapshot.through,items:snapshot.items.length};
}
