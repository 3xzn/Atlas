const { launch } = require('../test-browser.cjs'),
  fs = require('node:fs'),
  { pathToFileURL } = require('node:url')
async function exercise(id) {
  const browser = await launch()
  try {
    const page = await browser.newPage()
    const exceptions = []
    page.on('pageerror', (e) => exceptions.push(e.message))
    await page.goto(pathToFileURL(process.cwd() + '/dist/lab/' + id + '.html').href)
    await page.waitForFunction((id) => window.lab?.metrics.engine === id, id)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const times = [],
      start = Date.now(),
      minutes = Number(process.argv[2] || 30)
    await page.evaluate(() => {
      while (lab.tabs.length < 20) document.querySelector('#clone').click()
    })
    for (let i = 0; Date.now() - start < minutes * 60000; i++) {
      await page.evaluate((i) => {
        const get = (id) => document.getElementById(id),
          click = (id) => get(id).click()
        const q = lab.tabs[i % 20]
        lab.activate(q)
        click('create')
        get('name').value = '回放' + i
        get('name').dispatchEvent(new Event('input'))
        get('name').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        if (q.doc.nodes.length !== 19) throw Error('add')
        click('undo')
        if (q.doc.nodes.length !== 18) throw Error('undo')
        click('clone')
        get('tabs').lastChild.lastChild.click()
        if (lab.t !== q) lab.activate(q)
        if (lab.tabs.length !== 20) throw Error('close')
      }, i)
      if (i % 100 === 0) {
        await cdp.send('HeapProfiler.collectGarbage')
        const { metrics } = await cdp.send('Performance.getMetrics')
        times.push({
          i,
          ms: Date.now() - start,
          ...Object.fromEntries(
            metrics
              .filter((x) => ['Nodes', 'TaskDuration', 'JSHeapUsedSize', 'Documents'].includes(x.name))
              .map((x) => [x.name, x.value]),
          ),
        })
        fs.writeFileSync('local/soak' + id + '.json', JSON.stringify({ times, exceptions }))
      }
      await page.waitForTimeout(220)
    }
    fs.writeFileSync(
      'local/soak' + id + '.json',
      JSON.stringify({ times, exceptions, elapsed: Date.now() - start }),
    )
    if (exceptions.length) throw Error(exceptions.join())
  } finally {
    await browser.close()
  }
}
Promise.all(['B', 'C'].map(exercise)).catch((e) => {
  console.error(e)
  process.exitCode = 1
})
