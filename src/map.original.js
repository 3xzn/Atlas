// Offline SVG renderer. The layout only uses the current projection of the snapshot.
// Visual vocabulary only: types are read directly from existing node.kind.
// Internal strokes are symbols inside one node, never new graph relations.
const ATLAS_MARKS=Object.freeze({
 question:{label:'问法',shape:'circle',line:'M-3.2 -3.2C-3.1 -6.1 3.6 -6.2 3.6 -2.8C3.6 -.6 0 0 0 2.4',points:[[0,5,1]]},
 account:{label:'解释陈述',shape:'square',line:'M-4.8 -3.8H4.8V2H.7L-2.5 4.4V2H-4.8ZM-2.5 -1.7H2.5M-2.5 .2H1.1'},
 'dsh.ground':{label:'DSH 登记根据',shape:'diamond',line:'M-2.6 -3.1H2.6V-.2H-2.6ZM-4.1 -.2H0V2.5H-3.2ZM0 -.2H4.1L3.2 2.5H0Z'},
 use:{label:'用法（含选据）',shape:'diamond',line:'M-3.4 3.4L.2 -.2Q-1.4 -3.6 2 -3.7L1.3 -1.6 3 -.5 4.2 -2.3Q4.2 .8 1.3 1.1L-2.4 4.2Z'},
 attempt:{label:'尝试',shape:'triangle',line:'M-3.1 3.3H-1.1V1.2H.8V-.9H1.7'},
 pin:{label:'原件定位',shape:'page',line:'M-3.4 -3.8H3.4M-1.8 -3.8V-.8L-3 1H3L1.8 -.8V-3.8M0 1V4.5'},
 'sr.paragraph':{label:'第二读者读解段',shape:'square',line:'M-4 -3H4M-4 0H4M-4 3H1.5'},
 synthesis:{label:'总括',shape:'square',line:'M3.8 -4H-3.6L.4 0 -3.6 4H3.8'},
 difficulty:{label:'受阻',shape:'circle',line:'M-3.7 -3.7L3.7 3.7M3.7 -3.7L-3.7 3.7'},
 reason:{label:'理由',shape:'circle',line:'',points:[[-3.6,0,1.15],[0,0,1.15],[3.6,0,1.15]]},
 experience:{label:'原话 / 经历',shape:'circle',line:'M-4 -3V0H-1V-3H-4M1 -3V0H4V-3H1M-2 0L-4 3M3 0L1 3'},
 intent:{label:'意向',shape:'circle',line:'M-3 5V-4.5H3.8L1.5 -1.8 3.8 .2H-3'},
 intervention:{label:'介入',shape:'circle',line:'M-2.1 2L-3.5 -.2Q-4.1 -1.5 -2.9 -1.6L-1.3 -.1V-3.7Q-1.3 -4.9 -.1 -4.9Q1 -4.9 1 -3.7V-.9L3.1 -.1Q4 .3 3.6 1.6L2.6 4.2H-.8Z'},
 application:{label:'这次应用',shape:'circle',line:'M-2.7 -3.9V-1.5M2.7 -3.9V-1.5M-4 -1.5H4M-3.3 -1.5V.5Q-3.3 2.5 0 2.5Q3.3 2.5 3.3 .5V-1.5M0 2.5V4.7'},
 adoption:{label:'采纳',shape:'circle',line:'M-4 0L-1 3.1 4.3 -4'},
 judge:{label:'本人判断事件',shape:'tag',line:'M0 -4.7V3.9M-2.8 3.9H2.8M-3.8 -2H3.8M-3.8 -2L-4.8 1H-2.8ZM3.8 -2L2.8 1H4.8Z'},
 amend:{label:'修订事件',shape:'octagon',line:'M-3.5 2.1L2.1 -3.5 4 -1.6 -1.6 4 -3.8 4.3ZM.7 -2.1L2.6 -.2'},
 resolution:{label:'解答报告',shape:'circle',line:'M-3.4 -4.4H1.2L3.4 -2.1V4.4H-3.4ZM1.2 -4.4V-2.1H3.4M-1.6 .2H1.6M-1.6 2.4H1.6'},
 guidance:{label:'教学要求 / 建议',shape:'circle',line:'M-4.9 -3.9H4.9V1.9H-4.9ZM-2 1.9L-3.2 4.5M2 1.9L3.2 4.5M-2.6 -.5L1.4 -2.3'},
 case:{label:'教学案例',shape:'circle',line:'M0 -2.3Q-2 -4.3 -4.8 -3.2V3Q-2 2.2 0 4Q2 2.2 4.8 3V-3.2Q2 -4.3 0 -2.3V4'},
 'demo.annotation':{label:'合成编注',shape:'circle',line:'M-3.8 -4H1.4L3.8 -1.6V4H-3.8ZM1.4 -4V-1.6H3.8M-2 .1H1.6M-2 2H.4'},
 sameQuestion:{label:'同题主张',shape:'capsule',line:'M-6.4 -1.9Q-6.4 -3.6 -4.8 -3.6Q-3.1 -3.6 -3.1 -2Q-3.1 -.9 -4.7 .1V1.1M3.1 -1.9Q3.1 -3.6 4.8 -3.6Q6.4 -3.6 6.4 -2Q6.4 -.9 4.8 .1V1.1M-1.2 -1H1.2M-1.2 .8H1.2',points:[[-4.7,3,0.7],[4.8,3,0.7]]},
 continues:{label:'接续',shape:'capsule',line:'M-4 0H4M1 -2.8L4 0 1 2.8',points:[[-5,0,1.1]]},
 reopens:{label:'再追究',shape:'capsule',line:'M3 -2H-3Q-5 -2 -5 0Q-5 2 -3 2H1M-1 0L1 2 -1 4'},
 reframes:{label:'改问',shape:'capsule',line:'M-6.4 -1.9Q-6.4 -3.6 -4.8 -3.6Q-3.1 -3.6 -3.1 -2Q-3.1 -.9 -4.7 .1V1.1M3.1 -1.9Q3.1 -3.6 4.8 -3.6Q6.4 -3.6 6.4 -2Q6.4 -.9 4.8 .1V1.1M-1.75 -.1H1.65M.5 -1.55L1.65 -.1 .5 1.35',points:[[-4.7,3,0.7],[4.8,3,0.7]]},
 precedes:{label:'活动先后',shape:'capsule',line:'M-2.6 -3.2A3.2 3.2 0 1 0 -2.6 3.2A3.2 3.2 0 1 0 -2.6 -3.2M-2.6 -2V0L-.9 .9M1.9 0H5.7M3.9 -1.7L5.7 0 3.9 1.7'},
 other:{label:'其他陈述',shape:'circle',line:'M-4.2 -3H4.2V2H.2L-2.2 4V2H-4.2Z'},
 'core.extension':{label:'扩展陈述（x.*）',shape:'circle',line:'M-3.4 -3.4H-.9Q-1.6 -5 0 -5Q1.6 -5 .9 -3.4H3.4V-1Q5 -1.7 5 0Q5 1.7 3.4 1V3.4H-3.4V1Q-1.7 1.7 -1.7 0Q-1.7 -1.7 -3.4 -1Z'},
 'dsh.question':{label:'DSH 疑问',shape:'circle',line:'M-3.2 -3.2C-3.1 -6.1 3.6 -6.2 3.6 -2.8C3.6 -.6 0 0 0 2.4',points:[[0,5,1]]},
 'dsh.line':{label:'DSH 理解线',shape:'square',line:'M-4 -3H0M0 -3L4 0 0 3H-4',points:[[-4,-3,1.15],[-4,3,1.15]]},
 'sr.citation':{label:'第二读者引文',shape:'diamond',line:'M-3 -2V0H-1M1 -2V0H3M-1 0L-2 2M3 0L2 2'},
 'demo.ground':{label:'合成根据（示例）',shape:'diamond',line:'M-2.6 -3.1H2.6V-.2H-2.6ZM-4.1 -.2H0V2.5H-3.2ZM0 -.2H4.1L3.2 2.5H0Z'},
 'demo.claim':{label:'合成主张（示例）',shape:'hex',line:'M-4 -3H4V2.7H.3L-1.8 4.2V2.7H-4ZM-2 -1H2'},
 'demo.material':{label:'合成材料（示例）',shape:'page',line:'M-3.4 -1.6H2.7M-3.4 1.4H2.7M-3.4 4.3H.2'}
});
const atlasTypeSpec=k=>Object.hasOwn(ATLAS_MARKS,k)?ATLAS_MARKS[k]:null;

