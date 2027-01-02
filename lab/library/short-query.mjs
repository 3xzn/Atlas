// Fixture-specific query plan experiment. Preserve exact LIKE and field ordering.
// Do not generalize to arbitrary tokenizers or use this as a production adapter.
import assert from 'node:assert/strict'
import { openLibrary } from './library.mjs'
import fs from 'node:fs'
import path from 'node:path'
const file = path.resolve(process.argv[2])
assert.equal(path.basename(file), 'library-1000000.db')
assert.match(path.basename(path.dirname(file)), /^atlas-library-test-/)
const library = openLibrary(file, { readOnly: true })
try {
  const db = library._db
  db.exec('PRAGMA mmap_size=2147418112; BEGIN')
  const { mmap_size } = db.prepare('PRAGMA mmap_size').get()
  const result = { version: library.version, mmap_size, queries: [] }
  const fields = 'q.title LIKE ? OR q.body LIKE ? OR q.source LIKE ?'
  const ranked = ' ORDER BY CASE WHEN q.title LIKE ? THEN 0 WHEN q.body LIKE ? THEN 1 ELSE 2 END,q.id'
  const scan = db.prepare('SELECT q.id FROM questions q WHERE ' + fields + ranked)
  const candidate = db.prepare(
    'SELECT q.id FROM questions_fts JOIN questions q ON q.rowid=questions_fts.rowid WHERE questions_fts MATCH ? AND (' +
      fields +
      ')' +
      ranked,
  )
  for (const word of ['稀缺', '论证', '查无']) {
    const pattern = '%' + word + '%',
      args = Array(5).fill(pattern),
      phrase = '"' + [...word].join(' ') + '"'
    let start = performance.now()
    const exact = scan.all(...args)
    const scanMs = performance.now() - start,
      values = []
    for (let i = 0; i < 6; i++) {
      start = performance.now()
      const filtered = candidate.all(phrase, ...args)
      values.push(performance.now() - start)
      assert.deepEqual(filtered, exact)
    }
    const sample = { word, matches: exact.length, scanMs, indexedMs: values }
    console.log(sample)
    result.queries.push(sample)
  }
  fs.writeFileSync('local/short-query.json', JSON.stringify(result))
  db.exec('COMMIT')
} finally {
  library.close()
}
