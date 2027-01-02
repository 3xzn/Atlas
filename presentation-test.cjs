const {launch,htmlURL}=require('./test-browser.cjs'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{createHash}=require('node:crypto');
const dshFile=path.join(__dirname,'test-data','dsh-v7-scale-graph-data.json'),coreFile=path.join(__dirname,'test-data','core-v06-snapshot.json'),wrongFile=path.join(__dirname,'test-data','dsh-v7-graph-data.json'),dsh=JSON.parse(fs.readFileSync(dshFile)),core=JSON.parse(fs.readFileSync(coreFile)),prov=JSON.parse(fs.readFileSync(path.join(__dirname,'test-data','SCALE-PROVENANCE.json'))),cp=JSON.parse(fs.readFileSync(path.join(__dirname,'test-data','PROVENANCE.json')));
const digest=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex'),canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x,checksum=x=>createHash('sha256').update(JSON.stringify(canon(x))).digest('hex'),clone=x=>JSON.parse(JSON.stringify(x));
const asFile=(name,obj)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
(async()=>{const browser=await launch(),p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true}),errs=[],reqs=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>reqs.push(r.url()));
await p.addInitScript(()=>{window.__writes=[];const s=Storage.prototype.setItem,r=Storage.prototype.removeItem;Storage.prototype.setItem=function(...a){__writes.push(a.map(String));return s.apply(this,a)};Storage.prototype.removeItem=function(...a){__writes.push(a.map(String));return r.apply(this,a)}});
assert.equal(digest(dshFile),prov.sha256);assert.equal(digest(coreFile),cp.files['core-v06-snapshot.json']);
const shot=n=>p.screenshot({path:path.join(__dirname,'dist',n+'.png')}),N=id=>p.locator('.node[data-id="'+id+'"]'),action=a=>p.locator('[data-act="'+a+'"]').first().click(),sc=(k,id)=>k+'::'+id;
const storage=()=>p.evaluate(()=>Object.fromEntries([...Array(localStorage.length)].map((_,i)=>[localStorage.key(i),localStorage.getItem(localStorage.key(i))])));
const opens=async(f)=>{await p.locator('#local-file').setInputFiles(f);await p.locator('#dialog-title').getByText('本地快照已导入',{exact:true}).waitFor();const key=await p.locator('#nav-dataset').inputValue();await action('dismiss-local');await p.locator('#dialog').waitFor({state:'hidden'});return key};
const switchSource=async key=>{if(!await p.locator('#nav-dataset').isVisible())await p.locator('summary').filter({hasText:'显示与筛选'}).click();await p.locator('#nav-dataset').selectOption(key)};
const pick=async(k,ids,name)=>{await p.locator('#add-block').click();await p.locator('#picker-source').selectOption(k);await p.locator('#picker-domain').selectOption('');for(const id of ids)await p.locator('[data-pick-id="'+id+'"]').check();if(name)await p.locator('#block-name').fill(name);await p.locator('#pick-add').click();await p.locator('#dialog').waitFor({state:'hidden'})};
const choose=async(id,key='Enter')=>{await N(id).focus();await p.keyboard.press(key)};
const center=async id=>N(id).evaluate(n=>{const m=n.getScreenCTM();return {x:m.e,y:m.f}});
const drag=async(id,dx,dy)=>{await N(id).focus();const r=await center(id);await p.mouse.move(r.x,r.y);await p.mouse.down();await p.mouse.move(r.x+dx,r.y+dy,{steps:3});await p.mouse.up();await p.mouse.move(5,5)};
const stamp=async(ids,name)=>{await choose(ids[0]);for(const id of ids.slice(1))await choose(id,'Shift+Enter');await action('lock');await p.locator('#stamp-name').fill(name);await action('confirm-lock');await p.locator('#dialog').waitFor({state:'hidden'})};
const pose=async()=>p.evaluate(()=>{const s=map.snapshot();return {map:s,blocks:structuredClone(blocks),cards:[...cards],active:S.dataset,composing}});
const rawLayout=()=>p.evaluate(()=>JSON.stringify({layouts:privateLayouts,camera:privateCamera,active:activePresentation(),map:map.snapshot(),blocks,cards:[...cards]}));
// Compare source-qualified stable geometry, not ephemeral local-N keys,
// arbitrary range names (omitted for privacy) or in-memory stamp IDs.
const geometry=()=>p.evaluate(()=>{
 const all=new Map(Object.entries(D).flatMap(([k,d])=>d.nodes.map(n=>[n.id,d.version+'::'+(n.recordId||n.id)])));
 const key=k=>k==='composition'?k:D[k].version;
 const pts=a=>(a||[]).map(([id,x])=>[all.get(id),x.x,x.y]).sort((a,b)=>a[0].localeCompare(b[0]));
 const refs=a=>(a||[]).map(id=>all.get(id));
 const layouts=Object.fromEntries(Object.entries(privateLayouts).map(([k,w])=>[key(k),{positions:pts(w.map.locations),pins:pts(w.map.pins),offsets:pts(w.map.cardOffsets),stamps:w.map.stamps.map(s=>refs(s.members)),cards:refs(w.cards),blocked:refs(w.blocked),auto:!!w.autoPreview,blocks:(w.blocks||[]).map(b=>({members:refs(b.ids),compact:!!b.compact}))}]));
 return {layouts,camera:privateCamera,active:{source:D[S.dataset].version,composition:composing,layers:S.layers,expanded:S.expanded,depth:S.depth}}
});
const save=async()=>{await p.locator('#save-presentation').click();await p.locator('#dialog-title').getByText('保存呈现方案',{exact:true}).waitFor();const downloadPromise=p.waitForEvent('download');await action('download-presentation');const dl=await downloadPromise;await p.locator('#dialog').waitFor({state:'hidden'});return dl};
const preview=async(f,title)=>{await p.locator('#presentation-file').setInputFiles(f);await p.locator('#dialog-title').getByText(title,{exact:true}).waitFor();return p.locator('#dialog-body').innerText()};
const apply=async()=>{await action('apply-presentation');await p.locator('#dialog').waitFor({state:'hidden'});await p.locator('.node').first().waitFor()};
const restoreDemo=async()=>{await p.locator('#close-local').click();await action('confirm-close-local');await p.locator('#dialog').waitFor({state:'hidden'})};
const coreQuestion=core.items.find(e=>e.op==='say'&&e.args.kind==='question').id,coreAccount=core.items.find(e=>e.op==='say'&&e.args.kind==='account').id,coreLast=core.items.at(-1).id;
const q0=dsh.questions[0],q1=dsh.questions[1],q2=dsh.questions[2],q3=dsh.questions[3],q4=dsh.questions[4],q5=dsh.questions[5];

