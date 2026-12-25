// Keeps the game on the device, so it opens at once and the CPU fights work with no internet.
// The heart of it is kept straight away. Arenas, pictures and music are kept as they're used, or all together once the game is installed, so a quick visitor downloads far less.
// The server fills in the two lines below; a new version is fetched in full before it replaces the old one.
const VERSION = '__VERSION__', FILES = __FILES__, TAG = new Map(FILES);
const NAME = `last-light-${VERSION}`;
// Unchanged files are copied from the version already here instead of being downloaded again.
async function copy(c, url, tag) { for (const k of await caches.keys()) if (k.startsWith('last-light-') && k !== NAME) { const hit = await (await caches.open(k)).match(url); if (hit?.headers.get('etag')?.includes(tag)) { await c.put(url, hit); return true; } } return false; }
async function get(c, url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(url); await c.put(url, r.clone()); return r; }
const each = async (list, f) => { list = [...list]; await Promise.all(Array.from({ length: 4 }, async () => { while (list.length) await f(list.shift()); })); };
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NAME); await each(FILES, async ([url, tag, later]) => { if (!await copy(c, url, tag) && !later) await get(c, url); });
  await self.skipWaiting();
})()));
// The page says what it has already loaded, or asks for everything.
self.addEventListener('message', e => e.waitUntil((async () => {
  const c = await caches.open(NAME), want = e.data?.all ? [...TAG.keys()] : Array.isArray(e.data?.used) ? e.data.used.filter(u => TAG.has(u)) : [];
  await each(want, async url => { if (!await c.match(url)) await get(c, url).catch(() => {}); });
})()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('last-light-') && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const path = e.request.mode === 'navigate' ? '/' : u.pathname, c = await caches.open(NAME); let hit = await c.match(path);
    if (!hit) { if (!TAG.has(path)) return fetch(e.request); hit = await get(c, path); }
    // Music players ask for a slice of the file.
    const m = /^bytes=(\d*)-(\d*)$/.exec(e.request.headers.get('range') ?? ''); if (!m || (!m[1] && !m[2])) return hit;
    const b = await hit.blob(), from = m[1] ? +m[1] : Math.max(0, b.size - m[2]), to = m[1] && m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
    if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${b.size}` } });
    return new Response(b.slice(from, to + 1), { status: 206, headers: { 'content-type': hit.headers.get('content-type'), 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${b.size}`, 'content-length': String(to - from + 1) } });
  })());
});
