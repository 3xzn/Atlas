import '../build.mjs';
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
const client = read(path.join(adapter,'client.template.js'))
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
