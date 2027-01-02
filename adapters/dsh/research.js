// Lives only in the DSH document. All candidates stay here until one explicit send.
function atlasResearch({rpc,reply,records,selectedRecords}){
 const names={selection:'选中项',viewport:'当前视野',expanded:'展开的卡片',range:'画布范围',marks:'标记与连线',
   history:'批注修订',note:'便签',text:'文本',thread:'临时连线',circle:'圈画',highlight:'高亮',arrange:'局部排布'};
 const label=k=>names[k]||'选中项';
 const identity=r=>'<p><b>'+E(r.preset)+'</b> · '+E(r.session)+'<br>'+E(r.cwd)+'</p>';
 const context=()=>JSON.stringify([presentationEpoch,layoutKey(),S.dataset,S.through,S.focus,selectedRecords(),map.camera(),
    $('net').clientWidth,$('net').clientHeight]);
 function checkContext(request){
   const key=context(),head=historyHead;
   return ()=>!importing&&!presentationBusy&&$('dialog').open&&request.expires>Date.now()&&head===historyHead&&key===context();
 }
 const title=id=>V.byId.get(id)?.title||'';
 const short=s=>String(s).slice(0,240);
 const author=r=>r.by==='agent'?'Agent':'本地填写';
 const markText=r=>markColors[r.color]+markNames[r.kind]+(r.text?' · '+r.text:'');
 function annotations(){
   return [
     ...notes.map(n=>({type:n.kind||'note',title:n.kind==='text'?'文本':'便签',value:n})),
     ...marks.map(m=>({type:'mark',title:m.lost?'失去锚点':m.anchor?'关联 · '+title(m.anchor):'独立标记',value:m})),
     ...threads.map(t=>({type:'thread',title:t.lost.length?'失去端点':threadPair(t),value:t}))
   ];
 }
 function display(a,r){return a.type==='mark'?markText(r):r.text}
 function sources(scope){
   if(scope==='range')return composing?blocks.map(b=>({key:b.id,name:b.name,ids:b.ids})):[];
   if(scope==='history')return composing?annotations().map(a=>({key:a.value.id,
     name:label(a.type)+' · '+display(a,a.value.revisions.at(-1)).slice(0,45),a})):[];
   return [];
 }
 function candidates(scope,source){
   if(scope==='history'){
     if(!source)return [];
     const {a}=source;
     return a.value.revisions.map((r,i)=>({type:'revision',
       title:short(label(a.type)+' · 第 '+(i+1)+' 版 · '+author(r)+' · '+new Date(r.at).toISOString()),
       body:display(a,r).slice(0,2000)})).reverse();
   }
   if(scope==='marks')return composing?annotations().filter(a=>['mark','thread'].includes(a.type)).map(a=>{
     const r=a.value.revisions.at(-1);
     return {type:a.type,title:short(author(r)+' · '+a.title),body:display(a,r).slice(0,2000)};
   }):[];
   if(scope==='range'){
     const present=included();return source?records(source.ids.filter(id=>V.byId.has(id)&&present.has(id))):[];
   }
   if(directory()||!['viewport','expanded'].includes(scope))return [];
   const root=$('net'),box=root.getBoundingClientRect(),set=new Set(visible);
   const ids=[];
   for(const node of root.querySelectorAll('.node')){
     const id=node.dataset.id;
     if(!set.has(id)||!V.byId.has(id)||!node.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
     if(scope==='expanded'){
       if(['explicit','auto'].includes(map.cardMode(id)))ids.push(id);
     }else{
       const b=(node.querySelector('.dot')||node).getBoundingClientRect();
       const x=b.left+b.width/2,y=b.top+b.height/2;
       if((b.width||b.height)&&x>=box.left&&x<box.right&&y>=box.top&&y<box.bottom)ids.push(id);
     }
   }
   return records(ids);
 }
 function read(request){
   const {scope}=request,options=sources(scope),pick=['range','history'].includes(scope);
   const same=checkContext(request);
   modal('只读申请 · '+label(scope),identity(request)+
    '<p>仅向本次聊天发送下方 JSON。聊天可能长期保留这些文字，发出后无法撤回。标题最多 240 字，正文最多 2000 字，每次最多 8 项。</p>'+
    (scope==='viewport'?'<p>按图谱视口内的节点中心列出，浮窗可能遮挡节点。请逐项核对。</p>':'')+
    (scope==='history'?'<p>只列批注修订。导入的署名未经独立验证。不会附带会话编号。</p>':'')+
    (pick?'<label>选择'+(scope==='range'?'范围':'批注')+'<select id="research-source"><option value="">请选择…</option>'+
      options.map((o,i)=>'<option value="'+i+'">'+E(o.name)+'</option>').join('')+'</select></label>':'')+
    '<div id="research-options" style="max-height:27vh;overflow:auto;overflow-wrap:anywhere"></div>'+
    '<pre id="agent-preview" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>'+
    '<div class="actions"><button id="research-deny">拒绝</button><button data-act="dismiss-local">取消</button>'+
    '<button id="agent-send" disabled>仅发送本次预览</button></div>');
   const select=$('research-source'),send=$('agent-send'),output=$('agent-preview'),choices=$('research-options');
   let list=[],reviewed,key,choice;
   const index=()=>select?.value??'';
   const selected=()=>Array.from(choices.querySelectorAll('input:checked'),el=>list[+el.value]);
   function refresh(){
     const items=selected();reviewed=JSON.stringify(items);
     send.disabled=!items.length||items.length>8||reviewed.length>12000;
     output.textContent=!items.length?'勾选后可核对将要发送的内容。':send.disabled?'内容过多，请减少勾选。':JSON.stringify(items,null,2);
   }
   function load(){
     choice=index();key=options[choice]?.key;
     list=candidates(scope,options[choice]);
     choices.innerHTML=list.map((v,i)=>'<label><input type="checkbox" value="'+i+'"> '+E(v.title)+' · '+E(v.body.slice(0,72))+'</label>').join('')||
       '<p>暂无可选内容。范围和批注需在自由画布中选择。</p>';
     refresh();
   }
   if(select)select.onchange=load;
   choices.onchange=refresh;load();
   $('research-deny').onclick=e=>reply(e.currentTarget,{id:request.id,action:'deny'});
   send.onclick=()=>{
     const current=sources(scope)[choice];
     if(!same()||choice!==index()||key!==current?.key||reviewed!==JSON.stringify(selected())||
        JSON.stringify(list)!==JSON.stringify(candidates(scope,current))){
       send.disabled=true;output.textContent='请求失效或范围已变化，请重新核对。';return;
     }
     reply(send,{action:'approve',scope,id:request.id,items:JSON.parse(reviewed)});
   };
 }
 // Freeze the local targets, including any prior revision, across the claim round trip.
 function plan(type,ids){
   const present=included();
   if(!composing||!ids.every(id=>present.has(id)&&map.point(id)))return null;
   if(type==='thread'){
     if(ids.length!==2)return null;
     const current=threads.find(t=>!t.lost.length&&ids.includes(t.from)&&ids.includes(t.to));
     if(current?current.revisions.length>=100:threads.length>=200)return null;
     return {existing:current?.id,before:current?.revisions.at(-1)};
   }
   if(type==='arrange'){
     if(ids.length<2||ids.length>8||notes.length>=AtlasNotes.MAX_NOTES||
        ids.some(id=>map.isPinned(id)||map.stampFor(id)))return null;
     const moves=map.arrange(ids,true);
     if(!moves||!moves.some(m=>{const p=map.point(m.id);return p.x!==m.x||p.y!==m.y}))return null;
     return {moves,from:ids.map(id=>map.point(id))};
   }
   if(!['circle','highlight'].includes(type)||ids.length!==1||marks.length>=AtlasMarks.MAX_MARKS)return null;
   const box=nodeMarkBox(ids[0],type);
   return box?{style:{kind:type,color:type==='circle'?'rose':'amber',...markGeometry(box,ids[0])}}:null;
 }
 function guardedEdit(commit){
   // A failed draw must not leave an invisible edit in the next save or undo entry.
   const before={marks,threads,notes:structuredClone(notes),map:map.snapshot(),camera:map.camera(),
     past:historyPast.slice(),future:historyFuture.slice(),head:historyHead,privateSession};
   try{return commit()}
   catch{
     marks=before.marks;threads=before.threads;notes=before.notes;
     if(privateSession!==before.privateSession){
       privateSession=before.privateSession;privateLayouts={};privateCamera=null;privateHistory=null;demoBefore=null;
     }
     historyHead=before.head;historyPast=before.past;historyFuture=before.future;
     historyReplay=true;
     try{
       map.restore(before.map,{stable:true,storedCamera:before.camera});map.setAuto(autoPreview);
       renderNav();renderMap();historySave();
     }finally{historyReplay=false}
     return false;
   }
 }
 function commitPlan(type,ids,data,r){
   const anchor=ids[0];
   if(type==='thread'){
     const old=threads.find(t=>t.id===data.existing);
     const t=old?{...old,revisions:[...old.revisions,r]}:
       {id:'thread-'+r.ticket,from:anchor,to:ids[1],lost:[],revisions:[r]};
     const next=old?threads.map(v=>v===old?t:v):threads.concat(t);
     AtlasThreads.validate(next,included(),true);
     beginPrivateCanvas();threads=next;
   }else if(type==='arrange'){
     const note={id:'note-'+r.ticket,anchor,lost:null,...noteStart(anchor),revisions:[r]};
     AtlasNotes.validate([...notes,note],included(),true,true,true);
     beginPrivateCanvas();
     // Publish one history entry with both positions and the signed explanation.
     notes.push(note);
     if(!map.arrange(ids))throw Error('Arrangement no longer possible');
   }else{
     const next=marks.concat({id:'mark-'+r.ticket,anchor,lost:null,revisions:[{...r,...data.style}]});
     AtlasMarks.validate(next,included(),true,true);
     beginPrivateCanvas();marks=next;
   }
   showNotes();persist();return true;
 }
 function propose(request){
   const {type,text}=request.proposal,ids=selectedRecords(),data=plan(type,ids);
   const same=checkContext(request),baseline=JSON.stringify(data);
   const help=type==='thread'?'请多选两个节点。':type==='arrange'?
     '请多选 2 至 8 个未固定、未成组的节点。若已在目标位置则无需重排。':'请只选一个节点。';
   const pos=p=>'('+Math.round(p.x)+', '+Math.round(p.y)+')';
   const detail=!data?help+' 如已达数量上限，请先整理画布，再重新打开请求。':
     type==='arrange'?'首项不动，附上署名便签。其余节点将移到以下画布坐标。':
     type==='thread'?(data.existing?'追加一版说明。当前说明为 '+data.before.text:'新建临时连线。'):
     '新建跟随节点的'+markText(data.style)+'。';
   modal('审核 Agent 提案 · '+label(type),identity(request)+'<p>'+E(detail)+'</p>'+
     (data?'<ol>'+ids.map((id,i)=>'<li>'+E(title(id))+(data.moves&&i?' · '+pos(data.from[i])+' → '+pos(data.moves[i-1]):'')+'</li>').join('')+'</ol>':'')+
     '<b>提议说明</b><p class="note-revision" id="proposal-text">'+E(text)+'</p>'+
     '<p>只返回操作结果。署名来自宿主，可撤销。保存私人工作区可保留改动。</p>'+
     '<p id="proposal-error" role="alert"></p><div class="actions"><button id="proposal-deny">拒绝</button>'+
     '<button id="proposal-add"'+(data?'':' disabled')+'>确认署名写入</button></div>');
   const save=$('proposal-add'),deny=$('proposal-deny');
   const valid=()=>data&&save.isConnected&&same()&&JSON.stringify(plan(type,selectedRecords()))===baseline;
   deny.onclick=()=>reply(deny,{action:'deny',id:request.id});
   save.onclick=async()=>{
     if(!valid()){$('proposal-error').textContent='目标或画布发生变化，请重新核对。';save.disabled=true;return}
     deny.disabled=save.disabled=true;
     const token=await rpc({action:'claim',id:request.id,type}),r=token?.revision;
     let applied=false;
     if(token?.ok&&valid()&&AtlasNotes.validAgent(r)&&r.ticket===request.id&&r.text===text&&
        r.session===request.session&&r.preset===request.preset){
       try{applied=guardedEdit(()=>commitPlan(type,ids,data,r))}catch{applied=false}
     }
     const ack=token?.ok&&await rpc({action:'ack',id:request.id,lease:token.lease,applied});
     if(!save.isConnected||!$('dialog').open)return;
     if(!applied){$('proposal-error').textContent='未写入。请求已失效、目标冲突或画布发生变化。';return}
     $('dialog').close();toast(ack?.ok?'已写入 Agent 署名改动，可撤销':'已写入，工具回执未确认，请勿重复操作');
   };
 }
 return {label,read,propose,guardedEdit};
}
