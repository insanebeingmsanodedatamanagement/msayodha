import test from 'node:test';
import assert from 'node:assert/strict';
import { Fight, CHARS, think, BTN, ARENA, CINE, cineLen, LOST, THROW, SLIP, MOVES } from '../shared/fight.js';
import { Room, DT, cleanName, MAPS, BACK, WAIT } from '../shared/room.js';

const seeded = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const run = (g, secs, inp = {}) => { for (let i = 0; i < secs * 60; i++) { g.step(DT, inp); for (const k in inp) inp[k] = { ...inp[k], p: 0 }; } };
const duel = (a = 'volt', b = 'titan', d = 1.2) => { const g = new Fight([{ id: 0, char: a, team: 0 }, { id: 1, char: b, team: 1 }], seeded(1)); g.fs[0].x = -d / 2; g.fs[1].x = d / 2; g.fs.forEach(f => { f.z = 0; }); g.fs[0].yaw = Math.PI / 2; g.fs[1].yaw = -Math.PI / 2; return g; };
// Everyone skips the entrances, then the fight has been going for a few seconds.
const begin = r => { r.tick(); for (const p of r.humans()) r.handle(p.id, { t: 'skip' }); for (let i = 0; i < 300; i++) r.tick(); };
const tap = b => ({ x: 0, z: 0, b, p: b });

function sim(chars, skills, seed) {
  const g = new Fight(chars.map((char, id) => ({ id, char, team: id })), seeded(seed));
  for (let i = 0; i < 60 * 260 && !g.over; i++) {
    const inp = {};
    for (const f of g.fs) if (g.alive(f.id)) inp[f.id] = think(g, f.id, skills[f.id], DT);
    g.step(DT, inp);
    for (const f of g.fs) assert.ok(Math.hypot(f.x, f.z) <= ARENA + 0.9 && Number.isFinite(f.x + f.y + f.z + f.hp) && f.y >= 0);
    if (i % 2) g.snap();
  }
  assert.ok(g.over, 'round ended');
  return g;
}

test('a round won with full health is called perfect, and only then', () => {
  for (const [lost, quits, want] of [[0, false, true], [1, false, false], [0, true, false]]) {
    const g = duel(), seen = []; g.fs[0].hp -= lost;
    if (quits) g.leave(1); else { g.fs[1].hp = 0; g.set(g.fs[1], 'ko'); }
    for (let i = 0; i < 60; i++) { g.step(DT, {}); seen.push(...g.ev.splice(0)); }
    assert.equal(seen.filter(e => e[0] === 'perfect' && e[1] === 0).length, want ? 1 : 0);
  }
});

test('every matchup finishes; hard CPUs beat easy ones', () => {
  const K = Object.keys(CHARS), wins = Object.fromEntries(K.map(k => [k, 0]));
  let time = 0, n = 0, hard = 0, h = 0;
  for (const a of K) for (const b of K) for (let s = 0; s < 4; s++) {
    if (a !== b) { const g = sim([a, b], [0.7, 0.7], s * 31 + n); if (g.winner !== null) wins[[a, b][g.winner]]++; time += g.t; n++; }
    const g = sim([a, b], [1, 0.08], s * 77 + 5); h++; if (g.winner === 0) hard++;
  }
  console.log('wins', JSON.stringify(wins), 'avg round', (time / n).toFixed(1) + 's', `hard beat easy ${hard}/${h}`);
  assert.ok(hard / h > 0.8);
  for (const k of K) assert.ok(wins[k] / (n * 2 / K.length) > 0.25 && wins[k] / (n * 2 / K.length) < 0.75, `${k} is unbalanced`);
});

test('six-way fights finish', () => { for (let s = 0; s < 5; s++) sim(['volt', 'ember', 'shade', 'titan', 'volt', 'shade'], Array(6).fill(0.5), s); });

test('light chain combos and deals damage', () => {
  const g = duel();
  run(g, 0.2, { 0: tap(1) }); run(g, 0.3, { 0: tap(1) }); run(g, 0.5, { 0: tap(1) });
  assert.equal(g.fs[1].combo, 3);
  assert.equal(g.fs[1].st === 'fly' || g.fs[1].st === 'down', true);
});

test('attacks connect even when facing directly away', () => {
  for (const b of [BTN.light, BTN.heavy]) { const g = duel(); g.fs[0].yaw = -Math.PI / 2; run(g, 0.6, { 0: tap(b) }); assert.ok(g.fs[1].hp < CHARS.titan.hp); }
});

test('blocking saves health, throws beat blocking, late blocks parry', () => {
  let g = duel();
  run(g, 0.3, { 1: { x: 0, z: 0, b: BTN.block, p: 0 } });
  const inp = { 0: tap(2), 1: { x: 0, z: 0, b: BTN.block, p: 0 } };
  run(g, 0.5, inp);
  assert.ok(g.fs[1].hp > g.fs[1].c.hp - 6);
  g = duel(); run(g, 0.3, { 1: { x: 0, z: 0, b: BTN.block, p: 0 } });
  run(g, 1.8, { 0: { x: 0, z: 0, b: BTN.block | 1, p: 1 }, 1: { x: 0, z: 0, b: BTN.block, p: 0 } });
  assert.ok(g.fs[1].hp < g.fs[1].c.hp - 10);
  g = duel(); run(g, 0.1, { 0: tap(2) }); run(g, 0.15, { 1: { x: 0, z: 0, b: BTN.block, p: 0 } });
  assert.equal(g.fs[0].st, 'broken');
});

