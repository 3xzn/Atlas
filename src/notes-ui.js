// This layer has its own pointer targets. Text never enters the source graph.
let notes=[],noteDrag=null;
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
 $('notes').hidden=!enabled;
 if(!enabled){$('notes').textContent='便签';return}
 $('notes').textContent='便签'+(notes.length?' '+notes.length:'');
 if(notes.length)$('empty').hidden=true;
 for(const n of notes){
   const el=document.createElement('button');
   el.className='atlas-note';el.dataset.note=n.id;
   const text=n.revisions.at(-1).text;
   el.title=text;el.setAttribute('aria-label','编辑便签 '+text.slice(0,80));
   const meta=document.createElement('small'),body=document.createElement('span');
   meta.textContent=n.lost?'失去锚点':n.anchor?'关联 · '+V.byId.get(n.anchor)?.title:'本地便签';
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
 if(!privateSession||!composing)return;
 cancelPlacement();
 const target=included().has(S.focus)?S.focus:null;
 modal('我的便签','<div class="actions"><button id="new-note">写空白便签</button>'+
   (target?'<button id="anchor-note">关联选中项</button>':'')+'</div>'+
   '<p>拖动便签可移动，点击可编辑。另存私人工作区才保留便签及文字修订。布局 JSON 不含便签。</p>'+
   notes.map((n,i)=>'<button class="note-row" data-note-index="'+i+'">'+E(n.revisions.at(-1).text.slice(0,54))+
   '<small>'+E(n.lost?'失去锚点':n.anchor?V.byId.get(n.anchor)?.title:'空白处')+'</small></button>').join(''));
 $('new-note').onclick=()=>editNote(null);
 if(target)$('anchor-note').onclick=()=>editNote(null,target);
 for(const btn of $('dialog-body').querySelectorAll('.note-row'))btn.onclick=()=>editNote(notes[+btn.dataset.noteIndex]);
}
function editNote(n,anchor=n?.anchor??null){
 if(!privateSession||!composing)return;
 const prior=n?.revisions.at(-1)?.text||'';
 modal(n?'编辑便签':'写便签','<p>'+E(anchor?'关联记录 · '+V.byId.get(anchor)?.title:
   n?.lost?'失去锚点 · '+n.lost:'自由画布 · 空白处')+'</p>'+
   '<label>便签正文<textarea id="note-text" maxlength="'+AtlasNotes.MAX_TEXT+'" rows="6"></textarea></label>'+
   '<div class="actions"><button id="save-note">保存便签</button>'+
   (n?'<button id="find-note">定位</button><button id="delete-note">移除</button>':'')+'</div>'+
   '<p id="note-error" role="alert"></p>'+
   (n?'<details><summary>文字修订 · '+n.revisions.length+'</summary>'+
   [...n.revisions].reverse().map(r=>'<p>本地填写 · '+E(new Date(r.at).toLocaleString())+'</p><p class="note-revision">'+E(r.text)+'</p>').join('')+'</details>':''));
 $('note-text').value=prior;$('note-text').focus();
 const finish=()=>{$('dialog').close();showNotes();persist()};
 $('save-note').onclick=()=>{
   const text=$('note-text').value.trim();
   if(!text){$('note-error').textContent='请输入便签正文';return}
   if(text===prior){$('dialog').close();return}
   if(n?.revisions.length>=AtlasNotes.MAX_REVISIONS||(!n&&notes.length>=AtlasNotes.MAX_NOTES)){
     $('note-error').textContent='已达到 200 张便签或单张 100 次文字修订的上限。';return
   }
   const revision={by:'local',at:Date.now(),text};
   if(n)n.revisions.push(revision);
   else{
     const start=noteStart(anchor);
     notes.push({id:'note-'+Date.now()+'-'+Math.random().toString(36).slice(2,9),
       anchor,lost:null,...start,revisions:[revision]});
   }
   finish();
 };
 if(!n)return;
 $('delete-note').onclick=()=>{notes=notes.filter(item=>item!==n);finish();
   if(!notes.length&&!visible.length)$('empty').hidden=false};
 $('find-note').onclick=()=>{
   $('dialog').close();const p=notePoint(n),scale=Math.max(1,map.camera().scale);
   map.resumeCamera({cx:p.x+92/scale,cy:p.y+40/scale,scale});persistCamera();
 };
}
document.getElementById('notes').onclick=noteMenu;
