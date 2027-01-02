// Run with the installed DSH Desktop Electron executable in Node mode.
// No profile, live client, installation, or desktop window is required.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
assert.ok(process.versions.electron,'Use DSH Desktop Electron with ELECTRON_RUN_AS_NODE=1');
const app=path.join(path.dirname(process.execPath),'resources','app.asar');
const cli=path.join(app,'node_modules','@deepseek-ai','dsh');
// Optional trusted roots: Inquiry plugin, then one or more unpacked Atlas versions.
const inquiry=process.argv[2];
const plugins=process.argv.length>3?process.argv.slice(3).map(dir=>path.resolve(dir)):[path.resolve(__dirname,'../dist/dsh-atlas')];
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const host=json(path.join(cli,'package.json'));
assert.equal(host.name,'@deepseek-ai/dsh');

const React=require(require.resolve('react',{paths:[cli]}));
const core=require.resolve('@deepseek-ai/dsh-client-ui-slots/client',{paths:[cli]});
function load(filename,id){
 let loaded;
 const window={__ModuleLoader__:{load(def){loaded=def;}}};
 vm.runInNewContext(fs.readFileSync(filename,'utf8'),{window, queueMicrotask, clearTimeout, setTimeout},{filename});
 assert.equal(loaded.id,id);
 return loaded.factory(name=>{assert.equal(name,'react');return React});
}
const {SlotCore,resolveSlotLabel}=load(core,'@deepseek-ai/dsh-client-ui-slots');
const slots=new SlotCore();
const root=slots.register({name:'root',children:{
  'conversation.composer.dock':{kind:'list',scope:'root'},'conversation.chat.assistant-actions':{kind:'list',scope:'root'},
  'shell.overlay':{kind:'list',scope:'root'},main:{kind:'keyed',scope:'root'},'sidebar.panellist':{kind:'list',scope:'root'}
}},()=>null);
const context={slots:{
 inject(key,f){assert.ok(slots.specDynamic(key));return f()},
 register:slots.register.bind(slots)
}};
const unmount=inquiry?load(path.resolve(inquiry,'client.js'),'dsh-inquiry').apply(context):null;
const prior=slots.entriesOfSlot('sidebar.panellist').map(e=>e.options.id);
assert.equal(prior.length,inquiry?1:0);
const prevMain=slots.entriesOfSlot('main').map(e=>e.options.key);
for(const plugin of plugins){
const meta=json(path.join(plugin,'package.json'));
const api=load(path.join(plugin,'client.js'),meta.name);
for(let i=0;i<2;i++){
 // The declarations above already exist. Inject immediately in this isolated ledger.
 const dispose=api.apply(context);
 assert.equal(slots.entriesOfSlot('shell.overlay').length,1);
 const entries=slots.entriesOfSlot('sidebar.panellist').filter(e=>!prior.includes(e.options.id));
 assert.equal(entries.length,1);
 const entry=entries[0];
 const main=slots.entriesOfSlot('main').filter(e=>!prevMain.includes(e.options.key));
 assert.equal(main.length,1);
 assert.equal(entry.options.id,main[0].options.key);
 assert.equal(resolveSlotLabel(entry.options.label),json(path.join(plugin,'locale/zh.json')).meta.title==='问路（Atlas）'?'问路（Atlas）':'Atlas');
 const icon=entry.component({size:16});
 assert.equal(icon.props.width,16);
 if(resolveSlotLabel(entry.options.label)==='问路（Atlas）'){
   assert.equal(icon.props.viewBox,'0 0 48 48');
   assert.equal(icon.props.children.filter(child=>child.type==='circle').length,4);
 }
 dispose();
 assert.equal(slots.entriesOfSlot('shell.overlay').length,0);
 assert.deepEqual(slots.entriesOfSlot('main').map(e=>e.options.key),prevMain);
 assert.deepEqual(slots.entriesOfSlot('sidebar.panellist').map(e=>e.options.id),prior);
}
console.log('PASS Atlas',meta.version,'mounted and removed, sibling entries preserved:',prior.length);
}
unmount?.();
assert.equal(slots.entriesOfSlot('main').length,0);
assert.equal(slots.entriesOfSlot('sidebar.panellist').length,0);
root();
console.log('PASS installed SlotCore: register and dispose twice',host.version,process.versions.electron);

const pipeline=require.resolve('@deepseek-ai/dsh-tools/pipeline',{paths:[cli]});
const {NativeToolRegistry}=require(pipeline);
const registry=new NativeToolRegistry();
for(const plugin of plugins){
const entry=require(path.join(plugin,'index.js'));
assert.deepEqual(entry.inject,['tools']);
for(let i=0;i<2;i++){
 const clean=[];
 entry.apply({tools:registry,effect:fn=>clean.unshift(fn()),inject(names){
   assert.deepEqual(names,['webServer']);
 }});
 const tool=registry.get('atlas_read_selection');
 assert.ok(tool);assert.ok(registry.get('atlas_propose_annotation'));
 assert.equal(tool.parameters.additionalProperties,false);
 assert.deepEqual(tool.output.render({}, {text:'ok'}),[{type:'text',text:'ok'}]);
 clean.forEach(dispose=>dispose());
 assert.equal(registry.get('atlas_read_selection'),undefined);assert.equal(registry.get('atlas_propose_annotation'),undefined);
}
}
console.log('PASS installed NativeToolRegistry: register and dispose twice');
