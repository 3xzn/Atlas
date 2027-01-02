// A mark is private world geometry. Attaching it never changes the graph.
let marks=[],markGesture=null,markKind='highlight',markColor='amber';
const markNames={highlight:'高亮',circle:'圈画',pen:'画笔'};
const markColors={amber:'琥珀',mint:'薄荷',rose:'玫红',blue:'蓝色'};
const markLayer=document.getElementById('mark-layer');
const latestMark=m=>m.revisions.at(-1);
const markBy=r=>r.by==='agent'?'Agent 标记':'本地标记';
const markByline=r=>r.by==='agent'?'Agent · '+E(r.preset)+' · '+E(r.session):'本地填写';
function localMarkRevision(shape){
 return {by:'local',at:Date.now(),kind:shape.kind,color:shape.color,x:shape.x,y:shape.y,w:shape.w,h:shape.h,...(shape.kind==='pen'?{points:shape.points}: {})};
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
  (markKind!=='pen'&&included().has(S.focus)?'<button id="mark-selected">标选中项</button>':'')+'</div><small>画笔自由绘制；高亮／圈画拖出范围 · Esc 退出</small>';
 for(const b of tip.querySelectorAll('button'))b.onclick=()=>{
   if(b.id==='mark-selected')return markSelected();
   if(b.dataset.markKind)markKind=b.dataset.markKind;
   else markColor=b.dataset.markColor;
   showMarkTools();
   tip.querySelector(b.dataset.markKind?'[data-mark-kind="'+markKind+'"]':'[data-mark-color="'+markColor+'"]').focus();
 };
}
function markShape(r){
 const el=document.createElementNS('http://www.w3.org/2000/svg',r.kind==='pen'?'path':r.kind==='circle'?'ellipse':'rect');
 el.setAttribute('class','atlas-mark '+r.kind);el.dataset.markColor=r.color;
 return el;
}
function resizeBox(dir,b,dx,dy,minW,minH,max=1e8){
 const w=dir.includes('w')?Math.max(minW,Math.min(max,b.w-dx)):dir.includes('e')?Math.max(minW,Math.min(max,b.w+dx)):b.w;
 const h=dir.includes('n')?Math.max(minH,Math.min(max,b.h-dy)):dir.includes('s')?Math.max(minH,Math.min(max,b.h+dy)):b.h;
 return {x:b.x+(dir.includes('w')?b.w-w:0),y:b.y+(dir.includes('n')?b.h-h:0),w,h};
}
function setShape(el,x,y,w,h,points){
 if(el.localName==='path'){el.setAttribute('d',(points||[]).map(([a,b],i)=>(i?'L':'M')+(x+a*w)+' '+(y+b*h)).join(' '));return}

 const geometry=el.localName==='ellipse'?{cx:x+w/2,cy:y+h/2,rx:w/2,ry:h/2}:{x,y,width:w,height:h,rx:Math.min(5,h/3)};
 for(const [k,v] of Object.entries(geometry))el.setAttribute(k,v);
}
function shapeGroup(r,m){
 const g=document.createElementNS(markLayer.namespaceURI,'g');g.classList.add('mark-object');g.dataset.mark=m.id;g.classList.toggle('annotation-selected',annotationMulti.has(m.id));
 const el=markShape(r);el.dataset.mark=m.id;g.append(el);
 const outline=document.createElementNS(markLayer.namespaceURI,'rect');outline.setAttribute('class','mark-outline');g.append(outline);
 for(const dir of ['n','s','w','e','nw','ne','sw','se']){const h=document.createElementNS(markLayer.namespaceURI,'rect');h.setAttribute('class','mark-resize');h.dataset.resize=dir;h.dataset.mark=m.id;g.append(h)}
 return g;
}
function paintMark(g,r,x,y,w,h){
 setShape(g.querySelector('.atlas-mark'),x,y,w,h,r.points);
 const box=g.querySelector('.mark-outline');
 for(const [k,v] of Object.entries({x,y,width:w,height:h}))box.setAttribute(k,v);
 for(const el of g.querySelectorAll('.mark-resize')){
   const dir=el.dataset.resize,west=dir.includes('w'),east=dir.includes('e'),north=dir.includes('n'),south=dir.includes('s'),corner=dir.length===2;
   const pad=6,c=10;
   const b=corner?{x:west?x-pad:x+w-1,y:north?y-pad:y+h-1,width:pad+1,height:pad+1}
     :west||east?{x:west?x-pad:x+w-1,y:y+Math.min(c,h/3),width:pad+1,height:Math.max(1,h-2*Math.min(c,h/3))}
     :{x:x+Math.min(c,w/3),y:north?y-pad:y+h-1,width:Math.max(1,w-2*Math.min(c,w/3)),height:pad+1};
   for(const [k,v] of Object.entries(b))el.setAttribute(k,v);
 }
}
function positionMarks(){
 if(!composing||!privateSession||!marks.length)return;
 const {cx,cy,scale}=map.camera(),x=markLayer.clientWidth/2-cx*scale,y=markLayer.clientHeight/2-cy*scale;
 const byId=new Map(marks.map(m=>[m.id,m]));
 for(const el of markLayer.children){
   const m=byId.get(el.dataset.mark);if(!m)continue;
   const r=latestMark(m),p=markPoint(m);
   if(markGesture?.item===m&&markGesture.resize)continue;
   paintMark(el,r,x+p.x*scale,y+p.y*scale,r.w*scale,r.h*scale);
 }
}
function showMarks(){
 markGesture=null;markLayer.replaceChildren();
 if(!composing||!privateSession)return;
 for(const m of marks){
   const r=latestMark(m),g=shapeGroup(r,m),el=g.querySelector('.atlas-mark');
   el.setAttribute('role','button');el.setAttribute('tabindex','0');
   el.setAttribute('aria-label','编辑'+markColors[r.color]+markNames[r.kind]+(m.lost?' · 失去锚点':''));
   el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();if(createTool==='select'&&(e.shiftKey||multiMode))toggleAnnotationSelection(m.id);else editMark(m)}};
   markLayer.append(g);
 }
}
function commitMark(m,shape){
 // Local edits keep only geometry and style. Never inherit Agent attribution,
 // proposal text, session, preset, ticket or an older timestamp.
 const r=localMarkRevision(shape);
 const fresh=!marks.includes(m);
 if(fresh&&marks.length>=AtlasMarks.MAX_MARKS){toast('标记已达上限，请先移除部分标记');return}
 if(m.revisions.length>=AtlasMarks.MAX_REVISIONS){toast('已达 100 次修订，请新建标记');return}
 try{AtlasMarks.validate([{...m,revisions:[r]}],included(),false,true)}catch{toast('标记范围无效，请重新绘制');return}
 if(fresh){beginPrivateCanvas();marks.push(m)}
 m.revisions.push(r);
 showNotes();if(createTool==='mark')showMarkTools();persist();
}
function markGeometry(box,anchor){
 const {cx,cy,scale}=map.camera(),p=anchor&&map.point(anchor);
 const x=(box.x-markLayer.clientWidth/2)/scale+cx-(p?.x||0);
 const y=(box.y-markLayer.clientHeight/2)/scale+cy-(p?.y||0);
 return {x,y,w:box.w/scale,h:box.h/scale};
}
function newMark(box,anchor=null,points){
 commitMark({id:'mark-'+crypto.randomUUID(),anchor,lost:null,revisions:[]},
   {kind:markKind,color:markColor,...markGeometry(box,anchor),...(markKind==='pen'?{points}: {})});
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
 if(markKind==='pen'){toast('画笔：按住左键自由绘制');return}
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
function penSample(d,e){
 const rect=markLayer.getBoundingClientRect(),q=[e.clientX-rect.left,e.clientY-rect.top],last=d.points.at(-1);
 if(!last||Math.hypot(q[0]-last[0],q[1]-last[1])>=1){
   if(d.points.length>=512)d.points=d.points.filter((_,i)=>i%2===0);
   d.points.push(q);
 }
}
function penGeometry(d){
 const ps=d.points.length===1?[d.points[0],[d.points[0][0]+.1,d.points[0][1]+.1]]:d.points;
 const x=Math.min(...ps.map(q=>q[0])),y=Math.min(...ps.map(q=>q[1])),w=Math.max(4,Math.max(...ps.map(q=>q[0]))-x),h=Math.max(4,Math.max(...ps.map(q=>q[1]))-y);
 return {x,y,w,h,points:ps.map(q=>[(q[0]-x)/w,(q[1]-y)/h])};
}
markLayer.onpointerdown=e=>{
 if(markGesture||!composing||![0,1].includes(e.button))return;
 if(e.button===1){e.preventDefault();markLayer.setPointerCapture(e.pointerId);markGesture={id:e.pointerId,x:e.clientX,y:e.clientY,pan:map.camera()};return}
 const group=e.target.closest('.mark-object'),item=marks.find(m=>m.id===group?.dataset.mark);
 if(createTool!=='mark'&&(!item||createTool!=='select'))return;
 e.preventDefault();markLayer.setPointerCapture(e.pointerId);
 const draw=createTool==='mark',el=draw?markShape({kind:markKind,color:markColor}):group;
 const node=draw&&markKind!=='pen'?document.elementsFromPoint(e.clientX,e.clientY).map(t=>t.closest('#net .node')).find(Boolean):null;
 if(draw){el.classList.add('preview');markLayer.append(el)}
 const resize=draw?null:e.target.dataset.resize,r=item&&latestMark(item);
 const {cx,cy,scale}=map.camera(),p=item&&markPoint(item);
 markGesture={x:e.clientX,y:e.clientY,id:e.pointerId,el,item:draw?null:item,pick:!draw&&!resize&&(e.shiftKey||multiMode),anchor:node?.dataset.id,resize,scale,points:[],...(resize?{box:{x:markLayer.clientWidth/2+(p.x-cx)*scale,y:markLayer.clientHeight/2+(p.y-cy)*scale,w:r.w*scale,h:r.h*scale},r}: {})};
 if(draw&&markKind==='pen')penSample(markGesture,e);
};
markLayer.onpointermove=e=>{
 const d=markGesture;if(!d||e.pointerId!==d.id)return;
 const dx=e.clientX-d.x,dy=e.clientY-d.y;
 if(d.pan){map.resumeCamera({cx:d.pan.cx-dx/d.pan.scale,cy:d.pan.cy-dy/d.pan.scale,scale:d.pan.scale});return}
 if(d.pick)return;
 if(d.resize){
   const q=resizeBox(d.resize,d.box,dx,dy,Math.min(d.box.w,8),Math.min(d.box.h,8));d.result=q;paintMark(d.el,d.r,q.x,q.y,q.w,q.h);
 }else if(d.item)d.el.style.translate=dx+'px '+dy+'px';
 else if(markKind==='pen'){for(const event of e.getCoalescedEvents?.()||[e])penSample(d,event);penSample(d,e);const q=penGeometry(d);setShape(d.el,q.x,q.y,q.w,q.h,q.points)}
 else{const {x,y,w,h}=markBox(d,e);setShape(d.el,x,y,w,h)}
};
markLayer.onpointerup=e=>{
 const d=markGesture;if(!d||e.pointerId!==d.id)return;
 const dx=e.clientX-d.x,dy=e.clientY-d.y,tap=Math.hypot(dx,dy)<5;
 if(d.pan){markGesture=null;persistCamera();return}
 if(!d.item&&markKind==='pen')penSample(d,e);
 resetMarkGesture();if(createTool==='mark')showMarkTools();
 if(!d.item){
   if(marks.length>=AtlasMarks.MAX_MARKS){showMarkTools();toast('标记已达上限，请先移除部分标记');return}
   if(markKind==='pen'){const q=penGeometry(d);newMark(q,null,q.points)}
   else if(!tap)newMark(markBox(d,e));
   else if(d.anchor)markSelected(d.anchor);
   else{showMarkTools();toast('按住拖动绘制，或点一个节点')}
 }else if(d.pick){toggleAnnotationSelection(d.item.id)}else if(d.resize){
   if(!d.result){positionMarks();return}
   const q=d.result,r=d.r,s=d.scale;commitMark(d.item,{...r,x:r.x+(q.x-d.box.x)/s,y:r.y+(q.y-d.box.y)/s,w:q.w/s,h:q.h/s});
 }else if(tap)editMark(d.item);
 else{
   const r=latestMark(d.item),s=map.camera().scale;
   commitMark(d.item,{...r,x:r.x+dx/s,y:r.y+dy/s});
 }
};
markLayer.onlostpointercapture=markLayer.onpointercancel=e=>{
 if(e.pointerId===markGesture?.id){resetMarkGesture();positionMarks();if(createTool==='mark')showMarkTools()}
};
function annotationWheel(e){e.preventDefault();const box=$('net').getBoundingClientRect();map.zoom(Math.exp(-Math.max(-160,Math.min(160,e.deltaY))*.002),e.clientX-box.left,e.clientY-box.top)}
markLayer.onwheel=e=>{if(markGesture)e.preventDefault();else annotationWheel(e)};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&markGesture){e.preventDefault();e.stopImmediatePropagation();selectTool('select')}
},true);
function editMark(m){
 const r=latestMark(m);
 const choices=(items,value)=>Object.entries(items).map(([k,v])=>'<option value="'+k+'"'+(k===value?' selected':'')+'>'+v+'</option>').join('');
 const history=m.revisions.slice().reverse().map((v,i)=>
   '<p>'+markByline(v)+' · '+E(new Date(v.at).toLocaleString())+' · '+markNames[v.kind]+' / '+markColors[v.color]+
   (i?' <button data-mark-revert="'+(m.revisions.length-i-1)+'">恢复此版</button>':' · 当前')+'</p>'+
   (v.by==='agent'?'<p class="note-revision">'+E(v.text)+'</p>':'')).join('');
 modal('编辑标记','<p>'+E(m.lost?'失去锚点 · '+m.lost:m.anchor?'跟随 · '+V.byId.get(m.anchor)?.title:'自由画布 · 独立标记')+'</p>'+
   '<label>样式<select id="mark-kind">'+choices(r.kind==='pen'?{pen:markNames.pen}:{highlight:markNames.highlight,circle:markNames.circle},r.kind)+'</select></label>'+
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
   commitMark(m,{...r,kind,color,x:r.x+r.w*(1-f)/2,y:r.y+r.h*(1-f)/2,w:r.w*f,h:r.h*f});
 };
 for(const b of $('dialog-body').querySelectorAll('[data-mark-revert]'))b.onclick=()=>{close();commitMark(m,m.revisions[Number(b.dataset.markRevert)])};
}
document.getElementById('tool-mark').onclick=()=>startWriting('mark');
