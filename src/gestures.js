(()=>{
 const b=document.getElementById('atlas-theme-toggle');
 const icons={moon:'M17.2 14.6A7.1 7.1 0 0 1 9.4 6.8 7.2 7.2 0 1 0 17.2 14.6Z',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2V5M12 19V22M2 12H5M19 12H22M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1'};
 function sync(){const dark=document.body.classList.contains('dark');b.setAttribute('aria-pressed',String(dark));const label=dark?'切换到浅色模式':'切换到暗色模式';b.setAttribute('aria-label',label);b.title=label;b.querySelector('path').setAttribute('d',dark?icons.sun:icons.moon)}
 b.addEventListener('click',()=>{document.body.classList.toggle('dark');sync()});
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});sync();
})();

function selectionAnnotationTargets(){
 return [...notes.filter(n=>annotationMulti.has(n.id)).map(n=>({item:n,what:'note'})),
         ...marks.filter(m=>annotationMulti.has(m.id)).map(m=>({item:m,what:'mark',revision:latestMark(m)}))];
}
function selectionOffset(targets,anchorIds,dx,dy,commit=false){
 if(!targets.length)return;
 const scale=map.camera().scale;
 const elements=new Map([...document.querySelectorAll('.atlas-note,.mark-object')].map(e=>[e.dataset.note||e.dataset.mark,e]));
 for(const t of targets){
   const follows=t.item.anchor&&anchorIds.has(t.item.anchor),deltaX=follows?0:dx,deltaY=follows?0:dy;
   const el=elements.get(t.item.id);
   if(el)el.style.translate=commit?'':deltaX+'px '+deltaY+'px';
   if(commit&&(deltaX||deltaY)){
     if(t.what==='note'){t.item.x+=deltaX/scale;t.item.y+=deltaY/scale}
     else t.item.revisions.push(localMarkRevision({...t.revision,x:t.revision.x+deltaX/scale,y:t.revision.y+deltaY/scale}));
   }
 }
}
const multiPlot=$('plot');
multiPlot.addEventListener('pointerdown',e=>{
 if(createTool!=='select'||e.button!==0||e.shiftKey||selectionDrag||$('dialog').open)return;
 if(e.target.closest('[data-resize],[data-card-resize],.note-fold,.mini-card-body,.mini-card-buttons,button,input,textarea,select'))return;
 const node=e.target.closest('#net .node')?.dataset.id,annotation=e.target.closest('.atlas-note,.mark-object'),aid=annotation&&(annotation.dataset.note||annotation.dataset.mark);
 if(!(node&&multi.has(node)||aid&&annotationMulti.has(aid))||multi.size+annotationMulti.size<2)return;
 const targets=selectionAnnotationTargets();
 if(targets.some(t=>t.what==='mark'&&t.item.revisions.length>=AtlasMarks.MAX_REVISIONS)){toast('所选标记已达修订上限，请先移出该项');return}
 e.preventDefault();e.stopImmediatePropagation();multiPlot.setPointerCapture(e.pointerId);
 selectionDrag={id:e.pointerId,x:e.clientX,y:e.clientY,node,aid,targets,start:null};
},true);
multiPlot.addEventListener('pointermove',e=>{
 const d=selectionDrag;if(!d||e.pointerId!==d.id)return;
 e.preventDefault();e.stopImmediatePropagation();const dx=e.clientX-d.x,dy=e.clientY-d.y;
 if(!d.start&&Math.hypot(dx,dy)<5)return;
 if(!d.start){d.start=map.beginSelectionMove([...multi]);d.anchorIds=new Set(d.start.map(q=>q.id))}
 d.dx=dx;d.dy=dy;const scale=map.camera().scale;
 map.previewSelectionMove(d.start,dx/scale,dy/scale);selectionOffset(d.targets,d.anchorIds,dx,dy);
},true);
function endSelectionDrag(e,commit){
 const d=selectionDrag;if(!d||e.pointerId!==d.id)return;
 e.preventDefault();e.stopImmediatePropagation();selectionDrag=null;
 if(!d.start){if(commit&&multiMode){if(d.aid)toggleAnnotationSelection(d.aid);else if(d.node)choose(d.node,{multi:true})}return}
 const dx=commit?d.dx:0,dy=commit?d.dy:0;
 if(commit){selectionOffset(d.targets,d.anchorIds,dx,dy,true);map.finishSelectionMove(d.start,true)}
 else{selectionOffset(d.targets,d.anchorIds,0,0,true);map.finishSelectionMove(d.start,false)}
 positionNotes();renderSelection();if(commit)persist();
}
multiPlot.addEventListener('pointerup',e=>endSelectionDrag(e,true),true);
multiPlot.addEventListener('pointercancel',e=>endSelectionDrag(e,false),true);
multiPlot.addEventListener('lostpointercapture',e=>endSelectionDrag(e,false),true);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&createTool==='select'&&!$('dialog').open&&(annotationMulti.size||multi.size)){e.preventDefault();setMultiMode(false)}
},true);

const toolShortcutIds=['tool-select','tool-pin','tool-note','tool-text','tool-mark','notes'];
for(const [i,id] of toolShortcutIds.entries()){
 const b=$(id),key=String(i+1);
 b.dataset.shortcut=key;b.setAttribute('aria-keyshortcuts',key);
 b.title+=(b.title?' · ':'')+'快捷键 '+key;
}
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||$('dialog').open)return;
 if(!/^[1-6]$/.test(e.key))return;
 const t=e.target,active=document.activeElement;
 const editable=v=>v?.isContentEditable||v?.closest?.('input,textarea,select,[role="textbox"],[contenteditable]:not([contenteditable="false"])');
 if(editable(t)||editable(active)||noteDrag||markGesture||selectionDrag||$('net').classList.contains('panning')||$('net').classList.contains('boxing'))return;
 const id=toolShortcutIds[Number(e.key)-1],button=$(id);
 if(!button||button.disabled||button.hidden||!button.getClientRects().length)return;
 e.preventDefault();
 if(id==='notes'||createTool!==id.slice(5))button.click();
},true);
// Native contextmenu is suppressed only for an actually visible graph card.
// Shift+right-click retains normal context menu/text-copy access, as do
// other objects and the blank graph. Right click never changes current tool
// or the selection membership and cannot pin an object.
$('plot').addEventListener('contextmenu',e=>{
 if(e.shiftKey||e.ctrlKey||e.altKey||e.metaKey||$('dialog').open||noteDrag||markGesture||selectionDrag)return;
 let card=e.target.closest?.('#net .card-content:not([hidden])');
 if(!card&&e.target.id==='mark-layer'&&createTool==='mark'){
   card=document.elementsFromPoint(e.clientX,e.clientY).map(el=>el.closest?.('#net .card-content:not([hidden])')).find(Boolean);
 }
 if(!card)return;
 const id=card.closest('.node')?.dataset.id;
 if(id&&map.cardMode(id)){e.preventDefault();e.stopPropagation();collapseGraphCard(id)}
},true);