test('in a group an ultimate stops only the two in it', () => {
  const K = Object.keys(CHARS).slice(0, 4), g = new Fight(K.map((char, id) => ({ id, char, team: id })), seeded(3)), [a, b, c, d] = g.fs;
  Object.assign(a, { x: -0.6, z: 0, yaw: Math.PI / 2 }); Object.assign(b, { x: 0.6, z: 0 }); Object.assign(c, { x: -3, z: 3 }); Object.assign(d, { x: 3, z: 3 });
  g.startCine(a, b); assert.equal(g.cine, null); assert.equal(g.snap().d.length, 1); const hp = b.hp, x = c.x, t = g.t;
  run(g, 1, { 2: { x: 1, z: 0, b: 0, p: 0 }, 0: { x: 1, z: 0, b: 0, p: 0 } }); assert.ok(g.t > t + 0.9); assert.ok(c.x > x + 1, 'others keep moving'); assert.equal(a.st, 'cine'); assert.ok(!g.foes(d).includes(b));
  g.startCine(c, d); assert.equal(g.duels.length, 2, 'two at once is fine'); run(g, CINE - 0.9); assert.ok(b.hp < hp); assert.notEqual(a.st, 'cine'); run(g, 1.2); assert.equal(g.duels.length, 0);
  // The last few seconds of a round wait for it.
  g.left = 0.5; g.startCine(a, b); run(g, 2); assert.equal(g.decided ?? false, false); run(g, CINE); assert.ok(g.decided || g.over);
  a.st === 'ko' || (g.fs.forEach(f => { f.st = 'idle'; }), c.st = d.st = 'ko', g.startCine(a, b), assert.ok(g.cine));
});

test('ice spikes freeze and can be jumped; the crescent goes through two people and over a crouch', () => {
  const shot = (c, foe, n = 1) => { const g = duel(c, 'volt', 2.6); if (n > 1) { const h = new Fight([{ id: 0, char: c, team: 0 }, { id: 1, char: 'volt', team: 1 }, { id: 2, char: 'volt', team: 1 }], seeded(1)); h.fs.forEach((f, i) => Object.assign(f, { x: i * 2 - 2, z: 0, yaw: i ? -Math.PI / 2 : Math.PI / 2 })); run(h, 1, { 0: tap(BTN.power) }); return h; } run(g, 0.9, { 0: tap(BTN.power), 1: foe ?? { x: 0, z: 0, b: 0, p: 0 } }); return g; };
  const full = CHARS.volt.hp; let g = shot('frost'); assert.ok(g.fs[1].hp < full); assert.equal(g.fs[1].st, 'hit', 'still frozen');
  const up = duel('frost', 'volt', 2.6); run(up, 0.18, { 0: tap(BTN.power) }); run(up, 0.7, { 1: tap(BTN.up) }); assert.equal(up.fs[1].hp, full, 'jumped');
  assert.ok(shot('ronin').fs[1].hp < full); assert.equal(shot('ronin', { x: 0, z: 0, b: BTN.down, p: 0 }).fs[1].hp, full, 'ducked');
  g = shot('ronin', null, 2); assert.ok(g.fs[1].hp < full && g.fs[2].hp < full, 'both hit');
});

test('an attack starts on the very next step, and a spent one gives way to dodging', () => {
  for (const [b, mv] of [[BTN.light, 'l1'], [BTN.heavy, 'h'], [BTN.power, 'volt']]) { const g = duel('volt', 'titan', 5); g.step(DT, { 0: tap(b) }); assert.equal(g.fs[0].mv, mv); }
  const g = duel('volt', 'titan', 5); run(g, 0.25, { 0: tap(BTN.heavy) }); run(g, 0.12, { 0: tap(BTN.jump) }); assert.equal(g.fs[0].st, 'dodge');
});

test('an ultimate plays its cutscene, then lands', () => {
  for (const c of Object.keys(CHARS)) {
    const g = duel(c, 'titan'); g.fs[0].meter = 100;
    run(g, 0.5, { 0: tap(8) });
    assert.equal(g.cine?.k, c);
    assert.equal(g.fs[1].hp, CHARS.titan.hp);
    run(g, cineLen(c));
    assert.equal(g.cine, null);
    assert.ok(g.fs[1].hp < 95);
  }
});

test('teammates cannot hurt each other', () => {
  const g = new Fight([{ id: 0, char: 'titan', team: 0 }, { id: 1, char: 'volt', team: 0 }, { id: 2, char: 'volt', team: 1 }], seeded(2));
  g.fs[1].x = g.fs[0].x + 0.9; g.fs[1].z = g.fs[0].z;
  run(g, 1, { 0: tap(4) });
  assert.equal(g.fs[1].hp, CHARS.volt.hp);
});

test('a CPU match runs from lobby to final', () => {
  const r = new Room({ out() {}, rng: seeded(4), settings: { bots: 3 } });
  const me = r.add('Me', 'tok', 'shade');
  r.handle(me, { t: 'start' });
  for (let i = 0; i < 60 * 1500 && r.phase !== 'final'; i++) r.tick();
  assert.equal(r.phase, 'final');
  assert.equal(r.players.get(r.winners[0]).wins, 2);
});

