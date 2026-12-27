import { preview } from 'vite'
import { chromium, webkit } from '@playwright/test'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1' } })
const browser = await (process.env.WEBKIT ? webkit : chromium).launch()
const context = await browser.newContext()
const a = await context.newPage()
const b = await context.newPage()
const click = (page, name) =>
  page.getByRole('button', { name, exact: true }).click()
const url = server.resolvedUrls.local[0]
try {
  await a.goto(url)
  await a.evaluate(async () => {
    const db = await new Promise((ok, fail) => {
      const req = indexedDB.open('keyval-store')
      req.onupgradeneeded = () => req.result.createObjectStore('keyval')
      req.onsuccess = () => ok(req.result)
      req.onerror = () => fail(req.error)
    })
    const bytes = await (await fetch('./sample.jpg')).arrayBuffer()
    const id = crypto.randomUUID()
    const tx = db.transaction('keyval', 'readwrite')
    const s = tx.objectStore('keyval')
    s.put('unrelated', 'p:other')
    s.put('another site', 'other')
    s.put(
      {
        id,
        name: 'Legacy',
        date: 1,
        thumb:
          'data:image/jpeg;base64,' +
          btoa(String.fromCharCode(...new Uint8Array(bytes, 0, 5000))),
        data: {
          edit: { preset: 0, intensity: 67, values: {}, adaptive: true },
          profile: '',
          frames: {
            '': {
              ratio: 0,
              turn: 0,
              angle: 0,
              h: false,
              v: false,
              x: 0.5,
              y: 0.5,
              zoom: 1,
              fit: false,
            },
          },
        },
      },
      'p:' + id,
    )
    s.put({ bytes, type: 'image/jpeg' }, 'b:' + id)
    s.put(
      { favorites: [0], custom: [], fa: true, quality: 84, copy: null },
      'prefs',
    )
    await new Promise((ok, fail) => {
      tx.oncomplete = ok
      tx.onabort = () => fail(tx.error)
    })
    db.close()
  })
  for (const page of [a, b]) {
    await page.goto(url + 'app/')
    await click(page, 'Legacy')
    assert.equal(await page.getByLabel('Intensity value').inputValue(), '67')
  }
  await click(a, 'Golden Hour')
  await click(a, 'Home')
  await click(b, 'Clean Portrait')
  await b.getByText(/Project changed or was deleted/).waitFor()
  await click(a, 'Legacy')
  await a.locator('.bar').getByText('Golden Hour').waitFor()
  await click(a, 'Export')
  assert.equal(await a.getByLabel('Quality value').inputValue(), '84')
  await click(a, 'Close')
  await click(a, 'Home')
  await click(a, 'Settings')
  a.once('dialog', (d) => d.accept())
  await Promise.all([a.waitForEvent('load'), click(a, 'Clear all local data')])
  await a.locator('.sample').waitFor()
  const keys = await a.evaluate(async () => {
    const db = await new Promise((ok) => {
      const r = indexedDB.open('keyval-store')
      r.onsuccess = () => ok(r.result)
    })
    return new Promise((ok) => {
      const r = db.transaction('keyval').objectStore('keyval').getAllKeys()
      r.onsuccess = () => ok(r.result)
    })
  })
  assert.deepEqual(keys, ['other', 'p:other'])
  console.log(
    'Legacy migration, conflict handling and unrelated data retention passed',
  )
} finally {
  await browser.close()
  await server.close()
}
