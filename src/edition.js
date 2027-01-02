// This function and the allowlisted records below are the entire portable document.
// Rebuild from plain text on every save. Never serialize the live DOM or a workspace.
function editionFile(items){
 function openEdition(items,build){
   const main=document.querySelector('main');
   const add=(parent,tag,text)=>{
     const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
   };
   const textLength=node=>node.nodeType===3?Array.from(node.data).length:[...node.childNodes].reduce((sum,child)=>sum+textLength(child),0);
   const offsetIn=(body,container,offset)=>{
     const range=document.createRange();
     range.selectNodeContents(body);range.setEnd(container,offset);
     return textLength(range.cloneContents());
   };
   const position=ex=>'原文第 '+(ex.start+1)+(ex.end===ex.start+1?' 字':'–'+ex.end+' 字')+' · 偏移 '+ex.start+'–'+ex.end;
   add(document.querySelector('header'),'span',items.length+' 项 · 离线副本');
   const help=document.createElement('div');help.className='edition-help';help.textContent='划选本项正文后点「摘录所选」；取消勾选的随附批注不会带入另存件。';
   document.querySelector('output').after(help);
   const keeps=[];
   items.forEach((item,i)=>{
     if(typeof item.kind!=='string')item.kind=String(item.kind??'');
     if(typeof item.title!=='string')item.title=String(item.title??'');
     if(typeof item.text!=='string')item.text=String(item.text??'');
     if(typeof item.comment!=='string')item.comment=String(item.comment??'');
     item.annotations=Array.isArray(item.annotations)?item.annotations:[];
     const points=Array.from(item.text);
     item.excerpts=(Array.isArray(item.excerpts)?item.excerpts:[]).filter(ex=>ex&&typeof ex.text==='string'&&Number.isInteger(ex.start)&&Number.isInteger(ex.end)&&ex.start>=0&&ex.end>ex.start&&ex.end<=points.length&&points.slice(ex.start,ex.end).join("")===ex.text).slice(0,20).map(ex=>({text:ex.text,start:ex.start,end:ex.end}));
     const card=add(main,'article','');
     card.dataset.editionItem=String(i);
     add(card,'small',String(i+1).padStart(2,'0')+'   /   '+item.kind);
     add(card,'h2',item.title);
     let body=null;
     if(item.text){body=add(card,'p',item.text);body.className='edition-original-text';body.dataset.editionBody=String(i);}
     const tools=add(card,'div','');tools.className='edition-excerpt-tools';
     const take=add(tools,'button','摘录所选');take.type='button';take.className='edition-excerpt-add';take.dataset.editionExcerptAdd=String(i);
     if(!body)take.disabled=true;
     take.addEventListener('mousedown',event=>event.preventDefault());
     const count=add(tools,'span','');count.className='edition-excerpt-count';count.dataset.editionExcerptCount=String(i);
     const list=add(card,'div','');list.className='edition-excerpts';list.dataset.editionExcerpts=String(i);
     const note=add(card,'div','');note.className='edition-item-status';note.setAttribute('role','status');note.setAttribute('aria-live','polite');
     const changed=()=>{document.querySelector('output').textContent='有修改，尚未另存'};
     const renderExcerpts=()=>{
       list.replaceChildren();
       item.excerpts.forEach((ex,j)=>{
         const row=add(list,'div','');row.className='edition-excerpt';row.dataset.editionExcerpt=String(j);row.dataset.start=String(ex.start);row.dataset.end=String(ex.end);
         const excerptMain=add(row,'div','');excerptMain.className='edition-excerpt-main';
         add(excerptMain,'small',position(ex)).className='edition-excerpt-loc';
         add(excerptMain,'div',ex.text).className='edition-excerpt-text';
         const remove=add(row,'button','删除摘录');remove.type='button';remove.className='edition-excerpt-remove';remove.dataset.editionExcerptRemove=String(j);
         remove.setAttribute('aria-label','删除个人摘录：'+position(ex));
         remove.onclick=()=>{
           item.excerpts.splice(j,1);renderExcerpts();note.textContent='已删除个人摘录';changed();
         };
       });
       count.textContent='个人摘录 '+item.excerpts.length+' / 20';
     };
     take.onclick=()=>{
       if(!body)return note.textContent='本项没有可摘录的正文';
       if(item.excerpts.length>=20)return note.textContent='每项最多摘录 20 条，请先删除一条';
       const selection=window.getSelection();
       if(!selection||!selection.rangeCount||selection.isCollapsed)return note.textContent='请先在本项正文中划选一段文字';
       const range=selection.getRangeAt(0);
       if(range.collapsed)return note.textContent='请先在本项正文中划选一段文字';
       if(!body.contains(range.startContainer)||!body.contains(range.endContainer))return note.textContent='只能摘录同一项正文内的文字';
       const text=selection.toString();
       if(!text)return note.textContent='请先在本项正文中划选一段文字';
       const start=offsetIn(body,range.startContainer,range.startOffset),end=offsetIn(body,range.endContainer,range.endOffset);
       if(start===end||points.slice(start,end).join("")!==text)return note.textContent='请先在本项正文中划选一段文字';
       if(item.excerpts.some(ex=>ex.start===start&&ex.end===end))return note.textContent='同一位置的这段原文已摘录';
       item.excerpts.push({text,start,end});renderExcerpts();note.textContent='已摘录 · '+position({start,end});changed();
     };
     renderExcerpts();
     const keepBoxes=[];
     for(const [j,line] of item.annotations.entries()){
       const carry=add(card,'label','');carry.className='edition-annotation-carry';
       const box=document.createElement('input');box.type='checkbox';box.className='edition-annotation-keep';box.dataset.editionAnnotation=String(j);box.checked=true;
       carry.append(box,document.createTextNode(' 携带这条随附批注'));keepBoxes.push(box);
       const quote=add(card,'blockquote',line);quote.className='edition-attached';quote.dataset.editionAnnotation=String(j);
       box.onchange=()=>{
         note.textContent=box.checked?'将携带这条随附批注':'不携带这条随附批注；本页仍保留原件';changed();
       };
     }
     keeps.push(keepBoxes);
     const field=add(card,'label','我的批注');
     const input=add(field,'textarea','');
     input.value=item.comment;input.rows=3;input.placeholder='写下看法，再另存一份 HTML';input.className='edition-comment';input.dataset.editionComment=String(i);
     input.oninput=()=>{item.comment=input.value;note.textContent='';changed()};
   });
   document.getElementById('edition-again').onclick=()=>{
     const clean=items.map((item,i)=>({
       kind:item.kind,title:item.title,text:item.text,
       annotations:item.annotations.filter((_,j)=>keeps[i][j]&&keeps[i][j].checked).map(String),
       excerpts:item.excerpts.map(ex=>({text:ex.text,start:ex.start,end:ex.end})),
       comment:item.comment
     }));
     const a=document.createElement('a');
     a.href=URL.createObjectURL(new Blob([build(clean)],{type:'text/html;charset=utf-8'}));
     a.download='Atlas-选编-修订.html';document.body.append(a);a.click();a.remove();
     setTimeout(()=>URL.revokeObjectURL(a.href),1500);
     document.querySelector('output').textContent='已发起下载，请保留新文件';
   };
 }
 const data=JSON.stringify(items).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none';connect-src 'none';object-src 'none';frame-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none';form-action 'none'">
 <meta name="viewport" content="width=device-width,initial-scale=1"><title>Atlas · 选编</title>
 <style>
 *{box-sizing:border-box}body{margin:auto;max-width:800px;padding:0 5vw 64px;background:#faf9f5;color:#202d35;font:16px/1.8 system-ui,sans-serif}
 header{display:flex;gap:12px;align-items:center;flex-wrap:wrap;border-bottom:2px solid #22675e;padding:24px 0}
 strong{font:700 26px Georgia,serif}button{margin-left:auto;background:#165b54;color:white;border:0;border-radius:8px;padding:12px 16px;cursor:pointer}
 article{padding:32px 0;border-bottom:1px solid #c9d7d0;overflow-wrap:anywhere}h2{margin:6px 0 16px;font:600 1.35rem/1.5 system-ui}
 small,label,output,span{color:#24655b;font-size:14px}p,blockquote,h2{white-space:pre-wrap}
 blockquote{background:#eaf2ed;border-left:3px solid #368579;margin:12px 0;padding:8px 16px}
 textarea{display:block;margin-top:6px;width:100%;font:16px/1.6 system-ui;padding:12px;border:1px solid #bdccc5;border-radius:8px;resize:vertical}
 .edition-help{margin:14px 0 0;color:#24655b;font-size:14px}
 .edition-excerpt-tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0 4px}
 .edition-excerpt-tools .edition-excerpt-add,.edition-excerpt-remove{margin-left:0;background:#eaf2ed;color:#165b54;border:1px solid #8ab6aa;border-radius:6px;padding:5px 10px;font:14px/1.5 system-ui;cursor:pointer;user-select:none}
 .edition-excerpt-tools .edition-excerpt-add:hover,.edition-excerpt-remove:hover{background:#dcebe2}
 .edition-excerpt-add:focus-visible,.edition-excerpt-remove:focus-visible{outline:2px solid #165b54;outline-offset:2px}
 .edition-excerpts{display:grid;gap:8px;margin:10px 0}.edition-excerpts:empty{display:none}
 .edition-excerpt{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;background:#f2f6f1;border-left:3px solid #67a393;border-radius:6px;padding:8px 10px 8px 12px}
 .edition-excerpt-main{min-width:0;flex:1}.edition-excerpt-text{white-space:pre-wrap;overflow-wrap:anywhere}
 .edition-excerpt-count,.edition-item-status{color:#24655b;font-size:14px}.edition-item-status:empty{display:none}
 .edition-annotation-carry{display:inline-flex;gap:6px;align-items:center;margin-top:10px;cursor:pointer}
 </style></head><body><header><strong>Atlas · 选编</strong><button id="edition-again">另存 HTML</button></header>
 <output>原文只读 · 批注需另存，关闭页面不会自动保存</output><main></main>
 <script>(${openEdition})(${data},${editionFile})<${'/'}script></body></html>`;
}
function chooseEditionRanges(){
 if(!composing)return;
 const choices=blocks.filter(b=>b.ids.length);
 if(!choices.length)return toast('请先将内容加入画布');
 modal('按范围选编','<p>按画布范围顺序合并，重复项只保留一次。含折叠及隐藏的对象，下一步可逐项取消。最多 200 项。</p>'+
   choices.map(b=>'<label><input type="checkbox" class="edition-range"> '+E(blockDisplay(b))+' · '+b.ids.length+' 项</label>').join('')+
   '<div class="actions"><button id="edition-range-next" disabled></button><button data-act="dismiss-local">取消</button></div>');
 const boxes=[...document.querySelectorAll('.edition-range')],next=$('edition-range-next');
 const picked=()=>[...new Set(choices.flatMap((b,i)=>boxes[i].checked?b.ids:[]))];
 const update=()=>{
   const n=picked().length;
   next.textContent='预览 '+n+' 项';
   next.disabled=!n||n>200;
 };
 for(const box of boxes)box.onchange=update;
 next.onclick=()=>previewEdition(false,picked());
 update();
}
function previewEdition(all=false,range=null){
 if(!composing)return;
 const pool=included(),ids=range?range.filter(id=>pool.has(id)):all?[...pool]:[...(multi.size?multi:[S.focus])].filter(id=>pool.has(id)&&visible.includes(id));
 if(!ids.length)return toast('请先将内容加入画布，选择要带出的节点');
 if(ids.length>200)return toast('每次最多选编 200 项，请用多选缩小范围');
 const rows=ids.map(id=>{
   const n=V.byId.get(id);
   return {kind:String(kind(n)),title:String(n.title||''),text:String(n.text||''),annotations:[],comment:''};
 });
 const options=ids.map(()=>[]);
 for(const n of notes){
   const i=ids.indexOf(n.anchor),r=n.revisions.at(-1);
   if(i>=0)options[i].push({type:'note',text:(r.by==='agent'?'Agent 批注':'本地批注')+' · '+r.text});
 }
 for(const m of marks){
   const i=ids.indexOf(m.anchor),r=latestMark(m);
   if(i>=0)options[i].push(r.by==='agent'?
     {type:'mark',text:'Agent 标记 · '+markColors[r.color]+markNames[r.kind]+' · '+r.text}:
     {type:'mark',text:'本地标记 · '+markColors[r.color]+markNames[r.kind]});
 }
 for(const t of threads){
   const a=ids.indexOf(t.from),b=ids.indexOf(t.to),r=t.revisions.at(-1);
   if(!t.lost.length&&a>=0&&b>=0)options[a].push({type:'thread',target:b,text:r.text,agent:r.by==='agent'});
 }
 const optionText=(i,opt,active)=>{
   if(opt.type!=='thread')return opt.text;
   const target=active.get(opt.target);
   const label=opt.agent?'Agent 连线':'临时连线';
   return target===undefined?label+'（目标未带出） · '+opt.text:label+' ↔ 第 '+target+' 项 · '+opt.text;
 };
 const validOption=(i,opt,active)=>active.has(i)&&(opt.type!=='thread'||active.has(opt.target));
 const initial=new Map(rows.map((_,i)=>[i,i+1]));
 modal('选编预览 · '+rows.length+' 项','<p>离线明文。仅带出下方类型、标题、正文和勾选的当前批注。请检查正文中的人名和引文。画笔笔迹、独立标记、空白便签、历史、布局和原始快照均不打包。</p>'+
  '<div class="edition-controls" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0">'+
   '<output id="edition-summary" role="status" aria-live="polite"></output>'+
   '<button type="button" id="edition-select-all">全选正文</button>'+
   '<button type="button" id="edition-clear-all">清空正文</button></div>'+
  '<div id="edition-preview">'+rows.map((row,i)=>'<article><small><span class="edition-number">'+(i+1)+'</span> / '+E(row.kind)+'</small>'+
    '<label class="edition-include-label"><input type="checkbox" class="edition-include" checked> 带出此项</label>'+
    '<h3 class="edition-text">'+E(row.title)+'</h3><p class="edition-text">'+E(row.text)+'</p>'+
    options[i].map((opt,j)=>'<label class="edition-text"><input type="checkbox" data-row="'+i+'" data-option="'+j+'"> <span class="edition-option-text">'+E(optionText(i,opt,initial))+'</span></label>').join('')+'</article>').join('')+'</div>'+
  '<div class="actions"><button data-act="dismiss-local">取消</button><button id="edition-save" class="primary">下载选编 HTML</button></div>');
 const preview=$('edition-preview'),save=$('edition-save');
 const includeBoxes=[...preview.querySelectorAll('.edition-include')];
 const optionBoxes=[...preview.querySelectorAll('input[data-option]')];
 const optionBoxAt=options.map(()=>[]);
 for(const cb of optionBoxes)optionBoxAt[+cb.dataset.row][+cb.dataset.option]=cb;
 const sync=()=>{
   const active=new Map(),order=[];
   includeBoxes.forEach((box,i)=>{if(box.checked){active.set(i,order.length+1);order.push(i)}});
   includeBoxes.forEach((box,i)=>{box.closest('article').querySelector('.edition-number').textContent=active.get(i)||'不带出'});
   let annotations=0;
   for(const cb of optionBoxes){
     const i=+cb.dataset.row,j=+cb.dataset.option,opt=options[i][j],valid=validOption(i,opt,active);
     const label=cb.parentElement.querySelector('.edition-option-text');
     if(label&&opt.type==='thread')label.textContent=optionText(i,opt,active);
     if(!valid)cb.checked=false;
     cb.disabled=!valid;
     if(valid&&cb.checked)annotations++;
   }
   save.disabled=order.length===0;
   $('edition-summary').textContent='将带出 '+order.length+' 项 · '+annotations+' 条批注';
   return {active,order};
 };
 preview.addEventListener('change',sync);

 $('edition-select-all').onclick=()=>{
   for(const box of includeBoxes)box.checked=true;
   sync();
 };
 $('edition-clear-all').onclick=()=>{
   for(const box of includeBoxes)box.checked=false;
   sync();
 };
 save.onclick=()=>{
   const {active,order}=sync();
   if(!order.length)return;
   const selectedRows=order.map(i=>{
     const row=rows[i],next={kind:row.kind,title:row.title,text:row.text,annotations:[],comment:row.comment};
     for(let j=0;j<options[i].length;j++){
       const cb=optionBoxAt[i][j],opt=options[i][j];
       if(cb&&cb.checked&&validOption(i,opt,active))next.annotations.push(optionText(i,opt,active));
     }
     return next;
   });
   const content=editionFile(selectedRows);
   const url=URL.createObjectURL(new Blob([content],{type:'text/html;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download='Atlas-选编.html';document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),1500);$('dialog').close();
 };
 sync();
}
