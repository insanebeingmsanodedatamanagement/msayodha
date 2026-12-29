// The four weapons, and the things that hang and swing: the whip's chain, sashes and scarves.
import * as THREE from 'three';
import { fuse } from './fuse.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), Z = new THREE.Vector3(0, 0, 1);
const std = (color, roughness, metalness, o) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
const lit = (color, k) => new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: k });

// Every weapon is modelled pointing along +z from the grip. tip: how far its business end is from the hand.
export function weapon(char, color) { const w = build(char, color); for (const s of ['r', 'l']) if (w[s]) fuse(w[s]); return w; }
function build(char, color) {
  const steel = std('#aab4c0', 0.46, 0.95), dark = std('#16181d', 0.5, 0.6), wrap = std('#2b1d16', 0.85, 0), glow = lit(color, 2.2);
  const make = parts => { const g = new THREE.Group(); for (const [geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of parts) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = mat !== glow && geo.type !== 'TorusGeometry'; g.add(m); } return g; };
  const rod = (r0, r1, l, n = 12) => new THREE.CylinderGeometry(r1, r0, l, n).rotateX(Math.PI / 2);
  if (char === 'volt') {
    const one = () => make([[rod(0.017, 0.017, 0.2), wrap, 0, 0, 0], [rod(0.021, 0.021, 0.02), steel, 0, 0, -0.105], [rod(0.024, 0.024, 0.025), steel, 0, 0, 0.11], [rod(0.013, 0.013, 0.46), dark, 0, 0, 0.34], ...[0.2, 0.3, 0.4, 0.5].map(z => [new THREE.TorusGeometry(0.0165, 0.0035, 6, 14), glow, 0, 0, z]), [rod(0.016, 0.01, 0.05), steel, 0, 0, 0.59]]);
    return { r: one(), l: one(), tip: 0.6 };
  }
  if (char === 'shade') {
    // A short single-edged sword: flat blade with a curved, glowing edge.
    const s = new THREE.Shape(); s.moveTo(-0.014, 0); s.lineTo(0.02, 0); s.quadraticCurveTo(0.034, 0.24, 0.004, 0.48); s.quadraticCurveTo(-0.012, 0.3, -0.014, 0);
    const blade = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -0.002).rotateX(Math.PI / 2);
    const e = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.022, 0, 0.09), new THREE.Vector3(0.037, 0, 0.32), new THREE.Vector3(0.005, 0, 0.565)), 14, 0.0028, 5);
    const one = () => make([[rod(0.014, 0.015, 0.17), wrap], [new THREE.BoxGeometry(0.075, 0.022, 0.012), dark, 0, 0, 0.085], [blade, steel, 0, 0, 0.085], [e, glow], [rod(0.018, 0.018, 0.015), steel, 0, 0, -0.09]]);
    return { r: one(), l: one(), tip: 0.56 };
  }
  if (char === 'frost') {
    const ice = std('#b5e6fb', 0.08, 0.1, { emissive: color, emissiveIntensity: 0.35, flatShading: true }), head = new THREE.OctahedronGeometry(1).scale(0.036, 0.014, 0.17), barb = new THREE.ConeGeometry(0.014, 0.13, 5).rotateX(Math.PI / 2);
    return { r: make([[rod(0.0145, 0.0145, 1.45), std('#24324a', 0.4, 0.5), 0, 0, 0.3], [rod(0.02, 0.02, 0.12), wrap, 0, 0, 0], [rod(0.02, 0.02, 0.1), wrap, 0, 0, 0.42], [rod(0.021, 0.021, 0.02), steel, 0, 0, -0.41], [new THREE.ConeGeometry(0.018, 0.09, 5).rotateX(-Math.PI / 2), ice, 0, 0, -0.46], [rod(0.024, 0.018, 0.06), steel, 0, 0, 1.03], [head, ice, 0, 0, 1.2], [barb, ice, 0.034, 0, 1.08, 0, 0.55], [barb, ice, -0.034, 0, 1.08, 0, -0.55], [new THREE.TorusGeometry(0.021, 0.004, 6, 14), glow, 0, 0, 0.98], [new THREE.TorusGeometry(0.0185, 0.0035, 6, 14), glow, 0, 0, 0.72]]), tip: 1.34, two: true };
  }
  if (char === 'reaver') {
    // A butcher's hook: short handle, wicked curve, a few links still hanging off the end.
    const iron = std('#4a4642', 0.35, 0.92), s = new THREE.Shape(); s.moveTo(-0.012, 0.12); s.bezierCurveTo(-0.075, 0.36, 0.09, 0.5, 0.235, 0.33); s.bezierCurveTo(0.11, 0.41, 0.012, 0.33, 0.016, 0.12);
    const blade = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 14 }).translate(0, 0, -0.003).rotateX(Math.PI / 2);
    const edge = new THREE.TubeGeometry(new THREE.CubicBezierCurve3(new THREE.Vector3(0.018, 0, 0.13), new THREE.Vector3(0.016, 0, 0.335), new THREE.Vector3(0.115, 0, 0.408), new THREE.Vector3(0.232, 0, 0.33)), 16, 0.0026, 5);
    const one = () => make([[rod(0.0155, 0.017, 0.24), wrap], [rod(0.022, 0.022, 0.025), iron, 0, 0, 0.12], [blade, iron], [edge, glow], ...[0, 1, 2, 3].map(i => [new THREE.TorusGeometry(0.013, 0.004, 5, 10), iron, 0, 0, -0.14 - i * 0.03, Math.PI / 2, 0, i % 2 ? Math.PI / 2 : 0])]);
    return { r: one(), l: one(), tip: 0.44 };
  }
  if (char === 'hex') {
    // A crooked pole and a blade as long as an arm.
    const bone = std('#2a2024', 0.7, 0.1), s = new THREE.Shape(); s.moveTo(-0.03, 1.02); s.bezierCurveTo(0.16, 1.3, 0.56, 1.16, 0.74, 0.76); s.bezierCurveTo(0.5, 1.02, 0.24, 1.04, -0.03, 0.93);
    const blade = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 18 }).translate(0, 0, -0.0025).rotateX(Math.PI / 2);
    const edge = new THREE.TubeGeometry(new THREE.CubicBezierCurve3(new THREE.Vector3(0.02, 0, 0.935), new THREE.Vector3(0.25, 0, 1.035), new THREE.Vector3(0.5, 0, 1.01), new THREE.Vector3(0.735, 0, 0.765)), 20, 0.0032, 5);
    const pole = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.56], [0.018, -0.3], [0, 0], [0, 0.36], [-0.02, 0.7], [0, 1.03]].map(([x, z]) => new THREE.Vector3(x, 0, z))), 30, 0.0145, 8);
    return { r: make([[pole, bone], [rod(0.02, 0.02, 0.1), wrap], [rod(0.02, 0.02, 0.1), wrap, 0.012, 0, -0.42], [rod(0.024, 0.03, 0.11), dark, 0, 0, 0.98], [new THREE.ConeGeometry(0.018, 0.14, 5).rotateX(Math.PI / 2), dark, 0, 0, 1.1], [blade, steel], [edge, glow], [new THREE.TorusGeometry(0.02, 0.004, 6, 14), glow, 0, 0, 0.9]]), tip: 1.12, two: true };
  }
  if (char === 'baba') {
    // An old staff, dark with handling: brass at both ends, rings that chime, and a stone that isn't quite a stone.
    const wood = std('#5b3a20', 0.75, 0), brass = std('#b98a35', 0.35, 0.9), pole = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.62], [0.008, -0.3], [-0.004, 0], [0.01, 0.4], [-0.006, 0.8], [0, 1.08]].map(([x, z]) => new THREE.Vector3(x, 0, z))), 26, 0.018, 9);
    return { r: make([[pole, wood], [rod(0.024, 0.024, 0.07), brass, 0, 0, -0.6], [rod(0.022, 0.03, 0.09), brass, 0, 0, 1.08], [new THREE.TorusGeometry(0.062, 0.008, 7, 22), brass, 0, 0, 1.18, Math.PI / 2], ...[-1, 1].map(s => [new THREE.TorusGeometry(0.026, 0.0045, 6, 14), brass, s * 0.062, -0.028, 1.18, 0, Math.PI / 2]), [new THREE.OctahedronGeometry(0.032), glow, 0, 0, 1.18], [rod(0.021, 0.021, 0.12), std('#27488f', 0.9, 0), 0, 0, 0], [rod(0.021, 0.021, 0.1), std('#27488f', 0.9, 0), 0, 0, -0.34]]), tip: 1.2, two: true };
  }
  if (char === 'doll') {
    // Dressmaker's shears, as long as a leg, not quite closed.
    const rust = std('#8b6a55', 0.5, 0.8), brass = std('#6e4a22', 0.4, 0.85), s = new THREE.Shape(); s.moveTo(-0.012, 0.1); s.lineTo(0.02, 0.1); s.quadraticCurveTo(0.036, 0.35, 0.004, 0.78); s.quadraticCurveTo(-0.01, 0.5, -0.012, 0.1);
    const half = k => { const g = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, k * 0.006).rotateX(Math.PI / 2); if (k < 0) g.rotateZ(Math.PI); return g.rotateY(k * 0.09); };
    return { r: make([[half(1), steel], [half(-1), rust], [rod(0.011, 0.011, 0.17, 8), brass, 0.012, 0, 0.03, 0, -0.16], [rod(0.011, 0.011, 0.17, 8), brass, -0.012, 0, 0.03, 0, 0.16], [new THREE.CylinderGeometry(0.014, 0.014, 0.026, 12), brass, 0, 0, 0.12], ...[-1, 1].map(k => [new THREE.TorusGeometry(0.034, 0.0085, 7, 20), brass, k * 0.034, 0, -0.085, Math.PI / 2])]), tip: 0.8 };
  }
  if (char === 'msa') {
    // A hilt that makes its own blade, and a small projector that throws up a shield. Both are only light: they vanish when put away.
    const see = o => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(o.k), transparent: true, opacity: o.a, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, fog: false });
    const s = new THREE.Shape(); s.moveTo(-0.022, 0); s.lineTo(0.022, 0); s.lineTo(0.022, 0.6); s.lineTo(-0.022, 0.7); s.lineTo(-0.022, 0);
    const blade = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false }).translate(0, 0, -0.003).rotateX(Math.PI / 2), core = new THREE.BoxGeometry(0.008, 0.012, 0.62).translate(0, 0, 0.31), white = std('#cfd6de', 0.3, 0.6);
    const r = make([[rod(0.017, 0.017, 0.19), dark], [rod(0.022, 0.022, 0.03), white, 0, 0, -0.095], [rod(0.024, 0.02, 0.05), white, 0, 0, 0.105], [new THREE.BoxGeometry(0.085, 0.02, 0.018), dark, 0, 0, 0.125], ...[-0.04, 0, 0.04].map(z => [new THREE.TorusGeometry(0.0175, 0.0025, 6, 14), glow, 0, 0, z]), [blade, see({ k: 1.1, a: 0.5 }), 0, 0, 0.135], [core, lit(color, 3.2), 0, 0, 0.135]]);
    const hex = new THREE.CircleGeometry(0.3, 6).rotateX(-Math.PI / 2), rim = new THREE.TorusGeometry(0.3, 0.006, 5, 6).rotateX(-Math.PI / 2), l = make([[new THREE.BoxGeometry(0.06, 0.03, 0.09), dark, 0, 0.035, 0], [new THREE.SphereGeometry(0.014, 12, 8), glow, 0, 0.055, 0], [hex, see({ k: 0.55, a: 0.22 }), 0, 0.12, 0], [rim, lit(color, 1.6), 0, 0.12, 0], [new THREE.TorusGeometry(0.17, 0.0035, 5, 6).rotateX(-Math.PI / 2), lit(color, 1.2), 0, 0.12, 0]]);
    for (const [g, from] of [[r, 8], [l, 2]]) g.children.forEach((m, i) => { if (i >= from) { m.castShadow = false; m.userData.light = true; } });
    return { r, l, tip: 0.8 };
  }
  if (char === 'ronin') {
    // One long, gently curved edge.
    const s = new THREE.Shape(); s.moveTo(-0.012, 0); s.lineTo(0.014, 0); s.quadraticCurveTo(0.004, 0.4, 0.03, 0.72); s.quadraticCurveTo(0.012, 0.7, 0.004, 0.66); s.quadraticCurveTo(-0.02, 0.36, -0.012, 0);
    const blade = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0025, bevelSegments: 1, curveSegments: 14 }).translate(0, 0, -0.002).rotateX(Math.PI / 2), P = (x, z) => new THREE.Vector3(x, 0, z);
    const e = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([P(-0.0155, 0.2), P(-0.0155, 0.45), P(-0.006, 0.68), P(0.026, 0.83)]), 18, 0.0018, 5), polished = std('#c9d2dc', 0.24, 0.98);
    return { r: make([[rod(0.0155, 0.0155, 0.27), std('#1a0c0e', 0.9, 0), 0, 0, -0.045], ...[-0.13, -0.08, -0.03, 0.02, 0.06].map(z => [new THREE.TorusGeometry(0.0155, 0.0024, 5, 12), std('#8d1119', 0.8, 0), 0, 0, z, 0.3]), [new THREE.CylinderGeometry(0.041, 0.041, 0.008, 8).rotateX(Math.PI / 2), std('#6d5320', 0.4, 0.85), 0, 0, 0.098], [rod(0.0165, 0.0165, 0.02), std('#6d5320', 0.4, 0.85), 0, 0, -0.185], [blade, polished, 0, 0, 0.11], [e, lit(color, 1.3)]]), tip: 0.83, two: true };
  }
  if (char === 'titan') {
    const head = new THREE.BoxGeometry(0.2, 0.36, 0.2), face = new THREE.CylinderGeometry(0.115, 0.13, 0.06, 8);
    return { r: make([[rod(0.02, 0.024, 1.15), wrap, 0, 0, 0.1], [rod(0.029, 0.029, 0.05), steel, 0, 0, -0.48], [head, dark, 0, 0, 0.72], [face, steel, 0, 0.2, 0.72], [face, steel, 0, -0.2, 0.72, Math.PI], ...[-0.1, 0, 0.1].map(y => [new THREE.BoxGeometry(0.208, 0.012, 0.208), y ? steel : glow, 0, y, 0.72]), [rod(0.032, 0.032, 0.12), steel, 0, 0, 0.57], [new THREE.ConeGeometry(0.05, 0.13, 6).rotateX(Math.PI / 2), steel, 0, 0, 0.88]]), tip: 0.78, two: true };
  }
  return { r: make([[rod(0.017, 0.02, 0.24), wrap], [rod(0.026, 0.026, 0.03), steel, 0, 0, -0.125], [rod(0.024, 0.017, 0.05), steel, 0, 0, 0.14], [new THREE.TorusGeometry(0.021, 0.005, 6, 14), glow, 0, 0, 0.09]]), tip: 0.15 };
}

