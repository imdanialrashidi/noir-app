import { surfaceCanvas } from './surface'
// WebGL may be unavailable in private sessions and older WebViews.
// Keep this scalar path in sync with noir.frag via scripts/compare.mjs --cpu.
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi))
function ease(x: number) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const linear = (x: number) =>
  x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
const encode = (x: number) =>
  x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055
const lum = (a: number[]) => a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722
function gamut(a: number[]) {
  const y = lum(a),
    mid = clamp(y)
  let scale = 1
  for (let i = 0; i < 3; i++) {
    const d = a[i] - y
    if (Math.abs(d) > 1e-6)
      scale = Math.min(scale, d > 0 ? (1 - mid) / d : -mid / d)
  }
  for (let i = 0; i < 3; i++) a[i] = clamp(mid + (a[i] - y) * scale)
}
function hsl(c: number[]) {
  const [r, g, b] = c,
    hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    d = hi - lo
  const h =
    d < 1e-6
      ? 0
      : ((hi === r
          ? (g - b) / d
          : hi === g
            ? 2 + (b - r) / d
            : 4 + (r - g) / d) *
          60 +
          360) %
        360
  return [
    h,
    clamp(d / Math.max(1e-6, 1 - hi - lo < 0 ? 2 - hi - lo : hi + lo)),
    (hi + lo) / 2,
  ]
}
function rgb(h: number, s: number, l: number) {
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30 + 12) % 12
    return l - s * Math.min(l, 1 - l) * clamp(Math.min(k - 3, 9 - k), -1, 1)
  })
}
function curve(x: number, offsets: number[]) {
  let delta = 0
  for (let i = 0; i < 3; i++) {
    if (!offsets[i]) continue
    const t = Math.abs(4 * x - 1 - i)
    delta +=
      offsets[i] * (t < 1 ? 4 + t * t * (3 * t - 6) : Math.max(0, 2 - t) ** 3)
  }
  return x + delta * x * (1 - x) * (0.8 / 6)
}
function grain(x: number, y: number, seed: number) {
  let n = Math.imul(x, 0x9e3779b9) ^ Math.imul(y, 0x85ebca6b) ^ seed
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295 - 0.5
}
export function cpu(
  source: HTMLCanvasElement,
  values: Record<string, number>,
  center: number[],
) {
  const p = Object.fromEntries(
    Object.entries(values).map(([k, v]) => [k, v / 100]),
  )
  const { width: w, height: h } = source
  const out = surfaceCanvas()
  out.width = w
  out.height = h
  const input = source.getContext('2d')!.getImageData(0, 0, w, h).data
  const ctx = out.getContext('2d')!,
    output = ctx.createImageData(w, h)
  const soft = surfaceCanvas()
  soft.width = w
  soft.height = h
  const low = soft.getContext('2d')!
  const reduction = Math.min(1, 180 / Math.max(w, h))
  const sw = Math.max(1, Math.round(w * reduction)),
    sh = Math.max(1, Math.round(h * reduction))
  low.drawImage(source, 0, 0, sw, sh)
  low.globalCompositeOperation = 'copy'
  low.drawImage(soft, 0, 0, sw, sh, 0, 0, w, h)
  const coarse = low.getImageData(0, 0, w, h).data
  soft.width = 0
  const scale = clamp(Math.max(w, h) / 3200, 0.15, 3),
    radius = Math.max(1, Math.round(scale * 1.3))
  const cell = Math.max(1, Math.round((1.7 + p.size * 1.5) * scale)),
    rough = 0.5 + p.roughness * 0.45
  const lookup = (names: string[], params: string[]) =>
    names.map((name) => params.map((key) => p[name + '_' + key]))
  const curves = lookup(
    ['master', 'red', 'green', 'blue'],
    ['low', 'mid', 'high'],
  )
  const mixer = lookup(
    ['red', 'orange', 'yellow', 'green', 'aqua', 'blue', 'purple', 'magenta'],
    ['hue', 'sat', 'lum'],
  )
  const stops = [0, 30, 60, 120, 180, 240, 280, 320, 360]
  const grades = lookup(
    ['shadow', 'mid', 'light'],
    ['angle', 'color', 'level', 'balance', 'blend'],
  ).map(([angle, color, level, balance, blend]) => {
    const hue = rgb(angle * 100, 1, 0.5)
    return {
      color: hue.map(
        (a) => ((a - lum(hue)) * color * 0.32 + level * 0.16) * (1 + blend),
      ),
      balance,
    }
  })
  const wb = [0.34 * p.temperature, -0.24 * p.tint, -0.34 * p.temperature],
    ev = 2 ** values.exposure
  const pixel = (buf: Uint8ClampedArray, i: number) => [
    buf[i] / 255,
    buf[i + 1] / 255,
    buf[i + 2] / 255,
  ]
  for (let i = 0; i < input.length; i += 4) {
    output.data[i + 3] = input[i + 3]
    if (!input[i + 3]) continue
    const x = (i / 4) % w,
      y = Math.floor(i / 4 / w),
      u = (x + 0.5) / w,
      v = (y + 0.5) / h
    let c = pixel(input, i)
    const orig = lum(c),
      [hue, sat, l] = hsl(c)
    const warm =
      ease(1 - Math.abs(((hue + 152) % 360) - 180) / 43) *
      ease(sat * 6) *
      ease(l * 14) *
      ease((1 - l) * 10)
    const guard = (p.skin + (1 - p.skin) * p.cinematic_skin * 0.8) * warm
    const focus = ease(
      (1 - ((u - center[0]) / 0.46) ** 2 - ((v - center[1]) / 0.62) ** 2) *
        1.65,
    )
    let fine = 0
    if (
      p.texture ||
      p.sharpen + p.smart_sharpen + p.luma + p.chroma + p.dark_noise > 0
    ) {
      const avg = [0, 0, 0]
      let weights = 0
      for (let dy = -radius; dy <= radius; dy += radius)
        for (let dx = -radius; dx <= radius; dx += radius) {
          const j = 4 * (clamp(y + dy, 0, h - 1) * w + clamp(x + dx, 0, w - 1))
          const a = pixel(input, j),
            diff = lum(a) - orig
          const weight = input[j + 3] / (1 + diff * diff * (180 + 160 * p.edge))
          for (let k = 0; k < 3; k++) avg[k] += a[k] * weight
          weights += weight
        }
      const d = orig - lum(avg) / weights,
        mask =
          ease((Math.abs(d) - 0.004 - 0.004 * p.masking) * 55) * ease(orig * 5)
      fine =
        clamp(d, -0.06, 0.06) *
          ((p.sharpen * 2 + p.texture) * mask -
            Math.min(p.texture, 0) * (mask - 1)) -
        d *
          clamp(p.luma + p.dark_noise * (1 - orig) ** 3) *
          (1 - mask * (0.6 + 0.4 * p.detail)) +
        p.smart_sharpen *
          mask *
          (1 - ease((Math.abs(d) - 0.055) * 14)) *
          clamp(d, -0.035, 0.035) *
          (1 - 0.8 * warm)
      for (let k = 0; k < 3; k++)
        c[k] += p.chroma * (avg[k] / weights - c[k] + d)
    }
    const bg = pixel(coarse, i),
      avg = lum(bg),
      blur = p.depth_blur * (1 - focus)
    const local =
      p.adaptive_hdr * ((0.5 - avg) * 1.25 + clamp(orig - avg, -0.1, 0.1) * 0.9)
    fine = (fine + p.clarity * clamp(orig - avg, -0.1, 0.1) * 0.7) * (1 - blur)
    const glow = ease((avg - 0.58) * 2.5) * (1 - orig) * 0.32
    const gain =
      ev *
      (1 +
        p.vignette *
          0.85 *
          ease(((u - 0.5) ** 2 + (v - 0.5) ** 2) * (2.1 - p.feather)))
    for (let j = 0; j < 3; j++) {
      const boost = gain * (1 + wb[j] * (1 - guard * 0.55)),
        knee = 1 - 0.26 * Math.sqrt(clamp(boost - 1))
      const a = linear(clamp(c[j] + (bg[j] - c[j]) * blur)) * boost
      c[j] = encode(
        a > knee && knee < 1 ? 1 - (1 - knee) ** 2 / (a + 1 - 2 * knee) : a,
      )
    }
    const y0 = lum(c),
      m = clamp(y0),
      bell = m * (1 - m),
      m3 = m ** 3,
      b3 = (1 - m) ** 3
    let target =
      m +
      bell *
        ((p.contrast * 1.6 + p.dehaze) * (m - 0.5) +
          p.brightness * 0.75 +
          p.shadows * b3 +
          p.highlights * m3 +
          p.whites * m3 * m3 +
          p.blacks * b3 * b3 +
          local +
          p.subject_pop *
            ((focus - 0.5) * 0.76 + (m - 0.5) * (focus - 0.4) * 0.7) +
          p.cinematic_skin * warm * 0.17 +
          p.film * (m - 0.5) * 0.45)
    target =
      curve(clamp(target) ** (2 ** -p.gamma), curves[0]) +
      p.black_point * 0.12 * (1 - m) +
      p.white_point * 0.12 * m +
      p.fade * 0.21 * (1 - m) ** 2 +
      fine * (1 - guard * 0.75) * ease((1 - m) * 6)
    for (let j = 0; j < 3; j++) c[j] += target - y0
    gamut(c)
    const [h0, s0, l0] = hsl(c)
    let index = 0
    while (index < 7 && stops[index + 1] < h0) index++
    const f = ease((h0 - stops[index]) / (stops[index + 1] - stops[index]))
    const band = (k: number) =>
      mixer[index][k] * (1 - f) + mixer[(index + 1) % 8][k] * f
    const strength = 1 - guard * 0.78,
      adj = p.saturation + p.vibrance * (1 - s0) + band(1)
    c = rgb(
      h0 + band(0) * 45 * strength,
      clamp(s0 * (1 + adj * strength)),
      clamp(l0 + band(2) * l0 * (1 - l0) * ease(s0 * 6)),
    )
    for (let k = 0; k < 3; k++) {
      const z = clamp(m + grades[k].balance * 0.25),
        mask =
          (k === 0 ? (1 - z) ** 2 : k === 1 ? 4 * z * (1 - z) : z * z) *
          strength *
          (0.28 + 2.88 * bell)
      for (let j = 0; j < 3; j++) c[j] += mask * grades[k].color[j]
    }
    const noise =
      (p.grain + p.film * 0.16) *
      (grain(x / cell, y / cell, 0) * (1 - rough) + grain(x, y, 7919) * rough) *
      (0.025 + 0.39 * bell)
    for (let j = 0; j < 3; j++) {
      c[j] +=
        p.cinematic_skin *
          warm *
          bell *
          ([0.08, 0.025, -0.05][j] - (c[j] - m) * 0.32) +
        p.film * (b3 * [0.025, 0.034, 0.055][j] - m3 * [0.012, 0.025, 0.057][j])
      c[j] =
        curve(clamp(c[j]), curves[j + 1]) +
        glow * (p.bloom + p.halation * [1, 0.28, 0.08][j]) +
        noise
    }
    if (p.mono) {
      const gray = encode(lum(c.map((a) => linear(clamp(a)))))
      for (let j = 0; j < 3; j++) c[j] += (gray - c[j]) * p.mono
    }
    gamut(c)
    for (let j = 0; j < 3; j++) output.data[i + j] = 255 * c[j]
  }
  ctx.putImageData(output, 0, 0)
  return out
}
