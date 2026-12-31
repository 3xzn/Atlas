// The generated module embeds the very same HTML bundle as the offline build.
window.__ModuleLoader__.load({
  id: 'dsh-atlas',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    /*ATLAS_TRANSPORT*/
    const panel = 'atlas-knowledge-map';
    const html = /*ATLAS_DOCUMENT*/null;
    function Icon({ size = 18 }) {
      return h('svg', { width:size, height:size, viewBox:'0 0 24 24',
        fill:'none', stroke:'currentColor', strokeWidth:1.7, 'aria-hidden':true },
        h('path',{ d:'M10 6 5 18 19 15Z',strokeLinejoin:'round' }),
        ...[[10,6],[5,18],[19,15]].map(([cx,cy]) =>
          h('circle',{ key:cx, cx, cy, r:2.6, fill:'currentColor' })));
    }
    return {
      inject: ['slots'],
      apply(ctx) {
        const { slots } = ctx;
        const bridge = atlasTransport();
        // DSH unmounts main panels on every tab change. Keep just one sandbox
        // in an inert plugin slot briefly. A disconnected iframe loses its
        // document, so never use appendChild as a substitute for moveBefore.
        let frame,standby,expiry,disposed=false;
        function discard(){
          clearTimeout(expiry);
          bridge.disconnect();
          if(frame){frame.onload=null;frame.remove();frame=null}
        }
        function Standby(){
          const ref=React.useRef(null);
          React.useLayoutEffect(()=>{
            const slot=standby=ref.current;
            return ()=>{
              if(frame?.parentElement===slot)discard();
              if(standby===slot)standby=null;
            };
          },[]);
          return h('div',{ref,inert:true,'aria-hidden':true,
            style:{position:'fixed',visibility:'hidden',pointerEvents:'none',overflow:'hidden',contain:'strict'}});
        }
        function Panel(){
          const ref=React.useRef(null);
          const mountedAt=React.useRef(performance.timeOrigin+performance.now());
          React.useLayoutEffect(()=>{
            const box=ref.current;
            clearTimeout(expiry);
            if(frame?.isConnected&&frame.parentElement===standby){
              try{
                box.moveBefore(frame,null);
                bridge.reveal(mountedAt.current);
              }catch{discard()}
            }else if(frame)discard();
            if(!frame){
              frame=document.createElement('iframe');
              frame.title='Atlas';
              frame.setAttribute('sandbox', 'allow-scripts allow-downloads');
              frame.referrerPolicy='no-referrer';
              frame.style.cssText='width:100%;height:100%;display:block;border:0;background:var(--dsw-alias-bg-base,transparent)';
              frame.onload=event=>bridge.connect(event,mountedAt.current);
              frame.srcdoc=html;
              box.append(frame);
            }
            return ()=>{
              if(frame?.parentElement!==box)return;
              if(!disposed&&standby?.isConnected&&standby.moveBefore&&bridge.canPark()){
                const {width,height}=box.getBoundingClientRect();
                if(width>0&&height>0)try{
                  Object.assign(standby.style,{width:width+'px',height:height+'px'});
                  standby.moveBefore(frame,null);
                  bridge.park();
                  expiry=setTimeout(discard,90000);
                  return;
                }catch{/* Host teardown or unsupported move. Restore from the port snapshot. */}
              }
              discard();
            };
          },[]);
          return h('div',{ref,style:{width:'100%',height:'100%',minHeight:0,minWidth:0,flex:1,overflow:'hidden'}});
        }
        const removeStandby=slots.inject('shell.overlay',()=>slots.register({name:'shell.overlay',id:panel+'-standby'},Standby));
        const removeMain = slots.inject('main', () => slots.register({ name:'main', key:panel }, Panel));
        const removeEntry = slots.inject('sidebar.panellist', () => slots.register({
          name:'sidebar.panellist', id:panel, order:9, label:'Atlas'
        }, Icon));
        return () => {
          disposed=true;discard();bridge.dispose();removeStandby();
          try { removeEntry(); } finally { removeMain(); }
        };
      }
    };
  }
});
