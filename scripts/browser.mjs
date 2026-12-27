import { preview } from 'vite'
import { chromium, webkit } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
let update = false
const site = await preview({
  plugins: [
    {
      name: 'update-probe',
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!update || !req.url?.endsWith('/sw.js')) return next()
          res.setHeader('Content-Type', 'text/javascript')
          res.end(
            readFileSync('dist/sw.js', 'utf8').replace(
              "const version='noir-'",
              "const version='noir-test-'",
            ),
          )
        })
      },
    },
  ],
  preview: { port: 4833, host: '127.0.0.1' },
})
const url = site.resolvedUrls.local[0]
console.log(url)
const browser = await (process.env.WEBKIT ? webkit : chromium).launch({
  args: process.env.WEBKIT ? [] : ['--enable-unsafe-swiftshader'],
})
const p = await browser.newPage()
const errors = []
p.setDefaultTimeout(20000)
p.on('pageerror', (e) => {
  errors.push(e)
  console.log(e)
})
p.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text())
})
const click = (name) => p.getByRole('button', { name, exact: true }).click()
const snap = async (name) => {
  await p.waitForTimeout(300)
  assert(
    await p.evaluate(() => document.body.scrollWidth <= innerWidth),
    'overflow ' + name,
  )
  await p.screenshot({
    path: '.workflow/ui/' + (process.env.WEBKIT ? 'wk-' : '') + name + '.jpg',
    quality: 90,
  })
}
mkdirSync('.workflow/ui', { recursive: true })
const sizes = [
  [1366, 900],
  [390, 844],
  [320, 568],
  [360, 800],
  [430, 932],
  [768, 1024],
  [844, 390],
]
try {
  await p.goto(url)
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    await snap('site' + width)
  }
  await click('Next look')
  assert.equal(await p.locator('output').innerText(), 'Golden Hour')
  await p.getByText('Open NOIR').first().click()
  await p.waitForSelector('.sample')
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    await snap('home' + width)
  }
  const input = p.locator('input[type=file]')
  await input.setInputFiles({
    name: 'bad.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('bad'),
  })
  await p.locator('.toast').waitFor()
  await snap('error')
  await input.setInputFiles('public/sample.jpg')
  await p.waitForFunction(
    () => document.querySelectorAll('.tile img').length === 21,
  )
  const pixels = () =>
    p.locator('.image > canvas').evaluate((c) => c.toDataURL('image/jpeg', 0.4))
  const original = await pixels()
  await click('Golden Hour')
  await p.waitForTimeout(450)
  assert.notEqual((await pixels()) === original, true)
  await p.locator('.stage').click()
  await p.keyboard.down('Space')
  await p.waitForTimeout(400)
  const layer = p.locator('.original')
  assert(await layer.isVisible())
  assert.equal(
    (await layer
      .locator('canvas')
      .evaluate((c) => c.toDataURL('image/jpeg', 0.4))) === original,
    true,
  )
  await p.keyboard.up('Space')
  await layer.waitFor({ state: 'hidden' })
  const edited = await pixels()
  await click('Split comparison')
  const slider = p.getByRole('slider', { name: 'Comparison', exact: true })
  for (const width of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 })
    await snap('compare' + width)
  }
  const monitor = await p
    .locator('.image > canvas')
    .evaluateHandle((canvas) => {
      const ctx = canvas.getContext('2d')
      const draw = ctx.drawImage
      let draws = 0
      ctx.drawImage = function (...args) {
        draws++
        return draw.apply(this, args)
      }
      return () => {
        ctx.drawImage = draw
        return draws
      }
    })
  const box = await p.locator('.image').boundingBox()
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width / 4, box.y + box.height / 2, {
    steps: 12,
  })
  await p.mouse.up()
  assert(Math.abs(Number(await slider.inputValue()) - 25) <= 1)
  await slider.press('End')
  assert(await layer.isVisible())
  assert.equal((await pixels()) === edited, true)
  await slider.press('Home')
  assert(await layer.isHidden())
  await p.waitForTimeout(300)
  assert.equal(
    await monitor.evaluate((stop) => stop()),
    0,
    'comparison redrew the preview',
  )
  await monitor.dispose()
  await click('Split comparison')
  await p.setViewportSize({ width: 844, height: 390 })
  await p.getByLabel('Intensity value').fill('57')
  await p.getByLabel('Intensity value').blur()
  await click('Undo')
  assert.equal(await p.getByLabel('Intensity value').inputValue(), '100')
  await click('Redo')
  assert.equal(await p.getByLabel('Intensity value').inputValue(), '57')
  console.log('comparison and history passed')
  await click('Crop')
  await click('Rotate')
  await click('4:5')
  await p.waitForFunction(() => document.querySelector('canvas').width === 960)
  for (const tool of ['Looks', 'Adjust', 'Crop', 'Studio']) {
    await click(tool)
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await snap(tool + width)
    }
  }
  await click('Story')
  await click('Adjust')
  await p.getByLabel('Exposure value').fill('0.4')
  await p.getByLabel('Exposure value').blur()
  await p.waitForTimeout(350)
  if (!process.env.WEBKIT) {
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    update = true
    await p.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      await registration.update()
    })
    await p.waitForFunction(
      async () => !!(await navigator.serviceWorker.ready).waiting,
    )
    assert.equal(await p.getByLabel('Exposure value').inputValue(), '0.4')
    console.log('service worker update waited with edit intact')
    await p.context().setOffline(true)
  }
  await p.reload()
  await p.getByText('sample.jpg').click()
  assert.equal(await p.getByLabel('Intensity value').inputValue(), '57')
  await click('Adjust')
  assert.equal(await p.getByLabel('Exposure value').inputValue(), '0.4')
  console.log('restored', process.env.WEBKIT ? 'WebKit' : 'offline Chromium')
  await p.setViewportSize({ width: 390, height: 844 })
  await click('Export')
  await snap('export')
  await p.locator('.sheet input[type=number]').last().fill('9000')
  assert(await p.getByText('Prepare export').isDisabled())
  await p.locator('.sheet input[type=number]').last().fill('1080')
  await p.evaluate(() => document.querySelector('.sheet .primary').click())
  await p.evaluate(() => document.querySelector('.loading button')?.click())
  await p.locator('.loading').waitFor({ state: 'hidden' })
  assert(await p.getByText('Prepare export').isVisible())
  await click('Prepare export')
  await p.locator('.proof,.toast').first().waitFor()
  if (await p.locator('.toast').count())
    throw Error(await p.locator('.toast').innerText())
  const download = p.waitForEvent('download')
  await click('Download')
  const path = await (await download).path()
  const bytes = readFileSync(path)
  assert.equal(bytes.includes(Buffer.from('Exif')), false)
  const page = await browser.newPage()
  await page.setContent(
    '<img src="data:image/jpeg;base64,' + bytes.toString('base64') + '">',
  )
  assert.deepEqual(
    await page
      .locator('img')
      .evaluate((i) => [i.naturalWidth, i.naturalHeight]),
    [1080, 1920],
  )
  console.log('JPEG decoded', bytes.length)
  await click('Close')
  await click('More')
  await click('Reset edits')
  await p.waitForFunction(() => document.querySelector('canvas').width === 1200)
  assert.equal((await pixels()) === original, true)
  await click('Home')
  const jpg = readFileSync('public/sample.jpg')
  // APP1 Exif, big-endian TIFF, orientation 6 (90 degrees clockwise).
  const exif = Buffer.from(
    'ffe100224578696600004d4d002a00000008000101120003000000010006000000000000',
    'hex',
  )
  await input.setInputFiles({
    name: 'چشم.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.concat([jpg.subarray(0, 2), exif, jpg.subarray(2)]),
  })
  await p.waitForFunction(
    () => document.querySelector('canvas')?.height === 1200,
  )
  await click('Export')
  await click('PNG')
  await p.locator('.sheet input[type=number]').last().fill('425')
  await click('Prepare export')
  await p.locator('.proof').waitFor()
  assert.deepEqual(
    await p.locator('.proof').evaluate(async (i) => {
      await i.decode()
      return [i.naturalWidth, i.naturalHeight]
    }),
    [425, 640],
  )
  console.log('orientation and custom PNG passed')
  if (!process.env.WEBKIT) {
    await click('Close')
    await click('Home')
    const encoded = await p.evaluate(async () => {
      const img = document.querySelector('.sample img')
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 4608
      canvas.height = 3456
      canvas.getContext('2d').drawImage(img, 0, 0, 4608, 3456)
      return canvas.toDataURL('image/jpeg', 0.98).split(',')[1]
    })
    await input.setInputFiles({
      name: 'large.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(encoded, 'base64'),
    })
    await p.locator('.tile,.toast').first().waitFor()
    if (await p.locator('.toast').count())
      throw Error(await p.locator('.toast').innerText())
    await click('Clean Portrait')
    await click('Export')
    await click('WEBP')
    await p.evaluate(() => {
      window.realWorker = window.Worker
      window.Worker = class {
        constructor() {
          throw Error('Simulated allocation failure')
        }
      }
    })
    await click('Prepare export')
    await p.getByText('Simulated allocation failure').waitFor()
    await p.evaluate(() => (window.Worker = window.realWorker))
    await click('Prepare export')
    await p.locator('.proof').waitFor({ timeout: 60000 })
    assert.deepEqual(
      await p.locator('.proof').evaluate(async (img) => {
        await img.decode()
        return [img.naturalWidth, img.naturalHeight]
      }),
      [4608, 3456],
    )
    console.log('15.9 MP WebP recovered after simulated allocation failure')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await site.close()
}
