// This layer has its own pointer targets. Text never enters the source graph.
let notes=[],noteDrag=null,annotationMulti=new Set(),selectionDrag=null;
// Creation tools stay in the same place on the map and the free canvas.
let createTool='select',lastBlank=null;
function selectTool(next){
 resetMarkGesture();createTool=next;lastBlank=null;
 for(const key of ['select','pin','note','text','mark'])$('tool-'+key).setAttribute('aria-pressed',String(next===key));
 const active=next!=='select';
 $('plot').classList.toggle('pin-tool',next==='pin');
 $('plot').classList.toggle('writing',active&&next!=='pin');
 $('create-tip').hidden=!active;
 $('create-tip').textContent=active?'双击空白处写'+(next==='note'?'便签':'文本')+' · Enter 居中创建 · Esc 取消':'';
 if(next==='pin')$('create-tip').textContent='点击或框选固定 / 解除 · Esc 退出';
 if(next==='mark')showMarkTools();
 if(composing&&!visible.length&&!notes.length&&!marks.length)$('empty').textContent=active&&next!=='pin'?
   '双击这里或画布任意空白处':'空白画布 · 选下方的便签或文本，双击空白处创建';
}
function startWriting(tool){
 if(tool===createTool){selectTool('select');return}
 if(tool==='pin'){cancelPlacement();setMultiMode(false);closeDetail();$('toast').hidden=true;selectTool('pin');return}
 if(tool!=='select'){
   if(!composing)toggleCompose();
   if(innerWidth<=800)setNav(false);
   cancelPlacement();setMultiMode(false);closeDetail();$('toast').hidden=true;
 }
 selectTool(tool);
}
function beginPrivateCanvas(){
 if(privateSession)return;
 // A first write on the demo forks a session. Never let a note or revision
 // enter either of the demo caches, even after undo, redo or switching views.
 persist();
 demoBefore={dataset:S.dataset,composing,layers:[...S.layers],depth:S.depth,expanded:S.expanded};
 privateSession=true;privateLayouts=structuredClone(savedLayouts);privateCamera=map.camera();
 privateHistory=null;historyPast=[];historyFuture=[];historyHead=null;pendingHistory=null;
 blocks=structuredClone(blocks);
 renderNav();persist();
}
function createAt(point){
 const type=createTool;lastBlank=null;
 editNote(null,null,point,type);
}
function writingTap(e,blank){
 if(createTool==='mark')return true;
 if(createTool==='select'||createTool==='pin'||!composing)return false;
 if(!blank){lastBlank=null;return false}
 const prev=lastBlank;
 lastBlank={at:e.timeStamp,x:e.clientX,y:e.clientY,type:e.pointerType};
 if(prev&&prev.type===e.pointerType&&e.timeStamp-prev.at<=520&&
   Math.hypot(prev.x-e.clientX,prev.y-e.clientY)<=(e.pointerType==='touch'?24:7)){
   const {cx,cy,scale}=map.camera(),rect=$('note-layer').getBoundingClientRect();
   createAt({x:cx+(e.clientX-rect.left-rect.width/2)/scale,y:cy+(e.clientY-rect.top-rect.height/2)/scale});
 }
 return true;
}
for(const tool of ['select','pin','note','text']){
 document.getElementById('tool-'+tool).onclick=()=>startWriting(tool);
}
document.addEventListener('keydown',e=>{
 if(createTool==='select'||$('dialog').open||e.isComposing||e.target.matches('input,textarea,select,[contenteditable=true]'))return;
 if(e.key==='Escape'||(e.key==='Enter'&&(e.target===document.body||e.target.id==='tool-'+createTool))){
   e.preventDefault();e.stopImmediatePropagation();
   if(e.key==='Escape')selectTool('select');else if(createTool==='mark')markSelected();else if(createTool!=='pin')createAt(null);
 }
},true);
function notePoint(n){
 const p=n.anchor&&map.point(n.anchor);
 return {x:n.x+(p?.x||0),y:n.y+(p?.y||0)};
}
function noteStart(anchor){
 const {cx,cy,scale}=map.camera(),rect=$('note-layer').getBoundingClientRect();
 const p=(anchor&&map.point(anchor))||{x:cx,y:cy};
 const ax=rect.width/2+(p.x-cx)*scale,ay=rect.height/2+(p.y-cy)*scale;
 const boxes=[...document.querySelectorAll('#net .node,#net .edge,#net .density-label-box,#net .region-handle,.atlas-note,#selection-tools:not([hidden])')]
  .map(el=>el.getBoundingClientRect()).filter(b=>b.width||b.height)
  .map(b=>({left:b.left-rect.left-7,right:b.right-rect.left+7,top:b.top-rect.top-7,bottom:b.bottom-rect.top+7}));
 const labels=anchor?[...document.querySelectorAll('#net .density-label-box,#net .region-handle,.atlas-note')]
  .map(el=>el.getBoundingClientRect()).filter(b=>b.width&&b.height)
   .map(b=>({left:b.left-rect.left-10,right:b.right-rect.left+10,top:b.top-rect.top-10,bottom:b.bottom-rect.top+10})):[];
 let best=null;
 if(anchor)for(const id of visible){
   if(id===anchor)continue;
   const node=map.point(id);if(!node)continue;
   const x=rect.width/2+(node.x-cx)*scale,y=rect.height/2+(node.y-cy)*scale;
   labels.push({left:x-18,right:x+18,top:y-18,bottom:y+18});
 }
 const w=152,h=62;
 function consider(x,y){
   x=Math.max(10,Math.min(rect.width-w-10,x));y=Math.max(96,Math.min(rect.height-h-60,y));
   let score=4*Math.hypot(x+w/2-ax,y+h/2-ay);
   for(const b of boxes){
     const dx=Math.min(b.right,x+w)-Math.max(b.left,x),dy=Math.min(b.bottom,y+h)-Math.max(b.top,y);
     if(dx>0&&dy>0)score+=280+dx*dy/5;
   }
   const ex=Math.max(x,Math.min(ax,x+w)),ey=Math.max(y,Math.min(ay,y+h));
   if(labels.length&&(!best||score<best.score)){
     for(let i=1;i<=16;i++){
       const px=ax+(ex-ax)*i/16,py=ay+(ey-ay)*i/16;
       if(labels.some(b=>px>=b.left&&px<=b.right&&py>=b.top&&py<=b.bottom)){score+=1800;break}
     }
   }
   if(!best||score<best.score)best={score,x,y};
 }
 for(const x of [-w/2,32,-w-32,-w+10])for(const y of [-h/2,20,-h-30])consider(ax+x,ay+y);
 for(let i=0;i<=8;i++)for(let j=0;j<=8;j++)consider(10+i*(rect.width-w-20)/8,96+j*(rect.height-h-156)/8);
 return {x:(best.x-ax)/scale+(anchor?0:cx),y:(best.y-ay)/scale+(anchor?0:cy)};
}
function positionNotes(){
 positionMarks();positionThreads();
 if(!composing||!privateSession||!notes.length)return;
 const {cx,cy,scale}=map.camera(),layer=$('note-layer');
 const w=layer.clientWidth,h=layer.clientHeight;
 layer.classList.remove('tiny');
 const links=$('note-links');links.replaceChildren();
 const byId=new Map(notes.map(n=>[n.id,n]));
 for(const el of layer.children){
   const n=byId.get(el.dataset.note);if(!n)continue;
   const p=notePoint(n);
   let left=(p.x-cx)*scale+w/2,top=(p.y-cy)*scale+h/2;
   el.style.transform='translate('+left+'px,'+top+'px)';
   const anchor=n.anchor&&map.point(n.anchor);
   if(!anchor)continue;
   const x=(anchor.x-cx)*scale+w/2,y=(anchor.y-cy)*scale+h/2;
   const line=document.createElementNS('http://www.w3.org/2000/svg','line');
   for(const [key,v] of Object.entries({x1:x,y1:y,x2:Math.max(left,Math.min(x,left+el.offsetWidth)),
      y2:Math.max(top,Math.min(y,top+el.offsetHeight))}))line.setAttribute(key,v);
   links.append(line);
 }
}
function toggleNoteView(n){
 if(n.collapsed===true)delete n.collapsed;else n.collapsed=true;
 showNotes();persist();
}
function showNotes(){
 const layer=$('note-layer'),enabled=composing&&privateSession;
 noteDrag=null;layer.replaceChildren();$('note-links').replaceChildren();
 if(!composing&&!['select','pin'].includes(createTool))selectTool('select');
 $('notes').querySelector('span').textContent='列表'+(enabled&&(notes.length+marks.length+threads.length)?' '+(notes.length+marks.length+threads.length):'');
 showMarks();showThreads();
 if(!enabled)return;
 if(notes.length||marks.length)$('empty').hidden=true;
 for(const n of notes){
   const el=document.createElement('div');
   el.className='atlas-note'+(n.kind==='text'?' plain-text':'')+(n.collapsed?' is-collapsed':'');el.dataset.note=n.id;el.classList.toggle('annotation-selected',annotationMulti.has(n.id));
   el.tabIndex=0;el.setAttribute('role','group');
   const latest=n.revisions.at(-1),text=latest.text;
   el.title=(latest.by==='agent'?'Agent · '+latest.preset+' · ':'')+text;el.setAttribute('aria-label',(n.collapsed?'展开':'编辑')+(n.kind==='text'?'文字 ':'便签 ')+text.slice(0,80));
   const meta=document.createElement('small'),body=document.createElement('span');
   meta.textContent=n.lost?'失去锚点':n.anchor?'关联 · '+V.byId.get(n.anchor)?.title:'';
   if(latest.by==='agent'){
     el.classList.add('agent-note');meta.textContent='Agent · '+latest.preset+(n.lost?' · 失去锚点':n.anchor?' · 已关联':'');
   }
   body.textContent=text;body.className='note-body';if(meta.textContent)el.append(meta);el.append(body);layer.append(el);
   if(n.size){el.style.setProperty('--note-w',n.size.w+'px');el.style.setProperty('--note-h',n.size.h+'px')}
   if(n.collapsed){
     const icon=document.createElement('i');icon.className='note-mini';icon.setAttribute('aria-hidden','true');
     if(n.kind==='text')icon.textContent='T';
     else icon.innerHTML='<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 3h12v10l-4 4H4zM12 17v-4h4M7 7h6M7 10h4"/></svg>';
     el.append(icon);
   }else{
     const toggle=document.createElement('button');toggle.type='button';toggle.className='note-fold';toggle.textContent='⌃';toggle.title='收起为图标';toggle.setAttribute('aria-label','收起'+(n.kind==='text'?'文字':'便签'));
     toggle.onpointerdown=e=>e.stopPropagation();
     toggle.onclick=e=>{e.stopPropagation();toggleNoteView(n);const target=[...layer.children].find(q=>q.dataset.note===n.id);target?.focus({preventScroll:true})};
     el.append(toggle);
   }
   for(const dir of ['n','s','w','e','nw','ne','sw','se']){const handle=document.createElement('i');handle.className='note-resize';handle.dataset.resize=dir;handle.setAttribute('aria-hidden','true');el.append(handle)}
   el.onpointerdown=e=>{
     if(noteDrag||![0,1].includes(e.button))return;
     if(e.button===1){e.preventDefault();el.setPointerCapture(e.pointerId);noteDrag={id:e.pointerId,x:e.clientX,y:e.clientY,pan:map.camera()};return}
     if(e.target===body&&body.scrollHeight>body.clientHeight&&e.clientX>body.getBoundingClientRect().left+body.clientWidth)return;
     e.preventDefault();el.setPointerCapture(e.pointerId);const dir=e.target.dataset.resize;
     noteDrag={id:e.pointerId,x:e.clientX,y:e.clientY,pick:createTool==='select'&&!dir&&(e.shiftKey||multiMode),dir,w:el.offsetWidth,h:el.offsetHeight,prior:n.size?{...n.size}:null};
   };
   el.onpointermove=e=>{
     if(e.pointerId!==noteDrag?.id||!el.hasPointerCapture(e.pointerId))return;
     const dx=e.clientX-noteDrag.x,dy=e.clientY-noteDrag.y;
     if(noteDrag.pan){const c=noteDrag.pan;map.resumeCamera({cx:c.cx-dx/c.scale,cy:c.cy-dy/c.scale,scale:c.scale});return}
     if(noteDrag.pick||!noteDrag.moved&&Math.hypot(dx,dy)<4)return;
     noteDrag.moved=true;
     if(noteDrag.dir){
       const q=resizeBox(noteDrag.dir,{x:0,y:0,w:noteDrag.w,h:noteDrag.h},dx,dy,64,26,1200);
       noteDrag.result=q;el.style.setProperty('--note-w',q.w+'px');el.style.setProperty('--note-h',q.h+'px');el.style.translate=q.x+'px '+q.y+'px';
     }else el.style.translate=dx+'px '+dy+'px';
   };
   const cancel=()=>{if(!noteDrag)return;const d=noteDrag;noteDrag=null;el.style.translate='';if(d.dir){if(d.prior){el.style.setProperty('--note-w',d.prior.w+'px');el.style.setProperty('--note-h',d.prior.h+'px')}else{el.style.removeProperty('--note-w');el.style.removeProperty('--note-h')}}};
   el.onpointercancel=el.onlostpointercapture=cancel;
   el.onpointerup=e=>{
     if(noteDrag?.id!==e.pointerId)return;
     const d=noteDrag;noteDrag=null;el.style.translate='';
     if(d.pan){persistCamera();return}
     if(!d.moved){if(d.pick){toggleAnnotationSelection(n.id);return}if(!d.dir){if(n.collapsed)toggleNoteView(n);else editNote(n)}return}
     const scale=map.camera().scale;
     if(d.dir&&d.result){const q=d.result;n.size={w:q.w,h:q.h};n.x+=q.x/scale;n.y+=q.y/scale}
     else{n.x+=(e.clientX-d.x)/scale;n.y+=(e.clientY-d.y)/scale}
     positionNotes();persist();
   };
   el.onkeydown=e=>{
     if(e.target!==el)return;
     if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(createTool==='select'&&(e.shiftKey||multiMode))toggleAnnotationSelection(n.id);else if(n.collapsed)toggleNoteView(n);else editNote(n)}
   };
   el.onwheel=e=>{if(e.target===body&&body.scrollHeight>body.clientHeight&&!e.ctrlKey)return;annotationWheel(e)};
 }
 positionNotes();
}
function noteMenu(){
 if(!composing)toggleCompose();
 selectTool('select');$('toast').hidden=true;
 cancelPlacement();
 const target=included().has(S.focus)?S.focus:null;
 modal('便签、文本与标记','<div class="actions"><button id="new-note">写空白便签</button><button id="new-text">写文本</button>'+
   (target?'<button id="anchor-note">关联选中项</button>':'')+'</div>'+
   '<p>多选两项可添加临时连线。拖动便签或标记边缘可移动，点击可编辑；便签、文字悬停出现收起按钮，点击图标重新展开。另存私人工作区可保留文字、标记和修订。呈现方案不含这些内容。</p>'+
   threadRows()+markRows()+notes.map((n,i)=>'<button class="note-row" data-note-index="'+i+'">'+E(n.revisions.at(-1).text.slice(0,54))+
   '<small>'+E(n.lost?'失去锚点':n.anchor?V.byId.get(n.anchor)?.title:n.kind==='text'?'文本':'空白便签')+'</small></button>').join(''));
 $('new-note').onclick=()=>editNote(null);$('new-text').onclick=()=>editNote(null,null,null,'text');
 if(target)$('anchor-note').onclick=()=>editNote(null,target);
 for(const btn of $('dialog-body').querySelectorAll('[data-thread]'))btn.onclick=()=>editThread(threads[+btn.dataset.thread]);
 for(const btn of $('dialog-body').querySelectorAll('[data-mark-index]'))btn.onclick=()=>editMark(marks[+btn.dataset.markIndex]);
 for(const btn of $('dialog-body').querySelectorAll('[data-note-index]'))btn.onclick=()=>editNote(notes[+btn.dataset.noteIndex]);
}
function editNote(n,anchor=n?.anchor??null,point=null,type=n?.kind||'note'){
 if(!composing)return;
 lastBlank=null;
 const label=type==='text'?'文本':'便签';
 const prior=n?.revisions.at(-1)?.text||'';
 modal((n?'编辑':'写')+label,'<p>'+E(anchor?'关联记录 · '+V.byId.get(anchor)?.title:
   n?.lost?'失去锚点 · '+n.lost:'自由画布 · 空白处')+'</p>'+
   '<label>'+label+'正文<textarea id="note-text" maxlength="'+AtlasNotes.MAX_TEXT+'" rows="6"></textarea></label>'+
   '<div class="actions"><button id="save-note">保存'+label+'</button><button data-act="dismiss-local">取消</button>'+
   (n?'<button id="toggle-note-view">'+(n.collapsed?'展开显示':'收起为图标')+'</button><button id="find-note">定位</button><button id="delete-note">移除</button>':'')+'</div>'+
   '<p>Ctrl + Enter 保存到当前画布。关闭前另存私人工作区以保留文字。</p><p id="note-error"  role="alert"></p>'+
   (n?'<details><summary>文字修订 · '+n.revisions.length+'</summary>'+
   (n.revisions.some(r=>r.by==='agent')?'<small>Agent 署名记录提交会话。随档导入的署名未经独立认证。</small>':'')+
   [...n.revisions].reverse().map(r=>'<p>'+(r.by==='agent'?'Agent · '+E(r.preset)+' · '+E(r.session):'本地填写')+' · '+E(new Date(r.at).toLocaleString())+'</p><p class="note-revision">'+E(r.text)+'</p>').join('')+'</details>':''));
 $('note-text').onkeydown=e=>{
   if(!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('save-note').click()}
 };
 $('note-text').value=prior;$('note-text').focus();
 const finish=()=>{$('dialog').close();showNotes();persist()};
 $('save-note').onclick=()=>{
   const text=$('note-text').value.trim();
   if(!text){$('note-error').textContent='请输入'+label+'正文';return}
   if(text===prior){$('dialog').close();return}
   if(n?.revisions.length>=AtlasNotes.MAX_REVISIONS||(!n&&notes.length>=AtlasNotes.MAX_NOTES)){
     $('note-error').textContent='已达到 200 张便签或单张 100 次文字修订的上限。';return
   }
   const revision={by:'local',at:Date.now(),text};
   if(n)n.revisions.push(revision);
   else{
     beginPrivateCanvas();
     const start=point||noteStart(anchor);
     notes.push({id:'note-'+Date.now()+'-'+Math.random().toString(36).slice(2,9),
       anchor,lost:null,...start,...(type==='text'?{kind:'text'}:{}),revisions:[revision]});
   }
   finish();
 };
 if(!n)return;
 $('toggle-note-view').onclick=()=>{const dirty=$('note-text').value!==prior;if(!dirty)$('dialog').close();toggleNoteView(n);if(dirty){$('toggle-note-view').textContent=n.collapsed?'展开显示':'收起为图标';$('note-error').textContent='显示状态已修改，正文尚未保存。'}};
 $('delete-note').onclick=()=>{notes=notes.filter(item=>item!==n);finish();
   if(!notes.length&&!marks.length&&!visible.length){$('empty').hidden=false;selectTool('select')}};
 $('find-note').onclick=()=>{
   $('dialog').close();const p=notePoint(n),scale=Math.max(1,map.camera().scale);
   map.resumeCamera({cx:p.x+92/scale,cy:p.y+40/scale,scale});persistCamera();
 };
}
document.getElementById('notes').onclick=noteMenu;
