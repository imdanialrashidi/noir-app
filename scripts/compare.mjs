// Optional reference oracle. NOIR_BIN points at the locally compiled desktop CLI.
import { createServer } from 'vite'
import { chromium, webkit } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdirSync, readFileSync, mkdtempSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('.workflow', { recursive: true })
const dir = mkdtempSync('.workflow/photos-')
const browser = await (
  process.argv.includes('--webkit') ? webkit : chromium
).launch()
const server = await createServer({ server: { host: '127.0.0.1', port: 5321 } })
try {
  await server.listen()
  const page = await browser.newPage()
  if (process.argv.includes('--cpu'))
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (k, ...args) {
        return k === 'webgl2' ? null : get.call(this, k, ...args)
      }
    })
  await page.goto(server.resolvedUrls.local[0] + 'sample.jpg')
  for (const kind of ['photo', 'chart']) {
    const data = await page.evaluate(async (kind) => {
      const { presets, render, analyze, hasGPU, invalidate } =
        await import('/src/engine.ts')
      const c = document.createElement('canvas'),
        img = document.images[0]
      c.width = 420
      c.height = Math.round((img.naturalHeight * 420) / img.naturalWidth)
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0, c.width, c.height)
      if (kind === 'chart') {
        for (let i = 0; i < c.width; i++) {
          ctx.fillStyle =
            'rgb(' +
            [
              (i * 255) / c.width,
              (i * 255) / c.width,
              (i * 255) / c.width,
            ].join(',') +
            ')'
          ctx.fillRect(i, 0, 1, c.height)
          for (let j = 1; j <= 4; j++) {
            ctx.fillStyle =
              'hsl(' + (i * 360) / c.width + ',70%,' + 20 * j + '%)'
            ctx.fillRect(i, Math.floor((c.height * j) / 5), 1, c.height)
          }
        }
      }
      const scene = analyze(c),
        result = {},
        times = []
      for (const [preset, p] of presets.entries()) {
        const out = render(
          c,
          { preset, intensity: 100, adaptive: false, values: {} },
          scene,
        )
        result[p.id] = out.toDataURL()
      }
      invalidate()
      const gpu = hasGPU()
      const start = performance.now()
      for (let i = 0; i < 32; i++) {
        const t = performance.now()
        const out = render(
          c,
          { preset: 0, intensity: i + 43, adaptive: false, values: {} },
          scene,
        )
        const gl = out.getContext('webgl2')
        if (gl)
          gl.readPixels(
            0,
            0,
            1,
            1,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            new Uint8Array(4),
          )
        times.push(performance.now() - t)
      }
      return {
        gpu,
        orig: c.toDataURL(),
        result,
        times,
        elapsed: performance.now() - start,
        size: [c.width, c.height],
      }
    }, kind)
    assert.equal(new Set([...Object.values(data.result), data.orig]).size, 22)
    const times = data.times.sort((a, b) => a - b)
    console.log(
      dir,
      kind,
      data.gpu,
      data.size,
      '32 samples p50/p95 milliseconds',
      times[16],
      times[30],
      'fps',
      32000 / data.elapsed,
    )
    const input = dir + '/' + kind + '.png'
    writeFileSync(input, Buffer.from(data.orig.split(',')[1], 'base64'))
    if (process.env.NOIR_BIN)
      for (const id of ['clean-portrait', 'golden-hour', 'noir-signature']) {
        const path = dir + '/' + kind + '-' + id
        writeFileSync(
          path + '.png',
          Buffer.from(data.result[id].split(',')[1], 'base64'),
        )
        const ref = path + '-rust.png'
        execFileSync(process.env.NOIR_BIN, [
          'apply',
          input,
          '--preset',
          id,
          '--intensity',
          '100',
          '--seed',
          '0',
          '--output',
          ref,
        ])
        const metrics = await page.evaluate(
          async (images) => {
            const [a, b] = await Promise.all(
              images.map(async (src) => {
                const c = document.createElement('canvas'),
                  img = new Image()
                img.src = src
                await img.decode()
                c.width = img.width
                c.height = img.height
                const ctx = c.getContext('2d')
                ctx.drawImage(img, 0, 0)
                return ctx.getImageData(0, 0, img.width, img.height).data
              }),
            )
            if (a.length !== b.length) throw Error('Dimension mismatch')
            let sum = 0,
              max = 0
            for (let i = 0; i < a.length; i++)
              if (i % 4 !== 3) {
                const d = Math.abs(a[i] - b[i])
                sum += d
                max = Math.max(max, d)
              }
            return { mae: (sum * 4) / (3 * a.length), max }
          },
          [
            data.result[id],
            'data:image/png;base64,' + readFileSync(ref, 'base64'),
          ],
        )
        console.log(id, metrics)
        assert.ok(metrics.mae < 2)
      }
  }
} finally {
  await server.close()
  await browser.close()
}
