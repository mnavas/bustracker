/* The companion's page opens without signal too: the last copy of the page and its
   scripts, never an answer of the server (the list itself is kept by the page). */
const CACHE = 'lista-1'
// From the very first visit: the page and the scripts it names
async function keep(cache, res) {
  const html = await res.clone().text()
  await cache.put('/acompanante', res)
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\\ )]+/g) ?? [])]
  await Promise.all(files.map(async (f) => { if (!(await cache.match(f))) await cache.add(f).catch(() => {}) }))
}
self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil((async () => { const res = await fetch('/acompanante', { cache: 'no-store' }); if (res.ok) await keep(await caches.open(CACHE), res) })())
})
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return
  const page = e.request.mode === 'navigate'
  if (!page && !u.pathname.startsWith('/_next/static/')) return
  const key = page ? '/acompanante' : e.request   // never keep the code that may come in the address
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    if (!page) { const hit = await cache.match(key); if (hit) return hit }
    try {
      const res = await fetch(e.request, page ? { signal: AbortSignal.timeout(6000) } : undefined)
      if (res.ok) { if (page) e.waitUntil(keep(cache, res.clone())); else await cache.put(key, res.clone()) }
      return res
    } catch (err) {
      const hit = await cache.match(key)
      if (hit) return hit
      throw err
    }
  })())
})