const ATLAS_CORE_SAYS=Object.freeze(['experience','intent','reason','intervention','application','adoption','question','difficulty','attempt','account','use','resolution','guidance','case','synthesis','sameQuestion','continues','reopens','reframes','precedes','other']);
const ATLAS_CORE_OPS=Object.freeze(['pin','judge','amend']);
const ATLAS_SOURCE_KEYS=Object.freeze(['dsh.question','dsh.line','dsh.ground','sr.paragraph','sr.citation','demo.ground','demo.claim','demo.material','demo.annotation']);
function atlasVisualIdentity(n){
 const f=n.importFormat,k=n.kind,raw=n.rawKind;
 if(f==='Core 0.6'){
  if(ATLAS_CORE_OPS.includes(raw))return{key:raw,origin:'core-event'};
  if(ATLAS_CORE_SAYS.includes(raw))return{key:raw,origin:'core-say'};
  if(typeof raw==='string'&&raw.startsWith('x.'))return{key:'core.extension',origin:'core-extension'};
  return{key:null,origin:'core-unknown'};
 }
 if(f==='DSH Atlas v1')return{key:raw==='line'?'dsh.line':k==='question'?'dsh.question':k==='ground'?'dsh.ground':null,origin:'dsh'};
 if(f==='sr.reading/1')return{key:raw==='paragraph'?'sr.paragraph':raw==='citation'?'sr.citation':null,origin:'second-reader'};
 const demo=({ground:'demo.ground',claim:'demo.claim',material:'demo.material',annotation:'demo.annotation',judgment:'judge',amendment:'amend'})[k]||k;
 return{key:atlasTypeSpec(demo)?demo:null,origin:'synthetic-projection'};
}
function atlasVisualLabel(n,fallback){
 const v=atlasVisualIdentity(n),spec=atlasTypeSpec(v.key);
 if(v.origin==='core-extension')return '扩展 · '+n.rawKind;
 if(v.origin==='synthetic-projection')return fallback; // original demo labels preserved
 return spec?.label||fallback;
}

