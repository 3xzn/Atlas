import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const engines = ['B', 'C'].map((id) => {
  let reply
  const ctx = { atob, performance, postMessage: (x) => (reply = x), onmessage: null }
  vm.runInNewContext(fs.readFileSync('dist/lab/' + id + '.worker.js', 'utf8'), ctx)
  assert.equal(reply.engine, id)
  return (data) => {
    ctx.onmessage({ data })
    return reply.buf
  }
})
for (const n of [18, 300, 1000, 10000]) {
  const m = n - 1,
    buf = new Float64Array((n + m) * 2)
  for (let i = 0; i < n; i++) {
    buf.set([(i % 100) * 160 - 123, i % 7 === 0 ? 0 : Math.floor(i / 100) * 78], i * 2)
    if (i) buf.set([i - 1, i], (n + i - 1) * 2)
  }
  for (let k = 0; k < 30; k++) {
    const [b, c] = engines.map((run) => run({ n, m, buf: buf.slice() }))
    assert.deepEqual(b, c)
    buf.set(b)
  }
  console.log(n, '30 identical steps')
}
