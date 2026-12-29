// Runs a player's own fighter ahead of the server, so walking, blocking, ducking, jumping, rolling and turning answer the press at once
// however far away the server is. The server still decides everything: each of its updates says which press it had heard by then, and from
// there the presses it hasn't answered yet are played again. No graphics here, so the tests can run it too.
import { Fight, MOVES, CHARS } from './fight.js';

const DT = 1 / 60, FAR = 45; // FAR: how many steps ahead it dares to go (three quarters of a second)
const MOVING = new Set(['idle', 'block', 'duck', 'jump', 'dodge', 'land']);
// Blows that carry the body somewhere only the server knows: powers, grabs and ultimates are shown as they really happen.
const plain = mv => !CHARS[mv] && mv !== 'ult' && mv !== 'throw' && !MOVES[mv]?.grab;
export const mine = r => MOVING.has(r.st) || (r.st === 'atk' && plain(r.mv));
const r3 = n => Math.round(n * 1000) / 1000;

// What the server tells one player about their own fighter, on top of what everyone gets. q: the last press it had heard. a: steps since.
const PARTS = ['x', 'y', 'z', 'yaw', 'vx', 'vz', 'vy', 't', 'dur', 'cd', 'lag', 'held', 'buf', 'bufT', 'sw', 'lost', 'meter', 'guard', 'seq', 'foe', 'mv', 'st'];
export const tell = (g, f, q, a) => ({ t: 'y', q, a, v: PARTS.map(k => typeof f[k] === 'number' ? r3(f[k]) : f[k]), w: f.arm ? 1 : 0, off: g.cine || g.slow > 0 || g.ending || g.over ? 1 : 0 });

export class Ahead {
  constructor(who, me, { weapons = true, slick = false } = {}) {
    const g = this.g = new Fight(who.map(([id, char, team]) => ({ id, char, team })), () => 0.5, { weapons, slick });
    // Only ever steps its own fighter, and never decides who gets hit.
    g.sweep = g.grab = g.hit = () => {}; g.startCine = () => {};
    this.me = me; this.f = g.by[me]; this.n = 0; this.keys = []; this.q = 0; this.ok = false; this.acc = 0; this.rtt = 0.1; this.news = [];
  }
  // A press on its way to the server. Returns the number to send with it.
  press(x, z, b) { this.keys.push({ q: ++this.q, at: this.n, x, z, b }); if (this.keys.length > 90) this.keys.shift(); return this.q; }

  // An update from the server. Returns how far that moved the fighter from where it was being shown, or null when the server is in charge.
  hear(y, rows) {
    const { g, f } = this, was = this.ok ? { x: f.x, y: f.y, z: f.z, yaw: f.yaw } : null; if (!f) return null;
    for (const r of rows) { const o = g.by[r[0]]; if (!o || o === f) continue; o.x = r[1]; o.y = r[2]; o.z = r[3]; o.yaw = r[4]; o.st = r[7]; o.mv = r[8]; }
    PARTS.forEach((k, i) => { f[k] = y.v[i]; }); f.arm = !!y.w; f.inv = 0; f.hitSet.clear(); g.shots = []; g.ev = [];
    this.ok = !y.off && mine(f); if (!this.ok) return null;
    // Which of our own steps this was: when that press was made here, plus how long the server had been acting on it.
    const i = this.keys.findIndex(k => k.q === y.q); if (i > 0) this.keys.splice(0, i);
    const at = i >= 0 ? this.keys[0].at + y.a : this.n - Math.round(this.rtt / DT), from = Math.max(at, this.n - FAR); if (at > this.n) this.n = at;
    let prev = null; for (const k of this.keys) if (k.at < from) prev = k; this.last = prev?.b ?? 0;
    for (let s = from; s < this.n && this.ok; s++) this.step(s);
    g.ev = []; if (!this.ok) return null;
    return was && [was.x - f.x, was.y - f.y, was.z - f.z, was.yaw - f.yaw];
  }
  step(s) {
    const { g, f } = this; let now = null, p = 0; for (const k of this.keys) { if (k.at > s) break; if (k.at === s) p |= k.b & ~(this.last ?? 0); this.last = k.b; now = k; }
    g.fighter(f, DT, now ? { x: now.x, z: now.z, b: now.b, p } : { x: 0, z: 0, b: 0, p: 0 });
    // Walking into somebody: only our own side of the shove is ours to know.
    const at = g.fs.map(o => [o.x, o.z]); f.pend = 0; g.separate(); g.fs.forEach((o, i) => { if (o !== f) [o.x, o.z] = at[i]; }); g.shots = [];
    this.ok = mine(f);
  }
  // Time passes on this screen. News of a jump or a roll that starts right now is kept, so it can be heard at once.
  run(dt) {
    this.acc = Math.min(this.acc + dt, 0.12); while (this.acc >= DT) { this.acc -= DT; if (this.ok) { this.g.ev = []; this.step(this.n); for (const e of this.g.ev) if (e[0] === 'jump' || e[0] === 'dodge') this.news.push(e); } this.n++; }
  }
}
