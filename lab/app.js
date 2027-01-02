const $ = (id) => document.getElementById(id),
  uid = () => crypto.randomUUID(),
  copy = structuredClone
const map = $('map'),
  main = map.parentElement,
  now = () => performance.now()
let view = surface($('gpu'), map, false),
  tabs = [],
  closed = [],
  t,
  d,
  pos,
  index,
  gesture,
  worker,
  busy = false,
  stamp = 0,
  active = false
const metrics = { gpuReady: null, frames: [], kernel: [], copy: [], trips: [], engine: '启动中', init: 0 }
let hidden = new Set()
const visible = (id) => !hidden.has(id),
  msg = (s) => ($('status').textContent = s)
const node = (id) => index.get(id),
  sel = () => node(t.sel[0]),
  pt = (x, y) => ({ x: (x - t.ox) / t.z, y: (y - t.oy) / t.z })
function refresh() {
  stamp++
  gesture = null
  hidden = new Set(t.hidden)
  index = new Map(d.nodes.map((n) => [n.id, n]))
  pos = new Map()
  for (const n of d.nodes)
    if (visible(n.id)) {
      const [x, y] = t.coords[n.id] || [n.x, n.y]
      pos.set(n.id, { x, y })
    }
  t.sel = t.sel.filter((id) => pos.has(id))
  if (t.draft) t.read = t.draft.id
  else if (!pos.has(t.read)) t.read = null
}
function draw() {
  if (!t) return
  const ctx = view.draw(d.nodes, d.edges, pos, visible, t.sel, t.z, t.ox, t.oy)
  for (const mark of d.marks || []) {
    const anchor = mark.anchor ? pos.get(mark.anchor) : { x: 0, y: 0 }
    if (anchor) paint(ctx, mark.revisions.at(-1), anchor)
  }
  if (gesture?.drag) {
    if (gesture.mark) paint(ctx, gesture.mark, { x: 0, y: 0 })
    const { x, y, X, Y, kind } = gesture
    ctx.strokeStyle = kind === 'cut' ? '#cd4545' : '#275aba'
    ctx.lineWidth = 2 / t.z
    ctx.setLineDash([6 / t.z, 4 / t.z])
    if (kind === 'box') ctx.strokeRect(x, y, X - x, Y - y)
    else if (['cut', 'edge'].includes(kind)) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(X, Y)
      ctx.stroke()
      if (kind === 'cut')
        for (const id of hits(gesture)) {
          const p = pos.get(id)
          if (p) ctx.strokeRect(p.x - 86, p.y - 30, 172, 60)
        }
    }
  }
  $('counts').textContent = pos.size + ' 节点 · ' + d.edges.length + ' 关系'
  $('zoom').textContent = Math.round(100 * t.z) + '%'
}
function paint(ctx, r, origin) {
  ctx.save()
  ctx.translate(origin.x + r.x, origin.y + r.y)
  ctx.fillStyle = ctx.strokeStyle = { mint: '#159477', rose: '#cb4868', amber: '#ffba29', blue: '#286ada' }[
    r.color
  ]
  ctx.lineWidth = 2.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (r.kind === 'highlight') {
    ctx.globalAlpha = 0.32
    ctx.fillRect(0, 0, r.w, r.h)
  } else {
    ctx.beginPath()
    if (r.kind === 'pen') for (const [x, y] of r.points) ctx.lineTo(x * r.w, y * r.h)
    else ctx.ellipse(r.w / 2, r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}
function storePos() {
  for (const [id, p] of pos) t.coords[id] = [p.x, p.y]
}
function stop() {
  if (t?.motion) {
    storePos()
    t.motion = false
  }
  stamp++
  $('motion').classList.remove('on')
}
function tick() {
  if (!t?.motion || busy || !worker || gesture || document.hidden) return
  const list = [...pos.keys()],
    ids = new Map(list.map((id, i) => [id, i]))
  const buf = new Float64Array(2 * (list.length + d.edges.length))
  let at = 0,
    m = 0
  for (const p of pos.values()) {
    buf[at++] = p.x
    buf[at++] = p.y
  }
  for (const e of d.edges)
    if (visible(e.id) && ids.has(e.from) && ids.has(e.to)) {
      buf[at++] = ids.get(e.from)
      buf[at++] = ids.get(e.to)
      m++
    }
  busy = true
  const key = [t.id, d.id, d.version, stamp, now()]
  worker.postMessage({ buf, n: list.length, m, key }, [buf.buffer])
}
function run() {
  const update = () => {
    $('runtime').textContent = metrics.engine + ' · ' + (view.g ? 'WebGL2' : 'Canvas 兼容')
  }
  try {
    const url = URL.createObjectURL(new Blob([program], { type: 'text/javascript' }))
    worker = new Worker(url)
    URL.revokeObjectURL(url)
    worker.onmessage = ({ data: r }) => {
      if (r.engine) {
        Object.assign(metrics, r)
        update()
        return
      }
      busy = false
      const [tab, doc, v, s, time] = r.key
      if (t?.id === tab && d.id === doc && d.version === v && s === stamp && t.motion) {
        let i = 0
        for (const p of pos.values()) {
          p.x = r.buf[i++]
          p.y = r.buf[i++]
        }
        draw()
        if (active) {
          metrics.kernel.push(r.compute)
          metrics.copy.push(r.copy)
          metrics.trips.push(now() - time)
          metrics.frames.push(now())
        }
      }
      requestAnimationFrame(tick)
    }
    worker.onerror = () => {
      stop()
      worker = null
      metrics.engine = '静态兼容'
      update()
    }
  } catch {
    metrics.engine = '静态兼容'
    update()
  }
  update()
}
$('gpu').addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  stop()
  view = surface($('gpu'), map, false)
  draw()
  msg('图形上下文丢失，暂用兼容绘制')
})
$('gpu').addEventListener('webglcontextrestored', () => {
  view = surface($('gpu'), map)
  draw()
  msg('图形已恢复')
})
document.onvisibilitychange = () => {
  if (!document.hidden) tick()
}
function bar() {
  for (const kind of ['pen', 'circle', 'highlight']) $(kind).classList.toggle('on', t?.tool === kind)
  $('list').replaceChildren()
  $('tabs').replaceChildren()
  for (const q of tabs) {
    const tag = document.createElement('span'),
      button = document.createElement('button'),
      x = document.createElement('button')
    tag.className = q === t ? 'on' : ''
    button.textContent =
      q.label + (q.edit ? ' · 编辑' : ' · 浏览') + (q.doc.dirty || q.draft || q.entry ? ' *' : '')
    button.onclick = () => activate(q)
    x.textContent = '×'
    x.title = '关闭标签'
    x.onclick = () => closeTab(q)
    tag.append(button, x)
    $('tabs').append(tag)
    const option = buttonText('option', button.textContent)
    option.value = q.id
    option.selected = q === t
    $('list').append(option)
  }
  $('tabs').querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  $('mode').textContent = t?.edit ? '自由编辑' : '浏览'
  $('mode').title = '切换浏览与自由编辑'
}
function edit() {
  if (!t.edit) {
    t.edit = true
    bar()
  }
  stop()
}
function remember() {
  if (!t) return
  abort()
  stop()
  t.scroll = $('reader').scrollTop
  t.inner = $('reading').scrollTop
  t.search = $('search').value
  t.caret = [$('memo').selectionStart, $('memo').selectionEnd]
}
let composing = false,
  deferred = null
