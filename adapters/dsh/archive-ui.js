// Owner UI only. A board is linked only after an explicit save or open.
function atlasArchives(rpc,restored){
 const button=document.createElement('button');
 button.type='button';button.id='vault';button.title='DSH 存档与恢复';
 $('create-dock').append(button);
 let board=restored?.board||null,auto=!!restored?.auto,job=null,timer=null,dirty=false;
 let sources=Object.values(D).filter(d=>d.localImport);
 const errors={invalid:'工作区格式、快照或校验不符，未覆盖原存档。请保留本地文件并核对版本。',conflict:'有更新的版本或存档已移除。当前画布未变，请另存一份。',
   size:'超过 8 MiB，请下载私人工作区文件。',name:'请输入 1 至 60 字的名称。',
   unavailable:'当前宿主未提供存储服务。',storage:'宿主存储失败。可先下载私人工作区文件。'};
 const fail=r=>errors[r?.error]||'未收到成功回执。请刷新存档列表核对版本。';
 function render(){
   button.textContent=job?'保存中':auto?(dirty?'待保存':'已同步'):'存档';
   if(board){
     const version=document.createElement('span');version.className='vault-version';
     version.textContent='v'+board.revision;button.append(version);
   }
   button.title=board?board.name+' · v'+board.revision+' · '+(auto?'自动保存':'手动保存')+' · '+new Date(board.at).toLocaleString():'DSH 存档与恢复';
 }
 function meta(){return {board,auto}}
 function reset(){
   clearTimeout(timer);board=null;auto=false;dirty=false;render();
 }
 function schedule(){
   if(!privateSession){reset();return}
   if(!auto||!board)return;
   const now=Object.values(D).filter(d=>d.localImport);
   if(now.length!==sources.length||now.some((d,i)=>d!==sources[i])){
     auto=false;clearTimeout(timer);render();toast('来源已变化，自动保存暂停。请核对后重新启用。');return;
   }
   dirty=true;render();clearTimeout(timer);
   timer=setTimeout(()=>{if(auto&&dirty&&!job)save(false,true)},1200);
 }
 function link(next,enabled){
   board=next;auto=enabled;sources=Object.values(D).filter(d=>d.localImport);
   dirty=false;render();window.AtlasWindow.notify();
 }
 async function save(fresh,background=false){
   if(job||!privateSession||presentationBusy||importing)return;
   const epoch=presentationEpoch,active=board;
   const name=$('vault-name')?.value.trim(),enabled=background?auto:!!$('vault-auto')?.checked;
   if(!background&&!$('vault-consent')?.checked)return;
   if(fresh&&!name){$('vault-error').textContent=errors.name;return}
   if(!background){cancelPlacement();persist();$('dialog').close()}
   clearTimeout(timer);dirty=false;job={};render();
   const view={focus:composing&&!included().has(S.focus)?null:S.focus,reading:readingD,camera:map.camera()};
   try{
     const text=await AtlasWorkspace.create({...D},structuredClone(privateLayouts),activePresentation(),privateCamera,view);
     if(!privateSession||epoch!==presentationEpoch||board!==active||background&&!auto)return;
     const result=await rpc(fresh?{action:'vaultCreate',name,text}:
       {action:'vaultSave',id:active.id,revision:active.revision,text});
     if(!privateSession||epoch!==presentationEpoch||board!==active)return;
     if(!result?.ok)throw Error(fail(result));
     const again=dirty;
     link(result.board,background?auto:enabled);
     if(again&&auto)schedule();
     if(!background)toast('已保存到 DSH · v'+board.revision);
   }catch(e){
     if(epoch===presentationEpoch){auto=false;toast('自动保存已停用 · '+e.message);window.AtlasWindow.notify()}
   }finally{job=null;render();if(auto&&dirty)schedule()}
 }
 function chooseSave(fresh){
   modal('保存到 DSH','<p>仅当前 DSH 配置的所有者可从 Atlas 管理存档。此配置内跨聊天、跨项目可见。以明文存入宿主，保留当前和上一版。</p>'+
     (fresh?'<label>存档名称<input id="vault-name" maxlength="60" placeholder="我的研究画布"></label>':'<p>'+E(board.name)+' · 基于 v'+board.revision+'</p>')+
     '<p>包含 '+sourcesNow()+' 份完整快照、未展示字段、便签、文本、标记、临时连线及其修订。不会发送给模型。清除画布不会移除存档。</p>'+
     '<label><input type="checkbox" id="vault-auto"> 本次打开期间自动保存编辑和视野，来源变化时暂停</label>'+
     '<label><input type="checkbox" id="vault-consent"> 确认将上述内容存入 DSH</label><p role="alert" id="vault-error"></p>'+
     '<div class="actions"><button data-act="dismiss-local">取消</button><button id="vault-confirm" disabled>保存到宿主</button></div>');
   $('vault-consent').onchange=e=>$('vault-confirm').disabled=!e.target.checked;
   $('vault-confirm').onclick=()=>save(fresh);
 }
 const sourcesNow=()=>Object.values(D).filter(d=>d.localImport).length;
 async function load(row,previous,el){
   el.disabled=true;
   const epoch=presentationEpoch;
   const r=await rpc({action:'vaultRead',id:row.id,revision:row.revision,previous});
   if(!el.isConnected||!$('dialog').open||epoch!==presentationEpoch)return;
   if(!r?.ok){toast(fail(r));el.disabled=false;return}
   $('dialog').close();
   try{await previewWorkspaceOpen(r.text,epoch,()=>link(previous?null:r.board,false))}
   catch{toast('存档校验失败。请尝试上一版。')}
 }
 async function show(){
   if(job){toast('正在写入宿主，请稍候');return}
   modal('DSH 存档','<p id="vault-loading">正在读取存档列表…</p>');
   const loading=$('vault-loading'),result=await rpc({action:'vaultList'});
   if(!loading.isConnected||!$('dialog').open)return;
   if(!result?.ok){modal('DSH 存档','<p>'+E(fail(result))+'</p>');return}
   const rows=result.boards;
   modal('DSH 存档','<p>当前 DSH 配置共用。'+(privateSession?'打开其他存档前，请先保存并清除当前工作区。':'可以直接打开，也可先写下文字再创建存档。')+'</p>'+
    (privateSession?'<div class="actions"><button id="vault-new">另存新档</button>'+
      (board?'<button id="vault-save">保存到当前档</button>':'')+(auto?'<button id="vault-stop">停止自动保存</button>':'')+'</div>':'')+
    (board?'<p>当前 · '+E(board.name)+' · v'+board.revision+(auto?' · 自动保存中':' · 手动保存')+'</p>':'')+
    (rows.length?rows.map((r,i)=>'<div class="source"><b>'+E(r.name)+'</b> · v'+r.revision+' · '+E(new Date(r.at).toLocaleString())+
      '<div class="actions">'+(privateSession?'':'<button data-load="'+i+'">打开</button>'+(r.previous?'<button data-prev="'+i+'">上一版另开</button>':''))+
      (r.id===board?.id?'':'<button data-remove="'+i+'">移除存档</button>')+'</div></div>').join(''):'<p>尚无宿主存档。</p>'));
   if($('vault-new'))$('vault-new').onclick=()=>chooseSave(true);
   if($('vault-save'))$('vault-save').onclick=()=>chooseSave(false);
   if($('vault-stop'))$('vault-stop').onclick=()=>{clearTimeout(timer);auto=false;render();window.AtlasWindow.notify();show()};
   for(const el of $('dialog-body').querySelectorAll('[data-load],[data-prev]'))el.onclick=()=>load(rows[el.dataset.load??el.dataset.prev],el.hasAttribute('data-prev'),el);
   for(const el of $('dialog-body').querySelectorAll('[data-remove]'))el.onclick=()=>{
     const r=rows[el.dataset.remove];
     modal('移除存档？','<p>'+E(r.name)+' · 将从 DSH 移除当前及上一版本。无法撤销。</p><button data-act="dismiss-local">取消</button><button id="vault-delete">确认移除</button>');
     $('vault-delete').onclick=async e=>{
       const btn=e.currentTarget;btn.disabled=true;
       const result=await rpc({action:'vaultDelete',id:r.id,revision:r.revision});
       if(btn.isConnected&&$('dialog').open){if(result?.ok)show();else toast(fail(result))}
     };
   };
 }
 button.onclick=()=>{selectTool('select');show()};
 render();
 return {meta,schedule,reset};
}