test('roster: CPUs make way, host passes on, only the host changes settings', () => {
  const r = new Room({ out() {}, settings: { bots: 5 } });
  const ids = Array.from({ length: 6 }, (_, i) => r.add('Sam', 't' + i));
  assert.equal(new Set(ids).size, 6);
  assert.equal(new Set([...r.players.values()].map(p => p.name)).size, 6);
  assert.equal(r.add('Late', 'x'), null);
  r.handle(ids[1], { t: 'set', k: 'wins', v: 3 }); assert.equal(r.settings.wins, 2);
  r.handle(ids[0], { t: 'char', v: '__proto__' }); assert.ok(CHARS[r.players.get(ids[0]).char]);
  r.drop(ids[0], true);
  assert.equal(r.host, ids[1]);
  assert.equal(r.humans().length, 5);
  assert.equal(cleanName('  a\n\tb  '), 'a b');
});

test('joining mid-fight takes over a CPU when the room is full', () => {
  const r = new Room({ out() {}, settings: { bots: 5 } });
  r.handle(r.add('A', 'a'), { t: 'start' });
  begin(r);
  assert.equal(r.phase, 'play');
  const id = r.add('B', 'b');
  assert.equal(r.players.size, 6);
  assert.ok(r.g.by[id]);
});

const friends = n => { const said = [], r = new Room({ code: 'TEST', out: (id, m) => said.push([id, m]), settings: { bots: 0, wins: 3 } }), ids = Array.from({ length: n }, (_, i) => r.add('P' + i, 't' + i)); for (const i of ids) r.handle(i, { t: 'ready', v: true }); r.handle(ids[0], { t: 'start' }); r.tick(); for (const i of ids) r.handle(i, { t: 'skip' }); const wait = s => { for (let i = 0; i < s * 60; i++) r.tick(); }; wait(4.7); assert.equal(r.phase, 'play'); return { r, ids, wait, said, notes: () => said.filter(x => x[1].t === 'note').map(x => x[1].msg) }; };

test('against the CPU a pause lasts as long as you like', () => {
  const r = new Room({ out() {}, settings: { bots: 1 } }), a = r.add('A', 'a'); r.handle(a, { t: 'start' }); begin(r);
  r.handle(a, { t: 'pause', v: true }); const t = r.g.t; for (let i = 0; i < 6000; i++) r.tick(); assert.equal(r.g.t, t);
  r.handle(a, { t: 'pause', v: false }); r.tick(); assert.ok(r.g.t > t);
  r.handle(a, { t: 'restart' }); assert.equal(r.phase, 'intro'); assert.equal(r.n, 1);
});

test('online anyone can pause for everyone, five times each, and only they or the host can end it', () => {
  const { r, ids: [host, b, c], wait, notes } = friends(6);
  r.handle(b, { t: 'pause', v: true }); assert.ok(r.paused); const t = r.g.t;
  r.handle(c, { t: 'pause', v: false }); wait(5); assert.equal(r.g.t, t, 'someone else cannot end it');
  r.handle(b, { t: 'pause', v: false }); wait(2.5); assert.equal(r.g.t, t, 'there is a count in'); wait(0.7); assert.ok(r.g.t > t); assert.equal(r.paused, false);
  const t2 = r.g.t; r.handle(c, { t: 'pause', v: true }); assert.equal(r.paused, false, 'not in the same breath as another'); wait(1.6); assert.ok(r.paused, 'but a moment later it stops for everyone'); assert.ok(r.g.t - t2 < 1.6); assert.equal(r.hold.by, c);
  r.handle(c, { t: 'pause', v: false }); wait(1); r.handle(b, { t: 'pause', v: true }); assert.equal(r.hold.back, 0, 'stopped again during 3, 2, 1'); assert.equal(r.hold.by, b); r.handle(b, { t: 'pause', v: false }); wait(3.2); assert.equal(r.paused, false);
  r.cool = 0; r.handle(b, { t: 'pause', v: true }); r.handle(host, { t: 'pause', v: false }); wait(3.2); assert.equal(r.paused, false, 'the host can end it');
  r.cool = 0; for (let i = 0; i < 2; i++) { r.cool = 0; r.handle(b, { t: 'pause', v: true }); r.handle(b, { t: 'pause', v: false }); wait(3.2); } r.cool = 0; r.handle(b, { t: 'pause', v: true }); assert.equal(r.paused, false, 'five each'); assert.match(notes().at(-1), /all your pauses/);
  r.handle(c, { t: 'pause', v: true }); assert.ok(r.paused, 'others still have theirs');
});

