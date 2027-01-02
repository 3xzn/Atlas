// Experiment only. No access to production profiles or host databases.
import { openLibrary, questionId } from './library/library.mjs'
import { sample } from './sample.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
export function project(db, center) {
  const page = db.neighborhood(center, { depth: 3, limit: 64 })
  const { libraryId, epoch, version, truncated } = page
  const id = randomUUID()
  const nodes = page.nodes.map((n, i) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    source: n.source + ' · ' + n.sourceId + ' · 修订 ' + n.revision,
    ref: { libraryId, epoch, record: n.id, revision: n.revision, hash: n.contentHash },
    x: (i % 5) * 220,
    y: Math.floor(i / 5) * 110,
  }))
  const edges = page.edges.map((e) => ({ ...e, source: e.relation }))
  const doc = {
    id,
    origin: { libraryId, epoch, version, truncated },
    nodes,
    edges,
    past: [],
    future: [],
    version: 0,
  }
  const tab = {
    id: randomUUID(),
    doc: id,
    edit: false,
    label: '问题库邻域',
    hidden: [],
    coords: {},
    sel: [],
    ox: 130,
    oy: 100,
    z: 1,
  }
  return { schema: 'wenlu-lab/1', docs: [doc], tabs: [tab], current: tab.id }
}
function example() {
  const db = openLibrary(':memory:')
  try {
    const source = '合成学术问题库 · 甲'
    const { nodes, edges } = sample(300, 'mesh')
    const rows = nodes.map((n) => ({ source, sourceId: n.id, title: n.title, body: n.body }))
    db.ingest(rows)
    db.addEdges(
      edges.map((e) => ({
        id: e.id,
        from: questionId(source, e.from),
        to: questionId(source, e.to),
        relation: '追问',
      })),
    )
    const center = db.search('知识与确信', { limit: 1 }).items[0].id
    const initial = project(db, center)
    const origin = initial.docs[0].origin
    const { nextCursor } = db.changes({ since: origin.version })
    const old = db.get(center)
    db.upsert({
      source,
      sourceId: old.sourceId,
      title: old.title,
      body: old.body + '\n本次修订补充一条合成材料。',
    })
    const changes = db.changes({ cursor: nextCursor })
    assert.equal(changes.changes.length, 1)
    assert.equal(changes.changes[0].id, center)
    const delta = {
      schema: 'wenlu-patch/1',
      libraryId: origin.libraryId,
      epoch: origin.epoch,
      base: origin.version,
      version: db.version,
      records: db.getMany([center]).items,
    }
    fs.writeFileSync('dist/lab/邻域.json', JSON.stringify(initial))
    fs.writeFileSync('dist/lab/单条更新.json', JSON.stringify(delta))
    console.log(
      'SQLite -> graph',
      initial.docs[0].nodes.length,
      initial.docs[0].edges.length,
      'delta',
      origin.version,
      db.version,
    )
  } finally {
    db.close()
  }
}
example()
