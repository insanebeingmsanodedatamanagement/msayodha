// Ultimate cutscenes. Each is a list of camera shots plus timed cues, staged in a local frame:
// origin midway between the two, +z from attacker to victim, attacker at z -0.75, victim at +0.75.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sfx as play, voice as cry, speak, lineLength } from './audio.js';
import { LINES } from './lines.js';

// Someone else's ultimate, across the arena: heard from a distance, and never their voices.
let afar = false; const sfx = (n, d) => play(n, d, afar ? 0.16 : 1), voice = (...a) => { if (!afar) cry(...a); };

const KIND = { volt: 0, ember: 1, shade: 2, titan: 3, frost: 4, ronin: 5, reaver: 6, hex: 7, msa: 8, baba: 9, doll: 10 };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const NOISE = 'float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); } float fbm(vec2 p){ return n2(p) * .55 + n2(p * 2.1 + 7.) * .3 + n2(p * 4.3 + 3.) * .15; }';
const glowMat = (uniforms, vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, fog: false, uniforms, vertexShader, fragmentShader: NOISE + fragmentShader, ...o });

// The scenery an ultimate brings with it. Made once, hidden until needed.
export class CineSet {
  constructor(scene) {
    const u = () => ({ uT: { value: 0 }, uC: { value: new THREE.Color() }, uK: { value: 0 }, uKind: { value: 0 } }), pass = 'varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
    // A dome of moving energy that shuts the arena out.
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(13, 40, 24), glowMat(u(), pass, `varying vec3 vP; uniform float uT, uK, uKind; uniform vec3 uC; void main(){ vec3 d = normalize(vP); float a = atan(d.z, d.x), h = d.y; float v = 0.; vec2 q = vec2(cos(a), sin(a)) * 2.4;
      if (uKind < .5) { float n = fbm(q * 2. + vec2(h * 3., uT * .5)); v = pow(1. - abs(2. * n - 1.), 9.) * .8 + .06; float b = pow(1. - abs(2. * fbm(q + vec2(uT * 1.7, h * 6.)) - 1.), 24.); v += b * 1.4; }
      else if (uKind < 1.5) { float n = fbm(vec2(a * 3.8197, h * 2.2 - uT * 1.9)); v = smoothstep(.35 + h * .55, .95, n) * 2.2 + .06; }
      else if (uKind < 2.5) { float n = fbm(q * 1.3 + vec2(uT * .12, h * 1.5 - uT * .1)); v = smoothstep(.45, .8, n) * .55 + .03; }
      else if (uKind > 9.5) { float s = floor(a * 19.1), w = fract(a * 19.1) - .5 + sin(h * 5. + s + uT * .8) * .12, on = step(.62, h2(vec2(s, 4.))); float n = fbm(q * 1.4 + vec2(h * 2., uT * .1)); vec2 g = vec2(a * 9.55, h * 8.), i = floor(g), f = fract(g) - .5; float e = step(.86, h2(i + 9.)) * smoothstep(.07, .02, length(vec2(abs(f.x) - .13, f.y))) * step(.15, sin(uT * 1.7 + h2(i) * 40.)); v = smoothstep(.05, 0., abs(w)) * on * .5 + n * n * .16 + e * 1.6 + .015; gl_FragColor = vec4(vec3(1., .12, .13) * v * smoothstep(-.12, .12, h) * uK, 1.); return; }
      else if (uKind > 8.5) { float r = (1. - h) * 6., i = floor(r); float w = abs(sin(a * (5. + i) + uT * .16 * (mod(i, 2.) * 2. - 1.))); v = smoothstep(.09, 0., abs(fract(r) - .25 - w * .5)) * .5 + smoothstep(.04, 0., fract(r)) * .3 + .035; }
      else if (uKind > 7.5) { vec2 g = vec2(a * 7.6394, h * 11.), f = abs(fract(g) - .5), id = floor(g); float e = smoothstep(.44, .5, max(f.x, f.y)), s = h2(id + floor(uT * 2.5)); v = e * .3 + step(.94, s) * .4 * smoothstep(.5, .3, max(f.x, f.y)) + smoothstep(.05, 0., abs(fract(h * .8 - uT * .3) - .5)) * (.35 + e) + .03; }
      else if (uKind > 6.5) { float n = fbm(q * 1.1 + vec2(h * 1.4 + uT * .1, uT * .08)), m = fbm(q * 3. + vec2(n * 3., h * 5. - uT * .22)); v = smoothstep(.5, .85, m) * .7 * n * 2. + pow(1. - abs(2. * n - 1.), 18.) * .7 + .03; }
      else if (uKind > 5.5) { float s = floor(a * 14.), t = fract(h2(vec2(s, 5.)) - uT * (.12 + .2 * h2(vec2(s, 2.)))); float l = smoothstep(.12, 0., abs(fract(a * 14.) - .5)) * step(.45, h2(vec2(s, 7.))); v = l * step(.45, fract(h * 13. + t * 13.)) * .55 + fbm(vec2(a * 3.8197, h * 3. + uT * .3)) * .22 * step(h, .5) + .03; }
      else if (uKind > 4.5) { float n = fbm(vec2(q.x * .5, h * 15. - uT * .35 + q.y * .5)); v = smoothstep(.55, .95, n) * 1.3 + .05; }
      else if (uKind > 3.5) { vec2 g = vec2(a * 5.0929, h * 9.); vec2 i = floor(g), f = fract(g); float s = h2(i + 3.), e = min(min(f.x, f.y), abs(s > .5 ? f.x - f.y : f.x + f.y - 1.)); v = smoothstep(.05, 0., e) * (.35 + .35 * sin(uT * 1.6 + s * 6.28)) + s * s * .22 + .04; }
      else { float s = floor(a * 11.459), t = fract(h2(vec2(s, 3.)) + uT * (.5 + h2(vec2(s, 1.)))); v = smoothstep(.16, 0., abs(h * 1.1 - t * 1.5 + .2)) * step(.5, h2(vec2(s, 8.))) * smoothstep(.5, .1, abs(fract(a * 11.459) - .5)) * 1.3 + .08; }
      gl_FragColor = vec4(mix(uC, vec3(1.), clamp(v - 1., 0., 1.) * .6) * v * smoothstep(-.12, .12, h) * uK, 1.); }`, { side: THREE.BackSide }));
    // An eclipse, storm eye or sun hanging behind them.
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowMat(u(), pass, `varying vec2 vU; uniform float uT, uK, uKind; uniform vec3 uC; void main(){ if (uKind > 9.5) discard; vec2 p = (vU - .5) * 2.; float r = length(p), a = atan(p.y, p.x); vec2 q = vec2(cos(a), sin(a)); float n = fbm(q * 3. + vec2(0., uT * .4 - r * 2.)); float ring = exp(-abs(r - .52) * 26.) * 2.4, cor = smoothstep(1., .5, r) * step(.5, r) * pow(n, 1.6) * 1.9; float core = uKind > 8.5 ? smoothstep(.53, .5, r) * (.1 + smoothstep(.1, 0., abs(fract(r * 8. - uT * .15) - .2 - abs(sin(a * 6. + floor(r * 8. - uT * .15) + uT * .2)) * .55)) * .9) : uKind > .5 && uKind < 1.5 ? smoothstep(.52, .3, r) * (.35 + .5 * fbm(p * 5. + uT * .3)) : uKind > 4.5 ? smoothstep(.535, .5, r) * (.35 + .55 * fbm(p * 3.2 + 4.)) : 0.; float rays = pow(abs(sin(a * 9. + n * 3. + uT * .3)), 14.) * smoothstep(1., .5, r) * step(.5, r) * .7; gl_FragColor = vec4(mix(uC, vec3(1.), ring * .25) * (ring + cor + core + rays) * uK, 1.); }`));
    // Wings of fire: feathers fanned out from the shoulder.
    this.wingU = u(); const wm = glowMat(this.wingU, pass, `varying vec2 vU; uniform float uT, uK; uniform vec3 uC; void main(){ vec2 p = vU; float r = length(p), a = atan(p.y, p.x) / 1.5708; float f = a * 7., i = floor(f), len = .5 + .48 * sin(a * 2.3 + .35) - .07 * h2(vec2(i, 2.)); float edge = abs(fract(f) - .5) * 2.; float n = fbm(vec2(a * 9., r * 5. - uT * 3.2)); float v = smoothstep(len, len - .35, r + (n - .5) * .22 + edge * edge * .12) * smoothstep(.03, .2, r) * (.35 + .9 * n); v *= .55 + .6 * (1. - edge); vec3 c = mix(uC * vec3(1.1, .5, .3), vec3(1.6, .95, .4), smoothstep(.55, .0, r) * n * 1.4); gl_FragColor = vec4(c * v * 2. * uK, 1.); }`);
    this.wings = new THREE.Group(); this.wing = [1, -1].map(s => { const g = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), m = new THREE.Mesh(g, wm); m.frustumCulled = false; const h = new THREE.Group(); h.add(m); h.userData.s = s; m.scale.set(2.5 * s, 2.3, 1); this.wings.add(h); return h; });
    // A spear of lightning.
    this.spear = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.002, 2.8, 8).translate(0, 0, 0), new THREE.MeshBasicMaterial({ fog: false }));
    // Hands of light, as big as they need to be. Fingers point up, the palm faces +z.
    const cap = (r, l, x, y, z, rz = 0) => new THREE.CapsuleGeometry(r, l, 5, 12).rotateZ(rz).translate(x, y, z), handGeo = mergeGeometries([new THREE.SphereGeometry(1, 22, 16).scale(0.44, 0.48, 0.15), ...[[-0.31, 0.4, 0.07], [-0.105, 0.52, 0.02], [0.105, 0.5, 0], [0.3, 0.34, -0.09]].flatMap(([x, l, r]) => [cap(0.098, l, x + r * -0.6, 0.42 + l / 2, 0, r)]), cap(0.105, 0.34, 0.5, 0.1, 0.06, -0.75)]);
    this.palmU = { uC: { value: new THREE.Color() }, uT: { value: 0 } }; const pm = glowMat(this.palmU, 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }', 'varying vec3 vN, vV, vP; uniform vec3 uC; uniform float uT; void main(){ float f = pow(1. - abs(dot(vN, vV)), 1.7), l = smoothstep(.05, 0., abs(length(vP.xy) - .2)) + smoothstep(.04, 0., abs(length(vP.xy) - .1)), n = fbm(vP.xy * 5. + vec2(0., -uT)); gl_FragColor = vec4(mix(uC, vec3(1., .86, .6), .35 + .3 * f) * (f * 1.5 + .16 + n * .22 + l * .7), 1.); }', { side: THREE.FrontSide });
    this.palms = Array.from({ length: 7 }, () => new THREE.Mesh(handGeo, pm)); this.all = [...this.palms, this.dome, this.halo, this.wings, this.spear]; for (const o of this.all) { o.visible = false; o.renderOrder = o === this.dome ? -20 : 2; o.traverse?.(m => { m.frustumCulled = false; }); scene.add(o); }
    this.want = 0; this.wingK = 0; this.wingTo = 0;
  }
  open(kind, color, at) { const n = KIND[kind]; this.kind = kind; for (const o of [this.dome, this.halo]) { const u = o.material.uniforms; u.uKind.value = n; u.uC.value.set(color); u.uK.value = 0; } this.wingU.uC.value.set(color); this.palmU.uC.value.set(color); this.spear.material.color.set(color).lerp(new THREE.Color('#fff'), 0.55).multiplyScalar(5); this.dome.position.copy(at).setY(0); this.dome.visible = true; this.want = 0; this.haloTo = 0; this.wingK = this.wingTo = 0; this.t0 = null; }
  update(dt, cam) {
    if (!this.dome.visible) return; this.palmU.uT.value += dt; const near = (u, to, s) => { u.uK.value += (to - u.uK.value) * Math.min(1, dt * s); u.uT.value += dt; };
    near(this.dome.material.uniforms, this.want, 6); near(this.halo.material.uniforms, this.haloTo ?? 0, 5); this.halo.visible = this.halo.material.uniforms.uK.value > 0.01; if (this.halo.visible) this.halo.quaternion.copy(cam.quaternion);
    this.wingK += (this.wingTo - this.wingK) * Math.min(1, dt * 7); this.wingU.uK.value = this.wingK; this.wingU.uT.value += dt; this.wings.visible = this.wingK > 0.02;
    const f = Math.sin(this.wingU.uT.value * 5) * 0.16; for (const w of this.wing) { const s = w.userData.s; w.rotation.set(0, s * (0.35 + f), s * (-0.35 + (1 - this.wingK) * -0.9 + f * 0.5)); w.scale.setScalar(0.3 + 0.7 * this.wingK); }
  }
  close() { for (const o of this.all) o.visible = false; }
}