// Baba's ring: a hoop of light with short blades round it.
export function wheel(color) {
  const g = new THREE.Group(), hot = lit(color, 3), soft = lit('#ffd9a0', 1.7), spin = g.spin = new THREE.Group(); g.add(spin); const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); spin.add(m); return m; };
  add(new THREE.TorusGeometry(0.34, 0.016, 7, 40), hot); add(new THREE.TorusGeometry(0.24, 0.007, 6, 32), soft); add(new THREE.TorusGeometry(0.07, 0.012, 6, 18), soft);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = add(new THREE.ConeGeometry(0.035, 0.13, 4), hot), s = add(new THREE.BoxGeometry(0.009, 0.17, 0.009), soft); b.position.set(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0); b.rotation.z = a - Math.PI / 2 - 0.5; s.position.set(Math.cos(a) * 0.155, Math.sin(a) * 0.155, 0); s.rotation.z = a - Math.PI / 2; }
  spin.rotation.x = 0; g.mat = hot; return g;
}
// MSA's drone: a small round body with one eye, inside a spinning ring.
export function drone(color) {
  const g = new THREE.Group(), shell = std('#20242c', 0.35, 0.7), white = std('#d5dbe3', 0.35, 0.3), add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = mat === shell; g.add(m); return m; };
  add(new THREE.SphereGeometry(0.075, 20, 14), shell); add(new THREE.SphereGeometry(0.078, 20, 6, 0, Math.PI * 2, 0, 0.9), white); add(new THREE.SphereGeometry(0.034, 14, 10), lit(color, 4), 0, 0, 0.056); add(new THREE.TorusGeometry(0.036, 0.008, 6, 18), white, 0, 0, 0.066);
  for (const s of [1, -1]) add(new THREE.BoxGeometry(0.07, 0.01, 0.03), shell, s * 0.095, 0, 0); const ring = g.ring = add(new THREE.TorusGeometry(0.13, 0.007, 6, 28).rotateX(Math.PI / 2), lit(color, 1.8)); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.018), white), a = i * 2.094; b.position.set(Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13); b.rotation.y = -a; ring.add(b); }
  return g;
}

