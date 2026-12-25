import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from './games.js';
import { Room, DT, cleanName } from './room.js';

function seeded(s) { return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 | 0) >>> 0) / 4294967296; }

function play(id, skills, seed) {
  const g = new GAMES[id](skills.map((_, i) => i), seeded(seed));
  let n = 0;
  while (!g.over && n++ < 100 * 60) {
    const inp = {};
    skills.forEach((s, i) => { if (g.alive(i)) inp[i] = g.bot(i, s, DT); });
    g.step(DT, inp);
    if (n % 2) g.snap();
  }
  return g;
}

for (const id of Object.keys(GAMES)) {
  test(`${id}: CPU rounds always finish, rank everyone once, and hard beats easy`, () => {
    let hard = 0, time = 0;
    const N = 14;
    for (let k = 0; k < N; k++) {
      const g = play(id, [1, 1, 0.15, 0.15], k * 7919 + 1);
      assert.ok(g.over);
      assert.deepEqual(g.result().flat().sort(), [0, 1, 2, 3]);
      if (g.result()[0].some(i => i < 2)) hard++;
      time += g.t;
      JSON.parse(JSON.stringify(g.full()));
    }
    console.log(`${id}: hard won ${hard}/${N}, average round ${(time / N).toFixed(1)}s`);
    assert.ok(hard / N >= 0.6, `hard only won ${hard}/${N}`);
  });
}

test('splat counts match the floor', () => {
  const g = play('splat', [1, 0.5, 0.2], 5);
  for (const id of [0, 1, 2]) assert.equal(g.own.filter(o => o === id).length, g.count[id]);
});

test('a full match reaches the podium and points add up', () => {
  const msgs = [];
  const r = new Room({ out: (id, m) => msgs.push(m), rng: seeded(3), settings: { bots: 3, rounds: 3 } });
  const me = r.add('Me', 'tok');
  r.handle(me, { t: 'start' });
  for (let i = 0; i < 60 * 400 && r.phase !== 'final'; i++) r.tick();
  assert.equal(r.phase, 'final');
  const rounds = msgs.filter(m => m.t === 'round').map(m => m.game);
  assert.equal(new Set(rounds).size, 3, 'mix plays each game once in three rounds');
  const gained = msgs.filter(m => m.phase === 'score').reduce((n, m) => n + Object.values(m.gains).reduce((a, b) => a + b, 0), 0);
  assert.equal([...r.players.values()].reduce((n, p) => n + p.score, 0), gained);
});

test('roster: CPUs make way, host passes on, only the host changes settings', () => {
  const r = new Room({ out() {}, settings: { bots: 7 } });
  const ids = Array.from({ length: 8 }, (_, i) => r.add('Sam', 't' + i));
  assert.equal(new Set(ids).size, 8);
  assert.equal(new Set([...r.players.values()].map(p => p.name)).size, 8);
  assert.equal(r.add('Late', 'x'), null);
  r.handle(ids[1], { t: 'set', k: 'rounds', v: 9 });
  assert.equal(r.settings.rounds, 5);
  r.handle(ids[0], { t: 'set', k: 'game', v: '__proto__' });
  assert.equal(r.settings.game, 'mix');
  r.drop(ids[0], true);
  assert.equal(r.host, ids[1]);
  assert.equal(r.humans().length, 7);
});

test('joining mid-round takes over a CPU when the room is full', () => {
  const r = new Room({ out() {}, settings: { bots: 7 } });
  r.handle(r.add('A', 'a'), { t: 'start' });
  for (let i = 0; i < 260; i++) r.tick();
  assert.equal(r.phase, 'play');
  const id = r.add('B', 'b');
  assert.equal(r.players.get(id).bot, false);
  assert.equal(r.players.size, 8);
  assert.ok(r.game.ps.some(p => p.id === id));
});

test('names are cleaned', () => {
  assert.equal(cleanName('  a\n\tb  '), 'a b');
  assert.equal(cleanName(''), 'Player');
  assert.equal(cleanName('x'.repeat(50)).length, 14);
});
