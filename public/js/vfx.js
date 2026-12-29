// Sparks, fire, lightning, shockwaves, cracks and motion trails.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const N = 2200, C = new THREE.Color(), V = new THREE.Vector3(), W = new THREE.Vector3(), D = new THREE.Vector3();
const R = (a, b) => a + Math.random() * (b - a);
const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

function starTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128);
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 70); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-128, -128, 256, 256);
  for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + (i % 3) * 0.15, l = 60 + (i * 47 % 66), w = 3 + i % 4; g.save(); g.rotate(a); const q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -w); g.lineTo(l, 0); g.lineTo(0, w); g.fill(); g.restore(); }
  return new THREE.CanvasTexture(c);
}
function crackTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.translate(256, 256); g.strokeStyle = '#fff'; g.lineCap = 'round';
  const go = (x, y, a, l, w) => { if (l < 14 || w < 0.5) return; const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); go(nx, ny, a + R(-0.6, 0.6), l * R(0.72, 0.95), w * 0.8); if (Math.random() < 0.55) go(nx, ny, a + R(-1.3, 1.3), l * 0.6, w * 0.55); };
  for (let i = 0; i < 9; i++) go(0, 0, i / 9 * 6.283 + R(-0.2, 0.2), R(34, 56), R(5, 9));
  return new THREE.CanvasTexture(c);
}

