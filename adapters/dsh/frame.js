// Included only in the sandboxed DSH view. No persistent browser storage.
// The Host renderer retains one copy per plugin instance, never per Agent.
(() => {
  'use strict';
  if (window.parent === window) return;
  let port, ready = false, queued = false, withLayout = false;
  let sentSources = [],archives;
  const sources = () => Object.values(D).filter(d=>d.localImport);
  function send() {
    queued = false;
    if (!ready) return;
    const state = {
      busy:importing||presentationBusy||$('dialog').open,
      archive:archives?.meta(),view:{...S}, composing, readingD, nav, dark:document.body.classList.contains('dark'),
      camera:map.camera(), privateSession, localCounter, demoBefore, privateCamera,
      multi:[...multi], multiMode, backstack:[...backstack], tabs:[...tabs],
    };
    const current=sources();
    if (current.length!==sentSources.length || current.some((d,i)=>d!==sentSources[i])) {
      // Send canonical inputs once. Copying every expanded record, field
      // and index over MessagePort costs more than parsing the snapshot.
      state.sources=current.map(d=>({raw:d.workspaceRaw,id:d.id,title:d.title}));
      sentSources=current;
      withLayout=true;
    }
    if (withLayout) {
      Object.assign(state,{savedLayouts,privateLayouts,privateHistory,
        history:composing?{head:historyHead,past:historyPast,future:historyFuture}:null});
      withLayout=false;
    }
    port.postMessage({kind:'atlas-state',state});
  }
  function notify(layout=false) {
    if (!ready) return;
    withLayout ||= layout;
    if (!queued) { queued=true; queueMicrotask(send); }
  }
  function resume(state) {
    for (const {raw,id,title} of state.sources || []) {
      const d=AtlasWorkspace.source(raw,id,'');
      d.title=d.importView.title=title;
      D[d.id]=d;sourceNames[d.id]=d.title;
      for(const n of d.nodes)origins.set(n.id,d.id);
    }
    sentSources=sources();
    privateSession=state.privateSession;
    privateLayouts=state.privateLayouts;
    privateHistory=state.privateHistory;
    privateCamera=state.privateCamera;
    savedLayouts=state.savedLayouts;
    demoBefore=state.demoBefore;
    localCounter=state.localCounter;
    S=state.view;
    document.body.classList.toggle('dark',state.dark);
    setComposition(state.composing);
    setNav(state.nav);
    backstack=state.backstack;
    tabs=state.tabs;
    $('search').value=$('quick-search').value=S.query;
    restoreLayout();
    if(composing)pendingHistory=state.history;
    readingD=state.readingD;
    multi=new Set(state.multi); multiMode=state.multiMode;
    refresh();
    map.resumeCamera(state.camera);
    if(composing)persistCamera();
  }
  // This measurement lives only on the help button, never in a document or chat.
  let measurement=0;
  function timing(mountedAt,label){
    const seq=++measurement;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(seq!==measurement)return;
      const start=Number.isFinite(mountedAt)?mountedAt:performance.timeOrigin;
      const elapsed=Math.ceil(performance.timeOrigin+performance.now()-start);
      $('help').title='操作说明 · 本次面板'+label+' '+elapsed+' ms';
    }));
  }
  function accept(event) {
    if (event.source!==parent || event.data!=='atlas-connect-v1' || !event.ports[0])return;
    window.removeEventListener('message',accept);
    port=event.ports[0];
    port.onmessage=({data:{snapshot:state,dark,mountedAt}})=>{
      port.onmessage=null;
      try {
        archives=atlasArchives(atlasSelection(port),state?.archive);
        if (state) map.batch(()=>resume(state));
        else {
          document.body.classList.toggle('dark',dark);
          startAtlas();
        }
        ready=true;
        notify(true);
        timing(mountedAt,state?'恢复':'加载');
        port.addEventListener('message',({data})=>{
          if(data?.kind==='atlas-reveal')timing(data.mountedAt,'切回');
        });
      } catch {
        toast('未能恢复上次面板。请关闭并重新打开 Atlas。');
      }
    };
  }
  window.addEventListener('message',accept);
  window.AtlasWindow={notify,dirty:()=>archives?.schedule(),reset:()=>archives?.reset()};
  $('dialog').addEventListener('close',()=>notify());
  for(const event of ['click','keydown','input','change','pointerup']) {
    document.addEventListener(event,()=>notify());
  }
})();
