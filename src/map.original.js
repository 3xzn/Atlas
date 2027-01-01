// Offline SVG renderer. The layout only uses the current projection of the snapshot.
function atlasMap(root, choose, describe, changed=()=>{},presentation=()=>{},positionExtras=()=>{}) {
  const tip=document.getElementById('tip')
  function svg(parent,tag,attributes={},text){
    const e=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v)
    if(text!=null)e.textContent=text
    parent.append(e)
    return e
  }
  const defs=svg(root,'defs')
  for(const [i,color] of ['#8291ae','#4265e4','#b37d35'].entries()){
    const marker=svg(defs,'marker',{id:'end'+i,markerWidth:7,markerHeight:7,refX:6.7,refY:3.5,orient:'auto'})
    svg(marker,'path',{d:'M0 0L7 3.5L0 7Z',fill:color})
  }
  const world=svg(root,'g'),pins=new Map(),locations=new Map(),cardOffsets=new Map();let stamps=[],multi=new Set(),stampLayer=null,regionLayer=null,regions=[]
  let nodes=[],edges=[],byId=new Map(),focus,hover,scale=1,x=0,y=0,drag,pinch,manual=false
  let stableCamera=false,viewReady=false,lastViewport=null,placement=null,landmarkTargets=new Map();
  let semanticBand=0,exampleBand=false,semanticHover=null,semanticKeyboard=null,semanticPinned=null,semanticHitZones=[],hoverTimer=null,hoverCandidate='',semanticDrawing=false;
  const pointers=new Map()
  let densityMode=false,densityMatches=new Set();let lastPinTap,tier='map',autoEnabled=false,presentationSig=''
  const overview=svg(root,'g',{class:'overview-labels','pointer-events':'none'});const captions=svg(root,'g',{class:'captions','pointer-events':'none'});const semanticLayer=svg(root,'g',{class:'semantic-layer'});const regionTitles=svg(root,'g',{class:'region-titles'});const placementLayer=svg(root,'g',{class:'placement-layer','pointer-events':'none'})
  const density=atlasDensity(root,svg,captions);
  function remember(){for(const p of nodes)locations.set(p.id,{x:p.x,y:p.y})}
  function move(){
    lastViewport=size()
    world.setAttribute('transform','translate('+x+' '+y+') scale('+scale+')')
    placeCards();if(nodes.every(p=>Number.isFinite(p.x)))draw();drawOverview();annotate();drawPlacement()
  }
  const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
  let drawingSize=null
  const size=()=>drawingSize||[root.clientWidth,root.clientHeight]
  function camera(){const [w,h]=size();return {cx:(w/2-x)/scale,cy:(h/2-y)/scale,scale};}
  function applyCamera(c){const [w,h]=size();if(c&&Number.isFinite(c.cx)&&Number.isFinite(c.cy)&&Number.isFinite(c.scale)&&c.scale>=.025&&c.scale<=6){scale=c.scale;x=w/2-c.cx*scale;y=h/2-c.cy*scale;viewReady=true;manual=true;return true}return false}
  function keepOrFit(){if(stableCamera&&viewReady){manual=true;move()}else fit()}
  function drawPlacement(){
    placementLayer.replaceChildren();if(!placement)return;
    const [w,h]=size(),q=placement.point||{x:w/2,y:h/2},b=placement.plan.bounds;
    svg(placementLayer,'rect',{x:q.x,y:q.y,width:Math.max(28,b.w*scale),height:Math.max(28,b.h*scale),rx:10,class:'placement-ghost'});
    svg(placementLayer,'path',{d:'M'+(q.x-10)+' '+q.y+'h20M'+q.x+' '+(q.y-10)+'v20',class:'placement-cross'});
  }
  function cancelPlacement(){placement=null;placementLayer.replaceChildren();root.classList.remove('placing')}

  function fit(ids){
    const targets=Array.isArray(ids)?nodes.filter(p=>ids.includes(p.id)):nodes;
    if(!targets.length)return
    const [w,h]=size()
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
    for(const p of targets){
      const box=p.explicit&&!p.compact&&p.bounds?p.bounds:null;
      const pad=regions.length?42:stamps.some(s=>s.members.includes(p.id))?15:0;
      l=Math.min(l,p.x+(box?box.x:-24)-pad);r=Math.max(r,p.x+(box?box.x+box.w:p.compact?15:p.r+7+p.w*2+8)+pad);
      t=Math.min(t,p.y+(box?box.y:-28)-pad-(regions.length?45:0));b=Math.max(b,p.y+(box?box.y+box.h:30)+pad);
    }
    const topInset=stableCamera?112:76,bottomInset=stableCamera?45:58;
    scale=Math.max(.025,Math.min(1.45,(w-36)/(r-l),(h-topInset-bottomInset)/(b-t)))
    x=(w-(l+r)*scale)/2;y=(h-(t+b)*scale)/2+(topInset-bottomInset)/2
    viewReady=true;manual=stableCamera;move()
  }
  function zoom(factor,px=root.clientWidth/2,py=root.clientHeight/2){
    const s=clamp(scale*factor,.025,6)
    x=px-(px-x)*s/scale;y=py-(py-y)*s/scale;scale=s
    viewReady=true;manual=true;move();if(stableCamera)changed({camera:true})
  }
  function ensure(p){
    if(!p)return
    const [w,h]=size()
    const a=p.x*scale+x,b=p.y*scale+y
    if(a<45 || a>w-45 || b<80 || b>h-60){
      x=w/2-p.x*scale;y=h/2-p.y*scale;viewReady=true;move();if(stableCamera)changed({camera:true})
    }
  }
  // Compare a few deterministic drawings. Penalize crossings and links through
  // unrelated nodes, and keep isolated siblings near their own subject.
  function cost(width,height){
    let score=0
    const side=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
    const centers=new Map()
    for(const p of nodes)if(!p.ground){
      const group=centers.get(p.group)||{x:0,y:0,count:0}
      group.x+=p.x;group.y+=p.y;group.count++
      centers.set(p.group,group)
    }
    for(const p of nodes)if(!p.ground){
      const c=centers.get(p.group)
      score+=Math.hypot(p.x-c.x/c.count,p.y-c.y/c.count)*.08
      if(anchors.has(p.id))score+=Math.hypot(p.x-p.homeX,p.y-p.homeY)*.18
    }
    for(const [i,{a,b}] of edges.entries()){
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1
      score+=d*.05
      for(const p of nodes){
        if(p===a||p===b)continue
        const t=((p.x-a.x)*dx+(p.y-a.y)*dy)/(d*d)
        if(t>0&&t<1)score+=Math.max(0,32-Math.abs(side(a,b,p))/d)
      }
      for(let j=0;j<i;j++){
        const {a:c,b:e}=edges[j]
        if(side(a,b,c)*side(a,b,e)<0 && side(c,e,a)*side(c,e,b)<0)score+=65
      }
    }
    const span=k=>Math.max(...nodes.map(p=>p[k]))-Math.min(...nodes.map(p=>p[k]))
    return score+Math.max((span('x')+100)/Math.max(1,width),
      (span('y')+75)/Math.max(1,height-125))*120
  }
  // Large imported overviews need stable spacing without hundreds of
  // spring passes. Walk each connected component in breadth-first order,
  // folding alternate rows so consecutive nodes keep short connecting paths.
  // Existing layouts and pinned/partial projections keep their coordinates.
  function overviewLayout(width,height){
    const seen=new Set(),ordered=[];
    for(const start of nodes){
      if(seen.has(start))continue;
      const begin=ordered.length;
      seen.add(start);ordered.push(start);
      for(let i=begin;i<ordered.length;i++)for(const next of ordered[i].near){
        if(!seen.has(next)){seen.add(next);ordered.push(next)}
      }
    }
    const aspect=clamp(width/Math.max(1,height-145),.65,2.4);
    const columns=Math.max(1,Math.round(Math.sqrt(nodes.length*aspect*145/190)));
    const rows=Math.ceil(nodes.length/columns);
    ordered.forEach((p,i)=>{
      const row=Math.floor(i/columns),col=i%columns;
      p.x=((row%2?columns-1-col:col)-(columns-1)/2)*190;
      // Leave a caption lane between pairs of rows. Break long
      // collinear runs on branching graphs without jittering simple paths.
      p.y=(row-(rows-1)/2)*145+(row%2?-34:34);
      if(p.near.size>2){p.y+=20*Math.sin(i*2.4);p.x+=24*Math.cos(i*2.4)}
    });
  }
  function layout(){
    const [width,height]=size()
    if(densityMode&&nodes.length>120&&!pins.size&&!anchors.size&&!regions.length){
      overviewLayout(width,height);routeEdges();remember();fit();return
    }
    const tries=nodes.length>=6&&nodes.length<=65&&edges.length<=100&&!pins.size?4:1
    let best=Infinity,positions
    for(let i=0;i<tries;i++){
      simulate(i)
      if(tries===1)break
      const score=cost(width,height)
      if(score<best){
        best=score;positions=nodes.map(p=>[p.x,p.y])
      }
    }
    if(positions)nodes.forEach((p,i)=>{[p.x,p.y]=positions[i]})
    // On small maps swap crowded branches without moving the label boxes into one another.
    if(tries>1&&nodes.length<=30&&edges.length<45){
      const clearAt=(p,q)=>nodes.every(n=>n===p||n===q||
        Math.abs(n.x-q.x)>=p.w+n.w+6||Math.abs(n.y-q.y)>=(p.card||n.card?170:76))
      function swap(p,q){
        const x=p.x,y=p.y
        p.x=q.x;p.y=q.y;q.x=x;q.y=y
      }
      for(let pass=0;pass<2;pass++){
        for(const [i,p] of nodes.entries())for(let j=0;j<i;j++){
          const q=nodes[j]
          if(p.ground!==q.ground||!clearAt(p,q)||!clearAt(q,p))continue
          swap(p,q)
          const score=cost(width,height)
          if(score+1<best)best=score
          else swap(p,q)
        }
      }
    }
    routeEdges()
    remember();fit()
  }
  function simulate(seed){
    // Stable seeds by group, with separate starting points for each ground.
    const groups=[...new Set(nodes.filter(p=>!p.ground).map(p=>p.group))]
    if(seed>0)for(let i=groups.length-1;i>0;i--){
      const j=Math.floor(Math.abs(Math.sin(seed*23+i*51))*(i+1))%(i+1)
      const tmp=groups[i];groups[i]=groups[j];groups[j]=tmp
    }
    const [width,height]=size()
    const aspect=clamp(width/Math.max(1,height-90),.65,2.1)
    const unit=Math.sqrt(nodes.length)*55
    for(const [i,p] of nodes.entries()){
      const angle=(groups.indexOf(p.group)+.35)*Math.PI*2/Math.max(1,groups.length)+seed*1.47
      const d=p.ground || groups.length===1?0:unit*.79
      const jitter=unit*(d ? .33:.9)*Math.sqrt((i+1)/nodes.length)
      p.homeX=d*Math.cos(angle)*Math.sqrt(aspect)
      p.homeY=d*Math.sin(angle)/Math.sqrt(aspect)
      p.x=p.homeX+jitter*Math.sin(i*2.4+seed)*Math.sqrt(aspect)
      p.y=p.homeY+jitter*Math.cos(i*2.4+seed)/Math.sqrt(aspect)
      const anchor=anchors.get(p.id)
      if(anchor){
        p.x=p.homeX=anchor.x*1.4
        p.y=p.homeY=anchor.y*1.4
      }
      p.vx=p.vy=0
      if(pins.has(p.id))Object.assign(p,pins.get(p.id))
    }
    for(const p of nodes)if(p.ground && p.near.size && !pins.has(p.id)){
      p.x*=.35;p.y*=.35
      for(const n of p.near){p.x+=n.x/p.near.size;p.y+=n.y/p.near.size}
    }
    // A spatial grid bounds collision checks for large libraries.
    const portrait=aspect<.8
    const steps=nodes.length>160?95:185
    for(let pass=0;pass<steps;pass++){
      const heat=(1-pass/steps)**1.35
      for(const {a,b} of edges){
        const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1
        const f=(len-(a.ground||b.ground?104:142))/len*.063*heat
        a.vx+=dx*f;a.vy+=dy*f;b.vx-=dx*f;b.vy-=dy*f
      }
      const buckets=new Map()
      for(const p of nodes){
        p.vx-=p.x*(portrait ? .075:.009)*heat/aspect;p.vy-=p.y*(portrait ? .001:.009)*heat*aspect
        if(!p.ground&&groups.length>1&&nodes.length<=100){
          const k=(anchors.has(p.id) ? .057 : p.near.size ? .007:.022)*heat
          p.vx+=(p.homeX-p.x)*k;p.vy+=(p.homeY-p.y)*k
        }
        const cx=Math.floor(p.x/280),cy=Math.floor(p.y/280)
        for(let ix=cx-1;ix<=cx+1;ix++){
          const column=buckets.get(ix)
          if(!column)continue
          for(let iy=cy-1;iy<=cy+1;iy++){
            const bucket=column.get(iy)
            if(!bucket)continue
            for(const q of bucket){
              const dx=p.x-q.x,dy=p.y-q.y
              const len=Math.max(1,Math.hypot(dx,dy))
              const f=(Math.max(0,223-len)*.043-(p.group===q.group&&!p.ground?1.45:0))*heat/len
              let fx=dx*f,fy=dy*f
              const ox=p.w+q.w+10-Math.abs(dx),oy=(p.card||q.card?170:81)-Math.abs(dy)
              if(ox>0 && oy>0){
                const strength=pins.has(p.id)||pins.has(q.id) ? .66:.35
                if(ox<oy*1.35)fx+=(dx<0?-1:1)*ox*strength
                else fy+=(dy<0?-1:1)*oy*strength
              }
              p.vx+=fx;p.vy+=fy;q.vx-=fx;q.vy-=fy
            }
          }
        }
        if(!buckets.has(cx))buckets.set(cx,new Map())
        const column=buckets.get(cx)
        if(!column.has(cy))column.set(cy,[])
        column.get(cy).push(p)
      }
      for(const p of nodes)if(!pins.has(p.id)){
        p.x+=clamp(p.vx,-24,24);p.y+=clamp(p.vy,-24,24)
        p.vx*=.42;p.vy*=.42
      }
    }
  }
  function routeEdges(){
    // Curve a long link around unrelated dots. Keep the chosen bend during a drag.
    for(const e of edges){
      e.bend=e.base
      if(nodes.length>120)continue
      const {a,b}=e,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)
      if(d<90)continue
      let best=Infinity
      for(const offset of [0,40,-40,78,-78,118,-118]){
        const bend=e.base+offset
        let score=Math.abs(offset)*.075
        for(const p of nodes){
          if(p===a||p===b)continue
          const t=((p.x-a.x)*dx+(p.y-a.y)*dy)/(d*d)
          if(t<.04 || t>.96)continue
          const dist=Math.abs(((p.y-a.y)*dx-(p.x-a.x)*dy)/d-2*t*(1-t)*bend)
          score+=Math.max(0,p.r+13-dist)
        }
        if(score<best){best=score;e.bend=bend}
        if(best===0)break
      }
    }
  }
  function drawStamps(){
    if(!stampLayer)return;stampLayer.replaceChildren();
    for(const stamp of stamps){
      const ps=stamp.members.map(id=>byId.get(id)).filter(Boolean);
      if(ps.length<2)continue;
      const points=ps.flatMap(p=>{const b=p.explicit&&p.bounds?p.bounds:{x:-22,y:-22,w:44,h:44};const pad=13;return [[b.x-pad,b.y-pad],[b.x+b.w+pad,b.y-pad],[b.x+b.w+pad,b.y+b.h+pad],[b.x-pad,b.y+b.h+pad]].map(([x,y])=>[p.x+x,p.y+y])}).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
      const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
      const half=pts=>{let a=[];for(const p of pts){while(a.length>1&&cross(a.at(-2),a.at(-1),p)<=0)a.pop();a.push(p)}return a};
      const hull=half(points).slice(0,-1).concat(half([...points].reverse()).slice(0,-1));
      const active=stamp.members.some(id=>multi.has(id)||focus?.id===id);
      svg(stampLayer,'polygon',{points:hull.map(p=>p.join(',')).join(' '),class:'stamp-border'+(active?' stamp-selected':''),'data-stamp':stamp.id});
      const top=hull.reduce((a,b)=>a[1]<b[1]?a:b);
      svg(stampLayer,'text',{class:'stamp-name',x:top[0],y:top[1]-7},stamp.name+' · 布局');
    }
  }
  function setCard(p,mode){
    p.mode=mode;p.card=mode?p.preview:null;p.cardScale=1;
    p.cardBox=p.bounds?{x:p.bounds.x,y:p.bounds.y}:null;
    p.el.classList.toggle('expanded-node',!!mode);p.el.classList.toggle('auto-preview',mode==='auto');
    p.el.classList.toggle('requested',p.explicit);p.el.dataset.presentation=mode||'node';p.el.dataset.shelved='false';
    if(mode&&!p.cardEl)p.makeCard?.();
    if(!p.cardEl)return;
    if(!mode){p.cardEl.setAttribute('hidden','');return}
    p.cardEl.removeAttribute('hidden');p.cardEl.setAttribute('transform','translate('+p.bounds.x+' '+p.bounds.y+')');
    p.cardBadge.textContent=mode==='auto'?'预览':p.preview.status||'';
  }
  function rect(p,full=false){const b=(p.card||full&&p.explicit)&&p.bounds?p.bounds:{x:-p.r-5,y:-p.r-5,w:(p.r+5)*2,h:(p.r+5)*2};return {x:p.x+b.x,y:p.y+b.y,w:b.w,h:b.h};}
  function intersection(a,b){return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));}
  function placeCards(){
    if(root.style.visibility==='hidden'||!nodes.length||!nodes.every(p=>Number.isFinite(p.x)&&p.glyphEl))return;
    tier=scale<.63?'far':scale>1.82?'read':tier==='far'&&scale<.78?'far':tier==='read'&&scale>1.56?'read':'map';
    root.dataset.tier=tier;root.dataset.scale=scale.toFixed(3);
    const glyph=tier==='far'?clamp(.42/scale,1,2.8):clamp(1.25/scale,.18,1);
    root.style.setProperty('--glyph-scale',glyph);
    for(const p of nodes){
      p.glyphScale=p.compact?glyph*.64:glyph;p.glyphEl?.setAttribute('transform','scale('+p.glyphScale+')');
      const mode=tier==='far'||p.compact?null:p.explicit?'explicit':tier==='read'&&autoEnabled&&p===focus&&!p.noAuto?'auto':null;
      setCard(p,mode);
    }
    const cards=nodes.filter(p=>p.card),overlapIds=new Set();
    for(let i=0;i<cards.length;i++)for(let j=0;j<i;j++)if(intersection(rect(cards[i]),rect(cards[j]))>1){overlapIds.add(cards[i].id);overlapIds.add(cards[j].id);}
    for(const p of nodes)p.el.classList.toggle('overlap',overlapIds.has(p.id));
    // Selected content goes on top. No position shifting, no viewport-dependent hiding.
    if(!drag){for(const p of cards.filter(p=>p!==focus))if(p.el!==world.lastChild)world.append(p.el);if(focus?.card&&focus.el!==world.lastChild)world.append(focus.el)}
    const badge=document.getElementById('zoom-tier');if(badge){badge.textContent=({far:'远览',map:'地图',read:'阅读'}[tier])+' · '+Math.round(scale*100)+'%'+(overlapIds.size?' · '+overlapIds.size+' 重叠':'');badge.title='节点形态原位变化；重叠可手动拖动或选中后整理，不自动迁移内容';}
    root.dataset.overlaps=String(overlapIds.size);
    const sig=tier+'|'+(focus?.id||'')+'|'+(focus?.mode||'')+'|'+overlapIds.size;if(sig!==presentationSig){presentationSig=sig;presentation()}
  }
  function drawOverview(){
    overview.replaceChildren();if(densityMode||tier!=='far'||!nodes.length)return;
    const buckets=new Map();
    for(const p of nodes){const a=x+p.x*scale,b=y+p.y*scale;if(a<10||a>root.clientWidth-10||b<100||b>root.clientHeight-35)continue;
      if(!buckets.has(p.group))buckets.set(p.group,[]);buckets.get(p.group).push({a,b,color:p.color});}
    const occupied=[];
    for(const [name,ps] of [...buckets].sort((a,b)=>b[1].length-a[1].length)){
      const cx=ps.reduce((v,p)=>v+p.a,0)/ps.length,top=Math.min(...ps.map(p=>p.b)),bottom=Math.max(...ps.map(p=>p.b)),right=Math.max(...ps.map(p=>p.a)),left=Math.min(...ps.map(p=>p.a));
      const label=name+' · '+ps.length,ww=Array.from(label).reduce((v,c)=>v+(c.charCodeAt(0)>255?11:6),20),hh=19;
      const opts=[[cx-ww/2,top-25],[right+10,(top+bottom)/2-10],[cx-ww/2,bottom+9],[left-ww-10,(top+bottom)/2-10]];
      const pos=opts.find(([a,b])=>a>8&&a+ww<root.clientWidth-8&&b>94&&b+hh<root.clientHeight-36&&!occupied.some(r=>a<r.x+r.w&&a+ww>r.x&&b<r.y+r.h&&b+hh>r.y));
      if(!pos)continue;const [a,b]=pos;occupied.push({x:a,y:b,w:ww,h:hh});
      const labelG=svg(overview,'g',{class:'overview-label'});svg(labelG,'rect',{x:a,y:b,width:ww,height:hh,rx:6});
      svg(labelG,'circle',{cx:a+9,cy:b+hh/2,r:3,fill:ps[0].color});svg(labelG,'text',{x:a+15,y:b+13},label)
    }
  }
  // Range boundaries are world geometry. Titles are viewport labels; measure their
  // actual browser font metrics, and place them outside every visible boundary.
  function regionBox(r){
    const ps=r.members.map(id=>byId.get(id)).filter(p=>p&&Number.isFinite(p.x));if(!ps.length)return null;
    const boxes=ps.map(p=>{if(p.explicit&&!p.compact&&p.bounds)return rect(p,true);return {x:p.x-16,y:p.y-22,w:p.compact?32:Math.max(48,p.r+7+p.w*2+30),h:44}});
    const l=Math.min(...boxes.map(b=>b.x))-27,t=Math.min(...boxes.map(b=>b.y))-38,rr=Math.max(...boxes.map(b=>b.x+b.w))+27,bb=Math.max(...boxes.map(b=>b.y+b.h))+24;
    return {x:l,y:t,w:rr-l,h:bb-t,count:ps.length}
  }
  function drawRegions(){
    regionTitles.replaceChildren();root.dataset.hiddenRangeTitles='0';const notice=document.getElementById('hidden-range-labels');if(notice)notice.hidden=true;
    if(!regionLayer)return;regionLayer.replaceChildren();
    if(!regions.length)return;
    const frames=[];
    for(const r of regions){
      const b=regionBox(r);if(!b)continue;
      const g=svg(regionLayer,'g',{'class':'composition-region','data-region':r.id});
      svg(g,'rect',{class:'region-frame',x:b.x,y:b.y,width:b.w,height:b.h,rx:14});
      frames.push({r,b:{x:b.x*scale+x,y:b.y*scale+y,w:b.w*scale,h:b.h*scale},count:b.count});
    }
    const [vw,vh]=size(),viewport={x:8,y:placement?96:82,w:Math.max(0,vw-16),h:Math.max(0,vh-(placement?142:128))},visibleFrames=frames.filter(f=>intersection(f.b,{x:0,y:0,w:vw,h:vh})>0);
    const labels=[],leaders=[],gap=7,pad=3;
    const padded=(a,p=pad)=>({x:a.x-p,y:a.y-p,w:a.w+2*p,h:a.h+2*p});
    function connection(o,b){const a={x:clamp(o.x+o.w/2,b.x,b.x+b.w),y:clamp(o.y+o.h/2,b.y,b.y+b.h)},z={x:clamp(a.x,o.x,o.x+o.w),y:clamp(a.y,o.y,o.y+o.h)};return {a,z,d:Math.hypot(a.x-z.x,a.y-z.y)}}
    function crosses(seg,q){let lo=0,hi=1;for(const k of ['x','y']){const d=seg.z[k]-seg.a[k],min=q[k],max=min+(k==='x'?q.w:q.h);if(Math.abs(d)<1e-8){if(seg.a[k]<min||seg.a[k]>max)return false}else{const a=(min-seg.a[k])/d,b=(max-seg.a[k])/d;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return false}}return hi>=lo}

    let hidden=0;
    for(const {r,b,count} of visibleFrames){
      const full=r.name+' · '+count+' 项'+(r.compact?' · 概览':'');
      const h=24,header=svg(regionTitles,'g',{class:'region-handle','data-region-handle':r.id,role:'button','aria-label':'移动 '+r.name,tabindex:0,visibility:'hidden'});
      const bg=svg(header,'rect',{class:'region-tag',rx:6,height:h});
      const text=svg(header,'text',{x:9,y:16,'font-size':12},'⠿ '+full);
      const maxWidth=Math.min(310,viewport.w-12);
      let short=full;
      while(text.getComputedTextLength()+18>maxWidth&&short.length>5){short=short.slice(0,-1);text.textContent='⠿ '+short+'…'}
      const w=Math.ceil(text.getComputedTextLength()+18);
      svg(header,'title',{},full+'（悬停就地读；空格固定详览；拖动范围；点击或 Enter 聚焦放大）');
      bg.setAttribute('width',w);
      const cx=b.x+b.w/2,cy=b.y+b.h/2,clx=v=>clamp(v,viewport.x,viewport.x+viewport.w-w),cly=v=>clamp(v,viewport.y,viewport.y+viewport.h-h);
      const xs=[b.x+7,cx-w/2,b.x+b.w-w,b.x-w/2,b.x+b.w-w/2,b.x+36,b.x+72].map(clx);
      const ys=[b.y+6,cy-h/2,b.y+b.h-h,b.y+35,b.y+b.h-h/2].map(cly);
      const options=[];
      for(const a of xs)options.push({x:a,y:b.y-h-gap,w,h});
      for(const a of xs)options.push({x:a,y:b.y+b.h+gap,w,h})
      for(const a of ys){options.push({x:b.x+b.w+gap,y:a,w,h});options.push({x:b.x-w-gap,y:a,w,h})}
      // A dense row may require an extra label row. No label can cover a frame,
      // even if the user deliberately overlaps the regions themselves.
      for(let row=1;row<=4;row++)for(const a of xs){
        options.push({x:a,y:b.y-h-gap-row*(h+gap),w,h});options.push({x:a,y:b.y+b.h+gap+row*(h+gap),w,h});
      }
      const safe=o=>o.x>=viewport.x&&o.y>=viewport.y&&o.x+o.w<=viewport.x+viewport.w&&o.y+o.h<=viewport.y+viewport.h&&
        frames.every(f=>intersection(padded(o),f.b)<.1)&&labels.every(l=>intersection(padded(o),l)<.1)&&leaders.every(s=>!crosses(s,padded(o)))&&
        (()=>{const seg=connection(o,b);return seg.d<=14||(frames.every(f=>f.r.id===r.id||!crosses(seg,padded(f.b,1)))&&labels.every(l=>!crosses(seg,padded(l,1))))})();
      let pos=options.find(safe);
      if(!pos){
        // A region larger than the viewport can have no visible outer margin.
        // Use an empty interior only when it doesn't cover any object, border,
        // other range or title. Otherwise its full name remains in the sidebar.
        const ownInside=o=>o.x>b.x+gap&&o.y>b.y+gap&&o.x+o.w<b.x+b.w-gap&&o.y+o.h<b.y+b.h-gap;
        const obstacles=nodes.map(p=>{const q=p.card&&p.bounds?rect(p):{x:p.x-15,y:p.y-16,w:p.compact?30:p.r+7+p.w*2+22,h:32};return {x:q.x*scale+x,y:q.y*scale+y,w:q.w*scale,h:q.h*scale}});
        const interior=[{x:clx(b.x+12),y:cly(b.y+12),w,h},{x:clx(b.x+12),y:viewport.y+8,w,h},{x:clx(cx-w/2),y:viewport.y+8,w,h},{x:clx(b.x+b.w-w-12),y:cly(b.y+12),w,h}];
        pos=interior.find(o=>ownInside(o)&&o.x>=viewport.x&&o.y>=viewport.y&&o.x+o.w<=viewport.x+viewport.w&&o.y+o.h<=viewport.y+viewport.h&&frames.every(f=>f.r.id===r.id||intersection(padded(o),f.b)<.1)&&labels.every(l=>intersection(padded(o),l)<.1)&&obstacles.every(q=>intersection(padded(o),q)<.1));
      }
      if(!pos){header.remove();hidden++;continue}
      const seg=connection(pos,b);if(seg.d>14){leaders.push(seg);const leader=svg(regionTitles,'path',{class:'region-title-leader','data-region-leader':r.id,d:'M'+seg.a.x+' '+seg.a.y+' L'+seg.z.x+' '+seg.z.y});regionTitles.insertBefore(leader,header)}
      labels.push(pos);header.setAttribute('transform','translate('+pos.x+' '+pos.y+')');header.removeAttribute('visibility');
      header.onkeydown=e=>{if(e.key===' '&&stableCamera){e.preventDefault();pinSemantic({rid:r.id,theme:null});return}if(e.key==='Enter'||e.key===' '){e.preventDefault();fit(r.members);changed({camera:true})}};
    }
    root.dataset.hiddenRangeTitles=String(hidden);if(notice&&hidden){notice.textContent='· '+hidden+' 个标题已避让';notice.title='空间不足时保留原节点，范围完整名称可在探索面板查看';notice.hidden=false}
  }
  // Semantic focus is an ephemeral reading state, not an edit or a camera command.
  const focusKey=f=>f?f.rid+'|'+(f.theme||''):'';
  function validFocus(f){return !!f&&regions.some(r=>r.id===f.rid&&(!f.theme||r.semantic?.themes.some(t=>t.key===f.theme)))}
  function currentSemanticFocus(){return [semanticHover,semanticKeyboard,semanticPinned].find(validFocus)||null}
  function redrawSemantic(){if(!semanticDrawing){drawSemantic();annotate()}}
  function setReadingFocus(slot,f){const old=focusKey(currentSemanticFocus());if(slot==='hover')semanticHover=f;else if(slot==='keyboard')semanticKeyboard=f;else semanticPinned=f;if(old!==focusKey(currentSemanticFocus()))redrawSemantic()}
  function clearSemanticFocus(redraw=true){const had=!!currentSemanticFocus();clearTimeout(hoverTimer);hoverCandidate='';semanticHover=semanticKeyboard=semanticPinned=null;if(had&&redraw)redrawSemantic();return had}
  function pinSemantic(f){if(!validFocus(f))return;clearTimeout(hoverTimer);hoverCandidate='';semanticHover=semanticKeyboard=null;semanticPinned=focusKey(semanticPinned)===focusKey(f)?null:f;redrawSemantic()}
  function targetFocus(el){
    const tag=el?.closest?.('[data-landmark]'),spec=tag&&landmarkTargets.get(tag.dataset.landmark);
    if(spec){
      if(spec.type==='theme')return {rid:spec.f.r.id,theme:spec.key};
      if(spec.type==='region')return {rid:spec.f.r.id,theme:null};
      const cur=currentSemanticFocus();if(cur?.rid===spec.f.r.id&&(!cur.theme||spec.focused))return cur;
      return null;
    }
    const range=el?.closest?.('[data-region-handle]');return range&&semanticHitZones.some(z=>z.rid===range.dataset.regionHandle)?{rid:range.dataset.regionHandle,theme:null}:null
  }
  function focusAt(clientX,clientY){const b=root.getBoundingClientRect(),a={x:clientX-b.left,y:clientY-b.top};
    const hit=semanticHitZones.filter(z=>a.x>=z.b.x&&a.x<=z.b.x+z.b.w&&a.y>=z.b.y&&a.y<=z.b.y+z.b.h).sort((a,b)=>Number(!!b.theme)-Number(!!a.theme)||a.b.w*a.b.h-b.b.w*b.b.h)[0];
    return hit?{rid:hit.rid,theme:hit.theme}:null
  }
  function trackSemanticHover(e){
    if(!stableCamera||semanticDrawing||placement||drag||pointers.size||e.pointerType==='touch')return;
    let wanted=targetFocus(e.target);
    if(!wanted&&semanticHover){const hit=focusAt(e.clientX,e.clientY);if(hit?.rid===semanticHover.rid&&(!semanticHover.theme||hit.theme===semanticHover.theme))wanted=semanticHover}
    const key=focusKey(wanted);
    if(key===focusKey(semanticHover)){if(hoverCandidate!==key)clearTimeout(hoverTimer);hoverCandidate=key;return}
    if(hoverCandidate===key)return;hoverCandidate=key;clearTimeout(hoverTimer);
    hoverTimer=setTimeout(()=>{if(hoverCandidate===key&&!drag&&!placement)setReadingFocus('hover',wanted)},wanted?150:230);
  }
  root.addEventListener('pointerleave',()=>{clearTimeout(hoverTimer);hoverCandidate='';setReadingFocus('hover',null)});
  let keyboardMode=false;
  document.addEventListener('keydown',()=>keyboardMode=true,true);
  document.addEventListener('pointerdown',()=>keyboardMode=false,true);
  root.addEventListener('focusin',e=>{if(!semanticDrawing&&(keyboardMode||e.target.matches(':focus-visible'))){const f=targetFocus(e.target);setReadingFocus('keyboard',f)}});
  root.addEventListener('focusout',()=>{if(!semanticDrawing)setTimeout(()=>{if(!root.contains(document.activeElement))setReadingFocus('keyboard',null)},0)});
  function disclosure(){
    const thresholds=[.34,.63,2.10],h=[.025,.025,.05];
    while(semanticBand<thresholds.length&&scale>=thresholds[semanticBand]+(semanticBand===0?0:h[semanticBand]))semanticBand++;
    while(semanticBand>0&&scale<thresholds[semanticBand-1]-h[semanticBand-1])semanticBand--;
    if(scale>=.84)exampleBand=true;else if(scale<.79)exampleBand=false;
    return semanticBand
  }
  // This is a semantic presentation projection, not additional graph topology.
  // All anchors are existing objects or the actual centroid of a declared facet.
  function drawSemantic(){
    if(semanticDrawing)return;semanticDrawing=true;const activeKey=document.activeElement?.closest?.('[data-landmark]')?.dataset.landmark;try{
    semanticLayer.replaceChildren();landmarkTargets.clear();semanticHitZones=[];root.dataset.semanticFocus='';root.dataset.semanticLabels='0';root.dataset.semanticHidden='0';const semanticLegend=document.getElementById('semantic-legend');if(semanticLegend){semanticLegend.hidden=true;semanticLegend.textContent=''}
    for(const p of nodes){p.el?.classList.remove('semantic-muted','semantic-hub','reading-dim','reading-active')}
    for(const edge of edges)edge.el?.classList.remove('reading-dim-edge','reading-cross-edge');
    if(!stableCamera||!regions.length||!nodes.length)return;
    const [vw,vh]=size(),viewport={x:8,y:placement?96:82,w:vw-16,h:vh-(placement?142:128)},rootRect=root.getBoundingClientRect();
    const frames=regions.map(r=>{const q=regionBox(r);return q?{r,b:{x:q.x*scale+x,y:q.y*scale+y,w:q.w*scale,h:q.h*scale}}:null}).filter(Boolean);
    const active=frames.filter(f=>(f.r.compact||tier==='far')&&f.r.semantic&&intersection(f.b,viewport)>0);
    if(!active.length)return;
    const band=disclosure(),peek=currentSemanticFocus(),focusedFrame=active.find(f=>f.r.id===peek?.rid),reading=focusedFrame?peek:null;root.dataset.semanticBand=String(band);root.dataset.semanticFocus=focusKey(reading);
    const activeIds=new Set(active.flatMap(f=>f.r.members));
    for(const id of activeIds){const p=byId.get(id);if(p&&!p.card)p.el?.classList.add('semantic-muted')}
    const readingMembers=new Set(reading?(reading.theme?focusedFrame.r.semantic.themes.find(t=>t.key===reading.theme)?.members||[]:focusedFrame.r.members):[]);
    if(reading){for(const id of activeIds){const p=byId.get(id);if(p&&!p.card)p.el?.classList.add(readingMembers.has(id)?'reading-active':'reading-dim')}for(const edge of edges){if(!activeIds.has(edge.a.id)&&!activeIds.has(edge.b.id))continue;const a=readingMembers.has(edge.a.id),b=readingMembers.has(edge.b.id);if(!a&&!b)edge.el.classList.add('reading-dim-edge');else if(a!==b)edge.el.classList.add('reading-cross-edge')}}
    const screenPoint=p=>({x:p.x*scale+x,y:p.y*scale+y});
    const boxOf=ids=>{const ps=ids.map(id=>byId.get(id)).filter(p=>p&&Number.isFinite(p.x)).map(screenPoint);if(!ps.length)return null;const a=Math.min(...ps.map(p=>p.x)),b=Math.min(...ps.map(p=>p.y)),c=Math.max(...ps.map(p=>p.x)),d=Math.max(...ps.map(p=>p.y));return {x:a-6,y:b-6,w:c-a+12,h:d-b+12}};
    const center=b=>({x:b.x+b.w/2,y:b.y+b.h/2});
    const elBox=el=>{const b=el.getBoundingClientRect();return{x:b.x-rootRect.left,y:b.y-rootRect.top,w:b.width,h:b.height}};
    const occupied=[...regionTitles.querySelectorAll('.region-tag')].map(elBox);
    // Preserve the mixed-scale detailed objects, including their real content cards.
    for(const p of nodes){
      if(!p.el)continue;
      if(p.card&&p.cardEl)occupied.push(elBox(p.cardEl));
      else if(!activeIds.has(p.id)&&p.nameEl&&getComputedStyle(p.nameEl).display!=='none')occupied.push(elBox(p.nameEl));
    }
    const pad=(p,n=3)=>({x:p.x-n,y:p.y-n,w:p.w+2*n,h:p.h+2*n});
    const fits=(p,f,strict=true)=>p.x>=viewport.x&&p.y>=viewport.y&&p.x+p.w<=viewport.x+viewport.w&&p.y+p.h<=viewport.y+viewport.h&&
      (!strict||p.x>=f.b.x+2&&p.y>=f.b.y+2&&p.x+p.w<=f.b.x+f.b.w-2&&p.y+p.h<=f.b.y+f.b.h-2)&&
      !occupied.some(q=>intersection(pad(p,2),q)>.1)&&!frames.some(g=>g.r.id!==f.r.id&&intersection(pad(p,2),g.b)>.1);
    const zoneLayer=svg(semanticLayer,'g',{class:'semantic-zones','pointer-events':'none'}),guideLayer=svg(semanticLayer,'g',{class:'semantic-guides','pointer-events':'none'}),labelLayer=svg(semanticLayer,'g',{class:'semantic-labels'});
    const specs=[];
    for(const f of active){
      const {r,b}=f,sem=r.semantic,color=byId.get(r.members[0])?.color||'#6c758c',inFocus=reading?.rid===r.id,themeMatch=reading?.theme,dim=!!reading&&!inFocus;
      semanticHitZones.push({rid:r.id,theme:null,b});
      const zoneBoxes=(sem.materials.length===0&&sem.themes.length<2?[]:sem.themes).map(t=>({t,box:boxOf(t.members)})).filter(t=>t.box);
      const area=b.w*b.h,perSource=area/Math.max(1,sem.materials.length);
      const detailed=b.w>=300&&b.h>=250&&perSource>=7500,medium=b.w>=170&&b.h>=150&&perSource>=2300,deepCompact=r.compact&&band>=3;
      // Material themes are classified only when the fixture explicitly declared them.
      // A group may be spatially scattered after user edits; omit the contour then.
      for(const z of zoneBoxes){if(zoneBoxes.some(other=>other!==z&&intersection(z.box,other.box)>1))continue;
        const q=z.box,focused=inFocus&&(!themeMatch||themeMatch===z.t.key);semanticHitZones.push({rid:r.id,theme:z.t.key,b:q});if(q.w>15&&q.h>12)svg(zoneLayer,'rect',{x:q.x,y:q.y,width:q.w,height:q.h,rx:7,class:'semantic-zone'+(reading?(focused?' zone-focused':' zone-muted'):''),'data-theme-zone':z.t.key,'data-zone-region':r.id,style:'--landmark-tone:'+color});
      }
      const existingTitle=[...regionTitles.querySelectorAll('.region-handle')].some(el=>el.dataset.regionHandle===r.id);
      if(!existingTitle&&b.w>=55&&b.h>=24){const name=r.name.replace(/ · (整体|选编)$/,'');specs.push({f,color,type:'region',label:name,full:r.name+' · '+sem.counts.objects+' 项',anchor:{x:b.x+b.w/2,y:b.y+7},members:r.members,macro:!medium,priority:0,focused:inFocus,dim})}
      for(const z of zoneBoxes){
        const q=z.box,short=z.t.label,full=short+' · '+z.t.materialCount+' 材料 · '+z.t.questionCount+' 问（登记的合成分类）';
        const text=band>=1&&medium?short+' '+z.t.materialCount+'材':short;
        specs.push({f,color,type:'theme',label:text,short,full,anchor:center(q),zone:q,members:z.t.members,macro:!medium,priority:1,key:z.t.key,focused:inFocus&&(!themeMatch||themeMatch===z.t.key),dim:!!reading&&(!inFocus||!!themeMatch&&themeMatch!==z.t.key)});
      }
      // Distance, not just vacant pixels, controls the amount of information.
      // A reading focus may disclose lower tiers locally without camera movement.
      let ms=sem.materials;
      if(reading){
        if(!inFocus)ms=[];
        else if(themeMatch)ms=ms.filter(m=>readingMembers.has(m.id));
      }else if(band===0)ms=sem.localImport&&!zoneBoxes.length?ms.slice(0,1):[];
      else if(band===1||!detailed){
        if(!medium)ms=[];
        else if(zoneBoxes.length){const picked=new Set();ms=ms.filter(m=>{const k=m.group||m.id;if(picked.has(k))return false;picked.add(k);return true})}
        else ms=ms.slice(0,3);
      }
      const sampleThemes=new Set();for(const m of ms){const p=byId.get(m.id);if(!p)continue;const full=m.title+' · '+m.questionCount+' 个实际已录来源问法'+(m.representative?'；例问：'+m.representative.title:'');
        const a=screenPoint(p),focused=!!inFocus;specs.push({f,color,type:'source',label:m.label,full,anchor:a,node:m.id,priority:2,key:m.id,focused,dim:false});
        p.el.classList.add('semantic-hub');p.el.classList.remove('semantic-muted');
        if(!deepCompact&&(focused||(!reading&&band>=2&&exampleBand&&detailed&&perSource>18000))&&m.representative&&!sampleThemes.has(m.group||m.id)){sampleThemes.add(m.group||m.id);const rp=byId.get(m.representative.id);if(rp)specs.push({f,color,type:'question',label:m.representative.title,full:(sem.localImport?'原快照相关问法：':'合成示例问：')+m.representative.title,anchor:screenPoint(rp),node:rp.id,priority:focused?2.5:4,key:rp.id,focused})}
      }
      // Zooming into a compressed area reveals actual individual record names
      // as space becomes available. It does not silently decompress its geometry.
      if(deepCompact&&(!reading||inFocus)){for(const id of r.members){const p=byId.get(id);if(!p||p.objKind==='material'||p.card||reading&&themeMatch&&!readingMembers.has(id))continue;const q=screenPoint(p);if(q.x<0||q.x>vw||q.y<74||q.y>vh-36)continue;
        specs.push({f,color,type:p.objKind==='question'?'question':'record',label:p.preview?.title||p.title,full:p.description,anchor:q,node:p.id,priority:3,key:p.id,focused:inFocus});
        p.el.classList.add('semantic-hub');p.el.classList.remove('semantic-muted');
      }}
      if(sem.representative&&(sem.localImport&&!zoneBoxes.length||!sem.materials.length&&(!zoneBoxes.length||r.members.length<8)||r.members.length<=5)){
        const q=sem.representative,p=byId.get(q.id);if(p){const text=q.label||q.title;
          specs.push({f,color,type:'question',label:text,full:(q.degree?'范围内关系较多的记录（'+q.degree+' 条非来源记录关系）：':'记录摘名：')+q.title,anchor:screenPoint(p),node:q.id,priority:1.5,key:q.id,focused:inFocus,dim});
          p.el.classList.add('semantic-hub');p.el.classList.remove('semantic-muted');
        }
      }
    }
    specs.sort((a,b)=>a.priority-b.priority);
    let hidden=0,drawn=0;const labeledNodes=new Set();
    for(const spec of specs){if(spec.node&&labeledNodes.has(spec.node))continue;
      const {f,color,type,anchor}=spec;if(anchor.x<-30||anchor.x>vw+30||anchor.y<-30||anchor.y>vh+30)continue;
      const tiny=spec.macro&&(f.b.w<106||f.b.h<110);let h=tiny?15:spec.macro?17:type==='theme'||type==='region'?22:18;
      const font=type==='region'?(tiny?11:spec.macro?11.5:14):type==='theme'?(tiny?10.5:spec.macro?11.5:13):type==='source'?(spec.focused?12:10.8):spec.focused?11.5:10.8;
      const cls='semantic-landmark landmark-'+type+(spec.focused?' landmark-focused':'')+(spec.dim?' landmark-dim':'')+(spec.macro?' landmark-macro':'');
      const g=svg(labelLayer,'g',{class:cls,'data-landmark':f.r.id+'|'+type+'|'+(spec.key||spec.label),'data-region-id':f.r.id,'data-landmark-kind':type,'data-semantic-label':spec.short||spec.label,role:'button',tabindex:0,visibility:'hidden',style:'--landmark-tone:'+color});
      const rectEl=svg(g,'rect',{class:'landmark-bg',rx:3,height:h});
      const prefix=type==='source'?'▱ ':type==='question'?'问 ':type==='record'?'录 ':'';
      const label=svg(g,'text',{x:5,y:tiny?11:spec.macro?12:type==='theme'||type==='region'?15:13,'font-size':font},prefix+spec.label);
      const max=type==='question'||type==='record'?(spec.focused?210:155):type==='source'?(spec.focused?150:Math.min(140,Math.max(55,f.b.w-9))):Math.min(155,Math.max(55,f.b.w-9));
      let short=spec.label,width=0;
      if(spec.focused&&(type==='question'||type==='record')&&label.getComputedTextLength()+10>max){
        // Focus annotations can wrap to two measured lines, preserving a full
        // readable exemplar instead of showing a row of identical ellipses.
        const lines=[];let line=prefix;
        for(const c of spec.label){label.textContent=line+c;if(label.getComputedTextLength()+10>max&&line.trim()){lines.push(line);line=c}else line+=c}
        if(line)lines.push(line);if(lines.length>2){lines.length=2;lines[1]=lines[1].slice(0,-1)+'…'}
        if(lines.length>1){label.replaceChildren();h=32;rectEl.setAttribute('height',h);for(const [i,t] of lines.entries()){const ts=svg(label,'tspan',{x:5,y:12+i*14},t);width=Math.max(width,ts.getComputedTextLength())}}
      }
      if(!width){label.textContent=prefix+short;while(label.getComputedTextLength()+10>max&&short.length>3){short=short.slice(0,-1);label.textContent=prefix+short+'…'}width=label.getComputedTextLength()}
      const w=Math.ceil(width+10);rectEl.setAttribute('width',w);
      svg(g,'title',{},spec.full+(type==='theme'||type==='region'?'；悬停／空格就地详览；点击名称／Enter 聚焦放大':spec.node?'；点击打开该登记对象':''));
      const a=anchor.x,b=anchor.y,z=spec.zone,options=[];
      const push=(x0,y0)=>options.push({x:x0,y:y0,w,h});
      if(type==='region')push(f.b.x+4,f.b.y+3);
      if(type==='theme'&&z){if(spec.macro){const tx=clamp(a-w/2,f.b.x+3,f.b.x+f.b.w-w-3),ty=clamp(b-h/2,f.b.y+3,f.b.y+f.b.h-h-3);for(const dy of [0,-8,8,-16,16]){push(tx,clamp(ty+dy,f.b.y+3,f.b.y+f.b.h-h-3));push(f.b.x+f.b.w-w-3,clamp(ty+dy,f.b.y+3,f.b.y+f.b.h-h-3));}}push(a-w/2,z.y-h-3);push(a-w/2,z.y+1);push(a-w/2,b-h/2);push(z.x+2,b-h/2);push(a-w/2,z.y+z.h+3)}
      if(type==='source'||type==='question'||type==='record'){push(a-w/2,b-h-9);push(a-w/2,b+7);push(a+7,b-h/2);push(a-w-7,b-h/2);push(a-w/2,b-h/2)}
      for(const oy of [0,-22,22,-42,42])for(const ox of [0,-24,24,-48,48])push(a-w/2+ox,b-h/2+oy);
      let pos=null;if(type==='region'&&tiny){const b=f.b,external=[{x:b.x+2,y:b.y-h-4,w,h},{x:b.x+b.w+5,y:b.y+3,w,h},{x:b.x-w-5,y:b.y+3,w,h},{x:b.x+2,y:b.y+b.h+5,w,h}];pos=external.find(p=>fits(p,f,false))||null}
      if(!pos)pos=options.find(p=>fits(p,f,true));
      // For a tiny isolated question allow an adjacent label only if it covers
      // no other range, existing visible label, or normal content card.
      if(!pos&&(type==='question'||type==='record'||type==='region'||spec.focused))pos=options.find(p=>fits(p,f,false));
      if(!pos&&spec.focused&&spec.node){const more=[];for(const oy of [-120,-90,-60,-35,0,35,60,90,120])for(const ox of [-150,-110,-70,-35,0,35,70,110,150])more.push({x:a-w/2+ox,y:b-h/2+oy,w,h,dist:Math.hypot(ox,oy)});more.sort((a,b)=>a.dist-b.dist);pos=more.find(p=>fits(p,f,false))}
      if(!pos){g.remove();hidden++;continue}
      occupied.push(pos);if(spec.node)labeledNodes.add(spec.node);g.setAttribute('transform','translate('+pos.x+' '+pos.y+')');g.removeAttribute('visibility');drawn++;
      const key=g.dataset.landmark;landmarkTargets.set(key,spec);if(spec.node)g.dataset.anchorId=spec.node;
      g.onkeydown=e=>{if(e.key===' '&&!spec.node){e.preventDefault();pinSemantic({rid:f.r.id,theme:spec.type==='theme'?spec.key:null});return}if(e.key==='Enter'||e.key===' '){e.preventDefault();activateLandmark(key)}};
      // A short dotted callout is explicitly a label tether, not a knowledge edge.
      const end={x:clamp(a,pos.x,pos.x+w),y:clamp(b,pos.y,pos.y+h)};
      if(Math.hypot(end.x-a,end.y-b)>13&&type!=='region')svg(guideLayer,'path',{class:'semantic-tether',d:'M'+a+' '+b+'L'+end.x+' '+end.y,style:'--landmark-tone:'+color});
    }
    root.dataset.semanticLabels=String(drawn);root.dataset.semanticHidden=String(hidden);if(semanticLegend&&drawn){const f=reading&&focusedFrame;semanticLegend.textContent=f?(f.r.semantic.localImport?'· 本地来源详览：':'· 合成分类详览：')+(reading.theme?f.r.semantic.themes.find(t=>t.key===reading.theme)?.label:f.r.name)+' · Esc 清除':(active.some(f=>f.r.semantic.localImport)?'· 本地来源 / 合成分类分列 · 悬停详览':'· 合成分类 · 悬停 / 空格或点色块详览');semanticLegend.hidden=false}
    }finally{if(activeKey){const next=[...semanticLayer.querySelectorAll('[data-landmark]')].find(el=>el.dataset.landmark===activeKey);if(next&&document.activeElement!==next)next.focus({preventScroll:true})}semanticDrawing=false}
  }
  function activateLandmark(key){const spec=landmarkTargets.get(key);if(!spec)return;if(spec.node){const f=currentSemanticFocus();if(f?.rid===spec.f.r.id){semanticPinned=f;semanticHover=semanticKeyboard=null}choose(spec.node,{action:'read'});return}if(spec.members?.length){fit(spec.members);changed({camera:true})}}
  function draw(){
    positionExtras();
    drawRegions();for(const p of nodes)p.el.setAttribute('transform','translate('+p.x+' '+p.y+')');drawStamps()
    for(const edge of edges){
      const {a,b,el,bend}=edge
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1
      const ux=dx/d,uy=dy/d
      const cx=(a.x+b.x)/2-uy*bend,cy=(a.y+b.y)/2+ux*bend
      function end(p,pad){
        const ux=cx-p.x,uy=cy-p.y,len=Math.hypot(ux,uy)||1;
        const d=p.card&&p.bounds?Math.min((p.bounds.w/2+pad)/(Math.abs(ux)||.0001),(p.bounds.h/2+pad)/(Math.abs(uy)||.0001)):(p.r+pad)*(p.glyphScale||1)/len;
        return {x:p.x+ux*d,y:p.y+uy*d}
      }
      const start=end(a,2),finish=end(b,5)
      // The midpoint must lie between the clipped ends. Very close nodes
      // can turn even a zero-bend quadratic back on itself.
      edge.line=!bend&&(start.x-cx)*(finish.x-cx)+(start.y-cy)*(finish.y-cy)<=0?{start,finish}:null
      el.setAttribute('d','M'+start.x+' '+start.y+' Q'+cx+' '+cy+' '+finish.x+' '+finish.y)
    }
    drawSemantic();if(densityMode&&drag?.moved)annotate();
  }
  // Label the selected links in screen coordinates. Prefer a gap to covering a title.
  // Layout, selection, the search overlay and host camera restoration can all
  // request labels during a single synchronous render. Measure the final view once.
  let batching=0,labelsPending=false;
  function batch(fn){
    batching++;
    try{return fn()}finally{
      batching--;
      if(!batching&&labelsPending){labelsPending=false;annotate()}
    }
  }
  function annotate(){
    if(batching){labelsPending=true;return}
    if(densityMode){density.draw({nodes,edges,hot:hover||focus,selected:focus,route,hover,scale,x,y,tier,matches:densityMatches});return}
    captions.replaceChildren()
    const hot=hover||focus
    if(!hot||nodes.length>150)return
    const [w,h]=size()
    const boxes=nodes.map(p=>p.card&&p.bounds?[x+p.x*scale,y+p.y*scale,p.bounds.w/2*scale,p.bounds.h/2*scale]:[x+(p.x+(p.r+7+p.w)*(p.glyphScale||1))*scale,y+p.y*scale,p.w*(p.glyphScale||1)*scale,15*(p.glyphScale||1)*scale]);
    const base=root.getBoundingClientRect();for(const el of [...regionTitles.querySelectorAll('.region-tag'),...semanticLayer.querySelectorAll('.landmark-bg')]){const r=el.getBoundingClientRect();boxes.push([r.left-base.left+r.width/2,r.top-base.top+r.height/2,r.width/2,r.height/2])}
    for(const e of edges){
      const onPath=route&&!hover&&Math.abs(route.get(e.a)-route.get(e.b))===1
      if(e.kind.endsWith('_hint'))continue
      if((!onPath && hot!==e.a && hot!==e.b) || e.kind==='uses')continue
      if(route&&!hover&&!onPath)continue
      const radius=Array.from(e.name).reduce((s,c)=>s+(c.charCodeAt(0)>255?6:3.6),6)
      const len=e.el.getTotalLength()
      for(const frac of [.52,.38,.66,.25,.78]){
        const pos=e.el.getPointAtLength(len*frac)
        const u=pos.x*scale+x,v=pos.y*scale+y
        if(u<radius||u>w-radius||v<70||v>h-50||
          boxes.some(([a,b,rx,ry])=>Math.abs(a-u)<rx+radius&&Math.abs(b-v)<ry+11))continue
        boxes.push([u,v,radius,11])
        svg(captions,'rect',{x:u-radius,y:v-10,width:2*radius,height:20,rx:6})
        svg(captions,'text',{x:u,y:v+4,'text-anchor':'middle'},e.name)
        break
      }
    }
  }
  let route
  function trace(start,finish){
    const first=byId.get(start),last=byId.get(finish)
    route=null
    if(!first||!last||first===last){highlight();return []}
    // Walk links in either direction, keeping the original arrows in the drawing.
    const prev=new Map([[first,null]])
    for(const p of prev.keys()){
      if(p===last)break
      for(const n of p.near)if(!prev.has(n))prev.set(n,p)
    }
    const path=[]
    if(prev.has(last)){
      for(let p=last;p;p=prev.get(p))path.unshift(p)
      route=new Map(path.map((p,i)=>[p,i]))
    }
    highlight()
    return path.map(p=>p.id)
  }
  function highlight(){
    const hot=hover||focus
    for(const p of nodes){
      const tracing=route&&!hover
      p.el.classList.toggle('active',tracing?route.has(p):p===focus||p===hover)
      p.el.classList.toggle('fade',tracing?!route.has(p):!!hot && p!==hot && !hot.near.has(p))
      const pinned=pins.has(p.id),stamped=stamps.some(s=>s.members.includes(p.id));
      if(pinned&&!p.pinMark)p.pinMark=svg(p.glyphEl,'circle',{cx:p.r+3,cy:-p.r-1,r:3.6,class:'pin'});
      if(stamped&&!p.stampMark)p.stampMark=svg(p.glyphEl,'rect',{x:p.r+1,y:-p.r-4,width:6,height:6,rx:1,class:'stamp-mark'});
      p.el.classList.toggle('pinned',pinned);p.el.classList.toggle('multi-selected',multi.has(p.id));p.el.classList.toggle('stamped',stamped)
      p.el.setAttribute('aria-pressed',p===focus)
    }
    for(const e of edges){
      const active=route&&!hover?Math.abs(route.get(e.a)-route.get(e.b))===1:hot===e.a||hot===e.b
      e.el.classList.toggle('lit',active)
      e.el.classList.toggle('fade',!!hot&&!active)
      if(!e.kind.endsWith('_hint')&&(!(e.a.compact&&e.b.compact)||active))e.el.setAttribute('marker-end','url(#end'+(active?1:e.kind==='uses'?2:0)+')');else e.el.removeAttribute('marker-end')
    }
    drawStamps();annotate()
  }
  function tooltip(e,text){
    tip.textContent=text;tip.hidden=false
    const box=root.getBoundingClientRect()
    tip.style.left=clamp(e.clientX-box.left+15,5,box.width-tip.offsetWidth-6)+'px'
    tip.style.top=clamp(e.clientY-box.top+15,4,box.height-tip.offsetHeight-6)+'px'
  }
  function clear(){tip.hidden=true;hover=null;highlight()}
  let anchors=new Map()
  function show(items,links,selected,options){
    // Measure the viewport before inserting the SVG tree. Layout, fit and
    // camera placement use the same size until this synchronous draw ends.
    drawingSize=size()
    try{return drawGraph(items,links,selected,options)}
    finally{drawingSize=null}
  }
  function drawGraph(items,links,selected,{keep=true,dense=false}={}){
    if(densityMode&&!dense)density.clear();densityMode=dense;root.dataset.density=dense?'classic':'';
    remember();const oldMap=new Map(nodes.map(p=>[p.id,p]));const same=items.length===nodes.length&&items.every(p=>oldMap.has(p.id));
    clearTimeout(lastPinTap?.timer);lastPinTap=null
    route=null;world.replaceChildren();regionLayer=svg(world,'g',{class:'regions'});stampLayer=svg(world,'g',{class:'stamps','pointer-events':'none'})
    if(!items.some(n=>n.ground))anchors.clear()
    else if(!nodes.some(n=>n.ground))anchors=new Map(nodes.map(p=>[p.id,{x:p.x,y:p.y}]))
    nodes=items.map(n=>({...n,explicit:!!n.card,preview:n.preview||n.card,card:null,near:new Set(),cardBox:oldMap.get(n.id)?.cardBox||null,densityPlacement:oldMap.get(n.id)?.densityPlacement||null}))
    byId=new Map(nodes.map(p=>[p.id,p]))
    edges=[]
    const pairs=new Map()
    for(const link of links){
      const a=byId.get(link.from),b=byId.get(link.to)
      if(!a||!b||a===b)continue
      a.near.add(b);b.near.add(a)
      const key=JSON.stringify([a.id,b.id].sort())
      if(!pairs.has(key))pairs.set(key,[])
      const el=svg(world,'path',{class:'edge '+link.style,fill:'none','data-record-id':link.recordId||'','data-projection':link.projection?'line-to-question':'','data-from':link.from,'data-to':link.to,'data-edge-layer':link.layer||'','data-edge-type':link.name||''})
      el.onpointermove=e=>{if(!drag)tooltip(e,link.description)}
      el.onpointerleave=()=>tip.hidden=true
      const edge={a,b,el,kind:link.kind,name:link.name}
      edges.push(edge);pairs.get(key).push(edge)
    }
    for(const group of pairs.values())group.forEach((e,i)=>{
      e.base=(i-(group.length-1)/2)*34*(e.a===group[0].a?1:-1)
    })
    for(const p of nodes){
      const r=p.r=p.ground?7:Math.min(14,8+1.1*p.near.size)
      const g=p.el=svg(world,'g',{class:'node'+(p.compact?' compact-node':'')+(p.ground?' premise':'')+(p.pending?' pending':''),
        role:'button',tabindex:0,'aria-label':p.description,'data-id':p.id,'data-kind':p.objKind})
      g.style.setProperty('--tone',p.color)
      const glyph=p.glyphEl=svg(g,'g',{class:'node-glyph'});svg(glyph,'circle',{r:r+7,class:'ring'})
      if(p.objKind==='ground'||p.objKind==='use')svg(glyph,'rect',{x:-7,y:-7,width:14,height:14,rx:2,transform:'rotate(45)',class:'dot'});
      else if(p.objKind==='account'||p.objKind==='synthesis')svg(glyph,'rect',{x:-r,y:-r,width:r*2,height:r*2,rx:4,class:'dot'});
      else if(p.objKind==='material')svg(glyph,'path',{d:'M-'+r+' -'+r+'H'+(r-5)+'L'+r+' -'+(r-5)+'V'+r+'H-'+r+'Z',class:'dot'});
      else if(p.objKind==='claim')svg(glyph,'path',{d:'M'+(-r)+' 0L'+(-r/2)+' '+(-r)+'H'+(r/2)+'L'+r+' 0L'+(r/2)+' '+r+'H'+(-r/2)+'Z',class:'dot'});
      else if(p.objKind==='attempt')svg(glyph,'path',{d:'M0 -'+r+'L'+r+' '+r+'H-'+r+'Z',class:'dot'});
      else svg(glyph,'circle',{r,class:'dot'});
      if(p.pending)svg(glyph,'text',{class:'question',y:5},'?')
      if(p.preview?.statusMark)svg(glyph,'text',{class:'status-mark '+p.preview.statusClass,x:r+6,y:-r+2},p.preview.statusMark);

      if(dense&&nodes.length>120){
        // Classic labels are always hidden in density mode. The screen-space
        // typesetter measures the actual visible text separately.
        p.w=Math.max(18,Array.from(p.title).length*6.5+5);
      }else{
        p.hitEl=svg(glyph,'rect',{fill:'transparent',class:'node-hit',x:r+2,y:-11,height:24})
        p.nameEl=svg(glyph,'text',{class:'name',x:r+7,y:4},p.title)
        p.nameEl.style.display='block';
      }
      if(p.explicit)svg(glyph,'path',{d:'M-5 -3h10v6h-10z',class:'prepared-mark',transform:'translate(0 '+(-r-6)+')'});
      if(p.preview){
        p.makeCard=()=>{
        const cg=p.cardEl=svg(g,'g',{class:'card-content',hidden:''});
        const wrap=(s,len,max)=>{
          const chunks=[];let line='',size=0;const units=t=>Array.from(t).reduce((a,c)=>a+(c.charCodeAt(0)<128?.56:1),0);
          for(const token of String(s||'').match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*|\s+|./gu)||[]){
            const w=units(token);if(size+w>len&&line){chunks.push(line.trimEnd());line='';size=0}
            if(w>len){for(const c of token){if(size+units(c)>len){chunks.push(line);line='';size=0}line+=c;size+=units(c)}}
            else if(line||token.trim()){line+=token;size+=w}
          }
          if(line)chunks.push(line.trimEnd());if(chunks.length>max){chunks.length=max;chunks[max-1]=chunks[max-1].slice(0,-1)+'…'}return chunks;
        };
        const ww=238,ls=wrap(p.preview.title,16,2),body=p.preview.text===p.preview.title?[]:wrap(p.preview.text,18,5);
        const hh=51+ls.length*17+body.length*15+ (body.length?9:0);
        p.bounds={x:-ww/2,y:-hh/2,w:ww,h:hh};
        svg(cg,'rect',{class:'morph-card content-card',x:0,y:0,width:ww,height:hh,rx:8});
        svg(cg,'rect',{class:'morph-card-accent',x:0,y:0,width:3,height:hh,rx:1.5});
        svg(cg,'text',{class:'morph-kind',x:12,y:18},p.preview.kind+' · '+(p.preview.role||''));
        ls.forEach((l,i)=>svg(cg,'text',{class:'morph-title',x:12,y:37+i*17},l));
        body.forEach((l,i)=>svg(cg,'text',{class:'morph-text',x:12,y:43+ls.length*17+i*15},l));
        p.cardBadge=svg(cg,'text',{class:'morph-foot',x:12,y:hh-10},'');
        svg(cg,'rect',{class:'morph-stamp-mark',x:ww-8,y:hh-8,width:5,height:5,rx:1});
        const button=(dx,action,txt,tip)=>{const h=svg(cg,'g',{class:'morph-action','data-node-action':action,role:'button',tabindex:0,'aria-label':tip,transform:'translate('+dx+' 7)'});svg(h,'rect',{width:20,height:20,rx:5});svg(h,'text',{x:10,y:14},txt);svg(h,'title',{},tip);h.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.stopPropagation();e.preventDefault();choose(p.id,{action})}}};
        button(ww-49,'read','↗','阅读全文');button(ww-26,'collapse','−','收起内容');
        p.makeCard=null;
        };
        if(p.explicit)p.makeCard();
      }
      if(densityMode)g.classList.add('density-node');
      g.onpointermove=e=>{
        if(drag||e.pointerType==='touch')return
        if(hover!==p){hover=p;p.hoverFromLabel=!!e.target.closest('.density-label');highlight()}
        if(densityMode&&p.densityFull)tip.hidden=true;else tooltip(e,describe(p.id))
      }
      g.onpointerleave=clear
      g.onkeydown=e=>{
        if(['Enter',' '].includes(e.key)){e.preventDefault();choose(p.id,{multi:e.shiftKey,expand:e.key===' '})}
        if(e.key==='Delete'){if(!stamps.some(s=>s.members.includes(p.id)))pins.delete(p.id);highlight();changed()}
      }
      g.onfocus=()=>ensure(p)

    }
    // Read all text metrics before writing any hit boxes.
    for(const p of nodes)if(p.nameEl)p.w=Math.max(18,p.nameEl.getComputedTextLength()/2+5);
    for(const p of nodes)if(p.nameEl){p.nameEl.style.display='';p.hitEl.setAttribute('width',2*p.w)}
    for(const p of nodes.filter(n=>n.card))world.append(p.el);
    focus=byId.get(selected);hover=null;
    const recover=keep&&items.length&&items.every(n=>locations.has(n.id));
    if(recover){for(const p of nodes)Object.assign(p,locations.get(p.id));routeEdges();if(!same)keepOrFit();else move();remember()}
    else if(keep&&nodes.some(p=>locations.has(p.id))){
      // Preserve all old nodes in world coordinates, seed only newly visible ones near connected points.
      let i=0;for(const p of nodes){if(locations.has(p.id))Object.assign(p,locations.get(p.id));else{
        const near=[...p.near].map(q=>locations.get(q.id)).filter(Boolean);const anchor=near[0]||{x:0,y:0};
        let angle=(++i)*2.399963;let radius=110 + 22*Math.floor(i/5);let tries=0;
        do{p.x=anchor.x+Math.cos(angle)*radius;p.y=anchor.y+Math.sin(angle)*radius;angle+=.91;radius+=12;tries++}
          while(tries<35&&nodes.some(q=>q!==p&&Number.isFinite(q.x)&&Math.hypot(p.x-q.x,p.y-q.y)<70));
      }}
      routeEdges();remember();keepOrFit();
    }else if(nodes.length)layout();else move();clear()

  }
  root.onwheel=e=>{
    e.preventDefault()
    const box=root.getBoundingClientRect()
    zoom(Math.exp(-clamp(e.deltaY,-160,160)*.002),e.clientX-box.left,e.clientY-box.top)
    tip.hidden=true
  }
  const distance=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)||1}
  root.onpointerdown=e=>{
    if(e.button!==0)return
    // The responsive label layer may be repacked by clear(). Resolve the
    // pointer target while it is still attached so label click/drag keeps
    // exactly the same node and action as glyph click/drag.
    const target=e.target,nodeId=target.closest('.node')?.dataset.id,regionHandle=target.closest('[data-region-handle]')?.dataset.regionHandle,landmark=target.closest('[data-landmark]')?.dataset.landmark,action=target.closest('[data-node-action]')?.dataset.nodeAction;
    root.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    clear()
    if(pointers.size>1){pinch=distance();drag=null;return}
    const p=!placement&&byId.get(nodeId);const region=!placement&&regions.find(r=>r.id===regionHandle);

    const semanticKey=!placement&&landmark;const nodeAction=!placement&&action;const stamp=p&&stamps.find(s=>s.members.includes(p.id));const moving=stamp?stamp.members.map(id=>({id,point:locations.get(id)||byId.get(id)})).filter(v=>v.point).map(v=>({id:v.id,x:v.point.x,y:v.point.y})):p?[{id:p.id,x:p.x,y:p.y}]:[];
    if(region){
      const ids=new Set(region.members);for(const st of stamps)if(st.members.some(id=>ids.has(id)))st.members.forEach(id=>ids.add(id));
      moving.splice(0,moving.length,...[...ids].map(id=>({id,point:locations.get(id)||byId.get(id)})).filter(v=>v.point).map(v=>({id:v.id,x:v.point.x,y:v.point.y})));
    }
    const localReading=!p&&!region&&!semanticKey&&!placement?focusAt(e.clientX,e.clientY):null;
    drag={blank:!nodeId&&!regionHandle&&!landmark&&!action&&!target.closest('.edge,.stamp-name,.density-edge-caption'),p,region,semanticKey,localReading,sx:e.clientX,sy:e.clientY,x:p?p.x:x,y:p?p.y:y,moving,multi:e.shiftKey,nodeAction}
  }
  root.onpointermove=e=>{
    trackSemanticHover(e);if(placement){const box=root.getBoundingClientRect();placement.point={x:e.clientX-box.left,y:e.clientY-box.top};drawPlacement()}
    if(!pointers.has(e.pointerId))return
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(pointers.size===2){
      const [a,b]=pointers.values(),box=root.getBoundingClientRect(),d=distance()
      zoom(d/pinch,(a.x+b.x)/2-box.left,(a.y+b.y)/2-box.top);pinch=d
      return
    }
    if(!drag||drag.nodeAction)return
    const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy
    if(!drag.moved && Math.hypot(dx,dy)<5)return
    drag.moved=true
    const p=drag.p
    if(p||drag.region){
      if(p&&world.lastChild!==p.el)world.append(p.el)
      for(const m of drag.moving){const pos={x:m.x+dx/scale,y:m.y+dy/scale};locations.set(m.id,pos);pins.set(m.id,pos);const q=byId.get(m.id);if(q){Object.assign(q,pos);q.el.classList.add('pinned')}}
      draw();if(!densityMode)captions.replaceChildren()
    }else{x=drag.x+dx;y=drag.y+dy;viewReady=true;manual=true;move()}
  }
  root.onpointerup=root.onpointercancel=root.onlostpointercapture=e=>{
    if(!pointers.delete(e.pointerId))return
    const last=drag;drag=null
    if(last?.moved||e.type!=='pointerup')writingTap(e,false);
    if(last?.moved){remember();if(last.p||last.region){placeCards();draw();annotate();changed()}else if(stableCamera)changed({camera:true});else changed()}
    if(last&&!last.moved&&e.type==='pointerup'){
      if(placement){const q=placement,box=root.getBoundingClientRect(),at={x:(e.clientX-box.left-x)/scale,y:(e.clientY-box.top-y)/scale};cancelPlacement();viewReady=true;q.commit(at);return}
      if(writingTap(e,last.blank))return;
      if(last.semanticKey){activateLandmark(last.semanticKey);return}
      if(last.localReading){pinSemantic(last.localReading);return}
      if(last.region){fit(last.region.members);if(stableCamera)changed({camera:true});return}
      const id=last.p?.id
      if(last.multi){choose(id,{multi:true});return}
      if(last.nodeAction){choose(id,{action:last.nodeAction});return}
      choose(id,{pointer:true,expand:!!last.p&&!last.p.compact&&!last.p.explicit&&!last.p.card})
    }
  }
  new ResizeObserver(()=>{const [w,h]=size();if(lastViewport&&w===lastViewport[0]&&h===lastViewport[1])return;if(stableCamera&&viewReady){if(lastViewport){x+=(w-lastViewport[0])/2;y+=(h-lastViewport[1])/2}move();changed({camera:true})}else if(nodes.length){if(manual)move();else fit()}}).observe(root)
  return {batch,show,fit,zoom,trace,camera,
    point(id){const p=byId.get(id);return p&&{x:p.x,y:p.y}},
    resumeCamera(c){
      const current=camera();
      if(c&&Math.abs(c.scale-current.scale)<1e-9&&Math.abs(c.cx-current.cx)<1e-7&&Math.abs(c.cy-current.cy)<1e-7){
        manual=true;viewReady=true;return
      }
      if(applyCamera(c))move()
    },
    relabel(){if(densityMode)annotate()},
    beginPlacement(plan,commit){cancelPlacement();placement={plan,commit,point:null};root.classList.add('placing');drawRegions();drawSemantic();drawPlacement()},
    cancelPlacement(){cancelPlacement();drawRegions();drawSemantic()},

    setRegions(rs){regions=rs;drawRegions()},
    clearSemanticFocus(){return clearSemanticFocus()},
    scaleRegion(ids,factor){
      const keep=new Set(ids);if(stamps.some(s=>s.members.some(id=>keep.has(id))))return false;
      const ps=nodes.filter(p=>keep.has(p.id));if(!ps.length)return false;const cx=Math.min(...ps.map(p=>p.x)),cy=Math.min(...ps.map(p=>p.y));
      for(const p of ps){const pos={x:cx+(p.x-cx)*factor,y:cy+(p.y-cy)*factor};Object.assign(p,pos);locations.set(p.id,pos);if(pins.has(p.id))pins.set(p.id,pos)}return true
    },
    ensureCard(id){const p=byId.get(id);if(!p?.explicit||!p.bounds||tier==='far')return;const [w,h]=size(),b=p.bounds;const left=x+(p.x+b.x)*scale,right=left+b.w*scale,top=y+(p.y+b.y)*scale,bottom=top+b.h*scale;
      if(right-left<w-36){if(left<18)x+=18-left;else if(right>w-18)x-=right-(w-18)}
      if(bottom-top<h-150){if(top<120)y+=120-top;else if(bottom>h-40)y-=bottom-(h-40)}manual=true;move()
    },
    pruneStamps(keep){for(const st of stamps){st.members=st.members.filter(id=>keep.has(id));if(st.members.length<2)for(const id of st.members)pins.delete(id)}stamps=stamps.filter(s=>s.members.length>=2)},
    planBlock(ids,links){
      if(!ids.length)return null;const set=new Set(ids),adj=new Map(ids.map(id=>[id,[]]));
      const projected=new Set();
      for(const e of links)if(set.has(e.from)&&set.has(e.to)){
        adj.get(e.from).push(e.to);adj.get(e.to).push(e.from);
        if(e.projection)projected.add(e.from);
      }
      const seen=new Set(),parts=[];for(const id of ids){if(seen.has(id))continue;const q=[id];seen.add(id);for(let i=0;i<q.length;i++)for(const n of adj.get(q[i]))if(!seen.has(n)){seen.add(n);q.push(n)}parts.push(q)}
      parts.sort((a,b)=>b.length-a.length);const positions=[];
      const put=(id,x,y)=>positions.push({id,x,y});
      if(ids.length<=18){
        const ordered=parts.flat(),cols=Math.max(1,Math.ceil(Math.sqrt(ordered.length*.8)));
        ordered.forEach((id,i)=>put(id,(i%cols)*220,Math.floor(i/cols)*106));
      }else{
        const blocks=[];let singles=[];for(const part of parts){if(part.length===1)singles.push(...part);else blocks.push(part)}
        while(singles.length)blocks.push(singles.splice(0,12));
        const columns=Math.max(1,Math.ceil(Math.sqrt(blocks.length*.75)));let xx=0,yy=0,rowHeight=0;
        blocks.forEach((part,i)=>{if(i&&i%columns===0){xx=0;yy+=rowHeight+125;rowHeight=0}const cols=Math.max(1,Math.ceil(Math.sqrt(part.length*.8))),rows=Math.ceil(part.length/cols);
          const hub=part.find(id=>adj.get(id).length===part.length-1&&part.length>=6);
          // Lay simple projected paths down alternating columns. Vertical runs
          // leave room for adjacent titles and never cut across another row.
          const first=part.find(id=>adj.get(id).length===1);
          const chain=first&&part.every(id=>adj.get(id).length<=2)&&part.some(id=>projected.has(id));
          if(chain){
            let prev=null,id=first;
            for(let j=0;j<part.length;j++){
              const col=Math.floor(j/rows),row=j%rows;
              put(id,xx+col*180,yy+(col%2?rows-1-row:row)*83);
              const next=adj.get(id).find(n=>n!==prev);
              prev=id;id=next;
            }
          }else if(hub){const others=part.filter(id=>id!==hub),cx=xx+(cols-1)*90,cy=yy+(rows-1)*41.5;put(hub,cx,cy);others.forEach((id,j)=>{const a=2*Math.PI*j/others.length;put(id,cx+Math.cos(a)*(cols-1)*90,cy+Math.sin(a)*(rows-1)*41.5)})}
          else part.forEach((id,j)=>put(id,xx+(j%cols)*180,yy+Math.floor(j/cols)*83));
          xx+=cols*180+80;rowHeight=Math.max(rowHeight,rows*83);
        });
      }
      const l=Math.min(...positions.map(p=>p.x))-43,t=Math.min(...positions.map(p=>p.y))-60,rr=Math.max(...positions.map(p=>p.x))+242,bb=Math.max(...positions.map(p=>p.y))+46;
      return {positions,bounds:{x:l,y:t,w:rr-l,h:bb-t}};
    },
    placeBlock(plan,at=null){
      if(!plan)return;const b=plan.bounds;
      if(!at){
        const boxes=regions.map(regionBox).filter(Boolean),gap=110;
        if(!boxes.length){const c=camera();at={x:c.cx-b.w/2,y:c.cy-b.h/2}}
        else{
          const l=Math.min(...boxes.map(q=>q.x)),t=Math.min(...boxes.map(q=>q.y)),rr=Math.max(...boxes.map(q=>q.x+q.w)),bb=Math.max(...boxes.map(q=>q.y+q.h));
          // Keep the initial two ranges side by side. Thereafter find a nearby
          // two-dimensional gap; never repack the existing objects or camera.
          const fallback={x:rr+gap,y:t};at=fallback;
          if(boxes.length>=2){
            const candidates=[fallback,{x:l,y:bb+gap},{x:l-b.w-gap,y:t},{x:l,y:t-b.h-gap}];
            for(const q of boxes){for(const yy of [q.y,q.y+q.h-b.h,t,bb-b.h]){candidates.push({x:q.x+q.w+gap,y:yy},{x:q.x-b.w-gap,y:yy})}
              for(const xx of [q.x,q.x+q.w-b.w,l,rr-b.w]){candidates.push({x:xx,y:q.y+q.h+gap},{x:xx,y:q.y-b.h-gap})}}
            const [vw,vh]=size(),c=camera(),padding=24;
            let best=Infinity;
            for(const o of candidates){
              const estimated={x:o.x-padding,y:o.y-padding,w:b.w+padding*2,h:b.h+padding*2};
              if(boxes.some(q=>intersection(q,estimated)>0))continue;
              const width=Math.max(rr,o.x+b.w)-Math.min(l,o.x),height=Math.max(bb,o.y+b.h)-Math.min(t,o.y);
              const fitCost=Math.max(width/Math.max(100,vw-36),height/Math.max(100,vh-157)),dist=Math.hypot(o.x+b.w/2-c.cx,o.y+b.h/2-c.cy);
              const score=fitCost+.00004*dist+.000000008*width*height;
              if(score<best){best=score;at=o}
            }
          }
        }
      }
      const dx=at.x-b.x,dy=at.y-b.y;
      for(const p of plan.positions){locations.set(p.id,{x:p.x+dx,y:p.y+dy});pins.delete(p.id)}
    },
    avoidOverlay(id,reserved){
      const p=byId.get(id);
      if(!p||!reserved)return;
      const right=root.clientWidth-reserved;
      if(right<100)return;
      const screen=x+p.x*scale;
      const labelWidth=p.w*scale;
      if(screen+labelWidth>right-22 || screen-labelWidth<20){
        x=right/2-p.x*scale;
        manual=true;move();
      }
    },
    reset(){pins.clear();stamps=[];locations.clear();cardOffsets.clear();multi.clear();layout();highlight();changed()},
    resetCamera(){fit()},
    setAuto(enabled){
      autoEnabled=!!enabled;
      // SVG font metrics are rounded in screen pixels. Reset the old zoom
      // even when the replacement graph has no nodes to draw yet.
      if(nodes.length)move();
      else world.setAttribute('transform','translate('+x+' '+y+') scale('+scale+')');
    },
    cardMode(id){return byId.get(id)?.mode||null},
    hasManualCard(id){return cardOffsets.has(id)},
    resetCard(id){cardOffsets.delete(id);const p=byId.get(id);if(p)p.cardBox=null;move();changed()},
    tier(){return tier},
    overlapping(id){const initial=byId.get(id);if(!initial?.explicit)return [];const keep=new Set([id]);for(const current of keep){const p=byId.get(current);for(const q of nodes)if(q.explicit&&!keep.has(q.id)&&intersection(rect(p,true),rect(q,true))>1)keep.add(q.id)}return [...keep]},
    setMulti(ids){if(!multi.size&&!ids.size)return;multi=new Set(ids);highlight()},
    pin(id){const p=byId.get(id);if(!p)return false;if(stamps.some(s=>s.members.includes(id)))return false;if(pins.has(id))pins.delete(id);else pins.set(id,{x:p.x,y:p.y});highlight();changed();return true},
    isPinned(id){return pins.has(id)},
    stampFor(id){return stamps.find(s=>s.members.includes(id))||null},
    getStamps(){return stamps.map(s=>({...s,members:[...s.members]}))},
    lock(ids,name){ids=[...new Set(ids)].filter(id=>byId.has(id));if(ids.length<2||ids.some(id=>stamps.some(s=>s.members.includes(id))))return false;
      const id='stamp-'+Date.now()+'-'+Math.floor(Math.random()*9999);stamps.push({id,name,members:ids});for(const k of ids){const p=byId.get(k);pins.set(k,{x:p.x,y:p.y})}highlight();changed();return id},
    release(id){const stamp=stamps.find(s=>s.id===id);if(!stamp)return false;for(const k of stamp.members)pins.delete(k);stamps=stamps.filter(s=>s.id!==id);highlight();changed();return true},
    arrange(ids,preview=false){ids=[...new Set(ids)].filter(id=>byId.has(id));if(ids.length<2||ids.some(id=>stamps.some(s=>s.members.includes(id))))return false;
      const anchor=byId.get(ids[0]),start={x:anchor.x,y:anchor.y};
      const outsiders=nodes.filter(p=>!ids.includes(p.id)),members=ids.map(id=>byId.get(id));
      const width=Math.max(135,...members.map(p=>p.explicit?p.bounds?.w||135:(p.w*2+p.r+20))),height=Math.max(90,...members.map(p=>p.explicit?p.bounds?.h||90:45));
      const candidates=[];
      for(const dir of [-1,1])for(const axis of ['x','y'])for(const gap of [26,50,90,140]){
        const proposed=members.slice(1).map((p,i)=>{const col=1+Math.floor(i/3),row=(i%3)-Math.min(1,(members.length-2)/2);
          return {id:p.id,x:start.x+(axis==='x'?dir*col*(width+gap):row*(width+gap)),y:start.y+(axis==='y'?dir*col*(height+gap):row*(height+gap))};});
        let cost=gap*.5;const occupied=[rect(anchor,true),...outsiders.map(p=>rect(p,true))];
        for(const v of proposed){const p=byId.get(v.id),r=rect(p,true);r.x+=v.x-p.x;r.y+=v.y-p.y;for(const q of occupied)cost+=intersection(r,q)*15;occupied.push(r)}
        candidates.push({cost,proposed})
      }
      const best=candidates.reduce((a,b)=>a.cost<=b.cost?a:b);
      if(preview)return best.proposed;
      for(const pos of best.proposed){const p=byId.get(pos.id);p.x=pos.x;p.y=pos.y;locations.set(p.id,{x:p.x,y:p.y});if(pins.has(p.id))pins.set(p.id,{x:p.x,y:p.y})}
      remember();routeEdges();placeCards();draw();highlight();changed();return true},
    snapshot(){remember();return {camera:stableCamera&&viewReady?camera():null,locations:[...locations],pins:[...pins],cardOffsets:[...cardOffsets],stamps:stamps.map(s=>({...s,members:[...s.members]}))}},
    restore(data,{stable=false,storedCamera=null}={}){
      clearTimeout(lastPinTap?.timer);lastPinTap=null;route=null;semanticHitZones=[];presentationSig='';
      density.clear();densityMode=false;densityMatches.clear();clearSemanticFocus(false);semanticBand=0;exampleBand=false;cancelPlacement();drag=null;pinch=null;pointers.clear();stableCamera=stable;viewReady=false;lastViewport=size();scale=1;x=lastViewport[0]/2;y=lastViewport[1]/2;manual=stable;if(stable)applyCamera(storedCamera||data?.camera);regions=[];locations.clear();pins.clear();cardOffsets.clear();stamps=[];multi.clear();nodes=[];edges=[];byId.clear();anchors.clear();focus=null;hover=null;world.replaceChildren();regionLayer=null;stampLayer=null;regionTitles.replaceChildren();semanticLayer.replaceChildren();overview.replaceChildren();captions.replaceChildren();placementLayer.replaceChildren();landmarkTargets.clear();tip.textContent='';root.dataset.semanticFocus='';
      if(data){for(const [id,p] of data.locations||[])if(Number.isFinite(p.x)&&Number.isFinite(p.y))locations.set(id,p);for(const [id,p] of data.pins||[])if(Number.isFinite(p.x)&&Number.isFinite(p.y))pins.set(id,p);for(const [id,p] of data.cardOffsets||[])if(Number.isFinite(p.x)&&Number.isFinite(p.y))cardOffsets.set(id,p);stamps=(data.stamps||[]).filter(s=>Array.isArray(s.members)&&s.members.length>1)}
    },
    select(id){focus=byId.get(id);clear();ensure(focus);move()},
    mark(matches){for(const p of nodes)p.el.classList.toggle('hit',matches.has(p.id));if(densityMode){densityMatches=matches;annotate()}}}
}