export class Cine {
  constructor(view, a, v, kind, yaw) {
    Object.assign(this, { view, a, v, kind, t: 0, last: -1, set: view.set });
    this.o = a.root.position.clone().add(v.root.position).multiplyScalar(0.5); this.o.y = 0;
    this.f = V3(Math.sin(yaw), 0, Math.cos(yaw)); this.r = V3(Math.cos(yaw), 0, -Math.sin(yaw)); this.yaw = yaw;
    this.cam = { p: V3(0, 0, 0), l: V3(0, 0, 0), fov: 40, roll: 0 };
    this.place(a, 0, 0, -0.75, 0); this.place(v, 0, 0, 0.75, Math.PI);
    a.fadeTo = v.fadeTo = 0; a.glow = 3; a.armed = v.armed = false; a.conjure = true; /* a special attack always has its weapon, even if it was knocked away or weapons are off */ this.set.open(kind, a.color, this.o);
    const s = SCRIPTS[kind](this); this.shots = s.shots; this.far = view !== view.main;
    // What they say while they do it, with the words on screen.
    for (const [at, key, n] of s.say ?? SAY[kind]) s.cues.push([at, () => { if (this.far) return; const text = LINES[kind].u[n]; speak(a.vid ?? `c${a.root.id}`, kind, key); view.ui.line?.(text, a.color, 900 + text.length * 48); }]);
    // The other one knows what's coming: a gasp, shaking hands, and a few words the moment there's room for them.
    if (!this.far) { const all = s.say ?? SAY[kind], [at, key] = all[0], next = all[1][0], n = lineLength(kind, key), first = at > lineLength(v.char, 'f') + 0.35, w = first ? 0.3 : at + n + 0.04, fits = first || w + lineLength(v.char, 'f') < next + 0.2; s.cues.push([0.06, () => voice(`c${v.root.id}`, v.char, 'hurt', 0.7)], [w, () => { if (!fits) return voice(`c${v.root.id}`, v.char, 'hurt', 0.8); speak(`c${v.root.id}`, v.char, 'f', 0.95); view.ui.line?.(LINES[v.char].f, v.color, 900); }]); }
    s.cues.push([0.04, () => v.play('fear', { loop: true, fade: 0.22 })]);
    this.slows = this.slows ?? SLOW[kind] ?? []; this.cues = s.cues.sort((x, y) => x[0] - y[0]);
  }
  w(x, y, z) { return this.o.clone().addScaledVector(this.r, x).addScaledVector(this.f, z).setY(y); }
  place(who, x, y, z, turn) { who.root.position.copy(this.w(x, y, z)); who.root.rotation.y = this.yaw + turn; }
  arm(on = true) { this.a.armed = on; if (on) { const at = this.a.at('hand_r'); this.view.vfx.flashAt(at, this.a.color, 1.1, 0.18); this.view.vfx.burst(at, this.a.color, 18, 3); sfx('draw'); } }
  // A blow: sparks, light, the victim thrown about, and the camera shoved.
  smack(h, react, k = 1, dir = [0, 1]) { const { v, view, a } = this, x = view.vfx, d = this.r.clone().multiplyScalar(dir[0]).addScaledVector(this.f, dir[1]); v.play(react, { fade: 0.02 }); v.jolt(d.x, d.z, 6 * k, h.y); v.flash = 0.5 * k; voice(`c${v.root.id}`, v.char, k >= 1 ? 'big' : 'hurt', 0.9, 0.02); x.flashAt(h, a.color, 1.1 * k); x.burst(h, a.color, 20 * k | 0, 6 * k, { dx: d.x * 3, dz: d.z * 3 }); x.light(h, a.color, 40 * k); view.shake(0.1 * k); view.kick = Math.max(view.kick ?? 0, 0.7 * k); }
  halo(x, y, z, size, k = 1) { const h = this.set.halo; h.position.copy(this.w(x, y, z)); h.scale.setScalar(size); this.set.haloTo = k; }
  update(t) {
    afar = this.far; try { this.play(t); } finally { afar = false; }
    // Moments where time drags. [from, to, how fast, whose: both unless it says]
    const s = w => this.slows.find(q => t >= q[0] && t < q[1] && (!q[3] || q[3] === w))?.[2] ?? 1, A = s('a'), B = s('v'); this.a.mix.timeScale = A; if (B !== 1 || this.held) { this.v.mix.timeScale = B; this.held = B !== 1; }
  }
  play(t) {
    for (const [at, fn] of this.cues) if (at > this.last && at <= t && t - at < 0.4) fn();
    this.last = this.t = t;
    for (const m of this.moves ?? []) if (t >= m.t0 && t <= m.t1 + 0.05) { const k = Math.min(1, (t - m.t0) / (m.t1 - m.t0)); m.f(k); }
    const s = this.shots.find(s => t < s.to) ?? this.shots.at(-1), i = this.shots.indexOf(s), from = i ? this.shots[i - 1].to : 0;
    const k = (s.ease ?? (x => 1 - (1 - x) ** 2))(Math.min(1, Math.max(0, (t - from) / (s.to - from))));
    const L = (a, b = a) => a.map((n, j) => n + (b[j] - n) * k);
    this.cam.p.copy(this.w(...L(...s.p))); this.cam.l.copy(this.w(...L(...s.l))); this.cam.fov = s.fov[0] + ((s.fov[1] ?? s.fov[0]) - s.fov[0]) * k; this.cam.roll = s.roll ?? 0;
    this.tick?.(t);
  }
  end() { const { a, v } = this; v.mix.timeScale = a.mix.timeScale = 1; v.root.rotation.x = 0; v.root.rotation.order = 'XYZ'; a.root.visible = true; a.glow = 1; a.bladesOn = false; a.fadeTo = 0; a.fade = 0; a.model.position.set(0, 0, 0); for (const g of a.gear) g.userData.size = g.userData.size0 ?? g.userData.size; a.armed = v.armed = a.conjure = false; this.set.close(); this.view.stage.dimTo = 1; a.root.position.y = v.root.position.y = 0; }
}
const every = (from, to, step, fn) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => [from + i * step, () => fn(i)]);

// When the two lines come for everyone who doesn't set their own, and where the blows hang in the air.
const SAY = Object.fromEntries(Object.entries({ volt: [0.12, 3.05], ember: [0.12, 3.0], shade: [0.12, 2.95], titan: [0.1, 3.05], frost: [0.15, 3.1], ronin: [0.15, 2.6], hex: [0.35, 2.4] }).map(([k, [p, q]]) => [k, [[p, 'u0', 0], [q, 'u1', 1]]]));
const SLOW = { volt: [[2.18, 2.46, 0.15]], ember: [[2.2, 2.46, 0.15]], titan: [[1.31, 1.52, 0.15]], shade: [[3.2, 3.36, 0.2], [4.0, 4.2, 0.15, 'v']], hex: [[3.88, 4.1, 0.12, 'v']] };

