import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { fighters } from '../fighters.js';
import { Room } from '../shared/room.js';

const book = file => fighters({ file, url: '', key: '' });
test('fighter results add up and outlive a restart', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'yodha-')); t.after(() => rm(dir, { recursive: true })); const file = path.join(dir, 'x/fighters.json');
  const a = book(file); a.add([['volt', true], ['titan', false]]); a.add([['volt', false], ['titan', true]]); a.add([['volt', true], ['titan', false], ['hex', false]]); a.add([['nobody', true], ['__proto__', true]]); await a.save();
  const b = book(file); b.add([['volt', true], ['hex', false]]); const all = await b.show(); await b.save();
  assert.deepEqual(all.volt, { rounds: 3, wins: 2, percent: 67 }); assert.deepEqual(all['volt+'], { rounds: 1, wins: 1, percent: 100 }); assert.equal(Object.keys(all).length, 6);
  assert.equal(JSON.parse(await readFile(file, 'utf8')).find(r => r.id === 'volt').rounds, 3);
});
test('a damaged file is never written over', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'yodha-')); t.after(() => rm(dir, { recursive: true })); const file = path.join(dir, 'fighters.json'); await writeFile(file, 'broken');
  const moan = console.error; console.error = () => {}; t.after(() => { console.error = moan; }); const a = book(file); a.add([['volt', true], ['hex', false]]); await a.save(); assert.equal(await readFile(file, 'utf8'), 'broken'); assert.equal((await a.show()).volt.wins, 1);
});
test('only rounds between real players count', () => {
  const play = bots => { const seen = [], r = new Room({ code: 'TEST', settings: { bots }, tally: l => seen.push(l), out() {} }); const a = r.add('A', 'a', 'volt'); if (!bots) { const b = r.add('B', 'b', 'titan'); r.handle(b, { t: 'ready', v: true }); } r.handle(a, { t: 'start' }); r.left = 0.01; for (let i = 0; i < 6; i++) r.tick(); r.endRound(r.team(r.players.get(a))); return seen; };
  assert.deepEqual(play(0), [[['volt', true], ['titan', false]]]); assert.deepEqual(play(1), []);
});
