// An explicit, short-lived view. No fetching addresses embedded in a snapshot.
function originalKind(n){
 if(!imported(n))return;
 if(n.citation)return 'reader';
 if(readerReference(n))return 'external';
 if(n.importFormat==='DSH Atlas v1'&&(n.rawKind==='line'||n.rawKind==='question'&&n.source))return 'dsh';
 if(n.importFormat==='Core 0.6'&&n.entry==='codex'&&n.source?.origin==='codex.confirmed')return 'codex';
}
function readerReference(n){
 return [n.source?.loc,n.source?.resource,n.source?.title].find(s=>s?.startsWith('ir:v1:'));
}
function originalControls(n){
 if(!originalKind(n))return '';
 return '<button class="inline-action" data-act="inspect-original">核对原件与选据</button>';
}
function sourceJson(text){return JSON.parse(text.replace(/^\uFEFF/,''))}
async function locateReader(data,n){
 const fail=message=>{throw Error(message)};
 const ref=readerReference(n);
 const hits=data.citations.filter(c=>n.citation?c.id===n.citation:c.source===ref);
 if(!hits.length)fail('没有匹配的引文。');
 if(hits.length!==1)fail('同一位置有多条引文，请分别打开读解核对。');
 const c=hits[0],m=/^ir:v1:([a-z0-9][a-z0-9_-]{0,63}\/b\d{3,}-\d{2,})@([a-f0-9]{40}):(\d+)-(\d+)$/.exec(c.source);
 if(!m||m[1]!==c.block)fail('引文缺少有效版本或位置。');
 const book=data.books.find(b=>b.blocks.some(s=>s.id===c.block));
 if(!book)fail('缺少原文块。');
 const block=book.blocks.find(s=>s.id===c.block);
 // Match the reader's version identifier. It provides no proof of authorship.
 const bytes=await crypto.subtle.digest('SHA-1',new TextEncoder().encode(block.text));
 const version=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 if(version!==m[2])fail('原文版本变化，请重新核对。');
 const start=Number(m[3]),end=Number(m[4]),points=Array.from(block.text);
 if(!(start<end&&end<=points.length&&points.slice(start,end).join('')===c.quote))fail('引文字句与原文范围不符。');
 const page=Number.isSafeInteger(block.page)?' · 第 '+block.page+' 页':'';
 return {title:'《'+book.title+'》'+page,loc:c.source,text:block.text,start,end,
   uses:data.paragraphs.filter(p=>p.refs.includes(c.id)).map(p=>p.id+' · '+p.revision+'　'+p.text)};
}
function locateDsh(o,n){
 const q=n.rawKind==='question',msg=q?o?.user:o?.assistant;
 if(o?.version!==1||o.id!==n.recordId||typeof msg?.id!=='string'||!msg.id||typeof msg.text!=='string'||
    msg.text.length>100000||!msg.text.trim()||typeof msg.sessionId!=='string'||
    !msg.sessionId||msg.sessionId!==(q?o.sessionId:o.answerSessionId))throw Error();
 let start=0,end=Array.from(msg.text).length;
 if(q){
   const quote=n.source.excerpt;
   if(o.questionId!==n.recordId||!['id','quote','paired'].includes(msg.match)||!quote.trim())throw Error();
   const i=msg.text.indexOf(quote);
   if(i<0||i!==msg.text.lastIndexOf(quote))throw Error('原话缺失或出现多次，无法唯一定位。');
   start=Array.from(msg.text.slice(0,i)).length;end=start+Array.from(quote).length;
 }else if(!o.answerId||o.answerId!==n.source.loc||msg.match!=='id'||msg.id!==o.messageId)throw Error();
 return {title:q?'DSH · 用户原话':'DSH · 助手回答',loc:n.recordId,text:msg.text,start,end};
}
function locateCodex(text,n){
 const d=AtlasImport.parse(text,'local-0','核对');
 const fresh=d.nodes.find(x=>x.recordId===n.recordId);
 if(d.version!=='Core 0.6'||fresh?.seq!==n.seq||fresh.text!==n.text||fresh.author!==n.author||
    originalKind(fresh)!=='codex'||JSON.stringify(fresh.source)!==JSON.stringify(n.source))throw Error();
 const event=sourceJson(text).items.find(e=>e.id===n.recordId);
 const original=sourceJson(D[origins.get(n.id)].workspaceRaw).items.find(e=>e.id===n.recordId);
 // An event is immutable. Compare the full source including writer and time.
 const normalize=value=>Array.isArray(value)?value.map(normalize):value&&typeof value==='object'?
    Object.fromEntries(Object.keys(value).sort().map(key=>[key,normalize(value[key])])):value;
 if(JSON.stringify(normalize(event))!==JSON.stringify(normalize(original)))throw Error();
 const where=JSON.parse(n.source.loc);
 if(event.writer!=='codex.windows'||event.role!=='owner'||!Array.isArray(where)||where.length!==2||
    !where.every(v=>typeof v==='string'&&v.trim()))throw Error();
 return {title:'Codex 问学 · 保存的来源记录（非完整对话）',loc:n.recordId+' · '+n.source.edition,
   text:n.text,start:0,end:Array.from(n.text).length};
}
function inspectOriginal(n){
 const type=originalKind(n),epoch=presentationEpoch,source=D[origins.get(n.id)];
 if(!type)return;
 const hint={dsh:'DSH 问学 originalFor 单条结果',codex:'另行授权生成的 Core 0.6 快照',external:'第二读者 sr.reading/1 读解包'}[type];
 modal('核对原件与选据','<p>'+E(n.title)+'</p>'+
   (hint?'<p>只核对你有权查看的本地文件。关闭即清除核对内容，不写回问学。</p><label>选择'+hint+'（JSON）<input type="file" id="original-file" accept=".json,application/json"></label>':'')+
   '<div id="original-result" role="status"></div><div class="actions"><button data-act="dismiss-local">返回原视图</button></div>');
 const out=$('original-result'),file=$('original-file');
 let turn=0;
 const current=()=>out.isConnected&&$('dialog').open&&presentationEpoch===epoch&&selected()?.id===n.id;
 async function load(input){
   const seq=++turn;
   out.textContent='正在核对…';
   try{
     if(input&&input.size>AtlasImport.LIMIT_BYTES)throw Error('核对文件超过 8 MiB。');
     const raw=input?await input.text():source.workspaceRaw;
     if(!current()||turn!==seq)return;
     if(type==='external'&&AtlasImport.parse(raw,'local-0','核对').version!=='sr.reading/1')throw Error();
     const hit=type==='codex'?locateCodex(raw,n):type==='dsh'?locateDsh(sourceJson(raw),n):await locateReader(sourceJson(raw),n);
     if(!current()||turn!==seq)return;
     const points=Array.from(hit.text),cut=(i,j)=>points.slice(i,j).join('');
     out.innerHTML='<h3>'+E(hit.title)+'</h3><small class="local-id">'+E(hit.loc)+'</small>'+
       '<p id="original-body" class="note-revision">'+E(cut(0,hit.start))+'<mark>'+E(cut(hit.start,hit.end))+'</mark>'+E(cut(hit.end))+'</p>'+
       (hit.uses?.length?'<details><summary>哪些段落选用了它 · '+hit.uses.length+'</summary>'+hit.uses.map(s=>'<p>'+E(s)+'</p>').join('')+'</details>':'')+
       '<p>可划选上方原文的一部分。未划选时采用标亮内容。请核对后再保存，选据不代表认可。</p>'+
       '<button id="original-note">'+(composing?'摘到关联便签…':'加入画布并起草便签…')+'</button><p role="alert" id="original-error"></p>';
     const button=$('original-note'),body=$('original-body');
     body.querySelector('mark').scrollIntoView({block:'nearest'});
     button.onmousedown=e=>e.preventDefault();
     button.onclick=()=>{
       if(!current()||turn!==seq)return;
       const s=getSelection();
       let {start,end}=hit;
       if(s&&!s.isCollapsed){
         const r=s.getRangeAt(0);
         if(!body.contains(r.startContainer)||!body.contains(r.endContainer)){
           $('original-error').textContent='只可划选这段原文。';return;
         }
         const prefix=document.createRange();prefix.selectNodeContents(body);prefix.setEnd(r.startContainer,r.startOffset);
         start=Array.from(prefix.toString()).length;end=start+Array.from(r.toString()).length;
       }
       const quote=cut(start,end);
       const draft='「'+quote+'」\n'+hit.title+' · '+hit.loc+'\n原文码点 ['+start+', '+end+')';
       if(!quote.trim()||draft.length>AtlasNotes.MAX_TEXT){$('original-error').textContent='请划选较短的非空原文。';return}
       if(!composing)toggleCompose();
       if(!included().has(n.id))addBlock([n.id],n.title);
       if(!included().has(n.id))return;
       editNote(null,n.id);$('note-text').value=draft;
     };
   }catch(error){
     if(current()&&turn===seq)out.textContent=type==='reader'&&error?.message?.endsWith('。')?error.message:
       '无法核对。请检查读取权限、原记录、版本和定位是否一致。';
   }
 }
 if(file){
   file.onchange=()=>{const f=file.files[0];file.value='';if(f)load(f)};
 }else load();
}
