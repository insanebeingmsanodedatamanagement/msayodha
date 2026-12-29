import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { start } from '../server.js';

function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}`), got = [], waits = [];
  ws.on('message', d => {
    const m = JSON.parse(d); got.push(m);
    for (const w of [...waits]) if (w.f(m)) { waits.splice(waits.indexOf(w), 1); w.ok(m); }
  });
  return {
    ws, got, open: new Promise(r => ws.on('open', r)), closed: new Promise(r => ws.on('close', r)),
    send: m => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
    next: f => new Promise((ok, no) => { waits.push({ f, ok }); setTimeout(() => no(new Error('timed out: ' + f)), 7000).unref(); }),
  };
}

test('two friends join by code, play, drop and come back', async t => {
  const s = await start(); t.after(() => s.stop());
  const a = client(s.port), b = client(s.port);
  await Promise.all([a.open, b.open]);
  let w = a.next(m => m.t === 'joined'); a.send({ t: 'create', name: 'Ann' });
  const { code } = await w;
  w = b.next(m => m.t === 'joined'); b.send({ t: 'join', code: code.toLowerCase(), name: 'Bob' });
  const bob = await w;
  a.send('not json'); a.send('null');
  
  w = a.next(m => m.t === 'room' && m.players.some(p => p.ready)); b.send({ t: 'ready', v: true }); await w; 
  const r0 = a.next(m => m.t === 'round'); a.send({ t: 'start' }); await r0; for (const q of [a, b]) q.send({ t: 'skip' });
  await Promise.all([a, b].map(q => q.next(m => m.t === 's')));
  assert.ok(b.got.some(m => m.t === 'round'));

  w = a.next(m => m.t === 'room' && m.players.find(p => p.id === bob.id)?.on === false);
  b.ws.terminate(); await w;
  const b2 = client(s.port); await b2.open;
  w = b2.next(m => m.t === 'joined'); const r = b2.next(m => m.t === 'round');
  b2.send({ t: 'join', code, token: bob.token, name: 'Bob' });
  assert.equal((await w).id, bob.id); await r;
});

test('wrong codes get an error and kicked players are removed', async t => {
  const s = await start(); t.after(() => s.stop());
  const a = client(s.port), b = client(s.port);
  await Promise.all([a.open, b.open]);
  let w = b.next(m => m.t === 'err'); b.send({ t: 'join', code: 'ZZZZ' }); await w;
  w = a.next(m => m.t === 'joined'); a.send({ t: 'create', name: 'A' }); const { code } = await w;
  w = b.next(m => m.t === 'joined'); b.send({ t: 'join', code, name: 'B' }); const { id } = await w;
  w = b.next(m => m.t === 'kicked'); a.send({ t: 'kick', id }); await w; await b.closed;
  assert.equal(s.rooms.get(code).room.humans().length, 1);
});

test('files outside public and shared are not served', async t => {
  const s = await start(); t.after(() => s.stop());
  const get = p => fetch(`http://localhost:${s.port}${p}`).then(r => r.status);
  assert.deepEqual(await Promise.all(['/shared/room.js', '/server.js', '/shared/..%2fserver.js', '/lib/three/..%2fpackage.json', '/..%5cserver.js', '/%'].map(get)), [200, 404, 404, 404, 404, 404]);
});

test('internet that freezes without closing pauses the fight, then counts everyone back in', async t => {
  const s = await start(); t.after(() => s.stop());
  const a = client(s.port), b = client(s.port), c = client(s.port), all = [a, b, c]; await Promise.all(all.map(q => q.open));
  let w = a.next(m => m.t === 'joined'); a.send({ t: 'create', name: 'A' }); const { code } = await w;
  for (const q of [b, c]) { w = q.next(m => m.t === 'joined'); q.send({ t: 'join', code, name: 'Q' }); await w; }
  let quiet = false; const hb = setInterval(() => { for (const q of all) if (!(quiet && q === a)) q.send({ t: 'hb', k: 1 }); }, 500); t.after(() => clearInterval(hb));
  w = a.next(m => m.t === 'room' && m.players.filter(p => p.ready).length === 2); for (const q of [b, c]) q.send({ t: 'ready', v: true }); await w;
  await a.next(m => m.t === 'hb'); a.send({ t: 'start' }); await b.next(m => m.t === 'room' && m.phase === 'intro');
  const host = s.rooms.get(code).room.host; quiet = true;
  const held = await b.next(m => m.t === 'room' && m.paused); assert.ok(held.hold.wait); assert.equal(held.hold.back, 0);
  quiet = false; const back = await c.next(m => m.t === 'room' && m.hold?.back > 0); assert.ok(back.paused);
  await c.next(m => m.t === 'room' && !m.paused); assert.equal(s.rooms.get(code).room.host, host, 'the host keeps the room');
});

