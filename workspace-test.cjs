const {launch,htmlURL}=require('./test-browser.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const dsh=require('./test-data/dsh-v7-scale-graph-data.json');
const core=require('./test-data/core-v06-snapshot.json');
const token='hidden-raw-field-测试';
async function test(browser){
 const page=await browser.newPage({viewport:{width:1366,height:820}});
 page.setDefaultTimeout(6000);
 const errors=[],requests=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 page.on('request',r=>{if(!r.url().startsWith('file:'))requests.push(r.url())});
 await page.goto(htmlURL());
 const el=s=>page.locator(s),click=s=>el(s).click();
 const act=a=>click('[data-act="'+a+'"]');
 const load=data=>el('#local-file').setInputFiles({name:'不可泄露的原名.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 const save=async()=>{
   await click('#save-presentation');await act('preview-workspace');
   assert.equal(await el('[data-act=download-workspace]').isDisabled(),true);
   assert.match(await el('#dialog-body').innerText(),/未展示/);
   await el('#workspace-consent').check();
   const download=page.waitForEvent('download');
   await act('download-workspace');
   return JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
 };
 const state=()=>page.evaluate(()=>({
   positions:map.snapshot().locations,stamps:map.snapshot().stamps.map(s=>[s.name,s.members]),
   blocks:blocks.map(b=>[b.name,b.ids]),camera:map.camera(),focus:S.focus,active:activePresentation(),
   sources:Object.keys(D),count:visible.length
 }));
 const storage=()=>page.evaluate(()=>JSON.stringify(localStorage));
 await load(core);await act('dismiss-local');
 await load({...dsh,hiddenField:token});await act('dismiss-local');
 await click('#compose');await click('#add-block');
 for(const q of dsh.questions.slice(0,4))await el('[data-pick-id$="::'+q.id+'"]').check();
 const label='私人范围 <测试> + "引号"';
 await el('#block-name').fill(label);await click('#pick-add');await click('#fit');
 const press=(index,key)=>el('.node[data-id$="::'+dsh.questions[index].id+'"]').press(key);
 await press(0,'Enter');await press(1,'Shift+Enter');
 await act('lock');await el('#stamp-name').fill('我的图章');await act('confirm-lock');
 await press(2,'Enter');await click('#plus');
 const before=await state(),store=await storage();
 await click('#save-presentation');const regular=page.waitForEvent('download');await act('download-presentation');
 const layout=fs.readFileSync(await (await regular).path(),'utf8');
 for(const word of [label,token,'我的图章','不可泄露的原名'])assert.ok(!layout.includes(word));
 const file=await save();
 assert.equal(file.sources.length,2);assert.ok(file.sources[1].raw.includes(token));
 assert.ok(!JSON.stringify(file).includes('不可泄露的原名'));
 assert.equal(await storage(),store);assert.ok(!store.includes(token));
 console.log('PASS 私人工作区显式确认，普通呈现方案不带正文、私名或未展示字段');
 await load(file);
 await el('#toast').filter({hasText:'先保存并清除'}).waitFor();
 assert.deepEqual(await state(),before);
 await page.reload();await el('.node').first().waitFor();
 await load(file);await act('dismiss-local');
 assert.equal(await page.evaluate(()=>privateSession||!!pendingWorkspace),false);
 const tamper=structuredClone(file);tamper.sources.reverse();
 await load(tamper);await el('#toast').filter({hasText:'校验失败'}).waitFor();
 assert.equal(await page.evaluate(()=>privateSession),false);
 const invalid=structuredClone(file);delete invalid.checksum;invalid.sources[0].raw='{}';
 invalid.checksum=createHash('sha256').update(JSON.stringify(invalid)).digest('hex');
 await load(invalid);await el('#toast').filter({hasText:'未识别'}).waitFor();
 assert.equal(await page.evaluate(()=>privateSession),false);
 console.log('PASS 拒绝覆盖现有会话，取消、损坏或校验通过但快照错误均不导入');
 await load(file);await act('apply-workspace');
 assert.deepEqual(await state(),before);
 assert.equal(await el('.stamp-border').count(),1);
 assert.equal(await page.evaluate(()=>historyPast.length),0);
 const again=await save();
 assert.deepEqual(again.sources,file.sources);
 await click('#close-local');await act('confirm-close-local');
 assert.equal(await page.evaluate(()=>JSON.stringify(D).includes('hidden-raw-field')||!!pendingWorkspace),false);
 assert.ok(!(await storage()).includes(token));
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('PASS 重新打开双来源、镜头、选择、图章与自定义名称，支持再存与清除');
}
launch().then(async browser=>{try{await test(browser)}finally{await browser.close()}})
 .catch(e=>{console.error(String(e.stack).slice(0,1200));process.exitCode=1});
