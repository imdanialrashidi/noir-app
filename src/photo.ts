export const formats: Record<string, number> = {
  'Tall post': 1440,
  'Portrait post': 1350,
  'Square post': 1080,
  Story: 1920,
  'Reel cover': 1920,
}
export const ratios: Record<string, number> = {
  Original: 0,
  '1:1': 1,
  '3:4': 0.75,
  '4:5': 0.8,
  '9:16': 9 / 16,
  '16:9': 16 / 9,
  Free: 1,
}
export const frame = () => ({
  ratio: 0,
  free: false,
  turn: 0,
  angle: 0,
  h: false,
  v: false,
  x: 0.5,
  y: 0.5,
  zoom: 1,
  fit: false,
})
export type Frame = ReturnType<typeof frame>
export function dimensions(w: number, h: number, f: Frame, profile: string) {
  if (formats[profile]) return [1080, formats[profile]]
  if (f.turn % 2) [w, h] = [h, w]
  const ratio = f.ratio || w / h
  const width = Math.min(w, h * ratio) / f.zoom
  return [
    Math.max(1, Math.round(width)),
    Math.max(1, Math.round(width / ratio)),
  ]
}
export function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}
export function compose(
  image: HTMLImageElement | HTMLCanvasElement,
  f: Frame,
  w: number,
  h: number,
  limit = Infinity,
) {
  const shrink = Math.min(1, limit / Math.max(w, h))
  const out = canvas(w * shrink, h * shrink)
  drawFrame(out, image, f)
  return out
}
export function drawFrame(
  out: HTMLCanvasElement | OffscreenCanvas,
  image: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  f: Frame,
) {
  const ctx = out.getContext('2d')
  if (!ctx) throw Error('Insufficient memory. Try a smaller size.')
  const a = ((f.turn * 90 + f.angle) * Math.PI) / 180
  const cos = Math.abs(Math.cos(a)),
    sin = Math.abs(Math.sin(a))
  const W = out.width,
    H = out.height
  const iw = image.width,
    ih = image.height
  // Map the viewport back into image coordinates so even rotated corners stay covered.
  const bw = W * cos + H * sin,
    bh = W * sin + H * cos
  const scale =
    f.zoom *
    (f.fit
      ? Math.min(W / (iw * cos + ih * sin), H / (ih * cos + iw * sin))
      : Math.max(bw / iw, bh / ih))
  const dx = (f.x - 0.5) * Math.abs(iw * scale - bw),
    dy = (f.y - 0.5) * Math.abs(ih * scale - bh)
  if (f.fit) ctx.fillRect(0, 0, W, H)
  ctx.translate(W / 2, H / 2)
  ctx.scale(f.h ? -1 : 1, f.v ? -1 : 1)
  ctx.rotate(a)
  ctx.translate(-dx, -dy)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(
    image,
    (-iw * scale) / 2,
    (-ih * scale) / 2,
    iw * scale,
    ih * scale,
  )
}
export async function decode(blob: Blob) {
  if (!blob.size || blob.size > 80e6 || blob.type.includes('svg'))
    throw Error('Choose a raster photograph under 80 MB.')
  const img = new Image()
  img.src = URL.createObjectURL(blob)
  try {
    await new Promise<void>((ok, fail) => {
      img.onload = () => ok()
      img.onerror = () =>
        fail(
          Error(
            'Cannot open this file. Convert HEIC or unsupported photos to JPEG or PNG.',
          ),
        )
    })
    if (
      img.width * img.height > 52e6 ||
      Math.max(img.width, img.height) > 16384
    )
      throw Error(
        'Photo too large. Open a copy under 52 MP and 16384 pixels per side.',
      )
    return img
  } finally {
    URL.revokeObjectURL(img.src)
  }
}
export function encode(c: HTMLCanvasElement, type: string, q: number) {
  return new Promise<Blob>((ok, fail) =>
    c.toBlob(
      (blob) =>
        blob?.type === type
          ? ok(blob)
          : fail(Error('Encoding failed. Try JPEG or a smaller size.')),
      type,
      q,
    ),
  )
}
export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

// Keep the mobile pixel budget while permitting long panoramas.
export const maxPixels = 16_000_000
export const maxSide = 8192
export function withinBudget(w: number, h: number) {
  return (
    Number.isInteger(w) &&
    Number.isInteger(h) &&
    w > 0 &&
    h > 0 &&
    w * h <= maxPixels &&
    Math.max(w, h) <= maxSide
  )
}
export function suggestedWidth(w: number, h: number) {
  return Math.max(
    1,
    Math.floor(
      w * Math.min(1, 4096 / Math.max(w, h), Math.sqrt(12_000_000 / (w * h))),
    ),
  )
}