document.addEventListener('compositionstart', () => {
  composing = true
})
document.addEventListener('compositionend', () => {
  composing = false
  setTimeout(() => {
    if (deferred && tabs.includes(deferred)) activate(deferred)
    deferred = null
  })
})
function activate(q) {
  if (composing) {
    deferred = q
    return
  }
  if (!q || q === t) return
  remember()
  t = q
  d = t.doc
  refresh()
  bar()
  draw()
  reader()
  showEntry()
  $('search').value = t.search || ''
  $('reader').scrollTop = t.scroll || 0
  $('reading').scrollTop = t.inner || 0
  if (t.draft) {
    $('memo').focus({ preventScroll: true })
    $('memo').setSelectionRange(...(t.caret || [0, 0]))
  }
  msg('双击建点 · 右拖连线 · 仅本地草稿')
}
function create(n, shape = 'tree') {
  const data = n ? sample(n, shape) : { nodes: [], edges: [] }
  const doc = { ...data, id: uid(), version: 0, past: [], future: [], dirty: false }
  const q = {
    doc,
    id: uid(),
    label: (n ? '问题库 ' + n : '未命名') + ' · ' + (tabs.length + 1),
    edit: !n,
    coords: Object.create(null),
    hidden: [],
    sel: [],
    z: 1,
    ox: map.clientWidth / 2,
    oy: map.clientHeight / 2,
  }
  tabs.push(q)
  $('choose').close()
  activate(q)
  if (n) {
    const p = data.nodes[0]
    t.ox -= p.x
    t.oy -= p.y
    if (n === 18) fit()
    draw()
  }
}
function ask(message, info = false) {
  const modal = document.createElement('dialog')
  const accept = buttonText('button', info ? '知道了' : '继续'),
    cancel = buttonText('button', '取消')
  accept.className = 'primary'
  accept.id = 'accept'
  modal.append(buttonText('p', message))
  if (!info) modal.append(cancel)
  modal.append(accept)
  document.body.append(modal)
  return new Promise((resolve) => {
    modal.onclose = () => {
      modal.remove()
      resolve(modal.returnValue === 'yes')
    }
    accept.onclick = () => modal.close('yes')
    cancel.onclick = () => modal.close()
    modal.showModal()
  })
}
async function closeTab(q) {
  if (composing) return msg('请先完成中文组词')
  if (
    (q.draft || q.entry || (q.doc.dirty && !tabs.some((x) => x !== q && x.doc === q.doc))) &&
    !(await ask('未另存的内容仅在本次会话中保留，可点重开找回。继续关闭？'))
  )
    return
  const i = tabs.indexOf(q)
  closed.push(q)
  tabs.splice(i, 1)
  if (closed.length > 20) {
    const oldest = closed.findIndex(
      (x) =>
        !x.entry &&
        !x.draft &&
        (!x.doc.dirty || tabs.some((y) => y.doc === x.doc) || closed.some((y) => y !== x && y.doc === x.doc)),
    )
    if (oldest >= 0) closed.splice(oldest, 1)
  }
  if (q === t && tabs.length) activate(tabs[Math.min(i, tabs.length - 1)])
  else if (!tabs.length) {
    remember()
    t = d = null
    $('reader').hidden = $('entry').hidden = true
    $('choose').showModal()
  }
  bar()
}
$('choose').oncancel = (e) => {
  if (!t) e.preventDefault()
}
const reopen = buttonText('button', '重新打开上个标签')
$('choose').append(reopen)
reopen.onclick = () => {
  if (closed.length) {
    $('choose').close()
    $('again').click()
  }
}
$('dismiss').onclick = () => {
  if (t) $('choose').close()
}
$('list').onchange = (e) => activate(tabs.find((q) => q.id === e.target.value))
$('add').onclick = () => $('choose').showModal()
$('blank').onclick = () => create(0)
$('browse').onclick = () => create(+$('size').value, $('shape').value)
$('again').onclick = () => {
  if (closed.length) {
    const q = closed.pop()
    tabs.push(q)
    activate(q)
  }
}
$('clone').onclick = () => {
  remember()
  const q = {
    ...copy({ ...t, doc: null }),
    id: uid(),
    doc: d,
    label: t.label + ' 副本视图',
    draft: null,
    entry: null,
  }
  tabs.push(q)
  activate(q)
}
$('mode').onclick = () => {
  t.edit = !t.edit
  t.tool = null
  t.link = null
  bar()
}
for (const kind of ['pen', 'circle', 'highlight'])
  $(kind).onclick = () => {
    edit()
    t.tool = t.tool === kind ? null : kind
    bar()
    msg(t.tool ? '拖动绘制 · Esc 返回选择' : '选择工具')
  }
