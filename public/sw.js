// Keeps the whole game on the device, so it opens at once and the CPU fights work with no internet.
// The server fills in the two lines below; a new version is fetched in full before it replaces the old one.
const VERSION = '__VERSION__', FILES = __FILES__;
const NAME = `last-light-${VERSION}`;
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NAME), old = (await caches.keys()).filter(k => k.startsWith('last-light-') && k !== NAME), list = [...FILES];
  const one = async ([url, tag]) => {
    // Unchanged files are copied from the version already here instead of being downloaded again.
    for (const k of old) { const o = await caches.open(k), hit = await o.match(url); if (hit?.headers.get('etag')?.includes(tag)) { await c.put(url, hit); return; } }
    const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(url); await c.put(url, r);
  };
  await Promise.all(Array.from({ length: 4 }, async () => { while (list.length) await one(list.shift()); }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('last-light-') && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const path = e.request.mode === 'navigate' ? '/' : u.pathname, hit = await (await caches.open(NAME)).match(path);
    if (!hit) return fetch(e.request);
    // Music players ask for a slice of the file.
    const m = /^bytes=(\d*)-(\d*)$/.exec(e.request.headers.get('range') ?? ''); if (!m || (!m[1] && !m[2])) return hit;
    const b = await hit.blob(), from = m[1] ? +m[1] : Math.max(0, b.size - m[2]), to = m[1] && m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
    if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${b.size}` } });
    return new Response(b.slice(from, to + 1), { status: 206, headers: { 'content-type': hit.headers.get('content-type'), 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${b.size}`, 'content-length': String(to - from + 1) } });
  })());
});
