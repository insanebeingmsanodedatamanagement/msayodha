// Splat: cover the most floor before time runs out.
import { clampLen } from './util.js';

const N = 100, CELL = 10, R = 24, BRUSH = 34, SPEED = 270, BURST = 115, BURST_CD = 4.5, STUN = 0.9, TIME = 40;

export class Splat {
  static id = 'splat';
  constructor(ids, rng = Math.random) {
    this.rng = rng;
    this.t = 0;
    this.over = false;
    this.ev = [];
    this.own = new Int8Array(N * N).fill(-1);
    this.count = {};
    const spin = rng() * Math.PI * 2;
    this.ps = ids.map((id, i) => {
      const a = spin + (i / ids.length) * Math.PI * 2;
      this.count[id] = 0;
      return { id, x: 500 + Math.cos(a) * 340, y: 500 + Math.sin(a) * 340, vx: 0, vy: 0, cd: 2, stun: 0, brain: {} };
    });
  }

  paint(x, y, r, id) {
    const a = Math.max(0, (x - r) / CELL | 0), b = Math.min(N - 1, (x + r) / CELL | 0);
    const c = Math.max(0, (y - r) / CELL | 0), d = Math.min(N - 1, (y + r) / CELL | 0);
    for (let cy = c; cy <= d; cy++) for (let cx = a; cx <= b; cx++) {
      if ((cx * CELL + 5 - x) ** 2 + (cy * CELL + 5 - y) ** 2 > r * r) continue;
      const i = cy * N + cx, o = this.own[i];
      if (o === id) continue;
      if (o >= 0) this.count[o]--;
      this.own[i] = id; this.count[id]++;
    }
  }

  step(dt, inputs) {
    this.t += dt;
    for (const p of this.ps) {
      const i = p.stun > 0 ? { x: 0, y: 0, a: false } : clampLen(inputs[p.id]);
      p.cd = Math.max(0, p.cd - dt); p.stun = Math.max(0, p.stun - dt);
      const k = 1 - Math.exp(-(p.stun > 0 ? 4 : 11) * dt);
      p.vx += (i.x * SPEED - p.vx) * k; p.vy += (i.y * SPEED - p.vy) * k;
      p.x = Math.max(R, Math.min(1000 - R, p.x + p.vx * dt));
      p.y = Math.max(R, Math.min(1000 - R, p.y + p.vy * dt));
      this.paint(p.x, p.y, BRUSH, p.id);
      if (i.a && !p.cd) {
        p.cd = BURST_CD;
        this.paint(p.x, p.y, BURST, p.id);
        this.ev.push(['burst', p.id, p.x | 0, p.y | 0]);
        for (const q of this.ps) {
          const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (q === p || d > BURST + R) continue;
          q.stun = STUN; q.vx = dx / d * 520; q.vy = dy / d * 520;
        }
      }
    }
    if (this.t >= TIME) this.over = true;
  }

  alive() { return true; }
  result() {
    const by = new Map();
    for (const p of this.ps) by.set(this.count[p.id], [...(by.get(this.count[p.id]) ?? []), p.id]);
    return [...by.entries()].sort((a, b) => b[0] - a[0]).map(e => e[1]);
  }

  snap(peek) {
    const s = { left: +Math.max(0, TIME - this.t).toFixed(1), p: this.ps.map(p => [p.id, +p.x.toFixed(1), +p.y.toFixed(1), 1, +(p.cd / BURST_CD).toFixed(2), p.stun > 0 ? 1 : 0, +(this.count[p.id] / (N * N) * 100).toFixed(1)]), e: peek ? [] : this.ev };
    if (!peek) this.ev = [];
    return s;
  }
  full() { return { s: this.snap(true), cells: Array.from(this.own, o => (o < 0 ? '.' : o)).join('') }; }

  // Share of a disc that isn't mine yet; taking someone else's counts extra.
  worth(x, y, r, id) {
    let w = 0, n = 0;
    for (let dy = -r; dy <= r; dy += 20) for (let dx = -r; dx <= r; dx += 20) {
      if (dx * dx + dy * dy > r * r) continue;
      n++;
      const cx = (x + dx) / CELL | 0, cy = (y + dy) / CELL | 0;
      if (x + dx < 0 || y + dy < 0 || cx >= N || cy >= N) continue;
      const o = this.own[cy * N + cx];
      w += o === id ? 0 : o < 0 ? 1 : 1.25;
    }
    return w / n;
  }

  bot(id, skill, dt) {
    const p = this.ps.find(q => q.id === id), b = p.brain;
    b.wait = (b.wait ?? 0) - dt;
    if (b.wait > 0) return { ...b.in, a: false };
    b.wait = 0.5 - skill * 0.36;
    let best = null, bs = -Infinity;
    for (let k = 0; k < 4 + skill * 18; k++) {
      const a = this.rng() * Math.PI * 2, d = 70 + this.rng() * 260;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (x < 25 || y < 25 || x > 975 || y > 975) continue;
      // Judge the path as well as the end of it, and avoid needless U-turns.
      const w = this.worth((x + p.x) / 2, (y + p.y) / 2, 40, id) + this.worth(x, y, 60, id);
      const s = w - d / 700 + (Math.cos(a) * p.vx + Math.sin(a) * p.vy) / SPEED * 0.25;
      if (s > bs) { bs = s; best = a; }
    }
    if (best === null) best = Math.atan2(500 - p.y, 500 - p.x);
    b.in = { x: Math.cos(best), y: Math.sin(best) };
    const near = this.ps.some(q => q !== p && Math.hypot(q.x - p.x, q.y - p.y) < BURST);
    const w = this.worth(p.x, p.y, 100, id);
    return { ...b.in, a: !p.cd && this.rng() < 0.3 + skill * 0.6 && (w > 0.75 || (near && w > 0.3)) };
  }
}
