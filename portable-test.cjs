const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launch,htmlURL}=require('./test-browser.cjs');
async function test(browser){
 const p=await browser.newPage({offline:true});
 p.setDefaultTimeout(5000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('network')});
 await p.goto(htmlURL());
 await p.click('#compose');
 await p.evaluate(()=>{
   const ids=[...V.byId.keys()].slice(0,3);
   if(ids.length!==3)throw Error('need demo records');
   blocks=[{name:'一组',ids:ids.slice(0,2)},{name:'二组',ids:ids.slice(1)},{name:'隐藏组',ids:ids.slice(0,1)}];
   V.byId.get(ids[0]).text='甲😀甲😀</script><img src=x onerror=alert(1)>';
   V.byId.get(ids[1]).text='独立第二项';
   V.byId.get(ids[2]).text='第三条未选择';
   notes.push({anchor:ids[0],revisions:[{text:'私有历史'},{by:'agent',session:'私有会话',text:'暂时带出说明'}]});
 });
 await p.click('#layers');
 await p.click('[data-act="edition-ranges"]');
 const boxes=p.locator('.edition-range');
 assert.ok(await p.isDisabled('#edition-range-next'));
 await boxes.first().check();await boxes.last().check();
 await p.click('#edition-range-next');
 assert.equal(await p.locator('#edition-preview article').count(),2);
 await p.locator('#edition-preview input[data-option]').first().check();
 async function save(selector,i){
   const wait=p.waitForEvent('download');
   await p.click(selector);
   const file=path.join(__dirname,'dist','portable-'+i+'.html');
   await (await wait).saveAs(file);
   const body=fs.readFileSync(file,'utf8');
   assert.doesNotMatch(body,/第三条未选择|私有会话|私有历史|隐藏组|atlas-connect-v1|<img src=x/);
   if(i)assert.ok(!body.includes('暂时带出说明'));
   await p.goto(pathToFileURL(file).href);
 }
 await save('#edition-save',0);
 console.log('PASS 命名范围合并去重，未选正文、历史、会话和宿主桥未带出');
 const first=p.locator('article').first();
 async function select(start,end,cross=false){
   await p.evaluate(([a,b,c])=>{
     const nodes=document.querySelectorAll('article p');
     const s=getSelection();s.removeAllRanges();
     s.setBaseAndExtent(nodes[0].firstChild,a,nodes[c?1:0].firstChild,b);
   },[start,end,cross]);
 }
 const add=()=>first.locator('.edition-excerpt-add').click();
 const marks=first.locator('.edition-excerpt');
 await select(0,1,true);await add();assert.equal(await marks.count(),0);
 for(const i of [0,0,3]){await select(i,i+3);await add()}
 assert.equal(await marks.count(),2);
 assert.equal(await marks.last().getAttribute('data-start'),'2');
 await first.locator('.edition-annotation-keep').uncheck();
 await first.locator('textarea').fill('重读😀');
 await save('#edition-again',1);
 assert.equal(await marks.count(),2);
 assert.equal(await first.locator('textarea').inputValue(),'重读😀');
 await first.locator('.edition-excerpt-remove').first().click();
 await save('#edition-again',2);
 assert.equal(await marks.count(),1);
 assert.equal(await marks.getAttribute('data-start'),'2');
 console.log('PASS 断网摘录按码点定位，拒绝跨项和重复，取消批注后两轮另存保留删改');
 assert.deepEqual(errors,[]);
}
(async()=>{const b=await launch();try{await test(b)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
