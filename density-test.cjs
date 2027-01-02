const {launch,htmlURL}=require('./test-browser.cjs'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{createHash}=require('node:crypto'),{pathToFileURL}=require('node:url');
const file=path.join(__dirname,'test-data','dsh-v7-density-graph-data.json'),raw=JSON.parse(fs.readFileSync(file)),prov=JSON.parse(fs.readFileSync(path.join(__dirname,'test-data','DENSITY-PROVENANCE.json')));
const sha=()=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const measure=page=>page.evaluate(()=>{
 const root=document.getElementById('net'),svg=root.getBoundingClientRect(),inside=r=>r.width>0&&r.height>0&&r.right>svg.left&&r.left<svg.right&&r.bottom>svg.top&&r.top<svg.bottom;
 const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
 const nodes=[...root.querySelectorAll('.node')],selected=nodes.find(n=>n.getAttribute('aria-pressed')==='true'),hot=root.dataset.densityFocus||selected?.dataset.id||nodes.find(n=>n.classList.contains('active'))?.dataset.id;
 const ls=[...root.querySelectorAll('.density-label-text,.node .name')].map(el=>({el,r:el.getBoundingClientRect(),id:el.closest('.node').dataset.id,kind:el.closest('.node').dataset.kind,text:el.textContent,full:el.closest('.density-label')?.dataset.labelFull==='true',chars: +(el.closest('.density-label')?.dataset.labelChars||Array.from(el.textContent.replace(/…/g,'')).length)})).filter(l=>inside(l.r));
 const caps=[...root.querySelectorAll('.captions text')].map(el=>({el,r:el.getBoundingClientRect(),id:el.closest('[data-caption-edge]')?.dataset.captionEdge||'',kind:'caption'})).filter(l=>inside(l.r));
 const gs=nodes.map(n=>({id:n.dataset.id,r:(n.classList.contains('expanded-node')?n.querySelector('.morph-card'):n.querySelector('.dot')).getBoundingClientRect()})).filter(g=>inside(g.r));
 const actual=[...ls,...caps],obscured=new Set();let pairs=0,cover=0,edgeCross=0,activeEdgeCross=0,backLabels=0;
 const es=[...root.querySelectorAll('.edge')],segments=[];
 for(const e of es){const len=e.getTotalLength(),matrix=e.getScreenCTM(),pts=[];let steps=Math.max(4,Math.min(100,Math.ceil(len*Math.hypot(matrix.a,matrix.b)/7)));for(let j=0;j<=steps;j++){const a=e.getPointAtLength(len*j/steps),p=new DOMPoint(a.x,a.y).matrixTransform(matrix);pts.push(p)}segments.push({e,pts})}
 function seg(a,b,r){let l=0,h=1,dx=b.x-a.x,dy=b.y-a.y;for(const [p,q] of [[-dx,a.x-r.left],[dx,r.right-a.x],[-dy,a.y-r.top],[dy,r.bottom-a.y]]){if(!p){if(q<0)return false;continue}let t=q/p;if(p<0)l=Math.max(l,t);else h=Math.min(h,t);if(l>h)return false}return true}
 for(let i=0;i<actual.length;i++){const a=actual[i];for(let j=0;j<i;j++)if(overlap(a.r,actual[j].r))pairs++;for(const g of gs)if(g.id!==a.id&&overlap(a.r,g.r)){cover++;obscured.add(g.id)}
  if(a.kind!=='caption')for(const {e,pts} of segments)if(pts.some((p,i)=>i>0&&seg(pts[i-1],p,a.r))){edgeCross++;if(e.classList.contains('lit'))activeEdgeCross++}
  if(a.kind!=='caption'&&a.el.closest('.node')?.classList.contains('fade'))backLabels++;
 }
 const summary=document.getElementById('density-relation-summary'),drawer=document.getElementById('drawer'),list=summary?.querySelector('.density-summary-list');
 const fallbackRows=summary&&!summary.hidden&&!drawer.hidden?[...summary.querySelectorAll('.density-summary-row')].map(row=>{
   const type=row.querySelector('.density-summary-type'),r=type.getBoundingClientRect(),sr=list.getBoundingClientRect(),dr=drawer.getBoundingClientRect();
   const visible=r.width>0&&r.height>0&&r.left>=Math.max(0,sr.left,dr.left)-1&&r.right<=Math.min(innerWidth,sr.right,dr.right)+1&&r.top>=Math.max(0,sr.top,dr.top)-1&&r.bottom<=Math.min(innerHeight,sr.bottom,dr.bottom)+1;
   const e=es.find(e=>e.dataset.recordId===row.dataset.relationEdge&&e.dataset.from===row.dataset.from&&e.dataset.to===row.dataset.to&&e.dataset.edgeLayer===row.dataset.layer);
   const expected=!['reference','asserted'].includes(e?.dataset.edgeSense)?'—':row.dataset.from===hot?'→':row.dataset.to===hot?'←':'路径';
   return {visible,edgeId:row.dataset.relationEdge,from:row.dataset.from,to:row.dataset.to,layer:row.dataset.layer,type:type.dataset.relationType,text:type.innerText,valid:!!e&&e.classList.contains('lit')&&type.innerText.startsWith(expected)&&type.innerText.includes(type.dataset.relationType)&&type.dataset.relationType===e.dataset.edgeType,title:row.title};
 }):[];
 const qs=ls.filter(l=>l.kind==='question'),focusLabel=ls.find(l=>l.id===hot),hotEl=nodes.find(n=>n.dataset.id===hot);
 const sample=document.createElementNS('http://www.w3.org/2000/svg','text');sample.setAttribute('visibility','hidden');sample.setAttribute('font-size','14');sample.setAttribute('font-weight','650');sample.textContent='当函数在一点可导时怎样处理关系类型与原文？';root.append(sample);const fontMetrics={family:getComputedStyle(sample).fontFamily,spacing:getComputedStyle(sample).letterSpacing,sampleWidth:sample.getComputedTextLength()};sample.remove();
 return {fontMetrics,nodes:nodes.length,questions:nodes.filter(n=>n.dataset.kind==='question').length,accounts:nodes.filter(n=>n.dataset.kind==='account').length,edges:es.length,visibleLabels:ls.length,questionLabels:qs.length,questionCharacters:qs.map(q=>q.chars).reduce((a,b)=>a+b,0),labelPairs:pairs,nodeCoverPairs:cover,obscuredNodes:obscured.size,labelEdgePairs:edgeCross,activeEdgeLabelPairs:activeEdgeCross,captions:caps.length,captionMode:root.dataset.densityCaptionMode||'legacy',fallbackVisible:fallbackRows.filter(r=>r.visible).length,fallbackRows,visibleRelationTypes:caps.length+fallbackRows.filter(r=>r.visible&&r.valid).length,litEdges:es.filter(e=>e.classList.contains('lit')).length,backgroundLabels:backLabels,focusLabelChars:focusLabel?.chars||0,focusLabelFull:focusLabel?.full||false,focusText:focusLabel?.text||'',focusId:hot||null,focusLabelVisible:!!focusLabel,focusCard:hotEl?.classList.contains('expanded-node')||false,scale:root.dataset.scale,coordinates:nodes.map(n=>[n.dataset.id,n.getAttribute('transform')]).sort((a,b)=>a[0].localeCompare(b[0]))};
});
(async()=>{assert.equal(sha(),prov.sha256);assert.equal(prov.dshDbSchema,7);assert.equal(prov.dbUnchanged,true);assert.equal(raw.questions.length,36);assert.ok(raw.questions.every(q=>Array.from(q.text).length>=35));assert.ok(raw.grounds.length>80);assert.ok(prov.counts.sameQuestionRelations>=10);
console.log('PASS 实际官方 v7 导出 36 个长中文疑问（37–46 字）、48 线、99 根据与69关系；非私人文字及哈希可复核');
const browser=await launch(),report={browser:browser.version(),platform:process.platform,input:prov.counts,views:[]};
for(const [width,height] of [[1440,900],[1024,768]]){
 const views={width,height};let target;
 for(const version of ['before','after']){
  const p=await browser.newPage({viewport:{width,height}}),errs=[],reqs=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>reqs.push(r.url()));
  await p.addInitScript(()=>{window.__writes=[];const s=Storage.prototype.setItem;Storage.prototype.setItem=function(...a){__writes.push(a.map(String));return s.apply(this,a)}});
  await p.goto(version==='before'?pathToFileURL(path.join(__dirname,'before','Atlas-第五轮-0.5.1.html')).href:htmlURL());await p.locator('.node').first().waitFor();
  if(version==='after')await p.evaluate(()=>map.setDynamic(false));
  await p.locator('#local-file').setInputFiles(file);await p.locator('#dialog-title').getByText('本地快照已导入',{exact:true}).waitFor();await p.locator('[data-act=dismiss-local]').click();await p.locator('#dialog').waitFor({state:'hidden'});await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(200);
  const writes=await p.evaluate(()=>__writes.length);
  const pre=await measure(p);views[version]={default:pre};const snap=async phase=>p.screenshot({path:path.join(__dirname,'dist',`density-${width}-${version}-${phase}.png`)});
  await snap('default');
  // The old graph may hide ordinary labels at far zoom. Compare the same
  // reachable nearer camera as well, rather than claiming hidden labels collide.
  while(+await p.locator('#net').getAttribute('data-scale')<.82)await p.locator('#plus').click();
  views[version].near=await measure(p);await snap('near');await p.locator('#fit').click();await p.waitForTimeout(100);
  // Prefer a high-degree question near the middle of the visible canvas.
  if(!target)target=await p.evaluate(()=>{const root=document.getElementById('net').getBoundingClientRect(),qs=[...document.querySelectorAll('.node[data-kind=question]')];let res=qs.map(n=>{let r=n.querySelector('.dot').getBoundingClientRect(),id=n.dataset.id,edges=[...document.querySelectorAll('.edge')].filter(e=>e.dataset.from===id||e.dataset.to===id);return{id,degree:edges.length,x:(r.x+r.width/2-root.x)/root.width,y:(r.y+r.height/2-root.y)/root.height}}).filter(n=>n.x>.18&&n.x<.57&&n.y>.2&&n.y<.75&&n.degree>=2).sort((a,b)=>b.degree-a.degree);return res[0]?.id||qs[0].dataset.id});
  const n=p.locator('.node[data-id="'+target+'"]'),dot=n.locator('.dot'),b=await dot.boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.waitForTimeout(150);
  views[version].hover=await measure(p);await snap('hover');
  await p.mouse.move(10,10);await p.locator('#search').fill(target.split('::').at(-1));await p.locator('#matches [data-open="'+target+'"]').click();
  assert.equal(await p.locator('#details h1').innerText(),raw.questions.find(q=>'local-1::'+q.id===target).text);await p.waitForTimeout(150);views[version].selected=await measure(p);await snap('selected');
  if(version==='after'){
   assert.equal(pre.questions,36);assert.equal(pre.nodes,60);assert.equal(pre.edges,82);
   assert.ok(views.after.hover.litEdges>0);assert.ok(views.after.selected.litEdges>0);assert.deepEqual(views.after.hover.coordinates,pre.coordinates);assert.deepEqual(views.after.selected.coordinates,pre.coordinates);
   if(width===1024){
    // Actual browser font substitution + increased drawer width. The old bug
    // was font-dependent; inspect visible types, not CSS/DOM existence alone.
    const fontStyle=await p.addStyleTag({content:'#net { font-family: "Noto Serif CJK SC", "SimSun", serif !important; letter-spacing: 1.1px !important; }'});
    const oldDrawer=await p.locator('#drawer').getAttribute('style');
    await p.evaluate(()=>{const d=document.getElementById('drawer');d.style.width='412px';map.relabel()});await p.waitForTimeout(150);
    views.after.selectedFontStress=await measure(p);await snap('selected-font-stress');
    const stress=views.after.selectedFontStress;assert.notEqual(stress.fontMetrics.sampleWidth,views.after.selected.fontMetrics.sampleWidth);assert.ok(stress.litEdges>0);assert.ok(stress.visibleRelationTypes>0);assert.ok(stress.fallbackRows.every(r=>r.valid));assert.equal(stress.activeEdgeLabelPairs,0);assert.deepEqual(stress.coordinates,pre.coordinates);
    // Make the actual drawer occupy the map caption-placement viewport.
    // This intentionally impossible anchor space forces the real fallback,
    // without mocking the font measurement, edge types or layout algorithm.
    await p.evaluate(()=>{const d=document.getElementById('drawer');Object.assign(d.style,{left:'0px',right:'0px',top:'45px',bottom:'14px',width:'100%',maxHeight:'none',minWidth:'0'});map.relabel()});await p.waitForTimeout(150);
    views.after.selectedNoCanvasSpace=await measure(p);await snap('selected-fallback');
    const blocked=views.after.selectedNoCanvasSpace;assert.equal(blocked.captions,0);assert.equal(blocked.captionMode,'drawer');assert.ok(blocked.fallbackVisible>0);assert.equal(blocked.fallbackRows.length,blocked.litEdges);assert.ok(blocked.fallbackRows.every(r=>r.valid));assert.equal(blocked.activeEdgeLabelPairs,0);assert.deepEqual(blocked.coordinates,pre.coordinates);
    assert.equal(await p.locator('#details h1').innerText(),raw.questions.find(q=>'local-1::'+q.id===target).text);
    await p.evaluate(arg=>{const d=document.getElementById('drawer');if(arg===null)d.removeAttribute('style');else d.setAttribute('style',arg);map.relabel()},oldDrawer);await fontStyle.evaluate(el=>el.remove());await p.evaluate(()=>map.relabel());
    const recovered=await measure(p);assert.ok(recovered.visibleRelationTypes>0);assert.deepEqual(recovered.coordinates,pre.coordinates);views.after.selectedRecovered=recovered;
   }
   await p.locator('#close').click();while(+await p.locator('#net').getAttribute('data-scale')<.82)await p.locator('#plus').click();await n.focus();await p.waitForTimeout(80);if(width===1440){await n.locator('.density-label-box').click({timeout:10000});}else await dot.click({timeout:10000});
   await n.locator('.morph-card').waitFor({state:'visible'});assert.equal(await n.getAttribute('data-presentation'),'explicit');assert.equal(await n.getAttribute('transform'),pre.coordinates.find(a=>a[0]===target)[1]);views.after.card=await measure(p);await snap('card');
   assert.equal(await p.evaluate(()=>__writes.length),writes);assert.ok(reqs.every(u=>u.startsWith('file:')));assert.deepEqual(errs,[]);assert.equal(sha(),prov.sha256);
   await p.locator('#close-local').click();await p.locator('[data-act=confirm-close-local]').click();assert.equal(await p.locator('.density-label').count(),0);assert.equal(await p.locator('#density-relation-summary .density-summary-row').count(),0);assert.equal(await p.locator('#net').getAttribute('data-density-focus'),null);assert.ok(!(await p.locator('body').innerText()).includes(raw.questions[0].text));
  }
  await p.close();
 }
 fs.writeFileSync(path.join(__dirname,'dist','density-metrics-partial-'+width+'.json'),JSON.stringify(views,null,2));
 // Pairs are measured from actual DOM text rectangles and node glyph/card rectangles.
 for(const k of ['default','near','hover','selected']){const own=views.after[k],old=views.before[k];assert.equal(own.labelPairs,0,k+' text collisions '+width);assert.equal(own.obscuredNodes,0,k+' node collisions '+width);assert.ok(own.labelEdgePairs<=Math.max(old.labelEdgePairs,1),k+' edge crossings '+width)}
 // Initial geometry changes with the new point-based solver. The same records
 // must survive, and every label-only operation must preserve their new positions.
 assert.deepEqual(views.after.default.coordinates.map(p=>p[0]),views.before.default.coordinates.map(p=>p[0]));
 assert.deepEqual(views.after.near.coordinates,views.after.default.coordinates);assert.equal(views.after.hover.activeEdgeLabelPairs,0);assert.equal(views.after.selected.activeEdgeLabelPairs,0);
 assert.ok(views.after.default.questionLabels>=Math.ceil(36*(width===1440?.67:.5)),JSON.stringify({width,after:views.after.default.questionLabels,near:views.after.near.questionLabels}));
 assert.ok(views.after.near.obscuredNodes<views.before.near.obscuredNodes);assert.ok(views.after.near.labelEdgePairs<views.before.near.labelEdgePairs);
 assert.ok(views.after.default.questionCharacters>=views.before.default.questionCharacters*.8);
 assert.ok(views.after.hover.focusLabelVisible);assert.ok(views.after.hover.focusLabelChars>=25);assert.ok(views.after.hover.captions>0);assert.equal(views.after.hover.backgroundLabels,0);assert.ok(views.after.selected.focusLabelVisible);assert.ok(views.after.selected.visibleRelationTypes>0);assert.ok(views.after.selected.fallbackRows.every(r=>r.valid));if(width===1440)assert.ok(views.after.selected.captions>0);assert.equal(views.after.selected.backgroundLabels,0);
 // Geometry may differ between old and new initial layouts, but labels must not move an already placed new layout.
 const concise=m=>Object.fromEntries(Object.entries(m).filter(([k])=>k!=='coordinates'));
 console.log('PASS '+width+'×'+height+' 默认/悬停/搜索选中/点击展开，节点坐标不变、文字避让与原边可读；'+JSON.stringify({before:concise(views.before.default),after:concise(views.after.default),hover:concise(views.after.hover),selected:concise(views.after.selected),...(views.after.selectedFontStress?{fontStress:concise(views.after.selectedFontStress),forcedFallback:concise(views.after.selectedNoCanvasSpace)}:{})}));
 report.views.push(views);
}
fs.writeFileSync(path.join(__dirname,'dist','density-metrics.json'),JSON.stringify(report,null,2));console.log('PASS 两种尺寸标签、节点、边及焦点真实浏览器测量；零私有写入/外部请求/异常，清除释放导入标签');await browser.close()
})().catch(e=>{console.error(e);process.exit(1)});
