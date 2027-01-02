// Standalone Wenlu acceptance test against the already-built standalone HTML.
// Synthetic fixtures only. No source writes, no storage writes outside the page.
'use strict';
const {launch,htmlURL}=require('./test-browser.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');

const ROOT=__dirname;
const DIST=path.join(ROOT,'dist');
const PAGE=path.join(DIST,'Atlas-自由画布.html');
const FIXTURE=require('./test-data/dsh-v7-density-graph-data.json');
const SEARCH_QUERY=FIXTURE.questions[0].text.slice(0,12);
const results=[];

function ok(name,condition,detail=''){
  const pass=!!condition;
  results.push({name,pass,detail:pass?'':String(detail)});
  console.log((pass?'PASS ':'FAIL ')+name+(pass?'':' :: '+String(detail).slice(0,1800)));
}
async function stage(name,fn){
  try{await fn();ok(name,true)}
  catch(e){ok(name,false,String(e&&e.message||e).slice(0,1800))}
}
async function section(fn){
  try{await fn()}
  catch(e){ok('narrow flow interrupted',false,String(e&&e.stack||e).slice(0,1800))}
}

async function makePage(browser,{width=1366,height=820}={}){
  const page=await browser.newPage({viewport:{width,height}});
  page.setDefaultTimeout(6500);
  const errors=[],remote=[];
  page.on('pageerror',e=>errors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text())});
  page.on('request',r=>{if(!r.url().startsWith('file:'))remote.push(r.url())});
  return {page,errors,remote};
}

async function settle(page,{max=18000,quiet=4,interval=80}={}){
  const start=Date.now();let prev=null,same=0;
  while(Date.now()-start<max){
    const sig=await page.evaluate(()=>{
      const net=document.getElementById('net');
      if(!net||typeof map==='undefined')return 'pending';
      const nodes=[...document.querySelectorAll('#net .node')];
      const picks=[0,Math.floor(nodes.length/2),nodes.length-1].filter((v,i,a)=>v>=0&&v<nodes.length&&a.indexOf(v)===i);
      const boxes=picks.map(i=>{const r=nodes[i].getBoundingClientRect();return r.x.toFixed(2)+','+r.y.toFixed(2)+','+r.width.toFixed(2)+','+r.height.toFixed(2)}).join(';');
      const c=map.camera();
      return (net.dataset.physicsFrames||'')+'|'+boxes+'|'+c.cx.toFixed(4)+','+c.cy.toFixed(4)+','+c.scale.toFixed(6);
    });
    if(sig===prev)same++;else same=0;
    prev=sig;
    if(same>=quiet)return;
    await page.waitForTimeout(interval);
  }
}

async function loadLocal(page){
  await page.goto(htmlURL());
  await page.locator('#local-file').setInputFiles(path.join(ROOT,'test-data','dsh-v7-density-graph-data.json'));
  await page.locator('[data-act="dismiss-local"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#net .node').length>0);
  await page.waitForTimeout(160);
  await settle(page);
}

async function centralTarget(page){
  const target=await page.evaluate(()=>{
    const pr=document.getElementById('plot').getBoundingClientRect();
    const cx=pr.left+pr.width/2,cy=pr.top+pr.height/2;
    const list=[...document.querySelectorAll('#net .node:not(.compact-node)')].map(n=>{
      const r=n.querySelector('.node-glyph .dot')?.getBoundingClientRect();
      return r&&{id:n.dataset.id,x:r.x+r.width/2,y:r.y+r.height/2};
    }).filter(Boolean).filter(p=>p.x>pr.left+110&&p.x<pr.right-110&&p.y>pr.top+145&&p.y<pr.bottom-155);
    list.sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy));
    return list[0]||null;
  });
  if(!target)throw Error('no central non-compact node found');
  return target;
}

async function dotCenter(page,id){
  return page.evaluate(id=>{
    const r=document.querySelector('.node[data-id="'+id+'"] .node-glyph .dot')?.getBoundingClientRect();
    return r?{x:r.x+r.width/2,y:r.y+r.height/2}:null;
  },id);
}

async function openCentralCard(page){
  const target=await centralTarget(page);
  await page.mouse.click(target.x,target.y);
  await page.waitForFunction(id=>!!document.querySelector('.node[data-id="'+id+'"] .card-content:not([hidden])'),target.id);
  await page.waitForTimeout(180);
  await settle(page);
  return target;
}

async function dragSplitter(page,selector,dx){
  const hb=await page.locator(selector).boundingBox();
  if(!hb)throw Error('splitter has no box: '+selector);
  const x=hb.x+hb.width/2,y=hb.y+Math.min(320,hb.height/2);
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+dx,y,{steps:10});
  await page.mouse.up();
  await page.waitForTimeout(220);
}

async function narrowGeom(page){
  return page.evaluate(()=>{
    const R=sel=>{const e=document.querySelector(sel);if(!e)return null;const r=e.getBoundingClientRect();return {
      left:+r.left.toFixed(2),top:+r.top.toFixed(2),right:+r.right.toFixed(2),bottom:+r.bottom.toFixed(2),
      width:+r.width.toFixed(2),height:+r.height.toFixed(2),hidden:e.hidden,display:getComputedStyle(e).display
    }};
    const nh=document.getElementById('resize-nav'),rh=document.getElementById('resize-reader');
    return {
      iw:innerWidth,ih:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,
      nav:R('#nav'),reader:R('#drawer'),plot:R('#plot'),dock:R('#create-dock'),zoom:R('.zoom-group'),
      tools:R('#canvas-tools'),navHidden:document.getElementById('nav').hidden,readerHidden:document.getElementById('drawer').hidden,
      close:R('#close'),navHandle:R('#resize-nav'),readerHandle:R('#resize-reader'),
      navRange:[+nh.getAttribute('aria-valuemin'),+nh.getAttribute('aria-valuenow'),+nh.getAttribute('aria-valuemax')],
      readerRange:[+rh.getAttribute('aria-valuemin'),+rh.getAttribute('aria-valuenow'),+rh.getAttribute('aria-valuemax')]
    };
  });
}

async function openReaderBySearch(page){
  await page.locator('#search').fill(SEARCH_QUERY);
  await page.locator('#matches .result').first().waitFor({state:'visible'});
  await page.locator('#matches .result').first().click();
  await page.waitForFunction(()=>!document.getElementById('drawer').hidden);
  await page.waitForTimeout(260);
  await settle(page,{max:12000});
}

