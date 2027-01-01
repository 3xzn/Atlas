// This layer has its own pointer targets. Text never enters the source graph.
let notes=[],noteDrag=null;
// Creation tools stay in the same place on the map and the free canvas.
let createTool='select',lastBlank=null;
function selectTool(next){
 resetMarkGesture();createTool=next;lastBlank=null;
 for(const key of ['select','note','text','mark'])$('tool-'+key).setAttribute('aria-pressed',String(next===key));
 const active=next!=='select';
 $('plot').classList.toggle('writing',active);
 $('create-tip').hidden=!active;
 $('create-tip').textContent=active?'双击空白处写'+(next==='note'?'便签':'文本')+' · Enter 居中创建 · Esc 取消':'';
 if(next==='mark')showMarkTools();
 if(composing&&!visible.length&&!notes.length&&!marks.length)$('empty').textContent=active?
   '双击这里或画布任意空白处':'空白画布 · 选下方的便签或文本，双击空白处创建';
}
function startWriting(tool){
 if(tool===createTool){selectTool('select');return}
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
 const type=createTool;selectTool('select');
 editNote(null,null,point,type);
}
function writingTap(e,blank){
 if(createTool==='mark')return true;
 if(createTool==='select'||!composing)return false;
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
for(const tool of ['select','note','text']){
 document.getElementById('tool-'+tool).onclick=()=>startWriting(tool);
}
document.addEventListener('keydown',e=>{
 if(createTool==='select'||$('dialog').open||e.isComposing||e.target.matches('input,textarea,select,[contenteditable=true]'))return;
 if(e.key==='Escape'||(e.key==='Enter'&&(e.target===document.body||e.target.id==='tool-'+createTool))){
   e.preventDefault();e.stopImmediatePropagation();
   if(e.key==='Escape')selectTool('select');else if(createTool==='mark')markSelected();else createAt(null);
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
 const w=184,h=105;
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
 const tiny=scale<.45||(w<520&&scale<.85);
 layer.classList.toggle('tiny',tiny);
 const links=$('note-links');links.replaceChildren();
 for(const el of layer.children){
   const n=notes.find(n=>n.id===el.dataset.note);if(!n)continue;
   const p=notePoint(n);
   let left=(p.x-cx)*scale+w/2,top=(p.y-cy)*scale+h/2;
   // Keep a partially clipped marker clickable after fitting on a narrow viewport.
   if(tiny&&left>-22&&left<w&&top>-22&&top<h){
     left=Math.max(6,Math.min(left,w-28));top=Math.max(6,Math.min(top,h-28));
   }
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
function showNotes(){
 const layer=$('note-layer'),enabled=composing&&privateSession;
 noteDrag=null;layer.replaceChildren();$('note-links').replaceChildren();
 if(!composing&&createTool!=='select')selectTool('select');
 $('notes').querySelector('span').textContent='列表'+(enabled&&(notes.length+marks.length+threads.length)?' '+(notes.length+marks.length+threads.length):'');
 showMarks();showThreads();
 if(!enabled)return;
 if(notes.length||marks.length)$('empty').hidden=true;
 for(const n of notes){
   const el=document.createElement('button');
   el.className='atlas-note'+(n.kind==='text'?' plain-text':'');el.dataset.note=n.id;
   const latest=n.revisions.at(-1),text=latest.text;
   el.title=(latest.by==='agent'?'Agent · '+latest.preset+' · ':'')+text;el.setAttribute('aria-label',(n.kind==='text'?'编辑文本 ':'编辑便签 ')+text.slice(0,80));
   const meta=document.createElement('small'),body=document.createElement('span');
   meta.textContent=n.lost?'失去锚点':n.anchor?'关联 · '+V.byId.get(n.anchor)?.title:'本地便签';
   if(latest.by==='agent'){
     el.classList.add('agent-note');meta.textContent='Agent · '+latest.preset+(n.lost?' · 失去锚点':n.anchor?' · 已关联':'');
   }
   body.textContent=text;el.append(meta,body);layer.append(el);
   el.onpointerdown=e=>{
     if(e.button!==0||noteDrag)return;
     el.setPointerCapture(e.pointerId);noteDrag={id:e.pointerId,x:e.clientX,y:e.clientY};
   };
   el.onpointermove=e=>{
     if(e.pointerId!==noteDrag?.id||!el.hasPointerCapture(e.pointerId))return;
     const dx=e.clientX-noteDrag.x,dy=e.clientY-noteDrag.y;
     if(!noteDrag.moved&&Math.hypot(dx,dy)<4)return;
     noteDrag.moved=true;el.style.translate=dx+'px '+dy+'px';
   };
   el.onpointercancel=()=>{noteDrag=null;el.style.translate=''};
   el.onpointerup=e=>{
     if(noteDrag?.id!==e.pointerId)return;
     const d=noteDrag;noteDrag=null;el.style.translate='';
     if(!d.moved){editNote(n);return}
     const scale=map.camera().scale;
     n.x+=(e.clientX-d.x)/scale;n.y+=(e.clientY-d.y)/scale;
     positionNotes();persist();
   };
   el.onclick=e=>{if(e.detail===0)editNote(n)};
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
   '<p>多选两项可添加临时连线。拖动便签或标记边缘可移动，点击可编辑。另存私人工作区可保留文字、标记和修订。呈现方案不含这些内容。</p>'+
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
 selectTool('select');
 const label=type==='text'?'文本':'便签';
 const prior=n?.revisions.at(-1)?.text||'';
 modal((n?'编辑':'写')+label,'<p>'+E(anchor?'关联记录 · '+V.byId.get(anchor)?.title:
   n?.lost?'失去锚点 · '+n.lost:'自由画布 · 空白处')+'</p>'+
   '<label>'+label+'正文<textarea id="note-text" maxlength="'+AtlasNotes.MAX_TEXT+'" rows="6"></textarea></label>'+
   '<div class="actions"><button id="save-note">保存'+label+'</button><button data-act="dismiss-local">取消</button>'+
   (n?'<button id="find-note">定位</button><button id="delete-note">移除</button>':'')+'</div>'+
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
 $('delete-note').onclick=()=>{notes=notes.filter(item=>item!==n);finish();
   if(!notes.length&&!marks.length&&!visible.length){$('empty').hidden=false;selectTool('select')}};
 $('find-note').onclick=()=>{
   $('dialog').close();const p=notePoint(n),scale=Math.max(1,map.camera().scale);
   map.resumeCamera({cx:p.x+92/scale,cy:p.y+40/scale,scale});persistCamera();
 };
}
document.getElementById('notes').onclick=noteMenu;
