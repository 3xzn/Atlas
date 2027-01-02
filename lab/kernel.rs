// Shared f64 arena: interleaved positions, endpoint pairs, deltas, cell chains, buckets.
static mut ARENA: [f64; 400000] = [0.; 400000];
#[no_mangle]
pub extern "C" fn base() -> *mut f64 {
    &raw mut ARENA as *mut f64
}
fn cell(x: i32, y: i32) -> usize {
    ((x.wrapping_mul(73856093) ^ y.wrapping_mul(19349663)) & 65535) as usize
}
#[no_mangle]
pub extern "C" fn step(n: usize, m: usize) {
    assert!(n <= 10000 && m <= 22000);
    let a = unsafe { std::slice::from_raw_parts_mut(base(), 400000) };
    let d = 2 * (n + m);
    let next = d + 2 * n;
    let h = next + n;
    a[d..h + 65536].fill(0.);
    for e in (2 * n..d).step_by(2) {
        let i = a[e] as usize * 2;
        let j = a[e + 1] as usize * 2;
        let x = a[j] - a[i];
        let y = a[j + 1] - a[i + 1];
        let f = ((x * x + y * y).sqrt() - 215.).clamp(-40., 40.) * 0.00006;
        a[d + i] += x * f;
        a[d + i + 1] += y * f;
        a[d + j] -= x * f;
        a[d + j + 1] -= y * f;
    }
    for k in 0..n {
        let i = 2 * k;
        let u = (a[i] / 190.).floor() as i32;
        let v = (a[i + 1] / 85.).floor() as i32;
        for x in u - 1..=u + 1 {
            for y in v - 1..=v + 1 {
                let mut t = a[h + cell(x, y)] as usize;
                while t > 0 {
                    let j = 2 * (t - 1);
                    let dx = a[i] - a[j];
                    let dy = a[i + 1] - a[j + 1];
                    if dx.abs() < 190. && dy.abs() < 85. {
                        if 190. - dx.abs() < 85. - dy.abs() {
                            let f = (if dx < 0. { -190. } else { 190. } - dx) * 0.2;
                            a[d + i] += f;
                            a[d + j] -= f;
                        } else {
                            let f = (if dy < 0. { -85. } else { 85. } - dy) * 0.2;
                            a[d + i + 1] += f;
                            a[d + j + 1] -= f;
                        }
                    }
                    t = a[next + t - 1] as usize;
                }
            }
        }
        let b = h + cell(u, v);
        a[next + k] = a[b];
        a[b] = (k + 1) as f64;
    }
    for i in 0..2 * n {
        a[i] += a[d + i].clamp(-4., 4.);
    }
}
