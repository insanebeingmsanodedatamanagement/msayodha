// A body with nobody driving it: joints held together by rods, falling, folding and sliding under its own weight.
import * as THREE from 'three';
import { ARENA } from '../shared/fight.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), X = V(), Y = V(), Z = V(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), pq = new THREE.Quaternion();
const BONE = { neck: 'neck_01', sl: 'upperarm_l', sr: 'upperarm_r', el: 'lowerarm_l', er: 'lowerarm_r', hl: 'hand_l', hr: 'hand_r', tl: 'thigh_l', tr: 'thigh_r', kl: 'calf_l', kr: 'calf_r', fl: 'foot_l', fr: 'foot_r' };
const FAT = { neck: 0.07, head: 0.105, sl: 0.09, sr: 0.09, el: 0.05, er: 0.05, hl: 0.045, hr: 0.045, tl: 0.11, tr: 0.11, kl: 0.065, kr: 0.065, fl: 0.06, fr: 0.06, back: 0.02 };
// How firmly each pair keeps its distance. The trunk is a stiff frame, everything else swings from it.
const RODS = [['tl', 'tr', 1], ['sl', 'sr', 1], ['tl', 'sl', 0.8], ['tr', 'sr', 0.8], ['tl', 'sr', 0.6], ['tr', 'sl', 0.6], ['back', 'tl', 0.6], ['back', 'tr', 0.6], ['back', 'sl', 0.6], ['back', 'sr', 0.6],
  ['neck', 'sl', 1], ['neck', 'sr', 1], ['neck', 'back', 0.6], ['head', 'neck', 1], ['head', 'sl', 0.12], ['head', 'sr', 0.12], ['sl', 'el', 1], ['el', 'hl', 1], ['sr', 'er', 1], ['er', 'hr', 1], ['tl', 'kl', 1], ['kl', 'fl', 1], ['tr', 'kr', 1], ['kr', 'fr', 1]];
const STEP = 1 / 120;

