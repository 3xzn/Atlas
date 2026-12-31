// One channel per active Atlas document. No window-wide data messages.
function atlasTransport() {
  let snapshot = null, port = null, disposed = false;
  let parked=false,received=false,inFlight=0;
  function disconnect() {
    parked=received=false;
    if (port) { port.onmessage = null; port.close(); port = null; }
  }
  async function request(current,data) {
    if(!Number.isSafeInteger(data.seq)||!['list','approve','deny','claim','ack','vaultList','vaultRead','vaultCreate','vaultSave','vaultDelete'].includes(data.body?.action))return;
    let result=null;
    try{
      const response=await fetch('/api/dsh-atlas/selection',{
        method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
        headers:{'Content-Type':'application/json','X-Atlas-View':'1','X-Atlas-Archive':data.body.action.startsWith('vault')?'1':'0'},
        signal:AbortSignal.timeout(10000),body:JSON.stringify(data.body)
      });
      if(response.ok)result=await response.json();
    }catch{}
    if(!disposed&&port===current)current.postMessage({kind:'atlas-response',seq:data.seq,result});
  }
  function connect(event,mountedAt) {
    const target = event.currentTarget.contentWindow;
    if (!target || disposed) return;
    disconnect();
    const channel = new MessageChannel();
    const current = port = channel.port1;
    current.onmessage = ({data}) => {
      if (disposed || port !== current) return;
      if(data?.kind==='atlas-request'){
        if(parked){current.postMessage({kind:'atlas-response',seq:data.seq,result:null});return}
        inFlight++;
        request(current,data).finally(()=>inFlight--);
        return;
      }
      if(data?.kind!=='atlas-state')return;
      received=true;
      snapshot = { ...snapshot, ...data.state };
    };
    // The sandbox has an opaque origin. Only transfer the port to this frame.
    // All payloads, including the first snapshot, travel over the port.
    target.postMessage('atlas-connect-v1', '*', [channel.port2]);
    current.postMessage({snapshot,mountedAt,dark:document.documentElement.style.colorScheme==='dark'});
  }
  function dispose() {
    disposed = true;
    disconnect();
    snapshot = null;
  }
  return {connect,disconnect,dispose,
    canPark:()=>received&&!inFlight&&!snapshot?.archive?.auto&&!snapshot?.busy,
    park(){parked=true},
    reveal(mountedAt){parked=false;port.postMessage({kind:'atlas-reveal',mountedAt})}
  };
}
