// One channel per active Atlas document. No window-wide data messages.
function atlasTransport() {
  let snapshot = null, port = null, disposed = false;
  function disconnect() {
    if (port) { port.onmessage = null; port.close(); port = null; }
  }
  function connect(event) {
    const target = event.currentTarget.contentWindow;
    if (!target || disposed) return;
    disconnect();
    const channel = new MessageChannel();
    const current = port = channel.port1;
    current.onmessage = ({data}) => {
      if (disposed || port !== current || data?.kind !== 'atlas-state') return;
      snapshot = { ...snapshot, ...data.state };
    };
    // The sandbox has an opaque origin. Only transfer the port to this frame.
    // All payloads, including the first snapshot, travel over the port.
    target.postMessage('atlas-connect-v1', '*', [channel.port2]);
    current.postMessage({snapshot,dark:document.documentElement.style.colorScheme==='dark'});
  }
  function dispose() {
    disposed = true;
    disconnect();
    snapshot = null;
  }
  return {connect,disconnect,dispose};
}
