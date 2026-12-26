import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { start } from '../server.js';
import { ratings } from '../ratings.js';

const id = n => String(n).padStart(24, 'a'), temp = async t => { const d = await mkdtemp(path.join(os.tmpdir(), 'yodha-')); t.after(() => rm(d, { recursive: true, force: true })); return path.join(d, 'data', 'r.json'); };

test('stars and people are counted truly, over the web', async t => {
  const file = await temp(t), s = await start(0, { ratingsFile: file }); t.after(() => s.stop()); const at = `http://localhost:${s.port}`;
  const live = (i, headers) => fetch(`${at}/api/live?i=${i}`, { headers }), rate = (body, headers = {}) => fetch(`${at}/api/rate`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers });
  assert.deepEqual(await (await live(id(1))).json(), { on: 1, stars: { n: 0, avg: 0 } });
  await live(id(1)); assert.equal((await (await live(id(2))).json()).on, 2, 'the same visitor counts once');
  assert.equal((await (await live('<script>')).json()).on, 2);
  await live(id(9)); await fetch(`${at}/api/bye?i=${id(9)}`, { method: 'POST' }); assert.equal((await (await live(id(2))).json()).on, 2, 'closing the game counts at once');
  assert.deepEqual((await (await rate({ id: id(1), stars: 5 })).json()).stars, { n: 1, avg: 5 });
  assert.deepEqual((await (await rate({ id: id(2), stars: 2 })).json()).stars, { n: 2, avg: 3.5 });
  assert.deepEqual((await (await rate({ id: id(2), stars: 4 })).json()).stars, { n: 2, avg: 4.5 }, 'rating again changes the old one');
  for (const bad of ['', 'x', 'null', '[]', { id: id(3), stars: 6 }, { id: id(3), stars: 4.5 }, { id: id(3), stars: '5' }, { id: { a: 1 }, stars: 5 }, { stars: 5 }]) assert.equal((await rate(bad)).status, 400);
  assert.equal((await rate({ id: id(3), stars: 1 }, { origin: 'https://evil.example' })).status, 403);
  const app = await live(id(4), { origin: 'https://appassets.androidplatform.net' }); assert.equal(app.headers.get('access-control-allow-origin'), 'https://appassets.androidplatform.net');
  assert.equal((await fetch(at + '/api/nothing')).status, 404); assert.equal((await fetch(at + '/data/ratings.json')).status, 404);
  assert.ok(!(await readFile(file, 'utf8')).includes(id(1)), 'the code from the device is scrambled');
  const again = ratings({ file, url: '', key: '' }); assert.deepEqual((await again.live(null)).stars, { n: 2, avg: 4.5 }, 'kept after a restart');
});

test('people who leave stop counting, and one address can’t flood', async t => {
  const r = ratings({ file: await temp(t), url: '', key: '' }), now = Date.now();
  await r.live(id(1), 'a', now); await r.live(id(2), 'b', now + 60_000); assert.equal((await r.live(null, null, now + 80_000)).on, 1);
  for (let i = 0; i < 100; i++) await r.live(id(100 + i), 'c', now + 80_000); assert.equal((await r.live(null, null, now + 80_000)).on, 61);
  const codes = []; for (let i = 0; i < 14; i++) codes.push(await r.rate(id(i), 1, 'c')); assert.deepEqual(codes.slice(11), [200, 429, 429]);
});

test('the online table is used when it’s set, and its failures never show made-up numbers', async t => {
  const rows = new Map(); let down = false;
  const db = http.createServer(async (q, a) => {
    if (down || q.headers.apikey !== 'sb_secret_x') return a.writeHead(down ? 500 : 401).end(); const u = new URL(q.url, 'http://x'); assert.equal(u.pathname, '/rest/v1/ratings');
    if (q.method === 'HEAD') { const n = [...rows.values()].filter(s => 'eq.' + s === u.searchParams.get('stars')).length; return a.writeHead(n ? 206 : 200, { 'content-range': n ? `0-0/${n}` : '*/0' }).end(); }
    let s = ''; for await (const c of q) s += c; const m = JSON.parse(s); rows.set(m.id, m.stars); a.writeHead(201).end();
  }); await new Promise(ok => db.listen(0, ok)); t.after(() => { db.closeAllConnections(); db.close(); });
  const o = { url: `http://localhost:${db.address().port}/`, key: 'sb_secret_x' }, r = ratings(o); assert.ok(r.lasting);
  assert.equal(await r.rate(id(1), 5), 200); assert.equal(await r.rate(id(2), 4), 200); assert.equal(await r.rate(id(2), 3), 200); assert.deepEqual((await r.live(null)).stars, { n: 2, avg: 4 });
  const off = ratings({ url: '', key: '', wiped: true }); assert.deepEqual(await off.live(id(1)), { on: 1 }); assert.equal(await off.rate(id(1), 5), 503);
  down = true; t.mock.method(console, 'error', () => {}); assert.equal(await r.rate(id(3), 1), 503); assert.deepEqual((await r.live(null)).stars, { n: 2, avg: 4 });
  assert.deepEqual(await ratings(o).live(id(1)), { on: 1 });
});

test('a full server says so, lets people back in, and never shuts out the CPU fights', async t => {
  const { default: WebSocket } = await import('ws'); process.env.MAX_PLAYERS = '2'; t.after(() => { delete process.env.MAX_PLAYERS; });
  const s = await start(0, { ratingsFile: await temp(t) }); t.after(() => s.stop());
  const mk = async m => { const w = new WebSocket(`ws://localhost:${s.port}`); await new Promise(ok => w.on('open', ok)); const got = new Promise(ok => w.on('message', d => { const x = JSON.parse(d); if (x.t === 'joined' || x.t === 'err') ok(x); })); w.send(JSON.stringify(m)); return Object.assign(await got, { w }); };
  const a = await mk({ t: 'create', name: 'A' }), b = await mk({ t: 'join', code: a.code, name: 'B' }); assert.equal(b.t, 'joined');
  assert.match((await mk({ t: 'join', code: a.code, name: 'C' })).msg, /full right now/); assert.match((await mk({ t: 'create', name: 'D' })).msg, /fight the CPU/); assert.equal(s.rooms.size, 1);
  assert.equal((await (await fetch(`http://localhost:${s.port}/api/live`)).json()).full, true);
  b.w.terminate(); await new Promise(ok => setTimeout(ok, 100)); assert.equal((await mk({ t: 'join', code: a.code, token: b.token, name: 'B' })).id, b.id);
});
