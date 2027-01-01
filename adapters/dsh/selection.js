// Included only in the DSH sandbox. No network, host handles transport.
function atlasSelection(port){
 const button=document.createElement('button');
 button.type='button';button.id='agent-selection';button.textContent='Agent';
 button.title='审核 Agent 的读取和署名写入请求';
 $('create-dock').append(button);
 let seq=0;
 const waiting=new Map();
 const research=atlasResearch({rpc,reply,records,selectedRecords});
 port.onmessage=({data})=>{
   if(data?.kind==='atlas-response')waiting.get(data.seq)?.(data.result);
 };
 function rpc(body){
   return new Promise(resolve=>{
     const key=++seq;
     const timer=setTimeout(()=>{waiting.delete(key);resolve(null)},12000);
     waiting.set(key,value=>{waiting.delete(key);clearTimeout(timer);resolve(value)});
     port.postMessage({kind:'atlas-request',seq:key,body});
   });
 }
 function selectedRecords(){
   const ids=multi.size?[...multi]:[S.focus];
   return ids.filter(id=>id&&visible.includes(id)&&V.byId.has(id));
 }
 function records(ids){
   return ids.map(id=>{
     const n=V.byId.get(id);
     return {type:'record',title:String(n.title||'').slice(0,240),body:String(n.text||'').slice(0,2000)};
   });
 }
 function openRequests(result){
   const pending=result?.requests||[];
   const intro='<p>在聊天中请 Agent 读取选择或提议批注，再切回 Atlas。每次请求等候 90 秒。未经确认不会发送资料。</p>';
   const message=!result?.ok?'请求服务不可用，请检查宿主和当前权限。':'暂无等候中的请求。';
   modal('Agent · 请求',intro+(pending.length?'':'<p>'+message+'</p>')+
     pending.map((r,i)=>'<div class="source"><b>会话 '+E(r.session)+'</b><p>'+E(r.cwd)+'</p>'+
       '<div class="actions"><button data-review="'+i+'">'+(r.proposal?'审核署名写入 · '+E(research.label(r.proposal.type)):'核对本次内容 · '+E(research.label(r.scope)))+'</button><button data-deny="'+i+'">拒绝</button></div></div>').join('')+
       '<div class="actions"><button id="agent-refresh">刷新请求</button><button data-act="dismiss-local">关闭</button></div>');
   $('agent-refresh').onclick=list;
   for(const el of $('dialog-body').querySelectorAll('[data-review]'))el.onclick=()=>preview(pending[+el.dataset.review]);
   for(const el of $('dialog-body').querySelectorAll('[data-deny]'))el.onclick=()=>reply(el,{id:pending[+el.dataset.deny].id,action:'deny'});
 }
 async function list(){
   modal('Agent · 请求','<p id="agent-busy">正在查看请求…</p>');
   const busy=$('agent-busy'),result=await rpc({action:'list'});
   if(busy.isConnected&&$('dialog').open)openRequests(result);
 }
 async function reply(el,body){
   el.disabled=true;
   const result=await rpc(body);
   if(!el.isConnected||!$('dialog').open)return;
   modal('Agent · 请求','<p id="agent-result">'+(!result?.ok?'未收到成功回执。请核对聊天结果，请求可能已失效。':
     body.action==='deny'?'已拒绝，本次未分享。':'已交给该次工具调用。再次读取仍须确认。')+'</p><button data-act="dismiss-local">关闭</button>');
 }
 function reviewProposal(request){
   if(!composing){
     modal('写入自由画布','<p>切换到自由画布后，再选择写入位置。此操作不会将图谱发送给 Agent。</p><button id="proposal-compose">进入自由画布</button>');
     $('proposal-compose').onclick=()=>{toggleCompose();reviewProposal(request)};
     return;
   }
   const {type,text}=request.proposal;
   if(!['note','text'].includes(type))return research.propose(request);
   const epoch=presentationEpoch,head=historyHead,scope=layoutKey(),anchor=included().has(S.focus)?S.focus:null;
   const options=notes.map((n,i)=>(n.kind||'note')===type?
     '<option value="'+i+'">修订 · '+E(n.revisions.at(-1).text.slice(0,50))+'</option>':'').join('');
   modal('Agent 署名提案','<p><b>'+E(request.preset)+'</b> · '+E(request.session)+'</p><p>'+E(request.cwd)+'</p>'+
     '<label>写入方式<select id="proposal-target"><option value="new">新建'+(type==='text'?'文本':'便签')+'</option>'+
     (anchor&&type==='note'?'<option value="anchor">关联 · '+E(V.byId.get(anchor)?.title)+'</option>':'')+options+'</select></label>'+
     '<div id="proposal-before"></div><b>提议的文字</b><p class="note-revision" id="proposal-text">'+E(text)+'</p>'+
     '<p>署名由宿主提供。确认后可撤销，修订会保留旧文字。只向 Agent 返回操作结果，不回传原文或画布。</p>'+
     '<p id="proposal-error" role="alert"></p><div class="actions"><button id="proposal-deny">拒绝</button>'+
     '<button id="proposal-add">确认署名写入</button></div>');
   const target=$('proposal-target'),save=$('proposal-add'),deny=$('proposal-deny');
   const get=()=>/^\d+$/.test(target.value)?notes[Number(target.value)]:null;
   target.onchange=()=>{
     const n=get();
     $('proposal-before').innerHTML=n?'<b>原文字</b><p class="note-revision">'+E(n.revisions.at(-1).text)+'</p>':'';
   };
   deny.onclick=()=>reply(deny,{action:'deny',id:request.id});
   const same=()=>save.isConnected&&$('dialog').open&&epoch===presentationEpoch&&composing&&layoutKey()===scope&&
     head===historyHead&&request.expires>Date.now()&&(target.value!=='anchor'||anchor===S.focus&&included().has(anchor));
   save.onclick=async()=>{
     const n=get(),place=target.value==='anchor'?anchor:null;
     if(!same()||importing||presentationBusy){$('proposal-error').textContent='画布或请求已变化。请关闭并重新核对。';return}
     if(n?n.revisions.length>=AtlasNotes.MAX_REVISIONS:notes.length>=AtlasNotes.MAX_NOTES){
       $('proposal-error').textContent='文字数量或修订已达上限。';return
     }
     target.disabled=save.disabled=deny.disabled=true;
     const token=await rpc({action:'claim',id:request.id});
     let applied=false;
     const r=token?.revision;
     if(same()&&!importing&&!presentationBusy&&token?.ok&&AtlasNotes.validAgent(r)&&r.ticket===request.id&&
         r.session===request.session&&r.preset===request.preset&&r.text===text&&(!n||n===get())){
       const before=structuredClone(notes);
       try{
         if(n)n.revisions.push(r);
         else{
           beginPrivateCanvas();
           notes.push({id:'note-'+r.ticket,anchor:place,lost:null,...noteStart(place),
             ...(type==='text'?{kind:'text'}:{}),revisions:[r]});
         }
         showNotes();persist();applied=true;
       }catch{notes=before;showNotes();persist()}
     }
     const ack=token?.ok&&await rpc({action:'ack',id:request.id,lease:token.lease,applied});
     if(!save.isConnected||!$('dialog').open)return;
     $('dialog').close();
     toast(applied?(ack?.ok?'已写入 Agent 署名内容，可撤销':'已写入画布，工具回执未确认，请勿重复写入'):'未写入。请求已失效或画布发生了变化。');
   };
 }

 function preview(request){
   if(request.proposal)return reviewProposal(request);
   if(request.scope&&request.scope!=='selection')return research.read(request);
   const ids=selectedRecords(),epoch=presentationEpoch,view=layoutKey(),head=historyHead;
   const options=notes.map((n,i)=>'<option value="'+i+'">'+E(n.revisions.at(-1).text.slice(0,48))+'</option>').join('');
   modal('核对后仅发送一次','<b>会话 '+E(request.session)+'</b><p>'+E(request.cwd)+'</p>'+
     '<p>只发送下方展示的文字。结果将进入这次聊天，可能被模型及聊天记录保留。发送后无法撤回。</p>'+
     (ids.length?'<label><input type="checkbox" id="share-records" checked> 包含画布选中记录（'+ids.length+'）</label>':'')+
     (options?'<label>附带一条当前文字<select id="share-note"><option value="">不附带</option>'+options+'</select></label>':'')+
     '<p>最多 8 项，每项标题前 240、正文前 2000 个字符。便签只发当前文字。</p>'+
     '<pre id="agent-preview" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>'+
     '<div class="actions"><button data-act="dismiss-local">取消</button><button id="agent-send" disabled>仅发送本次预览</button></div>');
   const send=$('agent-send'),output=$('agent-preview');
   let reviewed;
   function selection(){
     const items=$('share-records')?.checked?records(ids):[];
     const index=$('share-note')?.value;
     if(index){
       const n=notes[Number(index)];
       if(n)items.push({type:n.kind==='text'?'text':'note',title:'',body:n.revisions.at(-1).text.slice(0,2000)});
     }
     return items;
   }
   function update(){
     const items=selection();
     reviewed=JSON.stringify(items);
     send.disabled=!items.length||items.length>8||reviewed.length>12000;
     output.textContent=!items.length?'请先选择画布记录或附带一条文字。':send.disabled?'所选内容超限，请缩小范围。':JSON.stringify(items,null,2);
   }
   for(const id of ['share-note','share-records'])if($(id))$(id).onchange=update;
   update();
   send.onclick=()=>{
     if(importing||presentationBusy||head!==historyHead||epoch!==presentationEpoch||view!==layoutKey()||JSON.stringify(ids)!==JSON.stringify(selectedRecords())||
        reviewed!==JSON.stringify(selection())||request.expires<=Date.now()){
       send.disabled=true;output.textContent='请求已失效或选择有变化，请重新核对。';return;
     }
     reply(send,{action:'approve',id:request.id,items:JSON.parse(reviewed)});
   };
 }
 button.onclick=()=>{selectTool('select');list()};
 return rpc;
}
