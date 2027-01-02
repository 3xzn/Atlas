// Keep a reversible, read-only envelope. No import of authority or host state.
async function legacy(text) {
  const datasets = legacyData()
  const { imports, layouts, active, view } = await AtlasWorkspace.parse(text, datasets)
  for (const s of imports) datasets[s.id] = s
  const entries = Object.entries(layouts)
  if (!layouts[active.dataset]) entries.unshift([active.dataset, { map: { locations: [] } }])
  const raw = JSON.parse(text),
    docs = [],
    views = []
  for (const [key, layout] of entries) {
    const editing = key === 'composition',
      positions = new Map(layout.map.locations)
    const allowed = editing ? new Set(layout.blocks.flatMap((b) => b.ids)) : null
    const sources = editing ? Object.values(datasets) : [datasets[key]]
    const nodes = [],
      edges = []
    for (const s of sources) {
      for (const n of s.nodes) {
        if (allowed && !allowed.has(n.id)) continue
        const i = nodes.length,
          p = positions.get(n.id) || { x: (i % 8) * 220, y: Math.floor(i / 8) * 105 }
        const ref = { snapshot: raw.checksum, dataset: s.id, record: n.recordId ?? n.id }
        nodes.push({
          id: n.id,
          title: n.title || n.id,
          body: n.text || '',
          x: p.x,
          y: p.y,
          source: '旧档 · ' + ref.record,
          ref,
        })
      }
      for (const edge of s.edges)
        if (!allowed || (allowed.has(edge.from) && allowed.has(edge.to)))
          edges.push({ id: 'relation:' + edges.length, from: edge.from, to: edge.to, source: edge.role || '旧档' })
    }
    for (const note of layout.notes || []) {
      const p = positions.get(note.anchor) || { x: 0, y: 0 }
      nodes.push({
        id: 'old:' + note.id,
        title: '便签 · ' + note.revisions.at(-1).text,
        body: note.revisions.map((r) => r.text).join('\n'),
        source: '旧档便签',
        x: p.x + note.x,
        y: p.y + note.y,
        anchor: note.anchor,
      })
    }
    for (const e of layout.threads || [])
      if (e.from && e.to) edges.push({ id: 'old:' + e.id, from: e.from, to: e.to, source: '旧档' })
    const current = editing ? active.composing : !active.composing && key === active.dataset
    const camera = (current ? view.camera : layout.map.camera) || { cx: 0, cy: 0, scale: 1 }
    const id = uid(),
      focus = (current && view.focus) || null
    docs.push({ id, version: 0, dirty: false, past: [], future: [], nodes, edges, marks: layout.marks || [] })
    views.push({
      id: uid(),
      doc: id,
      edit: editing,
      label: editing ? '旧档 · 自由编辑' : '旧档 · ' + key,
      sel: focus ? [focus] : [],
      read: current && view.reading ? focus : null,
      z: camera.scale,
      ox: map.clientWidth / 2 - camera.cx * camera.scale,
      oy: map.clientHeight / 2 - camera.cy * camera.scale,
      hidden: [],
      coords: {},
      current,
    })
  }
  if (!views.length) throw Error('旧档无可用视图')
  return JSON.stringify({
    schema: 'wenlu-lab/1',
    legacy: text,
    docs,
    tabs: views,
    current: (views.find((v) => v.current) || views[0]).id,
  })
}
