// An isolated browser and synthetic graphs. Measure visible frames separately
// from frame callbacks spent in the solver. No OS or user profile changes.
const {launch,htmlURL}=require('../test-browser.cjs');
const assert=require('node:assert/strict');
const graph=require('./benchmark-graph.cjs');
const root=process.env.ATLAS_BENCH_ROOT;
const url=root?require('node:url').pathToFileURL(require('node:path').join(root,'dist','Atlas-自由画布.html')).href:htmlURL();
(async()=>{
 const b=await launch();
 try{
  for(const count of [18,300]){
   const p=await b.newPage({viewport:{width:1366,height:820}});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(url);
   if(count===300)await p.evaluate(async raw=>{
     await importLocal(new File([raw],'synthetic.json'));$('dialog').close();
   },JSON.stringify(graph()));
   assert.equal(await p.locator('.node').count(),count);
   const result=await p.evaluate(async()=>{
     const net=$('net'),id=visible[0],other=visible.at(-1);
     const frame=()=>new Promise(r=>requestAnimationFrame(r));
     const pos=()=>map.point(id);
     const initial=pos();
     for(let i=0;i<5;i++){map.pin(id);map.pin(id)}
     await frame();await frame();
     if(net.dataset.physicsRunning==='true'||pos().x!==initial.x||pos().y!==initial.y)throw Error('stationary pin cycle drifted');
     map.pin(other);
     const fixed=map.point(other);
     const moving=map.beginSelectionMove([id]);
     map.previewSelectionMove(moving,490,343);
     const dropped=pos();
     const start=performance.now();
     map.finishSelectionMove(moving,true);
     const samples=[];let last=start,travel=0,prior=dropped;
     while(net.dataset.physicsRunning==='true'){
       await frame();const now=performance.now();
       samples.push(now-last);last=now;
       if(now-start>30000)throw Error('motion did not settle');
       const q=pos();travel+=Math.hypot(q.x-prior.x,q.y-prior.y);prior=q;
       if(map.point(other).x!==fixed.x||map.point(other).y!==fixed.y)throw Error('pinned drift');
     }
     samples.sort((a,b)=>a-b);
     const elapsed=last-start;
     return {frames:samples.length,elapsed:Math.round(elapsed),fps:+(1000*samples.length/elapsed).toFixed(1),
       p95:Math.round(samples[Math.floor(.95*samples.length)]),over50:samples.filter(t=>t>50).length,
       travel:Math.round(travel),conflicts:Number(net.dataset.dynamicConflicts),pinned:map.isPinned(id)};
   });
   console.log(JSON.stringify({count,...result}));
   assert.ok(result.frames>5&&result.travel>5&&!result.pinned);
   assert.deepEqual(errors,[]);await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
