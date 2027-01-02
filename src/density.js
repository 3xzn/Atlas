// Screen-space typesetting for imported graphs and compositions. This layer never
// mutates a node, edge, pin, world coordinate, camera, or source record.
function atlasDensity(root,svg,captions){
 const probe=svg(root,'text',{visibility:'hidden','pointer-events':'none',x:0,y:0,'aria-hidden':'true'});
 const cache=new Map(),CELL=48;let fontSignature='',family='';
 // A detached canvas measures the same font without relaying out the SVG.
 let meter;
 let currentFont='',useProbe=false;
 const drawer=document.getElementById('drawer'),summary=document.getElementById('density-relation-summary');
 function clearSummary(){summary.hidden=true;summary.replaceChildren()}
 // This is a reading of the rendered edges, not a new relation or new record.
 function showSummary(edges,selected){
  clearSummary();if(!selected||drawer.hidden||!edges.length)return 0;
  const head=document.createElement('div');head.className='density-summary-head';head.textContent='地图空间不足 · '+edges.length+' 条高亮关系';summary.append(head);
  const list=document.createElement('div');list.className='density-summary-list';
  for(const e of [...edges].sort((a,b)=>Number(b.el.dataset.edgeLayer==='recorded')-Number(a.el.dataset.edgeLayer==='recorded'))){
   const row=document.createElement('div');row.className='density-summary-row';row.dataset.relationEdge=e.el.dataset.recordId;row.dataset.from=e.a.id;row.dataset.to=e.b.id;row.dataset.layer=e.el.dataset.edgeLayer;
   const out=e.a===selected,inc=e.b===selected,other=out?e.b:inc?e.a:null;const title=p=>p.preview?.title||p.title;
   const layer=({candidate:'候选 · ',editorial:'编注 · ',derived:'派生 · '})[e.el.dataset.edgeLayer]||'';
   const type=document.createElement('b');type.className='density-summary-type';type.dataset.relationType=e.name;const directional=['reference','asserted'].includes(e.sense);type.textContent=(directional?(out?'→ ':inc?'← ':'路径 · '):'— ')+layer+e.name;
   const name=document.createElement('span');name.className='density-summary-other';name.textContent=other?title(other):title(e.a)+(directional?' → ':' — ')+title(e.b);
   row.title=title(e.a)+(directional?' → ':' — ')+title(e.b)+' · '+layer+(e.fullName||e.name);row.setAttribute('aria-label',row.title);row.append(type,name);list.append(row);
  }
  summary.append(list);summary.hidden=false;return edges.length;
 }
 const intersect=(a,b)=>Math.min(a.x+a.w,b.x+b.w)>Math.max(a.x,b.x)+.01&&Math.min(a.y+a.h,b.y+b.h)>Math.max(a.y,b.y)+.01;
 const pad=(a,k)=>({x:a.x-k,y:a.y-k,w:a.w+2*k,h:a.h+2*k});
 const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
 class Grid{
  constructor(){this.cells=new Map()}
  keys(b){const result=[];for(let i=Math.floor(b.x/CELL);i<=Math.floor((b.x+b.w)/CELL);i++)for(let j=Math.floor(b.y/CELL);j<=Math.floor((b.y+b.h)/CELL);j++)result.push(i*65536+j);return result}
  add(b,object=b){for(const k of this.keys(b)){if(!this.cells.has(k))this.cells.set(k,[]);this.cells.get(k).push(object)}}
  // Candidate placement only needs the first collision. Do not construct
  // a union of every box in every cell for every rejected position.
  blocked(b,edge=false,except=null){
   const x1=Math.floor((b.x+b.w)/CELL),y1=Math.floor((b.y+b.h)/CELL);
   for(let i=Math.floor(b.x/CELL);i<=x1;i++)for(let j=Math.floor(b.y/CELL);j<=y1;j++){
    const cell=this.cells.get(i*65536+j);if(!cell)continue;
    for(const item of cell)if(edge?item.e!==except&&segmentHits(item,b):intersect(b,item))return true;
   }
   return false
  }
  hitsGuide(b,line){
   for(const k of this.keys(b)){
    const cell=this.cells.get(k);if(cell)for(const box of cell)if(segmentHits(line,box))return true
   }
   return false
  }
 }
 const segmentHits=(s,b)=>clip(s,b)!==null;
 function clip(s,b,range=false){
  let lo=0,hi=1;const dx=s.b.x-s.a.x,dy=s.b.y-s.a.y;
  for(const [p,q] of [[-dx,s.a.x-b.x],[dx,b.x+b.w-s.a.x],[-dy,s.a.y-b.y],[dy,b.y+b.h-s.a.y]]){
   if(!p){if(q<0)return null;continue}const t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return null
  }return range?[lo,hi]:true
 }
 function width(t,font,weight){
  if(meter===undefined)meter=document.createElement('canvas').getContext('2d');
  const k=font+'|'+weight+'|'+t;let v=cache.get(k);if(v!==undefined)return v;
  const css=weight+' '+font+'px '+family;
  if(meter&&css!==currentFont){meter.font=css;currentFont=css}
  if(meter&&!useProbe)v=meter.measureText(t).width;
  else{
    probe.setAttribute('font-size',font);probe.setAttribute('font-weight',weight);
    probe.textContent=t;v=probe.getComputedTextLength();
  }
  if(cache.size>16000)cache.clear();cache.set(k,v);return v
 }
 function typeset(text,font,weight,maxWidth,maxLines){
  // Verbatim prefix, never a model-generated summary. Fit actual font glyphs;
  // leave the original entire text in the node's accessible description.
  const chars=Array.from(String(text).replace(/\s+/g,' ').trim()),lines=[];let at=0;
  while(at<chars.length&&lines.length<maxLines){
   let a=1,b=chars.length-at,n=0;
   while(a<=b){const m=(a+b)>>1;if(width(chars.slice(at,at+m).join(''),font,weight)<=maxWidth){n=m;a=m+1}else b=m-1}
   if(!n)n=1;
   const last=lines.length===maxLines-1;
   if(last&&at+n<chars.length){while(n>1&&width(chars.slice(at,at+n).join('')+'…',font,weight)>maxWidth)n--;lines.push(chars.slice(at,at+n).join('')+'…');at+=n;break}
   lines.push(chars.slice(at,at+n).join(''));at+=n;
  }
  if(!lines.length)return null;
  const lineH=Math.ceil(font*1.34),w=Math.ceil(Math.max(...lines.map(t=>width(t,font,weight)))+10),h=lineH*lines.length+6;
  return {lines,w,h,font,weight,lineH,full:at>=chars.length,chars:at}
 }
 function drawText(g,t,cls){
  const tag=svg(g,'text',{class:cls,'font-size':t.font,'font-weight':t.weight,'text-anchor':'start',style:'--density-font:'+t.font+'px;--density-weight:'+t.weight,x:5,y:3+t.font});
  t.lines.forEach((line,i)=>svg(tag,'tspan',{x:5,y:3+t.font+i*t.lineH},line));return tag
 }
 function clear(){
  cache.clear();fontSignature='';probe.textContent='';captions.replaceChildren();clearSummary();
  for(const key of ['density','densityFocus','densityLabels','densityHidden','densityQuestionLabels','densityCaptions','densitySummary','densityCaptionMode'])delete root.dataset[key];
  root.classList.remove('density-focus');
 }
 function draw({nodes,edges,hot,selected,route,hover,scale,x,y,tier,matches,captionFirst=false}){
  captions.replaceChildren();clearSummary();root.dataset.densitySummary='0';root.dataset.densityCaptionMode='none';
  const style=getComputedStyle(probe),sig=[style.fontFamily,style.letterSpacing,style.fontStretch,style.fontFeatureSettings,style.fontVariationSettings].join('|');if(sig!==fontSignature){cache.clear();fontSignature=sig;family=style.fontFamily;useProbe=!['normal','0px'].includes(style.letterSpacing)}
  if(!nodes.length||!nodes.every(p=>Number.isFinite(p.x)&&p.glyphEl))return;
  const base=root.getBoundingClientRect(),vw=base.width,vh=base.height;if(vw<60||vh<150){
 for(const p of nodes){p.densityLabel?.setAttribute('display','none');p.el.classList.remove('canvas-labeled')}
 const active=selected&&hot===selected?edges.filter(e=>e.a===selected||e.b===selected):[];
 const n=showSummary(active,selected);root.dataset.densityLabels='0';root.dataset.densityQuestionLabels='0';root.dataset.densityCaptions='0';root.dataset.densitySummary=String(n);root.dataset.densityCaptionMode=n?'drawer':'none';return;
 }
  const isPath=!!route&&!hover,focused=!!hot||isPath;
  const pathMember=p=>isPath&&route.has(p);
  const near=p=>isPath?pathMember(p):!!hot&&hot.near.has(p);
  const emphasized=p=>p===hot||near(p);
  const lit=e=>isPath?Math.abs(route.get(e.a)-route.get(e.b))===1:e.a===hot||e.b===hot;
  const active=focused?edges.filter(lit):[],readingSelection=!!selected&&hot===selected&&!drawer.hidden;
  root.classList.toggle('density-focus',focused);root.dataset.densityFocus=hot?.id||'';
  const occupied=new Grid(),guideOccupied=new Grid(),segments=new Grid(),glyphBoxes=new Map(),liveEdges=new Map();
  const rectOf=el=>{const b=el.getBoundingClientRect();return{x:b.left-base.left,y:b.top-base.top,w:b.width,h:b.height}};
  const viewport={x:7,y:78,w:vw-14,h:vh-124};
  const inView=b=>intersect(b,viewport);
  function reserve(b,k=1,guide=true){if(b.w>0&&b.h>0&&inView(b)){const r=pad(b,k);occupied.add(r);if(guide)guideOccupied.add(r)}}
  // Overlays occupy real rectangles, not guessed panel widths.
  for(const sel of ['#drawer','#selection-tools','#float-search','#view-pill','#canvas-tools button','#count','#create-dock button','#create-tip','.map-bottom .controls','.overview-label','.region-tag','.landmark-bg','.stamp-name']){
   for(const el of document.querySelectorAll(sel))if(!el.hidden&&getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden')reserve(rectOf(el),4)
  }
  for(const p of nodes){
   p.el.classList.remove('canvas-labeled');
   p.densityLabel?.setAttribute('display','none');
   p.el.classList.toggle('density-neighbor',near(p)&&p!==hot);
  }
  for(const p of nodes){
   const glyph=p.card?p.cardEl:p.glyphEl,b=rectOf(glyph);
   glyphBoxes.set(p,b);reserve(b,3,!focused||emphasized(p)||!!p.card);
   p.densityFull=false;
  }
  // Sample only geometrically visible stroke pieces. Active edges alone compete
  // with a focus label; background edges are strongly faded at that time.
  const canvas=document.body.classList.contains('composing');
  const overview=tier==='far'&&canvas;
  // When all captions give way to semantic landmarks, there is no label
  // candidate to collide with a background edge.
  const skipEdges=overview&&!focused&&!matches.size&&(scale<.32||nodes.every(p=>p.compact));
  if(!skipEdges)for(const e of edges){
   if(focused&&!lit(e))continue;
   // Background straight strokes have no caption. Their exact clipped
   // segment suffices for collision tests without sampling an SVG path.
   if(!focused&&e.line){
    const {start,finish}=e.line;
    const a={x:start.x*scale+x,y:start.y*scale+y},b={x:finish.x*scale+x,y:finish.y*scale+y};
    // A zoomed or hand-placed endpoint may be far outside the viewport.
    // Bound the grid walk to the visible part, even for long diagonals.
    const dx=b.x-a.x,dy=b.y-a.y;
    const segment={a,b,e},range=clip(segment,{x:0,y:0,w:vw,h:vh},true);
    if(!range)continue;
    const [lo,hi]=range;
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))*(hi-lo)/CELL));
    const w=dx*(hi-lo)/steps,h=dy*(hi-lo)/steps;
    for(let i=0;i<steps;i++)segments.add({
     x:a.x+lo*dx+i*w+Math.min(0,w)-2,y:a.y+lo*dy+i*h+Math.min(0,h)-2,
     w:Math.abs(w)+4,h:Math.abs(h)+4
    },segment);
    continue;
   }
   const b=rectOf(e.el);if(!intersect(pad(b,4),viewport))continue;
   const len=e.el.getTotalLength();if(!len)continue;
   const steps=clamp(Math.ceil(len*scale/9),4,120),pts=[];
   for(let i=0;i<=steps;i++){const p=e.el.getPointAtLength(len*i/steps);pts.push({x:p.x*scale+x,y:p.y*scale+y})}
   liveEdges.set(e,{pts,len});
   for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],s={a,b,e},box=pad({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)},2);
    if(inView(box))segments.add(box,s)}
  }
  const inside=b=>b.x>=viewport.x&&b.y>=viewport.y&&b.x+b.w<=viewport.x+viewport.w&&b.y+b.h<=viewport.y+viewport.h;
  function free(b,ownEdge=null,allowBackground=false){
   if(!inside(b))return false;const q=pad(b,2);
   return !occupied.blocked(q)&&(allowBackground||!segments.blocked(q,true,ownEdge))
  }
  function guideClear(a,b){
   const r={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)};
   return !guideOccupied.hitsGuide(r,{a,b})
  }
  // A normal draw retains the original caption order and positions. On the
  // rare all-omitted selected draw, retry with one reserved type caption before
  // neighbor labels and a wider but still attached search along the real edge.
  const captioned=new Set();
  function placeCaption(e,wide=false){
   if(captioned.has(e))return false;
   const info=liveEdges.get(e);if(!info)return false;
   const t=typeset(e.name,11,600,142,2);if(!t)return false;let b=null,anchor=null;
   const fractions=wide?[.52,.37,.68,.24,.8,.14,.89,.44,.6,.31,.74,.08,.94]:[.52,.37,.68,.24,.8];
   const offsets=[[0,0],[0,-18],[0,18],[-24,0],[24,0],[0,-32],[0,32]];
   if(wide)offsets.push([-18,-18],[18,-18],[-18,18],[18,18],[-36,-20],[36,-20],[-36,20],[36,20],[-44,0],[44,0],[0,-48],[0,48]);
   for(const f of fractions){
    const pos=e.el.getPointAtLength(info.len*f),p={x:pos.x*scale+x,y:pos.y*scale+y};
    for(const [dx,dy] of offsets){
     const q={x:p.x-t.w/2+dx,y:p.y-t.h/2+dy,w:t.w,h:t.h};if(free(q,e)){b=q;anchor=p;break}
    }if(b)break
   }
   if(!b)return false;reserve(b,2);
   const label=svg(captions,'g',{class:'density-edge-caption','data-caption-edge':e.el.dataset.recordId,transform:'translate('+b.x+' '+b.y+')'});
   if(!intersect({x:anchor.x-1,y:anchor.y-1,w:2,h:2},b))svg(label,'line',{class:'density-edge-guide',x1:anchor.x-b.x,y1:anchor.y-b.y,x2:clamp(anchor.x,b.x,b.x+b.w)-b.x,y2:clamp(anchor.y,b.y,b.y+b.h)-b.y});
   svg(label,'rect',{class:'density-caption-box',width:b.w,height:b.h,rx:4});drawText(label,t,'density-caption-text');captioned.add(e);return true
  }
  let firstAttempted=false;
  function reserveOneCaption(){
   if(!captionFirst||firstAttempted)return;firstAttempted=true;
   // Prefer a recorded edge to an optional candidate, editorial or derived edge.
   const priority=e=>e.el.dataset.edgeLayer==='recorded'?0:e.el.dataset.edgeLayer==='derived'?1:2;
   for(const e of [...active].sort((a,b)=>priority(a)-priority(b)))if(placeCaption(e,true))break
  }
  const rank=p=>p===hot?0:pathMember(p)?1:near(p)?2:matches.has(p.id)?3:p.objKind==='question'?4:5;
  // Compressed regions and distant views have semantic landmarks of their own.
  // Distant imported regions have no authored taxonomy. Supplement their
  // landmark with nearby titles only where there is space to read them.
  const anchors=overview?new Set([...root.querySelectorAll('[data-anchor-id]')].map(e=>e.dataset.anchorId)):null;
  const frames=canvas?[...root.querySelectorAll('.region-frame')].map(rectOf):[];
  const order=nodes.filter(p=>!p.card&&!p.compact&&(!overview||focused||matches.has(p.id)||(scale>=.32&&!anchors.has(p.id)&&p.objKind==='question'))&&(!focused||emphasized(p))&&(focused||nodes.length<=24||p.objKind==='question'||matches.has(p.id))&&inView(glyphBoxes.get(p))).sort((a,b)=>rank(a)-rank(b)||(a.objKind==='question'?-1:0)-(b.objKind==='question'?-1:0)||b.near.size-a.near.size||a.id.localeCompare(b.id));
  // At a distant or highly populated global view, do not plaster every point
  // with a name. The nodes and their relations stay available for exploration.
  const cap=focused?Math.max(10,Math.floor(vw*vh/15000)):Math.max(8,Math.floor(vw*vh/(tier==='far'?17500:9500)));
  // In a crowded overview spread label attempts over the whole viewport.
  // Focus, matches and closer inspection retain the full placement search.
  const crowded=!focused&&tier==='far'&&order.length>120;
  if(crowded&&!matches.size){
    const stride=Math.ceil(order.length/(cap*2));
    const spread=[];
    for(let i=0;i<stride;i++)for(let j=i;j<order.length;j+=stride)spread.push(order[j]);
    order.splice(0,order.length,...spread);
  }
  let placed=0,questionLabels=0;
  for(const p of order){
   if(p!==hot)reserveOneCaption();
   if(placed>=cap)break;
   const r=rank(p),anchor={x:p.x*scale+x,y:p.y*scale+y},g=glyphBoxes.get(p);
   const frame=frames.find(f=>anchor.x>=f.x&&anchor.x<=f.x+f.w&&anchor.y>=f.y&&anchor.y<=f.y+f.h);
   const primary=p.objKind==='question',strong=r===0,neighbor=r<=2,search=r===3;
   const font=strong?14:neighbor?12.5:primary?12:11,weight=strong?650:neighbor||search?600:primary?550:450;
   const text=p.preview?.title||p.title;
   const max=strong?Math.min(300,vw*.45):neighbor?Math.min(200,vw*.30):primary?Math.min(overview?106:canvas?138:165,vw*.23):Math.min(115,vw*.18);
   const attempts=crowded&&!search?(canvas?[[max,1]]:[[max,1],[max*.6,1]]):strong?[[max,4],[max*.8,4],[Math.min(max,175),4],[Math.min(max,145),5],[max,2],[max*.7,2],[max*.65,1],[Math.min(max,120),2]]:neighbor?[[max,3],[max,2],[max*.77,2],[max*.75,1]]:primary?[[max,2],[max*.8,2],[max,1],[max*.67,1],[max*.48,1]]:[[max,1],[max*.78,1]];
   let picked=null,typ=null;
   // The existing visible title remains under the pointer when hover enters
   // through the title rather than the glyph. Its full original is in the
   // tooltip; glyph hover can enlarge the title freely.
   if(hover===p&&p.hoverFromLabel&&p.densityPlacement&&p.densityType){
    const old=p.densityPlacement,t=p.densityType,b={...old,w:t.w,h:t.h};
    if(free(b)){const target={x:clamp(anchor.x,b.x,b.x+b.w),y:clamp(anchor.y,b.y,b.y+b.h)},dx=target.x-anchor.x,dy=target.y-anchor.y,d=Math.hypot(dx,dy),r=Math.min(1,(Math.max(g.w,g.h)/2+5)/Math.max(1,d)),start={x:anchor.x+dx*r,y:anchor.y+dy*r};picked={...b,target,start,d,points:[start,target]};typ=t}
   }
   // Prefer meaningful multi-line wording over an early ellipsis, with short,
   // visibly attached displacement. Labels never change the vertex coordinates.
   for(const [mw,lines] of picked?[]:attempts){
    const t=typeset(text,font,weight,Math.max(56,mw-10),lines);if(!t)continue;
    const {w,h}=t;
    const options=[];
    const left=g.x,right=g.x+g.w,top=g.y,bottom=g.y+g.h;
    for(const d of strong?[4,12,24,42,65,95,135,180,240,300]:neighbor?[4,12,24,42,65,95,135,180,235]:crowded&&!search?(canvas?[4]:[4,12,24]):[4,12,24,42,65,95,130,170]){
     options.push({x:anchor.x-w/2,y:bottom+d,w,h},{x:right+d,y:anchor.y-h/2,w,h},{x:left-d-w,y:anchor.y-h/2,w,h},{x:anchor.x-w/2,y:top-d-h,w,h},
       {x:right+d,y:top-d-h,w,h},{x:left-d-w,y:top-d-h,w,h},{x:right+d,y:bottom+d,w,h},{x:left-d-w,y:bottom+d,w,h});
     for(const v of [20,-20,42,-42,70,-70,105,-105]){
      options.push({x:right+d,y:anchor.y-h/2+v,w,h},{x:left-d-w,y:anchor.y-h/2+v,w,h});
      if(Math.abs(v)<=70)options.push({x:anchor.x-w/2+v,y:bottom+d,w,h},{x:anchor.x-w/2+v,y:top-d-h,w,h})
     }
    }
    if(canvas&&!focused){
     // Keep each title next to its glyph even where a path changes direction.
     options.unshift({x:anchor.x-w/2,y:bottom+5,w,h});
    }
    // When the pointer enters an existing label, keep its old departure point
    // if the larger label fits there, making direct click/drag stable.
    if(strong){
     // Last-resort slots in the actual visible canvas, especially when the
     // detail drawer takes half the screen. Still no label/vertex occlusion.
     const more=[];for(let yy=viewport.y;yy+h<=viewport.y+viewport.h;yy+=20)for(let xx=viewport.x;xx+w<=viewport.x+viewport.w;xx+=20){
      const d=Math.hypot(clamp(anchor.x,xx,xx+w)-anchor.x,clamp(anchor.y,yy,yy+h)-anchor.y);if(d<350)more.push({x:xx,y:yy,w,h,d})
     }more.sort((a,b)=>a.d-b.d);options.push(...more)
    }
    if(p===hot&&p.densityPlacement){const old=p.densityPlacement;options.unshift({...old,w,h})}
    for(const b of options){
     if(frame&&!focused&&(b.x<frame.x||b.y<frame.y||b.x+w>frame.x+frame.w||b.y+h>frame.y+frame.h))continue;
     if(!free(b))continue;
     const target={x:clamp(anchor.x,b.x,b.x+b.w),y:clamp(anchor.y,b.y,b.y+b.h)},dx=target.x-anchor.x,dy=target.y-anchor.y,d=Math.hypot(dx,dy);
     const start={x:anchor.x+dx*Math.min(1,(Math.max(g.w,g.h)/2+5)/Math.max(1,d)),y:anchor.y+dy*Math.min(1,(Math.max(g.w,g.h)/2+5)/Math.max(1,d))};
     if(d>(strong?360:neighbor?280:overview?24:canvas?65:215))continue;
     let points=[start,target];
     if(d>Math.max(g.w,g.h)/2+16&&!guideClear(start,target)){
      // Keep the guide outside glyphs and labels even where a straight
      // attachment cannot pass. At most one bend; no semantic arrow.
      const choices=[{x:start.x,y:target.y},{x:target.x,y:start.y}];
      const bend=choices.find(k=>guideClear(start,k)&&guideClear(k,target));
      if(!bend)continue;points=[start,bend,target]
     }
     picked={...b,target,start,d,points};typ=t;break
    }
    if(picked)break;
   }
   // If the overview is crossed by many dim edges, a short adjacent label
   // can cover a background stroke. Never cover a glyph or a focused edge.
   if(!picked&&canvas&&!focused&&primary){
    for(const side of [1,-1]){
     const t=typeset(text,font,weight,overview?78:96,1);
     if(!t)break;
     const b={x:side>0?g.x+g.w+5:g.x-5-t.w,y:anchor.y-t.h/2,w:t.w,h:t.h};
     if(frame&&(b.x<frame.x||b.y<frame.y||b.x+t.w>frame.x+frame.w||b.y+t.h>frame.y+frame.h))continue;
     if(free(b,null,true)){picked={...b,d:0};typ=t;break}
    }
   }
   if(!picked)continue;
   if(canvas)p.el.classList.add('canvas-labeled');
   const b=picked,t=typ,lab=p.densityLabel??=svg(p.el,'g',{class:'density-label','data-density-node':p.id});
   reserve(b,2);p.densityPlacement={x:b.x,y:b.y};p.densityType=t;p.densityFull=t.full;
   lab.replaceChildren();lab.removeAttribute('display');lab.setAttribute('transform','translate('+((b.x-anchor.x)/scale)+' '+((b.y-anchor.y)/scale)+') scale('+1/scale+')');
   lab.setAttribute('data-label-role',strong?'focus':neighbor?'neighbor':search?'match':primary?'question':'content');
   lab.setAttribute('data-label-full',String(t.full));lab.setAttribute('data-label-chars',t.chars);
   if(b.d>Math.max(g.w,g.h)/2+8)svg(lab,'polyline',{class:'density-guide',points:b.points.map(q=>(q.x-b.x)+','+(q.y-b.y)).join(' '),fill:'none'});
   svg(lab,'rect',{class:'density-label-box',x:0,y:0,width:b.w,height:b.h,rx:3});
   drawText(lab,t,'density-label-text');svg(lab,'title',{},text);placed++;if(primary)questionLabels++
  }
  reserveOneCaption();
  for(const e of active)placeCaption(e);
  const nCaptions=captioned.size;
  // Don't disturb any successful ordinary view. If it failed to place even
  // one type around the selected record with its drawer open, prioritize one.
  if(readingSelection&&active.length&&!nCaptions&&!captionFirst){
   draw({nodes,edges,hot,selected,route,hover,scale,x,y,tier,matches,captionFirst:true});return
  }
  // When no collision-free anchor exists, a fixed (non-scrolling with the
  // article) drawer strip gives the same actual highlighted types + endpoints.
  // No guessed relations and no text hidden below the details article.
  let fallback=0;
  if(readingSelection&&active.length&&!nCaptions)fallback=showSummary(active,selected);
  probe.textContent='';root.dataset.densityLabels=String(placed);root.dataset.densityQuestionLabels=String(questionLabels);root.dataset.densityHidden=String(nodes.filter(p=>!p.card&&inView(glyphBoxes.get(p))).length-placed);root.dataset.densityCaptions=String(nCaptions);root.dataset.densitySummary=String(fallback);root.dataset.densityCaptionMode=nCaptions?(captionFirst?'priority':'map'):fallback?'drawer':'none';

 }
 return {draw,clear}
}