test('alone in an online room, pausing is free until a friend is back', () => {
  const { r, ids: [a, b], wait } = friends(2); r.settings.bots = 1; r.handle(a, { t: 'start' }); wait(5); r.drop(b, true);
  for (let i = 0; i < 6; i++) { r.handle(a, { t: 'pause', v: true }); assert.ok(r.paused); const t = r.g.t; wait(40); assert.equal(r.g.t, t); r.handle(a, { t: 'pause', v: false }); assert.equal(r.paused, false); }
  r.handle(a, { t: 'pause', v: true }); r.rejoin('t1'); wait(0.1); assert.ok(r.hold); wait(64); assert.equal(r.paused, false);
});
test('online nobody can start until every friend is ready; a rematch asks again', () => {
  const r = new Room({ code: 'ABCD', out() {}, settings: { bots: 1, wins: 1 } }), a = r.add('A', 'a'), b = r.add('B', 'b'), c = r.add('C', 'c'), go = () => r.handle(a, { t: 'start' });
  go(); assert.equal(r.phase, 'lobby'); r.handle(b, { t: 'ready', v: true }); go(); assert.equal(r.phase, 'lobby', 'one is not enough'); r.handle(c, { t: 'ready', v: true }); r.handle(b, { t: 'ready', v: false }); go(); assert.equal(r.phase, 'lobby', 'minds can change');
  r.handle(b, { t: 'ready', v: 'yes' }); go(); assert.equal(r.phase, 'lobby'); r.handle(b, { t: 'ready', v: true }); go(); assert.equal(r.phase, 'intro');
  begin(r); Object.defineProperty(r.g, 'winner', { value: r.team(r.players.get(a)) }); r.endRound(); assert.equal(r.phase, 'final'); go(); assert.equal(r.phase, 'final', 'asked again'); r.handle(b, { t: 'ready', v: true }); r.drop(c, true); go(); assert.equal(r.phase, 'intro', 'nobody waits for someone who left');
  r.handle(a, { t: 'restart' }); assert.equal(r.phase, 'intro'); assert.equal(r.n, 1);
});
test('emotes: everyone sees them, not too often, players only, and they never touch the fight', () => {
  const { r, ids: [a, b], wait, said } = friends(2), seen = () => said.filter(x => x[1].t === 'emote').map(x => x[1]);
  const was = JSON.stringify(r.g.snap(true)); r.handle(a, { t: 'emote', v: 'laugh' }); assert.equal(JSON.stringify(r.g.snap(true)), was);
  assert.deepEqual(seen(), [{ t: 'emote', id: a, v: 'laugh' }]); assert.equal(said.at(-1)[0], null);
  r.handle(a, { t: 'emote', v: 'bow' }); assert.equal(seen().length, 1, 'too soon'); r.handle(b, { t: 'emote', v: 'bow' }); assert.equal(seen().length, 2, 'each has their own wait');
  wait(1.6); for (const v of ['nope', '__proto__', null, 4]) r.handle(a, { t: 'emote', v }); assert.equal(seen().length, 2);
  r.handle(a, { t: 'pause', v: true }); r.handle(a, { t: 'emote', v: 'nice' }); assert.equal(seen().length, 2, 'not while paused');
  r.handle(a, { t: 'pause', v: false }); wait(3.2); r.handle(a, { t: 'lobby' }); r.handle(a, { t: 'emote', v: 'nice' }); assert.equal(seen().length, 3, 'works in the room too');
  r.settings.bots = 1; r.syncBots(); const cpu = [...r.players.values()].find(p => p.bot); r.handle(cpu.id, { t: 'emote', v: 'nice' }); assert.equal(seen().length, 3);
});
test('a pause ends by itself, or when the player who asked for it leaves', () => {
  const { r, ids: [host, b, c], wait } = friends(4);
  r.handle(b, { t: 'pause', v: true }); wait(59); assert.ok(r.paused); wait(4.5); assert.equal(r.paused, false);
  r.cool = 0; r.handle(c, { t: 'pause', v: true }); r.drop(c, true); wait(3.2); assert.equal(r.paused, false);
  r.cool = 0; r.handle(host, { t: 'pause', v: true }); r.drop(host, true); assert.equal(r.host, b); wait(3.2); assert.equal(r.paused, false);
});

test('leaving mid-match puts that player out, tells the others, and the match goes on without a CPU', () => {
  const { r, ids: [a, b, c], wait, notes, said } = friends(4);
  r.drop(b, true); assert.equal(r.paused, false); assert.match(notes().at(-1), /P1 left the match/); assert.equal(r.g.by[b].st, 'ko'); const t = r.g.t; wait(0.5); assert.ok(r.g.t > t);
  r.drop(a, true); assert.equal(r.host, c); wait(0.1); r.drop(c, true); wait(5); assert.equal(r.phase, 'final', 'the last one here has won'); assert.deepEqual(r.winners, [3]);
  wait(BACK + 1); assert.equal(r.phase, 'lobby'); assert.deepEqual(r.gone.map(g => g.name).sort(), ['P0', 'P1', 'P2']); assert.equal(r.players.size, 1); assert.equal(said.at(-1)[1].gone.length, 3);
});

test('a lost connection stops the match for a while, up to three times', () => {
  const one = friends(3), [a, b] = one.ids; one.r.drop(b, false); assert.ok(one.r.hold.wait); const t = one.r.g.t; one.wait(15); assert.equal(one.r.g.t, t);
  assert.equal(one.r.rejoin('t1'), b); one.wait(3.2); assert.ok(one.r.g.t > t); assert.notEqual(one.r.g.by[b].st, 'ko');
  for (let i = 0; i < 2; i++) { one.r.drop(b, false); assert.ok(one.r.hold.wait); one.r.rejoin('t1'); one.wait(3.2); assert.notEqual(one.r.g.by[b].st, 'ko'); }
  one.r.drop(b, false); assert.equal(one.r.g.by[b].st, 'ko', 'a fourth time puts them out'); assert.equal(one.r.rejoin('t1'), b); assert.equal(one.r.players.get(b).left, false, 'but they can fight the next round');
  const two = friends(2); two.r.drop(two.ids[0], false); two.wait(WAIT + 4); assert.equal(two.r.g.by[two.ids[0]].st, 'ko'); two.wait(4); assert.equal(two.r.phase, 'final'); assert.deepEqual(two.r.winners, [two.ids[1]]);
  const three = friends(3); three.r.drop(three.ids[1], false); three.r.drop(three.ids[2], false); three.r.rejoin('t1'); assert.equal(three.r.hold.by, three.ids[2], 'waits for everyone'); assert.equal(three.r.hold.back, 0); three.r.handle(three.ids[0], { t: 'pause', v: false }); three.wait(3.2); assert.equal(three.r.paused, false, 'the host can carry on without them');
});

