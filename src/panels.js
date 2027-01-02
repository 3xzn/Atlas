(()=> {
 const $=id=>document.getElementById(id), body=document.body, nav=$('nav'),reader=$('drawer');
 const primary=document.createElement('nav'); primary.id='primary-nav';primary.setAttribute('aria-label','地图主导航');document.querySelector('.brand').after(primary);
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
 const splitDefault=144/340;
 let ratio=splitDefault;
 function geometry(){
   const w=innerWidth,wide=w>800,both=visible(nav)&&visible(reader);
   const mapMin=wide?Math.min(350,Math.floor(w*.43)):Math.max(145,Math.floor(w*.34));
   const avail=Math.max(0,w-mapMin-(both?10:5));
   const compressed=both&&avail<(wide?358:296);
   const lo=compressed?Math.min(68,Math.floor(avail*.4)):wide?138:122;
   const right=compressed?Math.min(110,Math.floor(avail*.58)):wide?220:174;
   const cap=Math.min(380,Math.floor(w*.46),avail),limit=Math.min(600,Math.floor(w*.59),avail);
   const desired=preference();
   let a=visible(nav)?Math.min(desired.nav,cap):0,b=visible(reader)?Math.min(desired.reader,limit):0;
   if(both&&(compressed||a+b>avail)){
     a=clamp(Math.round(avail*(compressed?ratio:a/(a+b))),lo,avail-right);
     b=avail-a;
   }
   const navMax=compressed?avail-right:Math.min(cap,avail-b);
   const readerMax=compressed?avail-lo:Math.min(limit,avail-a);
   return {avail,compressed,a,b,nav:[Math.min(lo,navMax),navMax],reader:[Math.min(right,readerMax),readerMax]};
 }
 function bounds(which){return geometry()[which]}
 function paint(){
   const g=geometry();
   body.style.setProperty('--nav-w',g.a+'px');
   body.style.setProperty('--reader-w',g.b+'px');
   for(const [k,e] of Object.entries(handles)){
     e.hidden=!visible(k==='nav'?nav:reader);
     const [lo,hi]=g[k];
     e.setAttribute('aria-valuemin',lo);e.setAttribute('aria-valuemax',hi);
     e.setAttribute('aria-valuenow',k==='nav'?g.a:g.b);
   }
 }
 function create(which,el){
   const h=document.createElement('div');h.id='resize-'+which;h.className='splitter';h.tabIndex=0;h.setAttribute('role','separator');h.setAttribute('aria-orientation','vertical');h.setAttribute('aria-controls',el.id);h.setAttribute('aria-label',which==='nav'?'调整探索栏宽度':'调整阅读栏宽度');h.title='拖动调整宽度 · 双击恢复 · 左右方向键也可调整';
   if(which==='nav')el.after(h);else el.before(h);handles[which]=h;
   function change(n){
     const g=geometry(),value=clamp(n,...g[which]);
     if(g.compressed)ratio=(which==='nav'?value:g.avail-value)/Math.max(1,g.avail);
     else {
       const desired=preference();
       if(g.a&&g.b){desired.nav=g.a;desired.reader=g.b}
       desired[which]=value;
     }
     paint()
   }
   h.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();h.setPointerCapture(e.pointerId);active={which,x:e.clientX,w:el.getBoundingClientRect().width};h.classList.add('dragging')});
   h.addEventListener('pointermove',e=>{if(active?.which===which)change(active.w+(which==='nav'?1:-1)*(e.clientX-active.x))});
   const end=()=>{if(active?.which===which)active=null;h.classList.remove('dragging')};
   h.addEventListener('pointerup',end);h.addEventListener('pointercancel',end);h.addEventListener('lostpointercapture',end);
   h.addEventListener('dblclick',()=>{if(geometry().compressed)ratio=splitDefault;else preference()[which]=innerWidth>800?(which==='nav'?184:296):(which==='nav'?144:196);paint()});
   h.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.stopPropagation();e.preventDefault();const [lo,hi]=bounds(which);change(e.key==='Home'?lo:e.key==='End'?hi:el.getBoundingClientRect().width+(e.key==='ArrowRight'?1:-1)*(which==='nav'?1:-1)*(e.shiftKey?48:16))});
 }
 create('nav',nav);create('reader',reader);
 const o=new MutationObserver(paint);o.observe(nav,{attributes:true,attributeFilter:['hidden']});o.observe(reader,{attributes:true,attributeFilter:['hidden']});window.addEventListener('resize',paint);paint();
})();
