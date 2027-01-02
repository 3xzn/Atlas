// Run only in Electron Node mode, against installed components, without a profile.
const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  path = require('node:path'),
  vm = require('node:vm')
assert.ok(process.versions.electron)
const cli = path.join(path.dirname(process.execPath), 'resources/app.asar/node_modules/@deepseek-ai/dsh')
const host = (name) => require.resolve(name, { paths: [cli] })
const React = require(host('react'))
function load(file, id) {
  let module
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    window: { __ModuleLoader__: { load: (m) => (module = m) } },
    setTimeout,
    clearTimeout,
    queueMicrotask,
  })
  assert.equal(module.id, id)
  return module.factory((name) => {
    assert.equal(name, 'react')
    return React
  })
}
const { SlotCore } = load(host('@deepseek-ai/dsh-client-ui-slots/client'), '@deepseek-ai/dsh-client-ui-slots')
const slots = new SlotCore()
const stop = slots.register(
  {
    name: 'root',
    children: { main: { kind: 'keyed', scope: 'root' }, 'sidebar.panellist': { kind: 'list', scope: 'root' } },
  },
  () => null,
)
for (let i = 0; i < 2; i++) {
  const remove = []
  for (const id of 'BC') {
    const root = 'dist/lab/' + id + '/',
      pkg = JSON.parse(fs.readFileSync(root + 'package.json'))
    const api = load(root + 'client.js', pkg.name)
    remove.push(
      api.apply({
        slots: {
          inject(key, fn) {
            assert.ok(slots.specDynamic(key))
            return fn()
          },
          register: slots.register.bind(slots),
        },
      }),
    )
    const main = slots.entriesOfSlot('main').find((e) => e.options.key === pkg.name)
    assert.ok(slots.entriesOfSlot('sidebar.panellist').some((e) => e.options.id === pkg.name))
    const frame = main.component()
    assert.equal(frame.type, 'iframe')
    assert.equal(frame.props.sandbox, 'allow-scripts allow-downloads')
    assert.equal(frame.props.srcDoc, fs.readFileSync('dist/lab/' + id + '.html', 'utf8'))
  }
  assert.equal(slots.entriesOfSlot('main').length, 2)
  for (const fn of remove.reverse()) fn()
  assert.equal(slots.entriesOfSlot('main').length, 0)
  assert.equal(slots.entriesOfSlot('sidebar.panellist').length, 0)
}
stop()
console.log('PASS B + C SlotCore coexistence, payload, disposal twice', process.versions.electron)
