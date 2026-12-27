import library from './library.json'
import guide from './guide.json'
import { draw, available } from './gpu'
export { invalidate } from './gpu'

type Values = Record<string, number>
export type Edit = {
  preset: number
  intensity: number
  adaptive: boolean
  values: Values
}
type Preset = Omit<(typeof library)[number], 'settings'> & {
  settings: Values
  fa: string
}
export const presets: Preset[] = library.map((p) => ({
  ...p,
  settings: p.settings as unknown as Values,
  fa: guide[p.id as keyof typeof guide],
}))
const bands = [
  'red',
  'orange',
  'yellow',
  'green',
  'aqua',
  'blue',
  'purple',
  'magenta',
]
const series = (names: string[], params: string) =>
  names.flatMap((k) => params.split(' ').map((s) => k + '_' + s))
const groups = {
  Light:
    'exposure contrast highlights shadows whites blacks brightness gamma black_point white_point'.split(
      ' ',
    ),
  Color: 'temperature tint saturation vibrance'.split(' '),
  Film: 'grain vignette fade bloom halation mono film size roughness feather'.split(
    ' ',
  ),
  Detail: 'texture clarity dehaze sharpen masking smart_sharpen'.split(' '),
  Portrait: 'skin cinematic_skin subject_pop depth_blur adaptive_hdr'.split(
    ' ',
  ),
  Noise: 'luma chroma dark_noise edge detail'.split(' '),
  Curves: series(['master', 'red', 'green', 'blue'], 'low mid high'),
  HSL: series(bands, 'hue sat lum'),
  Grading: series(
    ['shadow', 'mid', 'light'],
    'angle color level balance blend',
  ),
}
const labels: Record<string, string> = {
  skin: 'Skin protection',
  mono: 'Monochrome',
  size: 'Grain size',
  roughness: 'Grain roughness',
  feather: 'Vignette feather',
  adaptive_hdr: 'Adaptive HDR',
  luma: 'Luma reduction',
  chroma: 'Chroma reduction',
}
const positive = new Set(
  'grain mono skin luma chroma dark_noise fade bloom halation sharpen subject_pop cinematic_skin adaptive_hdr depth_blur smart_sharpen film'.split(
    ' ',
  ),
)
export const controls = Object.entries(groups).flatMap(([group, keys]) =>
  keys.map((key) => {
    const max = key === 'exposure' ? 4 : key.endsWith('_angle') ? 360 : 100
    return {
      key,
      label:
        labels[key] ?? key[0].toUpperCase() + key.slice(1).replaceAll('_', ' '),
      group,
      min: -max,
      max,
      step: max === 4 ? 0.01 : 1,
    }
  }),
)
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export function analyze(image: HTMLCanvasElement) {
  const c = document.createElement('canvas'),
    scale = Math.min(1, 512 / Math.max(image.width, image.height))
  const w = (c.width = Math.max(1, Math.round(image.width * scale)))
  const h = (c.height = Math.max(1, Math.round(image.height * scale)))
  const ctx = c.getContext('2d')!
  ctx.drawImage(image, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data
  c.width = 0
  return measure(data, w)
}
export type Scene = ReturnType<typeof measure>
export function measure(data: Uint8ClampedArray, w: number) {
  const hist = new Uint32Array(256)
  let n = 0,
    mean = 0,
    saturation = 0,
    cast = 0,
    warm = 0,
    yellow = 0,
    green = 0,
    noise = 0,
    sharpness = 0
  let neutral = 0,
    balance = 0,
    tint = 0,
    fx = 0,
    fy = 0,
    total = 0
  const lum = (i: number) =>
    (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 255
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 26) continue
    const r = data[i] / 255,
      g = data[i + 1] / 255,
      b = data[i + 2] / 255,
      v = lum(i)
    const high = Math.max(r, g, b),
      low = Math.min(r, g, b),
      d = high - low
    const s = d / Math.max(0.000001, 1 - Math.abs(high + low - 1))
    mean += v
    cast += r - b
    saturation += s
    hist[Math.round(v * 255)]++
    n++
    const x = (i / 4) % w
    let edge = 0
    if (x > 0 && x < w - 1) {
      const a = lum(i - 4),
        b = lum(i + 4),
        residual = Math.abs(v - (a + b) / 2)
      if (residual < 0.08 && Math.abs(a - b) < 0.09) noise += residual
      edge = Math.abs(v - a)
      sharpness += edge
    }
    let skin = 0
    if (s > 0.15) {
      const hue =
        ((high === r
          ? (g - b) / d
          : high === g
            ? 2 + (b - r) / d
            : 4 + (r - g) / d) *
          60 +
          360) %
        360
      if (hue < 55) {
        warm++
        skin = 1
      }
      if (hue >= 75 && hue < 160) green++
      if (hue >= 40 && hue < 75) yellow++
    }
    if (s < 0.14 && v >= 0.18 && v < 0.86) {
      neutral++
      balance += r - b
      tint += g - (r + b) / 2
    }
    const weight = edge * (1 + 4 * skin)
    fx += (weight * (x + 0.5)) / w
    fy += (weight * (Math.floor(i / 4 / w) + 0.5) * w * 4) / data.length
    total += weight
  }
  n = Math.max(1, n)
  mean /= n
  saturation /= n
  cast /= n
  warm /= n
  green /= n
  yellow /= n
  noise /= n
  sharpness /= n
  function percentile(p: number) {
    let target = n * p
    for (let i = 0; i < 256; i++) if ((target -= hist[i]) <= 0) return i / 255
    return 0
  }
  const p05 = percentile(0.05),
    p95 = percentile(0.95),
    range = p95 - p05
  const wb =
    (clamp((neutral / n) * 4) * clamp(1 - Math.abs(cast) * 4)) /
    Math.max(neutral, 1)
  const corrections: Values = {
    exposure: clamp(0.46 - mean, -0.2, 0.2) * 1.6 * clamp(mean * 4),
    temperature: clamp(-balance * wb * 150, -9, 9),
    tint: clamp(tint * wb * 200, -9, 9),
    contrast: clamp((0.72 - range) * 32, -7, 14),
    highlights: -Math.max(0, (p95 - 0.8) * 130),
    shadows: Math.max(0, (0.18 - p05) * 80),
    vibrance: clamp((0.35 - saturation) * 33, -6, 10),
    sharpen: Math.max(0, 18 - noise * 700 - sharpness * 90),
    luma: Math.min(35, noise * 900),
    chroma: Math.min(45, noise * 1250),
  }
  for (const key in corrections) corrections[key] *= clamp(range * 3)
  const tag =
    mean < 0.29
      ? 'night'
      : green > 0.19
        ? 'forest'
        : cast > 0.16
          ? 'sunset'
          : saturation < 0.08
            ? 'black-and-white'
            : warm > 0.18
              ? 'portrait'
              : range > 0.76
                ? 'outdoor'
                : 'lifestyle'
  const score = (i: number) =>
    Number(presets[i].scenes.split(' ').includes(tag)) * 2 +
    Number(presets[i].scenes.includes(mean < 0.35 ? 'night' : 'portrait'))
  const recommended = presets
    .map((_, i) => i)
    .sort((a, b) => score(b) - score(a))
    .slice(0, 3)
  const focus: [number, number] = total ? [fx / total, fy / total] : [0.5, 0.5]
  return {
    tag,
    focus,
    recommended,
    corrections,
    mean,
    range,
    noise,
    green,
    yellow,
    cast,
    warm,
    p95,
  }
}
export const auto = (scene: Scene) => ({ ...scene.corrections })
export function resolve(edit: Edit, s: Scene) {
  const p = presets[edit.preset],
    out: Values = {}
  for (const { key: k, max, min } of controls) {
    let x = p?.settings[k] ?? 0
    if (p && edit.adaptive) {
      if (
        (k === 'exposure' && s.mean < 0.32 && x < 0) ||
        (k === 'contrast' && s.range > 0.8) ||
        (['grain', 'clarity', 'sharpen'].includes(k) && s.noise > 0.013) ||
        (k === 'green_sat' && s.green > 0.25) ||
        (k === 'yellow_sat' && s.yellow > 0.09) ||
        (['temperature', 'light_color'].includes(k) && s.cast > 0.16) ||
        (['whites', 'exposure'].includes(k) && s.p95 > 0.94 && x > 0) ||
        (k === 'shadow_color' && s.warm > 0.25)
      )
        x *= 1 - p.adaptive_limit
      if (p.id === 'natural-enhance') x += 0.4 * (s.corrections[k] ?? 0)
    }
    x *= edit.intensity > 0 && k.endsWith('_angle') ? 1 : edit.intensity / 100
    out[k] = clamp(
      x + (edit.values[k] ?? 0),
      positive.has(k) || max === 360 ? 0 : min,
      max,
    )
  }
  return out
}
export function render(source: HTMLCanvasElement, edit: Edit, scene: Scene) {
  const params = resolve(edit, scene)
  if (!Object.values(params).some(Boolean)) return source
  return draw(source, params, scene.focus)
}
export function hasGPU() {
  return available(controls.map((c) => c.key))
}
