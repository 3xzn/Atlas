// Called by a trusted host with DSH Inquiry's originalFor and already scoped ports.
// Publish at most ONE side of ONE exchange. Never export candidate answers.
import {writeFileSync} from 'node:fs';
export async function exportDshOriginal({originalFor,mem,load,id,side,allowed,output}){
 const check=()=>{if(allowed?.(id,side)!==true)throw Error('DENIED')};
 if(!['user','assistant'].includes(side)||typeof id!=='string'||!id.trim())throw Error('Invalid target');
 check();
 const o=await originalFor(mem,id,session=>{check();return load(session)});
 check();
 const m=o?.[side];
 if(o?.version!==1||o.id!==id||!m?.text||!m.id||!m.sessionId)throw Error('NOT_FOUND');
 const message={id:m.id,sessionId:m.sessionId,match:m.match,text:m.text};
 let data;
 if(side==='user'&&id===o.questionId&&m.sessionId===o.sessionId&&['id','quote','paired'].includes(m.match))
   data={questionId:id,sessionId:o.sessionId,user:message};
 if(side==='assistant'&&o.answerId&&m.match==='id'&&m.id===o.messageId&&m.sessionId===o.answerSessionId)
   data={answerId:o.answerId,answerSessionId:o.answerSessionId,messageId:m.id,assistant:message};
 if(!data)throw Error('NOT_FOUND');
 check();
 writeFileSync(output,JSON.stringify({version:1,id,...data})+'\n',{flag:'wx',mode:0o600});
}
