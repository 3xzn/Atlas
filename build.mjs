import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));const get=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
// Upstream protocol-only code, bundled without any store, ports or credentials.
const vendored=n=>fs.readFileSync(path.join(root,'vendor','core-v06',n),'utf8').replace(/^import .*\n/gm,'').replace(/^export /gm,'');
const projection='(function(){\n'+['schema.js','project.js','snapshot.js'].map(vendored).join('\n')+'\nglobalThis.CoreV06Projection={version,verify,project};})();';
let h=get('index.html').replace('/*CORE_READER*/',()=>projection);for(const [key,file] of [['ORIGINAL','original.css'],['STYLE','style.css'],['MODEL','model.js'],['IMPORT','importers.js'],['PRESENTATION','presentation.js'],['REFRESH','refresh.js'],['WORKSPACE','workspace.js'],['MARKS','marks.js'],['MARK_UI','marks-ui.js'],['MARK_STYLE','marks.css'],['NOTES','notes.js'],['NOTE_UI','notes-ui.js'],['NOTE_STYLE','notes.css'],['DENSITY','density.js'],['MAP','map.original.js'],['FIXTURE','core-fixture.json'],['UI','ui.js']]){const value=get(file).replaceAll('</script','<\\/script');h=h.replace(key==='FIXTURE'?'/*FIXTURE*/null':'/*'+key+'*/',()=>value)}
fs.mkdirSync(path.join(root,'dist'),{recursive:true});fs.writeFileSync(path.join(root,'dist','Atlas-自由画布.html'),h);
