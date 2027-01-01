// A mark is private world geometry. Attaching it never changes the graph.
let marks=[],markGesture=null,markKind='highlight',markColor='amber';
const markNames={highlight:'高亮',circle:'圈画'};
const markColors={amber:'琥珀',mint:'薄荷',rose:'玫红',blue:'蓝色'};
const markLayer=document.getElementById('mark-layer');
const latestMark=m=>m.revisions.at(-1);
const markBy=r=>r.by==='agent'?'Agent 标记':'本地标记';
const markByline=r=>r.by==='agent'?'Agent · '+E(r.preset)+' · '+E(r.session):'本地填写';
function localMarkRevision(shape){
 return {by:'local',at:Date.now(),kind:shape.kind,color:shape.color,x:shape.x,y:shape.y,w:shape.w,h:shape.h};
}
function markPoint(m,r=latestMark(m)){
 const p=m.anchor&&map.point(m.anchor);
 return {x:r.x+(p?.x||0),y:r.y+(p?.y||0)};
}
function markRows(){
 return marks.map((m,i)=>{
   const r=latestMark(m);
   return '<button class="note-row" data-mark-index="'+i+'">'+markBy(r)+' · '+markColors[r.color]+' · '+markNames[r.kind]+
      '<small>'+E(m.lost?'失去锚点':m.anchor?V.byId.get(m.anchor)?.title:'画布标记')+' · '+m.revisions.length+' 版</small></button>';
 }).join('');
}
function resetMarkGesture(){
 markGesture=null;
 markLayer.querySelector('.preview')?.remove();
 markLayer.classList.remove('drawing');
 for(const el of markLayer.children)el.style.translate='';
}
function showMarkTools(){
 const tip=$('create-tip');
 markLayer.classList.add('drawing');
 tip.innerHTML='<div class="mark-controls">'+Object.entries(markNames).map(([k,v])=>
  '<button data-mark-kind="'+k+'" aria-pressed="'+(k===markKind)+'">'+v+'</button>').join('')+
  Object.entries(markColors).map(([k,v])=>'<button data-mark-color="'+k+'" title="'+v+'" aria-label="'+v+'" aria-pressed="'+(k===markColor)+'"></button>').join('')+
  (included().has(S.focus)?'<button id="mark-selected">标选中项</button>':'')+'</div><small>拖动划出范围，点节点跟随它移动 · Esc 取消</small>';
 for(const b of tip.querySelectorAll('button'))b.onclick=()=>{
   if(b.id==='mark-selected')return markSelected();
   if(b.dataset.markKind)markKind=b.dataset.markKind;
   else markColor=b.dataset.markColor;
   showMarkTools();
   tip.querySelector(b.dataset.markKind?'[data-mark-kind="'+markKind+'"]':'[data-mark-color="'+markColor+'"]').focus();
 };
}
function markShape(r){
 const el=document.createElementNS('http://www.w3.org/2000/svg',r.kind==='circle'?'ellipse':'rect');
 el.setAttribute('class','atlas-mark '+r.kind);el.dataset.markColor=r.color;
 return el;
}
function setShape(el,x,y,w,h){
 const geometry=el.localName==='ellipse'?{cx:x+w/2,cy:y+h/2,rx:w/2,ry:h/2}:{x,y,width:w,height:h,rx:Math.min(5,h/3)};
 for(const [k,v] of Object.entries(geometry))el.setAttribute(k,v);
}
function positionMarks(){
 if(!composing||!privateSession||!marks.length)return;
 const {cx,cy,scale}=map.camera(),x=markLayer.clientWidth/2-cx*scale,y=markLayer.clientHeight/2-cy*scale;
 for(const el of markLayer.children){
   const m=marks.find(m=>m.id===el.dataset.mark);
   if(!m)continue;
   const r=latestMark(m),p=markPoint(m);
   setShape(el,x+p.x*scale,y+p.y*scale,r.w*scale,r.h*scale);
 }
}
function showMarks(){
 markGesture=null;markLayer.replaceChildren();
 if(!composing||!privateSession)return;
 for(const m of marks){
   const r=latestMark(m),el=markShape(r);
   el.dataset.mark=m.id;el.setAttribute('role','button');el.setAttribute('tabindex','0');
   el.setAttribute('aria-label','编辑'+markColors[r.color]+markNames[r.kind]+(m.lost?' · 失去锚点':''));
   el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();editMark(m)}};
   markLayer.append(el);
 }
}
function commitMark(m,shape){
 // Local edits keep only geometry and style. Never inherit Agent attribution,
 // proposal text, session, preset, ticket or an older timestamp.
 const r=localMarkRevision(shape);
 const fresh=!marks.includes(m);
 if(fresh&&marks.length>=AtlasMarks.MAX_MARKS){toast('标记已达上限，请先移除部分标记');return}
 if(m.revisions.length>=AtlasMarks.MAX_REVISIONS){toast('已达 100 次修订，请新建标记');return}
 try{AtlasMarks.validate([{...m,revisions:[r]}],included())}catch{toast('标记范围无效，请重新绘制');return}
 if(fresh){beginPrivateCanvas();marks.push(m)}
 m.revisions.push(r);
 selectTool('select');showNotes();persist();
}
function markGeometry(box,anchor){
 const {cx,cy,scale}=map.camera(),p=anchor&&map.point(anchor);
 const x=(box.x-markLayer.clientWidth/2)/scale+cx-(p?.x||0);
 const y=(box.y-markLayer.clientHeight/2)/scale+cy-(p?.y||0);
 return {x,y,w:box.w/scale,h:box.h/scale};
}
function newMark(box,anchor=null){
 commitMark({id:'mark-'+crypto.randomUUID(),anchor,lost:null,revisions:[]},
   {kind:markKind,color:markColor,...markGeometry(box,anchor)});
}
function nodeMarkBox(id,style){
 const node=[...$('net').querySelectorAll('.node')].find(el=>el.dataset.id===id);
 if(!node||!included().has(id))return null;
 const b=node.getBoundingClientRect(),base=markLayer.getBoundingClientRect();
 // Widen a ring around a long title only slightly, so it doesn't also
 // enclose the adjacent node. Leave more room above and below the text.
 const dx=style==='circle'?Math.max(7,Math.min(b.width*.12,b.height*.2)):5;
 const dy=style==='circle'?Math.max(9,Math.min(b.width*.065,b.height*.5)):3;
 return {x:b.x-base.x-dx,y:b.y-base.y-dy,w:b.width+2*dx,h:b.height+2*dy};
}
function markSelected(id=S.focus){
 const box=nodeMarkBox(id,markKind);
 if(!box){toast('请选择画布中的节点，或拖动划出范围');return}
 newMark(box,id);
}
function markBox(d,e){
 const rect=markLayer.getBoundingClientRect();
 return {x:Math.min(d.x,e.clientX)-rect.left,y:Math.min(d.y,e.clientY)-rect.top,
   w:Math.max(12,Math.abs(d.x-e.clientX)),h:Math.max(12,Math.abs(d.y-e.clientY))};
}
// While drawing, the overlay owns this gesture; a tap resolves the node below it.
markLayer.onpointerdown=e=>{
 if(e.button!==0||markGesture||!composing)return;
 const item=marks.find(m=>m.id===e.target.dataset.mark);
 if(createTool!=='mark'&&(!item||createTool!=='select'))return;
 e.preventDefault();markLayer.setPointerCapture(e.pointerId);
 const draw=createTool==='mark',el=draw?markShape({kind:markKind,color:markColor}):e.target;
 const node=draw?document.elementsFromPoint(e.clientX,e.clientY).map(t=>t.closest('#net .node')).find(Boolean):null;
 if(draw){el.classList.add('preview');markLayer.append(el)}
 markGesture={x:e.clientX,y:e.clientY,id:e.pointerId,el,item:draw?null:item,anchor:node?.dataset.id};
};
markLayer.onpointermove=e=>{
 const d=markGesture;if(!d||e.pointerId!==d.id)return;
 const dx=e.clientX-d.x,dy=e.clientY-d.y;
 if(d.item)d.el.style.translate=dx+'px '+dy+'px';
 else{const {x,y,w,h}=markBox(d,e);setShape(d.el,x,y,w,h)}
};
markLayer.onpointerup=e=>{
 const d=markGesture;if(!d||e.pointerId!==d.id)return;
 const dx=e.clientX-d.x,dy=e.clientY-d.y,tap=Math.hypot(dx,dy)<5;
 resetMarkGesture();
 if(!d.item){
   if(marks.length>=AtlasMarks.MAX_MARKS){selectTool('select');toast('标记已达上限，请先移除部分标记');return}
   if(!tap)newMark(markBox(d,e));
   else if(d.anchor)markSelected(d.anchor);
   else{showMarkTools();toast('按住拖动绘制，或点一个节点')}
 }else if(tap)editMark(d.item);
 else{
   const r=latestMark(d.item),s=map.camera().scale;
   commitMark(d.item,{kind:r.kind,color:r.color,x:r.x+dx/s,y:r.y+dy/s,w:r.w,h:r.h});
 }
};
markLayer.onlostpointercapture=markLayer.onpointercancel=e=>{
 if(e.pointerId===markGesture?.id)selectTool('select');
};
markLayer.onwheel=e=>{if(markGesture)e.preventDefault()};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&markGesture){e.preventDefault();e.stopImmediatePropagation();selectTool('select')}
},true);
function editMark(m){
 selectTool('select');
 const r=latestMark(m);
 const choices=(items,value)=>Object.entries(items).map(([k,v])=>'<option value="'+k+'"'+(k===value?' selected':'')+'>'+v+'</option>').join('');
 const history=m.revisions.slice().reverse().map((v,i)=>
   '<p>'+markByline(v)+' · '+E(new Date(v.at).toLocaleString())+' · '+markNames[v.kind]+' / '+markColors[v.color]+
   (i?' <button data-mark-revert="'+(m.revisions.length-i-1)+'">恢复此版</button>':' · 当前')+'</p>'+
   (v.by==='agent'?'<p class="note-revision">'+E(v.text)+'</p>':'')).join('');
 modal('编辑标记','<p>'+E(m.lost?'失去锚点 · '+m.lost:m.anchor?'跟随 · '+V.byId.get(m.anchor)?.title:'自由画布 · 独立标记')+'</p>'+
   '<label>样式<select id="mark-kind">'+choices(markNames,r.kind)+'</select></label>'+
   '<label>颜色<select id="mark-color">'+choices(markColors,r.color)+'</select></label>'+
   '<label>大小<select id="mark-size">'+choices({'0.8':'缩小 20%','1':'保持原大小','1.25':'放大 25%'},'1')+'</select></label>'+
   '<div class="actions"><button id="mark-save">保存标记</button><button id="mark-find">定位</button><button id="mark-delete">移除</button></div>'+
   '<details><summary>标记修订 · '+m.revisions.length+'</summary>'+
   (m.revisions.some(v=>v.by==='agent')?'<small>Agent 署名记录提交会话。随档导入的署名未经独立验证。</small>':'')+
   history+'</details>');
 const close=()=>$('dialog').close();
 $('mark-find').onclick=()=>{close();const p=markPoint(m);map.resumeCamera({cx:p.x+r.w/2,cy:p.y+r.h/2,scale:map.camera().scale});persistCamera()};
 $('mark-delete').onclick=()=>{close();marks=marks.filter(v=>v!==m);showNotes();persist();
   if(!marks.length&&!notes.length&&!visible.length){$('empty').hidden=false;selectTool('select')}};
 $('mark-save').onclick=()=>{
   const kind=$('mark-kind').value,color=$('mark-color').value,f=Number($('mark-size').value);
   close();if(f===1&&r.kind===kind&&r.color===color)return;
   commitMark(m,{kind,color,x:r.x+r.w*(1-f)/2,y:r.y+r.h*(1-f)/2,w:r.w*f,h:r.h*f});
 };
 for(const b of $('dialog-body').querySelectorAll('[data-mark-revert]'))b.onclick=()=>{close();commitMark(m,m.revisions[Number(b.dataset.markRevert)])};
}
document.getElementById('tool-mark').onclick=()=>startWriting('mark');
