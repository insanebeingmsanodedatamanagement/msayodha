// Star ratings and how many people have the game open. Every number shown is counted, never made up.
// Ratings are kept in a Supabase table when SUPABASE_URL and SUPABASE_KEY are set, otherwise in a small file next to the game.
import path from 'node:path';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';

const ID = /^[a-z0-9]{16,40}$/, HERE_MS = 75_000, HOUR = 3_600_000, MAX_HERE = 20_000, PER_IP = 60, RATES = 12;
export const good = id => typeof id === 'string' && ID.test(id);
const add = by => ({ n: by.reduce((a, b) => a + b, 0), avg: by.reduce((a, b) => a + b, 0) ? Math.round(by.reduce((a, b, i) => a + b * (i + 1), 0) / by.reduce((a, b) => a + b, 0) * 10) / 10 : 0 });

function fileStore(file) {
  let all = null, job = Promise.resolve();
  const load = async () => all ??= new Map(Object.entries(await readFile(file, 'utf8').then(JSON.parse, e => { if (e.code === 'ENOENT') return {}; throw e; })));
  return {
    async count() { const by = [0, 0, 0, 0, 0]; for (const s of (await load()).values()) by[s - 1]++; return by; },
    // One write at a time, into a new file first, so a crash can't leave half a file.
    async put(id, stars) { await load(); all.set(id, stars); const next = job.catch(() => {}).then(async () => { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file + '.new', JSON.stringify(Object.fromEntries(all))); await rename(file + '.new', file); }); job = next; await next; },
  };
}

function tableStore(url, key) {
  const at = url.replace(/\/+$/, '').replace(/\/rest\/v1$/, '') + '/rest/v1/ratings', head = { apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) };
  const ask = async (q, o) => { const r = await fetch(at + q, { ...o, headers: { ...head, ...o.headers }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`ratings table answered ${r.status}`); return r; };
  return {
    count: () => Promise.all([1, 2, 3, 4, 5].map(async s => { const r = await ask(`?select=id&stars=eq.${s}`, { method: 'HEAD', headers: { prefer: 'count=exact', range: '0-0' } }), n = Number(r.headers.get('content-range')?.split('/')[1]); if (!Number.isInteger(n)) throw new Error('ratings table gave no count'); return n; })),
    put: (id, stars) => ask('?on_conflict=id', { method: 'POST', headers: { 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ id, stars, at: new Date().toISOString() }) }),
  };
}

// wiped: the host throws its files away at every restart, so without a table there is nowhere to keep a rating, and the stars stay hidden.
export function ratings({ file, url = process.env.SUPABASE_URL?.trim(), key = process.env.SUPABASE_KEY?.trim(), wiped = !!process.env.RENDER }) {
  const none = wiped && !(url && key), kept = url && key ? tableStore(url, key) : fileStore(file), here = new Map(), rated = new Map();
  let sum = null, at = 0, busy = null;
  // Counted again every few minutes; if the table can't be reached the last true count stays, or none is shown.
  const fresh = (now, force) => { if (none) return null; if (!force && now - at < (sum ? 300_000 : 20_000)) return busy; at = now; return busy = kept.count().then(by => { sum = add(by); }, e => console.error('ratings:', e.message)).finally(() => { busy = null; }); };
  const tidy = now => { for (const [id, h] of here) if (now - h.at > HERE_MS) here.delete(id); for (const [ip, r] of rated) if (now - r.at > HOUR) rated.delete(ip); };
  return {
    lasting: !!(url && key),
    // Someone has the game open. The id is new each time the page loads and is only held in memory.
    async live(id, ip, now = Date.now()) {
      tidy(now); const known = here.has(id);
      if (good(id) && (known || here.size < MAX_HERE && (!ip || [...here.values()].filter(h => h.ip === ip).length < PER_IP))) here.set(id, { at: now, ip });
      const job = fresh(now); if (!sum && job) await job; return { on: here.size, ...(sum ? { stars: sum } : {}) };
    },
    // They closed it: stop counting them at once instead of waiting for the silence.
    bye(id) { here.delete(id); },
    async rate(id, stars, ip, now = Date.now()) {
      if (none) return 503; if (!good(id) || !Number.isInteger(stars) || stars < 1 || stars > 5) return 400;
      tidy(now); if (ip) { const r = rated.get(ip) ?? { n: 0, at: now }; rated.set(ip, r); if (++r.n > RATES) return 429; }
      try { await kept.put(createHash('sha256').update(id).digest('hex').slice(0, 32), stars); } catch (e) { console.error('ratings:', e.message); return 503; }
      await busy; await fresh(now, true); return 200;
    },
  };
}