$('motion').onclick = () => {
  if (!worker) return msg('计算线程不可用')
  if (t.motion) return stop()
  t.motion = true
  $('motion').classList.add('on')
  tick()
}
function fit() {
  if (!pos.size) return
  const pts = [...pos.values()],
    xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y)
  const l = Math.min(...xs),
    r = Math.max(...xs),
    u = Math.min(...ys),
    b = Math.max(...ys)
  t.z = Math.min(1, map.clientWidth / (r - l + 240), map.clientHeight / (b - u + 120))
  t.ox = (map.clientWidth - (r + l) * t.z) / 2
  t.oy = (map.clientHeight - (b + u) * t.z) / 2
  draw()
}
$('fit').onclick = fit
$('show').onclick = () => {
  t.hidden = []
  refresh()
  draw()
  bar()
}
function zoom(z, x = map.clientWidth / 2, y = map.clientHeight / 2) {
  const p = pt(x, y)
  t.z = Math.min(4, Math.max(0.001, z))
  t.ox = x - p.x * t.z
  t.oy = y - p.y * t.z
  draw()
}
$('minus').onclick = () => zoom(t.z / 1.2)
$('plus').onclick = () => zoom(t.z * 1.2)
$('zoom').onclick = () => zoom(1)
map.onwheel = (e) => {
  e.preventDefault()
  zoom(t.z * (e.deltaY > 0 ? 0.9 : 1 / 0.9), e.offsetX, e.offsetY)
}
$('search').onkeydown = (e) => {
  if (e.isComposing || e.key !== 'Enter') return
  const list = d.nodes.filter((n) => pos.has(n.id) && (n.title + n.body).includes(e.target.value))
  if (!list.length) return msg('本图未找到')
  const id = list[(list.findIndex((n) => n.id === t.sel[0]) + 1) % list.length].id,
    p = pos.get(id)
  t.z = 1
  t.ox = map.clientWidth * 0.4 - p.x
  t.oy = map.clientHeight / 2 - p.y
  select(id)
}
function buttonText(tag, value) {
  const el = document.createElement(tag)
  el.textContent = value
  return el
}
function reader() {
  const n = node(t.read)
  $('reader').hidden = !n && !t.draft
  $('title').textContent = n?.title || '目标已移除 · 请保留草稿'
  $('source').textContent = n?.source || '个人文档'
  $('reading').textContent = n?.body || ''
  $('notes').replaceChildren(
    ...(n?.notes || []).map((a) =>
      buttonText(
        'blockquote',
        a.type +
          (a.ref && a.ref.revision !== n.ref?.revision ? ' · 旧版待核' : '') +
          '　' +
          a.quote +
          '\n' +
          a.text,
      ),
    ),
  )
  $('editor').hidden = !t.draft
  $('quote').textContent = t.draft?.quote || ''
  $('quote').hidden = !$('quote').textContent
  $('memo').value = t.draft?.text || ''
}
function select(id) {
  if (t.draft && id !== t.draft.id) return msg('请先保存或取消当前笔记')
  t.sel = id ? [id] : []
  t.read = id
  reader()
  draw()
}
$('readerClose').onclick = () => {
  if (!t.draft) select(null)
  else msg('请先保存或取消笔记')
}
function annotate(type) {
  const n = node(t.read) || sel()
  if (!n || t.draft) return
  edit()
  const selection = getSelection(),
    quote = $('reading').contains(selection.anchorNode) ? selection.toString() : ''
  t.read = n.id
  t.draft = {
    type,
    id: n.id,
    source: n.source,
    base: n.notes?.at(-1)?.key || null,
    ref: n.ref ? copy(n.ref) : null,
    excerpt: n.body,
    quote,
    offset: quote ? selection.getRangeAt(0).startOffset : 0,
    text: '',
  }
  $('reader').hidden = false
  $('editor').hidden = false
  $('memo').value = ''
  $('quote').textContent = quote
  $('quote').hidden = !quote
  if (type === '修订草稿')
    $('memo').value = t.draft.text = n.notes?.findLast((r) => r.type === type)?.text || n.body || n.title
  $('memo').focus({ preventScroll: true })
  bar()
}
$('annotate').onclick = () => annotate('批注')
$('revise').onclick = () => annotate('修订草稿')
$('memo').oninput = (e) => {
  if (t.draft) {
    edit()
    t.draft.text = e.target.value
  }
}
$('cancel').onclick = async () => {
  if (t.draft?.text && !(await ask('放弃这份草稿？'))) return
  t.draft = null
  reader()
  bar()
}
$('apply').onclick = async () => {
  const a = t.draft,
    n = node(a.id)
  if (!a.text.trim()) return msg('请先输入正文')
  if (!n) {
    if (!(await ask('目标已被移除。保留为独立笔记？'))) return
    if (d.nodes.length >= 10000) return msg('请先腾出节点空间')
    t.draft = null
    return commit({
      add: [
        {
          id: uid(),
          title: '独立笔记',
          body: a.text,
          source: '',
          notes: [{ ...a, key: uid() }],
          ...pt(map.clientWidth / 2, map.clientHeight / 2),
        },
      ],
    })
  }
  if ((n.notes?.at(-1)?.key || null) !== a.base && !(await ask('另一标签已更新。保留原修改并追加这条？'))) return
  const note = { ...a, key: uid() }
  t.draft = null
  commit({ note })
}