let atlasCardClipCounter=0;
function atlasMarkInk(tone){
 const color=/^#[0-9a-f]{6}$/i.test(tone)?tone:'#66738a';
 const l=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
 const bg=l(color),dark='#101b2a',light='#ffffff';
 return (bg+.05)/(l(dark)+.05)>(1.05)/(bg+.05)?dark:light;
}
function atlasDrawTypeMark(svg,parent,kind,r,tone,{pending=false}={}){
 const spec=atlasTypeSpec(kind);if(!spec)return null;
 const g=svg(parent,'g',{class:'atlas-type-mark','data-icon-kind':kind,transform:'scale('+r/8+')','aria-hidden':'true','pointer-events':'none'});
 g.style.setProperty('--mark-tone',tone);if(pending)g.classList.add('atlas-pending-mark');
 svg(g,'path',{d:spec.line,class:'atlas-mark-stroke'});
 for(const [cx,cy,rr] of spec.points||[])svg(g,'circle',{cx,cy,r:rr,class:'atlas-mark-point'});
 return g;
}
function atlasDrawTypeShape(svg,parent,kind,r,tone,{pending=false}={}){
 const spec=atlasTypeSpec(kind),a={class:'atlas-mini-shape'+(pending?' atlas-pending-shape':''),style:'--mark-tone:'+tone,fill:pending?'var(--paper)':tone,stroke:pending?tone:'var(--paper)','stroke-width':pending?1.4:.9,'stroke-dasharray':pending?'2.5 1.8':''};
 switch(spec?.shape){
 case 'tag':return svg(parent,'path',{...a,d:'M-'+r+' -'+r+'H'+r+'V'+(r*.40)+'L0 '+r+' -'+r+' '+(r*.40)+'Z'});
 case 'octagon':return svg(parent,'path',{...a,d:'M-'+(r*.55)+' -'+r+'H'+(r*.55)+'L'+r+' -'+(r*.55)+'V'+(r*.55)+'L'+(r*.55)+' '+r+'H-'+(r*.55)+'L-'+r+' '+(r*.55)+'V-'+(r*.55)+'Z'});
 case 'capsule':return svg(parent,'rect',{...a,x:-r,y:-r*.65,width:r*2,height:r*1.30,rx:r*.65});
 case 'square':return svg(parent,'rect',{...a,x:-r,y:-r,width:r*2,height:r*2,rx:r*.27});
 case 'diamond':return svg(parent,'path',{...a,d:'M0 -'+r+'L'+r+' 0 0 '+r+' -'+r+' 0Z'});
 case 'triangle':return svg(parent,'path',{...a,d:'M0 -'+r+'L'+r+' '+r+'H-'+r+'Z'});
 case 'page':return svg(parent,'path',{...a,d:'M-'+r+' -'+r+'H'+(r*.5)+'L'+r+' -'+(r*.5)+'V'+r+'H-'+r+'Z'});
 case 'hex':return svg(parent,'path',{...a,d:'M-'+r+' 0L-'+r*.5+' -'+r+'H'+r*.5+'L'+r+' 0 '+r*.5+' '+r+'H-'+r*.5+'Z'});
 default:return svg(parent,'circle',{...a,r});
 }
}
function atlasCardKind(svg,parent,p){
 if(!atlasTypeSpec(p.visualKey))return null;
 const g=svg(parent,'g',{class:'atlas-card-type','data-card-icon-kind':p.visualKey,transform:'translate(19 14.5)','aria-hidden':'true','pointer-events':'none'});
 atlasDrawTypeShape(svg,g,p.visualKey,6.5,p.color,{pending:p.pending});atlasDrawTypeMark(svg,g,p.visualKey,5.8,p.color,{pending:p.pending});return g;
}
function atlasLegend(){
 const host=document.querySelector('.compact-legend');if(!host)return;
 const svg=(parent,tag,attrs={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));parent.append(e);return e};

 const main=['question','difficulty','reason','account','attempt','adoption','experience','intent','use'];
 const relation=['sameQuestion','continues','reopens','reframes','precedes'];
 const other=ATLAS_CORE_SAYS.filter(k=>!main.includes(k)&&!relation.includes(k));
 const row=(kind,pending=false)=>{const line=document.createElement('div');line.className='atlas-legend-row';const icon=svg(line,'svg',{viewBox:'-12 -12 24 24','aria-hidden':'true'});atlasDrawTypeShape(svg,icon,kind,8,'#4b72e5',{pending});atlasDrawTypeMark(svg,icon,kind,7,'#4b72e5',{pending});const text=document.createElement('span');text.textContent=pending?'未决 / 候选问题':ATLAS_MARKS[kind].label;line.append(text);return line};
 const group=(label,keys,open=false)=>{const d=document.createElement('details');d.className='atlas-legend-more';d.open=open;const sum=document.createElement('summary');sum.textContent=label;const content=document.createElement('div');content.className='atlas-legend-grid';keys.forEach(k=>content.append(row(k)));d.append(sum,content);return d};
 const note=document.createElement('p');note.textContent='颜色＝领域，节点＝记录身份，线＝被采用的角色';
 const edge=document.createElement('div');edge.className='atlas-edge-legend';edge.innerHTML='<b>──▷ 引用</b>：A ─引作根据─▷ B，表示 A 将 B 引作根据。箭头不是推论。<br><b>──▶ 已记录方向</b>：仅用于明确有方向的端点关系。<br><b>┄┄ 投影、对照、派生、候选或编注</b>：不声明直接方向；选中节点后在详情中核对原端点。<br>Core 关系型陈述以独立节点保存，从其指向两端；同题两端无先后。'
 const old=[...host.children].filter(e=>e.textContent.includes('本人报告解开')||e.textContent.includes('需复核')||e.textContent.includes('派生')||e.textContent.includes('来源引用'));
 const states=document.createElement('div');states.className='atlas-legend-grid';states.append(row('question',true),...old);
 host.replaceChildren(note,group('Core 0.6 · 常见陈述（say）',main,true),group('其他原生陈述（say）',other),group('关系型陈述（say，双端点）',relation),group('事件操作（不是陈述类型）',ATLAS_CORE_OPS),group('Core 扩展（非原生解释）',['core.extension']),group('来源与合成呈现（非 Core 类型）',ATLAS_SOURCE_KEYS),edge,states);

}
atlasLegend();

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
    const reference=svg(defs,'marker',{id:'ref'+i,markerWidth:7,markerHeight:7,refX:6.5,refY:3.5,orient:'auto'})
    svg(reference,'path',{d:'M.8 .8L6.2 3.5 .8 6.2',fill:'none',stroke:color,'stroke-width':1.35,'stroke-linecap':'round','stroke-linejoin':'round'})
  }
  const world=svg(root,'g'),pins=new Map(),locations=new Map(),cardOffsets=new Map(),cardSizes=new Map();let stamps=[],multi=new Set(),stampLayer=null,regionLayer=null,regions=[]
  let nodes=[],edges=[],byId=new Map(),focus,hover,scale=1,x=0,y=0,drag,pinch,manual=false
  let holdView=0,stableCamera=false,viewReady=false,lastViewport=null,placement=null,landmarkTargets=new Map();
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
  const layoutSize=()=>[innerWidth-(innerWidth>800&&!document.getElementById('nav').hidden?228:0),innerHeight-(innerWidth>800?49:45)]
  function camera(){const [w,h]=size();return {cx:(w/2-x)/scale,cy:(h/2-y)/scale,scale};}
  function applyCamera(c){const [w,h]=size();if(c&&Number.isFinite(c.cx)&&Number.isFinite(c.cy)&&Number.isFinite(c.scale)&&c.scale>=.025&&c.scale<=6){scale=c.scale;x=w/2-c.cx*scale;y=h/2-c.cy*scale;viewReady=true;manual=true;return true}return false}
  function keepOrFit(){if((stableCamera||holdView)&&viewReady){manual=true;move()}else fit()}
  // A visibility-only change must never fit, even after the force simulation
  // settles. Keep the actual camera, not merely the old zoom percentage.
  function preserveView(fn){
    const saved=camera();holdView++;manual=true;
    try{return fn()}finally{
      holdView--;const now=camera();
      if(now.cx!==saved.cx||now.cy!==saved.cy||now.scale!==saved.scale){applyCamera(saved);move()}
      manual=true;viewReady=true;
    }
  }
  function drawPlacement(){
    placementLayer.replaceChildren();if(!placement)return;
    const [w,h]=size(),q=placement.point||{x:w/2,y:h/2},b=placement.plan.bounds;
    svg(placementLayer,'rect',{x:q.x,y:q.y,width:Math.max(28,b.w*scale),height:Math.max(28,b.h*scale),rx:10,class:'placement-ghost'});
    svg(placementLayer,'path',{d:'M'+(q.x-10)+' '+q.y+'h20M'+q.x+' '+(q.y-10)+'v20',class:'placement-cross'});
  }
  function cancelPlacement(){placement=null;placementLayer.replaceChildren();root.classList.remove('placing')}

  function fit(ids){
    if(holdView&&viewReady){manual=true;move();return}
    const targets=Array.isArray(ids)?nodes.filter(p=>ids.includes(p.id)):nodes;
    if(!targets.length)return
    const [w,h]=size()
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
    for(const p of targets){
      const box=p.explicit&&!p.compact&&p.bounds?p.bounds:null;
      const pad=regions.length?42:stamps.some(s=>s.members.includes(p.id))?15:0;
      l=Math.min(l,p.x+(box?box.x:-Math.max(24,p.w))-pad);r=Math.max(r,p.x+(box?box.x+box.w:p.compact?15:Math.max(24,p.w+8))+pad);
      t=Math.min(t,p.y+(box?box.y:-28)-pad-(regions.length?45:0));b=Math.max(b,p.y+(box?box.y+box.h:Math.max(36,p.r+20))+pad);
    }
    const topInset=stableCamera?112:76,bottomInset=stableCamera?45:58;
    scale=Math.max(.025,Math.min(1.45,(w-36)/(r-l),(h-topInset-bottomInset)/(b-t)))
    x=(w-(l+r)*scale)/2;y=(h-(t+b)*scale)/2+(topInset-bottomInset)/2
    viewReady=true;manual=stableCamera;move()
  }
  function zoom(factor,px=root.clientWidth/2,py=root.clientHeight/2){
    const s=clamp(scale*factor,.025,6)
    x=px-(px-x)*s/scale;y=py-(py-y)*s/scale;scale=s
    viewReady=true;manual=true;move();if(nodes.some(p=>p.card))dynamics(nodes.filter(p=>p.card).map(p=>p.id));if(stableCamera)changed({camera:true})
  }
  function ensure(p){
    if(!p||holdView)return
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
    const [width,height]=layoutSize()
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
        Math.hypot(n.x-q.x,n.y-q.y)>=p.r+n.r+22)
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
    const [width,height]=layoutSize()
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
              const ox=p.r+q.r+22-Math.abs(dx),oy=p.r+q.r+22-Math.abs(dy)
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
  // Live, damped force simulation: only glyphs/cards exert collision forces.
  // A weak positional memory and independent range boundaries limit drift.
  let dynamicLayout=true,raf=0,sim=null,forceMemory=null,settledConstraint=null,externalMoving=new Set();
  function stopPhysics(){cancelAnimationFrame(raf);raf=0;sim=null;root.dataset.physicsRunning='false'}
  function sameSettledGeometry(){return settledConstraint&&settledConstraint.points.size===nodes.length&&nodes.every(p=>{const q=settledConstraint.points.get(p.id);return q&&p.x===q.x&&p.y===q.y})}
  function recordConstraintBaseline(){
    if(sim||sameSettledGeometry())return;
    settledConstraint={points:new Map(nodes.map(p=>[p.id,{x:p.x,y:p.y}])),free:new Set(nodes.filter(p=>!pins.has(p.id)&&!p.compact).map(p=>p.id))};
  }
  function resumeConstraints(ids){
    if(!ids.length||!dynamicLayout)return false;
    // Fixing and unfixing an already stationary free vertex changes the
    // constraint, not the energy or the stored rest positions.
    if(!sim&&sameSettledGeometry()&&ids.every(id=>settledConstraint.free.has(id)))return false;
    return dynamics(ids,{constraintOnly:true});
  }
  function dynamics(seeds,{constraintOnly=false}={}){
    if(!dynamicLayout||!seeds.length||!nodes.length)return false;
    const at=new Map();for(const r of regions)for(const id of r.members)if(!at.has(id))at.set(id,r.id);
    const allowed=new Set(seeds.map(id=>at.get(id)));
    const previous=sim,signature=JSON.stringify(nodes.map(p=>[p.id,at.get(p.id),p.compact,!!p.explicit]));
    if(constraintOnly&&forceMemory?.signature===signature){
      const {home,centers}=forceMemory;
      if(previous){for(const k of allowed)previous.allowed.add(k);previous.quiet=0;return true}
      sim={at,allowed,home,centers,age:0,quiet:0,last:0,frames:0,labels:0};
      for(const p of nodes){p.vx=p.vy=0}
      root.dataset.physicsRunning='true';root.dataset.physicsFrames='0';if(!raf)raf=requestAnimationFrame(physicsFrame);return true
    }
    settledConstraint=null;
    const groups=new Map(),centers=new Map();
    for(const p of nodes){const k=at.get(p.id);(groups.get(k)||groups.set(k,[]).get(k)).push(p)}
    const quantile=(xs,q)=>{const a=xs.slice().sort((a,b)=>a-b);return a[Math.floor((a.length-1)*q)]};
    for(const [k,ps] of groups){
      if(ps.length<2)continue;
      const linked=ps.filter(p=>p.near.size>0);
      const core=linked.length>=2?linked:ps;
      const cx=quantile(core.map(p=>p.x),.5),cy=quantile(core.map(p=>p.y),.5);
      const radius=Math.max(140,quantile(core.map(p=>Math.hypot(p.x-cx,p.y-cy)),.65)+100,Math.sqrt(core.length)*43);
      centers.set(k,{x:cx,y:cy,radius});
    }
    const home=new Map(nodes.map(p=>[p.id,{x:p.x,y:p.y}]));
    forceMemory={signature,home,centers};
    sim={at,allowed,home,centers,age:0,quiet:0,last:previous?.last||0,frames:previous?.frames||0,labels:previous?.labels||0};
    if(!previous)for(const p of nodes){p.vx=0;p.vy=0}
    root.dataset.physicsRunning='true';root.dataset.physicsFrames=String(sim.frames);
    if(!raf)raf=requestAnimationFrame(physicsFrame);
    return true;
  }
  function physicsFrame(now){
    raf=0;if(!sim||!dynamicLayout||!nodes.length)return stopPhysics();
    const st=sim,dt=st.last?Math.min(1.6,Math.max(.35,(now-st.last)/16.67)):1;st.last=now;st.age+=dt;
    const frozen=p=>pins.has(p.id)||p.compact||externalMoving.has(p.id)||regions.length&&!st.allowed.has(st.at.get(p.id))||drag?.moving?.some(m=>m.id===p.id)&&drag?.movingEntity;
    const acc=new Map(nodes.map(p=>[p.id,{x:0,y:0}]));
    const add=(p,fx,fy)=>{if(!frozen(p)){const f=acc.get(p.id);f.x+=fx;f.y+=fy}};
    const extent=p=>p.card&&p.bounds?{x:p.bounds.w/2,y:p.bounds.h/2}:{x:p.r*(p.glyphScale||1),y:p.r*(p.glyphScale||1)};
    const ext=new Map(nodes.map(p=>[p.id,extent(p)]));
    for(const p of nodes){
      const a=st.home.get(p.id),c=st.centers.get(st.at.get(p.id));
      // Local position memory, but do not tether an outlier to an arbitrarily
      // distant drop point. Clamp only the spring's anchor, never the vertex.
      if(a){
        let hx=a.x,hy=a.y;
        if(c){const dx=hx-c.x,dy=hy-c.y,d=Math.hypot(dx,dy);if(d>c.radius){hx=c.x+dx*c.radius/d;hy=c.y+dy*c.radius/d}}
        add(p,(hx-p.x)*.005,(hy-p.y)*.005);
      }
      if(c){const dx=c.x-p.x,dy=c.y-p.y,d=Math.hypot(dx,dy)||1;
        const f=Math.min(55,d*.0012+Math.max(0,d-c.radius)*.018);
        add(p,dx/d*f,dy/d*f);
      }
    }
    for(const {a,b} of edges){
      if(regions.length&&st.at.get(a.id)!==st.at.get(b.id))continue;
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len,A=ext.get(a.id),B=ext.get(b.id);
      const target=Math.max(a.ground||b.ground?90:126,(A.x+B.x)*Math.abs(ux)+(A.y+B.y)*Math.abs(uy)+60);
      const f=Math.max(-7,Math.min(48,(len-target)*.032));add(a,ux*f,uy*f);add(b,-ux*f,-uy*f);
    }
    // Uniform grid with an influence radius, not text rectangles.
    // At most the visible active range participates; fixed objects are obstacles.
    const cells=new Map(),cell=270;
    for(const p of nodes){const A=ext.get(p.id),reach=Math.max(A.x,A.y)+135;
      for(let i=Math.floor((p.x-reach)/cell);i<=Math.floor((p.x+reach)/cell);i++)
      for(let j=Math.floor((p.y-reach)/cell);j<=Math.floor((p.y+reach)/cell);j++){const k=i+','+j;(cells.get(k)||cells.set(k,[]).get(k)).push(p)}
    }
    const seen=new Set();let conflicts=0,locked=0;
    for(const bucket of cells.values())for(let i=0;i<bucket.length;i++)for(let j=0;j<i;j++){
      const a=bucket[j],b=bucket[i],k=a.id+'\0'+b.id;if(seen.has(k))continue;seen.add(k);
      if(frozen(a)&&frozen(b))continue;
      let dx=b.x-a.x,dy=b.y-a.y;if(Math.hypot(dx,dy)<.01){dx=a.id<b.id?1:-1;dy=.4}
      const len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,A=ext.get(a.id),B=ext.get(b.id);
      // General repulsion gives room below each glyph without treating its
      // label as a rigid body; contact uses circle/rectangle extents only.
      const distance=Math.max(0,len-((A.x+B.x)*Math.abs(ux)+(A.y+B.y)*Math.abs(uy)));
      let fx=ux*Math.max(0,(150-distance)*.018),fy=uy*Math.max(0,(150-distance)*.018);
      const ox=A.x+B.x+10-Math.abs(dx),oy=A.y+B.y+10-Math.abs(dy);
      if(ox>0&&oy>0){
        conflicts++;
        if(a.card||b.card){if(ox<oy)fx+=Math.sign(dx)*Math.min(18,ox*.25);else fy+=Math.sign(dy)*Math.min(18,oy*.25)}
        else{const overlap=Math.max(0,A.x+B.x+10-len);fx+=ux*overlap*.23;fy+=uy*overlap*.23}
      }
      add(a,-fx,-fy);add(b,fx,fy);
    }
    let speed=0,moved=0;
    for(const p of nodes){
      if(frozen(p)){p.vx=p.vy=0;continue}
      const f=acc.get(p.id),damp=Math.pow(.82,dt);
      if(Math.hypot(f.x,f.y)<.038&&Math.hypot(p.vx||0,p.vy||0)<.16){p.vx=p.vy=0;continue}
      const ramp=Math.max(1,Math.hypot(f.x,f.y)/14);p.vx=((p.vx||0)+f.x/ramp*dt)*damp;p.vy=((p.vy||0)+f.y/ramp*dt)*damp;
      const cap=Math.max(1,Math.hypot(p.vx,p.vy)/48);p.vx/=cap;p.vy/=cap;
      p.x+=p.vx*dt;p.y+=p.vy*dt;const v=Math.hypot(p.vx,p.vy);speed=Math.max(speed,v);if(v>.1)moved++;
    }
    st.frames++;root.dataset.physicsFrames=String(st.frames);root.dataset.dynamicConflicts=String(conflicts);root.dataset.dynamicMoved=String(moved);
    // Render motion on each animation frame; expensive label packing is
    // throttled, then recomputed at rest. No history entry per frame.
    draw(true);if(now-st.labels>125&&!drag){st.labels=now;drawRegions();drawSemantic();drawOverview();annotate()}
    st.quiet=speed<.16?st.quiet+dt:0;
    if((st.quiet>20||st.age>420)&&!(drag?.movingEntity)&&!externalMoving.size){stopPhysics();settledConstraint=null;recordConstraintBaseline();remember();routeEdges();if(!manual&&!stableCamera)fit();else{draw();annotate()}changed({physicsSettled:true});return}
    raf=requestAnimationFrame(physicsFrame);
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
    if(root.style.visibility==='hidden')return;
    if(!nodes.length){tier=scale<.63?'far':scale>1.82?'read':'map';root.dataset.tier=tier;root.dataset.scale=scale.toFixed(3);const badge=document.getElementById('zoom-tier');if(badge)badge.textContent=({far:'远览',map:'地图',read:'阅读'}[tier])+' · '+Math.round(scale*100)+'%';return}
    if(!nodes.every(p=>Number.isFinite(p.x)&&p.glyphEl))return;
    tier=scale<.63?'far':scale>1.82?'read':tier==='far'&&scale<.78?'far':tier==='read'&&scale>1.56?'read':'map';
    root.dataset.tier=tier;root.dataset.scale=scale.toFixed(3);
    const glyph=tier==='far'?clamp(.42/scale,1,2.8):clamp(1.25/scale,.18,1);
    root.style.setProperty('--glyph-scale',glyph);
    for(const p of nodes){
      p.glyphScale=p.compact?glyph*.64:glyph;p.glyphEl?.setAttribute('transform','scale('+p.glyphScale+')');
      const showMark=tier!=='far'&&!p.compact&&!p.pending&&2*p.r*p.glyphScale*scale>=14;
      if(showMark&&!p.typeMark&&p.visualKey)p.typeMark=atlasDrawTypeMark(svg,p.glyphEl,p.visualKey,p.r,p.color);
      p.el.classList.toggle('atlas-detailed',!!p.typeMark&&showMark);
      if(p.typeMark)p.typeMark.setAttribute('display',showMark?'':'none');

      const mode=tier==='far'||p.compact?null:p.explicit?'explicit':tier==='read'&&autoEnabled&&p===focus&&!p.noAuto?'auto':null;
      setCard(p,mode);
    }
    const cards=nodes.filter(p=>p.card),overlapIds=new Set();
    for(let i=0;i<cards.length;i++)for(let j=0;j<i;j++)if(intersection(rect(cards[i]),rect(cards[j]))>1){overlapIds.add(cards[i].id);overlapIds.add(cards[j].id);}
    for(const p of nodes)p.el.classList.toggle('overlap',overlapIds.has(p.id));
    // Selected content goes on top. No position shifting, no viewport-dependent hiding.
    if(!drag){for(const p of cards.filter(p=>p!==focus))if(p.el!==world.lastChild)world.append(p.el);if(focus?.card&&focus.el!==world.lastChild)world.append(focus.el)}
    const badge=document.getElementById('zoom-tier');if(badge){badge.textContent=({far:'远览',map:'地图',read:'阅读'}[tier])+' · '+Math.round(scale*100)+'%'+(overlapIds.size?' · '+overlapIds.size+' 重叠':'')+(+root.dataset.dynamicLocked>0?' · 间距受限':'');badge.title='卡片参与动态排布；固定点与图章不自动移动。若固定对象相叠，可解除固定或手动移动。';}
    root.dataset.overlaps=String(overlapIds.size);root.dataset.dynamicLayout=String(dynamicLayout);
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
    const boxes=ps.map(p=>{if(p.explicit&&!p.compact&&p.bounds)return rect(p,true);return p.compact?{x:p.x-16,y:p.y-22,w:32,h:44}:{x:p.x-Math.max(24,p.w),y:p.y-22,w:Math.max(48,2*p.w),h:56}});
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
  function draw(animating=false){
    positionExtras();
    if(!animating)drawRegions();for(const p of nodes)p.el.setAttribute('transform','translate('+p.x+' '+p.y+')');drawStamps()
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
    if(!animating){drawSemantic();if(densityMode&&drag?.moved)annotate()}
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
    const boxes=nodes.map(p=>p.card&&p.bounds?[x+p.x*scale,y+p.y*scale,p.bounds.w/2*scale,p.bounds.h/2*scale]:[x+(p.x)*scale,y+(p.y+(p.r+12)*(p.glyphScale||1))*scale,p.w*(p.glyphScale||1)*scale,15*(p.glyphScale||1)*scale]);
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
      const showArrow=(!(e.a.compact&&e.b.compact)||active)&&['reference','asserted'].includes(e.sense);
      if(showArrow)e.el.setAttribute('marker-end','url(#'+(e.sense==='reference'?'ref':'end')+(active?1:e.kind==='uses'?2:0)+')');else e.el.removeAttribute('marker-end')
    }
    drawStamps();annotate()
  }
  let tipKey='';
  function tooltip(e,data){
    const structured=data&&typeof data==='object',key=structured?JSON.stringify(data):String(data||'');
    if(key!==tipKey||!tip.children.length){
      tipKey=key;tip.replaceChildren();tip.classList.toggle('atlas-hover-card',structured);
      const add=(tag,cls,text,parent=tip)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;parent.append(el);return el};
      if(!structured)tip.textContent=key;
      else{
        const kind=add('div','hover-kind');const dot=add('i','hover-domain-dot',null,kind);dot.style.setProperty('--hover-domain',data.tone||'var(--blue)');add('span','',data.kind,kind);if(data.pinned)add('span','', ' · 已固定',kind);
        add('div','hover-title',data.title);
        const meta=add('div','hover-meta');const row=(name,value)=>{if(value){const item=add('div','',null,meta);add('b','',name,item);add('span','',value,item)}};
        row('领域',data.topic);row('署名 / 来源',[data.role,data.source].filter(Boolean).join(' · '));
        if(data.status?.length){const st=add('div','hover-status '+(data.statusTone||'neutral'));add('b','','记录状态',st);for(const v of data.status.slice(0,3))add('span','',v,st)}
      }
    }
    tip.hidden=false
    const viewport=root.getBoundingClientRect(),tw=tip.offsetWidth,th=tip.offsetHeight;
    const px=e.clientX-viewport.left,py=e.clientY-viewport.top;
    const candidates=[[px+16,py+15],[px-tw-16,py+15],[px+16,py-th-15],[px-tw-16,py-th-15],[px-tw/2,py-th-18],[px-tw/2,py+18]]
      .map(([u,v])=>({x:clamp(u,5,Math.max(5,viewport.width-tw-6)),y:clamp(v,4,Math.max(4,viewport.height-th-6)),w:tw,h:th}));
    let best=null,bestScore=Infinity;
    for(const q of candidates){
      let score=Math.hypot(q.x+tw/2-px,q.y+th/2-py)*.5;
      // Avoid covering a nearby visible object or its expanded card; use
      // already-known world geometry rather than repeatedly measuring DOM.
      for(const p of nodes){
        const rx=(p.r+7)*(p.glyphScale||1),b=p.card&&p.bounds?p.bounds:{x:-Math.max(rx,densityMode||p.compact?rx:p.w*(p.glyphScale||1)),y:-rx,w:2*Math.max(rx,densityMode||p.compact?rx:p.w*(p.glyphScale||1)),h:2*rx+(densityMode||p.compact?0:18*(p.glyphScale||1))};
        const ob={x:x+(p.x+b.x)*scale,y:y+(p.y+b.y)*scale,w:b.w*scale,h:b.h*scale};
        score+=intersection(q,ob)*(p===hover||p===focus?6:p.card?3:1);
      }
      // Keep the pointer outside the bubble even at viewport edges.
      if(px>=q.x&&px<=q.x+tw&&py>=q.y&&py<=q.y+th)score+=100000;
      if(score<bestScore){bestScore=score;best=q}
    }
    tip.style.left=best.x+'px';tip.style.top=best.y+'px';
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
    stopPhysics();remember();const oldMap=new Map(nodes.map(p=>[p.id,p]));const same=items.length===nodes.length&&items.every(p=>oldMap.has(p.id));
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
      const el=svg(world,'path',{class:'edge '+link.style,fill:'none','data-record-id':link.recordId||'','data-projection':link.projection?'line-to-question':'','data-from':link.from,'data-to':link.to,'data-edge-layer':link.layer||'','data-edge-type':link.name||'','data-edge-role':link.rawRole||link.kind||'','data-edge-sense':link.sense,'data-edge-full-label':link.fullName||link.name})
      const edge={a,b,el,kind:link.kind,name:link.name,fullName:link.fullName,sense:link.sense}
      edges.push(edge);pairs.get(key).push(edge)
    }
    for(const group of pairs.values())group.forEach((e,i)=>{
      e.base=(i-(group.length-1)/2)*34*(e.a===group[0].a?1:-1)
    })
    for(const p of nodes){
      const r=p.r=p.ground?7:Math.min(14,8+1.1*p.near.size)
      const g=p.el=svg(world,'g',{class:'node'+(p.compact?' compact-node':'')+(p.ground?' premise':'')+(p.pending?' pending':''),
        role:'button',tabindex:0,'aria-label':p.description,'data-id':p.id,'data-kind':p.objKind,'data-visual-key':p.visualKey||'unknown','data-visual-origin':p.visualOrigin||'unknown','data-visual-family':atlasTypeSpec(p.visualKey)?.shape==='capsule'?'relation':'object'})
      g.style.setProperty('--tone',p.color)
      const glyph=p.glyphEl=svg(g,'g',{class:'node-glyph'});svg(glyph,'circle',{r:r+7,class:'ring'})
      if(atlasTypeSpec(p.visualKey)?.shape==='capsule')svg(glyph,'rect',{x:-r,y:-r*.65,width:r*2,height:r*1.30,rx:r*.65,class:'dot'});
      else if(p.visualKey==='judge')svg(glyph,'path',{d:'M-'+r+' -'+r+'H'+r+'V'+(r*.40)+'L0 '+r+' -'+r+' '+(r*.40)+'Z',class:'dot'});
      else if(p.visualKey==='amend')svg(glyph,'path',{d:'M-'+(r*.55)+' -'+r+'H'+(r*.55)+'L'+r+' -'+(r*.55)+'V'+(r*.55)+'L'+(r*.55)+' '+r+'H-'+(r*.55)+'L-'+r+' '+(r*.55)+'V-'+(r*.55)+'Z',class:'dot'});
      else if(p.visualKey==='sr.paragraph')svg(glyph,'rect',{x:-r,y:-r,width:r*2,height:r*2,rx:3,class:'dot'});
      else if(p.objKind==='ground'||p.objKind==='use')svg(glyph,'rect',{x:-7,y:-7,width:14,height:14,rx:2,transform:'rotate(45)',class:'dot'});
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
        p.hitEl=svg(glyph,'rect',{fill:'transparent',class:'node-hit',x:-16,y:r+3,height:19})
        p.nameEl=svg(glyph,'text',{class:'name',x:0,y:r+16},p.title)
        p.nameEl.style.display='block';
      }
      if(p.explicit)svg(glyph,'path',{d:'M-5 -3h10v6h-10z',class:'prepared-mark',transform:'translate(0 '+(-r-6)+')'});
      if(p.preview){
        p.makeCard=()=>{
        const cg=p.cardEl=svg(g,'g',{class:'card-content',hidden:''});
        const saved=cardSizes.get(p.id)||{w:150,h:94,font:11};
        const bg=svg(cg,'rect',{class:'morph-card content-card',rx:7}),accent=svg(cg,'rect',{class:'morph-card-accent',x:4,y:9,width:1.7,rx:.85,'pointer-events':'none'});
        const fo=svg(cg,'foreignObject',{class:'card-html',x:8,y:3});
        const html=document.createElement('div');html.className='mini-card';fo.append(html);
        const header=document.createElement('div');header.className='mini-card-header';html.append(header);
        const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','-12 -12 24 24');icon.classList.add('mini-type-icon');header.append(icon);
        atlasDrawTypeShape(svg,icon,p.visualKey,8,p.color,{pending:p.pending});atlasDrawTypeMark(svg,icon,p.visualKey,7,p.color,{pending:p.pending});
        const kind=document.createElement('span');kind.className='mini-kind';kind.textContent=p.preview.kind;kind.title=p.preview.kind+' · '+(p.preview.role||'');header.append(kind);
        const buttons=document.createElement('div');buttons.className='mini-card-buttons';header.append(buttons);
        const body=document.createElement('div');body.className='mini-card-body';body.tabIndex=0;html.append(body);
        const title=document.createElement('b');title.textContent=p.preview.title;body.append(title);
        if(p.preview.text&&p.preview.text!==p.preview.title){const t=document.createElement('div');t.textContent=p.preview.text;body.append(t)}
        const foot=document.createElement('small');foot.className='mini-card-foot';body.append(foot);p.cardBadge=foot;
        // Eight invisible window-style hit strips, entirely outside the scrollport.
        // Their geometry is kept in sync with the actual card rectangle.
        const handles=[];
        const dirs=[['n',0,-1,'上边'],['s',0,1,'下边'],['w',-1,0,'左边'],['e',1,0,'右边'],['nw',-1,-1,'左上角'],['ne',1,-1,'右上角'],['sw',-1,1,'左下角'],['se',1,1,'右下角']];
        for(const [dir,hx,hy,label] of dirs){
          const el=svg(cg,'path',{class:'card-resize-edge','aria-label':'调整卡片'+label,role:'button',tabindex:dir==='se'?0:-1,'data-card-resize':dir});
          handles.push({dir,hx,hy,el});
        }
        const update=()=>{
          const {w,h,font}=saved;p.bounds={x:-w/2,y:-h/2,w,h};cardSizes.set(p.id,saved);
          for(const el of [bg,accent,fo]){el.setAttribute('height',el===fo?h-6:el===accent?Math.max(1,h-18):h);if(el!==accent)el.setAttribute('width',el===fo?w-12:w)}
          cg.setAttribute('transform','translate('+p.bounds.x+' '+p.bounds.y+')');html.style.fontSize=font+'px';html.classList.toggle('compact-controls',w-12<font*8);
          // Stroke hit zone never enters the foreignObject (x=8..w-4, y=3..h-3).
          for(const {el,hx,hy} of handles){
            const pad=5,corner=10;
            let d;
            if(hx&&hy){
              // L-shaped corner target, wholly exterior to the card body.
              const cx=hx<0?0:w,cy=hy<0?0:h;
              const points=[[pad,pad],[-corner,pad],[-corner,-1],[-1,-1],[-1,-corner],[pad,-corner]].map(([x,y])=>[cx+x*hx,cy+y*hy]);
              d='M'+points.map(q=>q.join(' ')).join('L')+'Z';
            }else if(hx){const xx=hx<0?-pad:w-1;d='M'+xx+' '+corner+'h'+(pad+1)+'v'+Math.max(1,h-2*corner)+'h-'+(pad+1)+'Z'}
            else{const yy=hy<0?-pad:h-1;d='M'+corner+' '+yy+'h'+Math.max(1,w-2*corner)+'v'+(pad+1)+'h-'+Math.max(1,w-2*corner)+'Z'}
            el.setAttribute('d',d);
          }
        };
        const action=(label,tip,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.title=tip;b.setAttribute('aria-label',tip);buttons.append(b);b.onclick=e=>{e.stopPropagation();fn()};return b};
        action('−','缩小卡片文字与图标',()=>{saved.font=clamp(saved.font-1,8,20);update()});
        action('+','放大卡片文字与图标',()=>{saved.font=clamp(saved.font+1,8,20);update()});
        action('↗','阅读全文',()=>choose(p.id,{action:'read'}));
        action('×','收起内容',()=>choose(p.id,{action:'collapse'}));
        html.addEventListener('pointerdown',e=>{if(e.button===0&&!e.altKey&&(e.target.closest('.mini-card-body,.mini-card-buttons')||header.scrollHeight>header.clientHeight&&e.target===header&&e.clientX>header.getBoundingClientRect().left+header.clientWidth))e.stopPropagation()});
        html.addEventListener('wheel',e=>{if(!e.ctrlKey)e.stopPropagation()},{passive:true});
        // Free card: opposite edge/corner stays where it was during the gesture.
        // A fixed vertex or stamp retains its anchor, so it expands symmetrically.
        const resizeFrom=(start,hx,hy,dx,dy)=>{
          const factor=start.fixed?2:1;
          saved.w=hx?clamp(start.w+factor*hx*dx,92,420):start.w;
          saved.h=hy?clamp(start.h+factor*hy*dy,62,380):start.h;
          if(!start.fixed){p.x=start.px+hx*(saved.w-start.w)/2;p.y=start.py+hy*(saved.h-start.h)/2}
          update();draw(true);
        };
        for(const {el,hx,hy} of handles){
          const begin=()=>({px:p.x,py:p.y,w:saved.w,h:saved.h,fixed:pins.has(p.id)||stamps.some(s=>s.members.includes(p.id))});
          el.onpointerdown=e=>{
            if(e.button!==0)return;e.stopPropagation();e.preventDefault();stopPhysics();tip.hidden=true;
            const start={...begin(),x:e.clientX,y:e.clientY};el.setPointerCapture(e.pointerId);
            el.onpointermove=ev=>resizeFrom(start,hx,hy,(ev.clientX-start.x)/scale,(ev.clientY-start.y)/scale);
            const end=()=>{el.onpointermove=null;el.onpointerup=null;el.onpointercancel=null;el.onlostpointercapture=null;remember();dynamics([p.id]);changed()};el.onpointerup=end;el.onpointercancel=end;el.onlostpointercapture=end;
          };
          el.onkeydown=e=>{
            if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.stopPropagation();e.preventDefault();stopPhysics();
            resizeFrom(begin(),hx,hy,e.key==='ArrowLeft'?-10:e.key==='ArrowRight'?10:0,e.key==='ArrowUp'?-10:e.key==='ArrowDown'?10:0);remember();dynamics([p.id]);changed();
          };
        }
        update();p.makeCard=null;
        };
        if(p.explicit)p.makeCard();
      }
      if(densityMode)g.classList.add('density-node');
      g.onpointermove=e=>{
        if(drag||e.pointerType==='touch')return
        if(hover!==p){hover=p;p.hoverFromLabel=!!e.target.closest('.density-label');highlight()}
        if(p.card){tip.hidden=true;return}tooltip(e,describe(p.id))
      }
      g.onpointerleave=clear
      g.onkeydown=e=>{
        if(['Enter',' '].includes(e.key)){e.preventDefault();choose(p.id,{multi:e.shiftKey,expand:e.key===' ',pinTool:createTool==='pin'})}
        if(e.key==='Delete'&&!stamps.some(s=>s.members.includes(p.id))&&pins.delete(p.id)){highlight();changed();resumeConstraints([p.id])}
      }
      g.onfocus=()=>ensure(p)

    }
    // Read all text metrics before writing any hit boxes.
    for(const p of nodes)if(p.nameEl){const prior=p.nameEl.style.fontFamily;p.nameEl.style.fontFamily='system-ui,Microsoft YaHei,sans-serif';p.w=Math.max(18,p.nameEl.getComputedTextLength()/2+5);p.nameEl.style.fontFamily=prior;}
    for(const p of nodes)if(p.nameEl){p.nameEl.style.display='';p.hitEl.setAttribute('width',2*p.w);p.hitEl.setAttribute('x',-p.w)}
    for(const p of nodes.filter(n=>n.card))world.append(p.el);
    focus=byId.get(selected);hover=null;
    const recover=keep&&items.length&&items.every(n=>locations.has(n.id));
    // The first draw after restore/undo is exact. Subsequent disturbances
    // reheat the local solver, not the seed-based global layout.
    const disturbed=oldMap.size?nodes.filter(p=>!oldMap.has(p.id)||oldMap.get(p.id).explicit!==p.explicit||oldMap.get(p.id).compact!==p.compact).map(p=>p.id):[];
    if(recover){for(const p of nodes)Object.assign(p,locations.get(p.id));dynamics(disturbed);routeEdges();if(!same)keepOrFit();else move();remember()}
    else if(keep&&nodes.some(p=>locations.has(p.id))){
      // Preserve all old nodes in world coordinates, seed only newly visible ones near connected points.
      let i=0;for(const p of nodes){if(locations.has(p.id))Object.assign(p,locations.get(p.id));else{
        const near=[...p.near].map(q=>locations.get(q.id)).filter(Boolean);const anchor=near[0]||{x:0,y:0};
        let angle=(++i)*2.399963;let radius=110 + 22*Math.floor(i/5);let tries=0;
        do{p.x=anchor.x+Math.cos(angle)*radius;p.y=anchor.y+Math.sin(angle)*radius;angle+=.91;radius+=12;tries++}
          while(tries<35&&nodes.some(q=>q!==p&&Number.isFinite(q.x)&&Math.hypot(p.x-q.x,p.y-q.y)<70));
      }}
      dynamics(disturbed);routeEdges();remember();keepOrFit();
    }else if(nodes.length){layout();dynamics(nodes.map(p=>p.id))}else move();clear()

  }
  root.onwheel=e=>{
    if(e.target.closest('.mini-card-body')&&!e.ctrlKey)return;
    e.preventDefault()
    const box=root.getBoundingClientRect()
    zoom(Math.exp(-clamp(e.deltaY,-160,160)*.002),e.clientX-box.left,e.clientY-box.top)
    tip.hidden=true
  }
  const distance=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)||1}
  root.onpointerdown=e=>{
    if(e.button!==0&&e.button!==1)return
    e.preventDefault();if(e.button===1){manual=true;viewReady=true}remember();
    // The responsive label layer may be repacked by clear(). Resolve the
    // pointer target while it is still attached so label click/drag keeps
    // exactly the same node and action as glyph click/drag.
    const target=e.target,nodeId=target.closest('.node')?.dataset.id,regionHandle=target.closest('[data-region-handle]')?.dataset.regionHandle,landmark=target.closest('[data-landmark]')?.dataset.landmark,action=target.closest('[data-node-action]')?.dataset.nodeAction;
    root.setPointerCapture(e.pointerId)
    root.focus({preventScroll:true});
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
    const box=e.button===0&&!e.altKey&&e.pointerType!=='touch'&&!placement&&['select','pin'].includes(createTool)&&(createTool==='pin'||e.shiftKey||!p&&!region);
    const movingEntity=e.button===0&&!box&&!!(p||region)&&!placement;
    drag={pan:e.button===1,box,movingEntity,cameraX:x,cameraY:y,blank:!nodeId&&!regionHandle&&!landmark&&!action&&!target.closest('.edge,.stamp-name,.density-edge-caption'),p,region,semanticKey,localReading,sx:e.clientX,sy:e.clientY,x:p?p.x:x,y:p?p.y:y,moving,multi:e.shiftKey,nodeAction}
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
    if(!drag||drag.nodeAction&&!drag.pan)return
    const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy
    if(!drag.moved && Math.hypot(dx,dy)<5)return
    const firstMove=!drag.moved;drag.moved=true
    const p=drag.p
    if(drag.pan||(!drag.box&&!drag.movingEntity)){root.classList.add('panning');x=drag.cameraX+dx;y=drag.cameraY+dy;viewReady=true;manual=true;move();return}
    if(drag.box){root.classList.add('boxing');const r=root.getBoundingClientRect();
      if(!drag.marquee)drag.marquee=svg(root,'rect',{class:'marquee'});
      for(const [k,v] of Object.entries({x:Math.min(drag.sx,e.clientX)-r.left,y:Math.min(drag.sy,e.clientY)-r.top,width:Math.abs(dx),height:Math.abs(dy)}))drag.marquee.setAttribute(k,v);
      return;
    }
    if(p||drag.region){
      if(p&&world.lastChild!==p.el)world.append(p.el)
      manual=true;
      for(const m of drag.moving){const pos={x:m.x+dx/scale,y:m.y+dy/scale};locations.set(m.id,pos);if(pins.has(m.id))pins.set(m.id,pos);const q=byId.get(m.id);if(q){Object.assign(q,pos);q.el.classList.toggle('pinned',pins.has(m.id))}}
      // While dragging a fixed object, nearby free objects yield immediately.
      if(firstMove||!sim)dynamics(drag.moving.map(m=>m.id));draw();if(!densityMode)captions.replaceChildren()
    }else{x=drag.x+dx;y=drag.y+dy;viewReady=true;manual=true;move()}
  }
  root.onpointerup=root.onpointercancel=root.onlostpointercapture=e=>{
    if(!pointers.delete(e.pointerId))return
    const last=drag;drag=null
    root.classList.remove('panning','boxing');last?.marquee?.remove();
    if(last?.pan){if(last.moved)changed({camera:true});return}
    if(last?.box&&last.moved){
      if(e.type!=='pointerup')return;
      const b=root.getBoundingClientRect(),left=Math.min(last.sx,e.clientX)-b.left,right=Math.max(last.sx,e.clientX)-b.left,top=Math.min(last.sy,e.clientY)-b.top,bottom=Math.max(last.sy,e.clientY)-b.top;
      const ids=nodes.filter(p=>{const q=rect(p);return x+(q.x+q.w)*scale>=left&&x+q.x*scale<=right&&y+(q.y+q.h)*scale>=top&&y+q.y*scale<=bottom}).map(p=>p.id);
      if(createTool==='pin'){const target=ids.filter(id=>!stamps.some(s=>s.members.includes(id)));const on=target.some(id=>!pins.has(id));if(on)recordConstraintBaseline();const changedIds=target.filter(id=>pins.has(id)!==on);for(const id of changedIds){const p=byId.get(id);if(on){pins.set(id,{x:p.x,y:p.y});p.vx=p.vy=0}else pins.delete(id)}highlight();if(changedIds.length)changed();document.getElementById('create-tip').textContent=(on?'批量固定 ':'批量解除 ')+target.length+' 项 · Esc 退出';if(!on)resumeConstraints(changedIds)}
      else{if(!last.multi)multi.clear();for(const id of ids)multi.add(id);selectAnnotationsBox({left:left+b.left,right:right+b.left,top:top+b.top,bottom:bottom+b.top},last.multi);boxSelection([...multi])}
      return
    }
    if(last?.moved||e.type!=='pointerup')writingTap(e,false);
    if(last?.moved){remember();if(last.movingEntity&&(last.p||last.region)){dynamics(last.moving.map(m=>m.id));routeEdges();placeCards();draw();annotate();changed()}else if(stableCamera)changed({camera:true});else changed()}
    if(last&&!last.moved&&e.type==='pointerup'){
      if(placement){const q=placement,box=root.getBoundingClientRect(),at={x:(e.clientX-box.left-x)/scale,y:(e.clientY-box.top-y)/scale};cancelPlacement();viewReady=true;q.commit(at);return}
      if(writingTap(e,last.blank))return;
      if(last.semanticKey){activateLandmark(last.semanticKey);return}
      if(last.localReading){pinSemantic(last.localReading);return}
      if(last.region){fit(last.region.members);if(stableCamera)changed({camera:true});return}
      const id=last.p?.id
      if(last.multi){if(id)choose(id,{multi:true});return}
      if(createTool==='pin'&&id){choose(id,{pinTool:true});return}
      if(last.nodeAction){choose(id,{action:last.nodeAction});return}
      if(last.p&&!last.p.compact&&!multiMode&&tier==='far'){
        zoom(.85/scale,x+last.p.x*scale,y+last.p.y*scale)
      }
      if(!id){if(!multiMode)clearSelection();return}
      choose(id,{pointer:true,expand:!!last.p&&!last.p.compact&&!last.p.explicit&&(!last.p.card||last.p.mode==='auto')})
    }
  }
  const keys=new Set(),keyDirs={w:[0,1],a:[1,0],s:[0,-1],d:[-1,0],arrowup:[0,1],arrowleft:[1,0],arrowdown:[0,-1],arrowright:[-1,0]};let keyFrame=0;
  function keyPan(){keyFrame=0;if(!keys.size)return;let dx=0,dy=0;for(const k of keys){dx+=keyDirs[k][0];dy+=keyDirs[k][1]}const len=Math.hypot(dx,dy)||1;x+=dx/len*9;y+=dy/len*9;manual=true;viewReady=true;move();keyFrame=requestAnimationFrame(keyPan)}
  document.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(!keyDirs[k]||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||root.style.visibility==='hidden'||document.querySelector('dialog[open]')||e.target.closest?.('input,textarea,select,[contenteditable],.mini-card-body,[data-card-resize],#drawer,#nav'))return;e.preventDefault();keys.add(k);if(!keyFrame)keyFrame=requestAnimationFrame(keyPan)});
  document.addEventListener('keyup',e=>{if(keys.delete(e.key.toLowerCase())&&!keys.size)changed({camera:true})});window.addEventListener('blur',()=>{keys.clear();cancelAnimationFrame(keyFrame);keyFrame=0});
  root.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault()});
  new ResizeObserver(()=>{const [w,h]=size();if(lastViewport&&w===lastViewport[0]&&h===lastViewport[1])return;
 if(stableCamera&&viewReady){if(lastViewport){x+=(w-lastViewport[0])/2;y+=(h-lastViewport[1])/2}move();changed({camera:true})}
 else if(nodes.length){if(manual)move();else fit()}
 if(focus&&!document.getElementById('drawer').hidden){
 const peers=nodes.filter(p=>p===focus||focus.near?.has(p));
 const fits=peers.every(p=>{const b=rect(p,true);return b.x*scale+x>=12&&(b.x+b.w)*scale+x<=w-12&&b.y*scale+y>=12&&(b.y+b.h)*scale+y<=h-12});
 if(!fits||(!stableCamera&&!manual&&scale<.80))fit(peers.map(p=>p.id));
 }}).observe(root)
  return {batch,show,fit,zoom,trace,camera,preserveView,
    point(id){const p=byId.get(id);return p&&{x:p.x,y:p.y}},
    beginSelectionMove(ids){
      const moving=new Set(ids.filter(id=>byId.has(id)));
      for(const st of stamps)if(st.members.some(id=>moving.has(id)))for(const id of st.members)if(byId.has(id))moving.add(id);
      const start=[...moving].map(id=>{const p=byId.get(id);return {id,x:p.x,y:p.y,pinned:pins.has(id)}});
      externalMoving=new Set(start.map(q=>q.id));manual=true;viewReady=true;
      return start;
    },
    previewSelectionMove(start,dx,dy){
      for(const q of start){const p=byId.get(q.id);if(!p)continue;const v={x:q.x+dx,y:q.y+dy};Object.assign(p,v);locations.set(q.id,v);if(q.pinned)pins.set(q.id,v);p.vx=p.vy=0}
      draw();annotate();
    },
    finishSelectionMove(start,commit){
      if(!commit)this.previewSelectionMove(start,0,0);
      externalMoving.clear();remember();routeEdges();draw();annotate();
      if(commit&&start.length)dynamics(start.map(q=>q.id));
    },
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
    reset(){stopPhysics();forceMemory=null;settledConstraint=null;externalMoving.clear();cardSizes.clear();pins.clear();stamps=[];locations.clear();cardOffsets.clear();multi.clear();layout();highlight();changed()},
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
    pinMany(ids,on){const valid=ids.filter(id=>byId.has(id)&&!stamps.some(s=>s.members.includes(id))&&pins.has(id)!==on);if(!valid.length)return 0;if(on)recordConstraintBaseline();for(const id of valid){const p=byId.get(id);if(on){pins.set(id,{x:p.x,y:p.y});p.vx=p.vy=0}else pins.delete(id)}highlight();changed();if(!on)resumeConstraints(valid);return valid.length},
    setMulti(ids){if(!multi.size&&!ids.size)return;multi=new Set(ids);highlight()},
    dynamic(){return dynamicLayout},
    setDynamic(enabled){const was=dynamicLayout;dynamicLayout=!!enabled;root.dataset.dynamicLayout=String(dynamicLayout);if(!enabled){stopPhysics();root.dataset.dynamicConflicts='0';root.dataset.dynamicLocked='0'}else if(!was&&dynamics(nodes.map(p=>p.id))){routeEdges();move();changed()}},
    pin(id){const p=byId.get(id);if(!p)return false;if(stamps.some(s=>s.members.includes(id)))return false;if(pins.has(id)){pins.delete(id);if(resumeConstraints([id])){routeEdges();move()}}else{recordConstraintBaseline();pins.set(id,{x:p.x,y:p.y});p.vx=p.vy=0}highlight();changed();return true},
    isPinned(id){return pins.has(id)},
    stampFor(id){return stamps.find(s=>s.members.includes(id))||null},
    getStamps(){return stamps.map(s=>({...s,members:[...s.members]}))},
    lock(ids,name){ids=[...new Set(ids)].filter(id=>byId.has(id));if(ids.length<2||ids.some(id=>stamps.some(s=>s.members.includes(id))))return false;
      recordConstraintBaseline();const id='stamp-'+Date.now()+'-'+Math.floor(Math.random()*9999);stamps.push({id,name,members:ids});for(const k of ids){const p=byId.get(k);pins.set(k,{x:p.x,y:p.y})}highlight();changed();return id},
    release(id){const stamp=stamps.find(s=>s.id===id);if(!stamp)return false;for(const k of stamp.members)pins.delete(k);stamps=stamps.filter(s=>s.id!==id);highlight();changed();resumeConstraints(stamp.members);return true},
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
      stopPhysics();forceMemory=null;settledConstraint=null;externalMoving.clear();cardSizes.clear();
      clearTimeout(lastPinTap?.timer);lastPinTap=null;route=null;semanticHitZones=[];presentationSig='';
      density.clear();densityMode=false;densityMatches.clear();clearSemanticFocus(false);semanticBand=0;exampleBand=false;cancelPlacement();drag=null;pinch=null;pointers.clear();stableCamera=stable;viewReady=false;lastViewport=size();scale=1;x=lastViewport[0]/2;y=lastViewport[1]/2;manual=stable;if(stable)applyCamera(storedCamera||data?.camera);regions=[];locations.clear();pins.clear();cardOffsets.clear();stamps=[];multi.clear();nodes=[];edges=[];byId.clear();anchors.clear();focus=null;hover=null;world.replaceChildren();regionLayer=null;stampLayer=null;regionTitles.replaceChildren();semanticLayer.replaceChildren();overview.replaceChildren();captions.replaceChildren();placementLayer.replaceChildren();landmarkTargets.clear();tip.textContent='';root.dataset.semanticFocus='';root.dataset.dynamicConflicts='0';root.dataset.dynamicLocked='0';root.dataset.dynamicMoved='0';
      if(data){for(const [id,p] of data.locations||[])if(Number.isFinite(p.x)&&Number.isFinite(p.y))locations.set(id,p);for(const [id,p] of data.pins||[])if(Number.isFinite(p.x)&&Number.isFinite(p.y))pins.set(id,p);for(const [id,p] of data.cardOffsets||[])if(Number.isFinite(p.x)&&Number.isFinite(p.y))cardOffsets.set(id,p);stamps=(data.stamps||[]).filter(s=>Array.isArray(s.members)&&s.members.length>1)}
    },
    select(id){focus=byId.get(id);clear();ensure(focus);move()},
    mark(matches){for(const p of nodes)p.el.classList.toggle('hit',matches.has(p.id));if(densityMode){densityMatches=matches;annotate()}}}
}