const SCRIPTS = {
  // Draws both sticks, breaks them down in a blur, then rides a bolt into the sky and throws it.
  volt(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color;
    const zip = (t, from, to, move, react) => [[t - 0.07, () => { a.ghost(view.scene, 0.9); const p = c.w(from[0], 1.1, from[1]), q = c.w(to[0], 1.1, to[1]); c.place(a, to[0], 0, to[1], Math.atan2(-to[0], 0.75 - to[1])); a.play(move, { speed: 1.25, at: 0.05, fade: 0 }); for (let i = 0; i < 3; i++) x.bolt(p, q, col, 0.05, 0.2, 0.3); sfx('zap'); }],
      [t, () => { const h = c.w(0, 1.3, 0.75); c.smack(h, react, 1, [-to[0], 0.75 - to[1]]); for (let i = 0; i < 4; i++) x.bolt(h, h.clone().add(V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2)), col, 0.02, 0.16, 0.2); sfx('hit'); }]];
    const sky = (t, px, pz, w) => [t, () => { const b = c.w(px, 0, pz); x.bolt(c.w(px * 2 + 1, 20, pz * 2 - 2), b, col, w, 0.28, 0.9); x.light(b.clone().setY(1), col, 60); view.stage.strike(1); view.shake(0.1); sfx('zap'); x.burst(b, col, 14, 5); }];
    c.moves = [
      { t0: 2.55, t1: 3.25, f: k => c.place(a, 0, 3.1 * (1 - (1 - k) ** 3), -1.9, 0) },
      { t0: 3.25, t1: 3.72, f: () => { c.place(a, 0, 3.1 + Math.sin(c.t * 9) * 0.05, -1.9, 0); } },
      { t0: 4.1, t1: 4.45, f: k => c.place(a, 0, 3.1 * (1 - k * k), -1.9, 0) }];
    c.tick = t => {
      const s = set.spear; s.visible = t > 3.0 && t < 3.86; if (!s.visible) return;
      const tip = c.w(0, 0.2, 0.75), hand = a.at('hand_r').add(V3(0, 0.12, 0)), k = Math.max(0, Math.min(1, (t - 3.72) / 0.12)), d = tip.clone().sub(hand).normalize();
      s.quaternion.setFromUnitVectors(V3(0, -1, 0), d); s.position.copy(hand).lerp(tip, k); const g = Math.min(1, (t - 3) / 0.4); s.scale.set(g * (1 + Math.random() * 0.4), g, g * (1 + Math.random() * 0.4));
      if (Math.random() < 0.6) x.bolt(s.position.clone().addScaledVector(d, -1.4 * g), s.position.clone().addScaledVector(d, 1.4 * g), col, 0.02, 0.08, 0.35);
    };
    return {
      cues: [[0, () => { a.play('charge', { fade: 0.1 }); v.play('guard', { loop: true }); sfx('charge'); view.stage.dimTo = 0.5; }], [0.42, () => { c.arm(); a.play('guard', { loop: true, fade: 0.12 }); set.want = 0.5; }],
        ...every(0.15, 1, 0.13, () => x.bolt(a.at('hand_l'), a.at('hand_r').add(V3(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5)), col, 0.014, 0.14, 0.2)),
        sky(0.5, -1.6, -1.8, 0.1), sky(0.85, 1.5, -2.2, 0.1),
        ...zip(1.2, [0, -0.75], [1.1, 0.75], 'volt1', 'hitA'), ...zip(1.45, [1.1, 0.75], [-1.05, 0.9], 'volt2', 'hitB'), ...zip(1.68, [-1.05, 0.9], [0.5, 1.75], 'volt1', 'hitA'), ...zip(1.9, [0.5, 1.75], [-0.6, -0.1], 'volt2', 'hitB'), ...zip(2.18, [-0.6, -0.1], [0, -0.4], 'volt3', 'hitA'),
        [2.5, () => { c.arm(false); c.place(a, 0, 0, -1.9, 0); a.play('charge', { fade: 0.08, loop: true, at: 0.3 }); v.play('Zombie_Idle_Loop', { loop: true, fade: 0.15, speed: 0.6 }); x.ring(c.w(0, 0.03, -1.9), col, 3.4); x.smoke(c.w(0, 0.2, -1.9), '#6f9fc8', 14, 0.5); sfx('boom'); view.stage.dimTo = 0.12; set.want = 1; c.halo(0, 4.4, -6, 4.6, 1.1); }],
        ...every(2.7, 3.7, 0.09, i => { const g = i * 2.4; x.bolt(c.w(Math.cos(g) * 5, 9, -2 + Math.sin(g) * 5), a.at('hand_r'), col, 0.035, 0.14, 0.7); if (i % 3 === 0) { sfx('zap'); view.stage.strike(0.5); } }),
        [3.2, () => { a.play('volt1', { speed: 0.12, at: 0.05, fade: 0.25 }); sfx('charge'); }], [3.66, () => { a.play('volt1', { speed: 1, at: 0.07, fade: 0.05 }); sfx('whoosh'); }],
        [3.84, () => { view.impact(); const b = c.w(0, 0, 0.75); for (let i = 0; i < 6; i++) x.bolt(c.w((i - 3) * 1.1, 20, 1.5), b, col, i ? 0.05 : 0.16, 0.35 + i * 0.06, 0.4); for (let i = 0; i < 10; i++) { const g = i / 10 * 6.28; x.bolt(b, c.w(Math.cos(g) * 4, 0.05, 0.75 + Math.sin(g) * 4), col, 0.05, 0.45, 0.45); } view.stage.strike(1.8); view.white(0.55); view.shake(0.6); view.kick = 1.5; sfx('thunder'); sfx('boom'); x.ring(b, col, 7, 0.7); x.ring(b, '#ffffff', 4, 0.45); x.cracks(b, col, 6); x.debris(b, 18); x.burst(b.setY(1), col, 110, 12); x.light(b, col, 180, 0.8); v.flash = 2; v.play('Hit_Knockback', { speed: 0.5, at: 0.08, fade: 0 }); view.stage.dimTo = 1; set.want = 0; set.haloTo = 0; }],
        [4.0, () => x.smoke(c.w(0, 0.7, 0.75), '#6f9fc8', 22, 0.6)], [4.42, () => { a.play('NinjaJump_Land', { speed: 1.5, at: 0.1, fade: 0.05 }); sfx('thud'); x.ring(c.w(0, 0.03, -1.9), col, 2); }]],
      shots: [
        { to: 0.62, p: [[0.75, 1.0, 0.5], [0.55, 1.15, 0.2]], l: [[0, 1.2, -0.75], [0, 1.3, -0.75]], fov: [40, 32] },
        { to: 1.1, p: [[-1.9, 0.5, 0.7], [-1.5, 0.6, 0.5]], l: [[0, 1.1, -0.6], [0, 1.2, -0.6]], fov: [44, 40], roll: -0.08 },
        { to: 2.12, p: [[3.4, 1.25, 0.1], [2.6, 1.0, 1.1]], l: [[0, 1.1, 0.6], [0, 1.15, 0.75]], fov: [40, 36], roll: 0.05 },
        { to: 2.48, p: [[-0.95, 1.35, 0.15], [-0.75, 1.42, 0.0]], l: [[0, 1.4, 0.7], [0, 1.42, 0.75]], fov: [44, 36], roll: -0.08 },
        { to: 3.3, p: [[1.5, 0.35, 2.4], [1.2, 0.35, 2.6]], l: [[0, 1.2, -1.5], [0, 3.6, -1.9]], fov: [50, 54] },
        { to: 3.72, p: [[0.9, 4.0, -0.4], [0.7, 4.1, -0.7]], l: [[0, 4.45, -1.9], [0, 4.55, -1.9]], fov: [44, 34], roll: 0.1 },
        { to: 9, p: [[4.2, 0.5, 4.0], [4.9, 0.9, 4.6]], l: [[0, 1.9, -0.2], [0, 1.2, 0]], fov: [50, 42] }],
    };
  },
  // Lashes them with the whip, opens wings of fire, and comes down through her own sun.
  ember(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color;
    const lash = (t, move, react, side, y) => [[t - 0.2, () => { a.play(move, { speed: 1, at: 0, fade: 0.05 }); sfx('swing'); }], [t - 0.1, () => { a.lash = 0.4; }], [t, () => { const h = c.w(side * 0.15, y, 1.55); c.smack(h, react, 1.1, [side, 0.5]); x.fire(h, 26, 0.22, 1.5); sfx('crack'); sfx('fire'); }]];
    c.moves = [{ t0: 2.55, t1: 3.3, f: k => c.place(a, 0, 2.7 * (1 - (1 - k) ** 2.5), -1.3, 0) }, { t0: 3.3, t1: 3.72, f: () => c.place(a, 0, 2.7 + Math.sin(c.t * 6) * 0.06, -1.3, 0) }, { t0: 3.72, t1: 3.92, f: k => c.place(a, 0, 2.7 * (1 - k * k), -1.3 + 2 * k, 0) }];
    c.tick = () => { const s = set.wings; s.position.copy(a.at('spine_03')).addScaledVector(c.f, -0.16); s.rotation.y = c.yaw; if (set.wingTo && Math.random() < 0.35) x.fire(s.position.clone().addScaledVector(c.r, (Math.random() - 0.5) * 3.2).add(V3(0, Math.random() * 1.5, 0)), 2, 0.2, 0.8); };
    return {
      cues: [[0, () => { c.place(v, 0, 0, 1.6, Math.PI); a.play('charge', { fade: 0.1 }); v.play('guard', { loop: true }); sfx('charge'); sfx('fire', 0.2); view.stage.dimTo = 0.45; }], [0.55, () => { c.arm(); a.play('guard', { loop: true, fade: 0.12 }); set.want = 0.45; }],
        ...every(0, 1, 0.07, () => { x.fire(a.at('hand_l'), 2, 0.07, 0.9); x.fire(a.at('hand_r'), 2, 0.07, 0.9); x.fire(a.root.position.clone().setY(0.12), 3, 0.7, 1); }),
        ...lash(1.35, 'ember1', 'hitA', -1, 1.45), ...lash(1.75, 'ember2', 'hitB', 1, 1.1), ...lash(2.2, 'ember3', 'hitA', 0, 1.4),
        [2.5, () => { c.arm(false); a.play('charge', { fade: 0.1, loop: true, at: 0.3 }); v.play('Zombie_Idle_Loop', { loop: true, fade: 0.15, speed: 0.6 }); set.wingTo = 1; set.want = 1; c.halo(0, 3.9, -5, 4.2, 1); view.stage.dimTo = 0.18; x.ring(c.w(0, 0.03, -1.3), col, 4); sfx('fire'); sfx('boom'); for (let i = 0; i < 2; i++) x.fire(c.w(0, 0.4, -1.3), 18, 0.8, 1.7); }],
        ...every(2.6, 3.7, 0.08, () => x.fire(a.root.position.clone(), 3, 0.3, 1.1)), [3.0, () => sfx('charge')],
        [3.6, () => { a.play('airKick', { speed: 0.8, at: 0.02, fade: 0.08 }); sfx('swing'); }],
        [3.92, () => { view.impact(); const b = c.w(0, 0.9, 1.6); view.white(0.5); view.shake(0.6); view.kick = 1.5; sfx('boom'); sfx('thunder'); sfx('fire', 0.1); for (let i = 0; i < 4; i++) x.fire(b, 20, 0.5 + i * 0.38, 2.2); x.burst(b, col, 110, 12); x.ring(b.clone().setY(0.03), col, 8, 0.8); x.ring(b, '#ffd9a0', 4, 0.5, false); x.cracks(b, col, 7); x.light(b, col, 200, 1); x.debris(b, 20); v.flash = 1.8; v.play('Hit_Knockback', { speed: 0.5, at: 0.05, fade: 0 }); view.stage.dimTo = 1; set.want = 0.25; set.haloTo = 0; }],
        [4.0, () => { c.place(a, 0, 0, 3.0, 0); a.play('winEmber', { at: 2.3, fade: 0 }); set.wingTo = 0.6; }], [4.55, () => { set.wingTo = 0; set.want = 0; }],
        ...every(3.98, 4.7, 0.09, i => x.fire(c.w(0, 0.3 + i * 0.05, 1.6), 6, 0.9, 1.7))],
      shots: [
        { to: 0.65, p: [[-0.9, 0.9, 0.5], [-0.65, 1.15, 0.2]], l: [[0, 1.1, -0.75], [0, 1.28, -0.75]], fov: [40, 32] },
        { to: 1.1, p: [[1.6, 0.35, 0.6], [1.4, 0.45, 0.4]], l: [[0, 1.0, -0.7], [0, 1.1, -0.7]], fov: [44, 40], roll: 0.08 },
        { to: 2.12, p: [[-3.4, 1.35, -0.2], [-3.0, 1.15, 0.8]], l: [[0, 1.15, 0.3], [0, 1.15, 0.7]], fov: [42, 38], roll: -0.05 },
        { to: 2.48, p: [[1.0, 1.3, 0.75], [0.8, 1.38, 0.6]], l: [[0, 1.4, 1.5], [0, 1.42, 1.6]], fov: [46, 38], roll: 0.08 },
        { to: 3.62, p: [[0.5, 0.5, 3.4], [0.3, 0.7, 3.9]], l: [[0, 1.3, -1.3], [0, 3.3, -1.3]], fov: [50, 50] },
        { to: 3.94, p: [[2.6, 1.6, 2.6], [2.7, 0.7, 2.7]], l: [[0, 3.0, -0.6], [0, 1, 1.0]], fov: [48, 48], ease: k => k * k },
        { to: 9, p: [[0.9, 1.0, 5.7], [1.15, 1.2, 6.3]], l: [[0.1, 1.15, 2.4], [0.1, 1.2, 2.4]], fov: [40, 38] }],
    };
  },
  // The light goes. An eclipse, a ring of shadows, and every one of them has blades.
  shade(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color, cues = [], N = 6;
    const around = (g, r) => [Math.cos(g) * r, 0.75 + Math.sin(g) * r];
    const cut = i => { const t = 2.0 + i * 0.13; cues.push([t, () => {
      const [px, pz] = around(i * 2.4, 1.05); c.place(a, px, 0, pz, Math.atan2(-px, 0.75 - pz)); a.fade = a.fadeTo = 0; a.root.visible = true; a.play(['shade1', 'shade2', 'shade3'][i % 3], { speed: 1.2, at: 0.09, fade: 0 }); a.flash = 0.4; a.ghost(view.scene, 0.7);
      const h = c.w(0, 0.8 + (i * 37 % 10) / 11, 0.75), d = V3(Math.sin(i * 1.7), Math.cos(i * 2.3) * 0.8, Math.cos(i * 1.1)).normalize(); x.slash(h, d, 3.4, col, 0.32, 0.045); c.smack(h, i % 2 ? 'hitA' : 'hitB', 0.7, [-px, 0.75 - pz]); sfx('slash'); if (i % 3 === 0) sfx('clang');
    }], [t + 0.085, () => { a.root.visible = i > 8; }]); };
    cues.push([0, () => { a.play('charge', { fade: 0.1 }); v.play('guard', { loop: true }); sfx('charge'); view.stage.dimTo = 0.35; }], [0.4, () => { c.arm(); a.play('block', { fade: 0.12, loop: true }); }],
      [0.8, () => { view.stage.dimTo = 0.05; set.want = 1; c.halo(0, 3.6, 8.5, 5, 1.2); a.fadeTo = 1; sfx('blink'); x.smoke(c.w(0, 1, -0.75), col, 24, 0.4); }], [1.05, () => { v.play('Zombie_Idle_Loop', { loop: true, fade: 0.1, speed: 1.4 }); a.fade = a.fadeTo = 0; a.root.visible = false; }]);
    // Shadows step out of the dark one by one.
    for (let i = 0; i < N - 1; i++) cues.push([1.12 + i * 0.14, () => { const g = 0.6 + i / (N - 1) * 6.283, [px, pz] = around(g, 2.1); a.root.visible = true; c.place(a, px, 0, pz, Math.atan2(-px, 0.75 - pz)); a.play(i % 2 ? 'guard' : 'shade1', { fade: 0, at: 0.05, speed: 0.01 }); a.mix.update(0.001); a.ghost(view.scene, 2.4); a.root.visible = false; x.smoke(c.w(px, 1, pz), col, 9, 0.3); sfx('blink'); }]);
    for (let i = 0; i < 10; i++) cut(i);
    cues.push([3.38, () => { a.root.visible = true; a.fade = 1; a.fadeTo = 0; c.place(a, 0, 0, 2.7, 0); a.play('winShade', { speed: 0.4, at: 1.1, fade: 0 }); v.play('Zombie_Idle_Loop', { loop: true, speed: 0.15, fade: 0.1 }); c.halo(0, 2.6, -5, 4.2, 1.3); sfx('blink'); }],
      [4.0, () => { view.impact(); view.stage.dimTo = 1; view.white(0.5); view.shake(0.45); view.kick = 1.3; sfx('slash'); sfx('clang'); sfx('heavy', 0.02); sfx('boom', 0.02); const b = c.w(0, 1.1, 0.75); x.burst(b, col, 60, 10); x.light(b, col, 150, 0.7); x.ring(b.clone().setY(0.03), col, 6); x.ring(b, '#ffffff', 3, 0.4, false); v.flash = 1.8; v.play('Hit_Knockback', { speed: 0.5, at: 0.06, fade: 0 }); set.want = 0; set.haloTo = 0; }],
      ...every(3.94, 4.2, 0.03, i => x.slash(c.w(0, 0.6 + i * 0.13, 0.75), V3(Math.sin(i * 2.1), Math.cos(i * 1.3), Math.cos(i)).normalize(), 5, col, 0.4, 0.055)));
    return { cues, shots: [
      { to: 0.95, p: [[0.42, 1.3, 0.5], [0.24, 1.38, 0.12]], l: [[0, 1.3, -0.75], [0, 1.36, -0.75]], fov: [38, 28] },
      { to: 1.95, p: [[-0.6, 0.45, -3.6], [0.7, 0.6, -3.5]], l: [[0, 1.5, 0.75], [0, 1.6, 0.75]], fov: [50, 46], roll: -0.06 },
      { to: 3.36, p: [[2.9, 1.0, -0.9], [2.3, 1.6, -1.4]], l: [[0, 1.1, 0.75], [0, 1.15, 0.75]], fov: [42, 37], roll: 0.1 },
      { to: 9, p: [[-1.0, 0.75, 5.2], [-1.35, 0.85, 5.9]], l: [[0.1, 1.2, 1.6], [0.1, 1.1, 1.6]], fov: [40, 36] }] };
  },
  // Three thrusts, a winter that closes over them, and one last blow that breaks it all to pieces.
  frost(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color;
    const stab = (t, move, react, y) => [[t - 0.16, () => { a.play(move, { speed: 1, at: 0, fade: 0.05 }); sfx('whoosh'); }], [t, () => { const h = c.w(0, y, 1.0); c.smack(h, react, 1); x.shards(h, col, 16, 4); sfx('ice'); sfx('hit'); }]];
    const wall = (r, n, size, t, life) => Array.from({ length: n }, (_, i) => [t + i * 0.025, () => { const g = i / n * 6.283 + r; x.ice(c.w(Math.cos(g) * r, 0, 1.1 + Math.sin(g) * r), size * (0.8 + Math.random() * 0.4), life - i * 0.025); }]).flatMap(q => [q]);
    c.moves = [{ t0: 2.35, t1: 2.8, f: k => c.place(a, 0, 0.5 * Math.sin(k * Math.PI), -0.75 - 1.35 * k, 0) }, { t0: 3.6, t1: 3.88, f: k => c.place(a, 0, 1.5 * Math.sin(k * Math.PI * 0.85), -2.1 + 2.35 * k, 0) }, { t0: 3.9, t1: 4.16, f: k => c.place(a, 0, 0.68 * (1 - k * k), 0.25 - 0.55 * k, 0) }];
    c.tick = t => { if (t > 2.3 && t < 3.86) { v.mix.timeScale = 0; v.flash = Math.max(v.flash, 0.12); } else v.mix.timeScale = 1; if (Math.random() < 0.7) x.emit({ x: c.o.x + (Math.random() - 0.5) * 7, y: 3 + Math.random() * 2, z: c.o.z + (Math.random() - 0.5) * 7, vx: 0.6, vy: -1.2, vz: 0.3, c: '#e6f6ff', s: 0.04, life: 2, k: 1.2, drag: 0.1 }); };
    return {
      cues: [[0, () => { c.place(v, 0, 0, 1.1, Math.PI); a.play('charge', { fade: 0.1 }); v.play('guard', { loop: true }); sfx('charge'); view.stage.dimTo = 0.5; }], [0.5, () => { c.arm(); a.play('guard', { loop: true, fade: 0.12 }); set.want = 0.4; sfx('ice'); }],
        ...every(0.05, 0.5, 0.09, i => { const g = i * 1.3; x.ice(c.w(Math.cos(g) * 1.1, 0, -0.75 + Math.sin(g) * 1.1), 0.5, 0.9); sfx('ice'); }),
        ...stab(1.2, 'frost1', 'hitA', 1.35), ...stab(1.55, 'frost2', 'hitB', 1.15), ...stab(1.95, 'frostf', 'hitB', 1.2),
        [2.32, () => { a.play('leap', { fade: 0.08 }); sfx('swing'); set.want = 1; view.stage.dimTo = 0.22; c.halo(0, 3.7, 9, 4.4, 0.9); x.ice(c.w(0, 0, 1.1), 1.35, 1.56, 1.1); sfx('ice'); sfx('boom'); }], ...wall(0.55, 5, 1.25, 2.42, 1.44), ...wall(1.25, 9, 0.9, 2.55, 1.32),
        [2.82, () => { a.play('guard', { loop: true, fade: 0.12 }); x.ring(c.w(0, 0.03, 1.1), col, 5); }], [2.95, () => { a.play('frost3', { speed: 0.1, at: 0.05, fade: 0.25 }); sfx('charge'); }],
        ...every(2.9, 3.6, 0.06, () => { const p = a.edge('r')[1], g = Math.random() * 6.28; x.emit({ x: p.x + Math.cos(g) * 1.2, y: p.y + Math.sin(g) * 1.2, z: p.z, vx: -Math.cos(g) * 3.4, vy: -Math.sin(g) * 3.4, c: col, s: 0.09, life: 0.32, k: 4 }); }),
        [3.6, () => { a.play('frostf', { speed: 0.55, at: 0, fade: 0.05 }); sfx('swing'); a.ghost(view.scene, 0.9); }],
        [3.88, () => { view.impact(); const b = c.w(0, 1, 1.1); view.white(0.5); view.shake(0.65); view.kick = 1.5; view.stage.dimTo = 1; set.want = 0; set.haloTo = 0; sfx('ice'); sfx('break'); sfx('boom'); sfx('thunder', 0.03); x.shards(b, col, 90, 11); x.shards(b, '#ffffff', 50, 7); x.debris(b.clone().setY(0), 22, 1.2); x.ring(b.clone().setY(0.03), col, 8, 0.8); x.ring(b, '#ffffff', 4, 0.45, false); x.cracks(b.clone().setY(0), col, 7); x.light(b, col, 180, 0.9); v.mix.timeScale = 1; v.flash = 1.3; v.play('Hit_Knockback', { speed: 0.5, at: 0.06, fade: 0 }); for (let i = 0; i < 8; i++) { const g = i / 8 * 6.28; x.ice(c.w(Math.cos(g) * 2.4, 0, 1.1 + Math.sin(g) * 2.4), 0.9, 1.3); } }],
        [4.25, () => { a.play('guard', { loop: true, fade: 0.25 }); }]],
      shots: [
        { to: 0.6, p: [[0.8, 0.8, 0.6], [0.55, 1.1, 0.25]], l: [[0, 1.15, -0.75], [0, 1.3, -0.75]], fov: [42, 33] },
        { to: 1.05, p: [[-1.7, 0.4, 0.5], [-1.5, 0.5, 0.3]], l: [[0, 1.1, -0.5], [0, 1.2, -0.5]], fov: [44, 40], roll: -0.07 },
        { to: 1.9, p: [[3.1, 1.25, -0.4], [2.6, 1.1, 0.9]], l: [[0, 1.15, 0.3], [0, 1.15, 0.6]], fov: [42, 38], roll: 0.04 },
        { to: 2.28, p: [[-1.2, 1.25, 0.2], [-1.0, 1.35, 0.1]], l: [[0, 1.3, 1.0], [0, 1.4, 1.1]], fov: [44, 37], roll: -0.06 },
        { to: 2.95, p: [[1.9, 0.5, 3.4], [1.7, 0.6, 3.7]], l: [[0, 0.9, 0.9], [0, 1.1, 0.7]], fov: [46, 44] },
        { to: 3.62, p: [[-0.95, 1.2, -0.6], [-0.7, 1.35, -0.95]], l: [[0, 1.4, -2.1], [0, 1.45, -2.1]], fov: [42, 32], roll: 0.06 },
        { to: 9, p: [[3.6, 0.7, 2.4], [4.4, 1.1, 3.2]], l: [[0, 1.2, 0.8], [0, 1.0, 0.7]], fov: [46, 42] }],
    };
  },
  // Stillness. One step. The cut lands only when the sword clicks home.
  ronin(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color;
    c.tick = t => { if (t > 0.9 && t < 4.2 && Math.random() < 0.55) x.emit({ x: c.o.x + (Math.random() - 0.5) * 7, y: 2.6 + Math.random() * 1.6, z: c.o.z + (Math.random() - 0.5) * 7, vx: 0.9, vy: -0.7, vz: 0.5, c: '#ff5a6a', s: 0.055, life: 2.4, k: 1.1, drag: 0.05 }); if (t > 2.44 && t < 3.86) v.mix.timeScale = 0.04; else v.mix.timeScale = 1; };
    c.moves = [{ t0: 2.36, t1: 2.44, f: k => c.place(a, 0, 0, -1.7 + 4.4 * k, 0) }];
    return {
      cues: [[0, () => { a.play('charge', { fade: 0.12 }); v.play('guard', { loop: true }); sfx('charge'); view.stage.dimTo = 0.45; set.want = 0.4; }], [0.62, () => { c.place(a, 0, 0, -1.7, 0); a.play('crescent', { speed: 0.5, at: 0, fade: 0.12 }); }],
        [0.95, () => { a.play('crescent', { speed: 0.002, at: 0.13, fade: 0.2 }); view.stage.dimTo = 0.08; set.want = 1; c.halo(0, 3.0, -7.5, 5.2, 1.25); sfx('blink'); }], [1.6, () => { a.glow = 2.5; x.light(a.at('hand_r'), col, 5, 0.5); sfx('draw'); }],
        [2.2, () => { x.ring(c.w(0, 0.03, -1.7), col, 3, 0.35); x.smoke(c.w(0, 0.15, -1.7), view.stage.look.dust, 10, 0.4); sfx('thud'); }],
        [2.35, () => { a.ghost(view.scene, 1.2); c.arm(); a.play('ronin2', { speed: 1.5, at: 0.1, fade: 0 }); sfx('swing'); }],
        [2.4, () => { a.ghost(view.scene, 1.2); view.impact(); view.white(0.3); const h = c.w(0, 1.25, 0.75); x.slash(h, c.r.clone().addScaledVector(V3(0, 1, 0), 0.25).normalize(), 9, col, 0.55, 0.08); x.slash(h, c.f.clone(), 8, '#ffffff', 0.3, 0.03); sfx('slash'); view.shake(0.12); }],
        [2.5, () => { a.play('ronin2', { speed: 0.03, at: 0.24, fade: 0.1 }); }], [3.05, () => { a.play('winRonin', { speed: 0.85, at: 1.1, fade: 0.25 }); }], [3.62, () => { c.arm(false); a.play('winRonin', { speed: 0.4, at: 1.75, fade: 0.1 }); }],
        [3.84, () => { sfx('clang'); }],
        [3.88, () => { view.impact(); const b = c.w(0, 1.1, 0.75); view.stage.dimTo = 1; view.white(0.45); view.shake(0.5); view.kick = 1.4; set.want = 0; set.haloTo = 0; sfx('slash'); sfx('heavy'); sfx('boom', 0.02); x.burst(b, col, 90, 11); x.light(b, col, 170, 0.8); x.ring(b.clone().setY(0.03), col, 7, 0.7); x.cracks(b.clone().setY(0), col, 5); v.mix.timeScale = 1; v.flash = 1.3; v.play('Hit_Knockback', { speed: 0.5, at: 0.06, fade: 0 }); }],
        ...every(3.88, 4.12, 0.03, i => { const h = c.w(0, 0.7 + (i % 5) * 0.2, 0.75); x.slash(h, V3(Math.sin(i * 2.3), Math.cos(i * 1.7) * 0.7, Math.cos(i * 1.2)).normalize(), 4.6, i % 3 ? col : '#ffffff', 0.4, 0.05); })],
      shots: [
        { to: 0.62, p: [[0.7, 1.35, 0.4], [0.45, 1.4, 0.1]], l: [[0, 1.4, -0.75], [0, 1.5, -0.75]], fov: [40, 32] },
        { to: 1.55, p: [[1.9, 0.35, 0.9], [1.6, 0.45, 1.3]], l: [[0, 1.4, -1.8], [0, 1.6, -2.2]], fov: [50, 46], roll: 0.05 },
        { to: 2.12, p: [[1.15, 1.2, -0.55], [0.95, 1.2, -0.7]], l: [[0.05, 1.1, -1.65], [0.05, 1.12, -1.65]], fov: [40, 32] },
        { to: 2.62, p: [[4.4, 1.1, 0.6], [4.2, 1.1, 0.8]], l: [[0, 1.1, 0.5], [0, 1.1, 0.9]], fov: [48, 46] },
        { to: 3.86, p: [[-0.8, 1.25, 4.6], [-0.6, 1.3, 4.2]], l: [[0.05, 1.3, 2.4], [0.05, 1.3, 2.2]], fov: [44, 36], roll: -0.04 },
        { to: 9, p: [[-1.6, 0.9, 5.4], [-1.9, 1.0, 5.9]], l: [[0.1, 1.15, 1.6], [0.1, 1.1, 1.6]], fov: [42, 40] }],
    };
  },
  // The hook takes them in the face, and after that they go wherever the chain goes: in, over, round and finally down.
  reaver(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color, Z = -1.9, END = Z + 2.7, face = () => v.at('Head').addScaledVector(c.f, -0.1), sm = k => k * k * (3 - 2 * k);
    v.root.rotation.order = 'YXZ';
    // Swinging somebody by a hook in their face: they trail out flat behind it, head towards him.
    const fling = (g, r, y, tilt) => { c.place(v, Math.sin(g) * r, y, Z + Math.cos(g) * r, g + Math.PI); v.root.rotation.x = tilt; c.place(a, 0, 0, Z, g); };
    const sling = (t0, t1, g0, g1, h) => ({ t0, t1, f: k => { const e = k * k * (1.6 - 0.6 * k), s = Math.sin(Math.PI * e); fling(g0 + (g1 - g0) * e, 1.9 + 0.9 * s, h * s, 0.4 + 1.05 * Math.max(s, e > 0.5 ? 1 : 0)); } });
    const slam = (g, k) => { const b = c.w(Math.sin(g) * 1.6, 0, Z + Math.cos(g) * 1.6); view.impact(); view.shake(0.4 * k); view.kick = 1.2 * k; v.flash = 0.9; voice(`c${v.root.id}`, v.char, 'big', 1, 0.02); x.ring(b.clone().setY(0.03), col, 4 * k); x.cracks(b, col, 5 * k, 5); x.debris(b, 14, 0.9 * k); x.smoke(b.clone().setY(0.2), view.stage.look.dust, 16, 0.8); x.burst(b.clone().setY(0.2), col, 26, 6); x.light(b.clone().setY(0.6), col, 70, 0.4); sfx('heavy'); sfx('boom'); };
    const heave = (t, move = 'pound') => [t - 0.02, () => { a.play(move, { speed: 1.05, at: move === 'pound' ? 0.1 : 0.02, fade: 0.06 }); sfx('chain'); sfx('swing'); sfx('grunt'); }];
    c.moves = [{ t0: 2.1, t1: 2.32, f: k => { c.place(v, 0, 0.2 * Math.sin(k * Math.PI), 1.2 - (1.2 - Z - 0.85) * k * k, Math.PI); v.root.rotation.x = 0.5 * Math.sin(k * Math.PI); } },
      sling(3.2, 3.56, 0, 1.75, 2.3), sling(3.68, 4.02, 1.75, -1.75, 2.7),
      { t0: 4.1, t1: 4.86, f: k => { const e = k ** 1.35; fling(-1.75 + e * (Math.PI * 4 + 1.75), 2.9, 0.75 + 0.25 * k, 1.42); } },
      { t0: 4.86, t1: 5.22, f: k => { const e = 1 - (1 - k) ** 2; c.place(v, 0, 1 + 3.2 * e, Z + 2.9 - 0.2 * e, Math.PI); v.root.rotation.x = 1.42 - 1.0 * e; c.place(a, 0, 0, Z, 0); } }, { t0: 5.22, t1: 5.38, f: k => { c.place(v, 0, 4.2 + 0.06 * Math.sin(k * 3.1), END, Math.PI); v.root.rotation.x = 0.42; } },
      { t0: 5.38, t1: 5.6, f: k => { c.place(v, 0, 4.2 * (1 - k * k), END, Math.PI); v.root.rotation.x = 0.42 + 1.0 * k; } }];
    c.tick = t => {
      const h = a.at('hand_r');
      if (t > 0.5 && t < 1.18) { const g = t * 17; x.links(h, V3(h.x + Math.cos(g) * 1.15, h.y + 0.1, h.z + Math.sin(g) * 1.15), 0); }
      else if (t >= 1.18 && t < 1.42) { const p = h.clone().lerp(face(), (t - 1.18) / 0.24); x.links(h, p, 0); x.emit({ x: p.x, y: p.y, z: p.z, c: col, s: 0.12, life: 0.25, k: 3 }); }
      else if (t >= 1.42 && t < 2.32) x.links(h, face(), t < 2.1 ? 0.02 : 0.08);
      else if (t >= 3.2 && t < 5.9) x.links(h, face(), t > 5.05 && t < 5.4 ? 0.3 : 0.02);
      // Held up by the face, feet off the floor.
      if (t >= 2.32 && t < 3.2) { v.root.rotation.x = 0; const d = h.clone().sub(v.at('Head')).addScaledVector(c.f, 0.13).add(V3(0, -0.04, 0)), k = Math.min(1, (t - 2.32) / 0.2); v.root.position.addScaledVector(d, k); v.root.position.y = Math.max(0, v.root.position.y); }
      if (t > 5.6) { v.root.rotation.x = 0; for (let i = 0; i < 6; i++) { const g = i * 1.047 + 0.3, f = c.w(Math.cos(g) * 1.0, -0.05, END + Math.sin(g) * 1.0), p = v.at('spine_02'); if (t < 6.1) x.links(f, f.clone().lerp(V3(p.x, Math.max(0.05, p.y), p.z), Math.min(1, (t - 5.6) / 0.1)), 0, false); } }
      if (t > 4.15 && t < 4.86 && Math.random() < 0.7) { const p = v.root.position; x.smoke(V3(p.x, 0.12, p.z), view.stage.look.dust, 2, 0.4); v.ghost(view.scene, 0.35); }
    };
    // Time almost stops while the hook finds their face, and again at the top of the last throw.
    c.slows = [[1.2, 1.42, 0.25], [1.42, 2.08, 0.05], [2.36, 3.15, 0.35, 'v'], [5.05, 5.36, 0.12]];
    return {
      say: [[1.62, 'u0', 0], [4.9, 'u1', 1]],
      cues: [[0, () => { c.place(a, 0, 0, Z, 0); c.place(v, 0, 0, 1.2, Math.PI); a.play('charge', { fade: 0.1 }); v.play('guard', { loop: true }); sfx('charge'); view.stage.dimTo = 0.4; set.want = 0.5; }], [0.48, () => { a.play('winReaver', { speed: 1, at: 0.3, fade: 0.08 }); }], ...every(0.5, 1.12, 0.16, () => { sfx('chain'); sfx('whoosh'); }),
        [1.1, () => { a.play('hook2', { speed: 1, at: 0.12, fade: 0.04 }); sfx('swing'); view.stage.dimTo = 0.18; set.want = 1; }],
        [1.42, () => { const h = face(); c.smack(h, 'hitA', 1.5, [0.2, 1]); v.cur.time = 0.05; view.impact(); view.white(0.25); sfx('heavy'); sfx('clang'); sfx('chain'); x.slash(h, V3(0.6, 0.8, 0), 1.3, col, 0.5, 0.03); x.ring(h, '#ffffff', 1.2, 0.5, false); }],
        ...every(1.5, 2.05, 0.09, () => { const h = face(); x.burst(h, col, 5, 1.4); }),
        [2.08, () => { a.play('hook2', { speed: 1, at: 0.44, fade: 0.05 }); v.play('Hit_Knockback', { speed: 0.4, at: 0.02, fade: 0.05 }); sfx('chain'); sfx('whoosh'); }], [2.24, () => a.play('choke', { speed: 1.6, at: 0.05, fade: 0.06 })],
        [2.32, () => { const h = face(); view.shake(0.2); sfx('hit'); sfx('thud'); x.ring(h, col, 1.4, 0.3, false); x.light(h, col, 22, 0.8); v.play('Zombie_Idle_Loop', { loop: true, fade: 0.1, speed: 1 }); c.halo(0, 3.2, -7.5, 5, 1.1); }], [2.9, () => { a.glow = 5; x.light(a.at('Head').addScaledVector(c.f, 0.6), col, 10, 0.5); }],
        heave(3.2), [3.2, () => v.play('Hit_Knockback', { speed: 0.12, at: 0.34, fade: 0.1 })], [3.56, () => slam(1.75, 0.9)], heave(3.68), [4.02, () => slam(-1.75, 1.1)],
        [4.08, () => { a.play('winReaver', { speed: 1.2, at: 0.2, fade: 0.08 }); sfx('grunt'); }], ...every(4.1, 4.8, 0.13, () => { sfx('whoosh'); sfx('chain'); view.shake(0.08); }), [4.84, () => { a.play('upper', { speed: 0.9, at: 0.08, fade: 0.06 }); sfx('swing'); x.ring(c.w(0, 0.03, Z), col, 3); }],
        [5.0, () => { a.play('pound', { speed: 0.6, at: 0.14, fade: 0.12 }); x.grave(c.w(0, 0, END), 1.9, 1.5); sfx('dead'); }], [5.36, () => { a.play('pound', { speed: 0.8, at: 0.3, fade: 0.04 }); sfx('chain'); sfx('swing'); }],
        [5.6, () => { const b = c.w(0, 0.1, END); view.impact(); view.stage.dimTo = 1; view.white(0.5); view.shake(0.9); view.kick = 1.7; set.want = 0; set.haloTo = 0; v.flash = 1.6; v.play('Hit_Knockback', { speed: 0.6, at: 0.5, fade: 0 }); sfx('boom'); sfx('thunder'); sfx('heavy'); sfx('chain'); sfx('roar', 0.1); x.burst(b, col, 120, 12, { up: 6 }); x.debris(b, 36, 1.3); x.ring(b.clone().setY(0.03), col, 9, 0.9); x.ring(b.clone().setY(0.05), '#ffffff', 5, 0.5); x.cracks(b.clone().setY(0), col, 10, 6); x.smoke(b, view.stage.look.dust, 36, 1.2); x.light(b.clone().setY(0.8), col, 180, 0.9); x.chains(b.clone().setY(0), 1.7, 1.2); }], [6.0, () => a.play('guard', { loop: true, fade: 0.3 })]],
      shots: [
        { to: 0.5, p: [[0.5, 1.75, -0.7], [0.3, 1.72, -1.0]], l: [[0, 1.62, -1.9], [0, 1.68, -1.9]], fov: [40, 32] },
        { to: 1.16, p: [[1.9, 0.4, -0.2], [1.6, 0.5, 0.1]], l: [[0, 1.6, -1.9], [0, 1.7, -1.9]], fov: [50, 46], roll: 0.05 },
        { to: 1.42, p: [[0.55, 1.75, 2.3], [0.4, 1.7, 2.05]], l: [[0, 1.55, -1], [0, 1.55, 0.4]], fov: [44, 40], roll: -0.04 },
        { to: 2.08, p: [[0.85, 1.62, 0.3], [-0.55, 1.5, 0.35]], l: [[0, 1.55, 1.2], [0, 1.57, 1.2]], fov: [40, 30], roll: 0.05, ease: k => k },
        { to: 2.34, p: [[2.5, 1.2, -0.3], [2.2, 1.3, -0.7]], l: [[0, 1.2, 0.4], [0, 1.45, -1.3]], fov: [46, 42] },
        { to: 3.2, p: [[1.5, 1.35, -0.75], [0.95, 1.6, -0.55]], l: [[0, 1.6, -1.45], [0, 1.72, -1.5]], fov: [44, 34], roll: 0.04 },
        { to: 4.08, p: [[0.6, 1.5, 3.4], [0.2, 1.2, 3.0]], l: [[0, 1.2, -1.9], [0, 1.0, -1.9]], fov: [54, 52] },
        { to: 4.86, p: [[3.4, 3.4, 2.0], [-0.6, 3.0, 3.0]], l: [[0, 0.8, -1.9], [0, 0.9, -1.8]], fov: [54, 52], roll: 0.08, ease: k => k },
        { to: 5.4, p: [[1.7, 0.3, 2.9], [1.5, 0.35, 2.7]], l: [[0, 2.0, 0.4], [0, 4.3, 0.7]], fov: [56, 46], roll: -0.05 },
        { to: 5.62, p: [[2.6, 1.5, 3.2], [2.6, 0.7, 3.3]], l: [[0, 3.6, 0.6], [0, 0.5, 0.5]], fov: [54, 52], ease: k => k * k },
        { to: 9, p: [[2.9, 0.9, 3.9], [3.5, 1.3, 4.7]], l: [[0, 1.0, 0.2], [0, 0.9, 0.0]], fov: [48, 44] }],
    };
  },
  // Adjusts his glasses. Stops the world, reads it, has copies of himself take it apart, and presses delete.
  msa(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color, HIT = 4.8, FAR = -2.3;
    const cut = (t, px, pz, move, react, y) => [[t - 0.1, () => { a.ghost(view.scene, 1.1); c.place(a, px, 0, pz, Math.atan2(-px, 0.75 - pz)); a.play(move, { speed: 1.3, at: 0.05, fade: 0 }); a.fade = 0.7; a.fadeTo = 0; const p = c.w(px, 0.03, pz); x.ring(p, col, 1.3, 0.3); for (let i = 0; i < 6; i++) x.emit({ x: p.x + (Math.random() - 0.5) * 0.6, y: 0.1 + i * 0.3, z: p.z + (Math.random() - 0.5) * 0.6, c: col, s: 0.06, life: 0.35, k: 3 }); sfx('blink'); }],
      [t, () => { const h = c.w(0, y, 0.75), side = V3(-px, 0, 0.75 - pz).normalize(); c.smack(h, react, 0.9, [-px, 0.75 - pz]); x.slash(h, c.r.clone().multiplyScalar(side.z).addScaledVector(V3(0, 1, 0), px > 0 ? 0.5 : -0.4).normalize(), 3, col, 0.7, 0.045); sfx('slash'); sfx('hit'); a.ghost(view.scene, 2.2); }]];
    // Three drones circle, then hang still and take aim.
    const seat = (i, t) => { const lock = Math.min(1, Math.max(0, (t - 3.5) / 0.35)), g = i * 2.094 + 0.5 + Math.min(t, 3.5) * 1.5, r = 1.7 + 0.5 * lock, g1 = [2.2, -2.2, 0][i], e = lock * lock * (3 - 2 * lock); return c.w(Math.cos(g) * r * (1 - e) + [1.9, -1.9, 0][i] * e, (1.5 + 0.35 * Math.sin(t * 2 + i * 2)) * (1 - e) + [1.9, 1.9, 2.9][i] * e, 0.75 + Math.sin(g) * r * (1 - e) + [-0.9, -0.9, -1.4][i] * e); };
    c.moves = [{ t0: 1.0, t1: 4.7, f: () => { v.root.position.y = 0.22 * Math.min(1, (c.t - 1) * 2) + 0.03 * Math.sin(c.t * 3); } }];
    c.tick = t => {
      if (t > 0.95 && t < HIT) for (let i = 0; i < 3; i++) { const p = seat(i, t), k = Math.min(1, (t - 0.95) / 0.3), m = v.at('spine_03'); view.fly(i, p, Math.atan2(m.x - p.x, m.z - p.z), col, k); if (t > 3.95) { const e = V3(p.x, p.y, p.z), w = 0.008 + 0.03 * Math.min(1, (t - 3.95) / 0.8); x.bolt(e, m, col, w, 0.05, 0.004); if (Math.random() < 0.5) x.burst(m, col, 2, 3); } }
      // A ring of light reads them from the feet up.
      if (t > 1.25 && t < 2.15 && (c.n = (c.n ?? 0) + 1) % 2) { const y = 0.1 + 1.75 * (0.5 - 0.5 * Math.cos((t - 1.25) / 0.9 * Math.PI * 2)); x.ring(c.w(0, y, 0.75), col, 1.1, 0.12); }
      if (t > 1 && t < HIT && Math.random() < 0.7) { const g = Math.random() * 6.28, r = 1 + Math.random() * 3; x.emit({ x: c.o.x + Math.cos(g) * r, y: 0.02, z: c.o.z + Math.sin(g) * r, vy: 1.4, c: col, s: 0.035, life: 1.1, k: 2.6, drag: 0 }); }
    };
    c.slows = [[1.0, HIT, 0.06, 'v'], [3.02, 3.3, 0.12, 'a']];
    return {
      say: [[0.12, 'u0', 0], [3.95, 'u1', 1]],
      cues: [[0, () => { a.play('specs', { speed: 1.25, fade: 0.1 }); v.play('guard', { loop: true }); view.stage.dimTo = 0.5; sfx('charge'); }], [0.55, () => { const h = a.at('Head').addScaledVector(c.f, 0.18).add(V3(0, 0.06, 0)); x.flashAt(h, col, 0.5, 0.25); x.light(h, col, 5, 0.5); a.glow = 4; sfx('lock'); }],
        [0.95, () => { set.want = 1; view.stage.dimTo = 0.1; view.white(0.18); v.play('hitA', { fade: 0.05 }); sfx('off'); x.ring(c.w(0, 0.03, 0), col, 9, 0.9); c.halo(0, 3.6, 8.5, 4.6, 0.9); }], [1.25, () => { sfx('lock'); v.flash = 0.6; }], [1.7, () => sfx('lock')],
        [2.12, () => { c.arm(); a.play('guard', { loop: true, fade: 0.1 }); }],
        ...cut(2.3, 1.1, 0.3, 'msa1', 'hitA', 1.35), ...cut(2.5, -1.05, 1.2, 'msa3', 'hitB', 1.05), ...cut(2.7, 0.7, 1.75, 'msa1', 'hitA', 1.4), ...cut(2.88, -0.9, 0, 'msaf', 'hitB', 1.1), ...cut(3.08, 0.05, -0.35, 'msab', 'hitA', 1.3),
        [3.35, () => { a.ghost(view.scene, 1.2); c.arm(false); c.place(a, 0, 0, FAR, 0); a.play('snap', { speed: 0.9, at: 0, fade: 0 }); a.fade = 0.7; a.fadeTo = 0; sfx('blink'); }], [3.55, () => sfx('lock')], [3.92, () => { sfx('hit'); sfx('beam'); x.flashAt(a.at('hand_r'), col, 0.9, 0.2); }], [4.25, () => { sfx('beam'); view.shake(0.12); c.place(a, 0, 0, FAR, Math.PI); }], [4.5, () => { sfx('beam'); sfx('charge'); view.shake(0.18); v.flash = 1; }],
        [HIT, () => { const b = c.w(0, 1.1, 0.75); view.impact(); view.stage.dimTo = 1; view.white(0.55); view.shake(0.7); view.kick = 1.6; set.want = 0; set.haloTo = 0; v.flash = 1.6; v.root.position.y = 0; v.play('Hit_Knockback', { speed: 0.5, at: 0.05, fade: 0 }); a.play('specs', { speed: 1, at: 0.1, fade: 0.15 }); sfx('boom'); sfx('thunder', 0.02); sfx('off'); sfx('break'); x.burst(b, col, 130, 12); x.shards(b, col, 60, 9); x.ring(b.clone().setY(0.03), col, 9, 0.9); x.ring(b, '#ffffff', 4, 0.45, false); x.cracks(b.clone().setY(0), col, 7); x.light(b, col, 190, 0.9); x.debris(b.clone().setY(0), 18); }]],
      shots: [
        { to: 0.92, p: [[0.5, 1.6, 0.35], [0.22, 1.66, -0.02]], l: [[0, 1.6, -0.75], [0, 1.67, -0.75]], fov: [38, 28] },
        { to: 1.3, p: [[3.6, 1.9, -2.4], [3.2, 1.6, -1.8]], l: [[0, 1.1, 0], [0, 1.1, 0.2]], fov: [52, 48], roll: 0.05 },
        { to: 2.15, p: [[0.9, 1.3, -0.6], [-0.9, 1.35, -0.55]], l: [[0, 1.4, 0.75], [0, 1.5, 0.75]], fov: [42, 36], ease: k => k },
        { to: 3.32, p: [[3.1, 1.3, -1.1], [1.5, 1.5, -2.4]], l: [[0, 1.25, 0.75], [0, 1.25, 0.75]], fov: [44, 40], roll: -0.05, ease: k => k },
        { to: 3.95, p: [[-0.65, 1.5, -1.05], [-0.5, 1.55, -1.2]], l: [[-0.1, 1.5, -2.3], [-0.12, 1.52, -2.3]], fov: [42, 34] },
        { to: 4.3, p: [[0.3, 0.5, 3.4], [0.2, 0.6, 3.1]], l: [[0, 1.6, 0.4], [0, 1.6, 0.4]], fov: [52, 48], roll: 0.04 },
        { to: 9, p: [[-0.9, 1.35, -5.0], [-1.2, 1.2, -5.6]], l: [[0.1, 1.3, -1.0], [0.1, 1.2, -0.8]], fov: [42, 36] }],
    };
  },
  // Won't even stand up for it. They punch, nothing gets through; then he opens one eye.
  // One, two, three: every time the light comes back she's nearer. Then it's your turn to be the toy.
  doll(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color, red = '#ff2a3a', HIT = 5.85, mid = z => c.w(0, 0, z);
    const lift = (t0, t1, y0, y1, e = k => k * (2 - k)) => ({ t0, t1, f: k => { v.root.position.y = y0 + (y1 - y0) * e(k); } }), fall = k => k * k;
    c.moves = [lift(3.95, 4.2, 0, 1.2), lift(4.38, 4.52, 1.2, 0, fall), lift(4.6, 4.82, 0, 1.6), lift(4.96, 5.1, 1.6, 0, fall), lift(5.16, 5.42, 0, 2.5), lift(5.62, HIT, 2.5, 0, fall)];
    let next = null;
    c.tick = t => {
      // In the dark there's nothing to see but two red points.
      if (next !== null) { const p = c.w(0, next[1], next[0]); for (const s of [-1, 1]) x.emit({ x: p.x + c.r.x * s * 0.035, y: p.y, z: p.z + c.r.z * s * 0.035, c: '#ff1226', s: 0.05, life: 0.05, k: 5 }); }
      if (t > 3.95 && t < 5.56) for (const n of ['hand_l', 'hand_r', 'foot_l', 'foot_r', 'Head']) { const p = v.at(n), q = c.w(0, 7, 0.75); x.bolt(p, V3(p.x + (q.x - p.x) * 0.25, 7, p.z + (q.z - p.z) * 0.25), red, 0.0032, 0.05, 0); }
      if (t > 3.95 && t < 5.56 && Math.random() < 0.4) { const h = a.at(Math.random() < 0.5 ? 'hand_l' : 'hand_r'); x.emit({ x: h.x, y: h.y, z: h.z, vy: 2, c: red, s: 0.05, life: 0.4, k: 3 }); }
    };
    const off = (t, z, y) => [t, () => { next = [z, y]; view.stage.dimTo = 0.015; view.stage.dim = 0.015; a.root.visible = false; sfx('off'); }];
    const on = (t, z, clip, at) => [t, () => { next = null; view.stage.dim = view.stage.dimTo = 0.22; a.root.visible = true; c.place(a, 0, 0, z, 0); a.play(clip, { speed: 0.001, at, fade: 0 }); a.glow = 4; sfx('creak'); sfx('heavy'); x.light(c.w(0.6, 1.8, z + 0.8), '#ffe2c0', 24, 0.35); view.shake(0.06); }];
    const slam = (t, k) => [t, () => { const b = mid(0.75); view.shake(0.3 * k); view.kick = k; v.flash = 0.7; voice(`c${v.root.id}`, v.char, k > 1 ? 'big' : 'hurt', 1, 0.02); x.ring(b.clone().setY(0.03), col, 4 * k); x.cracks(b, red, 3.5 * k, 4); x.debris(b, 8, 0.8); x.smoke(b.clone().setY(0.2), view.stage.look.dust, 12, 0.7); sfx('heavy'); sfx('thud'); }];
    c.slows = [[5.5, 5.62, 0.25]];
    return {
      say: [[0.15, 'u0', 0], [2.36, 'n', 2], [4.12, 'u1', 1]],
      cues: [[0, () => { a.play('guard', { loop: true, fade: 0.1 }); v.play('guard', { loop: true }); view.stage.dimTo = 0.2; set.want = 0.6; sfx('musicbox'); }], [0.6, () => { a.glow = 4; sfx('creak'); }],
        off(1.95, -5.5, 1.35), on(2.34, -5.5, 'guard', 1.1), off(2.56, -3.2, 0.75), on(2.76, -3.2, 'crawl', 0.0), off(2.98, -1.5, 1.4), on(3.16, -1.5, 'loom', 0.1), off(3.36, 0.0, 1.4),
        [3.52, () => { next = null; view.stage.dim = view.stage.dimTo = 0.4; a.root.visible = true; v.root.visible = false; c.place(a, 0, 0, 0.02, 0); a.play('loom', { speed: 0.6, at: 0, fade: 0 }); a.glow = 7; sfx('wail'); sfx('boom'); sfx('dead'); view.white(0.25); view.impact(); view.shake(0.45); x.light(c.w(0.4, 1.7, 1.1), red, 4, 0.5); set.want = 1; }],
        [3.92, () => { v.root.visible = true; c.place(a, 0, 0, -1.0, 0); a.play('puppet', { loop: true, fade: 0 }); v.play('puppet', { loop: true, fade: 0 }); view.stage.dimTo = 0.2; a.glow = 3; sfx('musicbox'); sfx('whoosh'); }],
        ...[4.1, 4.3, 4.7, 4.9, 5.2].map(t => [t, () => sfx('creak')]), slam(4.52, 0.9), slam(5.1, 1.2),
        [5.3, () => { c.arm(); a.play('dollb', { speed: 0.5, at: 0.02, fade: 0.1 }); }], [5.56, () => { a.play('dollb', { speed: 1, at: 0.24, fade: 0.04 }); sfx('snip'); sfx('clang'); view.white(0.2); for (const n of ['hand_l', 'hand_r', 'Head']) x.burst(v.at(n).setY(v.at(n).y + 0.3), red, 10, 3); }],
        [HIT, () => { const b = mid(0.75).setY(0.1); view.impact(); view.stage.dimTo = 1; view.white(0.45); view.shake(0.8); view.kick = 1.6; set.want = 0; v.flash = 1.5; v.play('Hit_Knockback', { speed: 0.6, at: 0.5, fade: 0 }); voice(`c${v.root.id}`, v.char, 'big', 1, 0.02); sfx('boom'); sfx('heavy'); sfx('break'); sfx('thunder', 0.03); x.burst(b, col, 90, 11, { up: 4 }); x.burst(b, red, 60, 8, { up: 4 }); x.shards(b, '#efe2cd', 40, 6); x.debris(b, 26, 1.2); x.ring(b.clone().setY(0.03), col, 8, 0.9); x.ring(b.clone().setY(0.05), red, 5, 0.6); x.cracks(b.clone().setY(0), red, 8, 6); x.smoke(b, view.stage.look.dust, 30, 1.2); x.light(b.clone().setY(0.8), red, 160, 0.9); }],
        [6.15, () => a.play('guard', { loop: true, fade: 0.25 })]],
      shots: [
        { to: 1.3, p: [[0.45, 1.25, 0.35], [0.16, 1.4, -0.02]], l: [[0, 1.25, -0.75], [0, 1.38, -0.75]], fov: [40, 27], roll: 0.06 },
        { to: 2.3, p: [[0.5, 1.5, -0.5], [0.3, 1.52, -0.25]], l: [[0, 1.45, 0.75], [0, 1.5, 0.75]], fov: [44, 36], roll: -0.05 },
        { to: 3.5, p: [[-0.62, 1.86, 1.95], [-0.5, 1.8, 1.7]], l: [[0.1, 0.95, -3], [0.1, 1.05, -1.5]], fov: [36, 42] },
        { to: 3.9, p: [[0.02, 1.42, 0.98], [0, 1.4, 0.72]], l: [[0, 1.38, 0], [0, 1.38, 0]], fov: [46, 38], ease: k => k },
        { to: 5.14, p: [[3.1, 1.0, -2.6], [3.6, 1.3, -1.5]], l: [[0, 1.75, 0.2], [0, 1.6, 0.3]], fov: [58, 56], roll: 0.04 },
        { to: HIT + 0.02, p: [[2.0, 0.5, 3.6], [1.7, 0.4, 3.8]], l: [[0, 2.5, 0.3], [0, 1.6, 0.3]], fov: [66, 60] },
        { to: 9, p: [[-2.8, 1.2, -2.0], [-3.4, 1.7, -2.6]], l: [[0, 0.7, 0.4], [0, 0.7, 0.3]], fov: [48, 44] }],
    };
  },

  baba(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color, Z = -1.5, HIT = 5.2, wall = -0.42, CUT = 1.4, sooner = t => t > 2.2 ? t - CUT : t;
    const slaps = Array.from({ length: 9 }, (_, i) => { const g = [1.4, -1.5, 2.7, -0.5, 0.8, -2.4, 1.9, -1.1, 0.3][i]; return { t: 3.05 + i * 0.135, from: [Math.sin(g) * 3, 1.6 + Math.sin(i * 2.4) * 1.2, 1 + Math.cos(g) * 3], g }; });
    c.moves = [{ t0: 2.5, t1: 3.0, f: k => { v.root.position.y = 0.75 * k * (2 - k); } }, { t0: 5.02, t1: HIT, f: k => { v.root.position.y = 0.9 * (1 - k * k); } }];
    for (const m of c.moves) { m.t0 -= CUT; m.t1 -= CUT; }
    c.tick = t => {
      if (t > 0.9) t += CUT;
      a.root.position.y = 0.1 + 0.05 * Math.sin(t * 2.2);
      if (t > 3 && t < 5.02) v.root.position.y = 0.75 + 0.15 * Math.min(1, (t - 3) / 1.3) + 0.03 * Math.sin(t * 5);
      const P = set.palms, mid = c.w(0, 1.75, 1);
      for (let i = 0; i < 6; i++) { const s = slaps.findLast(q => slaps.indexOf(q) % 6 === i && t > q.t - 0.2), m = P[i]; m.visible = !!s && t < s.t + 0.22; if (!m.visible) continue; const k = Math.min(1, (t - s.t + 0.2) / 0.2), e = k * k, o = Math.max(0, t - s.t) / 0.22, f = c.w(...s.from); m.position.copy(f).lerp(mid, e * 0.86); m.lookAt(mid); m.scale.setScalar(0.62 * Math.min(1, k * 4) * (1 - o)); }
      const big = P[6]; big.visible = t > 4.15 && t < 6.35; if (big.visible) { const g = Math.min(1, (t - 4.15) / 0.55), d = Math.max(0, Math.min(1, (t - 5.0) / (HIT - 5.0))), out = Math.max(0, (t - 5.75) / 0.6); big.position.copy(c.w(0, 7.2 - 6.75 * d * d, 1 - 0.5)); big.rotation.set(Math.PI / 2, 0, 0); big.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), c.yaw)); big.scale.setScalar(3.1 * g * (2 - g) * (1 - out * out)); }
      if (Math.random() < 0.55) { const g = Math.random() * 6.28, r = 0.5 + Math.random() * 2.4; x.emit({ x: a.root.position.x + Math.cos(g) * r, y: 0.05, z: a.root.position.z + Math.sin(g) * r, vy: 0.7 + Math.random() * 0.8, c: Math.random() < 0.5 ? '#ffb347' : col, s: 0.035, life: 1.3, k: 2.4, drag: 0.1 }); }
    };
    // They hit the air in front of him, and the air hits back.
    const bonk = (t, move, y) => [[t - 0.16, () => { v.play(move, { speed: 1.5, at: 0.04, fade: 0.05 }); sfx('swing'); }], [t, () => { const h = c.w(0, y, wall); for (const s of [0.6, 1.2, 1.9]) { const m = x.mesh(new THREE.RingGeometry(0.46, 0.5, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.4), transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, blending: THREE.AdditiveBlending }), 0.45, (o, q) => { o.scale.setScalar(s * (0.4 + q)); o.material.opacity = 1 - q; }); m.position.copy(h); m.rotation.y = c.yaw; m.userData.own = true; } x.flashAt(h, col, 0.8, 0.15); x.light(h, col, 30, 0.3); sfx('gong'); sfx('block'); view.shake(0.08); v.jolt(c.f.x, c.f.z, 4, y); }]];
    c.slows = [[1.15, 1.6, 0.3, 'v'], [2.95, 3.62, 0.08, 'v']];
    return {
      say: [[0.12, 'u0', 0], [2.8, 'u1', 1]],
      cues: [[0, () => { c.place(a, 0, 0.1, Z, 0); c.place(v, 0, 0, 0.45, Math.PI); a.play('lotus', { loop: true, fade: 0.2 }); v.play('guard', { loop: true }); view.stage.dimTo = 0.5; set.want = 0.35; sfx('hum'); }],
        ...bonk(0.62, 'spinFist', 1.4), [2.24, () => { c.place(v, 0, 0, 1, Math.PI); v.play('hitB', { fade: 0.05 }); voice(`c${v.root.id}`, v.char, 'hurt', 0.8); }],
        [2.45, () => { const h = a.at('Head').addScaledVector(c.f, 0.14).add(V3(0, 0.085, 0)); x.flashAt(h, col, 0.35, 0.3); x.light(h, col, 7, 0.5); a.glow = 1.8; set.want = 1; view.stage.dimTo = 0.12; sfx('gong'); sfx('hum'); x.ring(c.w(0, 0.03, Z), col, 6, 0.8); v.play('held', { loop: true, fade: 0.15 }); }],
        ...slaps.flatMap((s, i) => [[s.t - 0.14, () => sfx('whoosh')], [s.t, () => { const h = v.at(i % 3 ? 'Head' : 'spine_03'); c.smack(h, i % 2 ? 'hitA' : 'hitB', 0.65, [-Math.sin(s.g), -Math.cos(s.g)]); sfx('hit'); x.ring(h, col, 0.9, 0.2, false); }]]),
        [4.2, () => { a.play('lotusPalm', { speed: 1, fade: 0.15 }); v.play('held', { loop: true, fade: 0.1 }); sfx('hum'); sfx('charge'); view.stage.dimTo = 0.06; }], [5.0, () => { sfx('swing'); sfx('whoosh'); }],
        [HIT, () => { const b = c.w(0, 0.1, 1); view.impact(); view.stage.dimTo = 1; view.white(0.5); view.shake(0.9); view.kick = 1.7; set.want = 0; set.haloTo = 0; v.flash = 1.6; v.root.position.y = 0; v.play('Hit_Knockback', { speed: 0.6, at: 0.5, fade: 0 }); voice(`c${v.root.id}`, v.char, 'big', 1, 0.02); sfx('boom'); sfx('thunder', 0.02); sfx('heavy'); sfx('gong', 0.05); x.burst(b, col, 120, 12, { up: 4 }); x.burst(b, '#ffb347', 50, 8, { up: 4 }); x.debris(b, 34, 1.3); x.ring(b.clone().setY(0.03), col, 9, 0.9); x.ring(b.clone().setY(0.05), '#ffffff', 5, 0.5); x.cracks(b.clone().setY(0), col, 10, 7); x.smoke(b, view.stage.look.dust, 40, 1.4); x.light(b.clone().setY(0.8), col, 180, 0.9); }],
        [5.95, () => { a.play('lotus', { loop: true, fade: 0.4 }); }]].map(([t, fn]) => [sooner(t), fn]),
      shots: [
        { to: 0.42, p: [[0.7, 1.15, 0.2], [0.35, 1.5, -0.25]], l: [[0, 1.35, Z], [0, 1.68, Z]], fov: [42, 32] },
        { to: 0.92, p: [[2.9, 1.2, -0.9], [2.4, 1.2, -0.2]], l: [[0, 1.2, -0.5], [0, 1.25, -0.45]], fov: [46, 42], ease: k => k },
        { to: 1.58, p: [[0.12, 1.72, -0.45], [0.05, 1.78, -0.75]], l: [[0, 1.7, Z], [0, 1.78, Z]], fov: [36, 24] },
        { to: 2.8, p: [[2.6, 1.0, -1.3], [2.9, 1.5, 0.6]], l: [[0, 1.6, 0.8], [0, 1.7, 0.9]], fov: [50, 46], roll: 0.05, ease: k => k },
        { to: 3.6, p: [[0.9, 0.35, 3.6], [0.7, 0.3, 3.9]], l: [[0, 1.8, 0.8], [0, 4.6, 0.6]], fov: [56, 62] },
        { to: HIT - CUT + 0.02, p: [[3.6, 1.2, 3.4], [3.6, 0.8, 3.6]], l: [[0, 4.2, 0.6], [0, 0.6, 0.6]], fov: [56, 54], ease: k => k * k },
        { to: 9, p: [[3.7, 1.7, 3.5], [4.4, 2.4, 4.2]], l: [[0, 0.8, 0.1], [0, 0.8, -0.2]], fov: [50, 46] }],
    };
  },
  // The lights go out. Things with eyes are watching. Then she is standing right behind them.
  hex(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color;
    const eyes = Array.from({ length: 13 }, (_, i) => { const g = 0.35 + i * 0.47, r = 4.2 + (i % 3) * 1.1; return { p: [Math.cos(g) * r, 0.7 + (i * 7 % 5) * 0.42, 1 + Math.sin(g) * r], t: 1.05 + (i * 5 % 9) * 0.09, w: 0.05 + (i % 3) * 0.014 }; });
    c.moves = [{ t0: 2.15, t1: 2.9, f: k => c.place(a, 0, 0, 2.55 - 0.5 * k, Math.PI) }, { t0: 3.9, t1: 4.6, f: k => c.place(v, 0, 0, 0.75 - 0.5 * k, Math.PI) }];
    c.tick = t => {
      if (t > 1 && t < 3.86) for (const e of eyes) if (t > e.t && Math.sin(t * 2.1 + e.t * 40) > -0.93) for (const s of [-1, 1]) { const p = c.w(...e.p), d = view.cam.position.clone().sub(p).setY(0).normalize(); x.emit({ x: p.x + d.z * s * e.w, y: p.y, z: p.z - d.x * s * e.w, c: col, s: 0.075, life: 0.05, k: 3.2 }); }
      if (t > 3.9 && t < 4.7) { const f = v.at('spine_03'), h = a.at('spine_03'); x.emit({ x: f.x, y: f.y, z: f.z, vx: (h.x - f.x) * 2.4 + (Math.random() - 0.5) * 1.6, vy: 1.4 + Math.random(), vz: (h.z - f.z) * 2.4 + (Math.random() - 0.5) * 1.6, c: Math.random() < 0.3 ? '#ffffff' : col, s: 0.09, life: 0.55, k: 3, drag: 0.6 }); }
    };
    return {
      cues: [[0, () => { a.play('winHex', { speed: 1.5, at: 0.35, fade: 0.12 }); v.play('guard', { loop: true }); sfx('charge'); view.stage.dimTo = 0.4; }], [0.45, () => { c.arm(); set.want = 0.4; }],
        [0.85, () => { sfx('wail'); a.fadeTo = 1; view.stage.dimTo = 0.05; set.want = 1; x.smoke(c.w(0, 1, -0.75), col, 28, 0.5); }], [1.15, () => { a.root.visible = false; v.play('Zombie_Idle_Loop', { loop: true, fade: 0.15, speed: 1.3 }); }],
        [1.4, () => { x.grave(c.w(0, 0, 0.75), 1.5, 2.6); sfx('dead'); }], [1.6, () => { x.hands(c.w(0, 0, 0.75), 1.25, 2.3); sfx('dead'); view.shake(0.18); v.flash = 0.4; v.play('Zombie_Idle_Loop', { loop: true, speed: 0.35, fade: 0.1 }); }], [1.78, () => { x.hands(c.w(0.1, 0, 0.8), 1.7, 2.1); x.debris(c.w(0, 0, 0.75), 6, 0.5); }],
        [2.12, () => { c.place(a, 0, 0, 2.55, Math.PI); a.root.visible = true; a.fade = 1; a.fadeTo = 0; a.play('guard', { loop: true, fade: 0 }); c.halo(0, 3.1, 8.5, 4.8, 1.2); sfx('blink'); }], [2.55, () => sfx('grunt')], [2.95, () => { a.play('hexb', { speed: 0.12, at: 0.02, fade: 0.35 }); sfx('charge'); a.glow = 5; }],
        [3.62, () => { a.play('hexb', { speed: 0.75, at: 0.12, fade: 0.05 }); sfx('swing'); }],
        [3.88, () => { const b = c.w(0, 1.1, 0.75); view.impact(); view.stage.dimTo = 1; view.white(0.45); view.shake(0.6); view.kick = 1.5; set.want = 0; set.haloTo = 0; v.flash = 1.4; v.play('Hit_Knockback', { speed: 0.5, at: 0.06, fade: 0 }); a.play('hexb', { speed: 0.12, at: 0.36, fade: 0.04 }); sfx('slash'); sfx('heavy'); sfx('boom', 0.02); sfx('wail', 0.08); x.slash(b, V3(0.25, 1, 0).normalize(), 6, col, 0.55, 0.1); x.slash(b, V3(-0.5, 0.8, 0.2).normalize(), 4.5, '#ffffff', 0.35, 0.04); x.burst(b, col, 90, 10); x.ring(b.clone().setY(0.03), col, 7, 0.8); x.cracks(b.clone().setY(0), col, 5); x.light(b, col, 160, 0.8); }],
        [4.5, () => a.play('guard', { loop: true, fade: 0.3 })]],
      shots: [
        { to: 0.9, p: [[0.6, 1.15, 0.6], [0.32, 1.4, 0.15]], l: [[0, 1.35, -0.75], [0, 1.55, -0.75]], fov: [40, 30] },
        { to: 1.55, p: [[0.5, 1.5, -1.7], [0.3, 1.55, -1.2]], l: [[0, 1.3, 0.75], [0, 1.35, 0.75]], fov: [52, 48], roll: 0.05 },
        { to: 2.1, p: [[1.7, 0.3, -0.7], [1.4, 0.4, -0.7]], l: [[0, 0.7, 0.75], [0, 0.9, 0.75]], fov: [48, 44], roll: -0.07 },
        { to: 2.95, p: [[0.35, 1.45, -1.5], [0.28, 1.5, -1.0]], l: [[0, 1.4, 0.75], [0, 1.52, 1.0]], fov: [40, 32] },
        { to: 3.86, p: [[-1.9, 0.75, -0.7], [-1.6, 0.7, -0.9]], l: [[0, 1.5, 1.3], [0, 1.6, 1.3]], fov: [48, 44], roll: 0.06 },
        { to: 9, p: [[-3.3, 1.1, -1.5], [-3.9, 1.4, -2.0]], l: [[0, 1.1, 0.9], [0, 1.0, 0.8]], fov: [46, 42] }],
    };
  },
  // Uppercuts them into the sky, follows, and brings the hammer down the size of a car.
  titan(c) {
    const { a, v, view, set } = c, x = view.vfx, col = a.color, ham = a.gear[0]; ham.userData.size0 ??= ham.userData.size;
    const grow = k => { ham.userData.size = ham.userData.size0 * k; };
    c.moves = [
      { t0: 1.32, t1: 2.0, f: k => c.place(v, 0, 5 * (1 - (1 - k) ** 2), 0.75 - k * 0.4, Math.PI) },
      { t0: 1.95, t1: 2.55, f: k => c.place(a, 0, 5.4 * (1 - (1 - k) ** 2), -0.75, 0) },
      { t0: 2.0, t1: 3.5, f: () => c.place(v, 0, 5 + Math.sin(c.t * 3) * 0.05, 0.35, Math.PI) },
      { t0: 2.6, t1: 3.3, f: k => { grow(1 + 2.4 * k * k); c.place(a, 0, 5.4 + k * 0.5, -0.75, 0); } },
      { t0: 3.5, t1: 3.78, f: k => { const y = 5.9 * (1 - k * k); c.place(a, 0, y, -0.75, 0); c.place(v, 0, Math.max(0, y - 0.6), 0.8, Math.PI); } }];
    return {
      cues: [[0, () => { a.play('charge', { fade: 0.12 }); v.play('guard', { loop: true }); sfx('charge'); view.stage.dimTo = 0.55; set.want = 0.4; }],
        ...[0.2, 0.4, 0.6].map((t, i) => [t, () => { view.shake(0.08 + i * 0.04); x.debris(c.w(0, 0, -0.75), 4, 0.6); x.ring(c.w(0, 0.03, -0.75), col, 1.8 + i * 0.8, 0.4); sfx('thud'); }]),
        [0.72, () => { c.arm(); a.play('guard', { loop: true, fade: 0.12 }); }], [0.94, () => { a.play('titan3', { speed: 0.95, at: 0, fade: 0.08 }); sfx('swing', 0.1); }],
        [1.3, () => { view.impact(); c.smack(c.w(0, 1.1, 0.6), 'Hit_Knockback', 1.7); v.cur.timeScale = 0.35; x.ring(c.w(0, 0.03, 0.5), col, 4); x.ring(c.w(0, 1.2, 0.6), '#ffffff', 1.8, 0.3, false); x.debris(c.w(0, 0, 0.5), 10, 1); sfx('heavy'); sfx('clang'); sfx('boom', 0.02); }],
        [1.92, () => { a.play('NinjaJump_Start', { speed: 1.5, at: 0.12, fade: 0.08 }); x.ring(c.w(0, 0.03, -0.75), col, 4); x.smoke(c.w(0, 0.2, -0.75), view.stage.look.dust, 18, 0.7); x.cracks(c.w(0, 0, -0.75), col, 4, 3); x.debris(c.w(0, 0, -0.75), 10, 0.9); sfx('boom'); view.shake(0.3); set.want = 1; view.stage.dimTo = 0.2; }],
        [2.5, () => { a.play('titanb', { speed: 0.2, at: 0.1, fade: 0.15 }); sfx('charge'); c.halo(0, 7, -5, 4.4, 1); }], ...every(2.6, 3.4, 0.07, () => { const p = ham.localToWorld(V3(0, 0, 0.72)), g = Math.random() * 6.28; x.emit({ x: p.x + Math.cos(g) * 2, y: p.y + (Math.random() - 0.5) * 2, z: p.z + Math.sin(g) * 2, vx: -Math.cos(g) * 5, vz: -Math.sin(g) * 5, c: col, s: 0.14, life: 0.35, k: 4 }); }),
        [3.44, () => { a.play('titanb', { speed: 0.9, at: 0.25, fade: 0.05 }); sfx('swing'); }],
        [3.78, () => { const b = c.w(0, 0, 0.6); view.impact(); a.play('titanb', { speed: 0.05, at: 0.5, fade: 0.02 }); c.place(a, 0, 0, -0.95, 0); c.place(v, 0, 0, 1.5, Math.PI); v.play('Hit_Knockback', { speed: 0.6, at: 0.42, fade: 0 }); v.flash = 1.5; view.white(0.45); view.shake(0.9); view.kick = 1.6; view.stage.dimTo = 1; set.want = 0; set.haloTo = 0; sfx('boom'); sfx('thunder'); sfx('clang'); x.cracks(b, col, 11, 7); x.ring(b, col, 10, 0.9); x.ring(b, '#ffffff', 6, 0.5); x.debris(b, 40, 1.4); x.smoke(b, view.stage.look.dust, 44, 1.5); x.burst(b.setY(0.3), col, 100, 12, { up: 3 }); x.light(b, col, 190, 0.9); }],
        [4.0, () => sfx('thud')], ...every(4.3, 4.8, 0.03, i => grow(3.4 - 2.4 * Math.min(1, i / 14)))],
      shots: [
        { to: 0.92, p: [[-1.0, 0.3, 1.1], [-0.75, 0.45, 0.65]], l: [[0, 1.2, -0.75], [0, 1.65, -0.75]], fov: [48, 40] },
        { to: 1.29, p: [[3.0, 0.9, 0.7], [2.8, 0.7, 0.8]], l: [[0, 1.2, 0], [0, 1.4, 0.3]], fov: [44, 42] },
        { to: 1.52, p: [[1.35, 0.8, 0.0], [1.2, 0.7, -0.05]], l: [[0, 1.3, 0.6], [0, 1.9, 0.65]], fov: [48, 42], roll: 0.08 },
        { to: 2.45, p: [[2.0, 0.3, 2.6], [2.2, 0.4, 2.8]], l: [[0, 2.4, 0], [0, 5.8, -0.2]], fov: [54, 48] },
        { to: 3.48, p: [[1.9, 5.2, 3.4], [1.6, 5.0, 4.0]], l: [[0, 6.3, -0.6], [0, 7.0, -0.6]], fov: [48, 54], roll: -0.06 },
        { to: 3.8, p: [[3.8, 1.4, 3.2], [3.8, 0.7, 3.4]], l: [[0, 5, 0], [0, 0.8, 0]], fov: [56, 54], ease: k => k * k },
        { to: 9, p: [[3.9, 2.2, 3.9], [4.8, 3.6, 4.8]], l: [[0, 0.9, 0.1], [0, 0.5, 0.2]], fov: [48, 44] }],
    };
  },
};