test('leaving in the middle of an ultimate frees the other player', () => {
  const { r, ids: [a, b], wait } = friends(3), g = r.g; g.startCine(g.by[a], g.by[b]); wait(1); r.drop(a, true); assert.equal(g.duels.length, 0); assert.equal(g.by[b].st, 'idle');
  const z = friends(2), h = z.r.g; h.startCine(h.by[z.ids[0]], h.by[z.ids[1]]); r.tick(); z.r.drop(z.ids[1], true); assert.equal(h.cine, null); z.wait(5); assert.equal(z.r.phase, 'final');
});

test('weapons: drawn, kept as long as you like, knocked away by a parry, and can be switched off', () => {
  const g = duel(); run(g, 1, { 0: { x: 0, z: 0, b: BTN.arm, p: BTN.arm } }); assert.ok(g.fs[0].arm);
  run(g, 60); assert.ok(g.fs[0].arm, 'no time limit'); run(g, 1, { 0: tap(BTN.arm) }); assert.ok(!g.fs[0].arm, 'put away again');
  const w = duel(); run(w, 0.2, { 0: { x: 0, z: 1, b: BTN.arm, p: BTN.arm } }); assert.ok(w.fs[0].arm); assert.equal(w.fs[0].st, 'idle'); assert.ok(Math.hypot(w.fs[0].vx, w.fs[0].vz) > 2, 'drawing never slows you down');
  const k = duel(); run(k, 0.05, { 0: tap(BTN.heavy) }); const mv = k.fs[0].mv, seq = k.fs[0].seq; run(k, 0.05, { 0: tap(BTN.arm) }); assert.ok(k.fs[0].arm && k.fs[0].mv === mv && k.fs[0].seq === seq, 'out in the middle of a kick, without breaking it');
  // Whatever the exact timing window is, some well-timed block must knock it away, and it comes back later.
  let knocked = null;
  for (let w = 0; w < 40 && !knocked; w++) { const p = duel('volt', 'titan', 1); run(p, 1, { 0: tap(BTN.arm) }); assert.ok(p.fs[0].arm); for (let i = 0; i < 60; i++) p.step(DT, { 0: i ? { x: 0, z: 0, b: 0, p: 0 } : tap(BTN.light), 1: i < w ? { x: 0, z: 0, b: 0, p: 0 } : { x: 0, z: 0, b: BTN.block, p: i === w ? BTN.block : 0 } }); if (p.ev.some(e => e[0] === 'disarm')) knocked = p; }
  assert.ok(knocked, 'a parry disarms'); assert.ok(!knocked.fs[0].arm); run(knocked, 1, { 0: tap(BTN.arm) }); assert.ok(!knocked.fs[0].arm, 'not straight back'); run(knocked, LOST + 1); run(knocked, 1, { 0: tap(BTN.arm) }); assert.ok(knocked.fs[0].arm);
  const off = new Fight([{ id: 0, char: 'volt', team: 0 }, { id: 1, char: 'ember', team: 1 }], Math.random, { weapons: false }); run(off, 1, { 0: { x: 0, z: 0, b: BTN.arm, p: BTN.arm } }); assert.ok(!off.fs[0].arm);
});

test('random map never repeats, and practice never ends', () => {
  const r = new Room({ out() {}, settings: { bots: 1, map: 'random' } }), a = r.add('A', 'a'); let was = r.map;
  for (let i = 0; i < 12; i++) { r.handle(a, { t: 'start' }); assert.ok(MAPS[r.map]); assert.notEqual(r.map, was); was = r.map; r.handle(a, { t: 'lobby' }); }
  for (const dummy of ['stand', 'high', 'low', 'block']) { const q = new Room({ out() {}, practice: true, settings: { bots: 1 } }), me = q.add('A', 'a'); q.dummy = dummy; q.handle(me, { t: 'start' }); for (let i = 0; i < 60 * 40; i++) { if (i % 25 === 0) q.handle(me, { t: 'in', x: 0, z: 0, b: i % 50 ? BTN.light : 0 }); q.tick(); } assert.equal(q.phase, 'play'); assert.equal(q.n, 1); }
});

test('W jumps even while moving, and Space with a direction still dodges', () => {
  const g = duel(); run(g, 0.05, { 0: { x: 1, z: 0, b: BTN.up, p: BTN.up } }); assert.equal(g.fs[0].st, 'jump');
  const d = duel(); run(d, 0.05, { 0: { x: 1, z: 0, b: BTN.jump, p: BTN.jump } }); assert.equal(d.fs[0].st, 'dodge');
});

test('after an online match everyone lands back in the same room', () => {
  const r = new Room({ code: 'ABCD', out() {}, settings: { bots: 0, wins: 1 } }), a = r.add('A', 'a'), b = r.add('B', 'b');
  r.handle(b, { t: 'ready', v: true }); r.handle(a, { t: 'start' }); begin(r);
  Object.defineProperty(r.g, 'winner', { value: r.team(r.players.get(a)) }); r.endRound(); assert.equal(r.phase, 'final');
  for (let i = 0; i < 60 * (BACK + 1); i++) r.tick();
  assert.equal(r.phase, 'lobby'); assert.deepEqual(r.humans().map(p => p.id), [a, b]); assert.equal(r.code, 'ABCD');
});

