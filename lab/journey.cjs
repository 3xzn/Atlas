// Measure only the page's own clock. No OS input latency or display presentation claim.
const { launch } = require('../test-browser.cjs'),
  fs = require('node:fs'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict')
const read = (name) => fs.readFileSync('dist/lab/' + name, 'utf8')
const samples = []
async function trial(id, sandbox) {
  const b = await launch()
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 820 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    let f = p
    if (sandbox) {
      await p.route('https://atlas.invalid/', (r) =>
        r.fulfill({ contentType: 'text/html', body: '<body style="margin:0">' }),
      )
      await p.goto('https://atlas.invalid/')
      await p.evaluate(
        (html) => {
          const frame = document.createElement('iframe')
          frame.sandbox = 'allow-scripts allow-downloads'
          frame.style = 'width:100vw;height:100vh;border:none'
          frame.srcdoc = html
          document.body.append(frame)
        },
        JSON.parse(read(id + '/client.js').match(/,html=(".*");/)[1]),
      )
      f = p.frames()[1]
    } else await p.goto(pathToFileURL(process.cwd() + '/dist/lab/' + id + '.html').href)
    await f.waitForFunction((id) => window.lab?.gl && lab.metrics.engine === id, id, { timeout: 6000 })
    const row = await f.evaluate(
      async ({ text, delta, pan }) => {
        const raf = () => new Promise(requestAnimationFrame),
          now = () => performance.now(),
          click = (id) => document.getElementById(id).click()
        const measures = {}
        async function record(name, action) {
          const a = []
          for (let i = 0; i < 33; i++) {
            await raf()
            const run = action(i)
            const start = now()
            run()
            await raf()
            if (i >= 3) a.push(now() - start)
          }
          measures[name] = a
        }
        await record('delta', () => {
          lab.restore(text)
          return () => lab.mergeDelta(delta)
        })
        for (const n of [18, 300, 1000, 10000]) {
          for (const shape of ['chain', 'tree', 'mesh', 'hub']) {
            lab.create(n, shape)
            lab.fit()
            const tab = lab.t
            await record(n + '-' + shape, (i) => () => {
              tab.ox += i % 2 ? 2 : -2
              lab.draw()
            })
          }
        }
        for (const shared of [false, true]) {
          lab.restore(text)
          for (const count of [1, 5, 20]) {
            while (lab.tabs.length < count) shared ? click('clone') : lab.create(300)
            await record(
              (shared ? 'shared' : 'independent') + count,
              (i) => () => (count === 1 ? lab.draw() : lab.activate(lab.tabs[i % count])),
            )
          }
        }
        if (pan) {
          lab.create(10000, 'mesh')
          lab.fit()
          const frames = [],
            start = now(),
            x = lab.t.ox
          let last = start
          while (now() - start < 60000) {
            lab.t.ox = x + 80 * Math.sin((now() - start) / 1500)
            lab.draw()
            await raf()
            frames.push(now() - last)
            last = now()
          }
          measures.pan = frames
        }
        return measures
      },
      { text: read('邻域.json'), delta: JSON.parse(read('单条更新.json')), pan: !sandbox },
    )
    assert.deepEqual(errors, [])
    samples.push({ id, sandbox, row })
    fs.writeFileSync('local/journey.json', JSON.stringify(samples))
    console.log(
      id,
      sandbox,
      Object.entries(row).map(([k, a]) => [k, a.sort((x, y) => x - y)[Math.ceil(a.length * 0.95) - 1].toFixed(1)]),
    )
  } finally {
    await b.close()
  }
}
;(async () => {
  for (const [id, s] of [
    ['C', true],
    ['B', true],
    ['B', false],
    ['C', false],
  ])
    await trial(id, s)
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