export class Ragdoll {
  constructor(f) {
    this.f = f; this.acc = 0; this.t = 0; this.p = {};
    const B = f.bones, at = n => B[n].getWorldPosition(V());
    for (const k in BONE) this.p[k] = { p: at(BONE[k]) };
    const P = this.p, head = at('Head'); P.head = { p: head.clone().add(a.copy(head).sub(P.neck.p).normalize().multiplyScalar(0.12)) };
    this.frame('tl', 'tr'); const mid = V().add(P.tl.p).add(P.tr.p).add(P.sl.p).add(P.sr.p).multiplyScalar(0.25); P.back = { p: mid.addScaledVector(Z, -0.16) };
    for (const k in P) { P[k].q = P[k].p.clone(); P[k].r = FAT[k]; }
    const far = (i, j) => P[i].p.distanceTo(P[j].p);
    this.rods = RODS.map(([i, j, s]) => [P[i], P[j], far(i, j), s]);
    // Joints only fold so far, and limbs don't pass through each other.
    const limb = (i, j, k) => far(i, j) + far(j, k);
    this.apart = [['sl', 'hl', 0.42 * limb('sl', 'el', 'hl')], ['sr', 'hr', 0.42 * limb('sr', 'er', 'hr')], ['tl', 'fl', 0.5 * limb('tl', 'kl', 'fl')], ['tr', 'fr', 0.5 * limb('tr', 'kr', 'fr')], ['kl', 'kr', 0.15], ['fl', 'fr', 0.13], ['el', 'er', 0.3], ['hl', 'hr', 0.1], ['el', 'back', 0.2], ['er', 'back', 0.2], ['hl', 'back', 0.24], ['hr', 'back', 0.24], ['kl', 'back', 0.42], ['kr', 'back', 0.42], ['fl', 'back', 0.42], ['fr', 'back', 0.42], ['head', 'kl', 0.32], ['head', 'kr', 0.32]].map(([i, j, d]) => [P[i], P[j], d]);
    // The pose it starts from, so each bone can be turned by exactly as much as the body has.
    this.pose = new Map(); for (const n in B) this.pose.set(B[n], B[n].quaternion.clone()); this.hipPos = B.pelvis.position.clone();
    this.h0 = this.frame('tl', 'tr').clone(); this.c0 = this.frame('sl', 'sr').clone(); this.w0 = {}; for (const n of ['pelvis', 'spine_03', ...Object.values(BONE)]) this.w0[n] = B[n].getWorldQuaternion(new THREE.Quaternion());
    this.d0 = {}; for (const [i, j] of [['neck', 'head'], ['sl', 'el'], ['el', 'hl'], ['sr', 'er'], ['er', 'hr'], ['tl', 'kl'], ['kl', 'fl'], ['tr', 'kr'], ['kr', 'fr']]) this.d0[i] = [j, P[j].p.clone().sub(P[i].p).normalize()];
    this.off = at('pelvis').sub(a.copy(P.tl.p).add(P.tr.p).multiplyScalar(0.5)).applyQuaternion(this.h0.clone().invert()); this.hy = (P.tl.p.y + P.tr.p.y) / 2 - f.root.position.y;
  }
  // Which way a slice of the trunk faces: left to right, hips to shoulders, back to front.
  frame(l, r) { const P = this.p; X.copy(P[l].p).sub(P[r].p).normalize(); Y.copy(P.sl.p).add(P.sr.p).sub(P.tl.p).sub(P.tr.p).normalize(); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X); return q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); }
  // Thrown at v, with the part that was struck going first.
  fling(v, y, k = 3) {
    const base = this.f.root.position.y; const s = Math.hypot(v.x, v.z) || 1;
    for (const n in this.p) { const o = this.p[n], w = k * Math.exp(-(((o.p.y - base - y) / 0.34) ** 2)), lag = /^[hf][lr]$/.test(n) ? 0.72 : 1; o.q.set(o.p.x - (v.x * lag + v.x / s * w) * STEP, o.p.y - v.y * lag * STEP, o.p.z - (v.z * lag + v.z / s * w) * STEP); }
  }
  hip(out) { return out.copy(this.p.tl.p).add(this.p.tr.p).multiplyScalar(0.5); }
  // row: where the rules say the body is. loose: knocked out, so it only drifts towards that; otherwise it keeps up.
  step(dt, row, loose) {
    this.acc = Math.min(this.acc + dt, 0.05); const P = this.p;
    for (; this.acc >= STEP; this.acc -= STEP) {
      this.t += STEP; this.frame('tl', 'tr'); const fx = Z.x, fy = Z.y, fz = Z.z;
      for (const n in P) {
        const o = P[n]; a.copy(o.p).sub(o.q).multiplyScalar(0.997); if (a.lengthSq() > 0.04) a.setLength(0.2); o.q.copy(o.p); o.p.add(a); o.p.y -= 20 * STEP * STEP;
      }
      if (fy < 0.4 && this.t > 0.08) P.back.p.y -= 22 * STEP * STEP; // the heavy side goes down first
      if (row) {
        this.hip(b); const k = 1 - Math.exp(-STEP * (loose ? 3 : 16)), ex = (row.x - b.x) * k, ez = (row.z - b.z) * k, ey = loose ? 0 : (row.y + this.hy + (0.24 - this.hy) * Math.min(1, this.t / 0.4) - b.y) * k * (row.y > 0.02 ? 1 : 0);
        for (const n in P) { const o = P[n]; o.p.x += ex; o.q.x += ex; o.p.z += ez; o.q.z += ez; o.p.y += ey; o.q.y += ey; }
      }
      for (let i = 0; i < 7; i++) {
        for (const [m, n, d, s] of this.rods) { a.copy(n.p).sub(m.p); const l = a.length() || 1e-4; a.multiplyScalar((l - d) / l * 0.5 * s); m.p.add(a); n.p.sub(a); }
        for (const [m, n, d] of this.apart) { a.copy(n.p).sub(m.p); const l = a.length() || 1e-4; if (l < d) { a.multiplyScalar((l - d) / l * 0.4); m.p.add(a); n.p.sub(a); } }
        // Knees bend forwards, elbows backwards.
        for (const [h, m, e, w] of [[P.tl, P.kl, P.fl, 1], [P.tr, P.kr, P.fr, 1], [P.sl, P.el, P.hl, -1], [P.sr, P.er, P.hr, -1]]) { c.set(fx, fy, fz).multiplyScalar(w); const d = b.copy(h.p).add(e.p).multiplyScalar(-0.5).add(m.p).dot(c); if (d < 0.012) { const k = (0.012 - d) * 0.4; m.p.addScaledVector(c, k); h.p.addScaledVector(c, -k * 0.5); e.p.addScaledVector(c, -k * 0.5); } }
        for (const n in P) { const o = P[n]; if (o.p.y < o.r) o.p.y = o.r; }
      }
      for (const n in P) {
        const o = P[n];
        if (o.p.y <= o.r + 0.004) { const vy = o.p.y - o.q.y, g = 0.075; o.q.x += (o.p.x - o.q.x) * g; o.q.z += (o.p.z - o.q.z) * g; o.q.y = vy < -0.012 ? o.p.y + vy * 0.22 : o.p.y; }
        const d = Math.hypot(o.p.x, o.p.z), R = ARENA + 0.45; if (d > R) { o.p.x *= R / d; o.p.z *= R / d; }
      }
    }
  }
  set(n, w) { const o = this.f.bones[n]; o.parent.getWorldQuaternion(pq); o.quaternion.copy(pq.invert().multiply(w)); o.updateMatrixWorld(true); }
  // Turn the real bones to match.
  apply() {
    const f = this.f, B = f.bones, P = this.p; for (const [o, r] of this.pose) o.quaternion.copy(r); B.pelvis.position.copy(this.hipPos); f.root.updateMatrixWorld(true);
    const Dh = this.frame('tl', 'tr').clone(); this.hip(b).add(a.copy(this.off).applyQuaternion(Dh)); B.pelvis.position.copy(B.pelvis.parent.worldToLocal(b)); Dh.multiply(this.h0.clone().invert());
    this.set('pelvis', Dh.clone().multiply(this.w0.pelvis)); const Dc = this.frame('sl', 'sr').clone().multiply(this.c0.clone().invert()); this.set('spine_03', Dc.clone().multiply(this.w0.spine_03));
    const swing = (i, D) => { const [j, d] = this.d0[i], to = a.copy(P[j].p).sub(P[i].p).normalize(), from = b.copy(d).applyQuaternion(D), R = new THREE.Quaternion().setFromUnitVectors(from, to).multiply(D); this.set(BONE[i], R.clone().multiply(this.w0[BONE[i]])); return R; };
    swing('neck', Dc); for (const s of 'lr') { swing('e' + s, swing('s' + s, Dc)); swing('k' + s, swing('t' + s, Dh)); }
  }
}
