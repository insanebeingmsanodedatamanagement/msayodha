import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, DT } from '../shared/room.js';
import { Ahead, mine } from '../shared/ahead.js';
import { BTN } from '../shared/fight.js';

const seeded = s => () => (s = s * 16807 % 2147483647) / 2147483647;
// A player far from the server: everything takes `one` steps each way, give or take. Returns how far off their own fighter was, once the server had answered.
function far(one, wobble, secs, weapons = true, slick = false) {
  const rnd = seeded(7 + one), up = [], back = []; let now = 0, A = null, seen = { up: 0, back: 0 };
  const post = (q, name, m) => { const at = Math.max(seen[name], now + one + Math.floor(rnd() * (wobble + 1))); seen[name] = at; q.push([at, m]); };
  const r = new Room({ code: 'TEST', rng: seeded(3), settings: { bots: 0, weapons, map: slick ? 'lake' : 'roof' }, out: (id, m) => { if (id === null || id === 0) post(back, 'back', structuredClone(m)); } });
  r.add('A', 'a', 'volt'); r.add('B', 'b', 'titan'); r.handle(1, { t: 'ready', v: true }); r.handle(0, { t: 'start' }); r.left = 0.05; for (let i = 0; i < 6; i++) r.tick();
  const g = r.g; for (const f of g.fs) f.hp = 1e6; A = new Ahead(g.fs.map(f => [f.id, f.char, f.team]), 0, { weapons, slick }); A.rtt = one * 2 * DT;
  // What each step looked like here, to compare with what the server later says about the same step.
  const jumps = []; let own = null, input = { x: 0, z: 0, b: 0 }, next = 0, hop = false, answered = 0, replies = 0;
  for (now = 0; now < secs * 60; now++) {
    if (now >= next) { const a = rnd() * 6.28, k = rnd() < 0.2 ? 0 : 1; input = { x: Math.round(Math.cos(a) * k * 100) / 100, z: Math.round(Math.sin(a) * k * 100) / 100, b: [0, 0, BTN.up, BTN.up, BTN.block, BTN.jump, BTN.light, BTN.down, BTN.heavy][rnd() * 9 | 0] }; next = now + 6 + (rnd() * 25 | 0); const before = A.last ?? 0; hop = A.ok && A.f.st === 'idle' && !A.f.lag && input.b === BTN.up && !(before & BTN.up); post(up, 'up', { t: 'in', ...input, q: A.press(input.x, input.z, input.b) }); } else hop = false;
    A.run(DT + 1e-9); if (hop) { replies++; if (A.f.st === 'jump') answered++; }
    while (up[0]?.[0] <= now) r.handle(0, up.shift()[1]);
    r.tick(); g.left = 60;
    while (back[0]?.[0] <= now) { const m = back.shift()[1]; if (m.t === 'y') own = m; else if (m.t === 's' && own) { if (!own.off && mine({ st: own.v.at(-1), mv: own.v.at(-2) })) { const d = A.hear(own, m.s.f); if (d && now > 60) jumps.push(Math.hypot(d[0], d[2])); } own = null; } }
  }
  jumps.sort((a, b) => a - b); return { n: jumps.length, typical: jumps[jumps.length >> 1], bad: jumps[jumps.length * 0.95 | 0], replies, answered };
}

test('your own fighter moves at once, and what was shown matches what the server decides', () => {
  let jumps = 0;
  for (const [one, wobble] of [[3, 0], [6, 2], [12, 3]]) {
    const f = far(one, wobble, 40); console.log(`${Math.round(one * 2 / 0.06)} ms there and back:`, JSON.stringify(f));
    assert.ok(f.n > 300, 'it keeps running ahead'); assert.ok(f.typical < 0.03, 'nearly always exactly right'); assert.ok(f.bad < 0.6, 'and close otherwise'); assert.equal(f.answered, f.replies, 'a jump starts on the very next step'); jumps += f.replies;
  }
  assert.ok(jumps > 3, 'and that was really tried');
});
test('on ice too', () => { const f = far(6, 1, 30, false, true); assert.ok(f.n > 200 && f.typical < 0.03, JSON.stringify(f)); });
test('rubbish press numbers do no harm', () => {
  const seen = [], r = new Room({ code: 'TEST', settings: { bots: 1 }, out: (id, m) => { if (m.t === 'y') seen.push(m); } }); const me = r.add('A', 'a'); r.handle(me, { t: 'start' }); r.left = 0.01;
  for (const q of [1e99, -1, 'x', {}, null, NaN]) { r.handle(me, { t: 'in', x: 0, z: 0, b: 0, q }); for (let i = 0; i < 4; i++) r.tick(); } assert.ok(seen.length && seen.every(m => Number.isSafeInteger(m.q))); JSON.parse(JSON.stringify(seen));
});
