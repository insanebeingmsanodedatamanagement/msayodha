// Knockout: shove everyone off a shrinking floor. Last one standing wins.
import { groupByOut, dist, clampLen } from './util.js';

const C = 500, R = 26, ACC = 640, DRAG = 1.5, DASH = 520, DASH_CD = 1.6;

export class Knockout {
  static id = 'knockout';
  constructor(ids, rng = Math.random) {
    this.rng = rng;
    this.t = 0;
    this.over = false;
    this.ev = [];
    const spin = rng() * Math.PI * 2;
    this.ps = ids.map((id, i) => {
      const a = spin + (i / ids.length) * Math.PI * 2;
      return { id, x: C + Math.cos(a) * 290, y: C + Math.sin(a) * 290, vx: 0, vy: 0, cd: 0, dash: 0, out: null, brain: {} };
    });
  }
  // Holds full size briefly, then closes completely so a round always ends.
  get r() { return this.t < 5 ? 440 : Math.max(0, 440 - (this.t - 5) * 7.5); }

  step(dt, inputs) {
    this.t += dt;
    const live = this.ps.filter(p => p.out === null);
    for (const p of live) {
      const i = clampLen(inputs[p.id]);
      p.cd = Math.max(0, p.cd - dt);
      p.dash = Math.max(0, p.dash - dt);
      if (i.a && !p.cd) {
        let dx = i.x, dy = i.y, l = Math.hypot(dx, dy);
        if (l < 0.2) { dx = p.vx; dy = p.vy; l = Math.hypot(dx, dy); }
        if (l > 0.01) {
          p.vx += dx / l * DASH; p.vy += dy / l * DASH;
          p.cd = DASH_CD; p.dash = 0.28;
          this.ev.push(['dash', p.id, p.x | 0, p.y | 0]);
        }
      }
      p.vx += i.x * ACC * dt; p.vy += i.y * ACC * dt;
      const f = Math.exp(-DRAG * dt);
      p.vx *= f; p.vy *= f;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) {
      const p = live[a], q = live[b];
      const d = dist(p, q) || 0.01;
      if (d >= R * 2) continue;
      const nx = (q.x - p.x) / d, ny = (q.y - p.y) / d, push = (R * 2 - d) / 2;
      p.x -= nx * push; p.y -= ny * push; q.x += nx * push; q.y += ny * push;
      const rel = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
      if (rel <= 0) continue;
      // The dasher keeps their footing; whoever they hit takes most of the force.
      const pd = p.dash > 0, qd = q.dash > 0;
      const toQ = pd && !qd ? 1.5 : qd && !pd ? 0.5 : 1.05, toP = qd && !pd ? 1.5 : pd && !qd ? 0.5 : 1.05;
      p.vx -= nx * rel * toP; p.vy -= ny * rel * toP;
      q.vx += nx * rel * toQ; q.vy += ny * rel * toQ;
      if (rel > 90) this.ev.push(['hit', (p.x + q.x) / 2 | 0, (p.y + q.y) / 2 | 0, Math.min(1, rel / 800)]);
    }
    for (const p of live) if (Math.hypot(p.x - C, p.y - C) > this.r) {
      p.out = this.t;
      this.ev.push(['out', p.id, p.x | 0, p.y | 0]);
    }
    if (this.ps.filter(p => p.out === null).length <= 1) this.over = true;
  }

  alive(id) { return this.ps.some(p => p.id === id && p.out === null); }
  result() { return groupByOut(this.ps); }

  snap(peek) {
    const s = { r: +this.r.toFixed(1), p: this.ps.map(p => [p.id, +p.x.toFixed(1), +p.y.toFixed(1), p.out === null ? 1 : 0, +(p.cd / DASH_CD).toFixed(2), p.dash > 0 ? 1 : 0]), e: peek ? [] : this.ev };
    if (!peek) this.ev = [];
    return s;
  }
  full() { return { s: this.snap(true) }; }

  bot(id, skill, dt) {
    const p = this.ps.find(q => q.id === id), b = p.brain;
    b.wait = (b.wait ?? 0) - dt;
    if (b.wait > 0) return { ...b.in, a: false };
    b.wait = 0.3 - skill * 0.22;
    const look = 0.25 + skill * 0.35;
    const fx = p.x + p.vx * look - C, fy = p.y + p.vy * look - C, fut = Math.hypot(fx, fy);
    const safe = this.r - 40 - skill * 35;
    let dx, dy, a = false;
    if (fut > safe) {
      dx = -(p.x - C) - p.vx * 0.3; dy = -(p.y - C) - p.vy * 0.3;
      a = fut > this.r + 40 && skill > 0.4;
    } else {
      let best = null, bs = Infinity;
      for (const q of this.ps) if (q !== p && q.out === null) {
        // Prefer people who are close to me and close to the edge.
        const s = dist(p, q) - Math.hypot(q.x - C, q.y - C) * 0.6;
        if (s < bs) { bs = s; best = q; }
      }
      if (!best) return { x: 0, y: 0, a: false };
      const lead = skill * 0.3, tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
      dx = tx - p.x; dy = ty - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const od = Math.hypot(tx - C, ty - C) || 1;
      const outward = (dx * (tx - C) + dy * (ty - C)) / (d * od);
      // Circle round to the inside before committing to a shove.
      if (outward < 0.1 && d > 60) { dx -= (tx - C) / od * 90; dy -= (ty - C) / od * 90; }
      a = d < 190 && outward > 0.45 - skill * 0.2 && this.rng() < 0.25 + skill * 0.5;
      const wob = (1 - skill) * 0.8 * (this.rng() - 0.5);
      [dx, dy] = [dx * Math.cos(wob) - dy * Math.sin(wob), dx * Math.sin(wob) + dy * Math.cos(wob)];
    }
    const l = Math.hypot(dx, dy) || 1;
    b.in = { x: dx / l, y: dy / l };
    return { ...b.in, a };
  }
}
