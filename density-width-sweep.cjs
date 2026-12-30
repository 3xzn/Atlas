// Diagnostic (not another counted regression): genuine 1024x768 renders
// across drawer widths and two actual font families/spacing measurements.
const {launch,htmlURL}=require('./test-browser.cjs'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const file=path.join(__dirname,'test-data','dsh-v7-density-graph-data.json'),raw=JSON.parse(fs.readFileSync(file)),q=raw.questions.find(q=>q.text.startsWith('当函数在一点可导'));
(async()=>{const b=await launch(),p=await b.newPage({viewport:{width:1024,height:768}}),errors=[],requests=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(r.url()));
await p.goto(htmlURL());await p.locator('#local-file').setInputFiles(file);await p.locator('#dialog-title').getByText('本地快照已导入',{exact:true}).waitFor();await p.locator('[data-act=dismiss-local]').click();await p.locator('#search').fill(q.id);await p.locator('#matches [data-open="local-1::'+q.id+'"]').click();
const start=await p.locator('.node').evaluateAll(ns=>ns.map(n=>[n.dataset.id,n.getAttribute('transform')]));
let report={browser:b.version(),platform:process.platform,viewport:[1024,768],rows:[]},captured=new Set();
for(const font of ['default','serif-spaced']){
 const style=font==='default'?null:await p.addStyleTag({content:'#net{font-family:"Noto Serif CJK SC",SimSun,serif!important;letter-spacing:1.1px!important}'});
 for(const width of [360,400,440,480,520,560,600,640]){
  await p.evaluate(w=>{document.getElementById('drawer').style.width=w+'px';map.relabel()},width);await p.waitForTimeout(60);
  const m=await p.evaluate(()=>{const root=document.getElementById('net'),summary=document.getElementById('density-relation-summary'),list=summary.querySelector('.density-summary-list'),lit=[...root.querySelectorAll('.edge.lit')],cap=[...root.querySelectorAll('.density-edge-caption')],rows=[...summary.querySelectorAll('.density-summary-row')];const actual=list?.getBoundingClientRect();const visible=summary.hidden?[]:rows.filter(r=>{const t=r.querySelector('.density-summary-type').getBoundingClientRect();return t.width>0&&t.height>0&&t.top>=actual.top-1&&t.bottom<=actual.bottom+1&&t.left>=actual.left-1&&t.right<=actual.right+1});
   return {mode:root.dataset.densityCaptionMode,captions:cap.length,litEdges:lit.length,fallbackVisible:visible.length,fallbackRows:rows.length,valid:rows.every(r=>lit.some(e=>e.dataset.recordId===r.dataset.relationEdge&&e.dataset.from===r.dataset.from&&e.dataset.to===r.dataset.to&&e.dataset.edgeType===r.querySelector('.density-summary-type').dataset.relationType)),font:getComputedStyle(root).fontFamily,spacing:getComputedStyle(root).letterSpacing};
  });
  assert.ok(m.litEdges>0&&m.captions+m.fallbackVisible>0);assert.ok(m.valid);assert.deepEqual(await p.locator('.node').evaluateAll(ns=>ns.map(n=>[n.dataset.id,n.getAttribute('transform')])),start);report.rows.push({font,width,...m});
  if(!captured.has(m.mode)){await p.screenshot({path:path.join(__dirname,'dist','density-width-'+m.mode+'.png')});captured.add(m.mode)}
 }
 if(style)await style.evaluate(el=>el.remove());
}
assert.deepEqual(errors,[]);assert.ok(requests.every(u=>u.startsWith('file:')));fs.writeFileSync(path.join(__dirname,'dist','density-width-sweep.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await b.close()})().catch(e=>{console.error(e);process.exit(1)});