export class Vfx {
  constructor(scene) {
    this.scene = scene; this.i = 0; this.live = []; this.trails = new Map(); this.sheets = new Map();
    this.p = Array.from({ length: N }, () => ({ life: 0 }));
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.size = new Float32Array(N);
    for (const [n, a, k] of [['position', this.pos, 3], ['color', this.col, 3], ['size', this.size, 1]]) g.setAttribute(n, new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      ...add, uniforms: { uH: { value: 800 } },
      vertexShader: 'attribute float size; attribute vec3 color; uniform float uH; varying vec3 vC; void main(){ vC = color; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(size * uH * projectionMatrix[1][1] * .5 / max(-p.z, .2), 220.); }',
      fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = exp(-r * r * 4.5) - .011; if (a <= 0.) discard; gl_FragColor = vec4(vC * a, 1.); }',
    }));
    this.points.frustumCulled = false; scene.add(this.points);
    this.star = starTexture(); this.crack = crackTexture();
    this.ringGeo = new THREE.RingGeometry(0.82, 1, 64); this.plane = new THREE.PlaneGeometry(1, 1);
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight('#fff', 0, 9, 1.8); scene.add(l); return l; });
    this.li = 0;
    this.rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: '#3a3f47', roughness: 0.9, flatShading: true }), 40);
    this.rocks.frustumCulled = false; this.rocks.castShadow = true; this.rock = Array.from({ length: 40 }, () => ({ s: 0 })); scene.add(this.rocks);
  }

  emit(o) {
    const p = this.p[this.i = (this.i + 1) % N];
    p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0;
    p.life = p.max = o.life ?? 0.5; p.s = o.s ?? 0.1; p.grow = o.grow ?? 0; p.g = o.g ?? 0; p.drag = o.drag ?? 1;
    C.set(o.c ?? '#fff'); const k = o.k ?? 2; p.r = C.r * k; p.gr = C.g * k; p.b = C.b * k;
  }
  burst(at, c, n, sp, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = R(0, 6.283), u = R(-1, 1), q = Math.sqrt(1 - u * u), v = sp * R(0.3, 1);
      this.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * q * v + (o.dx ?? 0), vy: u * v + (o.up ?? 0), vz: Math.sin(a) * q * v + (o.dz ?? 0), c: Math.random() < 0.3 ? '#fff' : c, s: R(0.03, 0.09), life: R(0.2, 0.55), g: 9, drag: 2.5, k: 4, ...o.p });
    }
  }
  fire(at, n = 6, r = 0.15, k = 1) {
    for (let i = 0; i < n; i++) this.emit({ x: at.x + R(-r, r), y: at.y + R(-r, r), z: at.z + R(-r, r), vx: R(-0.4, 0.4), vy: R(0.6, 2) * k, vz: R(-0.4, 0.4), c: ['#ff3b0a', '#ff7a1a', '#ffc14d'][Math.random() * 3 | 0], s: R(0.12, 0.34) * k, grow: -0.35, life: R(0.2, 0.5), k: 1.1, g: -1 });
  }
  // Drops knocked loose, carried the way the blow went.
  sweat(at, dx, dz, n = 8) { for (let i = 0; i < n; i++) this.emit({ x: at.x, y: at.y, z: at.z, vx: dx * R(0.5, 4) + R(-1.3, 1.3), vy: R(-0.3, 2.4), vz: dz * R(0.5, 4) + R(-1.3, 1.3), c: '#dfe9f5', s: R(0.012, 0.03), life: R(0.3, 0.65), g: 11, drag: 1.2, k: 0.9 }); }
  smoke(at, c, n = 10, r = 0.4) { for (let i = 0; i < n; i++) this.emit({ x: at.x + R(-r, r), y: at.y + R(-r, r), z: at.z + R(-r, r), vx: R(-1, 1), vy: R(0, 1.2), vz: R(-1, 1), c, s: R(0.4, 0.9), grow: 0.7, life: R(0.4, 0.9), k: 0.16, drag: 2 }); }

  mesh(geo, mat, life, tick) { const m = new THREE.Mesh(geo, mat); this.scene.add(m); this.live.push({ m, life, max: life, tick }); return m; }
  flashAt(at, c, size = 1, life = 0.14) {
    const m = this.mesh(this.plane, new THREE.MeshBasicMaterial({ ...add, map: this.star, color: new THREE.Color(c).lerp(new THREE.Color('#fff'), 0.45).multiplyScalar(3), depthTest: false }), life, (o, t, cam) => { o.quaternion.copy(cam.quaternion); o.rotateZ(o.userData.r); o.scale.setScalar(size * (0.55 + t * 0.9)); o.material.opacity = 1 - t * t; });
    m.position.copy(at); m.userData.r = R(0, 6.283); m.renderOrder = 5;
  }
  light(at, c, k = 30, life = 0.25) { const l = this.lights[this.li = (this.li + 1) % 2]; l.position.copy(at); l.color.set(c); l.userData = { k, life, max: life }; }
  ring(at, c, size, life = 0.45, flat = true) {
    const m = this.mesh(this.ringGeo, new THREE.MeshBasicMaterial({ ...add, color: new THREE.Color(c).multiplyScalar(2.6), side: THREE.DoubleSide, forceSinglePass: true }), life, (o, t, cam) => { if (!flat) o.quaternion.copy(cam.quaternion); o.scale.setScalar(size * (0.1 + 0.9 * (1 - (1 - t) ** 3))); o.material.opacity = (1 - t) ** 1.5; });
    m.position.copy(at); if (flat) { m.rotation.x = -Math.PI / 2; m.position.y = Math.max(0.03, at.y); }
  }
  cracks(at, c, size = 5, life = 5) {
    const m = this.mesh(this.plane, new THREE.MeshBasicMaterial({ ...add, map: this.crack, color: new THREE.Color(c) }), life, (o, t) => { o.scale.setScalar(size * Math.min(1, 0.35 + t * 14)); o.material.color.set(c).multiplyScalar(3 * Math.exp(-t * 5) + 0.25); o.material.opacity = t > 0.7 ? (1 - t) / 0.3 : 1; });
    m.position.set(at.x, 0.012, at.z); m.rotation.set(-Math.PI / 2, 0, R(0, 6.283));
  }
  debris(at, n = 14, k = 1) {
    let c = 0;
    for (const r of this.rock) { if (c >= n) break; if (r.s > 0) continue; c++; const a = R(0, 6.283), v = R(1, 4) * k; Object.assign(r, { x: at.x + Math.cos(a) * 0.4, y: 0.1, z: at.z + Math.sin(a) * 0.4, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: R(3, 7) * k, s: R(0.4, 1.6), t: 0, r: R(0, 6) }); }
  }
  // A clump of ice crystals that shoots up out of the floor, stands a moment, then sinks away.
  ice(at, size = 1, life = 0.9, spread = 1) {
    if (!this.iceGeo) {
      const pos = []; for (const [x, z, h, r, tx, tz] of [[0, 0, 1, 0.13, 0.04, 0.05], [0.17, 0.05, 0.72, 0.1, 0.3, 0.06], [-0.16, 0.08, 0.66, 0.1, -0.32, 0.1], [0.05, -0.17, 0.6, 0.09, 0.08, -0.34], [-0.07, 0.19, 0.5, 0.085, -0.1, 0.36], [0.22, -0.14, 0.4, 0.07, 0.42, -0.26], [-0.22, -0.12, 0.42, 0.075, -0.42, -0.2]]) {
        const top = [x + tx * h, h, z + tz * h], ringAt = (i, y, k) => { const a = i / 5 * 6.2832 + h * 9; return [x + tx * y + Math.cos(a) * r * k, y, z + tz * y + Math.sin(a) * r * k]; };
        for (let i = 0; i < 5; i++) { const a = ringAt(i, -0.05, 0.8), b = ringAt(i + 1, -0.05, 0.8), c = ringAt(i, h * 0.62, 1), d = ringAt(i + 1, h * 0.62, 1); pos.push(...a, ...c, ...b, ...b, ...c, ...d, ...c, ...top, ...d); }
      }
      this.iceGeo = new THREE.BufferGeometry(); this.iceGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.iceGeo.computeVertexNormals();
      this.iceMat = new THREE.MeshStandardMaterial({ color: '#a6dcf6', roughness: 0.08, metalness: 0.15, emissive: '#5fb9e8', emissiveIntensity: 0.35, flatShading: true });
    }
    const m = this.mesh(this.iceGeo, this.iceMat, life, (o, t) => { const up = Math.min(1, t * life / 0.07), down = Math.max(0, (t - 0.78) / 0.22); o.scale.set(size * spread * (0.6 + 0.4 * up), size * up * (1 - down) + 0.001, size * spread * (0.6 + 0.4 * up)); });
    m.position.copy(at); m.rotation.y = R(0, 6.283); m.castShadow = true; m.userData.share = true; m.scale.setScalar(0.001); return m;
  }
  // A chain from one point to another, for this frame only. sag: how far it droops. hook: put the hook on the far end.
  links(from, to, sag = 0, hook = true) {
    if (!this.linkM) {
      const iron = this.iron = new THREE.MeshStandardMaterial({ color: '#5b564f', roughness: 0.35, metalness: 0.9, emissive: '#d3e83a', emissiveIntensity: 0.1 });
      this.linkM = new THREE.InstancedMesh(new THREE.TorusGeometry(0.021, 0.0068, 5, 9).scale(1, 1.65, 1), iron, 360);
      const s = new THREE.Shape(); s.moveTo(-0.02, 0); s.bezierCurveTo(-0.03, 0.2, 0.02, 0.3, 0.14, 0.33); s.bezierCurveTo(0.26, 0.33, 0.29, 0.18, 0.22, 0.06); s.bezierCurveTo(0.23, 0.17, 0.18, 0.25, 0.12, 0.25); s.bezierCurveTo(0.05, 0.23, 0.02, 0.15, 0.02, 0);
      this.hookM = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -0.01), iron, 8);
      for (const m of [this.linkM, this.hookM]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; this.scene.add(m); } this.nl = this.nh = 0;
    }
    const o = this.dummy ??= new THREE.Object3D(), L = from.distanceTo(to), n = Math.min(110, Math.ceil(L / 0.056)), up = new THREE.Vector3(0, 1, 0), at = k => new THREE.Vector3().lerpVectors(from, to, k).setY(from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * sag); let p = at(0);
    for (let i = 0; i < n && this.nl < 360; i++) { const q = at((i + 1) / n), d = q.clone().sub(p).normalize(); o.position.copy(p).add(q).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(up, d); if (i % 2) o.rotateY(Math.PI / 2); o.scale.setScalar(1); o.updateMatrix(); this.linkM.setMatrixAt(this.nl++, o.matrix); if (i === n - 1 && hook && this.nh < 8) { o.position.copy(to); o.quaternion.setFromUnitVectors(up, d); o.scale.setScalar(0.9); o.updateMatrix(); this.hookM.setMatrixAt(this.nh++, o.matrix); } p = q; }
  }
  // Dead hands: a ring of them claws up out of the floor, holds, and sinks back.
  hands(at, size = 1, life = 0.9) {
    if (!this.handGeo) {
      const parts = [], M = new THREE.Matrix4(), O = new THREE.Object3D(), put = (g, m) => parts.push(g.toNonIndexed().applyMatrix4(m));
      for (let i = 0; i < 8; i++) {
        const g = i / 8 * 6.2832 + (i % 3) * 0.2, r = 0.42 - (i % 2) * 0.1, h = 0.52 + (i * 37 % 10) / 28, base = new THREE.Object3D(); base.position.set(Math.sin(g) * r, 0, Math.cos(g) * r); base.rotation.set(0, g + Math.PI, 0); base.updateMatrix();
        const arm = new THREE.Object3D(); arm.rotation.x = 0.2 + (i % 3) * 0.1; arm.updateMatrix(); const A = base.matrix.clone().multiply(arm.matrix), seg = (x, y, z, rx, rz, l, a, b) => { O.position.set(x, y, z); O.rotation.set(rx, 0, rz); O.updateMatrix(); put(new THREE.CylinderGeometry(b, a, l, 5).translate(0, l / 2, 0), M.copy(A).multiply(O.matrix)); };
        seg(0, -0.1, 0, 0, 0, h + 0.1, 0.042, 0.026); seg(0, h - 0.02, 0, 0.35, 0, 0.1, 0.03, 0.046);
        for (let f = 0; f < 4; f++) { const x = (f - 1.5) * 0.023, y = h + 0.07, z = 0.032; seg(x, y, z, 0.55 + (f % 2) * 0.2, -(f - 1.5) * 0.2, 0.075, 0.0125, 0.01); seg(x + (f - 1.5) * 0.008, y + 0.06, z + 0.045, 1.5, -(f - 1.5) * 0.15, 0.075, 0.01, 0.003); }
        seg(0.04, h + 0.02, 0.02, 0.9, -0.9, 0.08, 0.012, 0.004);
      }
      this.handGeo = mergeGeometries(parts); this.handGeo.computeVertexNormals(); this.handMat = new THREE.MeshStandardMaterial({ color: '#74666c', roughness: 0.75, flatShading: true, emissive: '#ff4fae', emissiveIntensity: 0.07 });
    }
    const turn = R(0, 6.283), m = this.mesh(this.handGeo, this.handMat, life, (o, t) => { const s = t * life, up = Math.min(1, s / 0.1), down = Math.max(0, (t - 0.8) / 0.2); o.position.y = -0.85 * size * (1 - up * (2 - up)) - 0.85 * size * down * down; o.rotation.y = turn + Math.sin(s * 9) * 0.07; const q = 1 + Math.sin(s * 13) * 0.03; o.scale.set(size * q, size, size * q); });
    m.position.set(at.x, -1, at.z); m.castShadow = true; m.userData.share = true; return m;
  }
  // Kaal's own: rusted chains burst up in a ring, bend over at the top, and their hooks swing.
  chains(at, size = 1, life = 0.9) {
    if (!this.chainGeo) {
      const parts = [], O = new THREE.Object3D(), link = new THREE.TorusGeometry(0.021, 0.0068, 5, 8).scale(1.15, 1.8, 1.15), s = new THREE.Shape(); s.moveTo(-0.02, 0); s.bezierCurveTo(-0.03, 0.2, 0.02, 0.3, 0.14, 0.33); s.bezierCurveTo(0.26, 0.33, 0.29, 0.18, 0.22, 0.06); s.bezierCurveTo(0.23, 0.17, 0.18, 0.25, 0.12, 0.25); s.bezierCurveTo(0.05, 0.23, 0.02, 0.15, 0.02, 0);
      const hook = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, -0.01), up = new THREE.Vector3(0, 1, 0), put = g => parts.push((g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(O.matrix));
      for (let i = 0; i < 6; i++) {
        const g = i / 6 * 6.2832 + (i % 2) * 0.3, r = 0.62 - (i % 3) * 0.08, h = 0.75 + (i * 37 % 10) / 20, c = Math.sin(g), z = Math.cos(g), curve = new THREE.CatmullRomCurve3([[r, -0.3], [r * 1.05, h * 0.5], [r * 0.8, h], [r * 0.42, h * 1.02]].map(([a, y]) => new THREE.Vector3(c * a, y, z * a))), n = Math.round(curve.getLength() / 0.058); let p = curve.getPointAt(0);
        for (let k = 1; k <= n; k++) { const q = curve.getPointAt(k / n), d = q.clone().sub(p).normalize(); O.position.copy(p).add(q).multiplyScalar(0.5); O.quaternion.setFromUnitVectors(up, d); if (k % 2) O.rotateY(Math.PI / 2); O.scale.setScalar(1); O.updateMatrix(); put(link); if (k === n) { O.position.copy(q); O.quaternion.setFromUnitVectors(up, d.clone().setY(-0.8).normalize()); O.scale.setScalar(0.75); O.updateMatrix(); put(hook); } p = q; }
      }
      this.chainGeo = mergeGeometries(parts); this.chainMat = new THREE.MeshStandardMaterial({ color: '#5f574c', roughness: 0.4, metalness: 0.85, emissive: '#d3e83a', emissiveIntensity: 0.05 });
    }
    const turn = R(0, 6.283), m = this.mesh(this.chainGeo, this.chainMat, life, (o, t) => { const s = t * life, up = Math.min(1, s / 0.12), down = Math.max(0, (t - 0.8) / 0.2); o.position.y = -1.6 * size * (1 - up * (2 - up)) - 1.6 * size * down * down; o.rotation.y = turn + Math.sin(s * 6) * 0.06 + s * 0.12; const q = 1 + Math.sin(s * 11) * 0.025; o.scale.set(size * q, size, size * q); });
    m.position.set(at.x, -2, at.z); m.castShadow = true; m.userData.share = true; return m;
  }
  // The floor goes black where something is about to come up.
  grave(at, r = 0.9, life = 0.6) { const m = this.mesh(this.disc ??= new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#080306', transparent: true, opacity: 0.88, depthWrite: false }), life, (o, t) => o.scale.setScalar(r * Math.min(1, t * 7) * (1 - Math.max(0, (t - 0.8) / 0.2)) + 0.001)); m.position.set(at.x, 0.018, at.z); m.scale.setScalar(0.001); }
  shards(at, c, n = 24, v = 5) { this.burst(at, c, n, v, { up: 1.5, p: { g: 12, s: 0.06, life: 0.7 } }); this.smoke(at, '#bfe4f5', 6, 0.3); }
  // A jagged ribbon that faces the camera.
  bolt(a, b, c, w = 0.05, life = 0.16, jag = 0.16) {
    const n = Math.max(6, Math.min(44, a.distanceTo(b) * 3.2 | 0)), pts = [], len = a.distanceTo(b);
    for (let i = 0; i <= n; i++) { const k = i / n, e = Math.sin(k * Math.PI) * jag * Math.min(2.2, len * 0.5); pts.push(new THREE.Vector3().lerpVectors(a, b, k).add(V.set(R(-e, e), R(-e, e), R(-e, e)))); }
    const g = new THREE.BufferGeometry(), pos = new Float32Array(pts.length * 6), idx = [];
    for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = this.mesh(g, new THREE.MeshBasicMaterial({ ...add, color: new THREE.Color(c).lerp(new THREE.Color('#fff'), 0.5).multiplyScalar(5), side: THREE.DoubleSide, forceSinglePass: true }), life, (o, t, cam) => { ribbon(pos, pts, cam, k => w * (1 - t * 0.6)); g.attributes.position.needsUpdate = true; o.material.opacity = Math.random() < 0.25 ? 0.4 : 1 - t * t; });
    m.frustumCulled = false; m.userData.own = true;
  }
  // A straight blade of light, for sword cuts.
  slash(mid, dir, len, c, life = 0.3, w = 0.035) {
    const a = mid.clone().addScaledVector(dir, -len / 2), b = mid.clone().addScaledVector(dir, len / 2), pts = [0, 0.25, 0.5, 0.75, 1].map(k => a.clone().lerp(b, k)), pos = new Float32Array(30), g = new THREE.BufferGeometry(), idx = [];
    for (let i = 0; i < 4; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = this.mesh(g, new THREE.MeshBasicMaterial({ ...add, color: new THREE.Color(c).lerp(new THREE.Color('#fff'), 0.55).multiplyScalar(5), side: THREE.DoubleSide, forceSinglePass: true, depthTest: false }), life, (o, t, cam) => { ribbon(pos, pts, cam, k => w * Math.sin(k * Math.PI) * (1 - t)); g.attributes.position.needsUpdate = true; });
    m.frustumCulled = false; m.userData.own = true;
  }
  // Streak behind a fist or foot.
  trail(key, point, c, on, dt) {
    let t = this.trails.get(key);
    if (!t) {
      if (!on) return;
      const n = 9, pos = new Float32Array(n * 6), g = new THREE.BufferGeometry(), idx = [];
      for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...add, color: new THREE.Color(c).multiplyScalar(0.8), side: THREE.DoubleSide, forceSinglePass: true })); m.frustumCulled = false; this.scene.add(m);
      t = { m, pos, pts: Array.from({ length: n }, () => new THREE.Vector3()), on: 0, acc: 0 }; this.trails.set(key, t);
    }
    if (on && t.on < 0.02) t.pts.forEach(p => p.copy(point));
    t.on = on ? 1 : t.on * 0.8;
    // Sample on a fixed clock so the streak is the same length at any frame rate.
    t.acc += dt; t.pts[0].copy(point);
    for (let i = 0; t.acc > 0.013 && i < 4; i++) { t.acc -= 0.013; const l = t.pts.pop(); l.copy(point); t.pts.unshift(l); }
    if (t.acc > 0.013) t.acc = 0;
    t.m.visible = t.on > 0.02;
  }
  // The streak a blade, stick or hammer leaves: a sheet between its two ends, fading behind it.
  swoosh(key, ends, c, on, dt) {
    const n = 11; let t = this.sheets.get(key);
    if (!t) {
      if (!on) return;
      const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), col = new Float32Array(n * 6), idx = [];
      for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...add, vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true })); m.frustumCulled = false; this.scene.add(m);
      t = { m, pos, col, e: Array.from({ length: n }, () => [new THREE.Vector3(), new THREE.Vector3()]), on: 0, acc: 0 }; this.sheets.set(key, t);
    }
    if (!ends || (!on && t.on < 0.02)) { t.on = 0; t.m.visible = false; return; }
    if (on && (t.on < 0.02 || t.e[0][1].distanceTo(ends[1]) > 0.9)) for (const p of t.e) { p[0].copy(ends[0]); p[1].copy(ends[1]); }
    t.on = on ? 1 : t.on * Math.exp(-dt * 16); t.acc += dt;
    for (let i = 0; t.acc > 0.011 && i < 5; i++) { t.acc -= 0.011; const l = t.e.pop(); l[0].copy(ends[0]); l[1].copy(ends[1]); t.e.unshift(l); }
    if (t.acc > 0.011) t.acc = 0; t.e[0][0].copy(ends[0]); t.e[0][1].copy(ends[1]);
    C.set(c); t.e.forEach(([a, b], i) => { const k = (1 - i / (n - 1)) ** 1.6 * t.on; t.pos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6); t.col.set([C.r * k * 0.12, C.g * k * 0.12, C.b * k * 0.12, (C.r * 0.7 + 0.3) * k * 1.1, (C.g * 0.7 + 0.3) * k * 1.1, (C.b * 0.7 + 0.3) * k * 1.1], i * 6); });
    t.m.visible = true; t.m.geometry.attributes.position.needsUpdate = t.m.geometry.attributes.color.needsUpdate = true;
  }
  // Take away whatever a scene left lying on the floor.
  sweep(all) { this.live = this.live.filter(e => { if (e.keep || (!all && e.max < 1.4)) return true; e.m.removeFromParent(); if (!e.m.userData.share) e.m.material.dispose(); if (e.m.userData.own) e.m.geometry.dispose(); return false; }); }
  clear() { this.sweep(true); for (const t of this.sheets.values()) { t.m.removeFromParent(); t.m.geometry.dispose(); t.m.material.dispose(); } this.sheets.clear(); for (const t of this.trails.values()) { t.m.removeFromParent(); t.m.geometry.dispose(); t.m.material.dispose(); } this.trails.clear(); for (const r of this.rock) r.s = 0; }
  // What was played for warming up leaves at once; only its materials stay.
  cool() { for (const e of this.live) { e.m.removeFromParent(); if (e.m.userData.own) e.m.geometry.dispose(); } this.live = []; }
  // Play one of everything during loading and hang on to the materials, so the first punch doesn't stutter.
  warm() {
    const a = new THREE.Vector3(0, 1, 0), b = new THREE.Vector3(1, 2, 0);
    this.flashAt(a, '#fff'); this.ring(a, '#fff', 1); this.ring(a, '#fff', 1, 0.4, false); this.cracks(a, '#fff', 1, 0.4); this.bolt(a, b, '#fff'); this.slash(a, b, 1, '#fff'); this.fire(a); this.debris(a, 2); this.ice(a); this.links(a, b); this.hands(b); this.chains(b); this.grave(b);
    for (const e of this.live) e.keep = true;
    this.trail('warm', a, '#fff', true, 0.02); const t = this.trails.get('warm'); this.trails.delete('warm'); this.kept = t.m; setTimeout(() => t.m.removeFromParent(), 500);
    this.swoosh('warm', [a, b], '#fff', true, 0.02); const s = this.sheets.get('warm'); this.sheets.delete('warm'); this.kept2 = s.m; setTimeout(() => s.m.removeFromParent(), 500);
  }

  update(dt, cam, h) {
    this.points.material.uniforms.uH.value = h;
    // Only what's alive is worked out, packed at the front, and sent to the graphics chip.
    let i = 0; for (const p of this.p) {
      if (p.life <= 0) continue;
      p.life -= dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02 && p.g > 0) { p.y = 0.02; p.vy *= -0.4; }
      const k = Math.max(0, p.life / p.max), f = k * k * (3 - 2 * k);
      const j = i * 3; this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z; this.col[j] = p.r * f; this.col[j + 1] = p.gr * f; this.col[j + 2] = p.b * f; this.size[i++] = Math.max(0, p.s + p.grow * (1 - k));
    }
    this.points.visible = i > 0; this.geo.setDrawRange(0, i); if (i) for (const n of ['position', 'color', 'size']) { const a = this.geo.attributes[n]; a.clearUpdateRanges(); a.addUpdateRange(0, i * a.itemSize); a.needsUpdate = true; }
    if (this.linkM) { this.linkM.count = this.nl; this.hookM.count = this.nh; this.linkM.instanceMatrix.needsUpdate = this.hookM.instanceMatrix.needsUpdate = true; this.nl = this.nh = 0; }
    this.live = this.live.filter(e => {
      e.life -= dt;
      if (e.life <= 0) { e.m.removeFromParent(); if (!e.keep && !e.m.userData.share) e.m.material.dispose(); if (e.m.userData.own) e.m.geometry.dispose(); return false; }
      e.tick(e.m, 1 - e.life / e.max, cam); return true;
    });
    for (const t of this.trails.values()) if (t.m.visible) { ribbon(t.pos, t.pts, cam, k => 0.042 * (1 - k) * t.on); t.m.geometry.attributes.position.needsUpdate = true; }
    for (const l of this.lights) { const u = l.userData; if (u.life > 0) { u.life -= dt; l.intensity = u.k * Math.max(0, u.life / u.max); } else l.intensity = 0; }
    if (!(this.rocks.visible = this.rock.some(r => r.s > 0))) return;
    const o = this.dummy ??= new THREE.Object3D();
    this.rock.forEach((r, i) => {
      if (r.s > 0) { r.t += dt; r.vy -= 16 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; if (r.y < 0.05) { r.y = 0.05; r.vy *= -0.3; r.vx *= 0.6; r.vz *= 0.6; } if (r.t > 2.5) r.s = Math.max(0, r.s - dt * 2); }
      o.position.set(r.x ?? 0, r.y ?? -9, r.z ?? 0); o.rotation.set((r.r ?? 0) + (r.y > 0.06 ? r.t * 7 : 0), r.r ?? 0, 0); o.scale.setScalar(r.s || 0.0001); o.updateMatrix(); this.rocks.setMatrixAt(i, o.matrix);
    });
    this.rocks.instanceMatrix.needsUpdate = true;
  }
}

function ribbon(out, pts, cam, width) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    D.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]); W.subVectors(cam.position, pts[i]).cross(D);
    const l = W.length(), w = l > 1e-6 ? width(i / (n - 1)) / l : 0, p = pts[i];
    out.set([p.x + W.x * w, p.y + W.y * w, p.z + W.z * w, p.x - W.x * w, p.y - W.y * w, p.z - W.z * w], i * 6);
  }
}
