const { launch } = require('../test-browser.cjs'),
  fs = require('node:fs'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict')
const root = process.cwd() + '/dist/lab/',
  sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const out = []
const stats = (a) => {
  let s = a.slice().sort((x, y) => x - y)
  return [s.length, s[Math.floor(s.length / 2)], s[Math.ceil(0.95 * s.length) - 1], s.at(-1)]
}
async function test(id, type, n, duration) {
  const b = await launch()
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 820 } })
    p.on('pageerror', (e) => console.error(e))
    const url = pathToFileURL(root + id + '.html').href
    await p.goto(url)
    const info = await p.evaluate(async () => {
      while (!window.lab || !lab.gl || lab.metrics.engine === '启动中') {
        if (performance.now() > 8000) throw Error('worker or WebGL failed')
        await new Promise(requestAnimationFrame)
      }
      await new Promise(requestAnimationFrame)
      return {
        ready: performance.now(),
        engine: lab.metrics.engine,
        init: lab.metrics.init,
        gpu: lab.gl?.getParameter(lab.gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      }
    })
    assert.equal(info.engine, id)
    assert.ok(info.gpu)
    const row = { id, type, n, ...info }
    if (type === 'motion') {
      await p.evaluate((n) => {
        lab.create(n, 'mesh')
        if (n >= 10000) lab.fit()
        document.getElementById('motion').click()
      }, n)
      await sleep(1000)
      await p.evaluate(() => lab.measure(true))
      await sleep(duration)
      const { frames, kernel, copy, trips } = await p.evaluate(() => {
        lab.measure(false)
        return lab.metrics
      })
      const delta = frames.slice(1).map((t, i) => t - frames[i])
      Object.assign(row, { delta, kernel, copy, trips })
      assert.ok(delta.length > 30)
      console.log(id, n, 'interval', stats(delta), 'kernel', stats(kernel), 'trip', stats(trips))
    } else if (type === 'tabs') {
      row.samples = await p.evaluate(async () => {
        const get = (id) => document.getElementById(id),
          raf = () => new Promise(requestAnimationFrame)
        const rows = []
        for (const count of [1, 5, 20]) {
          while (lab.tabs.length < count) get('clone').click()
          for (let i = 0; i < 33; i++) {
            await raf()
            let start = performance.now()
            if (count > 1) lab.activate(lab.tabs[i % count])
            else lab.draw()
            await raf()
            const change = performance.now() - start
            lab.t.edit = false
            start = performance.now()
            get('create').click()
            await raf()
            const edit = performance.now() - start
            get('name').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
            if (i >= 3) rows.push({ count, change, edit })
          }
        }
        return rows
      })
      for (const n of [1, 5, 20])
        console.log(
          id,
          n,
          ...['change', 'edit'].map((k) => stats(row.samples.filter((x) => x.count === n).map((x) => x[k]))),
        )
    } else {
      await p.reload()
      await p.waitForFunction(() => window.lab?.metrics.engine !== '启动中' && window.lab)
      row.reload = await p.evaluate(async () => {
        await new Promise(requestAnimationFrame)
        return performance.now()
      })
    }
    out.push(row)
    fs.writeFileSync('local/' + type + '.json', JSON.stringify(out))
  } finally {
    await b.close()
  }
}
;(async () => {
  const mode = process.argv[2] || 'motion'
  if (mode === 'motion')
    for (const [id, n] of [
      ['B', 1000],
      ['C', 1000],
      ['C', 10000],
      ['B', 10000],
    ])
      await test(id, mode, n, Number(process.argv[3] || 60000))
  else if (mode === 'tabs') for (const id of ['B', 'C']) await test(id, mode)
  else {
    for (let i = 0; i < 10; i++) for (const id of i % 2 ? 'CB' : 'BC') await test(id, mode, 18)
    for (const id of 'BC')
      console.log(id, ...['ready', 'reload'].map((k) => stats(out.filter((x) => x.id === id).map((x) => x[k]))))
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
