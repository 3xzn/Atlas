const { launch } = require('../test-browser.cjs'),
  fs = require('node:fs'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict')
const root = process.cwd() + '/dist/lab/'
async function replay(b, id, sandbox) {
  const p = await b.newPage({ viewport: { width: 1366, height: 820 } })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.warn(m.text())
  })
  p.setDefaultTimeout(4500)
  let f = p
  if (sandbox) {
    const src = fs.readFileSync(root + id + '/client.js', 'utf8')
    const html = JSON.parse(src.match(/,html=(".*");/)[1])
    await p.route('https://atlas.invalid/', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<body style="margin:0">' }),
    )
    await p.goto('https://atlas.invalid/')
    await p.evaluate((html) => {
      let el = document.createElement('iframe')
      el.sandbox = 'allow-scripts allow-downloads'
      el.style = 'width:100vw;height:100vh;border:none'
      el.srcdoc = html
      document.body.append(el)
    }, html)
    f = p.frames()[1]
  } else await p.goto(pathToFileURL(root + id + '.html').href)
  await f.waitForFunction(() => window.lab && lab.metrics.engine !== '启动中')
  const get = (fn) => f.evaluate(fn),
    click = (x) => f.click('#' + x)
  assert.equal(await get(() => lab.metrics.engine), id)
  const xy = async (id) =>
    f.evaluate((id) => {
      const t = lab.t,
        p = lab.pos.get(id),
        r = document.getElementById('map').getBoundingClientRect()
      return [r.left + t.ox + p.x * t.z, r.top + t.oy + p.y * t.z]
    }, id)
  const at = await xy('q0')
  await p.mouse.click(...at)
  const state = () =>
    get(() => {
      const t = lab.t
      return [t.id, t.doc.id, t.read, t.z, t.ox, t.oy, document.getElementById('reading').scrollTop]
    })
  const before = await state()
  await get(() => {
    let r = document.createRange()
    r.setStart(document.getElementById('reading').firstChild, 2)
    r.setEnd(document.getElementById('reading').firstChild, 7)
    getSelection().removeAllRanges()
    getSelection().addRange(r)
  })
  await click('annotate')
  assert.deepEqual(await state(), before)
  assert.equal(await get(() => lab.t.edit), true)
  assert.equal(await get(() => lab.t.draft.quote.length), 5)
  await f.fill('#memo', '理解但不认可')
  await click('clone')
  await click('minus')
  await f.click('#tabs span:first-child button:first-child')
  assert.equal(await f.inputValue('#memo'), '理解但不认可')
  assert.deepEqual(await state(), before)
  await click('apply')
  await f.click('#tabs span:last-child button:first-child')
  assert.match(await f.innerText('#notes'), /理解但不认可/)
  const session = await get(() => lab.snapshot())
  await f.evaluate((s) => lab.restore(s), session)
  assert.equal(await get(() => lab.tabs[0].doc === lab.tabs[1].doc), true)
  await click('add')
  await click('blank')
  await p.mouse.dblclick(315, 350)
  await f.fill('#name', '新问题')
  await p.keyboard.press('Enter')
  const drag = async (cancel) => {
    await p.mouse.move(315, 350)
    await p.mouse.down({ button: 'right' })
    await p.mouse.move(590, 390, { steps: 6 })
    if (cancel) await p.keyboard.press('Escape')
    await p.mouse.up({ button: 'right' })
  }
  const counts = () => get(() => [lab.t.doc.nodes.length, lab.t.doc.edges.length, lab.t.doc.past.length])
  await drag(true)
  assert.deepEqual(await counts(), [1, 0, 1])
  await drag(false)
  await f.fill('#name', '新依据')
  await p.keyboard.press('Enter')
  assert.deepEqual(await counts(), [2, 1, 2])
  await click('undo')
  assert.deepEqual(await counts(), [1, 0, 1])
  await click('redo')
  assert.deepEqual(await counts(), [2, 1, 2])
  await p.mouse.click(590, 390)
  await p.keyboard.press('Delete')
  assert.deepEqual(await counts(), [1, 0, 3])
  await click('undo')
  await click('motion')
  await p.waitForTimeout(150)
  await click('motion')
  await f.click('#tabs span:first-child button:first-child')
  await p.waitForTimeout(50)
  assert.deepEqual(await xy('q0'), at)
  await p.setViewportSize({ width: 390, height: 740 })
  await click('add')
  await click('browse')
  assert.equal(await get(() => lab.tabs.length), 4)
  assert.deepEqual(errors, [])
  console.log('PASS', id, sandbox ? 'sandbox' : 'offline')
  await p.close()
}
;(async () => {
  const b = await launch()
  try {
    for (const id of 'BC') for (const s of [false, true]) await replay(b, id, s)
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
