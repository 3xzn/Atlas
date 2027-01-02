import {projection} from '../build.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const adapter = path.join(root,'adapters','dsh');
const out = path.join(root,'dist','dsh-atlas');
const read = file => fs.readFileSync(file,'utf8');
const manifest = JSON.parse(read(path.join(adapter,'package.json')));
const target = path.join(out,'client.js');
const html = read(path.join(root,'dist','Atlas-自由画布.html'));
const bridge = ['research.js','selection.js','archive-ui.js','frame.js'].map(f=>read(path.join(adapter,f))).join('\n').replaceAll('</script','<\\/script');
const document = html.replace('/*ATLAS_STANDALONE*/true','false').replace(/<\/body>(?=<\/html>\s*$)/, () => '<script>'+bridge+'</script></body>');
// Compile the trusted local logo into React shapes for the DSH slot.
const shapes = [...read(path.join(adapter,'icon.svg')).matchAll(/<(rect|path|circle) ([^>]+)\/>/g)]
  .map(([,tag,attrs])=>{
    const props=Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)]
      .map(([,k,v])=>[k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase()),v]));
    return 'h('+JSON.stringify(tag)+','+JSON.stringify(props)+')';
  });
if(!shapes.length)throw Error('Missing Atlas logo');
const client = read(path.join(adapter,'client.template.js'))
  .replace('/*BRAND_SHAPES*/',()=>shapes.join(','))
  .replace('/*ATLAS_TRANSPORT*/', () => read(path.join(adapter,'transport.js')))
  .replace('/*ATLAS_DOCUMENT*/null', () => JSON.stringify(document));
if (!client.includes('atlas-connect-v1') || !client.includes('AtlasImport')) throw Error('Incomplete client');
fs.mkdirSync(path.join(out,'locale'),{recursive:true});
for(const file of ['package.json','README.md','index.js','storage.js','cordis.patch.yml','icon.svg','locale/zh.json','locale/en.json']){
  fs.copyFileSync(path.join(adapter,file),path.join(out,file));
}
fs.writeFileSync(path.join(out,'LICENSE'),read(path.join(root,'LICENSE')).replaceAll('\r\n','\n'));
fs.copyFileSync(path.join(root,'vendor/core-v06/LICENSE'),path.join(out,'CORE-LICENSE'));
fs.writeFileSync(target,client);
console.log(manifest.name,manifest.version,out);

// Compile the same read-only parser for the host. Keep its namespace local,
// and load it only on the first archive write. No UI or browser globals.
const source = file => read(path.join(root,'src',file));
const modules = ['model','importers','presentation','notes','marks','threads','workspace'];
const validator = [
  "import {webcrypto} from 'node:crypto';",
  'const globalThis={crypto:webcrypto};',
  projection,
  ...modules.map(name=>source(name+'.js')),
  'const {AtlasModel,AtlasImport,AtlasPresentation,AtlasNotes,AtlasMarks,AtlasThreads,AtlasWorkspace}=globalThis;',
  'const demo={personal:AtlasModel.personal(),catalog:AtlasModel.catalog(),corefixture:'+source('core-fixture.json')+'};',
  'export async function validate(text){await AtlasWorkspace.parse(text,demo)}'
].join('\n');
fs.writeFileSync(path.join(out,'validate.js'),validator);
