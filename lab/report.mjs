import fs from 'node:fs'
import assert from 'node:assert/strict'
const read = (name) => JSON.parse(fs.readFileSync('local/' + name + '.json', 'utf8'))
function stats(raw) {
  assert.ok(raw.length && raw.every(Number.isFinite))
  const a = raw.slice().sort((x, y) => x - y),
    n = a.length
  return {
    n,
    median: +((a[Math.floor((n - 1) / 2)] + a[Math.floor(n / 2)]) / 2).toFixed(2),
    p95: +a[Math.ceil(n * 0.95) - 1].toFixed(2),
    max: +a[n - 1].toFixed(2),
  }
}
const ids = ['B', 'C'],
  startup = read('startup'),
  tabs = read('tabs'),
  motion = read('motion'),
  journey = read('journey')
const summary = {}
for (const id of [...ids, 'SVG']) {
  const s = (summary[id] = {})
  for (const cold of [true, false]) {
    const rows = startup.filter((r) => r.id === id && r.cold === cold)
    assert.equal(rows.length, 10)
    const group = (s[cold ? 'cold' : 'warm'] = {})
    for (const k of ['response', 'ready', 'display', 'worker', 'gpu']) group[k] = stats(rows.map((r) => r[k]))
    group.within500 = rows.filter((r) => r.display <= 500).length
  }
  if (id === 'SVG') continue
  const t = tabs.find((x) => x.id === id)
  assert.equal(t.engine, id)
  for (const count of [1, 5, 20]) {
    const rows = t.samples.filter((x) => x.count === count)
    assert.equal(rows.length, 30)
    s['tabs' + count] = { change: stats(rows.map((r) => r.change)), edit: stats(rows.map((r) => r.edit)) }
  }
  for (const n of [1000, 10000]) {
    const r = motion.find((x) => x.id === id && x.n === n)
    assert.equal(r.engine, id)
    s.gpu = r.gpu
    s['motion' + n] = Object.fromEntries(['kernel', 'trips', 'delta', 'copy'].map((k) => [k, stats(r[k])]))
  }
  for (const sandbox of [true, false]) {
    const { row } = journey.find((x) => x.id === id && x.sandbox === sandbox)
    s[sandbox ? 'sandbox' : 'offline'] = Object.fromEntries(Object.entries(row).map(([k, a]) => [k, stats(a)]))
  }
  const soak = read('soak' + id)
  s.soak = { first: soak.times[0], last: soak.times.at(-1), elapsed: soak.elapsed, errors: soak.exceptions }
  if (process.argv.includes('--complete')) {
    assert.ok(soak.elapsed >= 1800000)
    assert.deepEqual(soak.exceptions, [])
  }
}
if (process.argv.includes('--complete')) {
  const db = read('library')
  assert.equal(db.benchmarks.at(-1).persisted.questionsAfterIngest, 1000000)
  summary.library = db.benchmarks.map(({ n, timingsMs, persisted }) => ({ n, timingsMs, persisted }))
}
fs.writeFileSync('local/summary.json', JSON.stringify(summary, null, 2))
for (const id of ids) {
  const x = summary[id]
  console.log(id, 'cold', x.cold.display, 'warm', x.warm.display, 'edit20', x.tabs20.edit)
  console.log(
    'pan',
    x.offline.pan,
    'delta',
    x.offline.delta,
    'motion',
    x.motion1000.delta,
    x.motion10000.delta,
    'kernel',
    x.motion10000.kernel,
    'total',
    x.motion10000.trips,
  )
}
