// Trails: everyone draws a line behind them. Touch a line or a wall and you're out.
import { groupByOut, angDiff } from './util.js';

const N = 250, CELL = 4, TURN = 3.6, HOP = 0.5, HOP_CD = 5, W = 6, SAFE = 0.3, LIMIT = 90;

export class Trails {
  static id = 'trails';
  constructor(ids, rng = Math.random) {
    this.rng = rng;
    this.t = 0;
    this.over = false;
    this.ev = [];
    this.own = new Int8Array(N * N).fill(-1);
    this.when = new Float32Array(N * N);
    const spin = rng() * Math.PI * 2;
    this.ps = ids.map((id, i) => {
      const a = spin + (i / ids.length) * Math.PI * 2;
      // Start on a ring, all heading the same way round it.
      return { id, x: 500 + Math.cos(a) * 300, y: 500 + Math.sin(a) * 300, h: a + Math.PI / 2, cd: 0, air: 0, gap: 1 + rng() * 2, out: null, path: [], brain: {} };
    });
  }
  get speed() { return Math.min(250, 160 + this.t * 1.8); }

  blocked(x, y, id, now) {
    if (x < W || y < W || x > 1000 - W || y > 1000 - W) return 2;
    const i = (y / CELL | 0) * N + (x / CELL | 0);
    const o = this.own[i];
    return o >= 0 && !(o === id && now - this.when[i] < SAFE) ? 1 : 0;
  }

  step(dt, inputs) {
    this.t += dt;
    const v = this.speed;
    for (const p of this.ps) {
      if (p.out !== null) continue;
      const i = inputs[p.id] ?? { x: 0, y: 0 };
      if (Math.hypot(i.x, i.y) > 0.25) {
        const d = angDiff(Math.atan2(i.y, i.x), p.h);
        p.h += Math.max(-TURN * dt, Math.min(TURN * dt, d));
      }
      p.cd = Math.max(0, p.cd - dt);
      p.air = Math.max(0, p.air - dt);
      if (i.a && !p.cd) { p.cd = HOP_CD; p.air = HOP; this.ev.push(['hop', p.id, p.x | 0, p.y | 0]); }
      p.x += Math.cos(p.h) * v * dt; p.y += Math.sin(p.h) * v * dt;
      p.gap -= dt;
      if (p.gap < -0.28) p.gap = 1.8 + this.rng() * 1.8;
      p.pen = p.gap > 0 && p.air <= 0 && this.t > 0.6;
    }
    // Check everyone before stamping, so a head-on crash takes out both.
    for (const p of this.ps) {
      if (p.out !== null) continue;
      let hit = 0;
      for (const a of [-0.7, 0, 0.7]) hit = Math.max(hit, this.blocked(p.x + Math.cos(p.h + a) * W, p.y + Math.sin(p.h + a) * W, p.id, this.t));
      if (hit === 2 || (hit === 1 && p.air <= 0)) { p.out = this.t; this.ev.push(['out', p.id, p.x | 0, p.y | 0]); }
    }
    for (const p of this.ps) {
      if (p.out !== null || !p.pen) continue;
      const cx = p.x / CELL | 0, cy = p.y / CELL | 0;
      for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const i = y * N + x;
        if (this.own[i] < 0 || this.own[i] === p.id) { this.own[i] = p.id; this.when[i] = this.t; }
      }
    }
    if (this.ps.filter(p => p.out === null).length <= 1 || this.t > LIMIT) this.over = true;
  }

  alive(id) { return this.ps.some(p => p.id === id && p.out === null); }
  result() { return groupByOut(this.ps); }

  snap(peek) {
    const s = { p: this.ps.map(p => [p.id, +p.x.toFixed(1), +p.y.toFixed(1), p.out === null ? 1 : 0, +(p.cd / HOP_CD).toFixed(2), p.air > 0 ? 1 : 0, p.pen ? 1 : 0, +p.h.toFixed(2)]), e: peek ? [] : this.ev };
    if (!peek) {
      this.ev = [];
      for (const p of this.ps) if (p.out === null) p.path.push(Math.round(p.x), Math.round(p.y), p.pen ? 1 : 0);
    }
    return s;
  }
  full() { return { s: this.snap(true), paths: this.ps.map(p => [p.id, p.path]) }; }

  // How far could I get if I turned to face `want` and kept going?
  probe(p, want, reach) {
    let { x, y, h } = p, d = 0;
    const st = 7, turn = TURN * st / this.speed;
    while (d < reach) {
      h += Math.max(-turn, Math.min(turn, angDiff(want, h)));
      x += Math.cos(h) * st; y += Math.sin(h) * st; d += st;
      for (const a of [-1.1, 0, 1.1]) if (this.blocked(x + Math.cos(h + a) * 9, y + Math.sin(h + a) * 9, p.id, this.t + d / this.speed)) return d;
    }
    return reach;
  }

  bot(id, skill, dt) {
    const p = this.ps.find(q => q.id === id), b = p.brain;
    b.wait = (b.wait ?? 0) - dt;
    if (b.wait > 0) return { ...b.in, a: false };
    b.wait = 0.24 - skill * 0.18;
    const reach = 110 + skill * 260;
    b.drift = (b.drift ?? 0) * 0.9 + (this.rng() - 0.5) * 0.5;
    let best = p.h, bs = -Infinity, far = 0;
    for (let k = -5; k <= 5; k++) {
      const want = p.h + k * 0.5;
      const d = this.probe(p, want, reach);
      const s = d - Math.abs(k * 0.5 - b.drift) * 9 + this.rng() * (1 - skill) * 45;
      if (s > bs) { bs = s; best = want; }
      far = Math.max(far, d);
    }
    b.in = { x: Math.cos(best), y: Math.sin(best) };
    return { ...b.in, a: far < 45 + skill * 20 && this.rng() < 0.4 + skill * 0.6 };
  }
}