test('the host can add, change and remove single CPUs; guests cannot', () => {
  const r = new Room({ code: 'ABCD', out() {}, settings: { bots: 2 } }), a = r.add('A', 'a'), b = r.add('B', 'b'), bots = () => [...r.players.values()].filter(p => p.bot), [x, y] = bots();
  r.handle(b, { t: 'kick', id: x.id }); r.handle(b, { t: 'char', id: x.id, v: 'titan' }); const before = x.char; assert.equal(bots().length, 2); assert.equal(x.char, before);
  r.handle(a, { t: 'char', id: x.id, v: 'ember' }); assert.equal(x.char, 'ember');
  r.handle(a, { t: 'char', id: b, v: 'titan' }); assert.notEqual(r.players.get(a).char === 'titan' && r.players.get(b).char === 'titan', true);
  r.handle(a, { t: 'kick', id: x.id }); assert.deepEqual(bots().map(p => p.id), [y.id]); assert.equal(r.settings.bots, 1);
  r.handle(a, { t: 'set', k: 'bots', v: 3 }); assert.equal(bots().length, 3);
});

test('height and reach decide what lands', () => {
  const tryIt = (mv, def, d = 1.1) => { const g = duel('volt', 'volt', d); run(g, 0.15, { 1: { x: 0, z: 0, b: def === 'duck' ? BTN.down : 0, p: 0 } }); if (def === 'jump') { g.set(g.fs[1], 'jump'); g.fs[1].y = 1.1; g.fs[1].vy = 1.5; }
    const hp = g.fs[1].hp; g.swing(g.fs[0], mv); run(g, 0.35, { 1: { x: 0, z: 0, b: def === 'duck' ? BTN.down : 0, p: 0 } }); return g.fs[1].hp < hp; };
  for (const mv of ['l1', 'l2', 'fp', 'bp', 'h', 'fk', 'bk', 'dp', 'dk']) assert.ok(tryIt(mv), `${mv} should hit someone standing there`);
  for (const mv of ['l1', 'bp', 'h', 'bk', 'throw']) assert.ok(!tryIt(mv, 'duck'), `${mv} should pass over a crouch`);
  for (const mv of ['fk', 'dp', 'dk']) assert.ok(tryIt(mv, 'duck'), `${mv} should reach a crouch`);
  for (const mv of ['dk', 'l1', 'dp', 'h']) assert.ok(!tryIt(mv, 'jump'), `${mv} should miss a jump`);
  for (const mv of ['l1', 'dp', 'bk', 'dk']) assert.ok(!tryIt(mv, '', 2.6), `${mv} should fall short`);
});

test('direction picks the attack', () => {
  const go = (x, b, p) => { const g = duel(); run(g, 0.05, { 0: { x, z: 0, b: b | p, p } }); return g.fs[0].mv; }, { light: L, heavy: K, down: D } = BTN;
  assert.deepEqual([go(0, 0, L), go(1, 0, L), go(-1, 0, L), go(0, D, L), go(0, 0, K), go(1, 0, K), go(-1, 0, K), go(0, D, K)], ['l1', 'fp', 'bp', 'dp', 'h', 'fk', 'bk', 'dk']);
  for (const [p, b, mv] of [[L, 0, 'ap'], [K, 0, 'air'], [K, D, 'slam']]) { const g = duel(); run(g, 0.2, { 0: { x: 0, z: 0, b: BTN.up, p: BTN.up } }); run(g, 0.05, { 0: { x: 0, z: 0, b: b | p, p } }); assert.equal(g.fs[0].mv, mv); }
});

test('heavier fighters are knocked back less', () => {
  const far = c => { const g = duel('volt', c, 1.1), x = g.fs[1].x; run(g, 0.7, { 0: { x: 1, z: 0, b: BTN.heavy, p: BTN.heavy } }); return g.fs[1].x - x; };
  assert.ok(far('titan') < far('shade'));
});

test('S walks and aims low, and never sits down', () => {
  let g = duel(); run(g, 0.4, { 0: { x: 0, z: 1, b: BTN.low, p: 0 } }); assert.equal(g.fs[0].st, 'idle'); assert.ok(g.fs[0].z > 0.8);
  g = duel(); run(g, 0.05, { 0: { x: 0, z: 1, b: BTN.low | BTN.heavy, p: BTN.heavy } }); assert.equal(g.fs[0].mv, 'dk');
});

test('entrances are skipped only when everyone wants to', () => {
  const r = new Room({ out() {}, settings: { bots: 0 } }), a = r.add('A', 'a'), b = r.add('B', 'b'); r.handle(b, { t: 'ready', v: true }); r.handle(a, { t: 'start' }); r.tick(); const was = r.left;
  r.handle(a, { t: 'skip' }); r.tick(); assert.ok(r.left > 2 && r.left < was, 'one of two is not enough');
  r.handle(b, { t: 'skip' }); assert.ok(r.left <= 1.4); assert.equal(r.phase, 'intro');
});

test('Kaal’s hook drags its catch to him, and Mayavi’s hands hit whoever stays put', () => {
  let g = duel('reaver', 'volt', 3.6); g.by[0].cd = 0; run(g, 0.9, { 0: tap(BTN.power) }); assert.ok(g.by[1].hp < CHARS.volt.hp); assert.ok(Math.hypot(g.by[0].x - g.by[1].x, g.by[0].z - g.by[1].z) < 1.7, 'reeled in');
  g = duel('hex', 'volt', 4); g.by[0].cd = 0; run(g, 1, { 0: tap(BTN.power) }); assert.ok(g.by[1].hp < CHARS.volt.hp);
});

