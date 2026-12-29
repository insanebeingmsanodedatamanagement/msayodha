// Which fighters win and lose in real online fights, so they can be kept even. Only totals: no names, no players, no addresses.
// Kept in a Supabase table called fighters when there is one, otherwise in a small file next to the game.
import path from 'node:path';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { CHARS } from './shared/fight.js';

export function fighters({ file, url = process.env.SUPABASE_URL?.trim(), key = process.env.SUPABASE_KEY?.trim(), every = 60_000 }) {
  const at = url && key ? url.replace(/\/+$/, '').replace(/\/rest\/v1$/, '') + '/rest/v1/fighters' : null, head = { apikey: key, 'content-type': 'application/json', ...(key?.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) };
  const ask = async (q, o = {}) => { const r = await fetch(at + q, { ...o, headers: { ...head, ...o.headers }, signal: AbortSignal.timeout(3000) }); if (!r.ok) throw new Error(`fighters table answered ${r.status}`); return r; };
  // Each row: a fighter, one on one ("volt") or in a group ("volt+"), with rounds fought and rounds won.
  const all = new Map(), row = id => { let r = all.get(id); if (!r) all.set(id, r = { rounds: 0, wins: 0 }); return r; }; let ready = null, dirty = false, timer = 0, moaned = false;
  const moan = e => { if (!moaned) console.error('fighter totals are only kept until the next restart:', e.message); moaned = true; };
  // What was kept earlier is added to whatever has been counted since the start, once. If it can't be read, nothing is ever written over it.
  const load = () => ready ??= (async () => { const old = at ? await (await ask('?select=id,rounds,wins')).json() : await readFile(file, 'utf8').then(JSON.parse, e => { if (e.code === 'ENOENT') return []; throw e; }); for (const o of old) { const r = row(o.id); r.rounds += o.rounds; r.wins += o.wins; } })().catch(e => { ready = null; throw e; });
  async function save() {
    clearTimeout(timer); timer = 0; if (!dirty) return;
    try {
      await load(); dirty = false; const rows = [...all].map(([id, r]) => ({ id, ...r }));
      if (at) await ask('?on_conflict=id', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) });
      else { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file + '.new', JSON.stringify(rows)); await rename(file + '.new', file); }
    } catch (e) { dirty = true; moan(e); }
  }
  return {
    save,
    // list: [fighter, won] for everyone in one round.
    add(list) { for (const [c, won] of list) { if (!Object.hasOwn(CHARS, c)) continue; const r = row(c + (list.length > 2 ? '+' : '')); r.rounds++; if (won) r.wins++; } dirty = true; if (!timer) { timer = setTimeout(save, every); timer.unref?.(); } },
    async show() { await load().catch(moan); return Object.fromEntries([...all].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([id, r]) => [id, { ...r, percent: Math.round(r.wins / r.rounds * 100) }])); },
  };
}