await p.goto(htmlURL());
// Compare exact world geometry in the user-selectable static layout.
await p.evaluate(()=>map.setDynamic(false));await p.locator('.node').first().waitFor();assert.equal(await p.locator('#save-presentation').isVisible(),false);
await p.locator('#compose').click();await pick('personal',['p-q-idea','p-a-idea'],'原演示布局');const demoSaved=await storage(),demoPos=await p.locator('.node').evaluateAll(ns=>ns.map(n=>[n.dataset.id,n.getAttribute('transform')]));
let dKey=await opens(dshFile);const privateWrites=await p.evaluate(()=>__writes.length);
await p.locator('#fit').click();const d0=sc(dKey,q0.id),d1=sc(dKey,q1.id),d2=sc(dKey,q2.id);
await drag(d0,44,31);await stamp([d0,d1],q0.text);await choose(d2,'Space');await p.locator('#fit').click();
assert.equal(await p.locator('.stamp-border').count(),1);assert.equal(await p.evaluate(id=>map.isPinned(id),d0),true);assert.ok(await p.evaluate(id=>cards.has(id),d2));
await shot('presentation-01-dsh-user-stamp');
let cKey=await opens(coreFile);const c0=sc(cKey,coreQuestion),c1=sc(cKey,coreAccount),cLast=sc(cKey,coreLast);
await p.locator('#fit').click();await drag(c0,51,-24);assert.equal(await p.evaluate(id=>map.isPinned(id),c0),false);await p.evaluate(id=>map.pin(id),c0);await choose(c1,'Space');await p.locator('#fit').click();assert.ok(await p.evaluate(id=>map.isPinned(id),c0));await shot('presentation-02-core-layout');
await switchSource(dKey);assert.equal(await p.locator('.stamp-border').count(),1);
await p.locator('#compose').click();await pick(dKey,[d0,d1,d2],q0.text);await pick(dKey,[sc(dKey,q3.id),sc(dKey,q4.id),sc(dKey,q5.id)],q3.text);await p.locator('.block-size').nth(1).click();
await pick(cKey,[c0,c1,cLast],core.items.find(e=>e.id===coreQuestion).args.text);await pick('personal',['p-q-source','p-a-idea'],'合成参照');
await p.locator('#fit').click();await stamp([d0,d1],q1.text);await choose(c1,'Space');await p.locator('#fit').click();await drag(c0,39,23);await p.evaluate(id=>map.pin(id),c0);await p.locator('#fit').click();
await p.locator('#layers').click();await p.locator('[data-layer=candidate]').check();await action('apply-composition-settings');
assert.equal(await p.locator('.block-row').count(),4);assert.equal(await p.locator('.compact-node').count(),3);assert.equal(await p.locator('.stamp-border').count(),1);await shot('presentation-03-composition-before');
const original=await geometry(),saved=await save(),planFile=path.join(__dirname,'dist','Atlas-呈现方案-官方测试数据示例.json');await saved.saveAs(planFile);
const payload=fs.readFileSync(planFile,'utf8'),f=JSON.parse(payload);assert.equal(f.schema,'atlas-presentation/1');assert.equal(f.sources.filter(s=>!s.format.startsWith('demo:')).length,2);assert.equal(f.workspaces.filter(w=>w.source==='composition').length,1);
const forbidden=[...dsh.questions.flatMap(q=>[q.text,q.quote,...q.lines.flatMap(l=>[l.reason,l.result,l.open])]),...dsh.grounds.map(g=>g.text),...core.items.flatMap(e=>[e.args?.text,e.args?.label])].filter(x=>typeof x==='string'&&x.length>=4);
for(const content of forbidden)assert.ok(!payload.includes(content),'原文被带出：'+content);
assert.ok(!payload.includes('sourceFilename')&&!payload.includes('"name"')&&!payload.includes('local-1::')&&!payload.includes('local-2::'));assert.equal(await p.evaluate(()=>__writes.length),privateWrites);assert.deepEqual(await storage(),demoSaved);
console.log('PASS DSH/Core 真实结构、独立经典拖动/图章/展开、混排本地和合成四范围/概览/镜头；实际本地下载仅含呈现白名单，无正文或临时会话键');
// Reload: demo state restored; deliberately re-import the sources in opposite order.
await p.reload();await p.locator('.node').first().waitFor();assert.equal(await p.locator('#close-local').isVisible(),false);assert.equal(await p.locator('#save-presentation').isVisible(),false);assert.equal(await p.evaluate(()=>Object.keys(D).filter(k=>k.startsWith('local-')).length),0);assert.deepEqual(await storage(),demoSaved);assert.deepEqual(await p.locator('.node').evaluateAll(ns=>ns.map(n=>[n.dataset.id,n.getAttribute('transform')])),demoPos);await shot('presentation-04-refresh-cleared');
cKey=await opens(coreFile);dKey=await opens(dshFile);assert.equal(cKey,'local-1');assert.equal(dKey,'local-2');const afterImportWrites=await p.evaluate(()=>__writes.length);
const prior=await rawLayout();const previewText=await preview(planFile,'呈现方案 · 完全结构匹配');assert.match(previewText,/结构一致/);assert.equal(await rawLayout(),prior);await shot('presentation-05-exact-confirm');await apply();
const restored=await geometry();assert.deepEqual(restored.layouts,original.layouts);assert.deepEqual(restored.active,original.active);for(const k of ['cx','cy','scale'])assert.ok(Math.abs(restored.camera[k]-original.camera[k])<1e-8);assert.equal(await p.locator('.block-row').count(),4);assert.equal(await p.locator('.compact-node').count(),3);assert.equal(await p.locator('.stamp-border').count(),1);await shot('presentation-06-composition-restored');
await p.locator('#compose').click();assert.equal(await p.locator('#nav-dataset').inputValue(),dKey);assert.equal(await p.locator('.stamp-border').count(),1);await shot('presentation-07-dsh-restored');await switchSource(cKey);assert.ok(await p.evaluate(id=>map.isPinned(id),sc(cKey,coreQuestion)));await shot('presentation-08-core-restored');
assert.equal(await p.evaluate(()=>__writes.length),afterImportWrites);assert.deepEqual(await storage(),demoSaved);
console.log('PASS 刷新释放私人源后反序重导真实快照，确认前零布局变化；DSH/Core经典及混排所有坐标、定点、图章、展开、范围成员、密度和镜头精确恢复（名字安全编号化）');
// Tamper test: checksum, schema and strict coordinate validation, no mutation.
const stable=await rawLayout(),bad=clone(f);bad.workspaces[0].positions[0][1]+=12;
assert.match(await preview(asFile('tamper.json',bad),'未应用呈现方案'),/校验失败/);await action('dismiss-local');assert.equal(await rawLayout(),stable);
const badCoord=clone(f);badCoord.workspaces[0].positions[0][1]=1e30;let {checksum:old,...body}=badCoord;badCoord.checksum=checksum(body);assert.match(await preview(asFile('bad-coordinate.json',badCoord),'未应用呈现方案'),/坐标/);await action('dismiss-local');assert.equal(await rawLayout(),stable);
const badSchema=clone(f);badSchema.recordBody=q0.text;({checksum:old,...body}=badSchema);badSchema.checksum=checksum(body);assert.match(await preview(asFile('extra-field.json',badSchema),'未应用呈现方案'),/版本或附加字段/);await action('dismiss-local');assert.equal(await rawLayout(),stable);
const badVersion=clone(f);badVersion.schema='atlas-presentation/2';({checksum:old,...body}=badVersion);badVersion.checksum=checksum(body);assert.match(await preview(asFile('bad-version.json',badVersion),'未应用呈现方案'),/版本/);await action('dismiss-local');assert.equal(await rawLayout(),stable);
console.log('PASS checksum改动、重新算checksum的越界坐标、额外正文属性及未知方案版本均拒绝，当前呈现一字节不变');
// Partial: create explicit simulated updated slices of the two actual test outputs,
// not claimed as new authentic owner snapshots. Core uses the official projection.
const update=clone(dsh);update.questions=update.questions.filter(q=>q.id!==q0.id);update.relations=update.relations.filter(e=>e.from!==q0.id&&e.to!==q0.id);update.hints=update.hints.filter(e=>e.from!==q0.id&&e.to!==q0.id);
const used=new Set(update.questions.flatMap(q=>q.lines.flatMap(l=>l.grounds.map(g=>g.id))));update.grounds=update.grounds.filter(g=>used.has(g.id));const conflicted=update.questions.find(q=>q.id===q2.id);conflicted.source=conflicted.source==='he_asked'?'reconstructed':'he_asked';
const newD='evt-atlas-presentation-update-test';update.questions.push({...clone(q0),id:newD,text:'新增测试疑问：不应沿用旧记录位置',quote:'',lines:[],source:'he_asked'});
const newC='atlas-presentation-core-added-test';const updatedCore=await p.evaluate(({core,newC})=>{const items=core.items.slice(0,-1);items.push({...items.find(e=>e.op==='say'&&e.args.kind==='question'),id:newC,seq:core.through+1,at:core.items.at(-1).at+1,args:{kind:'question',text:'新增 Core 测试疑问：独立对象',links:[]}});return{through:core.through+1,items,...CoreV06Projection.project(items)}},{core,newC});
await restoreDemo();assert.deepEqual(await storage(),demoSaved);
cKey=await opens(asFile('core-updated-test.json',updatedCore));dKey=await opens(asFile('dsh-updated-test.json',update));
const partialPrior=await rawLayout(),partialText=await preview(planFile,'呈现方案 · 部分兼容');assert.match(partialText,/新增/);assert.match(partialText,/缺失/);assert.equal(await rawLayout(),partialPrior);
const report=await p.evaluate(()=>structuredClone(pendingPresentation.plan.report));const drow=report.sources.find(s=>s.format==='DSH Atlas v1'),crow=report.sources.find(s=>s.format==='Core 0.6');assert.equal(drow.added,2);assert.equal(drow.conflicts,1);assert.equal(drow.missing,2+q0.lines.length+dsh.grounds.length-update.grounds.length);assert.equal(crow.added,1);assert.equal(crow.missing,1);assert.ok(report.droppedStamps>=2);assert.ok(report.partialRanges>=2);await shot('presentation-09-partial-confirm');await apply();
assert.equal(await N(sc(dKey,q0.id)).count(),0);assert.equal(await N(sc(cKey,coreLast)).count(),0);assert.equal(await N(sc(dKey,newD)).count(),0);assert.equal(await N(sc(cKey,newC)).count(),0);assert.equal(await N(sc(dKey,q2.id)).count(),0);
const partial=await geometry();
for(const [name,w] of Object.entries(partial.layouts)){
 const old=original.layouts[name];if(!old)continue;for(const row of w.positions){const prior=old.positions.find(a=>a[0]===row[0]);if(prior)assert.deepEqual(row,prior)}
}
await shot('presentation-10-partial-composition');
await p.locator('#compose').click();await switchSource(dKey);assert.equal(await N(sc(dKey,newD)).count(),1);assert.equal(await p.evaluate(id=>map.isPinned(id),sc(dKey,newD)),false);
const afterNew=await geometry();const oldD=new Map(original.layouts['DSH Atlas v1'].positions.map(t=>[t[0],t.slice(1)]));
for(const row of afterNew.layouts['DSH Atlas v1'].positions)if(oldD.has(row[0])&&row[0]!=='DSH Atlas v1::'+q2.id)assert.deepEqual(row.slice(1),oldD.get(row[0]));assert.equal(await p.evaluate(id=>cards.has(id),sc(dKey,q2.id)),false);
await shot('presentation-11-new-auto-layout');await switchSource(cKey);assert.equal(await N(sc(cKey,newC)).count(),1);assert.equal(await p.evaluate(id=>map.isPinned(id),sc(cKey,newC)),false);
const coreNow=await geometry(),oldC=new Map(original.layouts['Core 0.6'].positions.map(t=>[t[0],t.slice(1)]));for(const row of coreNow.layouts['Core 0.6'].positions)if(oldC.has(row[0]))assert.deepEqual(row.slice(1),oldC.get(row[0]));
console.log('PASS DSH与Core更新模拟切片的新增/缺失/同编号来源冲突/成员不足数量准确；两源新增对象自动布局且不加入原选编范围');
// A different independently exported DSH source (disjoint record IDs) refuses.
await restoreDemo();cKey=await opens(coreFile);dKey=await opens(wrongFile);const wrong=await rawLayout();
assert.match(await preview(planFile,'未应用呈现方案'),/找不到兼容资料源/);await shot('presentation-12-wrong-source-rejected');await action('dismiss-local');assert.equal(await rawLayout(),wrong);
await restoreDemo();await opens(coreFile);await opens(dshFile);await opens(dshFile);const duplicate=await rawLayout();assert.match(await preview(planFile,'未应用呈现方案'),/重复或歧义/);await action('dismiss-local');assert.equal(await rawLayout(),duplicate);
await restoreDemo();assert.deepEqual(await storage(),demoSaved);assert.deepEqual(await p.locator('.node').evaluateAll(ns=>ns.map(n=>[n.dataset.id,n.getAttribute('transform')])),demoPos);
assert.ok(await p.evaluate(()=>__writes.every(a=>!JSON.stringify(a).includes('local-')&&!JSON.stringify(a).includes('新增测试疑问'))));
assert.deepEqual(errs,[]);assert.ok(reqs.every(u=>u.startsWith('file:')||u.startsWith('blob:')));assert.equal(digest(dshFile),prov.sha256);assert.equal(digest(coreFile),cp.files['core-v06-snapshot.json']);
console.log('PASS 错资料源拒绝不改布局；全程无外部请求、异常、私人持久写入或源文件写回；清除后合成演示原位恢复');
fs.writeFileSync(path.join(__dirname,'dist','presentation-metrics.json'),JSON.stringify({browser:browser.version(),platform:process.platform,exact:{sources:f.sources.length,workspaces:f.workspaces.length,positions:f.workspaces.reduce((n,w)=>n+w.positions.length,0),stamps:f.workspaces.reduce((n,w)=>n+w.stamps.length,0),ranges:f.workspaces.find(w=>w.source==='composition').blocks.length,coordinatesExact:true,cameraExact:true,bodyLeak:false},partial:report,wrongRejected:true,duplicateRejected:true,invalidRejected:4,privateWrites:0,externalRequests:0},null,2));await browser.close()
})().catch(e=>{console.error(e);process.exit(1)});
