import { chromium } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
mkdirSync('.workflow', { recursive: true })
import { preview } from 'vite'
const server = await preview({ preview: { host: '127.0.0.1' } })
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
})
p.setDefaultTimeout(12000)
p.on('pageerror', console.error)
p.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text())
})
const click = (name) => p.getByRole('button', { name, exact: true }).click()
const shot = async (name, real = false) => {
  await p.waitForTimeout(650)
  await p.screenshot({
    path: (real ? 'public/gallery/' : '.workflow/') + name + '.jpg',
    quality: 92,
    scale: real ? 'device' : 'css',
  })
}
await p.goto(url + 'app/')
await shot('home')
await p.locator('.sample').click()
await p.locator('.tile img').last().waitFor()
await p.waitForFunction(
  () => document.querySelectorAll('.tile img').length === 21,
)
await click('NOIR Signature')
await shot('checklooks')
for (const [name, look] of [
  ['signature', 'NOIR Signature'],
  ['golden', 'Golden Hour'],
  ['mono', 'Editorial Black & White'],
]) {
  await click(look)
  await click('Export')
  await click('Prepare export')
  await p.locator('.proof,.toast').first().waitFor()
  if (await p.locator('.toast').count())
    throw Error(await p.locator('.toast').innerText())
  const data = await p.evaluate(async () =>
    Array.from(
      new Uint8Array(
        await (await fetch(document.querySelector('.proof').src)).arrayBuffer(),
      ),
    ),
  )
  writeFileSync('public/gallery/' + name + '.jpg', Buffer.from(data))
  await click('Close')
}
await click('Home')
await p.locator('input[type=file]').setInputFiles('scripts/road.jpg')
await p.waitForFunction(
  () => document.querySelectorAll('.tile img').length === 21,
)
await click('Crop')
await click('4:5')
await click('Looks')
await click('NOIR Signature')
await p.locator('.looks').evaluate((el) => (el.scrollLeft = 0))
await shot('looks', true)
await click('Adjust')
await p.getByLabel('Exposure value').fill('0.25')
await p.getByLabel('Exposure value').blur()
await shot('adjust', true)
await click('Studio')
await shot('studio', true)
await click('Export')
await shot('export', true)
await browser.close()
await server.close()
