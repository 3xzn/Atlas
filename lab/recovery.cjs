const { launch, htmlURL } = require('../test-browser.cjs'),
  assert = require('node:assert/strict')
const { createOldBase, sign } = require('../tools/test-workspace-compat.cjs')
const { pathToFileURL } = require('node:url')
async function run(b) {
  const p = await b.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(htmlURL())
  const original = JSON.parse(await createOldBase(p))
  const old = await p.evaluate(async (data) => {
    const s = AtlasWorkspace.source(JSON.stringify(data), 'local-1', '合成')
    const active = { dataset: s.id, composing: true, expanded: false, layers: ['recorded'], depth: 1 }
    const camera = { cx: 0, cy: 0, scale: 1 },
      view = { focus: null, reading: false, camera }
    const layouts = {
      composition: {
        map: { camera, locations: [], pins: [], cardOffsets: [], stamps: [] },
        blocks: [],
        cards: [],
        blocked: [],
        notes: [],
        marks: [],
        threads: [],
      },
    }
    const create = () => AtlasWorkspace.create({ [s.id]: s }, layouts, active, camera, view)
    const one = await create()
    layouts.composition.notes.push({
      id: 'note-one',
      x: 0,
      y: 0,
      anchor: null,
      lost: null,
      revisions: [{ by: 'local', text: '旧笔记', at: 1000 }],
    })
    return [one, await create()]
  }, require('../test-data/dsh-v7-scale-graph-data.json'))
  for (const id of 'BC') {
    await p.goto(pathToFileURL(process.cwd() + '/dist/lab/' + id + '.html').href)
    for (const [i, text] of old.entries()) {
      assert.equal(JSON.parse(text).schema, 'atlas-workspace/' + (i + 1))
      assert.equal(
        await p.evaluate(async (text) => {
          lab.restore(await lab.legacy(text))
          return lab.t.doc.nodes.length
        }, text),
        i,
      )
    }
    for (const v of [3, 4, 5, 6, 7, 8, 9]) {
      const a = structuredClone(original)
      a.schema = 'atlas-workspace/' + v
      if (v < 7) {
        a.threads = []
        a.marks = []
      }
      if (v < 6) delete a.threads
      if (v < 5) delete a.marks
      if (v < 4) a.notes[0].revisions.length = 1
      if (v === 9) a.notes[0].collapsed = true
      const text = JSON.stringify(sign(a))
      const info = await p.evaluate(async (text) => {
        lab.restore(await lab.legacy(text))
        const s = lab.snapshot()
        lab.restore(s)
        return [lab.tabs.length, lab.t.edit, lab.t.doc.nodes.length, JSON.parse(s).legacy === text]
      }, text)
      assert.deepEqual(info, [2, true, 20, true])
    }
    await assert.rejects(
      () => p.evaluate(() => lab.legacy('{"schema":"atlas-workspace/5","researchJudgments":[]}')),
      /旧研究/,
    )
    await p.reload()
    const dialogs = await p.evaluate(async () => {
      const labels = []
      async function accept() {
        labels.push(document.querySelector('dialog[open] p').textContent)
        const modal = document.querySelector('dialog[open]')
        const closed = new Promise((resolve) => modal.addEventListener('close', resolve))
        document.getElementById('accept').click()
        await closed
      }
      const click = (id) => document.getElementById(id).click()
      const memo = (text) => {
        click('note')
        const m = document.getElementById('memo')
        m.value = text
        m.dispatchEvent(new Event('input'))
      }
      lab.t.sel = ['q0']
      memo('第一条')
      click('apply')
      memo('草稿')
      click('clone')
      click('undo')
      memo('新第一条')
      click('apply')
      lab.activate(lab.tabs[0])
      click('apply')
      await accept()
      if (lab.t.doc.nodes.find((n) => n.id === 'q0').notes[1].text !== '草稿') throw Error('draft')
      memo('需恢复')
      document.querySelector('#tabs span button:last-child').click()
      await accept()
      lab.restore(lab.snapshot())
      click('again')
      if (lab.t.draft?.text !== '需恢复') throw Error('reopen')
      click('cancel')
      await accept()
      lab.t.sel = ['q0']
      click('del')
      click('clone')
      if (lab.pos.has('q0')) throw Error('hide')
      click('show')
      if (!lab.pos.has('q0')) throw Error('recover')
      return labels
    })
    assert.ok(dialogs.some((m) => m.includes('另一标签')))

    const fs = require('node:fs'),
      initial = fs.readFileSync('dist/lab/邻域.json', 'utf8')
    const change = JSON.parse(fs.readFileSync('dist/lab/单条更新.json', 'utf8'))
    await p.evaluate(
      ({ initial, change }) => {
        const click = (id) => document.getElementById(id).click()
        for (let i = 0; i < 33; i++) {
          lab.restore(initial)
          const n = lab.t.doc.nodes[0],
            point = lab.pos.get(n.id)
          lab.t.sel = [n.id]
          click('note')
          const m = document.getElementById('memo')
          m.value = '核对'
          m.dispatchEvent(new Event('input'))
          click('apply')
          try {
            lab.mergeDelta({ ...change, libraryId: 'other' })
          } catch {}
          if (n.ref.revision !== 1) throw Error('wrong library')
          lab.mergeDelta(change)
          if (n.notes[0].ref.revision !== 1 || n.ref.revision !== 2 || lab.pos.get(n.id) !== point)
            throw Error('anchor')
          click('undo')
          if (n.ref.revision !== 2 || n.notes.length !== 0) throw Error('revision changed')
          click('redo')
          if (n.notes.length !== 1 || n.ref.revision !== 2) throw Error('replay')
          let refused = false
          try {
            lab.mergeDelta(change)
          } catch {
            refused = true
          }
          if (!refused) throw Error('stale')
        }
      },
      { initial, change },
    )
    console.log(id, 'v1–9, same-count conflict, closed drafts, hidden nodes OK')
  }
  assert.deepEqual(errors, [])
}
;(async () => {
  const b = await launch()
  try {
    await run(b)
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