(async()=>{
  fs.mkdirSync(DIST,{recursive:true});
  assert.ok(fs.existsSync(PAGE),'dist HTML missing; run node build.mjs first');
  const htmlHash=crypto.createHash('sha256').update(fs.readFileSync(PAGE)).digest('hex');
  const browser=await launch();
  console.log('Browser: '+browser.browserType().name()+' '+browser.version());
  console.log('HTML: '+path.relative(ROOT,PAGE)+' sha256='+htmlHash);
  try{
    // ---------------------------------------------------------------- theme
    await stage('theme: light -> dark -> light preserves coordinates, geometry and records',async()=>{
      const {page,errors,remote}=await makePage(browser);
      try{
        await loadLocal(page);
        const target=await openCentralCard(page);
        await page.locator('#selection-tools [data-act="pin"]').click();
        await page.waitForTimeout(120);
        await settle(page);
        const snap=()=>page.evaluate(id=>({
          dark:document.body.classList.contains('dark'),
          pressed:document.getElementById('atlas-theme-toggle').getAttribute('aria-pressed'),
          label:document.getElementById('atlas-theme-toggle').getAttribute('aria-label'),
          icon:document.getElementById('atlas-theme-toggle').querySelector('path').getAttribute('d'),
          tokens:{bg:getComputedStyle(document.body).getPropertyValue('--bg').trim(),
            chrome:getComputedStyle(document.body).getPropertyValue('--chrome').trim(),
            blue:getComputedStyle(document.body).getPropertyValue('--blue').trim()},
          cam:map.camera(),snapshot:map.snapshot(),world:document.querySelector('#net g').getAttribute('transform'),
          nodes:[...document.querySelectorAll('#net .node')].map(n=>({
            id:n.dataset.id,kind:n.dataset.kind,key:n.dataset.visualKey,origin:n.dataset.visualOrigin,
            transform:n.getAttribute('transform'),presentation:n.dataset.presentation
          })),
          records:JSON.stringify({events:V.events,state:[...V.state],heads:V.heads,nodes:V.nodes.map(n=>[n.id,n.kind,n.title,n.topic,n.rawKind,n.importFormat,n.synthetic])}),
          cardVisible:!!document.querySelector('.node[data-id="'+id+'"] .card-content:not([hidden])'),
          pinned:map.isPinned(id)
        }),target.id);
        const light=await snap();
        assert.equal(light.dark,false);assert.equal(light.pressed,'false');
        assert.equal(light.tokens.bg,'#fafbfc');assert.equal(light.tokens.chrome,'#e9ecef');assert.equal(light.tokens.blue,'#2d60bf');
        assert.equal(light.cardVisible,true);assert.equal(light.pinned,true);
        await page.locator('#atlas-theme-toggle').click();
        await page.waitForTimeout(350);
        const dark=await snap();
        assert.equal(dark.dark,true);assert.equal(dark.pressed,'true');assert.match(dark.label,/浅色/);
        assert.equal(dark.tokens.bg,'#0c2221');assert.equal(dark.tokens.chrome,'#102d2c');assert.equal(dark.tokens.blue,'#8af4c9');
        assert.notEqual(dark.icon,light.icon);
        for(const key of ['cam','snapshot','world','nodes','records','cardVisible','pinned'])
          assert.deepEqual(dark[key],light[key],'dark changed '+key);
        await page.screenshot({path:path.join(DIST,'wenlu-theme-dark.png')});
        await page.locator('#atlas-theme-toggle').click();
        await page.waitForTimeout(350);
        const back=await snap();
        assert.equal(back.dark,false);assert.equal(back.pressed,'false');
        assert.equal(back.tokens.bg,'#fafbfc');assert.equal(back.tokens.chrome,'#e9ecef');assert.equal(back.tokens.blue,'#2d60bf');
        assert.equal(back.icon,light.icon);
        for(const key of ['cam','snapshot','world','nodes','records','cardVisible','pinned'])
          assert.deepEqual(back[key],light[key],'return to light changed '+key);
        assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
        console.log('  evidence: nodes='+light.nodes.length+' cardVisible='+light.cardVisible+' pinned='+light.pinned+' tokens '+JSON.stringify(light.tokens)+' -> '+JSON.stringify(dark.tokens));
      }finally{await page.close()}
    });

    // --------------------------------------------------------------- digits
    await stage('digits: 1-6 switch tools, repeat idempotently, and inputs/dialog/modifiers do not trigger',async()=>{
      const {page,errors,remote}=await makePage(browser);
      try{
        await page.goto(htmlURL());
        await page.waitForFunction(()=>document.querySelectorAll('#net .node').length>0);
        await page.waitForTimeout(200);
        const state=()=>page.evaluate(()=>({
          tool:createTool,composing,privateSession,dialog:document.getElementById('dialog').open,
          title:document.getElementById('dialog-title').textContent,
          pressed:['select','pin','note','text','mark'].filter(k=>document.getElementById('tool-'+k).getAttribute('aria-pressed')==='true'),
          active:(document.activeElement?.id||document.activeElement?.className||document.activeElement?.tagName||''),
          search:document.getElementById('search').value
        }));
        const meta=await page.evaluate(()=>['tool-select','tool-pin','tool-note','tool-text','tool-mark','notes'].map((id,i)=>{
          const b=document.getElementById(id);
          return {id,data:b.dataset.shortcut,aria:b.getAttribute('aria-keyshortcuts'),after:getComputedStyle(b,'::after').content,title:b.title};
        }));
        assert.deepEqual(meta.map(m=>m.data),['1','2','3','4','5','6']);
        assert.deepEqual(meta.map(m=>m.aria),['1','2','3','4','5','6']);
        assert.deepEqual(meta.map(m=>m.after),['"1"','"2"','"3"','"4"','"5"','"6"']);
        assert.ok(meta.every((m,i)=>m.title.includes('快捷键 '+(i+1))),'shortcut tooltip label missing');
        await page.locator('#net').focus();
        const seq=[['1','select'],['2','pin'],['2','pin'],['3','note'],['3','note'],['4','text'],['4','text'],['5','mark'],['5','mark'],['1','select']];
        let enteredComposition=false;
        for(const [key,expected] of seq){
          await page.keyboard.press(key);
          await page.waitForTimeout(90);
          const s=await state();
          assert.deepEqual(s.pressed,[expected],'after '+key+' expected '+expected+' got '+JSON.stringify(s));
          assert.equal(s.tool,expected,'createTool after '+key);
          assert.equal(s.dialog,false,'unexpected dialog after '+key);
          if(['3','4','5'].includes(key)){enteredComposition=true;assert.equal(s.composing,true,'digit '+key+' should enter composing canvas')}
          if(expected==='select'&&enteredComposition)assert.equal(s.composing,true,'leaving a composition tool keeps composition mode');
        }
        // 6 opens the notes/list dialog. Digits inside an open dialog must not switch tools.
        await page.locator('#net').focus();
        await page.keyboard.press('6');
        await page.waitForTimeout(160);
        let s=await state();
        assert.equal(s.dialog,true);assert.equal(s.title,'便签、文本与标记');assert.deepEqual(s.pressed,['select']);
        for(const key of ['2','3','4','5','6']){
          await page.keyboard.press(key);await page.waitForTimeout(55);
          s=await state();
          assert.equal(s.tool,'select','dialog key '+key);assert.equal(s.dialog,true,'dialog key '+key+' closed it');
          assert.deepEqual(s.pressed,['select'],'dialog key '+key+' changed tool');
        }
        await page.keyboard.press('Escape');
        await page.waitForTimeout(140);
        assert.equal((await state()).dialog,false,'Escape did not close list dialog');
        // Real typing in the search box while a creation tool is active.
        await page.locator('#net').focus();await page.keyboard.press('3');await page.waitForTimeout(90);
        await page.locator('#search').click();
        await page.keyboard.type('123456',{delay:18});
        s=await state();
        assert.equal(s.search,'123456');assert.equal(s.tool,'note');assert.deepEqual(s.pressed,['note']);
        assert.equal(s.dialog,false);
        await page.locator('#search').fill('');
        await page.locator('#net').focus();await page.keyboard.press('1');await page.waitForTimeout(80);
        // Real typing in the note textarea opened by the note tool's Enter shortcut.
        await page.locator('#net').focus();await page.keyboard.press('3');await page.waitForTimeout(90);
        await page.locator('#tool-note').focus();await page.keyboard.press('Enter');
        await page.waitForFunction(()=>document.getElementById('dialog').open&&document.activeElement.id==='note-text');
        await page.keyboard.type('123456',{delay:18});
        assert.equal(await page.locator('#note-text').inputValue(),'123456');
        s=await state();
        assert.equal(s.tool,'note');assert.deepEqual(s.pressed,['note']);assert.equal(s.dialog,true);assert.equal(s.title,'写便签');
        await page.locator('#dialog-close').click();
        await page.waitForFunction(()=>!document.getElementById('dialog').open);
        // Modifier, repeat, and IME composition events are ignored.
        await page.locator('#net').focus();await page.keyboard.press('1');await page.waitForTimeout(80);
        const guard=await page.evaluate(()=>{
          const net=document.getElementById('net');
          const fire=(init)=>net.dispatchEvent(new KeyboardEvent('keydown',{key:'2',bubbles:true,cancelable:true,...init}));
          const out={};
          for(const [k,init] of [['ctrl',{ctrlKey:true}],['meta',{metaKey:true}],['alt',{altKey:true}],['shift',{shiftKey:true}],['repeat',{repeat:true}],['composing',{isComposing:true}]])out[k]=fire(init);
          out.toolAfterGuards=createTool;
          out.normalCanceled=!fire({});
          out.toolAfterNormal=createTool;
          return out;
        });
        for(const k of ['ctrl','meta','alt','shift','repeat','composing'])assert.equal(guard[k],true,k+' should not be consumed as a shortcut');
        assert.equal(guard.toolAfterGuards,'select');
        assert.equal(guard.normalCanceled,true);assert.equal(guard.toolAfterNormal,'pin');
        await page.keyboard.press('3');await page.waitForTimeout(80);
        const repeatNote=await page.evaluate(()=>{
          const net=document.getElementById('net');
          const notCanceled=net.dispatchEvent(new KeyboardEvent('keydown',{key:'3',bubbles:true,cancelable:true,repeat:true}));
          return {notCanceled,tool:createTool};
        });
        assert.equal(repeatNote.notCanceled,true);assert.equal(repeatNote.tool,'note');
        await page.locator('#search').fill('');
        await page.locator('#search').focus();
        const inInput=await page.evaluate(()=>{
          const el=document.getElementById('search');
          const notCanceled=el.dispatchEvent(new KeyboardEvent('keydown',{key:'2',bubbles:true,cancelable:true}));
          return {notCanceled,tool:createTool};
        });
        assert.equal(inInput.notCanceled,true);assert.equal(inInput.tool,'note');
        assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
        console.log('  evidence: shortcuts '+meta.map(m=>m.after).join(' ')+'; guarded '+JSON.stringify(guard)+'; input echo "123456" in search and note-textarea');
      }finally{await page.close()}
    });

    // ------------------------------------------------------ card right click
    await stage('card: right-click collapses explicit card; camera, pins, selection and tool stay unchanged',async()=>{
      const {page,errors,remote}=await makePage(browser);
      try{
        await loadLocal(page);
        const target=await openCentralCard(page);
        await page.locator('#selection-tools [data-act="pin"]').click();
        await page.waitForTimeout(120);
        await settle(page);
        const card=page.locator('.node[data-id="'+target.id+'"] .card-content:not([hidden])');
        const read=()=>page.evaluate(id=>({
          mode:map.cardMode(id),focus:S.focus,multi:[...multi],tool:createTool,pinned:map.isPinned(id),
          cam:map.camera(),snapshot:map.snapshot(),cards:[...cards],blocked:[...blockedAuto],
          presentation:document.querySelector('.node[data-id="'+id+'"]').dataset.presentation,
          visible:!!document.querySelector('.node[data-id="'+id+'"] .card-content:not([hidden])'),
          stored:privateLayouts[layoutKey()]?{cards:privateLayouts[layoutKey()].cards,blocked:privateLayouts[layoutKey()].blocked}:null
        }),target.id);
        const before=await read();
        assert.equal(before.mode,'explicit');assert.equal(before.pinned,true);assert.equal(before.tool,'select');
        let bb=await card.locator('.mini-card-body').boundingBox();
        assert.ok(bb&&bb.x>=0&&bb.y>=0&&bb.x+bb.width<=1366&&bb.y+bb.height<=820,'card body outside viewport '+JSON.stringify(bb));
        await page.mouse.click(bb.x+Math.min(bb.width-10,bb.width*0.6),bb.y+Math.min(bb.height-10,Math.max(16,bb.height*0.42)),{button:'right'});
        await page.waitForTimeout(260);
        const after=await read();
        assert.equal(after.mode,null);assert.equal(after.visible,false);assert.equal(after.presentation,'node');
        assert.equal(after.cards.includes(target.id),false);assert.equal(after.blocked.includes(target.id),true);
        assert.deepEqual(after.cam,before.cam);
        assert.deepEqual(after.snapshot.pins,before.snapshot.pins);
        assert.deepEqual(after.snapshot.stamps,before.snapshot.stamps);
        assert.deepEqual(after.snapshot.cardOffsets,before.snapshot.cardOffsets);
        assert.equal(after.focus,before.focus);assert.deepEqual(after.multi,before.multi);
        assert.equal(after.tool,before.tool);assert.equal(after.pinned,true);
        assert.equal(after.stored.cards.includes(target.id),false,'persisted cards still include collapsed card');
        assert.equal(after.stored.blocked.includes(target.id),true,'persisted blocked preview missing');
        await page.screenshot({path:path.join(DIST,'wenlu-card-right-collapsed.png')});
        console.log('  evidence: explicit collapse mode '+before.mode+' -> '+after.mode+', pins '+JSON.stringify(before.pinned)+', camera preserved, tool '+after.tool);
        // Reopen with the select tool, then verify Shift+right-click and blank right-click are not suppressed.
        await page.keyboard.press('1');await page.waitForTimeout(80);
        const dot=await dotCenter(page,target.id);
        await page.mouse.click(dot.x,dot.y);
        await page.waitForFunction(id=>map.cardMode(id)==='explicit',target.id);
        await page.waitForTimeout(160);
        await settle(page);
        bb=await card.locator('.mini-card-body').boundingBox();
        const px=bb.x+Math.min(bb.width-10,bb.width*0.6),py=bb.y+Math.min(bb.height-10,Math.max(16,bb.height*0.42));
        await page.keyboard.down('Shift');
        await page.mouse.click(px,py,{button:'right'});
        await page.keyboard.up('Shift');
        await page.waitForTimeout(200);
        const shifted=await read();
        assert.equal(shifted.mode,'explicit');assert.equal(shifted.visible,true);assert.equal(shifted.blocked.includes(target.id),false);
        const notCanceled=await page.evaluate(id=>{
          const body=document.querySelector('.node[data-id="'+id+'"] .card-content:not([hidden]) .mini-card-body');
          const shiftEv=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,shiftKey:true,view:window});
          const shiftNotCanceled=body.dispatchEvent(shiftEv);
          const blankEv=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,view:window});
          const blankNotCanceled=document.getElementById('net').dispatchEvent(blankEv);
          return {shiftNotCanceled,blankNotCanceled};
        },target.id);
        assert.equal(notCanceled.shiftNotCanceled,true,'Shift+right-click was canceled');
        assert.equal(notCanceled.blankNotCanceled,true,'blank graph right-click was canceled');
        assert.equal((await read()).mode,'explicit');
        // Normal right-click on the reopened card still collapses.
        await page.mouse.click(px,py,{button:'right'});
        await page.waitForTimeout(220);
        assert.equal((await read()).mode,null);
        assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
      }finally{await page.close()}
    });

    await stage('card: right-click keeps the active pin tool',async()=>{
      const {page,errors,remote}=await makePage(browser);
      try{
        await loadLocal(page);
        const target=await openCentralCard(page);
        await page.locator('#selection-tools [data-act="pin"]').click();
        await page.waitForTimeout(120);
        await page.keyboard.press('2');await page.waitForTimeout(90);
        await settle(page);
        assert.equal(await page.evaluate(()=>createTool),'pin');
        const bb=await page.locator('.node[data-id="'+target.id+'"] .card-content:not([hidden]) .mini-card-body').boundingBox();
        await page.mouse.click(bb.x+Math.min(bb.width-10,bb.width*0.6),bb.y+Math.min(bb.height-10,Math.max(16,bb.height*0.42)),{button:'right'});
        await page.waitForTimeout(240);
        const after=await page.evaluate(id=>({tool:createTool,mode:map.cardMode(id)}),target.id);
        assert.equal(after.mode,null,'card did not collapse');
        assert.equal(after.tool,'pin','right-click changed active tool');
        assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
      }finally{await page.close()}
    });

    await stage('card: right-click closes auto reading preview and remembers it without moving camera/pin/selection',async()=>{
      const {page,errors,remote}=await makePage(browser);
      try{
        await page.goto(htmlURL());
        await page.waitForFunction(()=>document.querySelectorAll('#net .node').length>0);
        await page.waitForTimeout(220);
        await settle(page);
        await page.locator('#layers').click();
        assert.equal(await page.locator('#auto-preview').count(),1,'auto-preview setting missing');
        await page.locator('#auto-preview').check();
        await page.locator('[data-act="apply-settings"]').click();
        await page.waitForFunction(()=>!document.getElementById('dialog').open);
        await page.waitForTimeout(220);
        await settle(page);
        const pick=await page.evaluate(()=>{
          const pr=document.getElementById('plot').getBoundingClientRect(),cx=pr.left+pr.width/2,cy=pr.top+pr.height/2;
          const list=[...document.querySelectorAll('#net .node:not(.compact-node)')].map(n=>{
            const r=n.querySelector('.node-glyph .dot')?.getBoundingClientRect();
            return r&&{id:n.dataset.id,x:r.x+r.width/2,y:r.y+r.height/2};
          }).filter(Boolean).sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy));
          return list[0]||null;
        });
        assert.ok(pick,'no node to select');
        await page.locator('.node[data-id="'+pick.id+'"]').press('Enter');
        await page.waitForTimeout(140);
        for(let i=0;i<4;i++){await page.locator('#plus').click();await page.waitForTimeout(110)}
        await settle(page);
        const read=()=>page.evaluate(id=>({
          tier:map.tier(),mode:map.cardMode(id),autoPreview,focus:S.focus,multi:[...multi],pinned:map.isPinned(id),
          cam:map.camera(),snapshot:map.snapshot(),cards:[...cards],blocked:[...blockedAuto],
          card:!!document.querySelector('.node[data-id="'+id+'"] .card-content:not([hidden])'),
          cls:document.querySelector('.node[data-id="'+id+'"]').getAttribute('class')
        }),pick.id);
        let s=await read();
        assert.equal(s.tier,'read');assert.equal(s.mode,'auto');assert.equal(s.autoPreview,true);assert.equal(s.card,true);assert.match(s.cls,/auto-preview/);
        const body=page.locator('.node[data-id="'+pick.id+'"] .card-content:not([hidden]) .mini-card-body');
        let bb=await body.boundingBox();
        assert.ok(bb&&bb.x>=0&&bb.y>=0&&bb.x+bb.width<=1366&&bb.y+bb.height<=820,'auto card outside viewport '+JSON.stringify(bb));
        await page.locator('#selection-tools [data-act="pin"]').click();
        await page.waitForTimeout(160);
        const before=await read();
        assert.equal(before.pinned,true);assert.equal(before.mode,'auto');
        await page.mouse.click(bb.x+Math.min(bb.width-12,bb.width*0.55),bb.y+Math.min(bb.height-12,Math.max(18,bb.height*0.4)),{button:'right'});
        await page.waitForTimeout(300);
        const after=await read();
        assert.equal(after.mode,null);assert.equal(after.card,false);assert.doesNotMatch(after.cls,/auto-preview/);
        assert.equal(after.blocked.includes(pick.id),true);assert.equal(after.autoPreview,true);
        assert.deepEqual(after.cam,before.cam);
        assert.deepEqual(after.snapshot.pins,before.snapshot.pins);
        assert.deepEqual(after.snapshot.stamps,before.snapshot.stamps);
        assert.deepEqual(after.snapshot.cardOffsets,before.snapshot.cardOffsets);
        assert.equal(after.focus,before.focus);assert.deepEqual(after.multi,before.multi);assert.equal(after.pinned,true);
        await page.screenshot({path:path.join(DIST,'wenlu-card-auto-collapsed.png')});
        const other=await page.evaluate(id=>[...document.querySelectorAll('#net .node')].map(n=>n.dataset.id).find(x=>x!==id),pick.id);
        await page.locator('.node[data-id="'+other+'"]').press('Enter');
        await page.waitForTimeout(260);
        await page.locator('.node[data-id="'+pick.id+'"]').press('Enter');
        await page.waitForTimeout(340);
        const refocus=await read();
        assert.equal(refocus.focus,pick.id);assert.equal(refocus.mode,null);assert.equal(refocus.card,false);
        assert.equal(refocus.blocked.includes(pick.id),true);assert.equal(refocus.autoPreview,true);
        assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
        console.log('  evidence: auto '+before.mode+' -> '+after.mode+', blocked='+JSON.stringify(after.blocked)+', autoPreview stays '+after.autoPreview+', refocus mode '+refocus.mode);
      }finally{await page.close()}
    });

    // ------------------------------------------------------- card font scale
    await stage('card: text, icon and all four buttons scale with per-card font 8-20; narrow card keeps controls reachable and scrollable',async()=>{
      const {page,errors,remote}=await makePage(browser);
      try{
        await loadLocal(page);
        const target=await openCentralCard(page);
        const root='.node[data-id="'+target.id+'"] .card-content:not([hidden])';
        const card=page.locator(root);
        const metrics=()=>page.evaluate(root=>{
          const c=document.querySelector(root);if(!c)return null;
          const h=c.querySelector('.mini-card'),hdr=c.querySelector('.mini-card-header'),body=c.querySelector('.mini-card-body'),title=c.querySelector('.mini-card-body b'),kind=c.querySelector('.mini-kind'),foot=c.querySelector('.mini-card-foot'),icon=c.querySelector('.mini-type-icon'),fo=c.querySelector('foreignObject');
          const cs=e=>getComputedStyle(e),num=e=>parseFloat(cs(e).fontSize);
          const R=e=>{const r=e.getBoundingClientRect();return {x:+r.x.toFixed(2),y:+r.y.toFixed(2),w:+r.width.toFixed(2),h:+r.height.toFixed(2),left:r.left,right:r.right,top:r.top,bottom:r.bottom}};
          return {
            font:num(h),bodyFont:num(body),titleFont:num(title),kindFont:num(kind),footFont:num(foot),
            icon:{...R(icon),w:parseFloat(cs(icon).width),h:parseFloat(cs(icon).height)},
            btns:[...c.querySelectorAll('.mini-card-buttons button')].map(b=>({t:b.textContent.trim(),fs:num(b),w:parseFloat(cs(b).width),h:parseFloat(cs(b).height),...R(b)})),
            card:R(c),fo:{...R(fo),w:fo.getAttribute('width'),h:fo.getAttribute('height')},
            header:{...R(hdr),sh:hdr.scrollHeight,ch:hdr.clientHeight,sw:hdr.scrollWidth,cw:hdr.clientWidth,ov:cs(hdr).overflowY},
            body:{...R(body),sh:body.scrollHeight,ch:body.clientHeight,ov:cs(body).overflowY},
            compact:h.classList.contains('compact-controls'),labels:[...c.querySelectorAll('.mini-card-buttons button')].map(b=>b.title)
          };
        },root);
        const near=(a,b,eps=0.02)=>Math.abs(a-b)<=eps;
        const assertRatios=(m,font)=>{
          assert.equal(m.font,font,'html font '+font);assert.equal(m.bodyFont,font);assert.equal(m.titleFont,font);
          assert.ok(near(m.kindFont/font,.87,.012),'kind ratio '+m.kindFont/font);
          assert.ok(near(m.footFont/font,.86,.012),'foot ratio '+m.footFont/font);
          assert.ok(near(m.icon.w/font,1.25,.02),'icon width ratio '+(m.icon.w/font));
          assert.ok(near(m.icon.h/font,1.25,.02),'icon height ratio '+(m.icon.h/font));
          assert.deepEqual(m.btns.map(b=>b.t),['−','+','↗','×']);
          for(const b of m.btns)assert.ok(near(b.fs/font,.91,.015),'button '+b.t+' font ratio '+(b.fs/font));
        };
        const plus=card.locator('.mini-card-buttons button[title="放大卡片文字与图标"]');
        const minus=card.locator('.mini-card-buttons button[title="缩小卡片文字与图标"]');
        const m11=await metrics();
        assertRatios(m11,11);
        assert.deepEqual(m11.labels,['缩小卡片文字与图标','放大卡片文字与图标','阅读全文','收起内容']);
        for(let i=0;i<3;i++){await plus.click();await page.waitForTimeout(55)}
        const m14=await metrics();assertRatios(m14,14);
        assert.ok(near(m14.btns[0].w/m11.btns[0].w,14/11,.03),'button width did not follow 11->14: '+m11.btns[0].w+' -> '+m14.btns[0].w);
        assert.ok(near(m14.btns[0].h/m11.btns[0].h,14/11,.03),'button height did not follow 11->14: '+m11.btns[0].h+' -> '+m14.btns[0].h);
        for(let i=0;i<6;i++){await minus.click();await page.waitForTimeout(45)}
        const m8=await metrics();assertRatios(m8,8);
        for(let i=0;i<2;i++){await minus.click();await page.waitForTimeout(45)}
        assert.equal((await metrics()).font,8,'lower clamp should stay at 8');
        for(let i=0;i<12;i++){await plus.click();await page.waitForTimeout(45)}
        assert.equal((await metrics()).font,20,'upper clamp should reach 20');
        for(let i=0;i<3;i++){await plus.click();await page.waitForTimeout(45)}
        const m20=await metrics();assertRatios(m20,20);
        for(const m of [m14,m8,m20])assert.deepEqual([m.fo.w,m.fo.h],[m11.fo.w,m11.fo.h],'font change must not auto-grow the card');
        await page.screenshot({path:path.join(DIST,'wenlu-card-font20.png')});
        // Shrink the same card to 92x62 with the resize handle's keyboard controls.
        await card.locator('[data-card-resize="se"]').focus();
        for(let i=0;i<7;i++)await page.keyboard.press('ArrowLeft');
        for(let i=0;i<5;i++)await page.keyboard.press('ArrowUp');
        await page.waitForTimeout(160);
        await settle(page,{max:10000});
        const small=await metrics();
        assert.equal(small.font,20);assert.deepEqual([small.fo.w,small.fo.h],['80','56'],'card should clamp at 92x62 world units');
        assert.equal(small.compact,true);
        assert.ok(small.card.w<80&&small.card.h<60,'card was not visually narrowed');
        for(const b of small.btns){
          assert.ok(b.left>=small.card.left-.6&&b.right<=small.card.right+.6,'button '+b.t+' clipped horizontally');
          assert.ok(b.top>=small.card.top-.6&&b.bottom<=small.card.bottom+.6,'button '+b.t+' clipped vertically');
          assert.ok(b.left>=0&&b.right<=1366&&b.top>=0&&b.bottom<=820,'button '+b.t+' outside viewport');
          assert.ok(b.left>=small.header.left-.6&&b.right<=small.header.right+.6&&b.top>=small.header.top-.6&&b.bottom<=small.header.bottom+.6,'button '+b.t+' not inside header');
          assert.ok(b.w>0&&b.h>0,'button '+b.t+' has zero hit area');
        }
        assert.ok(small.body.ch>0,'body collapsed to zero height');
        assert.ok(small.body.sh>small.body.ch&&small.body.ov==='auto','body/title is not scrollable');
        assert.ok(small.header.sh>small.header.ch&&small.header.ov==='auto','wrapped header cannot scroll to secondary info');
        await page.screenshot({path:path.join(DIST,'wenlu-card-small-font20.png')});
        await minus.click({timeout:4000});
        await page.waitForTimeout(90);
        const afterMinus=await metrics();
        assert.equal(afterMinus.font,19,'minus button did not work on the narrow card');
        assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
        console.log('  evidence: fonts '+[m8.font,m11.font,m14.font,m20.font].join('/')+' nav; 11px btn '+JSON.stringify({fs:m11.btns[0].fs,w:m11.btns[0].w,h:m11.btns[0].h,icon:m11.icon.w})+' -> 14px btn '+JSON.stringify({fs:m14.btns[0].fs,w:m14.btns[0].w,h:m14.btns[0].h,icon:m14.icon.w}));
        console.log('  evidence narrow card: '+JSON.stringify({card:{w:small.card.w,h:small.card.h},btns:small.btns.map(b=>[b.t,b.fs,b.w,b.h]),header:{sh:small.header.sh,ch:small.header.ch},body:{sh:small.body.sh,ch:small.body.ch},minusTo:afterMinus.font}));
      }finally{await page.close()}
    });

    // --------------------------------------------------------- desktop splitters
    await stage('splitters: left/right drag independently, keep world coordinates, and retain widths after close/reopen',async()=>{
      const {page,errors,remote}=await makePage(browser);
      try{
        await loadLocal(page);
        const rect=sel=>page.evaluate(sel=>{const e=document.querySelector(sel),r=e.getBoundingClientRect();return {
          left:+r.left.toFixed(2),width:+r.width.toFixed(2),hidden:e.hidden,display:getComputedStyle(e).display,
          now:+e.getAttribute('aria-valuenow'),min:+e.getAttribute('aria-valuemin'),max:+e.getAttribute('aria-valuemax')
        }},sel);
        const world=()=>page.evaluate(()=>({locations:map.snapshot().locations,records:JSON.stringify({events:V.events,state:[...V.state],heads:V.heads,nodes:V.nodes.map(n=>[n.id,n.kind,n.title,n.topic,n.rawKind,n.importFormat,n.synthetic])})}));
        const baseWorld=await world();
        let nav=await rect('#nav'),reader=await rect('#drawer'),navHandle=await rect('#resize-nav'),readerHandle=await rect('#resize-reader');
        assert.equal(nav.hidden,false);assert.equal(reader.hidden,true);assert.equal(readerHandle.hidden,true);
        assert.ok(Math.abs(nav.width-184)<1.5,'initial nav width '+nav.width);
        assert.equal(navHandle.now,Math.round(nav.width));assert.equal(navHandle.min,138);assert.equal(navHandle.max,380);
        // Left splitter drag right by 110px.
        await dragSplitter(page,'#resize-nav',110);
        await settle(page);
        const navWide=await rect('#nav');
        assert.ok(Math.abs(navWide.width-(nav.width+110))<1.6,'nav drag expected '+(nav.width+110)+' got '+navWide.width);
        assert.equal((await rect('#resize-nav')).now,Math.round(navWide.width));
        assert.deepEqual(await world(),baseWorld,'left pane resize changed world coordinates or records');
        await page.locator('#close-nav').click();await page.waitForTimeout(150);
        assert.equal((await rect('#nav')).hidden,true);
        assert.equal((await rect('#resize-nav')).hidden,true);
        await page.locator('#nav-toggle').click();await page.waitForTimeout(160);
        const navReopen=await rect('#nav');
        assert.equal(navReopen.hidden,false);
        assert.ok(Math.abs(navReopen.width-navWide.width)<1.2,'nav width not retained after reopen: '+navWide.width+' -> '+navReopen.width);
        // Open the reading panel using a synthetic search result.
        await openReaderBySearch(page);
        reader=await rect('#drawer');readerHandle=await rect('#resize-reader');
        assert.equal(reader.hidden,false);assert.equal(readerHandle.hidden,false);
        assert.ok(Math.abs(reader.width-296)<1.5,'initial reader width '+reader.width);
        assert.equal(readerHandle.now,Math.round(reader.width));assert.equal(readerHandle.min,220);assert.equal(readerHandle.max,600);
        const beforeReader=await world();
        await dragSplitter(page,'#resize-reader',-70);
        await settle(page);
        const readerWide=await rect('#drawer');
        assert.ok(Math.abs(readerWide.width-(reader.width+70))<2.2,'reader drag expected '+(reader.width+70)+' got '+readerWide.width);
        assert.equal((await rect('#resize-reader')).now,Math.round(readerWide.width));
        assert.ok(Math.abs((await rect('#nav')).width-navReopen.width)<1.2,'reader drag changed nav width');
        assert.deepEqual(await world(),beforeReader,'right pane resize changed world coordinates or records');
        await page.screenshot({path:path.join(DIST,'wenlu-splitters-desktop.png')});
        await page.locator('#close').click();
        await page.waitForFunction(()=>document.getElementById('drawer').hidden);
        await page.waitForTimeout(150);
        assert.equal((await rect('#resize-reader')).hidden,true);
        await openReaderBySearch(page);
        const readerReopen=await rect('#drawer');
        assert.equal(readerReopen.hidden,false);
        assert.ok(Math.abs(readerReopen.width-readerWide.width)<1.2,'reader width not retained after reopen: '+readerWide.width+' -> '+readerReopen.width);
        assert.deepEqual((await world()).records,baseWorld.records,'pane operations changed source records');
        assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
        console.log('  evidence: nav '+nav.width+' -> '+navWide.width+' -> reopen '+navReopen.width+'; reader '+reader.width+' -> '+readerWide.width+' -> reopen '+readerReopen.width+'; world coords unchanged during both drags');
      }finally{await page.close()}
    });

    // --------------------------------------------------------------- narrow screens
    const narrowErrors=[],narrowRemote=[];
    await section(async()=>{
      // 390px: baseline touch-target/geometry check, search -> reader, both panes.
      {
        const {page,errors,remote}=await makePage(browser,{width:390,height:844});
        try{
          await loadLocal(page);
          const g=await narrowGeom(page);
          const initial=await page.evaluate(()=>{
            const R=sel=>{const e=document.querySelector(sel);if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,hidden:e.hidden,display:getComputedStyle(e).display}};
            return {
              items:Object.fromEntries(['#primary-nav','#atlas-theme-toggle','#help','#create-dock','.zoom-group','#canvas-tools'].map(s=>[s,R(s)])),
              buttons:[...document.querySelectorAll('#create-dock button')].map(b=>{const r=b.getBoundingClientRect();return {t:b.textContent.trim(),left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}}),
              zoom:[...document.querySelectorAll('.zoom-group button')].map(b=>{const r=b.getBoundingClientRect();return {t:b.textContent.trim(),left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}})
            };
          });
          const inside=(r,iw,ih)=>r&&!r.hidden&&r.display!=='none'&&r.width>0&&r.height>0&&r.left>=-.5&&r.right<=iw+.5&&r.top>=-.5&&r.bottom<=ih+.5;
          const overlap=(a,b)=>a.left<b.right-.5&&a.right>b.left+.5&&a.top<b.bottom-.5&&a.bottom>b.top+.5;
          const items=initial.items;
          ok('narrow 390 initial: no horizontal overflow; top/zoom/create controls are on-screen',
            g.overflow<=0&&Object.values(items).every(r=>inside(r,390,844))&&initial.buttons.length===6&&initial.buttons.every(b=>b.width>0&&b.height>0&&b.left>=0&&b.right<=390&&b.top>=0&&b.bottom<=844)&&initial.zoom.length===3&&initial.zoom.every(b=>b.width>0&&b.height>0&&b.left>=0&&b.right<=390&&b.top>=0&&b.bottom<=844),
            JSON.stringify({overflow:g.overflow,items,buttons:initial.buttons,zoom:initial.zoom}));
          ok('narrow 390 initial: create dock and zoom controls do not overlap',!overlap(items['#create-dock'],items['.zoom-group']),JSON.stringify({dock:items['#create-dock'],zoom:items['.zoom-group']}));
          // Open the reading panel through a real search-result click.
          await page.locator('#nav-toggle').click();await page.waitForTimeout(160);
          await openReaderBySearch(page);
          const readerOnly=await narrowGeom(page);
          ok('narrow 390 search -> reader: explorer closes, graph keeps >=145px, reader and its close button are on-screen',
            readerOnly.navHidden&&!readerOnly.readerHidden&&readerOnly.plot.width>=145&&readerOnly.reader.width>=174&&readerOnly.reader.right<=390.5&&readerOnly.close.left>=0&&readerOnly.close.right<=390.5&&readerOnly.close.top>=0&&readerOnly.close.bottom<=844&&readerOnly.overflow<=0,
            JSON.stringify({navHidden:readerOnly.navHidden,plot:readerOnly.plot,reader:readerOnly.reader,close:readerOnly.close,overflow:readerOnly.overflow,range:readerOnly.readerRange}));
          await page.screenshot({path:path.join(DIST,'wenlu-narrow-390-reader.png')});
          // Open explorer while reader is open.
          await page.locator('#nav-toggle').click();await page.waitForTimeout(300);
          const both=await narrowGeom(page);
          ok('narrow 390 both panes: graph keeps >=145px and page has no horizontal overflow',both.plot.width>=145&&both.overflow<=0,JSON.stringify({plot:both.plot,overflow:both.overflow}));
          ok('narrow 390 both panes: splitter aria values agree with their declared min/max',
            both.navRange[0]<=both.navRange[1]&&both.navRange[1]<=both.navRange[2]&&both.readerRange[0]<=both.readerRange[1]&&both.readerRange[1]<=both.readerRange[2],
            JSON.stringify({navWidth:both.nav.width,navRange:both.navRange,readerWidth:both.reader.width,readerRange:both.readerRange}));
          await page.screenshot({path:path.join(DIST,'wenlu-narrow-390-both.png')});
          const beforeNav=both;
          await dragSplitter(page,'#resize-nav',40);await page.waitForTimeout(180);
          const afterNav=await narrowGeom(page);
          ok('narrow 390 explorer splitter: dragging right does not shrink the explorer',
            afterNav.nav.width>=beforeNav.nav.width-1,
            JSON.stringify({before:{nav:beforeNav.nav.width,reader:beforeNav.reader.width,plot:beforeNav.plot.width,range:beforeNav.navRange},after:{nav:afterNav.nav.width,reader:afterNav.reader.width,plot:afterNav.plot.width,range:afterNav.navRange}}));
          const beforeReader=afterNav;
          await dragSplitter(page,'#resize-reader',-30);await page.waitForTimeout(180);
          const afterReader=await narrowGeom(page);
          ok('narrow 390 reader splitter: dragging left does not shrink the reader',
            afterReader.reader.width>=beforeReader.reader.width-1,
            JSON.stringify({before:{nav:beforeReader.nav.width,reader:beforeReader.reader.width,plot:beforeReader.plot.width,range:beforeReader.readerRange},after:{nav:afterReader.nav.width,reader:afterReader.reader.width,plot:afterReader.plot.width,range:afterReader.readerRange}}));
          await page.screenshot({path:path.join(DIST,'wenlu-narrow-390-both-dragged.png')});
          await page.locator('#close').click();
          await page.waitForFunction(()=>document.getElementById('drawer').hidden);
          await page.waitForTimeout(180);
          const closed=await narrowGeom(page);
          ok('narrow 390: real close hides reader and leaves explorer usable',closed.readerHidden&&!closed.navHidden&&closed.nav.width>=122,JSON.stringify({nav:closed.nav,readerHidden:closed.readerHidden,plot:closed.plot}));
          narrowErrors.push(...errors);narrowRemote.push(...remote);
        }finally{await page.close()}
      }
      // 390px: clicking a right-side node while explorer is open must leave the card's actions reachable.
      {
        const {page,errors,remote}=await makePage(browser,{width:390,height:844});
        try{
          await loadLocal(page);
          await page.locator('#nav-toggle').click();await page.waitForTimeout(180);
          const probe=await page.evaluate(()=>{
            const pr=document.getElementById('plot').getBoundingClientRect();
            const list=[...document.querySelectorAll('#net .node[data-kind="question"]:not(.compact-node)')].map(n=>{
              const r=n.querySelector('.node-glyph .dot')?.getBoundingClientRect();
              return r&&{id:n.dataset.id,x:r.x+r.width/2,y:r.y+r.height/2};
            }).filter(Boolean).filter(p=>p.x>pr.left+25&&p.x<pr.right-8&&p.y>pr.top+115&&p.y<pr.bottom-150).sort((a,b)=>b.x-a.x);
            return {plot:{left:pr.left,right:pr.right,top:pr.top,bottom:pr.bottom},candidate:list[0]||null};
          });
          assert.ok(probe.candidate,'no right-side node in narrow plot');
          await page.mouse.click(probe.candidate.x,probe.candidate.y);
          await page.waitForTimeout(420);
          await settle(page,{max:10000});
          const after=await page.evaluate(id=>{
            const pr=document.getElementById('plot').getBoundingClientRect();
            const card=document.querySelector('.node[data-id="'+id+'"] .card-content:not([hidden])');
            return {
              focus:S.focus,mode:map.cardMode(id),navHidden:document.getElementById('nav').hidden,tool:createTool,
              plot:{left:pr.left,right:pr.right,top:pr.top,bottom:pr.bottom},
              card:card?(()=>{const r=card.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}})():null,
              buttons:card?[...card.querySelectorAll('.mini-card-buttons button')].map(b=>{const r=b.getBoundingClientRect();return {t:b.textContent.trim(),left:+r.left.toFixed(1),right:+r.right.toFixed(1),top:+r.top.toFixed(1),bottom:+r.bottom.toFixed(1)}}):[]
            };
          },probe.candidate.id);
          const inPlot=after.mode&&after.buttons.length===4&&after.buttons.every(b=>b.right<=Math.min(after.plot.right,390)+.5&&b.left>=after.plot.left-.5&&b.top>=after.plot.top-.5&&b.bottom<=844+.5);
          ok('narrow 390 node click with explorer open: explorer closes or all four card buttons stay reachable on-screen',
            after.navHidden||inPlot,JSON.stringify({candidate:probe.candidate,plotBefore:probe.plot,after}));
          await page.screenshot({path:path.join(DIST,'wenlu-narrow-390-node-click.png')});
          narrowErrors.push(...errors);narrowRemote.push(...remote);
        }finally{await page.close()}
      }
      // 320px: more severe squeeze; record widths/range/direction.
      {
        const {page,errors,remote}=await makePage(browser,{width:320,height:844});
        try{
          await loadLocal(page);
          await page.locator('#nav-toggle').click();await page.waitForTimeout(160);
          await openReaderBySearch(page);
          await page.locator('#nav-toggle').click();await page.waitForTimeout(280);
          const both=await narrowGeom(page);
          ok('narrow 320 both panes: splitter aria values agree with declared min/max and graph keeps >=145px',
            both.plot.width>=145&&both.navRange[0]<=both.navRange[1]&&both.navRange[1]<=both.navRange[2]&&both.readerRange[0]<=both.readerRange[1]&&both.readerRange[1]<=both.readerRange[2],
            JSON.stringify({plot:both.plot,navWidth:both.nav.width,navRange:both.navRange,readerWidth:both.reader.width,readerRange:both.readerRange,overflow:both.overflow}));
          await page.screenshot({path:path.join(DIST,'wenlu-narrow-320-both.png')});
          await dragSplitter(page,'#resize-nav',40);await page.waitForTimeout(180);
          const after=await narrowGeom(page);
          ok('narrow 320 explorer splitter: dragging right does not shrink the explorer',
            after.nav.width>=both.nav.width-1,
            JSON.stringify({before:{nav:both.nav.width,reader:both.reader.width,plot:both.plot.width},after:{nav:after.nav.width,reader:after.reader.width,plot:after.plot.width}}));
          narrowErrors.push(...errors);narrowRemote.push(...remote);
        }finally{await page.close()}
      }
    });
    ok('narrow pages: no page errors, no console errors, no network requests',narrowErrors.length===0&&narrowRemote.length===0,JSON.stringify({errors:narrowErrors,remote:narrowRemote}));
  }finally{
    await browser.close();
  }
  const failed=results.filter(r=>!r.pass);
  console.log('\nSUMMARY: '+(results.length-failed.length)+' passed, '+failed.length+' failed, '+results.length+' checks');
  if(failed.length){
    console.log('FAILED:');
    for(const f of failed)console.log(' - '+f.name+' :: '+f.detail);
  }
  process.exitCode=failed.length?1:0;
})().catch(e=>{console.error(String(e.stack||e).slice(0,2500));process.exitCode=1});
