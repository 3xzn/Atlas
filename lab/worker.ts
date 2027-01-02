const cell = (x: number, y: number) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & 65535
function step(n: number, m: number) {
  const d = 2 * (n + m),
    next = d + 2 * n,
    h = next + n
  a.fill(0, d, h + 65536)
  for (let e = 2 * n; e < d; e += 2) {
    const i = 2 * a[e],
      j = 2 * a[e + 1],
      x = a[j] - a[i],
      y = a[j + 1] - a[i + 1]
    const f = Math.max(-40, Math.min(40, Math.sqrt(x * x + y * y) - 215)) * 0.00006
    a[d + i] += x * f
    a[d + i + 1] += y * f
    a[d + j] -= x * f
    a[d + j + 1] -= y * f
  }
  for (let k = 0; k < n; k++) {
    const i = 2 * k,
      u = Math.floor(a[i] / 190),
      v = Math.floor(a[i + 1] / 85)
    for (let x = u - 1; x <= u + 1; x++)
      for (let y = v - 1; y <= v + 1; y++) {
        let t = a[h + cell(x, y)]
        while (t) {
          const j = 2 * (t - 1),
            dx = a[i] - a[j],
            dy = a[i + 1] - a[j + 1]
          if (Math.abs(dx) < 190 && Math.abs(dy) < 85) {
            if (190 - Math.abs(dx) < 85 - Math.abs(dy)) {
              const f = ((dx < 0 ? -190 : 190) - dx) * 0.2
              a[d + i] += f
              a[d + j] -= f
            } else {
              const f = ((dy < 0 ? -85 : 85) - dy) * 0.2
              a[d + i + 1] += f
              a[d + j + 1] -= f
            }
          }
          t = a[next + t - 1]
        }
      }
    const b = h + cell(u, v)
    a[next + k] = a[b]
    a[b] = k + 1
  }
  for (let i = 0; i < 2 * n; i++) a[i] += Math.max(-4, Math.min(4, a[d + i]))
}
const wasm = 'WASM_BINARY'
let a: Float64Array,
  run = step,
  engine = 'B'
const now = () => performance.now(),
  start = now()
if (wasm)
  try {
    const module = new WebAssembly.Module(Uint8Array.from(atob(wasm), (x) => x.charCodeAt(0)))
    const api = new WebAssembly.Instance(module).exports as unknown as {
      memory: WebAssembly.Memory
      base: () => number
      step: typeof step
    }
    a = new Float64Array(api.memory.buffer, api.base(), 400000)
    run = api.step
    engine = 'C'
  } catch {
    engine = 'B fallback'
  }
if (run === step) a = new Float64Array(400000)
postMessage({ engine, init: now() - start })
onmessage = ({ data: { buf, n, m, key } }) => {
  const t = now()
  a.set(buf)
  const s = now()
  run(n, m)
  const e = now()
  buf.set(a.subarray(0, 2 * n))
  postMessage({ key, buf, compute: e - s, copy: s - t + now() - e }, [buf.buffer])
}