// The whip: a chain that hangs and drags on its own, and cracks out in front during a strike.
export class Chain {
  constructor(color, n = 26, len = 0.082) {
    this.n = n; this.len = len; this.p = Array.from({ length: n }, V); this.q = Array.from({ length: n }, V); this.fresh = true;
    const link = new THREE.CapsuleGeometry(0.0125, 0.062, 3, 7).rotateX(Math.PI / 2);
    this.mat = std('#241a18', 0.4, 0.8, { emissive: color, emissiveIntensity: 1.2 });
    this.mesh = new THREE.InstancedMesh(link, this.mat, n); this.mesh.frustumCulled = false; 
  }
  // from: the hand. out: 0 hanging .. 1 fully thrown. aim: where the strike goes. side: which way it bows as it travels.
  update(dt, from, inv, out, aim, side, floor) {
    const { p, q, n, len } = this; if (this.fresh || p[0].distanceTo(from) > 2) { p.forEach((v, i) => { v.copy(from); v.y = Math.max(floor + 0.02, from.y - i * len); q[i].copy(v); }); this.fresh = false; }
    const steps = Math.min(3, Math.max(1, Math.round(dt * 60))), h = Math.min(dt / steps, 1 / 40);
    for (let s = 0; s < steps; s++) {
      for (let i = 1; i < n; i++) { const v = p[i]; a.copy(v).sub(q[i]).multiplyScalar(0.965); q[i].copy(v); v.add(a); v.y -= 11 * h * h; }
      if (out > 0) for (let i = 1; i < n; i++) { // a wave runs down the chain and straightens it towards the target
        const k = i / (n - 1), bow = Math.sin(k * Math.PI) * (1 - out) * 0.9, w = Math.min(1, out * 1.6) * 0.55;
        b.copy(from).addScaledVector(aim, k * n * len * (0.35 + 0.65 * out)).addScaledVector(side, bow); b.y += Math.sin(k * 5) * 0.1 * (1 - out); p[i].lerp(b, w);
      }
      for (let r = 0; r < 5; r++) { p[0].copy(from); for (let i = 1; i < n; i++) { a.copy(p[i]).sub(p[i - 1]); const l = a.length() || 1e-4, f = (l - len) / l; if (i > 1) { p[i - 1].addScaledVector(a, f * 0.5); p[i].addScaledVector(a, -f * 0.5); } else p[i].addScaledVector(a, -f); } }
      for (let i = 1; i < n; i++) if (p[i].y < floor + 0.02) { p[i].y = floor + 0.02; p[i].x += (q[i].x - p[i].x) * 0.4; p[i].z += (q[i].z - p[i].z) * 0.4; }
    }
    for (let i = 0; i < n; i++) { a.copy(p[Math.min(n - 1, i + 1)]).sub(p[Math.max(0, i - 1)]).normalize(); Q.setFromUnitVectors(Z, a); M4.compose(p[i], Q, ONE).premultiply(inv); this.mesh.setMatrixAt(i, M4); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  tip() { return this.p[this.n - 1]; }
}

// A strip of cloth pinned at one end: a chain of points that hangs, swings, and rests on the legs instead of passing through them.
const COLS = 5, L1 = V(), L2 = V(), W = V(), LEG = [['thigh_l', 'calf_l', 0.092], ['calf_l', 'foot_l', 0.068], ['thigh_r', 'calf_r', 0.092], ['calf_r', 'foot_r', 0.068]];
export class Strip {
  // out: which way it hangs off the body, [sideways, forwards].
  constructor({ bone, at, len = 0.7, w = 0.09, taper = 0.7, color, hem, n = 9, out = [0, -1], gap = 0.15 }) {
    Object.assign(this, { bone, n, seg: len / (n - 1), w, taper, out, gap }); this.pin = new THREE.Vector3(...at); this.fresh = true;
    this.p = Array.from({ length: n }, V); this.q = Array.from({ length: n }, V); this.legs = LEG.map(() => [V(), V()]);
    const g = this.geo = new THREE.BufferGeometry(), idx = [], col = [], base = new THREE.Color(color), edge = new THREE.Color(hem ?? color).multiplyScalar(hem ? 1 : 1.5); this.pos = new Float32Array(n * COLS * 3); this.nor = new Float32Array(n * COLS * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < COLS; k++) { const h = i === n - 1 ? edge : base, d = k % 2 ? 0.72 : 1; col.push(h.r * d, h.g * d, h.b * d); if (i < n - 1 && k < COLS - 1) { const o = i * COLS + k; idx.push(o, o + 1, o + COLS, o + 1, o + COLS + 1, o + COLS); } }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, std('#fff', 0.88, 0, { side: THREE.DoubleSide, forceSinglePass: true, vertexColors: true })); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
  }
  update(dt, f, t) {
    const { p, q, n, seg, legs } = this, root = f.root, yaw = root.rotation.y, sn = Math.sin(yaw), cs = Math.cos(yaw), from = c.copy(this.local); f.bones[this.bone].localToWorld(from);
    const [os, of] = this.out, ox = os * cs + of * sn, oz = -os * sn + of * cs, size = f.model.scale.x;
    // Teleports carry the cloth along instead of whipping it across the arena.
    if (!this.fresh && p[0].distanceTo(from) > 0.35) { a.copy(from).sub(p[0]); for (let i = 0; i < n; i++) { p[i].add(a); q[i].copy(p[i]); } }
    if (this.fresh) { p.forEach((v, i) => { v.copy(from); v.y -= i * seg; q[i].copy(v); }); this.fresh = false; }
    const fine = f.cheap ? 2 : 4, steps = Math.min(f.cheap ? 1 : 3, Math.max(1, Math.round(dt * 60))), h = Math.min(dt / steps, 1 / 40), hip = f.bones.pelvis.getWorldPosition(d), wind = 1.2 + Math.sin(t * 1.7) * 0.8 + Math.sin(t * 4.3) * 0.4;
    LEG.forEach(([u, l], i) => { f.bones[u].getWorldPosition(legs[i][0]); f.bones[l].getWorldPosition(legs[i][1]); });
    for (let s = 0; s < steps; s++) {
      for (let i = 1; i < n; i++) { const v = p[i]; a.copy(v).sub(q[i]).multiplyScalar(0.94); q[i].copy(v); v.add(a); v.y -= 9 * h * h; v.x += (wind * 0.5 + Math.sin(t * 5 + i) * 0.35 + ox * 1.3) * h * h; v.z += (Math.cos(t * 3.7 + i * 0.8) * 0.4 + oz * 1.3) * h * h; }
      for (let r = 0; r < fine; r++) {
        p[0].copy(from);
        for (let i = 1; i < n; i++) { a.copy(p[i]).sub(p[i - 1]); const l = a.length() || 1e-4, k = (l - seg) / l; if (i > 1) { p[i - 1].addScaledVector(a, k * 0.5); p[i].addScaledVector(a, -k * 0.5); } else p[i].addScaledVector(a, -k); }
        for (let i = 1; i < n; i++) {
          const v = p[i], o = (v.x - hip.x) * ox + (v.z - hip.z) * oz; if (v.y < hip.y + 0.5 && o < this.gap) { v.x += ox * (this.gap - o); v.z += oz * (this.gap - o); }
          for (let j = 0; j < 4; j++) {
            const A = legs[j][0], B = legs[j][1], R = (LEG[j][2] * size + 0.016 + this.w * 0.34) * Math.min(1, 0.55 + i * 0.12); L1.copy(B).sub(A); L2.copy(v).sub(A); const k = Math.max(0, Math.min(1, L2.dot(L1) / L1.lengthSq())); L2.addScaledVector(L1, -k); const m = L2.length(); if (m >= R) continue;
            // Come out on the side it hangs from, so it never gets caught between the legs.
            L2.x += ox * 0.03; L2.z += oz * 0.03; L2.setLength(R - m); v.add(L2);
          }
          if (v.y < root.position.y + 0.03) v.y = root.position.y + 0.03;
        }
      }
    }
    // Lay the strip across the points, pleated, wider or narrower towards the end.
    for (let i = 0; i < n; i++) {
      root.worldToLocal(a.copy(p[i])); root.worldToLocal(b.copy(p[Math.min(n - 1, i + 1)])); root.worldToLocal(c.copy(p[Math.max(0, i - 1)])); b.sub(c).normalize();
      const e = i / (n - 1), tw = Math.sin(t * 2.3 + i * 0.7) * 0.22 * e, ax = -of, az = os; W.set(ax * Math.cos(tw) - az * Math.sin(tw), 0, ax * Math.sin(tw) + az * Math.cos(tw)); c.copy(W).cross(b).normalize();
      const wide = this.w * (1 + (this.taper - 1) * e) / 2, deep = this.w * (0.05 + 0.07 * e);
      for (let k = 0; k < COLS; k++) { const o = (i * COLS + k) * 3, s = k / (COLS - 1) * 2 - 1, f0 = (k % 2 ? 0 : deep * (k === 2 ? 1.5 : 0.7)), lean = k === 2 ? 0 : (k < 2 ? -1 : 1) * (k % 2 ? 0.2 : 0.55); this.pos[o] = a.x + W.x * wide * s + c.x * f0; this.pos[o + 1] = a.y + c.y * f0; this.pos[o + 2] = a.z + W.z * wide * s + c.z * f0; this.nor[o] = c.x + W.x * lean; this.nor[o + 1] = c.y; this.nor[o + 2] = c.z + W.z * lean; }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}
const TAILS = {
  // A short, stiff party skirt, all the way round.
  doll: () => Array.from({ length: 9 }, (_, i) => { const g = i / 9 * 6.283 + 0.35, x = Math.sin(g), z = Math.cos(g); return { bone: 'pelvis', at: [x * 0.135, 1.005, z * 0.105 - 0.005], len: 0.5, w: 0.2, taper: 1.75, color: i % 2 ? '#4a0a12' : '#3d0810', hem: '#b8a98f', n: 6, out: [x, z], gap: 0.17 }; }),
  baba: () => [{ bone: 'pelvis', at: [0.03, 1.0, 0.13], len: 0.62, w: 0.19, taper: 1.1, color: '#1d3f86', hem: '#d9a02a', n: 9, out: [0, 1], gap: 0.13 }, { bone: 'spine_03', at: [0.13, 1.47, -0.13], len: 0.85, w: 0.2, taper: 1.15, color: '#d39a24', hem: '#1d3f86', n: 11 }],
  msa: () => [{ bone: 'pelvis', at: [0.08, 1.0, -0.13], len: 0.5, w: 0.15, taper: 0.9, color: '#1d2129', hem: '#a87a1c', n: 8 }, { bone: 'pelvis', at: [-0.08, 1.0, -0.13], len: 0.5, w: 0.15, taper: 0.9, color: '#1d2129', hem: '#a87a1c', n: 8 }],
  volt: () => [{ bone: 'pelvis', at: [0.1, 1.0, -0.13], len: 0.62, w: 0.055, color: '#26324a' }, { bone: 'pelvis', at: [0.055, 1.0, -0.14], len: 0.5, w: 0.05, color: '#c9d3dd' }],
  ember: () => [{ bone: 'pelvis', at: [-0.05, 1.0, -0.13], len: 0.7, w: 0.17, taper: 0.8, color: '#6b170d', hem: '#d9843a', n: 10 }, { bone: 'pelvis', at: [0.09, 1.0, -0.12], len: 0.56, w: 0.13, taper: 0.6, color: '#3a1511' }],
  shade: () => [{ bone: 'spine_03', at: [0.05, 1.46, -0.13], len: 0.95, w: 0.12, taper: 0.45, color: '#34195a', n: 12 }, { bone: 'spine_03', at: [-0.05, 1.46, -0.13], len: 0.75, w: 0.11, taper: 0.4, color: '#22133d', n: 10 }],
  frost: () => [{ bone: 'pelvis', at: [0.075, 1.0, -0.12], len: 0.86, w: 0.2, taper: 1.2, color: '#8fa1b1', hem: '#dff1fb', n: 11 }, { bone: 'pelvis', at: [-0.075, 1.0, -0.12], len: 0.86, w: 0.2, taper: 1.2, color: '#8fa1b1', hem: '#dff1fb', n: 11 }],
  ronin: () => [{ bone: 'Head', at: [0.012, 1.712, -0.142], len: 0.5, w: 0.034, taper: 0.8, color: '#a3121b', n: 9 }, { bone: 'Head', at: [-0.012, 1.71, -0.142], len: 0.4, w: 0.034, taper: 0.8, color: '#7c0d14', n: 8 }, { bone: 'pelvis', at: [-0.13, 1.0, 0.09], len: 0.5, w: 0.07, taper: 1.1, color: '#161317', hem: '#a07420', n: 8, out: [-0.5, 0.86], gap: 0.13 }],
  reaver: () => [{ bone: 'spine_03', at: [0.09, 1.46, -0.15], len: 1.1, w: 0.16, taper: 0.8, color: '#191712', hem: '#3b3626', n: 12 }, { bone: 'spine_03', at: [-0.09, 1.46, -0.15], len: 0.95, w: 0.15, taper: 0.6, color: '#121009', hem: '#3b3626', n: 11 }, { bone: 'pelvis', at: [0.05, 0.99, 0.13], len: 0.5, w: 0.13, taper: 0.7, color: '#1c1913', n: 8, out: [0.1, 1], gap: 0.13 }],
  hex: () => [[0.075, 1.0, -0.12, 0.92, 0, -1], [-0.075, 1.0, -0.12, 0.92, 0, -1], [0.15, 1.0, -0.02, 0.9, 1, -0.1], [-0.15, 1.0, -0.02, 0.9, -1, -0.1], [0.02, 1.0, 0.11, 0.62, 0.15, 1]].map(([x, y, z, len, ox, oz], i) => ({ bone: 'pelvis', at: [x, y, z], len, w: i === 4 ? 0.15 : 0.2, taper: i === 4 ? 0.7 : 1.35, color: i % 2 ? '#120a11' : '#0d080d', hem: '#5c1238', n: i === 4 ? 8 : 11, out: [ox, oz], gap: 0.14 })),
  // A sash knotted on the right hip.
  titan: () => [{ bone: 'pelvis', at: [-0.165, 1.005, 0.015], len: 0.52, w: 0.105, taper: 1.15, color: '#6e3a22', hem: '#c99a52', out: [-1, 0], gap: 0.15 }, { bone: 'pelvis', at: [-0.158, 1.005, -0.05], len: 0.38, w: 0.09, taper: 1.1, color: '#57301f', hem: '#c99a52', n: 7, out: [-1, 0], gap: 0.145 }],
};
// Where a weapon rests when it isn't in the hand: bone, place, and the way it points. Rest pose, before scaling.
export const HOLSTER = {
  baba: { r: ['spine_03', [-0.17, 0.98, -0.18], [0.26, 0.96, -0.04]] },
  doll: { r: ['spine_03', [0.13, 1.42, -0.17], [-0.42, -0.88, 0.05]] },
  msa: { r: ['pelvis', [-0.17, 0.96, 0.03], [0.05, 1, 0.1]], l: ['pelvis', [0.165, 0.99, 0.0], [0, 1, 0.1]] },
  volt: { r: ['spine_03', [-0.1, 1.5, -0.165], [0.42, -0.88, 0.2]], l: ['spine_03', [0.1, 1.5, -0.185], [-0.42, -0.88, 0.2]] },
  shade: { r: ['spine_03', [-0.085, 1.43, -0.15], [0.42, -0.88, 0.16]], l: ['spine_03', [0.085, 1.43, -0.165], [-0.42, -0.88, 0.16]] },
  titan: { r: ['spine_03', [-0.13, 1.44, -0.2], [0.34, -0.92, 0.2]] },
  frost: { r: ['spine_03', [-0.2, 1.02, -0.17], [0.3, 0.95, -0.04]] },
  reaver: { r: ['pelvis', [-0.2, 1.0, 0.0], [-0.1, -1, 0.05]], l: ['pelvis', [0.2, 1.0, 0.0], [0.1, -1, 0.05]] },
  hex: { r: ['spine_03', [0.16, 0.98, -0.18], [-0.26, 0.96, -0.05]] },
  ronin: { r: ['pelvis', [0.148, 0.99, 0.02], [0.12, -0.42, -0.9]] },
  ember: { r: ['pelvis', [-0.165, 0.99, 0.02], [0.05, -1, 0.1]] },
};
// The key that keeps her going.
export const windKey = () => { const g = new THREE.Group(), t = new THREE.Group(), m = std('#9a7434', 0.35, 0.9), put = (geo, x, y, z) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; t.add(q); }; put(new THREE.CylinderGeometry(0.011, 0.011, 0.13, 10).rotateX(Math.PI / 2), 0, 0, -0.05); for (const s of [-1, 1]) put(new THREE.TorusGeometry(0.036, 0.011, 7, 20), s * 0.04, 0, -0.12); g.add(t); return g; };
// The whip's chain, wound up on the hip.
export const coil = color => { const g = new THREE.Group(); for (const [r, y, z] of [[0.062, 0, 0], [0.056, -0.008, 0.012], [0.066, 0.006, -0.012]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.009, 6, 22), std('#241a18', 0.4, 0.8, { emissive: color, emissiveIntensity: 0.35 })); m.position.set(0, y, z); g.add(m); } return g; };
// All of one fighter's cloth is a single mesh: each strip moves its own part of it.
export const strips = char => {
  const all = TAILS[char]().map(o => new Strip(o)), g = new THREE.BufferGeometry(), sum = all.reduce((n, t) => n + t.pos.length, 0), pos = new Float32Array(sum), nor = new Float32Array(sum), col = new Float32Array(sum), idx = []; let at = 0;
  for (const t of all) { const n = t.pos.length; col.set(t.geo.attributes.color.array, at); for (const i of t.geo.index.array) idx.push(i + at / 3); t.geo.dispose(); t.pos = pos.subarray(at, at + n); t.nor = nor.subarray(at, at + n); at += n; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const { mesh } = all[0]; mesh.geometry = g; for (const t of all) { t.geo = g; t.mesh = mesh; } return all;
};
