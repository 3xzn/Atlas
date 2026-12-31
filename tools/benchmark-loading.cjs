// Run with node tools/benchmark-loading.cjs [rounds] [budget-ms] [chain|tree|mesh] after build:dsh.
// Use a real sandbox and the emitted payload. No desktop, network or user profile.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.ATLAS_BENCH_ROOT||path.join(__dirname,'..'));
const {launch,htmlURL}=require(path.join(root,'test-browser.cjs'));
const rounds=Number(process.argv[2]||5),budget=Number(process.argv[3]||500);
assert.ok(Number.isInteger(rounds)&&rounds>0&&budget>0);
const bundle=fs.readFileSync(path.join(root,'dist/dsh-atlas/client.js'),'utf8');
const html=JSON.parse(bundle.match(/const html = (".*");\r?\n/)[1]);
const sandbox=bundle.match(/(?:setAttribute\('sandbox',|sandbox:) '([^']+)'/)[1];
assert.equal(sandbox,'allow-scripts allow-downloads');
const sample=fs.readFileSync(path.join(root,'test-data/dsh-v7-scale-graph-data.json'),'utf8');
const topology=process.argv[4]||'chain';
assert.ok(['chain','tree','mesh'].includes(topology));
const large={version:1,sample:true,questions:[],grounds:[],relations:[]};
for(let i=0;i<300;i++){
 const lines=[];
 for(let j=0;j<8;j++){
   const id='g'+i+'-'+j;
   large.grounds.push({id,text:'合成根据 '+i+' 第 '+j+' 项',source:'示例',status:'active'});
 }
 lines.push({id:'l'+i,answer:'a'+i,status:'open',reason:'合成推理',result:'合成结论',open:'',grounds:large.grounds.slice(-8).map(g=>({id:g.id,note:'',role:'basis'}))});
 large.questions.push({id:'q'+i,text:'第 '+i+' 问 · 对象的适用范围如何划定？',tags:['主题'+i%12],source:'unknown',lines});
 if(i)large.relations.push({from:'q'+(topology==='tree'?Math.floor((i-1)/3):i-1),to:'q'+i,kind:'dependsOn'});
 if(topology==='mesh')for(const step of [3,11,37])if(i>=step)
   large.relations.push({from:'q'+(i-step),to:'q'+i,kind:'dependsOn'});
}
const data={},record=(name,ms)=>{(data[name]??=[]).push(Math.ceil(ms));console.log(name,ms.toFixed(1))};
const viewport={width:1366,height:820};
async function test(b,round){
 const errors=[];
 const p=await b.newPage({viewport});p.on('pageerror',e=>errors.push(e.message));
 await p.goto(htmlURL());
 const offline=await p.evaluate(async()=>{
   const evaluation=performance.now();
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   if(!document.querySelector('.node')||!document.querySelector('#tool-note').onclick)throw Error('not ready');
   const elapsed=performance.now();
   const {responseStart,responseEnd,domInteractive,loadEventEnd}=performance.getEntriesByType('navigation')[0];
   return {elapsed,responseStart,responseEnd,domInteractive,loadEventEnd,evaluation};
 });
 if(!round)console.log('cold navigation milestones (ms)',offline);
 record(round===0?'offline-cold':'offline',offline.elapsed);
 record('catalog',await p.evaluate(async()=>{
   const start=performance.now();
   await switchDataset('catalog');
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const topics=document.querySelectorAll('[data-directory-topic]');
   if(V.nodes.filter(n=>n.kind==='question').length!==1000||topics.length!==10||!topics[9].getBoundingClientRect().width)throw Error('catalog missing');
   return performance.now()-start;
 }));
 await p.close();
 const page=await b.newPage({viewport});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url()==='https://atlas.invalid/'?r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0"></body>'}):r.abort());
 await page.goto('https://atlas.invalid/');
 await page.addScriptTag({path:path.join(root,'adapters/dsh/transport.js')});
 await page.evaluate(({html,sandbox})=>{
   let bridge=atlasTransport(),frame;
   window.mount=(reset=false)=>{
     window.start=performance.now();
     if(frame){bridge.disconnect();frame.remove()}
     if(reset){bridge.dispose();bridge=atlasTransport()}
     frame=document.createElement('iframe');frame.style='width:100vw;height:100vh;border:0';
     frame.setAttribute('sandbox',sandbox);frame.srcdoc=html;frame.onload=e=>bridge.connect(e,performance.timeOrigin+window.start);
     document.body.append(frame);
     return performance.timeOrigin+window.start;
   };
 },{html,sandbox});
 let f;
 async function mount(key,count,reset=false){
   const start=await page.evaluate(reset=>window.mount(reset),reset);
   f=await page.locator('iframe').elementHandle().then(el=>el.contentFrame());
   await f.waitForFunction(n=>document.getElementById('agent-selection')?.onclick&&document.getElementById('vault')?.onclick&&(n===null?!!document.querySelector('.node'):document.querySelectorAll('.node').length===n),count);
   const elapsed=await f.evaluate(async start=>{
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     if(!document.querySelector('.node .dot')?.getBoundingClientRect().width)throw Error('graph missing');
     return performance.timeOrigin+performance.now()-start;
   },start);
   if(key)record(key,elapsed);
 }
 await mount('panel',18);
 await mount('return',18);
 for(const [key,raw,count,visible] of [['sample',sample,168,30],['large',JSON.stringify(large),3000,300]]){
   const res=await f.evaluate(async raw=>{
     const file=new File([raw],'synthetic.json'),start=performance.now();
     await importLocal(file);
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     const time=performance.now()-start;
     if(!$('dialog').open)throw Error($('toast').textContent);
     $('dialog').close();
     return {time,count:V.nodes.length,visible:document.querySelectorAll('.node').length};
   },raw);
   assert.equal(res.count,count);assert.equal(res.visible,visible);record(key,res.time);
   const positions=()=>[...document.querySelectorAll('.node')].map(el=>[el.dataset.id,el.getAttribute('transform')]);
   const placed=await f.evaluate(positions);
   await mount('return-'+key,visible);
   assert.deepEqual(await f.evaluate(positions),placed);
   const restored=await f.evaluate(()=>({
     count:V.nodes.length,edges:document.querySelectorAll('.edge').length,
     labels:Number($('net').dataset.densityLabels),ready:!!$('search').oninput
   }));
   assert.equal(restored.count,count);assert.equal(restored.edges,key==='large'?large.relations.length:visible-1);
   assert.ok(restored.labels>0&&restored.ready);
   assert.ok(await f.evaluate(()=>[...document.querySelectorAll('.node')].every(el=>el.getAttribute('transform')?.startsWith('translate('))));
   if(key==='large'){
     assert.ok(await f.evaluate(()=>M.search(V,{query:'g299-7'}).some(n=>n.recordId==='g299-7')));
   }

 }
 // Keep the two user decisions out of the clock. Include snapshot validation,
 // source mapping, the actual confirm handler, full redraw and a paint.
 const archive=await f.evaluate(()=>AtlasWorkspace.create({...D},structuredClone(privateLayouts),
   activePresentation(),privateCamera,{focus:null,reading:false,camera:map.camera()}));
 await mount(null,18,true);
 const times=await f.evaluate(async raw=>{
   const file=new File([raw],'workspace.json'),start=performance.now();
   await importLocal(file);
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const preview=performance.now()-start;
   const apply=document.querySelector('[data-act=apply-workspace]');
   if(!apply)throw Error($('toast').textContent);
   const now=performance.now();apply.click();
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   return {preview,apply:performance.now()-now,count:V.nodes.length,shown:document.querySelectorAll('.node').length};
 },archive);
 assert.equal(times.count,3000);assert.equal(times.shown,300);
 record('workspace',times.preview+times.apply);
 // Real placement in a composed board, with a saved camera and no external host.
 record('canvas',await f.evaluate(async()=>{
   const start=performance.now();
   await sendToCanvas(visible,'合成问题');
   map.fit();persistCamera();
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   if(!composing||document.querySelectorAll('.node').length!==300||!document.querySelector('.region-frame')?.getBoundingClientRect().width)throw Error('missing canvas');
   return performance.now()-start;
 }));
 const before=await f.evaluate(()=>[map.camera(),historyString()]);
 await mount('return-canvas',300);
 assert.deepEqual(await f.evaluate(()=>[map.camera(),historyString()]),before);
 assert.deepEqual(errors,[]);
 await page.close();
}
(async()=>{
 const browser=await launch();
 try{
   console.log(browser.version(),viewport,topology);
   for(let i=0;i<rounds;i++)await test(browser,i);
   const summary=Object.fromEntries(Object.entries(data).map(([k,a])=>{
     const s=[...a].sort((x,y)=>x-y);const mid=Math.floor(s.length/2);return [k,{median:s.length%2?s[mid]:(s[mid-1]+s[mid])/2,max:s.at(-1),samples:a}];
   }));
   console.log(JSON.stringify(summary));
   if(Object.values(summary).some(s=>s.max>budget))process.exitCode=1;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
