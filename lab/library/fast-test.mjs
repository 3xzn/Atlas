import { openLibrary } from './library.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-pairs-'))
const file = path.join(folder, 'test.db')
const lib = openLibrary(file)
try {
  lib.ingest(
    Array.from({ length: 160 }, (_, i) => ({
      source: '合成',
      sourceId: String(i),
      title: i % 2 ? '稀缺' : '问题',
      body: ['稀，缺', '稀缺', '不含', '稀 缺'][i % 4],
    })),
  )
  const fast = openLibrary(file, { readOnly: true, fastRead: true })
  try {
    for (const query of ['稀缺', '合成', '查无', '缺', '_', '问题', '稀，缺']) {
      let cursor
      do {
        const baseline = lib.search(query, { limit: 7, cursor })
        const page = fast.search(query, { limit: 7, cursor })
        assert.deepEqual(page.items, baseline.items)
        assert.deepEqual(page.page, baseline.page)
        assert.equal(page.nextCursor, baseline.nextCursor)
        cursor = page.nextCursor
      } while (cursor)
    }
    console.log('PASS complete ordered pages, punctuation gaps, unmatched, fallback')
  } finally {
    fast.close()
  }
} finally {
  lib.close()
  fs.rmSync(folder, { recursive: true, force: true })
}
if (process.argv[2]) {
  const dbPath = path.resolve(process.argv[2])
  assert.equal(path.basename(dbPath), 'library-1000000.db')
  assert.match(path.basename(path.dirname(dbPath)), /^atlas-library-test-/)
  const db = openLibrary(dbPath, { readOnly: true, fastRead: true })
  try {
    const samples = []
    for (const q of ['稀缺', '论证', '查无']) {
      const times = []
      let result
      for (let i = 0; i < 6; i++) {
        const start = performance.now()
        result = db.search(q, { limit: 17 })
        times.push(performance.now() - start)
      }
      assert.equal(result.engine, 'fts5-filter-like')
      if (q === '稀缺') {
        const earlier = JSON.parse(fs.readFileSync('local/read-probe.json', 'utf8'))[0]
        assert.deepEqual(
          result.items.map((x) => x.id),
          earlier.short.ids,
        )
        assert.equal(result.page.total, earlier.short.matched)
      }
      samples.push({ q, total: result.page.total, times })
    }
    fs.writeFileSync('local/fast.json', JSON.stringify(samples))
    console.log(samples)
  } finally {
    db.close()
  }
}