test('hold J or K for a heavy attack; blocking, tapping and powers never set one off', () => {
  for (const c of Object.keys(CHARS)) for (const [b, k, arm] of [[BTN.light, 'H'], [BTN.heavy, 'K'], [BTN.light, 'X', true]]) {
    const g = duel(c, 'titan', 1.2); g.fs[0].arm = !!arm; const seen = new Set(); let p = b; for (let i = 0; i < 90; i++) { g.step(DT, { 0: { x: 0, z: 0, b, p } }); p = 0; seen.add(g.fs[0].mv); } assert.ok(seen.has(c + k), c + k); assert.ok(g.fs[1].hp < CHARS.titan.hp - 11, c + k + ' lands');
    const q = duel(c, 'titan', 1.2); q.fs[0].arm = !!arm; const s2 = new Set(); for (let i = 0; i < 90; i++) { q.step(DT, { 0: { x: 0, z: 0, b: i < 8 ? b : 0, p: i ? 0 : b } }); s2.add(q.fs[0].mv); } assert.ok(!s2.has(c + k), 'a tap stays light');
  }
});

test('a grab holds, then throws, for everyone alike; dodge, jump or grab back to get out', () => {
  const lost = [];
  for (const c of Object.keys(CHARS)) {
    const g = duel(c, 'volt', 1.0), [a, b] = g.fs, ev = []; let held = 0; const far = [];
    for (let i = 0; i < 150; i++) { g.step(DT, { 0: { x: 0, z: 0, b: i < 5 ? BTN.ult : 0, p: i ? 0 : BTN.ult }, 1: { x: 0, z: 0, b: BTN.block, p: i % 6 ? 0 : BTN.light * 0 } }); if (b.st === 'held') { held++; far.push(Math.hypot(b.x - a.x, b.z - a.z)); } ev.push(...g.snap().e); }
    assert.ok(ev.some(e => e[0] === 'grab'), c); assert.ok(held > SLIP * 60, c); assert.ok(ev.some(e => e[0] === 'hit' && e[8] === c + 'G')); assert.ok(Math.max(...far) < 1.4); lost.push((CHARS.volt.hp - b.hp) / CHARS[c].dmg); assert.ok(!['held'].includes(b.st)); assert.equal(a.hold ?? null, null);
  }
  assert.ok(Math.max(...lost) - Math.min(...lost) < 2.5, 'throws hurt about the same: ' + lost.map(n => n.toFixed(1)));
  const grabbed = (press, at) => { const g = duel('titan', 'volt', 1.0), b = g.fs[1]; let t = -1, out = false; for (let i = 0; i < 150; i++) { if (b.st === 'held' && t < 0) t = i; const now = t >= 0 && i === t + at; g.step(DT, { 0: { x: 0, z: 0, b: 0, p: i ? 0 : BTN.ult }, 1: { x: 0, z: 0, b: now ? press : 0, p: now ? press : 0 } }); out ||= g.snap().e.some(e => e[0] === 'escape'); } return [out, b.hp]; };
  for (const p of [BTN.jump, BTN.up, BTN.ult]) assert.deepEqual(grabbed(p, 12), [true, CHARS.volt.hp]); assert.equal(grabbed(BTN.light, 12)[0], false, 'punching does not free you'); assert.equal(grabbed(BTN.jump, 32)[0], false, 'too late');
  // Rolling, jumping and ducking all avoid being caught in the first place.
  for (const p of [BTN.jump, BTN.up]) { const g = duel('titan', 'volt', 1.0); run(g, 0.05, { 1: { x: 0, z: 0, b: p, p } }); run(g, 1, { 0: tap(BTN.ult) }); assert.equal(g.fs[1].hp, CHARS.volt.hp); }
  const d = duel('titan', 'volt', 1.0); run(d, 0.1, { 1: { x: 0, z: 0, b: BTN.down, p: 0 } }); run(d, 1, { 0: tap(BTN.ult), 1: { x: 0, z: 0, b: BTN.down, p: 0 } }); assert.equal(d.fs[1].hp, CHARS.volt.hp);
});

test('in a group, hitting the one who is holding sets the other free; leaving mid-grab is safe', () => {
  const make = () => { const g = new Fight(['titan', 'volt', 'msa'].map((char, id) => ({ id, char, team: id })), seeded(2)), [a, b, c] = g.fs; Object.assign(a, { x: 0, z: 0, yaw: Math.PI / 2 }); Object.assign(b, { x: 1, z: 0 }); Object.assign(c, { x: -1.1, z: 0, yaw: Math.PI / 2 }); run(g, 0.3, { 0: tap(BTN.ult) }); assert.equal(b.st, 'held'); return g; };
  let g = make(); run(g, 0.3, { 2: tap(BTN.heavy) }); assert.notEqual(g.fs[1].st, 'held'); assert.equal(g.fs[1].hp, CHARS.volt.hp);
  g = make(); g.leave(0); run(g, 0.1); assert.notEqual(g.fs[1].st, 'held'); g = make(); g.leave(1); run(g, 2); assert.equal(g.fs[0].st, 'idle');
});

