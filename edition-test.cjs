// 选编 HTML 回归：导入快照 → 当前图加入画布 → 多选前两项 → 预览/下载 → 离线断网核对 → 批注后再导出。
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {launch,htmlURL}=require('./test-browser.cjs');
const escapeHtml=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function test(b){
 const page=await b.newPage({viewport:{width:1366,height:820}});
 page.setDefaultTimeout(6000);
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 const el=s=>page.locator(s),click=s=>el(s).click(),act=a=>click('[data-act="'+a+'"]');
 // 以 file:// 打开下载件，并拦截一切 http(s) 请求，模拟离线断网。
 async function offline(file){
  const p=await b.newPage({offline:true});p.setDefaultTimeout(6000);
  const remote=[];p.on('request',r=>{if(!/^file:/.test(r.url()))remote.push(r.url())});
  await p.route(/^https?:/,r=>r.abort());
  await p.goto(pathToFileURL(file).href);
  return {p,remote};
 }
 const download=async (selector,owner=page)=>{
  const waiting=owner.waitForEvent('download');await owner.locator(selector).click();
  const d=await waiting;assert.match(d.suggestedFilename(),/\.html?$/i);
  const file=path.join(__dirname,'dist',selector==='#edition-save'?'edition-first.html':'edition-reopened.html');
  await d.saveAs(file);return {file};
 };
 const articles=p=>p.evaluate(()=>{
  const list=[...document.querySelectorAll('article:not(#details)')];
  return {count:list.length,titles:list.map(a=>(a.querySelector('h1,h2,h3,h4')?.textContent||'').trim()),
   notes:list.map(a=>[...a.querySelectorAll('textarea')].map(t=>t.value)),
   annotated:list.map(a=>a.querySelectorAll('[data-annotation],[data-note],.annotation,.atlas-note').length)};
 });
 // 1. 导入快照，记录“当前图”的前两项与一个未选的独特标题，再加入画布。
 await page.goto(htmlURL());
 await el('#local-file').setInputFiles(path.join(__dirname,'test-data/dsh-v7-scale-graph-data.json'));
 await act('dismiss-local');
 const picked=await page.evaluate(()=>{
  const ids=visible.slice(0,2),title=id=>V.byId.get(id)?.title||'';
  const titles=visible.map(title),chosen=ids.map(title);
  const all=[...V.byId.values()].map(n=>n.title||'');
  const unique=all.filter(t=>t.length>=6&&all.filter(x=>x===t).length===1&&!chosen.some(c=>c.includes(t)||t.includes(c)));
  const rest=unique.filter(t=>!chosen.includes(t)&&titles.includes(t));
  return {ids,chosen,absent:rest[0]||null,count:visible.length};
 });
 assert.ok(picked.count>=2,'快照当前图不足两项');
 assert.ok(picked.ids.every(Boolean)&&picked.chosen.every(Boolean),'前两项缺少标题');
 assert.ok(picked.absent,'没有可用于排除的独特标题');
 await click('#layers');await act('send-view');await click('#fit');
 for(const id of picked.ids)await page.evaluate(id=>choose(id,{multi:true}),id);
 assert.equal(await page.evaluate(()=>multi.size),2,'多选应为两项');
 // 2. 打开预览：默认不含批注，下载 HTML。
 await act('edition');
 await page.locator('#edition-preview article').first().waitFor();
 const preview=await articles(page);
 assert.equal(preview.count,2);assert.deepEqual(preview.titles,picked.chosen);
 assert.ok(preview.notes.every(list=>list.every(t=>t===''))&&preview.annotated.every(n=>n===0),'默认预览不应含批注');
 const first=await download('#edition-save');
 let source=fs.readFileSync(first.file,'utf8');
 assert.ok(!source.includes(picked.absent)&&!source.includes(escapeHtml(picked.absent)),'未选标题泄漏到下载源码：'+picked.absent);
 const note='选编批注 <b>纯文本</b> & 校验';
 const off1=await offline(first.file);
 let second;
 try{
  const got=await articles(off1.p);
  assert.equal(got.count,2);assert.deepEqual(got.titles,picked.chosen);
  assert.ok(got.notes.every(list=>list.every(t=>t===''))&&got.annotated.every(n=>n===0),'离线件默认不应含批注');

  const box=off1.p.locator('article textarea').first();await box.fill(note);
  second=await download('#edition-again',off1.p);
  source=fs.readFileSync(second.file,'utf8');
 }finally{assert.deepEqual(off1.remote,[]);await off1.p.close()}
 console.log('PASS 选编预览恰好两项、标题一致、默认无批注，离线打开且不含未选标题');
 // 3. 填写第一个 article 批注，再导出，离线重开确认保留。

 assert.ok(!source.includes(picked.absent)&&!source.includes(escapeHtml(picked.absent)),'再导出泄漏未选标题');
 const off2=await offline(second.file);
 try{
  const got=await off2.p.evaluate(()=>({
   count:document.querySelectorAll('article:not(#details)').length,
   titles:[...document.querySelectorAll('article:not(#details)')].map(a=>(a.querySelector('h1,h2,h3,h4')?.textContent||'').trim()),
   notes:[...document.querySelectorAll('article:not(#details)')].map(a=>[...a.querySelectorAll('textarea')].map(t=>t.value))
  }));
  assert.equal(got.count,2);assert.deepEqual(got.titles,picked.chosen);
  assert.ok(got.notes[0].includes(note),'第一个 article 未保留新批注：'+JSON.stringify(got.notes));
  assert.ok(got.notes[1].every(t=>t===''),'第二个 article 不应出现批注');
 }finally{assert.deepEqual(off2.remote,[]);await off2.p.close()}
 assert.deepEqual(errors,[]);
 console.log('PASS 批注后再导出，离线重开保留新文字且不影响其余 article');
}
(async()=>{const browser=await launch();try{await test(browser)}finally{await browser.close()}})()
 .catch(e=>{console.error(String(e.stack).slice(0,1000));process.exitCode=1});