function patch(a, back = false) {
  stop()
  if (a.note) {
    const target = node(a.note.id)
    target.notes = back
      ? target.notes.filter((note) => note.key !== a.note.key)
      : [...(target.notes || []), a.note]
  }
  for (const [key, u, v] of [
    ['nodes', 'remove', 'add'],
    ['edges', 'drop', 'links'],
  ]) {
    if (!a[u]?.length && !a[v]?.length) continue
    const del = new Set((a[back ? v : u] || []).map((o) => o.id)),
      added = a[back ? u : v] || []
    const kept = d[key].filter((o) => !del.has(o.id))
    if (back && a.order) {
      const slots = new Map(added.map((o, i) => [a.order[key][i], o]))
      let j = 0
      d[key] = Array.from({ length: kept.length + added.length }, (_, i) => slots.get(i) || kept[j++])
    } else d[key] = kept.concat(added)
  }
  if (a.mark) d.marks = back ? d.marks.filter((m) => m.id !== a.mark.id) : [...(d.marks || []), a.mark]
  const q = [...tabs, ...closed].find((q) => q.id === a.tab)
  if (q && a.move) q.coords[a.move.id] = back ? a.move.before : a.move.after
  if (q && a.hide)
    q.hidden = back ? q.hidden.filter((id) => !a.hide.includes(id)) : [...new Set(q.hidden.concat(a.hide))]
  d.version++
  d.dirty = true
  if (!a.note && !a.mark) refresh()
  draw()
  bar()
  reader()
}
function commit(a) {
  if (
    d.nodes.length + (a.add?.length || 0) - (a.remove?.length || 0) > 10000 ||
    d.edges.length + (a.links?.length || 0) > 22000
  )
    return msg('已达实验上限')
  if (a.mark && d.marks?.length >= 200) return msg('已到单文档 200 处标记上限')
  edit()
  Object.assign(a, { tab: t.id, id: uid(), base: d.version })
  a.order = {}
  for (const [field, list] of [
    ['nodes', a.remove],
    ['edges', a.drop],
  ]) {
    if (!list?.length) continue
    const slots = new Map(d[field].map((v, i) => [v.id, i]))
    a.order[field] = (list || []).map((v) => slots.get(v.id))
  }
  patch(a)
  d.past.push(a)
  d.future = []
  msg('已修改当前文档 · 可撤销')
}
async function undo(back) {
  const [src, dst] = back ? [d.past, d.future] : [d.future, d.past]
  if (!src.length) return
  const a = src.at(-1)
  if (
    (a.move || a.hide?.length) &&
    a.tab !== t.id &&
    tabs.some((x) => x.id === a.tab) &&
    !(await ask('该操作涉及另一个视图。继续？'))
  )
    return
  src.pop()
  patch(a, back)
  dst.push(a)
  msg((back ? '撤销' : '重做') + ' · ' + (a.add?.[0]?.title || a.remove?.[0]?.title || '图谱操作'))
}
$('undo').onclick = () => undo(true)
$('redo').onclick = () => undo(false)
function showEntry() {
  const a = t.entry
  $('entry').hidden = !a
  if (!a) return
  $('entry').style.left = Math.max(0, Math.min(map.clientWidth - 212, a.x * t.z + t.ox - 105)) + 'px'
  $('entry').style.top = Math.max(0, Math.min(map.clientHeight - 50, a.y * t.z + t.oy - 24)) + 'px'
  $('name').value = a.text
  $('name').focus()
}
function begin(p, from = []) {
  if (t.entry || t.draft) return msg('请先完成当前输入')
  edit()
  t.entry = { ...p, text: '', from }
  showEntry()
  bar()
}
$('name').oninput = (e) => {
  if (t.entry) {
    edit()
    t.entry.text = e.target.value
  }
}
$('name').onkeydown = (e) => {
  if (e.isComposing) return
  if (e.key === 'Escape') {
    t.entry = null
    showEntry()
    bar()
    return
  }
  if (e.key !== 'Enter' || !t.entry.text.trim()) return
  const { x, y, text, from } = t.entry,
    id = uid()
  if (from.some((f) => !node(f))) return msg('起点已移除')
  if (d.nodes.length >= 10000 || d.edges.length + from.length > 22000) return msg('请缩小实验规模')
  t.entry = null
  showEntry()
  commit({
    add: [{ id, title: text, body: '', source: '', x, y }],
    links: from.map((f) => ({ id: uid(), from: f, to: id })),
  })
  t.sel = [id]
  draw()
  map.focus()
}
$('create').onclick = () => begin(pt(map.clientWidth / 2, map.clientHeight / 2))
$('note').onclick = () => {
  if (!sel()) return $('create').click()
  if (!t.read) select(sel().id)
  annotate('笔记')
}
function connect(ids, to) {
  const links = ids
    .filter((f) => f !== to && node(f) && !d.edges.some((e) => e.from === f && e.to === to))
    .map((from) => ({ id: uid(), from, to }))
  if (links.length) commit({ links })
  else msg('已存在该关系或目标重合')
}
$('link').onclick = () => {
  if (!t.sel.length) return msg('请先选中起点')
  edit()
  t.link = t.sel.slice()
  msg('点击目标节点，Esc 取消')
}
async function remove(ids) {
  if (!ids.length) return
  if (t.draft) return msg('请先保存或取消笔记')
  const set = new Set(ids),
    remove = d.nodes.filter((n) => set.has(n.id) && !n.source),
    gone = new Set(remove.map((n) => n.id))
  const drop = d.edges.filter((e) => gone.has(e.from) || gone.has(e.to) || (set.has(e.id) && !e.source))
  const hide = [...ids].filter((id) => !gone.has(id) && !drop.some((e) => e.id === id))
  if (
    hide.length &&
    remove.length &&
    !(await ask('仅隐藏 ' + hide.length + ' 项，删除 ' + remove.length + ' 个草稿节点？'))
  )
    return
  commit({ remove, drop, hide })
}
$('del').onclick = () => remove(t.sel)
function hit(x, y) {
  let id
  for (const [k, p] of pos) if (Math.abs(x - p.x) <= 86 && Math.abs(y - p.y) <= 30) id = k
  return id
}
function hits({ x, y, X, Y, kind }) {
  const out = []
  const side = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)
  const A = { x, y },
    B = { x: X, y: Y }
  const crosses = (a, b) =>
    Math.max(a.x, b.x) >= Math.min(x, X) &&
    Math.min(a.x, b.x) <= Math.max(x, X) &&
    Math.max(a.y, b.y) >= Math.min(y, Y) &&
    Math.min(a.y, b.y) <= Math.max(y, Y) &&
    side(A, B, a) * side(A, B, b) <= 0 &&
    side(a, b, A) * side(a, b, B) <= 0
  for (const [id, p] of pos) {
    if (kind === 'box') {
      if ((p.x - x) * (p.x - X) <= 0 && (p.y - y) * (p.y - Y) <= 0) out.push(id)
      continue
    }
    const a = { x: p.x - 86, y: p.y - 30 },
      b = { x: p.x + 86, y: p.y + 30 },
      c = { x: a.x, y: b.y },
      f = { x: b.x, y: a.y }
    if (crosses(a, c) || crosses(c, b) || crosses(b, f) || crosses(f, a)) out.push(id)
  }
  if (kind === 'cut')
    for (const e of d.edges)
      if (visible(e.id) && pos.has(e.from) && pos.has(e.to) && crosses(pos.get(e.from), pos.get(e.to)))
        out.push(e.id)
  return out
}
function abort() {
  if (gesture) {
    if (gesture.kind === 'move') Object.assign(pos.get(gesture.id), gesture.old)
    gesture = null
    draw()
  }
  if (t) t.link = null
}
map.oncontextmenu = (e) => {
  if (!e.shiftKey) e.preventDefault()
}
map.onpointerdown = (e) => {
  if ((e.shiftKey && e.button === 2) || gesture) return
  const { x, y } = pt(e.offsetX, e.offsetY),
    id = hit(x, y)
  map.setPointerCapture(e.pointerId)
  gesture = {
    x,
    y,
    id,
    old: { ...pos.get(id) },
    kind: e.button === 2 ? (id ? 'edge' : 'cut') : id ? 'move' : e.shiftKey ? 'box' : 'pan',
    sx: e.offsetX,
    sy: e.offsetY,
    ox: t.ox,
    oy: t.oy,
  }
  if (t.tool && e.button === 0) Object.assign(gesture, { kind: t.tool, line: [[x, y]] })
  stamp++
}
map.onpointermove = (e) => {
  const a = gesture
  if (!a) return
  const dx = e.offsetX - a.sx,
    dy = e.offsetY - a.sy
  if (!a.drag && Math.hypot(dx, dy) < 5) return
  if (!a.drag && !['pan', 'box'].includes(a.kind)) edit()
  a.drag = true
  a.X = a.x + dx / t.z
  a.Y = a.y + dy / t.z
  if (a.line) {
    if (a.line.length < 512) a.line.push([a.X, a.Y])
    const xs = a.line.map((q) => q[0]),
      ys = a.line.map((q) => q[1])
    const x = Math.min(...xs),
      y = Math.min(...ys),
      w = Math.max(0.1, Math.max(...xs) - x),
      h = Math.max(0.1, Math.max(...ys) - y)
    a.mark = {
      at: Date.now(),
      by: 'local',
      kind: a.kind,
      color: a.kind === 'highlight' ? 'amber' : 'blue',
      x,
      y,
      w,
      h,
    }
    if (a.kind === 'pen') a.mark.points = a.line.map(([u, v]) => [(u - x) / w, (v - y) / h])
  }
  if (a.kind === 'pan') {
    t.ox = a.ox + dx
    t.oy = a.oy + dy
  }
  if (a.kind === 'move') pos.set(a.id, { x: a.old.x + dx / t.z, y: a.old.y + dy / t.z })
  draw()
}
map.onpointerup = (e) => {
  const a = gesture
  if (!a) return
  gesture = null
  if (a.drag) {
    if (a.mark) commit({ mark: { id: 'mark-' + uid(), anchor: null, lost: null, revisions: [a.mark] } })
    if (a.kind === 'move') {
      const p = pos.get(a.id)
      commit({ move: { id: a.id, before: [a.old.x, a.old.y], after: [p.x, p.y] } })
    }
    if (a.kind === 'edge') {
      const target = hit(a.X, a.Y)
      if (target) connect([a.id], target)
      else begin({ x: a.X, y: a.Y }, [a.id])
    }
    if (a.kind === 'box') t.sel = hits(a)
    if (a.kind === 'cut') remove(hits(a))
  } else if (a.id && t.link) {
    connect(t.link, a.id)
    t.link = null
  } else if (a.id && e.button === 2 && t.sel.length && !t.sel.includes(a.id)) connect(t.sel, a.id)
  else if (a.id && (e.ctrlKey || e.shiftKey))
    t.sel = t.sel.includes(a.id) ? t.sel.filter((k) => k !== a.id) : [...t.sel, a.id]
  else if (!t.draft) select(a.id)
  draw()
  tick()
}
map.ondblclick = (e) => {
  if (t.tool || t.draft) return
  const p = pt(e.offsetX, e.offsetY)
  if (!hit(p.x, p.y)) begin(p)
}
map.onpointercancel = abort
window.onblur = abort
document.onkeydown = (e) => {
  if (e.isComposing || e.target.matches('input,textarea,select') || document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') {
    abort()
    t.tool = null
    bar()
  }
  if (e.key === 'Delete') remove(t.sel)
  if (e.ctrlKey && e.key === 'z') {
    e.preventDefault()
    undo(!e.shiftKey)
  }
}
$('help').onclick = () =>
  ask(
    '双击空白建点，滚轮缩放，拖空白平移。Shift 框选，Ctrl 多选。右拖节点连线或在空白落点新建；从空白右拖划除，正式资料仅隐藏。Esc 取消。点击卡片正文可选段注释。分视图共享内容，视角独立。关闭面板前请另存。',
    true,
  )
