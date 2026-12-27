import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const files = readdirSync('dist', { recursive: true }).filter(
  (x) => /\./.test(x) && !x.startsWith('gallery/') && x !== 'sw.js',
)
const hash = createHash('sha256')
for (const x of files) hash.update(x).update(readFileSync('dist/' + x))
writeFileSync(
  'dist/sw.js',
  `
const version='noir-'+self.registration.scope+'-'+ '${hash.digest('hex')}'
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(${JSON.stringify(files)})))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('noir-'+self.registration.scope+'-')&&k!==version).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(!url.href.startsWith(self.registration.scope))return
 if(url.pathname.endsWith('/'))url.pathname+='index.html'
 e.respondWith(caches.open(version).then(c=>c.match(url.href,{ignoreSearch:true})).then(r=>r||fetch(e.request)))
}`,
)
