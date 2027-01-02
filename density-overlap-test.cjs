// Explicit user-arranged dense row: complements the natural imported layout
// by exercising text-text collision (not merely text-versus-edge occlusion).
const {launch,htmlURL}=require('./test-browser.cjs'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const file=path.join(__dirname,'test-data','dsh-v7-density-graph-data.json');
(async()=>{const b=await launch(),report={},chosen=[];
for(const version of ['before','after']){
 const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(version==='before'?pathToFileURL(path.join(__dirname,'before','Atlas-第五轮-0.5.1.html')).href:htmlURL());
 if(version==='after')await p.evaluate(()=>map.setDynamic(false));
  await p.locator('#local-file').setInputFiles(file);await p.locator('#dialog-title').getByText('本地快照已导入',{exact:true}).waitFor();await p.locator('[data-act=dismiss-local]').click();await p.locator('#dialog').waitFor({state:'hidden'});
 const root=await p.locator('#net').boundingBox(),rowX=root.x+130,rowY=root.y+root.height*.50;
 if(version==='before'){
  const ids=await p.evaluate(()=>[...document.querySelectorAll('.node[data-kind=question]')].filter(n=>{const r=n.querySelector('.dot').getBoundingClientRect(),e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e?.closest('.node')===n}).map(n=>n.dataset.id));
  chosen.push(...ids.slice(0,4));assert.equal(chosen.length,4)
 }
 for(const [i,id] of chosen.entries()){
  const dot=p.locator('.node[data-id="'+id+'"] .dot'),rect=await dot.boundingBox();
  await p.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await p.mouse.down();await p.mouse.move(rowX+i*29,rowY,{steps:2});await p.mouse.up();await p.mouse.move(10,10)
 }
 const snapshot=()=>p.evaluate(ids=>ids.map(id=>[id,document.querySelector('.node[data-id="'+id+'"]').getAttribute('transform')]),chosen);
 const moved=await snapshot();
 // Match visible spacing across the two different viewport scales.
 for(const [i,id] of chosen.entries()){
  const {x,y}=await p.locator('.node[data-id="'+id+'"]').evaluate(n=>({x:n.getScreenCTM().e,y:n.getScreenCTM().f}));
  assert.ok(Math.abs(x-rowX-i*29)<1.1&&Math.abs(y-rowY)<1.1,version+' missed '+id);
 }
 // Zoom anchored at the user-arranged row. The actual world position is retained.
 await p.mouse.move(rowX+45,rowY+50);while(+await p.locator('#net').getAttribute('data-scale')<.82){await p.mouse.wheel(0,-160);await p.waitForTimeout(70)}
 await p.mouse.move(10,10);await p.waitForTimeout(100);
 const m=await p.evaluate(ids=>{
  const r=document.querySelector('#net').getBoundingClientRect(),inside=b=>b.width>0&&b.height>0&&b.left>=r.left&&b.right<=r.right&&b.top>=r.top&&b.bottom<=r.bottom;
  const ts=[...document.querySelectorAll('.node .name,.density-label-text')].map(el=>({r:el.getBoundingClientRect(),id:el.closest('.node').dataset.id})).filter(l=>inside(l.r));
  const dots=[...document.querySelectorAll('.node .dot')].map(el=>({r:el.getBoundingClientRect(),id:el.closest('.node').dataset.id})).filter(d=>inside(d.r));
  const touches=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
  let collisions=0,rowPairs=0;const blocked=new Set();for(let i=0;i<ts.length;i++){for(let j=0;j<i;j++)if(touches(ts[i].r,ts[j].r)){collisions++;if(ids.includes(ts[i].id)&&ids.includes(ts[j].id))rowPairs++}for(const d of dots)if(d.id!==ts[i].id&&touches(ts[i].r,d.r))blocked.add(d.id)}
  return {collisions,rowPairs,obscured:blocked.size,visibleLabels:ts.length,rowLabels:ts.filter(t=>ids.includes(t.id)).length,scale:document.querySelector('#net').dataset.scale}
 },chosen);
 assert.deepEqual(await snapshot(),moved);assert.deepEqual(errors,[]);report[version]={...m,positions:moved};await p.screenshot({path:path.join(__dirname,'dist','density-manual-row-'+version+'.png')});await p.close();
}
assert.ok(report.before.rowPairs>=2,JSON.stringify(report.before));assert.equal(report.after.collisions,0);assert.equal(report.after.obscured,0);assert.deepEqual(report.after.positions.map(x=>x[0]),report.before.positions.map(x=>x[0]));assert.ok(report.after.rowLabels>=2);fs.writeFileSync(path.join(__dirname,'dist','density-manual-metrics.json'),JSON.stringify(report,null,2));console.log('PASS 实际拖动4疑问形成密排，同一世界坐标下相互标签碰撞 '+report.before.rowPairs+' → '+report.after.rowPairs+'，全部遮挡节点 '+report.before.obscured+' → '+report.after.obscured+'；缩放和排版不移动节点');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
