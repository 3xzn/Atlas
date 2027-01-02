const { launch, htmlURL } = require('../test-browser.cjs'),
  fs = require('node:fs'),
  { pathToFileURL } = require('node:url')
const samples = []
async function measure(id, round) {
  const browser = await launch()
  try {
    const url = id === 'SVG' ? htmlURL() : pathToFileURL(process.cwd() + '/dist/lab/' + id + '.html').href
    const p = await browser.newPage({ viewport: { width: 1366, height: 820 } })
    for (const cold of [true, false]) {
      await p.goto(url)
      const m = await p.evaluate(async (id) => {
        const ready = performance.now(),
          svg = id === 'SVG'
        if (svg) {
          if (!document.querySelector('.node') || !document.querySelector('#tool-note').onclick)
            throw Error('SVG not ready')
        } else if (lab.pos.size !== 18 || !document.querySelector('#create').onclick) throw Error('not ready')
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const display = performance.now()
        if (!svg) {
          while (lab.metrics.engine === '启动中' && performance.now() < 3000)
            await new Promise(requestAnimationFrame)
          if (lab.metrics.engine !== id) throw Error('fallback')
        }
        const worker = performance.now()
        if (!svg) {
          while (!lab.gl && performance.now() < 5000) await new Promise(requestAnimationFrame)
          if (!lab.gl) throw Error('GPU missing')
        }
        const nav = performance.getEntriesByType('navigation')[0]
        return {
          response: nav.responseEnd,
          interactive: nav.domInteractive,
          ready,
          display,
          worker,
          gpu: svg ? 0 : lab.metrics.gpuReady,
          init: svg ? 0 : lab.metrics.init,
        }
      }, id)
      samples.push({ id, round, cold, ...m })
      fs.writeFileSync('local/startup.json', JSON.stringify(samples))
    }
  } finally {
    await browser.close()
  }
}
;(async () => {
  const order = ['SVG', 'B', 'C']
  for (let i = 0; i < 10; i++) {
    for (const id of order) await measure(id, i)
    order.push(order.shift())
  }
  for (const id of order)
    for (const cold of [true, false]) {
      const a = samples.filter((r) => r.id === id && r.cold === cold)
      const stats = (k) => {
        const s = a.map((r) => r[k]).sort((x, y) => x - y)
        return [Math.round((s[4] + s[5]) / 2), Math.round(s[9])]
      }
      console.log(id, cold ? 'cold' : 'warm', ...['response', 'ready', 'display', 'worker', 'gpu'].map(stats))
    }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
