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
        function Panel() {
          const mountedAt=React.useRef(performance.timeOrigin+performance.now());
          React.useLayoutEffect(() => bridge.disconnect, []);
          return h('iframe', {
            title: 'Atlas', sandbox: 'allow-scripts allow-downloads',
            referrerPolicy:'no-referrer', srcDoc:html, onLoad:event=>bridge.connect(event,mountedAt.current),
            style:{ width:'100%', height:'100%', minHeight:0, flex:1, display:'block',
              border:0, background:'var(--dsw-alias-bg-base, transparent)' }
          });
        }
        const removeMain = slots.inject('main', () => slots.register({ name:'main', key:panel }, Panel));
        const removeEntry = slots.inject('sidebar.panellist', () => slots.register({
          name:'sidebar.panellist', id:panel, order:9, label:'Atlas'
        }, Icon));
        return () => {
          bridge.dispose();
          try { removeEntry(); } finally { removeMain(); }
        };
      }
    };
  }
});