test('caught winding up costs more; the whirl drags them in; the drone follows; dead hands catch a walker', () => {
  const plain = duel('volt', 'titan', 1.2); run(plain, 0.5, { 0: tap(BTN.light) }); const c = duel('volt', 'frost', 1.2); run(c, 0.12, { 1: { x: 0, z: 0, b: 0, p: BTN.arm } }); const g0 = duel('volt', 'frost', 1.2); g0.fs[1].st = 'atk'; g0.swing(g0.fs[1], 'frostK'); run(g0, 0.4, { 0: tap(BTN.light) }); assert.ok(CHARS.frost.hp - g0.fs[1].hp > (CHARS.titan.hp - plain.fs[1].hp) * 1.1);
  let g = duel('baba', 'volt', 2.6); run(g, 0.7, { 0: tap(BTN.power) }); assert.ok(g.fs[1].hp < CHARS.volt.hp, 'pulled in and hit'); g = duel('baba', 'volt', 3.4); run(g, 0.9, { 0: tap(BTN.power) }); assert.equal(g.fs[1].hp, CHARS.volt.hp, 'short range');
  g = duel('msa', 'volt', 5); run(g, 1.6, { 0: tap(BTN.power), 1: { x: 0, z: 1, b: 0, p: 0 } }); assert.ok(g.fs[1].hp < CHARS.volt.hp, 'drone turns'); g = duel('msa', 'volt', 5); run(g, 1.6, { 0: tap(BTN.power), 1: { x: 0, z: 0, b: BTN.down, p: 0 } }); assert.equal(g.fs[1].hp, CHARS.volt.hp, 'ducked');
  for (const [x, z] of [[1, 0], [0, 1], [-0.7, 0.7]]) { g = duel('hex', 'volt', 3); run(g, 0.4, { 1: { x, z, b: 0, p: 0 } }); run(g, 0.9, { 0: tap(BTN.power), 1: { x, z, b: 0, p: 0 } }); assert.ok(g.fs[1].hp < CHARS.volt.hp, 'walking away is not enough'); }
});

test('in a crowd a punch hurts one, a weapon or a heavy hurts everyone it touches, and never a teammate', () => {
  const line = (mv, arm) => {
    const g = new Fight([{ id: 1, char: 'ronin', team: 0 }, { id: 2, char: 'msa', team: 1 }, { id: 3, char: 'msa', team: 2 }, { id: 4, char: 'msa', team: 0 }], Math.random, { weapons: true });
    const [a, b, c, d] = g.fs; g.fs.forEach(f => { f.inv = 0; f.z = 0; g.set(f, 'idle'); }); a.x = 0; b.x = 0.75; c.x = 1.0; d.x = 0.9; a.yaw = Math.PI / 2; a.arm = arm; g.swing(a, mv);
    for (let i = 0; i < 60; i++) { [b, c, d].forEach((f, k) => { f.z = 0; if (f.st === 'idle') f.x = [0.75, 1.0, 0.9][k]; }); a.x = 0; g.step(1 / 60, {}); }
    return [b, c, d].map(f => f.hp < f.c.hp);
  };
  assert.deepEqual(line('l1'), [true, false, false]); assert.deepEqual(line('roninK'), [true, true, false]);
  const w = Object.keys(MOVES).find(k => MOVES[k].w === 'ronin' && MOVES[k].range > 1.3); assert.deepEqual(line(w, true), [true, true, false]);
});

test('an ultimate takes 28% from anyone, and no other single hit takes more than 18%', () => {
  for (const a of Object.keys(CHARS)) for (const b of Object.keys(CHARS)) {
    const g = duel(a, b), [f, q] = g.fs; g.startCine(f, q); for (let i = 0; i < 1500 && g.cine; i++) g.step(DT, {}); assert.ok(Math.abs((q.c.hp - q.hp) / q.c.hp - 0.28) < 0.001, `${a} on ${b}`);
    const was = q.hp; g.hurt(f, q, 999); assert.ok(Math.abs((was - q.hp) / q.c.hp - 0.18) < 0.001);
  }
});

test('everyone drops at once: the fight waits for all of them, then counts in', () => {
  const { r, ids: [a, b], wait } = friends(2), t = r.g.t; r.drop(a, false); r.drop(b, false); assert.ok(r.empty);
  assert.equal(r.rejoin('t0'), a); wait(5); assert.equal(r.g.t, t, 'still waiting for the other'); assert.equal(r.hold.by, b); assert.equal(r.place('t1').left > 0, true);
  assert.equal(r.rejoin('t1'), b); wait(1); assert.equal(r.g.t, t); wait(2.3); assert.ok(r.g.t > t); assert.equal(r.paused, false);
});
test('coming back after the place was given up keeps name and rounds won; leaving on purpose does not', () => {
  const { r, ids: [a, b, c], wait } = friends(4); r.settings.wins = 3; r.players.get(b).wins = 1; r.players.get(b).char = 'titan'; r.drop(b, false); wait(WAIT + 4); assert.equal(r.g.by[b].st, 'ko'); r.nextRound(); assert.ok(!r.players.has(b));
  assert.deepEqual(r.place('t1'), { busy: true, left: 0, next: true }); assert.equal(r.rejoin('t1'), null); const id = r.comeBack('t1'), p = r.players.get(id); assert.equal(p.name, 'P1'); assert.equal(p.wins, 1); assert.equal(p.char, 'titan'); assert.equal(r.place('t1').busy, true); assert.equal(r.comeBack('t1'), null);
  r.drop(c, true); r.nextRound(); assert.equal(r.place('t2'), null); assert.equal(r.comeBack('t2'), null); assert.equal(r.place('nobody'), null);
});
test('a new match never starts with somebody who is away', () => {
  const { r, ids: [a, b, c] } = friends(3); r.handle(a, { t: 'lobby' }); r.drop(c, false); assert.ok(r.players.has(c), 'the place is kept in the room'); r.handle(b, { t: 'ready', v: true }); r.handle(a, { t: 'start' }); assert.equal(r.phase, 'intro'); assert.ok(!r.players.has(c)); assert.equal(typeof r.comeBack('t2'), 'number'); assert.equal(r.players.get(c).wins, 0);
});