test('pages carry safety headers, and other websites cannot connect', async t => {
  const s = await start(); t.after(() => s.stop());
  const r = await fetch(`http://localhost:${s.port}/`), csp = r.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self' 'sha256-/); assert.match(csp, /frame-ancestors 'none'/); assert.ok(!/script-src[^;]*unsafe-inline/.test(csp)); assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  const tryFrom = origin => new Promise(ok => { const w = new WebSocket(`ws://localhost:${s.port}`, { origin }); w.on('open', () => { w.close(); ok('open'); }); w.on('error', () => ok('refused')); });
  assert.deepEqual(await Promise.all([`http://localhost:${s.port}`, 'https://evil.example', 'null', 'https://appassets.androidplatform.net'].map(tryFrom)), ['open', 'refused', 'refused', 'open']);
});

test('guessing room codes is cut off, even for a code that exists', async t => {
  const s = await start(); t.after(() => s.stop());
  const a = client(s.port), b = client(s.port); await Promise.all([a.open, b.open]);
  let w = a.next(m => m.t === 'joined'); a.send({ t: 'create', name: 'A' }); const { code } = await w;
  for (let i = 0; i < 8; i++) { w = b.next(m => m.t === 'err'); b.send({ t: 'join', code: 'ZZZZ' }); assert.match((await w).msg, /no room/); }
  w = b.next(m => m.t === 'err'); b.send({ t: 'join', code }); assert.match((await w).msg, /Too many/);
});

test('rubbish messages in every phase never stop the server or the match', async t => {
  const s = await start(); t.after(() => s.stop());
  const a = client(s.port), b = client(s.port); await Promise.all([a.open, b.open]);
  let w = a.next(m => m.t === 'joined'); a.send({ t: 'create', name: 'A' }); const { code } = await w;
  w = b.next(m => m.t === 'joined'); b.send({ t: 'join', code, name: 'B' }); await w;
  const src = await import('node:fs/promises').then(f => f.readFile(new URL('../shared/room.js', import.meta.url), 'utf8'));
  const kinds = [...new Set([...src.matchAll(/case '(\w+)'|m\.t === '(\w+)'|^ {4,8}(\w+): /gm)].map(m => m[1] ?? m[2] ?? m[3])), 'create', 'join', 'hb', 'in', 'start', 'ready', '__proto__', 'constructor'].filter(k => k !== 'leave' && k !== 'kick');
  const odd = [null, undefined, -1, 1e308, NaN, 'x'.repeat(300), '__proto__', {}, [], [[]], true, { toString: 1 }, { id: { id: 1 } }, 0.5, ''], keys = ['id', 'k', 'v', 'char', 'name', 'map', 'team', 'to', 'x', 'z', 'i', 'b', 'n', 'mode', 'settings', 'set', 'e', 'q', 'seq', 'on', 'code', 'token'];
  let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n;
  const burst = async n => { for (let i = 0; i < n; i++) { const m = { t: kinds[rnd(kinds.length)] }; for (let k = 0; k < 4; k++) m[keys[rnd(keys.length)]] = odd[rnd(odd.length)]; (rnd(2) ? a : b).send(m); if (i % 100 === 99) await new Promise(r => setTimeout(r, 1000)); } };
  await burst(300); a.send({ t: 'start' }); await burst(400);
  const d = client(s.port); await d.open; d.send({ t: 'create', name: { toString: 1 } }); d.send({ t: 'create', name: [], char: {} });
  const c = client(s.port); await c.open; w = c.next(m => m.t === 'joined'); c.send({ t: 'create', name: 'C' }); await w;
  assert.ok(s.rooms.has(code), 'the room is still running'); assert.ok(!('polluted' in {}));
});

test('closing the game by accident: the menu can ask for the place, and only the right token gets it', async t => {
  const s = await start(); t.after(() => s.stop()); const a = client(s.port), b = client(s.port); await Promise.all([a.open, b.open]);
  let w = a.next(m => m.t === 'joined'); a.send({ t: 'create', name: 'A' }); const { code } = await w; w = b.next(m => m.t === 'joined'); b.send({ t: 'join', code, name: 'B' }); const { token, id } = await w;
  w = a.next(m => m.t === 'room' && m.players.some(p => p.ready)); b.send({ t: 'ready', v: true }); await w; w = a.next(m => m.t === 'room' && m.phase === 'intro'); a.send({ t: 'start' }); await w;
  w = a.next(m => m.t === 'room' && m.paused); b.ws.terminate(); await w;
  const ask = body => fetch(`http://localhost:${s.port}/api/seat`, { method: 'POST', body: JSON.stringify(body) }).then(r => r.json());
  const at = await ask({ code, token }); assert.ok(at.ok && at.busy && at.left > 30 && !at.next);
  for (const bad of [{ code, token: 'x' }, { code: 'ZZZZ', token }, { code }, {}, null, { code: {}, token: [] }]) assert.deepEqual(await ask(bad), { ok: false });
  const c = client(s.port); await c.open; w = c.next(m => m.t === 'joined'); const live = a.next(m => m.t === 'room' && !m.paused); c.send({ t: 'join', code, token, name: 'B' }); assert.equal((await w).id, id); await live;
});
