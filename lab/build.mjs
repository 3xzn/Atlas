import fs from 'node:fs'
import { execFileSync as run } from 'node:child_process'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const read = (p) => fs.readFileSync(p, 'utf8'),
  write = fs.writeFileSync
fs.mkdirSync('dist/lab', { recursive: true })
fs.mkdirSync('local', { recursive: true })
run(
  'rustc',
  [
    '--edition=2021',
    '--crate-type=cdylib',
    '--target=wasm32-unknown-unknown',
    '-O',
    '-C',
    'panic=abort',
    '-C',
    'strip=symbols',
    ...(process.env.LAB_SYSROOT ? ['--sysroot', process.env.LAB_SYSROOT] : []),
    'lab/kernel.rs',
    '-o',
    'dist/lab/kernel.wasm',
  ],
  { stdio: 'inherit' },
)
run(
  process.execPath,
  [
    process.env.LAB_TSC || 'node_modules/typescript/lib/tsc.js',
    '--strict',
    '--lib',
    'es2022,webworker',
    '--target',
    'es2022',
    '--outDir',
    'dist/lab',
    'lab/worker.ts',
  ],
  { stdio: 'inherit' },
)
for (const id of ['B', 'C']) {
  const dir = 'dist/lab/' + id,
    name = 'dsh-atlas-lab-' + id.toLowerCase()
  fs.mkdirSync(dir + '/locale', { recursive: true })
  const worker = read('dist/lab/worker.js').replace(
    'WASM_BINARY',
    id === 'B' ? '' : fs.readFileSync('dist/lab/kernel.wasm').toString('base64'),
  )
  write(dir + '.worker.js', worker)
  if (process.argv.includes('--kernel')) continue
  const { projection } = await import('../build.mjs')
  const adapters = ['model', 'importers', 'presentation', 'notes', 'marks', 'threads', 'workspace']
    .map((p) => read('src/' + p + '.js'))
    .join('\n')
  const js = [
    projection,
    adapters,
    'const legacyData=()=>({personal:AtlasModel.personal(),catalog:AtlasModel.catalog(),corefixture:' +
      read('src/core-fixture.json') +
      '});',
    ...['sample.mjs', 'view.js', 'legacy.js', 'app.js'].map((p) => read('lab/' + p).replace(/^export /gm, '')),
  ].join('\n')
  const html = read('lab/page.html')
    .replace('ICON', () => read('adapters/dsh/icon.svg'))
    .replaceAll('ENGINE', id)
    .replace('/*APP*/', () =>
      ('const variant="' + id + '",program=' + JSON.stringify(worker) + ';\n' + js).replaceAll(
        '</script',
        '<\\/script',
      ),
    )
  write(dir + '.html', html)
  const title = '问路（Atlas） · ' + id
  const meta = { title, description: '双引擎隔离试验 · 合成资料 · 关闭宿主面板前请另存' }
  const pkg = JSON.parse(read('adapters/dsh/package.json'))
  Object.assign(pkg, {
    name,
    files: ['index.js', 'client.js', 'locale/*.json', 'icon.svg', 'cordis.patch.yml', 'LICENSE'],
    description: meta.description,
  })
  write(dir + '/package.json', JSON.stringify(pkg, null, 2))
  for (const lang of ['zh', 'en']) write(dir + '/locale/' + lang + '.json', JSON.stringify({ meta }))
  write(dir + '/index.js', 'export function apply(){}')
  write(dir + '/cordis.patch.yml', '- insert:\n    - id: ' + name + '\n      name: ' + name + '\n')
  fs.writeFileSync(dir + '/LICENSE', read('LICENSE') + '\n' + read('vendor/core-v06/LICENSE'))
  fs.copyFileSync('adapters/dsh/icon.svg', dir + '/icon.svg')
  write(
    dir + '/client.js',
    `window.__ModuleLoader__.load({id:'${name}',factory(require){
 const React=require('react'),h=React.createElement, panel='${name}',html=${JSON.stringify(html)};
 function Panel(){return h('iframe',{sandbox:'allow-scripts allow-downloads',title:'${title}',srcDoc:html,style:{width:'100%',height:'100%',border:0}})}
 function Icon(){return h('span',null,'${id}')}
 return {inject:['slots'],apply({slots}){
 const a=slots.inject('main',()=>slots.register({name:'main',key:panel},Panel))
 const b=slots.inject('sidebar.panellist',()=>slots.register({name:'sidebar.panellist',id:panel,order:9,label:'${title}'},Icon))
 return ()=>{a();b()}
 }}
}})`,
  )
  console.log(id, Buffer.byteLength(html))
}
