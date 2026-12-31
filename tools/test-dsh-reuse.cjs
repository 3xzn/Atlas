// Exercise the emitted plugin's layout effects in a real Chromium sandbox.
// This small host fixture supplies refs and slot teardown, not React reconciliation.
const {launch}=require('../test-browser.cjs');
const assert=require('node:assert/strict'),path=require('node:path');
async function run(b){
 const p=await b.newPage({viewport:{width:1366,height:820}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(5000);
 p.on('crash',()=>console.error('render process crashed'));
 await p.route('**/*',r=>r.request().url()==='https://atlas.invalid/'?r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}):r.abort());
 await p.goto('https://atlas.invalid/');
 await p.evaluate(()=>{
   window.__ModuleLoader__={load:def=>window.plugin=def};
   window.fetch=()=>{throw Error('No requests expected')};
 });
 await p.addScriptTag({path:path.resolve(__dirname,'../dist/dsh-atlas/client.js')});
 await p.evaluate(()=>{
   const entries=new Map();
   const slots={inject:(_,fn)=>fn(),register({name},component){
     entries.set(name,component);return ()=>entries.delete(name);
   }};
   let effect;
   const hooks={useRef:current=>({current}),useLayoutEffect:fn=>effect=fn,
     createElement(tag,props){
       const el=document.createElement(tag);
       Object.assign(el.style,props.style);el.inert=!!props.inert;
       props.ref.current=el;return el;
     }};
   window.removePlugin=plugin.factory(()=>hooks).apply({slots});
   function mount(name){
     const el=entries.get(name)();
     document.body.append(el);
     const teardown=effect();
     return ()=>{teardown();el.remove()};
   }
   const original=setTimeout;
   window.setTimeout=(fn,n,...args)=>{
     if(n===90000)window.expire=fn;
     return original(fn,n,...args);
   };
   document.body.style='width:100vw;height:100vh;margin:0';
   window.removeStandby=mount('shell.overlay');
   window.showPanel=()=>{window.closePanel=mount('main')};
   showPanel();
 });
 const frame=()=>p.locator('iframe').elementHandle().then(el=>el.contentFrame());
 const f=await frame();
 await f.waitForFunction(()=>document.getElementById('help')?.title.includes('面板加载'));
 assert.equal(await f.evaluate(()=>origin),'null');
 await f.locator('#tool-note').click();
 await f.locator('#plot').dblclick({position:{x:270,y:370}});
 await f.locator('#note-text').fill('合成便签 · 复用');
 await f.locator('#save-note').click();
 await f.locator('#dialog').waitFor({state:'hidden'});
 const initial=await f.evaluate(()=>{window.instance=1;return [map.camera(),historyString()]});
 await p.waitForTimeout(50);
 const samples=[];
 for(let i=0;i<5;i++){
   await f.evaluate(()=>$('help').title='');
   await p.evaluate(()=>closePanel());
   assert.ok(await p.evaluate(()=>{
     const frame=document.querySelector('iframe');
     return frame?.parentElement.inert&&getComputedStyle(frame.parentElement).visibility==='hidden';
   }));
   await p.evaluate(()=>showPanel());
   await f.waitForFunction(()=>$('help').title.includes('面板切回'));
   assert.equal(await f.evaluate(()=>window.instance),1);
   assert.deepEqual(await f.evaluate(()=>[map.camera(),historyString()]),initial);
   samples.push(await f.evaluate(()=>Number($('help').title.match(/(\d+) ms/)[1])));
 }
 console.log('PASS 同一沙箱切回，镜头、便签和历史保留，隐藏时不可交互，毫秒',samples);
 await p.evaluate(()=>{closePanel();expire()});
 assert.equal(await p.locator('iframe').count(),0);
 await p.evaluate(()=>showPanel());
 const restored=await frame();
 await restored.waitForFunction(()=>document.getElementById('help')?.title.includes('面板恢复'));
 assert.deepEqual(await restored.evaluate(()=>[map.camera(),historyString()]),initial);
 assert.equal(await restored.evaluate(()=>window.instance),undefined);
 console.log('PASS 模拟 90 秒到期，释放页面，重建后保留状态');
 // Never preserve an open proposal, editor or storage prompt offscreen.
 await restored.locator('.atlas-note').click();
 await restored.locator('#dialog[open]').waitFor();
 await p.waitForTimeout(50);
 await p.evaluate(()=>closePanel());
 assert.equal(await p.locator('iframe').count(),0);
 await p.evaluate(()=>showPanel());
 const clean=await frame();
 await clean.locator('.atlas-note').waitFor();
 assert.equal(await clean.locator('#dialog[open]').count(),0);
 console.log('PASS 切走时不保留打开的编辑器，只恢复已提交的便签');
 await p.evaluate(()=>{removeStandby();closePanel()});
 assert.equal(await p.locator('iframe').count(),0);
 await p.evaluate(()=>showPanel());
 await (await frame()).locator('.atlas-note').waitFor();
 await p.evaluate(()=>removePlugin());
 assert.equal(await p.locator('iframe').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS 无备用槽时正常重建，卸载后页面释放');
 await p.close();
}
(async()=>{const b=await launch();try{await run(b)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
