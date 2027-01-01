// Personal, undirected comparisons. Never add them to V.edges or projections.
let threads=[];
const threadTitle=(t,id)=>t.lost.includes(id)?'已失效 · '+id:V.byId.get(id)?.title||id;
const threadPair=t=>[t.from,t.to].map(id=>threadTitle(t,id)).join(' ↔ ');
const threadBy=r=>r.by==='agent'?'Agent 连线':'本地临时连线';
const threadByline=r=>r.by==='agent'?'Agent · '+E(r.preset)+' · '+E(r.session):'本地填写';
const localThreadRevision=text=>({by:'local',at:Date.now(),text});
function threadRows(){
 return threads.map((t,i)=>{
   const r=t.revisions.at(-1);
   return '<button class="note-row" data-thread="'+i+'">'+threadBy(r)+
   (t.lost.length?' · 失去端点':'')+' · '+E(r.text)+
   '<small>'+E(threadPair(t))+' · '+t.revisions.length+' 版</small></button>';
 }).join('');
}
function showThreads(){
 const layer=$('thread-layer');layer.replaceChildren();
 if(!composing||!privateSession)return;
 for(const [i,t] of threads.entries()){
   if(t.lost.length)continue;
   const text=t.revisions.at(-1).text;
   const g=document.createElementNS(layer.namespaceURI,'g');
   g.dataset.i=i;g.setAttribute('tabindex','0');g.setAttribute('role','button');
   g.setAttribute('aria-label','编辑临时连线 · '+text);
   g.innerHTML='<title></title><path/><text text-anchor="middle" dy="-5"></text>';
   g.querySelector('title').textContent=threadPair(t)+' · '+text;
   g.querySelector('text').textContent='临时 · '+Array.from(text).slice(0,12).join('')+(Array.from(text).length>12?'…':'');
   g.onclick=()=>editThread(t);
   g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();editThread(t)}};
   layer.append(g);
 }
}
function positionThreads(){
 if(!composing||!privateSession||!threads.length)return;
 const layer=$('thread-layer'),{cx,cy,scale}=map.camera();
 const point=p=>({x:(p.x-cx)*scale+layer.clientWidth/2,y:(p.y-cy)*scale+layer.clientHeight/2});
 for(const g of layer.children){
   const t=threads[g.dataset.i],p=t&&map.point(t.from),q=t&&map.point(t.to);
   g.style.display=p&&q?'':'none';if(!p||!q)continue;
   const a=point(p),b=point(q),dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
   const bend=Math.min(90,Math.max(46,d*.28))*(dx<0?-1:1);
   const x=(a.x+b.x)/2+dy/d*bend,y=(a.y+b.y)/2-dx/d*bend;
   g.querySelector('path').setAttribute('d','M'+a.x+' '+a.y+' Q'+x+' '+y+' '+b.x+' '+b.y);
   const label=g.querySelector('text');
   label.setAttribute('x',(x+(a.x+b.x)/2)/2);label.setAttribute('y',(y+(a.y+b.y)/2)/2);
   label.style.display=d<75?'none':'';
 }
}
function editThread(item,ids){
 if(!composing)return;
 if(!item){
   if(ids.length!==2||!ids.every(id=>included().has(id)))return toast('请在画布上多选两个节点');
   item=threads.find(t=>!t.lost.length&&ids.includes(t.from)&&ids.includes(t.to));
 }
 const t=item||{id:'thread-'+crypto.randomUUID(),from:ids[0],to:ids[1],lost:[],revisions:[]};
 const currentText=t.revisions.at(-1)?.text||'';
 const history=item?t.revisions.map((r,i)=>
   '<p>'+threadByline(r)+' · '+E(new Date(r.at).toLocaleString())+' · '+E(r.text)+(i<t.revisions.length-1?
   ' <button data-thread-revert="'+i+'">恢复此版</button>':' · 当前')+'</p>').reverse().join(''):'';
 modal(item?'编辑临时连线':'新建临时连线','<p>'+E(threadPair(t))+'</p><p>'+
  (t.lost.length?'失去端点，保留说明和修订。重新加入同名节点也不会自动连接。':'个人批注 · 不改变原始关系。请保存私人工作区以保留修订。')+
  '</p><label>连线说明<textarea id="thread-text" rows="3" maxlength="300" placeholder="例如，两种解释是否用了同一条证据？">'+E(currentText)+'</textarea></label>'+
  '<div class="actions"><button class="primary" id="thread-save">保存连线</button>'+
  (item?'<button id="thread-delete">移除</button>':'')+'</div><p id="thread-error" role="alert"></p>'+
  (item?'<details><summary>说明修订 · '+t.revisions.length+'</summary>'+
    (t.revisions.some(r=>r.by==='agent')?'<small>Agent 署名记录提交会话。随档导入的署名未经独立验证。</small>':'')+
    history+'</details>':''));
 const finish=()=>{$('dialog').close();showNotes();persist()};
 function commit(text){
  if(!text.trim())return $('thread-error').textContent='请填写连线说明';
  if(text===currentText)return $('dialog').close();
  // Editing and restoring an old version (including an Agent version) always
  // creates a new local revision, never a copy of the old attribution.
  const revision=localThreadRevision(text);
  if(!item&&threads.length>=200||t.revisions.length>=100)return $('thread-error').textContent='最多 200 条连线，每条最多 100 版';
  try{AtlasThreads.validate([{...t,revisions:[revision]}],included())}
  catch{return $('thread-error').textContent='无法保存，请检查端点或说明'}
  if(!item){beginPrivateCanvas();threads.push(t)}
  t.revisions.push(revision);finish();
 }
 $('thread-save').onclick=()=>commit($('thread-text').value.trim());
 if(item)$('thread-delete').onclick=()=>{threads=threads.filter(v=>v!==t);finish()};
 for(const btn of $('dialog-body').querySelectorAll('[data-thread-revert]'))
   btn.onclick=()=>commit(t.revisions[+btn.dataset.threadRevert].text);
 $('thread-text').focus();
}
