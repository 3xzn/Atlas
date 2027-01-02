// Read only the synthetic database produced by library-test while it exists.
import fs from 'node:fs'
import path from 'node:path'
import { openLibrary } from './library.mjs'
import assert from 'node:assert/strict'
const file = path.resolve(process.argv[2])
assert.equal(path.basename(file), 'library-1000000.db')
assert.match(path.basename(path.dirname(file)), /^atlas-library-test-/)
const output = []
for (const mode of ['default', 'mapped', 'mapped', 'default']) {
  const lib = openLibrary(file, { readOnly: true })
  try {
    if (mode === 'mapped') lib._db.exec('PRAGMA mmap_size = 2147418112')
    const { mmap_size } = lib._db.prepare('PRAGMA mmap_size').get()
    lib._db.exec('BEGIN')
    const row = { mode, mmap_size, version: lib.version }
    for (const [k, query] of [
      ['phrase', '可重复审计'],
      ['short', '稀缺'],
    ]) {
      const start = performance.now()
      const page = lib.search(query, { limit: 17 })
      row[k] = { ms: performance.now() - start, matched: page.page.total, ids: page.items.map((n) => n.id) }
      assert.equal(page.items.length, 17)
      if (output.length) assert.deepEqual(row[k].ids, output[0][k].ids)
    }
    const start = performance.now()
    const records = lib.getMany(row.phrase.ids)
    row.batch = performance.now() - start
    assert.equal(records.missing.length, 0)
    lib._db.exec('COMMIT')
    output.push(row)
    fs.writeFileSync('local/read-probe.json', JSON.stringify(output))
    console.log(mode, mmap_size, row.version, row.phrase.ms, row.short.ms, row.batch)
  } finally {
    lib.close()
  }
}
