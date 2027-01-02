(()=> {
 const $=id=>document.getElementById(id), body=document.body, plot=$('plot'), nav=$('nav'),reader=$('drawer');
 const title=document.querySelector('.top'), primary=document.createElement('nav'); primary.id='primary-nav';primary.setAttribute('aria-label','地图主导航');document.querySelector('.brand').after(primary);
 const icons={'nav-toggle':'M4 5h16M4 12h16M4 19h12','catalog-back':'M10 5l-7 7 7 7M3 12h18','compose':'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z','add-block':'M12 5v14M5 12h14'};
 for(const [id,d] of Object.entries(icons)){
  const b=$(id);primary.append(b);if(id==='compose')continue;const label={'nav-toggle':'探索','catalog-back':'返回','compose':'自由画布','add-block':'添加'}[id];b.replaceChildren();b.setAttribute('aria-label',label);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','mini-icon');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);svg.append(path);
  const t=document.createElement('span');t.textContent=label;b.append(svg,t);
 }
 // Session-only presentation settings. No localStorage / workspace / Core writes.
 const desktop={nav:184,reader:296}, compact={nav:144,reader:196}, handles={};const preference=()=>innerWidth>800?desktop:compact;let active=null;
 const visible=e=>!e.hidden;const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function bounds(which){
   const wide=innerWidth>800, other=which==='nav'?reader:nav,otherWidth=visible(other)?other.getBoundingClientRect().width+5:0;
   const min=wide?(which==='nav'?138:220):(which==='nav'?122:174);
   const graphMin=wide?Math.min(350,Math.floor(innerWidth*.43)):Math.max(145,Math.floor(innerWidth*.34));
   return [min,Math.max(min,Math.min(which==='nav'?380:600,Math.floor(innerWidth*.59),innerWidth-graphMin-otherWidth-10))];
 }
 function paint(){
   // When opening two panes at narrow widths, proportionally compress the
   // docked panels. The user's requested widths survive closing/re-opening.
   const desired=preference();const w=innerWidth, narrow=w<=800,minMap=narrow?Math.max(145,Math.floor(w*.34)):Math.min(350,Math.floor(w*.43));
   let a=visible(nav)?Math.min(desired.nav,Math.floor(w*.46)):0,b=visible(reader)?Math.min(desired.reader,Math.floor(w*.59)):0;
   const avail=w-minMap-(a?5:0)-(b?5:0);
   if(a+b>avail&&a&&b){const k=avail/(a+b);a=Math.floor(a*k);b=avail-a}else if(a+b>avail){if(a)a=avail;else b=avail}
   body.style.setProperty('--nav-w',Math.max(0,a||Math.min(desired.nav,Math.floor(w*.46)))+'px');
   body.style.setProperty('--reader-w',Math.max(0,b||Math.min(desired.reader,Math.floor(w*.59)))+'px');
   for(const [k,e] of Object.entries(handles)){e.hidden=!visible(k==='nav'?nav:reader);const [lo,hi]=bounds(k);e.setAttribute('aria-valuemin',lo);e.setAttribute('aria-valuemax',hi);e.setAttribute('aria-valuenow',Math.round((k==='nav'?nav:reader).getBoundingClientRect().width));}
 }
 function create(which,el){
   const h=document.createElement('div');h.id='resize-'+which;h.className='splitter';h.tabIndex=0;h.setAttribute('role','separator');h.setAttribute('aria-orientation','vertical');h.setAttribute('aria-controls',el.id);h.setAttribute('aria-label',which==='nav'?'调整探索栏宽度':'调整阅读栏宽度');h.title='拖动调整宽度 · 双击恢复 · 左右方向键也可调整';
   if(which==='nav')el.after(h);else el.before(h);handles[which]=h;
   function change(n){const [a,b]=bounds(which);preference()[which]=clamp(n,a,b);paint()}
   h.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();h.setPointerCapture(e.pointerId);active={which,x:e.clientX,w:el.getBoundingClientRect().width};h.classList.add('dragging')});
   h.addEventListener('pointermove',e=>{if(active?.which===which)change(active.w+(which==='nav'?1:-1)*(e.clientX-active.x))});
   const end=()=>{if(active?.which===which)active=null;h.classList.remove('dragging')};
   h.addEventListener('pointerup',end);h.addEventListener('pointercancel',end);h.addEventListener('lostpointercapture',end);
   h.addEventListener('dblclick',()=>{preference()[which]=innerWidth>800?(which==='nav'?184:296):(which==='nav'?144:196);paint()});
   h.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const [lo,hi]=bounds(which);change(e.key==='Home'?lo:e.key==='End'?hi:el.getBoundingClientRect().width+(e.key==='ArrowRight'?1:-1)*(which==='nav'?1:-1)*(e.shiftKey?48:16))});
 }
 create('nav',nav);create('reader',reader);
 const o=new MutationObserver(paint);o.observe(nav,{attributes:true,attributeFilter:['hidden']});o.observe(reader,{attributes:true,attributeFilter:['hidden']});window.addEventListener('resize',paint);paint();
 // For the floating vertical palette, measure actual height of transient tool
 // islands rather than assuming all selection bars fit on one line.
 if(body.classList.contains('map-rail')){
   const updateRail=()=>{
     const base=plot.getBoundingClientRect();
     const shown=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
     const top=Math.max(94,...['canvas-tools','view-pill','selection-tools','float-search','placement-banner'].map($).filter(shown).map(e=>e.getBoundingClientRect().bottom-base.top))+12;
     body.style.setProperty('--rail-y',top+'px');
     const estimate=$('create-dock').querySelectorAll('button:not([hidden])').length*35;
     body.classList.toggle('rail-short',base.width>260&&top+estimate+72>base.height);
   };
   const resize=new ResizeObserver(updateRail);for(const id of ['plot','canvas-tools','view-pill','selection-tools','float-search','placement-banner','create-dock'])resize.observe($(id));
   const mo=new MutationObserver(updateRail);mo.observe($('create-dock'),{childList:true});updateRail();
 }
 // Keeping the current map is the default: pane resize changes viewport, not world coordinates.
})();
