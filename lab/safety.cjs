const { launch } = require('../test-browser.cjs'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  { pathToFileURL } = require('node:url')
async function test(b, id) {
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } })
  const failures = []
  p.on('pageerror', (e) => failures.push(e.message))
  p.setDefaultTimeout(7000)
  const url = pathToFileURL(process.cwd() + '/dist/lab/' + id + '.html').href
  await p.goto(url)
  await p.waitForFunction((id) => window.lab?.gl && lab.metrics.engine === id, id)
  const click = (id) => p.click('#' + id)
  for (const tool of ['circle', 'highlight', 'pen']) {
    await click(tool)
    await p.mouse.move(390, 210)
    await p.mouse.down()
    await p.mouse.move(550, 282, { steps: 10 })
    await p.mouse.up()
    await p.keyboard.press('Escape')
  }
  const count = () => p.evaluate(() => lab.t.doc.marks.length)
  assert.equal(await count(), 3)
  await click('undo')
  assert.equal(await count(), 2)
  await click('redo')
  await p.evaluate(() => lab.restore(lab.snapshot()))
  assert.equal(await count(), 3)
  await p.evaluate(() => {
    window.ext = lab.gl.getExtension('WEBGL_lose_context')
    ext.loseContext()
  })
  await p.waitForFunction(() => !lab.gl)
  await p.waitForTimeout(300)
  await p.evaluate(() => ext.restoreContext())
  await p.waitForFunction(() => lab.gl && !lab.gl.isContextLost())
  assert.equal(await count(), 3)
  await click('add')
  await click('blank')
  await click('create')
  await p.fill('#name', '中文测试')
  await p.evaluate(() => {
    const input = document.getElementById('name')
    for (const key of ['Enter', 'Delete', '1'])
      input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key, isComposing: true }))
  })
  assert.equal(await p.evaluate(() => lab.t.doc.nodes.length), 0)
  await p.keyboard.press('Enter')
  assert.equal(await p.evaluate(() => lab.t.doc.nodes.length), 1)
  await p.evaluate(() => {
    const doc = lab.t.doc
    try {
      lab.restore('{"schema":"wenlu-lab/1","tabs":[{}],"docs":[]}')
    } catch {}
    if (lab.t.doc !== doc) throw Error('corruption')
  })
  assert.deepEqual(failures, [])
  await p.close()
  const fallback = await b.newPage()
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind === 'webgl2' ? null : original.call(this, kind, ...args)
    }
    window.Worker = class {
      constructor() {
        throw Error('unsupported')
      }
    }
  })
  await fallback.goto(url)
  await fallback.waitForFunction(() => window.lab?.metrics.engine === '静态兼容')
  assert.equal(await fallback.evaluate(() => lab.pos.size), 18)
  await fallback.close()
  console.log(id, 'PASS marks, GPU recovery, composition events, invalid document, worker/GPU fallback')
}
;(async () => {
  const b = await launch()
  try {
    for (const id of 'BC') await test(b, id)
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
