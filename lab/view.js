function surface(canvas, overlay, enable = true) {
  const g = enable && canvas.getContext('webgl2', { alpha: true, antialias: true }),
    ctx = overlay.getContext('2d')
  let program, buffer, vao, scale
  if (g) {
    program = g.createProgram()
    function shader(type, src) {
      const sh = g.createShader(type)
      g.shaderSource(sh, '#version 300 es\n' + src)
      g.compileShader(sh)
      if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(sh))
      g.attachShader(program, sh)
    }
    shader(
      g.VERTEX_SHADER,
      `layout(location=0) in vec2 p;
     layout(location=1) in vec2 uv;
     layout(location=2) in float code;
     uniform vec2 size;
     out vec2 q;flat out float kind;
     void main(){gl_Position=vec4(p/size*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);q=uv;kind=code;}`,
    )
    shader(
      g.FRAGMENT_SHADER,
      `precision highp float;
     in vec2 q; flat in float kind;out vec4 color;
     void main(){
       if(kind<0.){color=vec4(.58,.67,.77,1.);return;}
       vec2 v=abs(q)-vec2(76.,20.);
       float d=length(max(v,0.))+min(max(v.x,v.y),0.)-10.;
       if(d>0.)discard;
       vec3 ink=kind>1.5?vec3(.11,.36,.78):kind>.5?vec3(.21,.61,.51):vec3(.68,.76,.87);
       vec3 bg=kind>1.5?vec3(.89,.94,1.):kind>.5?vec3(.9,1.,.96):vec3(1.);
       color=vec4(mix(bg,ink,smoothstep(-2.,-.6,d)),1.);
     }`,
    )
    g.linkProgram(program)
    if (!g.getProgramParameter(program, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(program))
    g.useProgram(program)
    scale = g.getUniformLocation(program, 'size')
    buffer = g.createBuffer()
    vao = g.createVertexArray()
    g.bindVertexArray(vao)
    g.bindBuffer(g.ARRAY_BUFFER, buffer)
    for (let i = 0; i < 3; i++) {
      g.enableVertexAttribArray(i)
      g.vertexAttribPointer(i, i === 2 ? 1 : 2, g.FLOAT, false, 20, i * 8)
    }
  }
  let verts = new Float32Array(1000),
    offset = 0
  function point(x, y, u = 0, v = 0, k = -1) {
    verts[offset++] = x
    verts[offset++] = y
    verts[offset++] = u
    verts[offset++] = v
    verts[offset++] = k
  }
  function line(x, y, X, Y) {
    const dx = X - x,
      dy = Y - y,
      l = Math.hypot(dx, dy) || 1,
      a = dx / l,
      b = dy / l
    const r = 1 / Math.max(Math.abs(a) / 86, Math.abs(b) / 30)
    X -= r * a
    Y -= r * b
    if (!g) {
      ctx.strokeStyle = '#95abc4'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(X, Y)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(X, Y)
      ctx.lineTo(X - 10 * a + 4 * b, Y - 10 * b - 4 * a)
      ctx.lineTo(X - 10 * a - 4 * b, Y - 10 * b + 4 * a)
      ctx.fillStyle = '#95abc4'
      ctx.fill()
      return
    }
    point(x - b, y + a)
    point(x + b, y - a)
    point(X + b, Y - a)
    point(X + b, Y - a)
    point(X - b, Y + a)
    point(x - b, y + a)
    point(X, Y)
    point(X - 10 * a + 4 * b, Y - 10 * b - 4 * a)
    point(X - 10 * a - 4 * b, Y - 10 * b + 4 * a)
  }
  function draw(nodes, edges, pos, visible, selected, z, ox, oy) {
    const W = overlay.clientWidth,
      H = overlay.clientHeight,
      D = devicePixelRatio
    for (const el of [canvas, overlay])
      if (el.width !== Math.round(W * D) || el.height !== Math.round(H * D)) {
        el.width = Math.round(W * D)
        el.height = Math.round(H * D)
      }
    ctx.setTransform(D, 0, 0, D, 0, 0)
    ctx.clearRect(0, 0, W, H)
    ctx.translate(ox, oy)
    ctx.scale(z, z)
    offset = 0
    const required = nodes.length * 30 + edges.length * 45
    if (required > verts.length) verts = new Float32Array(required)
    const left = -ox / z - 90,
      right = (W - ox) / z + 90,
      top = -oy / z - 35,
      bottom = (H - oy) / z + 35
    for (const e of edges) {
      const i = pos.get(e.from),
        j = pos.get(e.to)
      if (!i || !j || !visible(e.id)) continue
      if (
        Math.max(i.x, j.x) < left ||
        Math.min(i.x, j.x) > right ||
        Math.max(i.y, j.y) < top ||
        Math.min(i.y, j.y) > bottom
      )
        continue
      line(i.x, i.y, j.x, j.y)
    }
    for (const n of nodes) {
      const p = pos.get(n.id)
      if (!p || p.x < left || p.x > right || p.y < top || p.y > bottom) continue
      const { x, y } = p,
        k = selected.includes(n.id) ? 2 : n.source ? 0 : 1
      if (g) {
        point(x - 86, y - 30, -86, -30, k)
        point(x + 86, y - 30, 86, -30, k)
        point(x + 86, y + 30, 86, 30, k)
        point(x + 86, y + 30, 86, 30, k)
        point(x - 86, y + 30, -86, 30, k)
        point(x - 86, y - 30, -86, -30, k)
      } else {
        ctx.fillStyle = ['white', '#e8fff5', '#e3efff'][k]
        ctx.strokeStyle = ['#acc3de', '#339982', '#2460c1'][k]
        ctx.beginPath()
        ctx.roundRect(x - 86, y - 30, 172, 60, 10)
        ctx.fill()
        ctx.stroke()
      }
      if (z >= 0.35) {
        ctx.fillStyle = '#213550'
        ctx.font = '600 14px Microsoft YaHei UI'
        ctx.fillText(n.title.length > 10 ? n.title.slice(0, 9) + '…' : n.title, x - 74, y - 3, 148)
        ctx.fillStyle = n.source ? '#637ba0' : '#18836d'
        ctx.font = '12px Microsoft YaHei UI'
        ctx.fillText(
          (n.source ? '问题' : '草稿') + (n.notes?.length ? '   ·   ' + n.notes.length + ' 条批注' : ''),
          x - 74,
          y + 17,
        )
      }
    }
    if (g) {
      g.viewport(0, 0, canvas.width, canvas.height)
      g.clear(g.COLOR_BUFFER_BIT)
      g.uniform2f(scale, W / z, H / z)
      for (let i = 0; i < offset; i += 5) {
        verts[i] += ox / z
        verts[i + 1] += oy / z
      }
      g.bufferData(g.ARRAY_BUFFER, verts.subarray(0, offset), g.STREAM_DRAW)
      g.drawArrays(g.TRIANGLES, 0, offset / 5)
    }
    return ctx
  }
  return { draw, g }
}