let original = null
function snapshot() {
  remember()
  const recovery = closed.filter((q) => q.draft || q.entry || (q.doc.dirty && !tabs.some((v) => v.doc === q.doc)))
  const docs = [...new Set([...tabs, ...recovery].map((q) => q.doc))]
  return JSON.stringify({
    schema: 'wenlu-lab/1',
    legacy: original,
    docs,
    closed: recovery.map((q) => ({ ...q, doc: q.doc.id })),
    tabs: tabs.map((q) => ({ ...q, doc: q.doc.id })),
    current: t.id,
  })
}
function restore(text) {
  const a = JSON.parse(text),
    ok = (x) => {
      if (!x) throw Error('无效的实验文档')
    }
  ok(a.schema === 'wenlu-lab/1' && Array.isArray(a.docs) && Array.isArray(a.tabs) && a.tabs.length)
  ok(
    new Set(a.docs.map((b) => b.id)).size === a.docs.length &&
      new Set([...a.tabs, ...(a.closed || [])].map((q) => q.id)).size === a.tabs.length + (a.closed?.length || 0),
  )
  for (const b of a.docs) {
    ok(b.nodes.length <= 10000 && b.edges.length <= 22000 && Array.isArray(b.past) && Array.isArray(b.future))
    const ids = new Set(b.nodes.map((n) => n.id))
    ok(
      ids.size === b.nodes.length &&
        b.nodes.every(
          (n) =>
            typeof n.id === 'string' &&
            typeof n.title === 'string' &&
            Number.isFinite(n.x) &&
            Number.isFinite(n.y) &&
            (!n.notes || Array.isArray(n.notes)),
        ) &&
        b.edges.every((e) => ids.has(e.from) && ids.has(e.to)),
    )
    if (b.marks) AtlasMarks.validate(b.marks, ids, true, true)
    b.dirty = false
  }
  for (const q of [...a.tabs, ...(a.closed || [])]) {
    q.doc = a.docs.find((b) => b.id === q.doc)
    ok(
      q.doc &&
        Array.isArray(q.sel) &&
        Array.isArray(q.hidden) &&
        q.coords &&
        q.z > 0 &&
        Number.isFinite(q.ox + q.oy + q.z),
    )
    ok(Object.values(q.coords).every((v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite)))
    q.coords = Object.assign(Object.create(null), q.coords)
    q.motion = false
  }
  const q = a.tabs.find((q) => q.id === a.current)
  ok(q)
  remember()
  closed = a.closed || []
  tabs = a.tabs
  t = null
  original = a.legacy || null
  activate(q)
  if (original) msg('旧档投影 · 原始批注与署名保留在另存文件中')
}
$('save').onclick = async () => {
  const text = snapshot()
  if (new TextEncoder().encode(text).length > 24 * 1024 * 1024) return msg('超过 24 MiB，未另存。请保留当前页面')
  if (JSON.parse(text).closed.length && !(await ask('文件还会包含已关闭标签中的未保存文档或草稿。继续另存？')))
    return
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })),
    a = document.createElement('a')
  a.href = url
  a.download = '问路-实验文档.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  msg('已请求下载 · 请核对文件，含所有打开标签')
}
function mergeDelta(change) {
  const o = d.origin
  if (
    !o ||
    o.libraryId !== change.libraryId ||
    o.epoch !== change.epoch ||
    change.base !== o.version ||
    !Number.isSafeInteger(change.version) ||
    change.version <= o.version ||
    !Array.isArray(change.records) ||
    change.records.length !== 1 ||
    change.version !== o.version + 1
  )
    throw Error('来源或基准版本不匹配，请重新获取')
  const r = change.records[0],
    n = node(r.id)
  if (
    !n?.ref ||
    n.ref.libraryId !== o.libraryId ||
    n.ref.epoch !== o.epoch ||
    n.ref.record !== r.id ||
    n.ref.revision + 1 !== r.revision ||
    ![r.body, r.title, r.source, r.sourceId, r.contentHash].every((x) => typeof x === 'string')
  )
    throw Error('目标缺失或修订不连续')
  stop()
  n.ref = { ...n.ref, revision: r.revision, hash: r.contentHash }
  Object.assign(n, {
    title: r.title,
    body: r.body,
    source: r.source + ' · ' + r.sourceId + ' · 修订 ' + r.revision,
  })
  o.version = change.version
  d.version++
  d.dirty = true
  draw()
  bar()
  if (t.read === n.id && !t.draft) reader()
  msg('已更新 1 条来源 · 旧版选段保留待核')
}
$('open').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  const f = e.target.files[0]
  e.target.value = ''
  if (!f) return
  try {
    if (f.size > 24 * 1024 * 1024) throw Error('文件过大')
    const text = await f.text()
    const data = JSON.parse(text)
    if (data.schema === 'wenlu-patch/1') return mergeDelta(data)
    const next = AtlasWorkspace.accepts(data.schema) ? await legacy(text) : text
    if (await ask('替换当前会话？未另存内容将丢失。')) restore(next)
  } catch (err) {
    msg(err.message)
  }
}
new ResizeObserver(draw).observe(main)
run()
create(18)
// Present a full interactive Canvas frame while a detached context warms.
// Retain the current camera, draft and geometry when the GPU takes over.
async function promote() {
  const raf = () => new Promise(requestAnimationFrame)
  await raf()
  await raf()
  const warmer = URL.createObjectURL(
    new Blob(['const c=new OffscreenCanvas(4,4);const gl=c.getContext("webgl2");postMessage(!!gl)'], {
      type: 'text/javascript',
    }),
  )
  let probe
  try {
    await new Promise((resolve) => {
      const done = () => resolve()
      probe = new Worker(warmer)
      probe.onmessage = done
      probe.onerror = done
      setTimeout(done, 3000)
    })
  } catch {
  } finally {
    probe?.terminate()
    URL.revokeObjectURL(warmer)
  }
  await raf()
  try {
    const upgraded = surface($('gpu'), map)
    if (upgraded.g) {
      view = upgraded
      draw()
      metrics.gpuReady = now()
    }
  } catch {
    msg('GPU 初始化失败 · 使用兼容绘制')
  }
  $('runtime').textContent = metrics.engine + ' · ' + (view.g ? 'WebGL2' : 'Canvas 兼容')
}
promote()
window.lab = {
  mergeDelta,
  create,
  snapshot,
  restore,
  legacy,
  activate,
  draw,
  fit,
  metrics,
  get t() {
    return t
  },
  get tabs() {
    return tabs
  },
  get pos() {
    return pos
  },
  get gl() {
    return view.g
  },
  measure(flag) {
    active = flag
    if (flag) for (const k of ['frames', 'kernel', 'copy', 'trips']) metrics[k] = []
  },
}
