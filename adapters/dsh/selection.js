// Included only in the DSH sandbox. No network, host handles transport.
function atlasSelection(port){
 const button=document.createElement('button');
 button.type='button';button.id='agent-selection';button.textContent='Agent';
 button.title='查看 Agent 读取请求，逐次核对分享内容';
 $('create-dock').append(button);
 let seq=0;
 const waiting=new Map();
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
   const intro='<p>在聊天中让 Agent 调用 atlas_read_selection，再切回 Atlas 查看请求。每次请求等候 90 秒。未经确认不会发送资料。</p>';
   const message=!result?.ok?'请求服务不可用，请检查宿主和当前权限。':'暂无等候中的读取请求。';
   modal('Agent · 单次读取',intro+(pending.length?'':'<p>'+message+'</p>')+
     pending.map((r,i)=>'<div class="source"><b>会话 '+E(r.session)+'</b><p>'+E(r.cwd)+'</p>'+
       '<div class="actions"><button data-review="'+i+'">核对本次内容</button><button data-deny="'+i+'">拒绝</button></div></div>').join('')+
       '<div class="actions"><button id="agent-refresh">刷新请求</button><button data-act="dismiss-local">关闭</button></div>');
   $('agent-refresh').onclick=list;
   for(const el of $('dialog-body').querySelectorAll('[data-review]'))el.onclick=()=>preview(pending[+el.dataset.review]);
   for(const el of $('dialog-body').querySelectorAll('[data-deny]'))el.onclick=()=>reply(el,{id:pending[+el.dataset.deny].id,action:'deny'});
 }
 async function list(){
   modal('Agent · 单次读取','<p id="agent-busy">正在查看请求…</p>');
   const busy=$('agent-busy'),result=await rpc({action:'list'});
   if(busy.isConnected&&$('dialog').open)openRequests(result);
 }
 async function reply(el,body){
   el.disabled=true;
   const result=await rpc(body);
   if(!el.isConnected||!$('dialog').open)return;
   modal('Agent · 单次读取','<p id="agent-result">'+(!result?.ok?'未收到成功回执。请核对聊天结果，请求可能已失效。':
     body.action==='deny'?'已拒绝，本次未分享。':'已交给该次工具调用。再次读取仍须确认。')+'</p><button data-act="dismiss-local">关闭</button>');
 }
 function preview(request){
   const ids=selectedRecords(),epoch=presentationEpoch,view=layoutKey();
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
     if(epoch!==presentationEpoch||view!==layoutKey()||JSON.stringify(ids)!==JSON.stringify(selectedRecords())||
        reviewed!==JSON.stringify(selection())||request.expires<=Date.now()){
       send.disabled=true;output.textContent='请求已失效或选择有变化，请重新核对。';return;
     }
     reply(send,{action:'approve',id:request.id,items:JSON.parse(reviewed)});
   };
 }
 button.onclick=()=>{selectTool('select');list()};
 return rpc;
}
