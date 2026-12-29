// Draws a match: interpolates snapshots, runs the camera, plays effects and cutscenes.
import * as THREE from 'three';
import { DepthOfFieldEffect, Effect, EffectAttribute, EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, ToneMappingEffect, ToneMappingMode, HueSaturationEffect, ChromaticAberrationEffect, BrightnessContrastEffect } from 'postprocessing';
import { Stage } from './stage.js';
import { Vfx } from './vfx.js';
import { Fighter, palette } from './fighter.js';
import { Cine, CineSet } from './cine.js';
import { SCENES } from './outro.js';
import { sfx as play, voice, speak, hush, lineLength, scene, fetchVoice } from './audio.js';
import { LINES } from './lines.js';
import { drone, wheel } from './weapons.js';
import { carry, UPRIGHT } from '../shared/fight.js';
import { Ahead, mine } from '../shared/ahead.js';
import { entrance, LINE_AT, SPEAKS } from '../shared/room.js';
import { uFine } from './outfits.js';
import { CHARS, MOVES, LOST, pick } from '../shared/fight.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// How loud things are right now: 1 for your own fight, quieter for somebody else's across the arena.
let near = 1; const sfx = (n, d) => play(n, d, near), soon = (fn, ms) => { const k = near; setTimeout(() => { const was = near; near = k; try { fn(); } finally { near = was; } }, ms); };
// Where in each event the people involved are named.
const INVOLVED = { grab: [3, 4], escape: [3, 4], hit: [5, 6], ko: [1, 2], block: [4], parry: [4], break: [4], wall: [4], grave: [3], pop: [3], swing: [1], power: [1], draw: [1], disarm: [1], dodge: [1], jump: [1], charge: [1], blink: [1], gone: [1], cineEnd: [1, 2] };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const LIMB = { l1: 'hand_l', l2: 'hand_r', l3: 'hand_r', h: 'foot_r', h2: 'hand_r', air: 'foot_r', fp: 'hand_r', bp: 'hand_r', dp: 'hand_r', fk: 'foot_r', bk: 'foot_l', dk: 'foot_r', ap: 'hand_r', slam: 'hand_r', throw: 'hand_r', volt: 'hand_r', ember: 'hand_r', shade: 'hand_r', titan: 'hand_r', ult: 'hand_r' };
for (const c in CHARS) { LIMB[c + 'H'] = c === 'msa' ? 'hand_l' : 'hand_r'; LIMB[c + 'K'] = c === 'ember' || c === 'hex' ? 'foot_l' : 'foot_r'; }
LIMB.reaverK = 'calf_r'; LIMB.babaH = 'Head'; LIMB.babaK = 'calf_r';
// Smooths jagged edges and sharpens everything else, in one cheap pass.
class Crisp extends Effect {
  constructor() {
    super('Crisp', `float lm(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
    void mainImage(const in vec4 c, const in vec2 uv, out vec4 o) {
      vec2 t = texelSize; vec3 a = texture2D(inputBuffer, uv + vec2(-t.x, -t.y) * .75).rgb, b = texture2D(inputBuffer, uv + vec2(t.x, -t.y) * .75).rgb, d = texture2D(inputBuffer, uv + vec2(-t.x, t.y) * .75).rgb, e = texture2D(inputBuffer, uv + t * .75).rgb;
      float A = lm(a), B = lm(b), D = lm(d), E = lm(e), M = lm(c.rgb), lo = min(M, min(min(A, B), min(D, E))), hi = max(M, max(max(A, B), max(D, E)));
      vec3 mn = min(c.rgb, min(min(a, b), min(d, e))), mx = max(c.rgb, max(max(a, b), max(d, e))), sharp = clamp(c.rgb * 1.9 - (a + b + d + e) * .225, mn, mx);
      float edge = smoothstep(.10, .22, (hi - lo) / (hi + .08));
      if (edge <= 0.) { o = vec4(sharp, c.a); return; }
      vec2 dir = vec2(-((A + B) - (D + E)), (A + D) - (B + E)); float k = 1. / (min(abs(dir.x), abs(dir.y)) + max((A + B + D + E) * .03125, .0078));
      dir = clamp(dir * k, -6., 6.) * t;
      vec3 p = .5 * (texture2D(inputBuffer, uv - dir * .1667).rgb + texture2D(inputBuffer, uv + dir * .1667).rgb), q = p * .5 + .25 * (texture2D(inputBuffer, uv - dir * .5).rgb + texture2D(inputBuffer, uv + dir * .5).rgb);
      float Q = lm(q); o = vec4(mix(sharp, Q < lo || Q > hi ? p : q, edge), c.a); }`, { attributes: EffectAttribute.CONVOLUTION });
  }
}
// Soft shade where surfaces meet: under arms, between fingers, where feet touch the floor.
class Creases extends Effect {
  constructor() {
    super('Creases', `uniform vec2 uTan;
    vec3 at(vec2 u) { float z = getViewZ(readDepth(u)); return vec3((u * 2. - 1.) * uTan * -z, z); }
    void mainImage(const in vec4 c, const in vec2 uv, const in float depth, out vec4 o) {
      if (depth >= .99999) { o = c; return; }
      vec3 p = at(uv); if (p.z < -26.) { o = c; return; }
      vec3 r = at(uv + vec2(texelSize.x, 0.)), l = at(uv - vec2(texelSize.x, 0.)), t = at(uv + vec2(0., texelSize.y)), b = at(uv - vec2(0., texelSize.y));
      vec3 dx = abs(r.z - p.z) < abs(l.z - p.z) ? r - p : p - l, dy = abs(t.z - p.z) < abs(b.z - p.z) ? t - p : p - b, n = normalize(cross(dx, dy));
      float s = 0., a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, R = .34;
      for (int i = 0; i < 9; i++) {
        float k = (float(i) + .5) / 9., g = a + float(i) * 2.39996; vec2 u = uv + vec2(cos(g), sin(g)) * k * R / (-p.z * uTan * 2.);
        vec3 v = at(u) - p; float d = dot(v, v); s += max(0., dot(v, n) - .012 * -p.z * .25 - .006) / (d + .004) * step(d, R * R) * (1. - d / (R * R));
      }
      float ao = clamp(1. - s * .056, 0., 1.), lit = smoothstep(.7, 1.6, max(c.r, max(c.g, c.b)));
      o = vec4(c.rgb * mix(mix(vec3(ao), vec3(1.), vec3(.04, .02, .018) * (1. - ao)), vec3(1.), lit), c.a);
    }`, { attributes: EffectAttribute.DEPTH, uniforms: new Map([['uTan', new THREE.Uniform(new THREE.Vector2(1, 1))]]) });
  }
}
const row = r => ({ id: r[0], x: r[1], y: r[2], z: r[3], yaw: r[4], hp: r[5], meter: r[6], st: r[7], mv: r[8], seq: r[9], t: r[10], cd: r[11], mx: r[12], mz: r[13], guard: r[14], foe: r[15], arm: r[16], en: r[17] });
// Which hands swing on each weapon move.
const HANDS = { 1: 'r', 2: 'l', 3: 'rl', f: 'r', b: 'rl', d: 'r', a: 'rl', X: 'rl' }, WSFX = { doll: 'snip', baba: 'heavy', msa: 'slash', volt: 'zap', ember: 'crack', shade: 'slash', titan: 'heavy', frost: 'ice', ronin: 'slash', reaver: 'slash', hex: 'slash' };
// The names of every fighter's armed strikes, for the streak a weapon leaves.
const CUT = new RegExp(`^(${Object.keys(CHARS).join('|')})[123bX]$`);

// The levels Auto can choose, softest first: [level, sharpness]. Between two levels it's better to keep the shadows and soften the picture a little.
const STEPS = [[0, 0.45], [0, 0.7], [0, 1], [1, 0.55], [1, 0.7], [1, 1], [2, 0.7], [2, 1], [3, 1]], ROOM = 15.2;

export class View {
  constructor(canvas, { delay = 0 } = {}) {
    this.canvas = canvas; this.delay = delay; this.ui = {}; this.main = this;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' }); r.debug.checkShaderErrors = /[?&]debug\b/.test(location.search); /* asking for each program's error log holds up the whole page */
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(38, 1, 0.08, 320);
    this.stage = new Stage(this.scene, r); this.vfx = new Vfx(this.scene); this.set = new CineSet(this.scene); this.makeMarks();
    this.comp = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType });
    this.comp.addPass(new RenderPass(this.scene, this.cam));
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.85, luminanceSmoothing: 0.3, intensity: 0.95, radius: 0.72, levels: 6 });
    this.sat = new HueSaturationEffect({ saturation: 0.08 }); this.ab = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.25 });
    this.full = new EffectPass(this.cam, this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), this.sat, this.con = new BrightnessContrastEffect({ brightness: 0.02, contrast: 0.06 }), new VignetteEffect({ offset: 0.28, darkness: 0.62 }));
    this.creases = new Creases(); this.ao = new EffectPass(this.cam, this.creases); this.lens = new DepthOfFieldEffect(this.cam, { worldFocusDistance: 3, worldFocusRange: 6, bokehScale: 1.2, resolutionScale: 0.75 }); this.dof = new EffectPass(this.cam, this.lens); this.dof.enabled = false; this.comp.addPass(this.ao); this.comp.addPass(this.dof);
    this.fx = new EffectPass(this.cam, new Crisp()); this.abPass = new EffectPass(this.cam, this.ab);
    this.comp.addPass(this.full); this.comp.addPass(this.abPass); this.comp.addPass(this.fx);
    // Glow is blurry anyway, so build it from a half-size picture except on the strongest cards.
    const grow = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (w, h) => { const k = this.tier >= 3 ? 1 : this.tier === 2 ? 0.5 : 0.3; grow(Math.ceil(w * k), Math.ceil(h * k)); };
    this.stage.compile = async g => { r.setRenderTarget(this.comp.inputBuffer); const p = r.compileAsync(g, this.cam, this.scene); r.setRenderTarget(null); await p; };
    // A soft dark patch under each body, so nobody looks like they're floating.
    const sc = document.createElement('canvas'); sc.width = sc.height = 64; const sg = sc.getContext('2d'), gr = sg.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(0.45, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64);
    this.soft = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }), 12); this.soft.frustumCulled = false; this.soft.renderOrder = -4; this.scene.add(this.soft); this.obj = new THREE.Object3D();
    this.drones = [0, 1, 2].map(() => { const d = drone('#ffc23a'); d.visible = false; d.userData = { keep: 0, lit: d.children.flatMap(m => m.material.emissiveIntensity > 1 ? [m.material] : []) }; this.scene.add(d); return d; });
    this.wheels = [0, 1, 2].map(() => { const w = wheel('#6f8cff'); w.visible = false; w.userData.keep = 0; this.scene.add(w); return w; });
    this.fighters = new Map(); this.guests = new Map(); this.parked = []; this.impactT = 0; this.buf = []; this.rows = new Map(); this.time = 0;
    this.shakeK = 0; this.whiteK = 0; this.yaw = 0.5; this.cp = V3(0, 2, 8); this.cl = V3(0, 1, 0); this.mode = 'menu'; this.me = null;
    this.seenM = new THREE.Matrix4(); this.frustum = new THREE.Frustum(); this.ball = new THREE.Sphere(V3(), 2.4); this.making = new Map(); this.res = 1; this.fov = 38; this.slow = 0; this.ft = [];
    const saved = localStorage.getItem('ll-quality') ?? 'auto'; this.auto = saved === 'auto';
    if (this.auto) this.start(); else this.setTier(+saved);
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  async setQuality(q) { localStorage.setItem('ll-quality', q); this.auto = q === 'auto'; this.ft = []; this.ftT = this.bad = this.fine = 0; if (this.auto) { this.falls = {}; this.looks = 0; this.start(); } else { await this.ready(+q); if (localStorage.getItem('ll-quality') === q) { this.res = 1; this.setTier(+q); } } }
  // The first time a level adds a light's shadow, every material needs a new graphics program. They're built side by side while the last picture stays up; done one by one the game would freeze.
  async ready(t) {
    if (!this.stage.needs(t)) return; this.hold = (this.hold ?? 0) + 1; this.stage.allow(t);
    try { await Promise.race([Promise.all([this.stage.compile(this.scene), ...this.parked.map(f => this.stage.compile(f.root)), ...Object.values(this.stage.sets).filter(q => !q.g.parent).map(q => this.stage.compile(q.g))]), new Promise(r => setTimeout(r, 8000))]); } catch { /* they'll be built as they're needed */ } finally { this.hold--; }
  }
  // Automatic graphics. The best level this device held last time is remembered; the first time, the chip's name gives a starting point. measure() then times real frames.
  start() {
    const gl = this.r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = this.chip = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '';
    this.top = STEPS.length - (matchMedia('(pointer:coarse)').matches && matchMedia('(hover:none)').matches ? 2 : 1); this.falls = {}; this.noGpu = /SwiftShader|Basic Render|llvmpipe/i.test(n);
    let s = null; try { s = JSON.parse(localStorage.getItem('ll-auto2')); } catch { /* not ours */ }
    const first = this.noGpu ? 1 : /NVIDIA|GeForce|RTX|Radeon (RX|Pro)|Arc|Apple M/i.test(n) ? 8 : /Adreno.*\b[78]\d\d|Immortalis|Mali-G(7[1-9]|[67]\d\d)|Apple GPU|Xclipse/i.test(n) ? 7 : /Adreno.*\b[345]\d\d|Mali-(4|T|G[35]\d\b)|PowerVR/i.test(n) || navigator.deviceMemory <= 2 ? 2 : 5;
    this.go(Math.min(this.top, s?.chip === n && STEPS[s.step] ? s.step : first), false);
  }
  go(i, keep = true) { this.step = i; const [t, r] = STEPS[i]; this.res = r; if (t === this.tier) this.key = ''; else this.setTier(t); if (keep) localStorage.setItem('ll-auto2', JSON.stringify({ chip: this.chip, step: i })); }
  setTier(t) {
    this.tier = t; uFine.value = t >= 2 ? 1 : 0; this.stage.quality(t); this.abPass.enabled = false; this.ao.enabled = t >= 3; this.dof.enabled = false; this.key = '';
  }
  resize() {
    const w = this.cw = this.canvas.clientWidth, h = this.ch = this.canvas.clientHeight, pr = Math.min(devicePixelRatio, 2, Math.sqrt([6e5, 1.2e6, 2.3e6, 4e6][this.tier] * this.res / Math.max(1, w * h))), key = `${w},${h},${pr}`;
    if (key === this.key || !w) return;
    this.key = key; this.r.setPixelRatio(pr); this.comp.setSize(w, h, false); this.cam.aspect = w / h;
  }
  // What one picture costs right now, in ms, waiting for the graphics chip to finish it. Nothing in the fight moves on.
  cost(n = 3) {
    const gl = this.r.getContext(), px = new Uint8Array(4); this.resize(); let best = 99;
    for (let i = 0; i < n + 1; i++) { const t = performance.now(); this.comp.render(0.001); this.r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i) best = Math.min(best, performance.now() - t); }
    return best;
  }
  // Keeps an eye on the real frames. A level chosen by hand is kept, and only its sharpness follows what the device can do. On Auto it eases off when the graphics are what's slow, and comes back up when there's room again.
  watch(ms) {
    if (this.stocking) { this.ft = []; this.ftT = this.bad = 0; return; } /* fighters are being made in the background: those hiccups say nothing about the graphics */
    if (this.noGpu || this.hold || document.hidden || this.paused || ms > 400) return;
    // Eighty frames, or a second and a half: a machine that is struggling can't wait for eighty.
    this.ft.push(ms); this.ftT = (this.ftT ?? 0) + ms; const n = this.ft.length; if (n < 80 && (this.ftT < 1500 || n < 12)) return;
    const keep = Math.ceil(n * 0.92), jerky = this.ft.filter(m => m > 24).length > n / 8, avg = this.ft.sort((a, b) => a - b).slice(0, keep).reduce((a, b) => a + b) / keep; this.ft = []; this.ftT = 0;
    if (this.seen = (this.seen ?? 0) + 1, this.seen < 2) return;
    if (!this.auto) {
      const least = this.tier ? 0.3 : 0.5;
      if (avg > 19.5 || jerky) { this.fine = 0; if (++this.bad < 2 && avg < 28 || this.res <= least) return; this.bad = 0; if (this.work > avg * 0.55 || avg < 36 && this.cost(1) < 10) return; /* the processor, or a battery saver: a softer picture wouldn't help */ this.res = Math.max(least, this.res * (avg > 30 ? 0.6 : 0.8)); this.peak = this.res; }
      // Back up only a little at a time, and never past where it last slowed down until things have been fine for a good while.
      else { this.bad = 0; if (this.res < 1 && ++this.fine >= (this.res * 1.2 > (this.peak ?? 1) ? 20 : 4) && avg < 17.6) { this.fine = 0; this.res = Math.min(1, this.res * 1.2); } }
      return;
    }
    if (this.mode !== this.was) { this.was = this.mode; this.bad = 0; if (this.mode === 'menu') this.looks = Math.min(this.looks ?? 0, 2); return; }
    if (avg > 19.5 || jerky) {
      // One stutter means nothing: something else on the device may have woken up. Two in a row, or a really slow stretch, does.
      if (++this.bad < 2 && avg < 28) return; this.bad = 0; this.fine = 0; if (!this.step) return;
      // Battery savers hold every page at 30 frames a second, however strong the device is. If a picture is quick to draw, a plainer one won't help.
      const c = this.cost(1); if (c < 10 && this.work < 10) { this.held = true; return; }
      this.falls[this.step] = (this.falls[this.step] ?? 0) + 1; let to = this.step - (avg > 30 ? 2 : 1);
      if (this.work > 10) while (to > 0 && STEPS[to][0] === this.tier) to--; /* the processor is behind: a softer picture alone won't help it */
      if (this.work > avg * 0.55 && !STEPS[this.step][0]) return; /* already the plainest, and the picture isn't what's slow */
      this.go(Math.max(0, to)); return;
    }
    this.bad = 0; this.fine = (this.fine ?? 0) + 1; if (this.step >= this.top || (this.falls[this.step + 1] ?? 0) > 1) return;
    if (this.mode === 'menu') { if ((this.looks ??= 0) < 5) { this.looks++; this.measure(true).catch(() => {}); } }
    // In a match, only while nobody is fighting, and only back to what already worked.
    else if (this.fine > 3 && this.falls[this.step + 1] && (this.koId !== null || this.intro) && this.cost() < 11) { this.fine = 0; this.go(this.step + 1); }
  }

  // Draw everything once behind the loading screen, so nothing has to be built in the middle of a fight.
  // Only two fighters are made here, one of each build: the player's own and another. rest() makes the others once the menu is up.
  async warm(mine = 'volt') {
    const men = ['volt', 'titan', 'ronin', 'reaver', 'msa', 'baba']; this.cast([[0, mine], [1, men.includes(mine) ? 'ember' : 'volt']]);
    let i = 0; for (const f of this.fighters.values()) { f.reset(); f.root.position.set(i++ * 0.7 - 2.8, 0, 0); f.ghost(this.scene); f.armed = true; f.arm = 1; }
    this.set.open('volt', '#58c7ff', V3()); for (const o of this.set.all) o.visible = true; this.set.want = this.set.haloTo = this.set.wingTo = 1; this.set.halo.material.uniforms.uK.value = 1;
    for (const o of [this.marks.mine, this.marks.foe, ...this.crescents]) o.visible = true; this.vfx.warm(); this.impactT = 0.1; this.abK = 1; this.mode = 'menu';
    // On a first visit there are a hundred small graphics programs to build. Hand them all over at once and the machine builds them side by side, with the page still alive.
    await Promise.race([Promise.all([this.stage.compile(this.scene), this.passes()]), new Promise(r => setTimeout(r, 20000))]).catch(() => {});
    for (let k = 0; k < 3; k++) this.frame(0.016);
    for (const f of this.fighters.values()) f.fadeGhosts(9);
    this.abK = 0; this.vfx.clear(); this.vfx.cool(); this.set.close(); await this.measure();
  }
  // The programs of the picture's finishing touches, built alongside everything else. They're only reached from inside a pass, so a stand-in scene holds them.
  passes() {
    const S = new THREE.Scene(), g = new THREE.PlaneGeometry(1, 1), b = this.bloom, last = this.fx.fullscreenMaterial, all = [b.luminancePass?.fullscreenMaterial, b.mipmapBlurPass?.downsamplingMaterial, b.mipmapBlurPass?.upsamplingMaterial, this.full.fullscreenMaterial, this.abPass.fullscreenMaterial, ...(this.tier >= 3 ? [this.ao.fullscreenMaterial] : [])].filter(Boolean);
    for (const m of all) S.add(new THREE.Mesh(g, m)); this.r.setRenderTarget(this.comp.inputBuffer); const p = this.r.compileAsync(S, this.cam); this.r.setRenderTarget(null);
    const T = new THREE.Scene(); T.add(new THREE.Mesh(g, last)); return Promise.all([p, this.r.compileAsync(T, this.cam)]).then(() => g.dispose());
  }
  // The other fighters, one at a time while nobody is fighting, so picking one is instant.
  async rest(busy) {
    const nap = ms => new Promise(r => setTimeout(r, ms)), quiet = () => new Promise(r => globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 60));
    this.stocking = true; await nap(900);
    for (const c of Object.keys(CHARS)) {
      while (busy() || this.hold || document.hidden) { this.stocking = false; await nap(500); } this.stocking = true; await quiet();
      const [need] = this.missing([[0, c]]); if (need && ![...this.fighters.values(), ...this.parked].some(f => f.char === c)) await this.make(need[1], need[2]).catch(() => {}); await nap(80);
    }
    await nap(400); this.stocking = false; this.falls = {}; this.looks = 0; // now the device can be judged fairly
  }
  // Find the best looking level that leaves room to spare. Nobody should have to open the settings for this.
  // again: another look from the menu. Many graphics chips are still half asleep while the page loads, and read slower than they are.
  async measure(again) {
    if (!this.auto || this.noGpu) return; let n = 0; const climb = async () => { await this.ready(STEPS[this.step + 1][0]); if (!this.auto) return false; this.go(this.step + 1, false); return true; }; if (!again) for (const f of this.fighters.values()) f.root.visible = n++ < 3;
    const began = performance.now(), late = () => performance.now() - began > (again ? 500 : 2500), from = this.step, take = () => { const c = this.cost(again ? 3 : 4); (this.timed ??= []).push([this.step, c]); return c; }; let ms = take();
    // Up while there's room. The next level is tried for real, and dropped again if it's too much.
    while (ms < ROOM * 0.8 && this.step < this.top && (this.falls[this.step + 1] ?? 0) < 2 && !late()) { if (!await climb()) return; ms = take(); if (ms > ROOM) { this.go(this.step - 1, false); break; } }
    if (!again) while (ms > ROOM && this.step > 0) { this.go(this.step - (ms > ROOM * 2 ? 2 : 1) < 0 ? 0 : this.step - (ms > ROOM * 2 ? 2 : 1), false); ms = take(); if (late() && this.step < 3) break; }
    if (!again) for (const f of this.fighters.values()) f.root.visible = true; if (again || this.step !== from) this.go(this.step);
  }

  // Put one of the loose drones somewhere for this frame.
  fly(i, p, yaw, color, k = 1) { const d = this.drones[i % 3]; d.userData.keep = 2; d.position.copy(p); d.rotation.set(0, yaw, 0); d.scale.setScalar(Math.max(0.01, k)); d.ring.rotation.y = this.time * 9; if (d.userData.c !== color) { d.userData.c = color; for (const m of d.userData.lit) m.emissive.set(color); } return d; }
  spin(i, p, yaw, color, k = 1) { const w = this.wheels[i % 3]; w.userData.keep = 2; w.visible = true; w.position.copy(p); w.rotation.set(Math.PI / 2 - 0.25, 0, -yaw, 'YXZ'); w.scale.setScalar(Math.max(0.01, k)); w.spin.rotation.z = this.time * 26; w.mat.emissive.set(color); }
  // Somebody in somebody else's hands: placed where the throw has them right now, tipped as far as it has tipped them.
  carried(f, o) {
    const h = [...this.rows.values()].find(r => String(r.id) === o.mv), a = h && this.fighters.get(h.id); if (!a || !MOVES[h.mv]?.grab) return;
    const [g, r, y, tilt] = carry(a.char, h.t), w = h.yaw + g, yaw = w + Math.PI, s = 0.95 * Math.sin(tilt); f.root.rotation.order = 'YXZ'; f.root.rotation.set(tilt, yaw, 0);
    f.root.position.set(h.x + Math.sin(w) * r - Math.sin(yaw) * s, y - 0.95 * Math.cos(tilt), h.z + Math.cos(w) * r - Math.cos(yaw) * s); f.lp.copy(f.root.position);
  }
  // The strain and the magic of a throw, up to the moment they land.
  grapple(f, id) {
    const x = this.vfx, c = f.color, k = f.char, mv = k + 'G', at = MOVES[mv].at * 1000, ok = () => this.fighters.get(id) === f && !this.cine && !this.paused && this.rows.get(id)?.mv === mv;
    f.glow = 2.5; soon(() => { if (!this.cine) f.glow = 1; }, at); soon(() => { if (ok()) { sfx('swing'); sfx('grunt'); } }, 440);
    for (let t = 440; t < at; t += 50) soon(() => { if (!ok()) return; const p = f.at('hand_r'), q = f.at('hand_l'); if (k === 'volt') x.bolt(p, q, c, 0.02, 0.1, 0.25); else if (k === 'ember') x.fire(p, 5, 0.08, 1); else if (k === 'frost') x.shards(p, c, 4, 1.4); else if (k === 'shade' || k === 'reaver' || k === 'hex') x.smoke(p, c, 2, 0.12); else if (k === 'ronin' || k === 'baba') x.emit({ x: p.x, y: p.y, z: p.z, vx: Math.random() - 0.5, vy: Math.random(), vz: Math.random() - 0.5, c: k === 'baba' ? '#ffb347' : '#d81f35', s: 0.05, life: 0.9, k: 1.4, g: 0.6 }); x.emit({ x: p.x, y: p.y, z: p.z, c, s: 0.12, life: 0.25, k: 2.4 }); }, t);
    if (k === 'volt' || k === 'baba') for (let t = 600; t < at; t += 170) soon(() => { if (ok()) { sfx('whoosh'); x.ring(f.root.position.clone().setY(0.03), c, 2.2, 0.3); } }, t);
  }
  // Is this person part of my fight? One on one, everybody is. In a crowd: me, whoever I'm facing, and anyone coming for me.
  hears(id) {
    const me = this.rows.get(this.me); if (!me || me.st === 'ko' || id === this.me || this.alive().length <= 2) return true;
    const o = this.rows.get(id); return id === me.foe || id === this.foeId || (o?.foe === this.me && Math.hypot(o.x - me.x, o.z - me.z) < 4);
  }
  loud(e) {
    const at = INVOLVED[e[0]]; if (at) return at.some(i => this.hears(e[i])) ? 1 : 0.28;
    const me = this.rows.get(this.me); return !me || me.st === 'ko' || typeof e[1] !== 'number' || typeof e[2] !== 'number' || Math.hypot(e[1] - me.x, e[2] - me.z) < 4 ? 1 : 0.35;
  }
  // A heavy attack: power gathers in the limb that's about to land, then goes off.
  heavy(f, id, mv) {
    const x = this.vfx, c = f.color, k = f.char, foot = mv.endsWith('K'), m = MOVES[mv], limb = LIMB[mv] ?? 'hand_r', ok = () => this.fighters.get(id) === f && !this.cine && !this.paused && this.rows.get(id)?.mv === mv, P = () => mv.endsWith('X') ? f.edge('r')[1] : f.at(limb);
    f.glow = 3; sfx('charge'); soon(() => { if (!this.cine) f.glow = 1; }, 620);
    for (let i = 0; i < 7; i++) soon(() => { if (!ok()) return; const p = P(); if (k === 'volt') x.bolt(p, p.clone().add(V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)), c, 0.014, 0.1, 0.2); else if (k === 'ember') x.fire(p, 5, 0.07, 0.9); else if (k === 'frost') x.shards(p, c, 4, 1.2); else if (k === 'shade' || k === 'hex' || k === 'reaver') x.smoke(p, c, 2, 0.1); for (let j = 0; j < 3; j++) { const g = Math.random() * 6.28; x.emit({ x: p.x + Math.cos(g) * 0.5, y: p.y + (Math.random() - 0.5) * 0.7, z: p.z + Math.sin(g) * 0.5, vx: -Math.cos(g) * 2.6, vz: -Math.sin(g) * 2.6, c, s: 0.06, life: 0.18, k: 3 }); } }, i * 45);
    soon(() => {
      if (!ok()) return; const g = f.root.rotation.y, fwd = V3(Math.sin(g), 0, Math.cos(g)), side = V3(Math.cos(g), 0, -Math.sin(g)), p = P(), floor = f.root.position.clone().addScaledVector(fwd, 0.7).setY(0.03), D = this.stage.look.dust;
      sfx('swing'); this.shake(0.1); x.light(p, c, 40, 0.25); x.ring(floor, c, 1.6, 0.3); x.smoke(floor.clone().setY(0.12), D, 5, 0.4);
      if (k === 'volt') { sfx('zap'); if (foot) x.bolt(V3(p.x, 16, p.z), floor, c, 0.05, 0.2, 0.6); for (let i = 0; i < 3; i++) x.bolt(f.at('spine_03'), p.clone().addScaledVector(fwd, 0.6), c, 0.035, 0.18, 0.3); }
      else if (k === 'ember') { sfx('fire'); if (foot) for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; x.fire(f.root.position.clone().add(V3(Math.cos(a) * 1.1, 1.2, Math.sin(a) * 1.1)), 4, 0.1, 0.8); } else x.fire(p.clone().addScaledVector(fwd, 0.35), 30, 0.25, 1.6); }
      else if (k === 'shade') { sfx('slash'); f.ghost(this.scene, 1); for (const n of [1, -1]) x.slash(p.clone().addScaledVector(fwd, 0.3), side.clone().multiplyScalar(n).setY(foot ? 2 : 0.7).normalize(), 2.6, c, 0.3, 0.05); }
      else if (k === 'titan') { sfx('boom'); this.shake(0.25); x.cracks(floor.clone().setY(0), c, 2.6, 2); x.debris(floor, 9, 0.8); }
      else if (k === 'frost') { sfx('ice'); x.ice(floor.clone().setY(0), foot ? 0.8 : 1.15, 0.8); x.shards(p, c, 18, 4); }
      else if (k === 'ronin') { sfx('slash'); x.slash(p, foot ? fwd : side, 2.8, c, 0.25, 0.06); for (let i = 0; i < 14; i++) x.emit({ x: p.x, y: p.y, z: p.z, vx: fwd.x * 2 + Math.random() - 0.5, vy: Math.random(), vz: fwd.z * 2 + Math.random() - 0.5, c: '#d81f35', s: 0.045, life: 1.1, k: 1.3, g: 0.6 }); }
      else if (k === 'reaver') { sfx('chain'); x.debris(floor, 5, 0.5); x.slash(p, V3(side.x, -0.5, side.z).normalize(), 2, c, 0.25, 0.06); }
      else if (k === 'hex') { sfx('dead'); for (const n of [-0.18, 0, 0.18]) x.slash(p.clone().addScaledVector(side, n * 1.4).addScaledVector(fwd, 0.2), V3(side.x * 0.35, -1, side.z * 0.35).normalize(), 1.9, c, 0.35, 0.03); }
      else if (k === 'doll') { sfx('creak'); sfx('whoosh'); x.slash(p, foot ? V3(0, 1, 0) : side, 2.4, c, 0.3, 0.04); x.shards(p, '#efe2cd', 10, 3); f.ghost(this.scene, 0.8); }
      else if (k === 'baba') { sfx('gong'); x.ring(p, '#ffb347', 1.5, 0.35, false); x.ring(p, c, 0.9, 0.3, false); for (let i = 0; i < 12; i++) x.emit({ x: p.x, y: p.y, z: p.z, vx: fwd.x * 2 + Math.random() * 2 - 1, vy: Math.random() * 1.4, vz: fwd.z * 2 + Math.random() * 2 - 1, c: i % 2 ? '#ff8a1c' : '#ffc23a', s: 0.045, life: 1.1, k: 1.3, g: 0.7 }); }
      else { sfx('lock'); if (foot) for (let i = 0; i < 12; i++) x.emit({ x: p.x, y: p.y, z: p.z, vx: -fwd.x * 5 + Math.random() - 0.5, vy: Math.random() - 0.5, vz: -fwd.z * 5 + Math.random() - 0.5, c, s: 0.1, life: 0.3, k: 4 }); else for (const s of [0.9, 1.5]) { const at = p.clone().addScaledVector(fwd, 0.15), r = x.mesh(new THREE.RingGeometry(0.4, 0.43, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.4), transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, blending: THREE.AdditiveBlending }), 0.35, (o, t) => { o.scale.setScalar(s * (0.7 + t)); o.material.opacity = 1 - t; }); r.position.copy(at); r.rotation.y = g; r.userData.own = true; } }
    }, Math.max(60, m.at * 1000 - 45));
  }

  // The show each power puts on as it goes off.
  empower(f, char) {
    const x = this.vfx, c = f.color, at = f.root.position.clone().setY(0.03), later = (ms, fn) => soon(() => { if (!this.cine && !this.paused && this.fighters.get(f.id ?? -1) !== null && f.root.parent) fn(); }, ms);
    x.ring(at, c, 1.9, 0.4); x.light(at.clone().setY(1), c, 35, 0.25);
    if (char === 'volt') { x.bolt(V3(at.x + 0.6, 16, at.z - 1), f.at('hand_r'), c, 0.06, 0.2, 0.7); let was = f.at('spine_03'); for (let i = 1; i < 6; i++) later(i * 55, () => { f.ghost(this.scene, 0.7); const p = f.at('spine_03'); x.bolt(was, p, c, 0.05, 0.25, 0.35); x.bolt(p, V3(p.x + Math.sin(i * 2) * 0.8, 0.03, p.z + Math.cos(i * 2) * 0.8), c, 0.025, 0.2, 0.3); was = p; }); }
    else if (char === 'ember') for (let i = 0; i < 6; i++) later(i * 45, () => { x.fire(f.at('hand_r'), 5, 0.1, 1); x.fire(f.at('hand_l'), 3, 0.08, 0.8); const g = i * 1.047; x.fire(V3(at.x + Math.cos(g) * 0.7, 0.1, at.z + Math.sin(g) * 0.7), 4, 0.12, 1); });
    else if (char === 'shade') { f.ghost(this.scene, 1.1); x.slash(at.clone().setY(1.1), V3(0, 1, 0), 3.4, c, 0.3, 0.05); }
    else if (char === 'frost') { for (let i = 0; i < 5; i++) later(i * 40, () => { for (const n of ['hand_l', 'hand_r']) x.smoke(f.at(n), '#bfe9ff', 2, 0.08); }); later(235, () => { const g = f.root.rotation.y; x.ice(V3(at.x + Math.sin(g) * 0.75, 0, at.z + Math.cos(g) * 0.75), 0.5, 0.7); x.ring(at, c, 2.2, 0.35); this.shake(0.1); }); }
    else if (char === 'reaver') { sfx('chain'); for (let i = 0; i < 8; i++) later(i * 22, () => { const h = f.at('hand_r'), g = i * 0.95; x.links(h, V3(h.x + Math.cos(g) * 0.6, h.y + 0.12, h.z + Math.sin(g) * 0.6), 0); x.emit({ x: h.x + Math.cos(g) * 0.6, y: h.y + 0.12, z: h.z + Math.sin(g) * 0.6, c, s: 0.1, life: 0.25, k: 3 }); }); later(200, () => { x.light(f.at('hand_r'), c, 35, 0.2); this.kick = Math.max(this.kick ?? 0, 0.5); }); }
    else if (char === 'doll') { sfx('creak'); for (let i = 1; i < 11; i++) later(i * 45, () => { const p = f.root.position; f.ghost(this.scene, 0.5); if (i % 2) sfx('creak'); x.smoke(V3(p.x, 0.12, p.z), this.stage.look.dust, 3, 0.35); for (const n of ['hand_l', 'hand_r']) { const h = f.at(n); x.emit({ x: h.x, y: 0.06, z: h.z, vy: 0.8, c: '#ff2a3a', s: 0.07, life: 0.3, k: 3 }); } const h = f.at('Head'); x.emit({ x: h.x, y: h.y, z: h.z, c: '#ff1226', s: 0.1, life: 0.35, k: 3 }); }); later(200, () => { this.kick = Math.max(this.kick ?? 0, 0.6); }); }
    else if (char === 'baba') { for (let i = 0; i < 26; i++) later(i * 16, () => { const g = i * 0.55, k = 1 - i / 34, p = f.root.position; for (let j = 0; j < 3; j++) { const a = g + j * 2.094, r = (2.6 - j * 0.3) * k + 0.4; this.spin(j, V3(p.x + Math.cos(a) * r * 0.55, 0.6 + j * 0.5, p.z + Math.sin(a) * r * 0.55), a, c, 0.55 + i * 0.012); x.emit({ x: p.x + Math.cos(a) * r, y: 0.15 + j * 0.55, z: p.z + Math.sin(a) * r, vx: -Math.sin(a) * 6 - Math.cos(a) * 4, vy: 0.6, vz: Math.cos(a) * 6 - Math.sin(a) * 4, c: j ? c : '#ffb347', s: 0.09, life: 0.32, k: 3 }); } }); sfx('hum'); for (const w of [0, 130, 260]) later(w, () => sfx('whoosh')); later(420, () => { x.light(f.at('spine_03'), c, 60, 0.25); }); }
    else if (char === 'msa') { const h = f.at('Head'), g = f.root.rotation.y; h.x += Math.sin(g) * 0.16; h.z += Math.cos(g) * 0.16; h.y += 0.06; sfx('lock'); x.flashAt(h, c, 0.4, 0.2); for (let i = 0; i < 5; i++) later(i * 40, () => { const p = f.drone.getWorldPosition(V3()); x.ring(p, c, 0.7, 0.2, false); x.emit({ x: p.x, y: p.y, z: p.z, c, s: 0.3, life: 0.12, k: 2 }); }); later(190, () => { f.away = 0.9; x.light(f.at('spine_03'), c, 30, 0.2); this.kick = Math.max(this.kick ?? 0, 0.5); }); }
    else if (char === 'hex') { sfx('wail'); f.glow = 6; x.smoke(at.clone().setY(1), '#1a0510', 14, 0.6); for (let i = 0; i < 9; i++) later(i * 40, () => { for (const n of ['hand_l', 'hand_r']) { const h = f.at(n); x.smoke(h, c, 1, 0.05); x.emit({ x: h.x, y: h.y, z: h.z, vy: 1, c, s: 0.08, life: 0.3, k: 3 }); } }); }
    else if (char === 'ronin') later(205, () => { const g = f.root.rotation.y, p = f.at('spine_03').add(V3(Math.sin(g) * 0.7, 0, Math.cos(g) * 0.7)); x.slash(p, V3(Math.cos(g), 0.12, -Math.sin(g)).normalize(), 3, c, 0.22, 0.06); x.light(p, c, 45, 0.2); this.kick = Math.max(this.kick ?? 0, 0.6); });
    else for (let i = 0; i < 4; i++) later(i * 90, () => { const g = i * 1.6; x.debris(V3(at.x + Math.cos(g) * 0.8, 0, at.z + Math.sin(g) * 0.8), 2, 0.5); x.ring(at, c, 1.2 + i * 0.4, 0.3); });
  }

  // Head-and-shoulders pictures of every fighter for the menus, taken with the real models.
  portraits() {
    const out = {}, S = this.scene, bg = S.background, _ = (this.con.contrast = 0.06, this.sat.saturation = 0.08, this.impactT = 0), cam = this.cam, W = 300, H = 380;
    this.r.setPixelRatio(1); this.comp.setSize(W, H, false); this.stage.dim = 1;
    for (const c of Object.keys(CHARS)) {
      this.cast([[0, c]]); const f = this.fighters.get(0); f.reset(); f.root.position.set(0, 0, 0); f.root.rotation.y = -0.35; f.play('guard', { fade: 0 }); f.glow = 1.2; f.update(0.2, 0.2);
      const hidden = S.children.filter(o => o !== f.root && o.visible && !o.isLight); hidden.forEach(o => { o.visible = false; });
      S.background = new THREE.Color(f.color).multiplyScalar(0.1);
      const y = f.at('Head').y; cam.position.set(0.12, y + 0.02, 2.5); cam.lookAt(0.02, y - 0.13, 0); cam.fov = 25; cam.aspect = W / H; cam.updateProjectionMatrix();
      this.stage.aim(0, V3(0, 0, 0)); this.comp.render(0.016); out[c] = this.canvas.toDataURL('image/webp', 0.88);
      hidden.forEach(o => { o.visible = true; });
    }
    S.background = bg; this.key = ''; this.frame1 = true; return out;
  }

  // Who stands on the roof. list: [[id, char], ...]
  // later: ids whose fighter is still being made; they step in when they're ready.
  cast(list, later = []) {
    if (list.length < 7) for (const [, c] of list) fetchVoice(c);
    const colors = palette(list);
    const want = new Map(list.map(([id, c]) => [id, c]));
    for (const [id, f] of this.fighters) if (want.get(id) !== f.char || colors.get(id) !== f.color) { f.park(); this.parked.push(f); this.fighters.delete(id); }
    for (const [id, c] of want) if (!this.fighters.has(id) && !later.includes(id)) { const i = this.parked.findIndex(f => f.char === c && f.color === colors.get(id)), f = i < 0 ? new Fighter(c, colors.get(id)) : this.parked.splice(i, 1)[0]; f.vid = id; this.scene.add(f.root); this.fighters.set(id, f); }
  }

  // Those of a line-up nobody has made yet.
  missing(list) { const colors = palette(list), all = [...this.fighters.values(), ...this.parked]; return list.filter(([id, c]) => !all.some(f => f.char === c && f.color === colors.get(id))).map(([id, c]) => [id, c, colors.get(id)]); }
  // Makes a fighter in the background, graphics programs and all, and parks them until they're called.
  make(c, color) {
    const k = c + color; if (this.making.has(k)) return this.making.get(k);
    const job = (async () => { await new Promise(r => setTimeout(r, 16)); const f = new Fighter(c, color); await Promise.race([this.stage.compile(f.root), new Promise(r => setTimeout(r, 6000))]).catch(() => {}); this.parked.push(f); })().finally(() => this.making.delete(k));
    this.making.set(k, job); return job;
  }

  startRound(m, delay) {
    this.intro = null; this.entry = null; for (const id of [...this.guests.keys()]) this.leave(id);
    if (m.map) this.stage.use(m.map); this.delay = this.base0 = delay; this.lag = delay > 30 ? 110 : 20; this.late = 0; this.asked = null; this.outroS = null; this.stage.dimTo = 1; this.buf = []; this.offset = null; this.endCine(); this.vfx.clear(); this.cast(m.who); this.teams = new Map(m.who.map(w => [w[0], w[2]])); this.koId = null; this.winId = null; this.foeId = null; this.foeT = 0;
    for (const f of this.fighters.values()) { f.reset(); f.name = ''; f.bare = this.unarmed; f.low = false; } this.quietTill = 0;
    this.rows = new Map(m.s.f.map(r => [r[0], row(r)])); this.shots = []; this.snap = m.s; this.mode = 'fight'; const my0 = this.rows.get(this.me); this.raw = my0 && { ...my0 };
    this.ahead = delay > 30 && my0 ? new Ahead(m.who, this.me, { weapons: !this.unarmed, slick: m.map === 'lake' }) : null; this.off = { x: 0, y: 0, z: 0, yaw: 0 }; this.own = this.struck = this.shown = null; this.led = false; this.early = []; this.introT = -1; this.shotSeen = new Map();
    const c = this.centre(); const my = this.rows.get(this.me); this.yaw = this.wantYaw() ?? (my ? Math.atan2(-my.x, -my.z) - Math.PI / 2 : 0.6); this.frame1 = true; this.cl.copy(c);
  }
  // Online: the server's word on this player's own fighter. See shared/ahead.js.
  hear(m) { this.own = m; }
  push(k, s) { this.correct(k, s); const now = performance.now(), off = now - k; this.offset = this.offset === null ? off : off < this.offset || off - this.offset > 250 ? off : this.offset + Math.min(0.4, (off - this.offset) * 0.02); this.buf.push({ k, s });
    // Online: stay only as far behind as this connection's hiccups need.
    if (this.base0 > 30) { this.late = Math.max(off - this.offset, this.late * 0.992); this.delay += (Math.max(40, Math.min(110, 38 + this.late * 1.1)) - this.delay) * 0.03; } }

  correct(k, s) {
    const A = this.ahead, y = this.own; this.own = null; if (!A || !y) return; const r = s.f.find(q => q[0] === this.me);
    // Hit, thrown or in a cutscene: carry on until the blow is seen on this screen too, then let the server lead.
    if (y.off || !r || !mine({ st: r[7], mv: r[8] })) { this.struck ??= k; return; }
    const d = A.hear(y, s.f); if (d) { const o = this.off; o.x += d[0]; o.y += d[1]; o.z += d[2]; o.yaw = wrap(o.yaw + d[3]); }
  }
  // Puts this player's own fighter where their presses have already taken it, instead of where the server last saw it.
  lead(dt, t) {
    const A = this.ahead, o = this.rows.get(this.me), raw = this.raw, f = this.fighters.get(this.me); if (!A?.f || !o || !raw || !f) return; Object.assign(o, raw);
    if (this.live && !this.intro) A.run(dt); for (const e of A.news.splice(0)) { this.early.push([e[0], this.time]); this.show(e, true); }
    if (this.struck !== null && t >= this.struck) { A.ok = false; this.struck = null; }
    const on = A.ok && !this.cine && !this.slow && this.winId === null && raw.st !== 'ko', p = on ? A.f : raw, q = this.off, was = this.shown;
    if (on !== this.led) { this.led = on; if (was) { q.x = was.x - p.x; q.y = was.y - p.y; q.z = was.z - p.z; q.yaw = wrap(was.yaw - p.yaw); } }
    if (Math.hypot(q.x, q.z) > 1.8) q.x = q.y = q.z = q.yaw = 0; const k = Math.exp(-dt * 11); q.x *= k; q.y *= k; q.z *= k; q.yaw *= k;
    o.x = p.x + q.x; o.y = Math.max(0, p.y + q.y); o.z = p.z + q.z; o.yaw = p.yaw + q.yaw; this.shown = { x: o.x, y: o.y, z: o.z, yaw: o.yaw }; if (!on) return;
    // A blow of ours stays on show until it has landed or missed; its sparks come from the server.
    if (raw.st === 'atk' && raw.t < (MOVES[raw.mv]?.at ?? 0) + 0.1 || p.st === 'atk' && (f.pre || raw.seq === p.seq)) return;
    o.st = p.st; o.mv = p.mv; o.t = p.t; o.seq = p.seq; o.mx = p.mx; o.mz = p.mz;
  }

  // A little of each fighter's own power goes into their emotes.
  flair(id, v) {
    const f = this.fighters.get(id); if (!f) return; const x = this.vfx, c = f.color, still = this.tier === 0 ? 2 : 1;
    const tick = n => { if (n <= 0 || this.fighters.get(id) !== f || this.cine || this.outroS || this.paused) return; const h = f.at(n % 2 && v !== 'come' ? 'hand_l' : 'hand_r'), p = f.root.position;
      if (f.char === 'volt') x.bolt(h, h.clone().add(V3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5)), c, 0.01, 0.12, 0.1); else if (f.char === 'ember') x.fire(h, 3, 0.05, 0.7); else if (f.char === 'frost') x.shards(h, c, 3, 1.1);
      else if (f.char === 'shade' || f.char === 'reaver') x.smoke(V3(p.x + (Math.random() - 0.5) * 0.7, 0.15, p.z + (Math.random() - 0.5) * 0.7), c, 2, 0.25); else if (f.char === 'titan') { if (n % 4 === 0) { x.ring(V3(p.x, 0.03, p.z), c, 1.1, 0.35); x.debris(V3(p.x, 0, p.z), 1, 0.3); } }
      else for (let i = 0; i < 2; i++) x.emit({ x: p.x + (Math.random() - 0.5) * 1.1, y: 0.2 + Math.random() * 1.6, z: p.z + (Math.random() - 0.5) * 1.1, vx: 0.3, vy: f.char === 'hex' ? 0.9 : -0.4, c, s: 0.04, life: 0.9, k: 2, drag: 0.4 });
      setTimeout(() => tick(n - 1), 90 * still); };
    x.ring(V3(f.root.position.x, 0.03, f.root.position.z), c, 1.3, 0.45); tick(v === 'bow' ? 8 : 15);
  }
  // Laughing or crying: the body shakes and something of their own goes into the air.
  mood(f, kind, secs) {
    const x = this.vfx, c = f.color, laugh = kind === 'laugh'; if (laugh) f.mirth = secs; else f.sob = secs;
    // What's around them joins in.
    const near = laugh ? { volt: ['zap', 'thunder'], ember: ['fire', 'fire'], shade: ['blink', 'whoosh'], titan: ['crack', 'heavy'], frost: ['ice', 'ice'], ronin: ['slash', 'draw'], reaver: ['clang', 'crack'], hex: ['wail', 'roar'], msa: ['charge', 'zap'], baba: ['gong', 'hum'], doll: ['musicbox', 'creak'] }[f.char] : { volt: ['fizzle'], ember: ['fizzle'], titan: ['crack'], frost: ['ice'], ronin: ['draw'], reaver: ['clang'], hex: ['wail'], msa: ['off'], baba: ['hum'], doll: ['musicslow'], shade: ['whoosh'] }[f.char];
    if (near && this.mode !== 'menu') near.forEach((n, i) => sfx(n, 0.1 + i * secs * 0.5, laugh ? 0.7 : 0.5));
    const until = performance.now() + secs * 1000, R = Math.random, home = f.root.parent, tick = () => {
      if (performance.now() > until || f.root.parent !== home || !f.root.visible) return; const h = f.at('Head'), p = f.root.position, k = f.char, y = f.root.rotation.y, fx = Math.sin(y), fz = Math.cos(y);
      if (laugh) {
        if (k === 'volt') x.bolt(h.clone().add(V3(R() - 0.5, R() * 0.5, R() - 0.5).multiplyScalar(0.7)), h.clone().add(V3(R() - 0.5, R() * 0.7, R() - 0.5).multiplyScalar(1.2)), c, 0.012, 0.12, 0.15);
        else if (k === 'ember') x.fire(V3(h.x + fx * 0.2, h.y - 0.02, h.z + fz * 0.2), 3, 0.04, 0.6);
        else if (k === 'frost') x.smoke(V3(h.x + fx * 0.22, h.y - 0.03, h.z + fz * 0.22), '#dff3ff', 1, 0.03);
        else if (k === 'titan') x.debris(V3(p.x + R() - 0.5, 0, p.z + R() - 0.5), 1, 0.25);
        else if (k === 'shade' || k === 'reaver') x.smoke(V3(p.x + (R() - 0.5) * 1.2, 0.15 + R(), p.z + (R() - 0.5) * 1.2), k === 'reaver' ? '#56601a' : '#241238', 2, 0.2);
        else if (k === 'hex') { x.smoke(V3(h.x, h.y + 0.1, h.z), '#22060f', 2, 0.15); x.emit({ x: h.x + (R() - 0.5) * 1.4, y: h.y + (R() - 0.7), z: h.z + (R() - 0.5) * 1.4, vy: 1.6, c, s: 0.07, life: 0.5, k: 3.4 }); }
        else if (k === 'doll') { x.emit({ x: h.x + (R() - 0.5), y: h.y + 0.6, z: h.z + (R() - 0.5), vy: -0.7, c: R() < 0.5 ? '#ff2a3a' : c, s: 0.045, life: 0.8, k: 2.4 }); }
        else for (let i = 0; i < 2; i++) x.emit({ x: h.x + (R() - 0.5), y: h.y + R() * 0.5, z: h.z + (R() - 0.5), vy: 0.6, c: k === 'baba' ? '#ffb347' : k === 'ronin' ? '#d81f35' : c, s: 0.045, life: 0.9, k: 2 });
      } else {
        // Tears, or whatever they have instead.
        const eye = { hex: '#1a0208', reaver: '#6b7a1e', doll: '#ff2a3a', titan: '#b9a88c', ember: '#ffb070', msa: '#ffc23a', volt: '#8fdcff' }[k] ?? '#cfe8ff';
        for (const s of [-1, 1]) x.emit({ x: h.x + fx * 0.13 + fz * s * 0.035, y: h.y + 0.05, z: h.z + fz * 0.13 - fx * s * 0.035, vx: fx * 0.15, vz: fz * 0.15, vy: 0, c: eye, s: 0.022, life: 0.6, k: 1.8, g: 4.5 });
      }
      setTimeout(tick, laugh ? 70 : 130);
    }; tick();
  }
  impact() { if (!this.calm) this.impactT = 0.07; }
  shake(k) { if (!this.calm) this.shakeK = Math.max(this.shakeK, k); }
  white(k) { this.whiteK = Math.max(this.whiteK, this.calm ? k * 0.3 : k); }

  advance(now) {
    const t = now - (this.offset ?? 0) - this.delay;
    let a = this.base;
    while (this.buf.length && this.buf[0].k <= t) { a = this.base = this.buf.shift(); this.apply(a.s, t - a.k < 400); }
    const b = this.buf[0];
    if (!a || !b) return;
    const k = Math.max(0, Math.min(1, (t - a.k) / (b.k - a.k)));
    for (let i = 0; i < b.s.f.length; i++) {
      const p = a.s.f[i], q = b.s.f[i], o = this.rows.get(q[0]);
      if (!p || !o || p[0] !== q[0] || Math.hypot(p[1] - q[1], p[3] - q[3]) > 1.6) continue; const w = this.ahead && q[0] === this.me ? this.raw : o;
      for (const [n, j] of [['x', 1], ['y', 2], ['z', 3]]) w[n] = p[j] + (q[j] - p[j]) * k;
      w.yaw = p[4] + wrap(q[4] - p[4]) * k;
    }
    this.shots = b.s.s.map(q => { const p = a.s.s.find(e => e[0] === q[0]); return p ? [q[0], p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k, q[3], q[4]] : q; });
  }
  apply(s, loud) {
    this.snap = s; for (const r of s.f) this.rows.set(r[0], row(r)); const mineNow = this.rows.get(this.me); this.raw = mineNow && { ...mineNow };
    // How long the rules took to answer the last press, so the next one can be paced to match.
    if (this.asked) { const o = this.rows.get(this.me), dt = performance.now() - this.asked.t; if (o?.st === 'atk' && o.mv === this.asked.mv && o.seq !== this.asked.seq) { this.lag += (Math.min(250, Math.max(0, dt - o.t * 1000)) - this.lag) * 0.35; this.asked = null; } else if (dt > 500) this.asked = null; } this.shots = s.s; this.slow = s.w;
    for (const e of s.e) this.event(e, loud);
    // One on one everybody watches it. In a group only the two who are in it do.
    const own = s.c || s.d?.find(d => d[0] === this.me || d[1] === this.me); this.away = (s.d ?? []).filter(d => d !== own);
    // Their moment: nobody else in the arena is heard until it's over.
    if (own && !this.cine) { hush(); const [a, v, k] = own, r = this.rows.get(a); for (const id of [a, v]) { const f = this.fighters.get(id), o = this.rows.get(id); f.root.position.set(o.x, 0, o.z); } this.cine = new Cine(this, this.fighters.get(a), this.fighters.get(v), k, r.yaw); for (const [id, f] of this.fighters) f.root.visible = id === a || id === v; this.ui.cine?.(a, k); }
    if (own) this.cineT = own[3]; else if (this.cine) this.endCine();
  }
  // Two people fighting talk to each other: a taunt after a good hit, and defiance from somebody nearly beaten. Never two at once.
  banter(a, b, dmg) {
    const A = this.fighters.get(a), B = this.fighters.get(b), now = this.time; if (!A || !B || a === b || this.cine || now < (this.quietTill ?? 0) || !this.hears(a) || !this.hears(b)) return;
    const o = this.rows.get(b), low = o && o.hp > 0 && o.hp < CHARS[B.char].hp * 0.3 && !B.low; if (!low && (dmg < 12 || Math.random() > 0.2)) return;
    const [id, f, k] = low ? [b, B, 'b'] : [a, A, 't']; if (low) B.low = true; this.quietTill = now + lineLength(f.char, k) + (low ? 9 : 16);
    soon(() => { const r = this.rows.get(id); if (this.fighters.get(id) !== f || this.cine || this.outroS || this.koId !== null || !r || r.st === 'ko') return; if (speak(id, f.char, k, 0.95)) this.ui.line?.(LINES[f.char][k], f.color, lineLength(f.char, k) * 1000 + 400); }, low ? 750 : 450);
  }
  // What comes out of their mouths. Hits hurt, big hits hurt more, and not every jab gets a shout.
  cry(e) {
    const F = id => this.fighters.get(id), t = e[0], say = (id, kind, vol, wait) => { const f = this.fighters.get(id); if (f && this.hears(id)) voice(id, f.char, kind, vol, wait); }, R = Math.random();
    if (t === 'hit') { const dmg = e[9] ?? 5; this.banter(e[5], e[6], dmg); if (dmg >= 12 || (e[4] && dmg >= 9)) say(e[6], 'big', 1, 0.03); else if (e[4] || R < 0.7) say(e[6], 'hurt', 0.75 + dmg * 0.03, 0.02); }
    else if (t === 'ko') {
      say(e[1], 'ko', 1, 0.05); const w = F(e[2]), more = this.alive().filter(r => r.id !== e[1]).length > 1; if (!w || !this.hears(e[2])) return;
      // Somebody left to fight: a laugh. Nobody left: the round is theirs, and they say so.
      soon(() => { if (this.fighters.get(e[2]) !== w || this.outroS || this.mode !== 'fight') return; if (more) this.mood(w, 'laugh', lineLength(w.char, 'l')); if (speak(e[2], w.char, more ? 'l' : 'r') && !more) this.ui.line?.(LINES[w.char].r, w.color, lineLength(w.char, 'r') * 1000 + 700); }, this.cine ? 1500 : 1100);
    }
    else if (t === 'wall') say(e[4], 'big', 1, 0.03);
    else if (t === 'power') { const f = F(e[1]); if (f && this.hears(e[1])) { f.quiet = (f.quiet ?? 1) - 1; if (f.quiet > 0 || !speak(e[1], f.char, `p${f.said = (f.said ?? 0) ^ 1}`)) say(e[1], 'att', 1.3); else f.quiet = 4 + (Math.random() * 3 | 0); } }
    else if (t === 'swing' && MOVES[e[2]]?.hv) say(e[1], 'att', 1.3, 0.22);
    else if (t === 'swing' && e[2] !== 'ult' && (e[2] === 'l3' || /^(h|h2|fk|bk|bp|slam|throw|air)$/.test(e[2])) && R < 0.6) say(e[1], 'att', 0.8);
    else if (t === 'thud') { let id = null, near = 1.2; for (const [i, o] of this.rows) { const d = Math.hypot(o.x - e[1], o.z - e[2]); if (d < near && i !== this.koId) { near = d; id = i; } } if (id !== null) say(id, 'hurt', 0.8, 0.02); }
  }
  // A button went down. held: everything down. fresh: just pressed. x, z: the way they're pushing, in the arena.
  press(held, fresh, x, z) {
    const o = this.rows.get(this.me), f = this.fighters.get(this.me);
    if (this.mode !== 'fight' || this.paused || this.cine || this.outroS || this.intro || this.winId !== null || this.slow || !o || !f || f.rag || f.pre || f.posing || !['idle', 'block', 'duck'].includes(o.st)) return;
    const q = this.rows.get(o.foe), yaw = q ? Math.atan2(q.x - o.x, q.z - o.z) : o.yaw, mv = pick({ char: f.char, meter: o.meter, cd: o.cd, arm: o.arm === 1 }, held, fresh, x * Math.sin(yaw) + z * Math.cos(yaw)); if (!mv) return;
    this.asked = { mv, t: performance.now(), seq: (this.raw ?? o).seq }; f.lead(mv, Math.min(0.12, this.lag / 1000)); if (!CHARS[mv] && mv !== 'ult') { this.whooshed = this.time; sfx(MOVES[mv].w === 'titan' ? 'swing' : 'whoosh', MOVES[mv].w === 'titan' ? 0.1 : 0); }
  }
  endCine() { if (!this.cine) return; this.ui.line?.(''); this.cine.end(); this.cine = null; for (const f of this.fighters.values()) { f.root.visible = true; f.seq = -1; f.fade = f.fadeTo = 0; } this.yaw = this.wantYaw() ?? this.yaw; this.frame1 = true; this.ui.cine?.(null); }

  event(e, loud) {
    // Our own jump or roll was heard the moment it was pressed.
    if ((e[0] === 'jump' || e[0] === 'dodge') && e[1] === this.me && this.ahead) { this.early = this.early.filter(x => this.time - x[1] < 1.2); const i = this.early.findIndex(x => x[0] === e[0]); if (i >= 0) { this.early.splice(i, 1); return; } }
    near = this.loud(e); try { this.show(e, loud); } finally { near = 1; } }
  show(e, loud) {
    const x = this.vfx, F = id => this.fighters.get(id), C = id => F(id)?.color ?? '#fff', [t] = e;
    if (t === 'cineEnd' && this.cine?.a === F(e[1])) this.endCine(); else if (t === 'cineEnd' && loud && !this.cine) this.blast(e[1], e[2]);
    this.ui.event?.(e);
    if (t === 'ko' && this.cine?.a === F(e[2])) this.endCine(); // an ultimate that finishes someone
    if (!loud || this.cine) return;
    if (t === 'hit') this.lastHit = [e[6], e[8], e[2] - (this.rows.get(e[6])?.y ?? 0)];
    if (t === 'hit' || t === 'ko') this.topple(e);
    this.cry(e);
    if (t === 'hit') { for (const id of [e[5], e[6]]) if (F(id)) F(id).hold = e[4] ? 0.12 : 0.055; x.sweat(V3(e[1], e[2], e[3]), Math.sin(F(e[5])?.root.rotation.y ?? 0), Math.cos(F(e[5])?.root.rotation.y ?? 0), e[4] ? 16 : 7);
      const [, px, py, pz, heavy, a, v] = e, at = V3(px, py, pz), c = C(a), f = F(a), d = V3(Math.sin(f?.root.rotation.y ?? 0), 0, Math.cos(f?.root.rotation.y ?? 0)).multiplyScalar(heavy ? 5 : 2);
      x.flashAt(at, c, heavy ? 0.75 : 0.45, heavy ? 0.12 : 0.09); x.burst(at, c, heavy ? 26 : 9, heavy ? 6.5 : 4, { dx: d.x, dz: d.z, up: 1.2 }); x.light(at, c, heavy ? 28 : 12);
      if (heavy) x.smoke(at, '#cfd6e2', 3, 0.08);
      if (F(v)) { F(v).flash = heavy ? 0.5 : 0.32; const q = F(v).root.position, o = F(a)?.root.position; if (o) F(v).jolt(q.x - o.x, q.z - o.z, Math.min(11, 3.2 + (e[9] ?? 5) * 0.5), py - q.y); }
      if (heavy && !this.calm) this.kick = Math.max(this.kick ?? 0, Math.min(1, (e[9] ?? 8) / 16));
      // Caught by the spikes: locked in ice to the waist until it lets go.
      if (e[8] === 'frost' && F(v)) { const p = F(v).root.position; x.ice(V3(p.x, 0, p.z), 1.05, 0.85, 1.15); x.shards(at, c, 16, 4); F(v).flash = 0.6; sfx('ice'); }
      if (e[8] === 'reaver' && F(a)) { F(a).hooked = { v, t: 0.34 }; sfx('chain'); }
      const M = MOVES[e[8]];
      // Caught mid-swing, or hit by something big: the picture says so.
      if (e[10]) { x.ring(at, '#ffffff', 1.5, 0.3, false); x.flashAt(at, '#ffffff', 0.9, 0.12); this.impact(); }
      if (M?.hv || M?.grab) { this.impact(); if (M.grab) { sfx('thud'); sfx('heavy'); x.debris(V3(px, 0, pz), 8, 0.8); x.cracks(V3(px, 0, pz), c, 2.6, 2.5); this.shake(0.3); } this.kick = 1.1; x.ring(V3(px, 0.03, pz), c, 3, 0.45); x.ring(at, c, 1.6, 0.3, false); x.burst(at, c, 40, 9, { dx: d.x, dz: d.z }); x.smoke(at, this.stage.look.dust, 6, 0.3); this.shake(0.28); sfx('boom'); if (f?.char === 'volt') { sfx('zap'); for (let i = 0; i < 4; i++) x.bolt(at, at.clone().add(V3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)), c, 0.03, 0.2, 0.3); } else if (f?.char === 'ember') { sfx('fire'); x.fire(at, 34, 0.3, 1.8); } else if (f?.char === 'frost') { sfx('ice'); x.shards(at, c, 40, 7); } else if (f?.char === 'titan') { x.cracks(V3(px, 0, pz), c, 4, 3); x.debris(V3(px, 0, pz), 10, 1); } else if (f?.char === 'hex') sfx('wail'); }
      if (e[8] === 'hex' && F(v)) { const p = F(v).root.position; x.hands(V3(p.x, 0, p.z), 0.85, 0.95); F(v).flash = 0.5; }
      const w = MOVES[e[8]]?.w; this.shake(heavy ? 0.16 : 0.06); if (heavy) this.abK = 0.9; sfx(heavy ? 'heavy' : 'hit'); if (w) { sfx(WSFX[w], 0.01); if (w === 'ember') x.fire(at, 14, 0.12, 0.9); if (w === 'volt') for (let i = 0; i < 2; i++) x.bolt(at, at.clone().add(V3((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2)), c, 0.018, 0.14, 0.2); if (w === 'shade') x.slash(at, V3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize(), 1.5, c, 0.18, 0.02); if (w === 'titan') { x.smoke(at, this.stage.look.dust, 6, 0.2); this.shake(0.22); } } if (heavy && ['h2', 'bk', 'fk', 'slam', ...Object.keys(CHARS)].includes(e[8])) this.impact();
    } else if (t === 'block') { const at = V3(e[1], e[2], e[3]), c = C(e[4]), bf = F(e[4]); if (bf) bf.jolt(-Math.sin(bf.root.rotation.y), -Math.cos(bf.root.rotation.y), 2.6, 1.2); x.ring(at, c, 0.75, 0.22, false); x.burst(at, c, 8, 3); sfx('block'); }
    else if (t === 'parry') { const at = V3(e[1], e[2], e[3]); x.flashAt(at, '#ffffff', 2.2, 0.22); x.ring(at, '#ffffff', 1.8, 0.35, false); x.burst(at, '#ffe9b0', 40, 7); x.light(at, '#ffffff', 50); sfx('parry'); this.shake(0.12); }
    else if (t === 'gone') { const f = F(e[1]); if (f) { f.fadeTo = 1; x.smoke(f.at('spine_03'), f.color, 14); sfx('blink'); } }
    else if (t === 'draw') { const f = F(e[1]); if (f) { sfx('whoosh'); if (e[2]) soon(() => { if (this.fighters.get(e[1]) !== f || this.cine) return; const h = f.at('hand_r'); sfx('draw'); x.light(h, f.color, 18, 0.25); x.burst(h, f.color, 8, 1.8); }, 150); else sfx('thud', 0.16); } }
    else if (t === 'disarm') { const at = V3(e[2], e[3], e[4]), f = F(e[1]);
      // It spins away, lies where it falls, and flies home when its time is up.
      if (f && !f.bare) f.gear.forEach((src, i) => {
        const keep = src.userData; src.userData = {}; const m = src.clone(); src.userData = keep; const q = new THREE.Quaternion(), s = new THREE.Vector3(), p0 = f.at(`hand_${src.userData.side}`); src.getWorldQuaternion(q); src.getWorldScale(s); m.scale.copy(s); m.visible = true; m.userData = { share: true }; this.scene.add(m);
        const a = f.root.rotation.y + Math.PI + (i ? -0.8 : 0.6), vx = Math.sin(a) * 2.6, vz = Math.cos(a) * 2.6, fall = (5.5 + Math.sqrt(30 + 26 * p0.y)) / 13, flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, Math.PI / 2)), tum = new THREE.Quaternion(), ax = V3(Math.cos(a), 0.3, -Math.sin(a)).normalize(); let hit = false;
        x.live.push({ m, life: LOST, max: LOST, tick: (o, k) => { const t = k * LOST, w = Math.min(t, fall), end = Math.max(0, (t - LOST + 0.3) / 0.3); o.position.set(p0.x + vx * w, Math.max(0.05, p0.y + 5.5 * w - 6.5 * w * w), p0.z + vz * w); const l = Math.hypot(o.position.x, o.position.z); if (l > 8.6) { o.position.x *= 8.6 / l; o.position.z *= 8.6 / l; }
          if (t < fall) o.quaternion.copy(q).premultiply(tum.setFromAxisAngle(ax, t * 13)); else { o.quaternion.slerp(flat, 0.35); if (!hit) { hit = true; sfx('clang'); x.burst(o.position, '#ffe9b0', 8, 3); } }
          if (end) { o.position.lerp(f.at('spine_02'), end * end); o.quaternion.multiply(tum.setFromAxisAngle(ax, 0.4)); if (Math.random() < 0.6) x.emit({ x: o.position.x, y: o.position.y, z: o.position.z, c: f.color, s: 0.12, life: 0.3, k: 3 }); } } });
      });
 x.burst(at, '#ffe9b0', 26, 8); x.debris(at, 3, 0.7); sfx('clang'); }
    else if (t === 'break') { const at = V3(e[1], e[2], e[3]); x.burst(at, C(e[4]), 50, 6); x.ring(at, C(e[4]), 1.8, 0.35, false); sfx('break'); this.shake(0.18); }
    else if (t === 'swing') { if (MOVES[e[2]]?.hv) { if (F(e[1])) this.heavy(F(e[1]), e[1], e[2]); } else if (!CHARS[e[2]] && e[2] !== 'ult' && !(e[1] === this.me && this.time - (this.whooshed ?? -9) < 0.6)) sfx(MOVES[e[2]]?.w === 'titan' ? 'swing' : 'whoosh', MOVES[e[2]]?.w === 'titan' ? 0.12 : 0); }
    else if (t === 'power') { if (e[2] === 'volt') { sfx('zap'); } else if (e[2] === 'shade') { sfx('blink'); F(e[1]).fadeTo = 1; x.smoke(V3(e[3], 1, e[4]), C(e[1]), 16); } else if (e[2] === 'ember') sfx('fire', 0.12); else if (e[2] === 'ronin') sfx('slash', 0.2); else if (e[2] === 'reaver') sfx('whoosh', 0.18); else if (e[2] === 'hex') sfx('blink'); else if (e[2] !== 'doll') sfx('charge'); this.empower(F(e[1]), e[2]); F(e[1]).glow = 3; soon(() => { if (F(e[1]) && !this.cine) F(e[1]).glow = 1; }, 600); }
    else if (t === 'blink') { const f = F(e[1]); f.fade = 1; f.fadeTo = 0; const at = V3(e[2], 1, e[3]); x.smoke(at, f.color, 16); x.light(at, f.color, 30); soon(() => { if (this.fighters.get(e[1]) !== f || this.cine) return; sfx('slash'); for (let i = 0; i < 4; i++) x.slash(f.root.position.clone().setY(0.8 + i * 0.22).addScaledVector(V3(Math.sin(f.root.rotation.y), 0, Math.cos(f.root.rotation.y)), 0.6), V3(Math.sin(i * 2.1), Math.cos(i * 1.7), Math.cos(i * 2.6)).normalize(), 2.6, f.color, 0.26, 0.035); this.kick = Math.max(this.kick ?? 0, 0.7); }, 110); }
    else if (t === 'grab') { const p = V3(e[1], 1.35, e[2]); this.shake(0.08); sfx('block'); sfx('thud'); x.ring(p, C(e[3]), 0.9, 0.2, false); if (F(e[3])) this.grapple(F(e[3]), e[3]); }
    else if (t === 'escape') { const p = V3(e[1], 1.2, e[2]); sfx('parry'); sfx('whoosh'); x.ring(p, '#ffffff', 1.7, 0.3, false); x.flashAt(p, C(e[3]), 0.9, 0.15); x.burst(p, C(e[3]), 22, 5); this.shake(0.12); }
    else if (t === 'pop') { const at = V3(e[1], 1.25, e[2]), c = C(e[3]); x.burst(at, c, 34, 7); x.ring(at, c, 1.5, 0.3, false); x.ring(at.clone().setY(0.03), c, 2, 0.4); x.light(at, c, 45, 0.3); x.flashAt(at, c, 1, 0.15); sfx('zap'); sfx('hit'); this.shake(0.12); const f = F(e[3]); if (f) f.away = 0.35; }
    else if (t === 'hands') { const at = V3(e[1], 0, e[2]); x.hands(at, 1.1, 0.75); x.debris(at, 5, 0.5); sfx('dead'); this.shake(0.12); }
    else if (t === 'grave') { const at = V3(e[1], 0, e[2]), c = C(e[3]); x.grave(at, 1.05, 1.1); x.ring(at.clone().setY(0.03), c, 1.15, 0.24); for (let i = 0; i < 3; i++) soon(() => { if (this.mode === 'fight' && !this.cine) x.smoke(V3(at.x, 0.1, at.z), c, 4, 0.4); }, i * 90); }
    else if (t === 'boom') { const at = V3(e[1], 1.1, e[2]); x.fire(at, 34, 0.3, 1.6); x.burst(at, '#ff7a2c', 40, 7); x.light(at, '#ff7a2c', 60, 0.35); x.ring(at, '#ff7a2c', 1.8, 0.35, false); x.ring(at.clone().setY(0.03), '#ff7a2c', 3, 0.5); x.cracks(at.clone().setY(0), '#ff7a2c', 1.8, 1.4); x.debris(at, 5, 0.6); this.kick = Math.max(this.kick ?? 0, 0.8); sfx('boom'); this.shake(0.16); }
    else if (t === 'gale') { const at = V3(e[1], 0, e[2]), c = C(e[3]); for (const [r, d, w] of [[4.4, 0.5, c], [3.2, 0.36, '#ffffff'], [2.2, 0.3, '#ffb347']]) x.ring(at.clone().setY(0.03), w, r, d); x.ring(at.clone().setY(1.1), c, 3.6, 0.35); x.smoke(at.clone().setY(0.2), this.stage.look.dust, 16, 1); for (let i = 0; i < 40; i++) { const g = i * 0.157; x.emit({ x: e[1] + Math.cos(g) * 0.5, y: 0.5 + (i % 5) * 0.3, z: e[2] + Math.sin(g) * 0.5, vx: Math.cos(g) * 9 - Math.sin(g) * 4, vy: 1, vz: Math.sin(g) * 9 + Math.cos(g) * 4, c: i % 3 ? c : '#ffb347', s: 0.08, life: 0.45, k: 3.2, drag: 3 }); } x.light(at.setY(1), c, 90, 0.4); sfx('gong'); sfx('boom'); sfx('whoosh'); this.shake(0.3); this.kick = Math.max(this.kick ?? 0, 1.1); }
    else if (t === 'quake') { const at = V3(e[1], 0, e[2]), c = '#5fe39a'; x.ring(at, c, 4.2, 0.6); x.ring(at, '#ffffff', 2.8, 0.4); x.cracks(at, c, 5.5); x.debris(at, 18); x.smoke(at.clone().setY(0.2), this.stage.look.dust, 18, 1); x.light(at.setY(0.6), c, 70, 0.4); sfx('boom'); this.shake(0.35); this.kick = Math.max(this.kick ?? 0, 1.1); for (let i = 0; i < 6; i++) { const g = i * 1.047; x.burst(V3(e[1] + Math.cos(g) * 2, 0.1, e[2] + Math.sin(g) * 2), c, 7, 4, { up: 5 }); } }
    else if (t === 'slam') { const at = V3(e[1], 0, e[2]); x.ring(at, '#cfe0ff', 2.6, 0.4); x.smoke(at.clone().setY(0.15), this.stage.look.dust, 10, 0.6); x.debris(at, 6, 0.6); sfx('thud'); this.shake(0.16); }
    else if (t === 'thud') { x.smoke(V3(e[1], 0.1, e[2]), this.stage.look.dust, 8, 0.4); for (let i = 0; i < 14; i++) x.emit({ x: e[1], y: 0.05, z: e[2], vx: (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 4, g: 9, c: this.stage.look.splash, s: 0.035, life: 0.4, k: 0.8 }); sfx('thud'); this.shake(0.07); }
    else if (t === 'wall') { const at = V3(e[1], e[2], e[3]); x.burst(at, '#ffb35c', 30, 5); x.flashAt(at, '#ffb35c', 1.2); if (F(e[4])) F(e[4]).jolt(-e[1], -e[3], 9, 1.3); sfx('heavy'); sfx('clang'); this.shake(0.2); }
    else if (t === 'charge') { const f = F(e[1]); x.ring(f.root.position, f.color, 2.6, 0.4); x.light(f.at('spine_03'), f.color, 50, 0.4); f.flash = 1.4; sfx('charge'); }
    else if (t === 'dodge' || t === 'jump') sfx('whoosh');
    else if (t === 'ko') { this.koId = e[1]; this.koT = this.time; this.impact(); this.white(0.22); this.shake(0.4); this.abK = 1.4; sfx('ko'); const at = F(e[1]).at('spine_03'); x.burst(at, C(e[2]), 34, 8); }
  }

  // Off their feet: how fast depends on the blow, as in the rules.
  topple(e) {
    const ko = e[0] === 'ko', v = this.fighters.get(ko ? e[1] : e[6]), a = this.fighters.get(ko ? e[2] : e[5]), o = this.rows.get(ko ? e[1] : e[6]); if (!v || !o || (ko ? o.st !== 'ko' : o.st !== 'fly') || v.posing) return;
    const from = a?.root.position ?? V3(), d = V3(o.x - from.x, 0, o.z - from.z); if (d.lengthSq() < 1e-4) d.set(-Math.sin(o.yaw), 0, -Math.cos(o.yaw)); d.normalize();
    const m = MOVES[ko ? this.lastHit?.[1] : e[8]], mass = CHARS[v.char].mass, y = ko ? (this.lastHit?.[0] === e[1] ? this.lastHit[2] : 1.2) : e[2] - o.y;
    v.root.position.set(o.x, o.y, o.z); v.fling(ko ? d.multiplyScalar(5.5).setY(4.6) : d.multiplyScalar((m?.kb ?? 2.5) / mass).setY((m?.up ?? 3.2) / Math.sqrt(mass)), y, y < 0.4 ? 5.5 : ko ? 3.6 : 2.6);
  }
  // What this fighter's fist or foot is about to land on.
  reachFor(f, o) {
    const m = MOVES[o.mv], limb = LIMB[o.mv]; if (!m || !limb || m.w || m.at > 1 || o.mv === 'titanH' || o.mv === 'reaverK' || o.mv === 'msa' || o.mv === 'doll' || o.mv === 'dollH' || o.mv === 'baba' || o.mv === 'babaH' || o.mv === 'babaK' || ['ember', 'shade', 'titan', 'ult', 'volt', 'slam'].includes(o.mv)) return;
    const q = this.rows.get(o.foe), t = this.fighters.get(o.foe); if (!q || !t || ['dodge', 'down', 'rise', 'cine'].includes(q.st) || Math.hypot(q.x - o.x, q.z - o.z) > m.range + 0.35) return;
    const w = THREE.MathUtils.smoothstep(o.t, m.at - 0.075, m.at) * (1 - THREE.MathUtils.smoothstep(o.t, m.at + 0.09, m.at + 0.22)); if (w < 0.02) return;
    const guard = q.st === 'block' || q.st === 'guard', p = guard && m.y > 0.8 ? t.at('hand_l').add(t.at('hand_r')).multiplyScalar(0.5) : t.at(m.y > 1.3 ? 'Head' : m.y > 0.8 ? 'spine_03' : m.y > 0.4 ? 'pelvis' : 'calf_l'), k = guard ? 0.05 : m.y > 1.3 ? 0.1 : 0.17;
    if (m.y > 1.3 && !guard) p.y += 0.06; p.x -= Math.sin(o.yaw) * k; p.z -= Math.cos(o.yaw) * k; f.aim = { limb, p, w };
  }

  // Only one side left standing?
  // Somebody else's ultimate, as the rest of the fight sees it end.
  blast(a, v) { const x = this.vfx, f = this.fighters.get(a), o = this.rows.get(v); if (!f || !o) return; const at = V3(o.x, 1, o.z), g = at.clone().setY(0.03), c = f.color; f.seq = -1; x.ring(g, c, 2.8, 0.5); x.burst(at, c, 50, 8); x.light(at, c, 30, 0.4); x.cracks(g, c, 3.5, 2.5); if (f.char === 'volt') x.bolt(V3(o.x + 1, 20, o.z - 2), g, c, 0.12, 0.35, 0.6); else if (f.char === 'ember') x.fire(at, 40, 0.6, 1.8); else if (f.char === 'shade') for (let i = 0; i < 5; i++) x.slash(at, V3(Math.sin(i * 2.1), Math.cos(i * 1.3), Math.cos(i)).normalize(), 3.5, c, 0.35, 0.05); else if (f.char === 'frost') { x.ice(g.clone().setY(0), 1.7, 1.1, 1.3); x.shards(at, c, 50, 8); sfx('ice'); } else if (f.char === 'ronin') { x.slash(at, V3(0.8, 0.5, 0.2).normalize(), 6, c, 0.5, 0.09); sfx('slash'); } else if (f.char === 'reaver') { x.debris(g, 14); x.smoke(at, '#20200f', 14, 0.5); sfx('chain'); } else if (f.char === 'hex') { x.hands(g, 1.3, 1.3); x.smoke(at, c, 20, 0.6); sfx('dead'); } else x.debris(g, 16); sfx('boom'); sfx('thunder'); this.shake(0.22); }
  // Somebody else's ultimate, seen from where you stand: the same moves, weapons and effects, out on the arena floor.
  // It borrows this view but leaves your camera, your lights and your screen alone.
  stand(i) {
    this.stands ??= []; if (this.stands[i]) return this.stands[i];
    const v = Object.create(this), set = v.set = new CineSet(this.scene), open = set.open.bind(set); let want = 0;
    Object.defineProperty(set, 'want', { get: () => want * 0.4, set: n => { want = n; } });
    set.open = (...a) => { open(...a); set.dome.scale.setScalar(3 / 13); };
    v.stage = Object.create(this.stage); v.stage.dimTo = 1; v.stage.strike = k => this.stage.strike(k * 0.3);
    v.shake = k => this.shake(k * 0.2); v.white = v.impact = () => {}; v.kick = 0;
    const vfx = this.vfx, soft = { light: (p, c, i, l) => vfx.light(p, c, (i ?? 40) * 0.3, l), flashAt: (p, c, s, l) => vfx.flashAt(p, c, (s ?? 1) * 0.5, l), ring: (p, c, s, l, flat) => vfx.ring(p, c, (s ?? 2) * 0.5, l, flat), bolt: (a, b, c, w, l, j) => vfx.bolt(a, b, c, (w ?? 0.03) * 0.45, l, j) };
    v.vfx = new Proxy(vfx, { get: (o, k) => soft[k] ?? (typeof o[k] === 'function' ? o[k].bind(o) : o[k]) }); return this.stands[i] = v;
  }
  leave(id) { const g = this.guests.get(id); if (!g) return; this.guests.delete(id); g.view.used = false; g.end(); for (const f of [g.a, g.v]) { f.seq = -1; f.fade = f.fadeTo = 0; f.root.visible = true; } }
  inside(dt) {
    const off = this.outroS || this.mode !== 'fight', on = off ? [] : this.away ?? [];
    for (const [id, g] of this.guests) if (!on.some(d => d[0] === id && this.fighters.get(d[1]) === g.v)) this.leave(id);
    if (this.cine || off) { for (const v of this.stands ?? []) if (v.used) v.set.close(); return; }
    for (const [a, v, k, t] of on) {
      const f = this.fighters.get(a), q = this.fighters.get(v), o = this.rows.get(a), p = this.rows.get(v); if (!f || !q || !o || !p) continue;
      let g = this.guests.get(a);
      if (!g) {
        const n = [0, 1, 2].find(i => !this.stands?.[i]?.used) ?? 0, w = this.stand(n); w.used = true; for (const [m, r] of [[f, o], [q, p]]) { m.getUp?.(false); m.root.position.set(r.x, 0, r.z); m.root.visible = true; }
        g = new Cine(w, f, q, k, o.yaw); const halo = g.halo.bind(g); g.halo = (x, y, z, size, k) => halo(x, y * 0.6, z * 0.5, size * 0.4, k); this.guests.set(a, g); this.vfx.ring(g.o.clone().setY(0.03), f.color, 3, 0.7);
      }
      g.set.dome.visible = true; g.update(t); g.set.update(dt, this.cam);
    }
  }
  over() { return new Set(this.alive().map(r => this.teams?.get(r.id) ?? r.id)).size === 1; }
  // Rings on the floor: a solid one with an arrow under this player, a broken red one under whoever they're facing.
  makeMarks() {
    const mat = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, opacity: 0 }), flat = g => g.rotateX(-Math.PI / 2);
    const mine = new THREE.Group(), foe = new THREE.Group(), a = mat(), b = mat();
    mine.add(new THREE.Mesh(flat(new THREE.RingGeometry(0.5, 0.57, 56)), a));
    const tip = new THREE.Shape(); tip.moveTo(-0.13, -0.64); tip.lineTo(0, -0.82); tip.lineTo(0.13, -0.64); tip.closePath(); const arrow = new THREE.Mesh(flat(new THREE.ShapeGeometry(tip)), a); mine.add(arrow);
    for (let i = 0; i < 4; i++) foe.add(new THREE.Mesh(flat(new THREE.RingGeometry(0.5, 0.56, 14, 1, i * Math.PI / 2 + 0.25, 1.07)), b));
    for (const g of [mine, foe]) { g.position.y = 0.035; g.renderOrder = 2; g.visible = false; this.scene.add(g); }
    // The crescent Ronin throws: a flat moon of light, thick in the middle.
    const moon = new THREE.Shape(); moon.absarc(0, -0.75, 1.2, 0.42, Math.PI - 0.42, false); moon.absarc(0, -1.02, 1.28, Math.PI - 0.52, 0.52, true); const mg = new THREE.ShapeGeometry(moon, 24).rotateX(Math.PI / 2).scale(1, 1, -1).rotateX(0); mg.scale(1, 1, -1);
    const mm = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, color: new THREE.Color('#ff3347').lerp(new THREE.Color('#fff'), 0.35).multiplyScalar(3.2) });
    this.crescents = [0, 1, 2].map(() => { const g = new THREE.Group(); for (const t of [0, 0.16, -0.16]) { const q = new THREE.Mesh(mg, mm); q.rotation.z = t; q.scale.setScalar(t ? 0.86 : 1); g.add(q); } g.visible = false; this.scene.add(g); return g; });
    b.color.set('#ff4a3d').multiplyScalar(1.5); this.marks = { mine, foe, a, b };
  }
  mark(dt) {
    const m = this.marks, on = this.mode === 'fight' && !this.cine && !this.outroS && !this.intro && this.winId === null, me = this.rows.get(this.me), f = this.fighters.get(this.me), many = this.alive().length > 2, e = Math.min(1, dt * 10);
    const show = (g, mat, who, ok, k) => { mat.opacity += ((ok ? k : 0) - mat.opacity) * e; g.visible = mat.opacity > 0.02; if (who) { g.position.x = who.root.position.x; g.position.z = who.root.position.z; } };
    const live = on && !!f && !!me && me.st !== 'ko', foe = live && many ? this.fighters.get(this.foeId) : null;
    if (f) { m.a.color.set(f.color).multiplyScalar(1.5); m.mine.rotation.y = f.root.rotation.y; }
    show(m.mine, m.a, f, live, many ? 0.95 : 0.5); show(m.foe, m.b, foe, !!foe, 0.9); m.foe.rotation.y += dt * 0.9;
  }
  // Who this player is up against. A new enemy has to hold for a moment before the camera goes with it.
  facing(dt) {
    const want = this.rows.get(this.me)?.foe, ok = id => this.rows.has(id) && this.rows.get(id).st !== 'ko' && id !== this.me;
    if (!ok(this.foeId)) { this.foeId = ok(want) ? want : null; this.foeT = 0; }
    else if (ok(want) && want !== this.foeId) { if ((this.foeT += dt) > 0.35) { this.foeId = want; this.foeT = 0; } } else this.foeT = 0;
    return this.rows.get(this.foeId);
  }

  alive() { const a = [...this.rows.values()].filter(r => r.st !== 'ko'); return a.length ? a : [...this.rows.values()]; }
  centre() { const a = this.alive(), c = V3(); for (const r of a) c.add(V3(r.x, 0, r.z)); c.multiplyScalar(1 / a.length); c.y = 1.05; return c; }
  // With two fighters left, stand side-on to them, always with this player on the left of their own screen.
  wantYaw() {
    const a = this.alive(); if (a.length !== 2) return null;
    const mine = a.findIndex(r => r.id === this.me), l = a[mine < 0 ? 0 : mine], r = a[mine < 0 ? 1 : 1 - mine];
    let y = Math.atan2(r.x - l.x, r.z - l.z) - Math.PI / 2;
    if (mine >= 0) return wrap(y);
    if (Math.abs(wrap(y - this.yaw)) > Math.PI / 2) y += Math.PI;
    return wrap(y);
  }

  camera(dt) {
    const P = V3(), L = V3(); let fov = 38, roll = 0, k = 1 - Math.exp(-dt * 6), cut = this.frame1; this.frame1 = false;
    const wide = this.cam.aspect < 1 ? 1 + (1 - this.cam.aspect) * 1.5 : 1;
    if (this.mode === 'menu') {
      const a = this.time * 0.06, m = this.fighters.get(this.focus ?? 0) ?? this.fighters.values().next().value, p = m?.root.position ?? V3();
      const narrow = this.cam.aspect < 1, line = this.lineup, short = !narrow && this.ch <= 620, off = narrow ? 0 : line ? 0.02 : short ? -0.36 * this.cam.aspect : this.cam.aspect < 1.6 ? -0.42 * this.cam.aspect : -0.95, back = narrow ? 5.6 : line ? 5.3 : 3.7, h = narrow ? 0.55 : line ? 0.62 : 1.02;
      P.set(p.x + Math.sin(a * 0.7) * 0.25 + off, narrow ? 1.0 : 1.25, p.z + back); L.set(p.x + off, h, p.z); fov = 36; k = 1 - Math.exp(-dt * 4);
      // A room: everybody in shot, inside the gap the panels leave.
      const F = this.free; if (line && F && !narrow) {
        let x0 = 9, x1 = -9; for (const f of this.fighters.values()) { x0 = Math.min(x0, f.root.position.x); x1 = Math.max(x1, f.root.position.x); }
        const t = 2 * Math.tan(fov * Math.PI / 360), d = Math.max(4.6, (x1 - x0 + 1.25) / (F.w * t * this.cam.aspect) + 0.2, 2.08 / (F.h * t)), H = d * t, X = (x0 + x1) / 2 - (F.x - 0.5) * H * this.cam.aspect; P.set(X + Math.sin(a * 0.7) * 0.15, 1.45, d); L.set(X, 0.98 + (F.y - 0.5) * H, 0);
      }
    } else if (this.cine) {
      this.cine.update(this.cineT); const c = this.cine.cam; P.copy(c.p); L.copy(c.l); fov = c.fov; roll = c.roll; cut = true;
      if (wide > 1) { P.sub(L).multiplyScalar(Math.min(1.7, wide)).add(L); fov *= 1.12; }
    } else if (this.outroS) {
      const s = this.outroS, t = s.t, sh = s.sc.shots.find(q => t < q.to) ?? s.sc.shots.at(-1), i = s.sc.shots.indexOf(sh), from = i ? s.sc.shots[i - 1].to : 0;
      const e = 1 - (1 - Math.min(1, (t - from) / (Math.min(sh.to, s.sc.len) - from))) ** 3, L2 = (v, a) => v.fromArray(a[0].map((n, j) => n + (a[1][j] - n) * e));
      L2(P, sh.p); L2(L, sh.l); fov = sh.fov; const m = this.fighters.get(s.id).model.scale.y; P.y *= m; L.y *= m;
      // Make room for the results panel once it's up.
      this.panelK += ((this.panel ? 1 : 0) - this.panelK) * Math.min(1, dt * 5);
      if (this.cam.aspect < 1) { P.sub(L).multiplyScalar(1.35).add(L); P.y -= 0.75 * this.panelK; L.y -= 0.75 * this.panelK; } else { P.x -= 0.75 * this.panelK; L.x -= 0.75 * this.panelK; }
      cut = true;
    } else if (this.intro) {
      const s = this.intro(P, L); fov = s.fov; cut = true; if (wide > 1) P.sub(L).multiplyScalar(1.35).add(L);
    } else if (this.winId !== null && this.fighters.get(this.winId)) {
      const f = this.fighters.get(this.winId), y = f.root.rotation.y + 0.35 + (this.time - this.winT) * 0.12, p = f.root.position; P.set(p.x + Math.sin(y) * 2.9 * wide, 0.75, p.z + Math.cos(y) * 2.9 * wide); L.set(p.x, 1.2, p.z); fov = 38; k = 1 - Math.exp(-dt * 5);
    } else {
      const a = this.alive(), c = this.centre(), w = this.wantYaw();
      if (w !== null) { const d = wrap(w - this.yaw); this.yaw = wrap(this.yaw + d * (1 - Math.exp(-dt * 4))); }
      const high = Math.max(0, ...a.map(r => r.y)), many = a.length > 2;
      // Frame everyone: centre on their extent as the camera sees it, then back off until it fits.
      const s = Math.sin(this.yaw), q = Math.cos(this.yaw), lat = a.map(r => r.x * q - r.z * s), dep = a.map(r => r.x * s + r.z * q);
      const l0 = Math.min(...lat), l1 = Math.max(...lat), d0 = Math.min(...dep), d1 = Math.max(...dep), lm = (l0 + l1) / 2, dm = (d0 + d1) / 2;
      c.x = lm * q + dm * s; c.z = -lm * s + dm * q;
      let d = Math.max(many ? 5.5 : 3.7, (l1 - l0) / 2 * 1.62 + (d1 - d0) / 2 + (many ? 3 : 2.15)) * wide, h = many ? d * 0.36 + 0.7 : 1.35 + d * 0.09;
      if (this.koId !== null && this.time - this.koT < 2.1) { const r = this.rows.get(this.koId); c.lerp(V3(r.x, 0.9, r.z), 0.85); d = 4.9 * wide; h = 1.0; k = 1 - Math.exp(-dt * 9); }
      // A crowd: every player's camera stays with their own fighter and the enemy in front of them.
      const me = this.rows.get(this.me), foe = this.facing(dt);
      if (many && me && me.st !== 'ko' && !(this.koId !== null && this.koId === this.me)) {
        let fx = foe ? foe.x - me.x : 0, fz = foe ? foe.z - me.z : 0; const gap = Math.hypot(fx, fz), cap = Math.min(1, 6 / (gap || 1)); fx *= cap; fz *= cap;
        // Turn only when the two of them line up with the view, gently, and never swap sides.
        if (foe && gap > 0.6) { let y = Math.atan2(fx, fz) - Math.PI / 2; if (Math.abs(wrap(y - this.yaw)) > Math.PI / 2) y += Math.PI; const off = wrap(y - this.yaw), past = Math.max(0, Math.abs(off) - 0.6); this.yaw = wrap(this.yaw + Math.sign(off) * Math.min(past * (1 - Math.exp(-dt * 2.5)), dt * 1.3)); }
        c.set(me.x + fx * 0.4, 1.05, me.z + fz * 0.4);
        const S = Math.sin(this.yaw), Q = Math.cos(this.yaw), side = Math.abs(fx * Q - fz * S) * 0.6, deep = Math.abs(fx * S + fz * Q) * 0.6;
        d = Math.max(5.2, side * 1.62 + deep + 3.6) * wide; h = d * 0.4 + 0.75; k = 1 - Math.exp(-dt * 7);
      }
      // Phones: stand a little further back, up and to the left, so nobody fights behind the buttons.
      const pads = this.pads && this.cam.aspect > 1 && !(this.koId !== null && this.time - this.koT < 2.1), low = pads ? d * 0.045 : 0; if (pads) { d *= many ? 1.06 : 1.13; c.x += Math.cos(this.yaw) * d * 0.07; c.z -= Math.sin(this.yaw) * d * 0.07; }
      P.set(c.x + Math.sin(this.yaw) * (d + high * 1.1), h + high * 0.25, c.z + Math.cos(this.yaw) * (d + high * 1.1)); L.set(c.x, 1.05 + high * 0.5 - low, c.z);
    }
    if (cut) { this.cp.copy(P); this.cl.copy(L); this.fov = fov; } else { this.cp.lerp(P, k); this.cl.lerp(L, k); this.fov += (fov - this.fov) * k; }
    this.cam.position.copy(this.cp);
    this.shakeK *= Math.exp(-dt * 7); const s = this.shakeK, t = this.time * 38;
    this.cam.position.x += Math.sin(t * 1.1) * s * 0.35; this.cam.position.y = Math.max(0.12, this.cam.position.y + Math.sin(t * 1.7 + 1) * s * 0.35);
    this.kick = (this.kick ?? 0) * Math.exp(-dt * 9); /* a nudge in on every big hit */ this.cam.fov = this.fov - this.kick * 2.6; this.cam.updateProjectionMatrix(); this.cam.lookAt(this.cl); this.cam.rotateZ(roll + Math.sin(t) * s * 0.05);
    this.camYaw = Math.atan2(this.cam.position.x - this.cl.x, this.cam.position.z - this.cl.z);
    this.stage.aim(this.camYaw, this.cl);
  }

  // Before the first round every fighter gets an entrance of their own, one after another.
  startIntro(total) {
    this.endIntro(); const ids = [...this.fighters.keys()], n = ids.length, ends = []; let sum = 0; ids.forEach((id, i) => ends.push(sum += entrance(this.fighters.get(id).char, n, i))); scene(true); let shown = -1, last = -1, cues = [], sc, f; this.introT = Math.max(0, sum + 0.9 - total);
    this.intro = (P, L) => {
      const T = this.introT, k = ends.findIndex(e => T < e), i = k < 0 ? n : k, t = T - (i ? ends[i - 1] : 0);
      if (i >= ids.length) { this.endIntro(); this.frame1 = true; const c = this.centre(); L.copy(c); P.copy(c).add(V3(Math.sin(this.yaw) * 6, 1, Math.cos(this.yaw) * 6)); return { fov: 38 }; }
      if (shown !== i) {
        shown = i; last = -1; this.vfx.clear(); for (const [id, q] of this.fighters) { q.reset(); q.posing = true; q.root.visible = id === ids[i]; }
        f = this.fighters.get(this.entry = ids[i]); sc = SCENES.intro[f.char]; f.root.position.set(0, 0, 0); f.root.rotation.y = 0; f.reset(); f.hipsTo = f.hips = 0; f.bladesOn = !!sc.blades; f.glow = 2; f.play(sc.clip, { fade: 0 }); this.stage.dimTo = 1; hush(); this.ui.line?.('');
        if (SPEAKS(i, n)) { speak(f.vid, f.char, 'i', 1, LINE_AT(n)); this.ui.line?.(LINES[f.char].i, f.color, lineLength(f.char, 'i') * 1000 + 300, LINE_AT(n) * 1000); }
        cues = sc.cues(f, this, this.vfx, f.color).sort((a, b) => a[0] - b[0]); this.ui.name?.(ids[i]);
      }
      sc.tick?.(f, this.vfx, t, this); for (const [at, fn] of cues) if (at > last && at <= t) fn(); last = t;
      const r = this.shot(sc.shots, t, P, L, 3.1), m = f.model.scale.y; P.y *= m; L.y *= m; return r;
    };
  }
  endIntro() {
    if (!this.intro) return; scene(false); hush(); this.ui.line?.(''); this.intro = null; this.entry = null; this.ui.name?.(null); this.vfx.clear(); this.stage.dimTo = 1;
    for (const [id, f] of this.fighters) { const o = this.rows.get(id); f.reset(); f.root.visible = true; f.posing = false; f.bladesOn = false; if (o) { f.root.position.set(o.x, 0, o.z); f.root.rotation.y = o.yaw; f.reset(); } }
  }
  // Where the camera is in a list of shots.
  shot(shots, t, P, L, end) {
    const s = shots.find(s => t < s.to) ?? shots.at(-1), n = shots.indexOf(s), from = n ? shots[n - 1].to : 0, k = 1 - (1 - Math.min(1, (t - from) / (Math.min(s.to, end) - from))) ** 2, mix = ([a, b]) => a.map((q, i) => q + (b[i] - q) * k);
    P.set(...mix(s.p)); L.set(...mix(s.l)); return { fov: s.fov };
  }
  // The closing scenes. Whoever is watching sees their own fighter last.
  outro(win, lose, won) {
    const seg = (kind, id) => ({ id, kind, sc: SCENES[kind][this.fighters.get(id).char] });
    scene(true); this.mine = won; this.queue = (won ? [seg('lose', lose), seg('win', win)] : [seg('win', win), seg('lose', lose)]); this.panel = false; this.panelK = 0; this.intro = null; this.winId = null; this.koId = null; this.slow = 0; this.shots = [];
    const all = this.queue.reduce((s, q) => s + this.sceneLen(q), 0); this.nextScene(); return all;
  }
  // A closing scene lasts as long as its words do.
  sceneLen(s) { const c = this.fighters.get(s.id).char; return Math.max(s.sc.len, s.kind === 'win' ? 1.2 + lineLength(c, 'w') + 0.2 + lineLength(c, 'l') + 0.35 : 1.15 + lineLength(c, 'd') + 0.15 + lineLength(c, 'c') + 0.4); }
  nextScene() {
    this.vfx.sweep(); const s = this.queue.shift(); this.outroS = s; s.t = 0; s.last = -1; s.len = this.sceneLen(s);
    for (const [id, f] of this.fighters) { f.reset(); f.root.visible = id === s.id; f.posing = true; }
    const f = this.fighters.get(s.id); f.root.position.set(0, 0, 0); f.root.rotation.y = 0; f.hipsTo = 0; f.hips = 0; f.bladesOn = !!s.sc.blades; f.glow = s.kind === 'win' ? 2.2 : 0.5; f.play(s.sc.clip, { fade: 0 });
    this.stage.dimTo = s.kind === 'win' ? 1 : 0.55; this.cues = s.sc.cues(f, this, this.vfx, f.color).sort((a, b) => a[0] - b[0]); sfx(s.kind === 'win' ? this.mine ? 'win' : 'doom' : 'fall'); if (s.kind === 'win') sfx('boom', 0.02); else sfx('lose', 0.5); if (s.kind === 'win') this.cues.push([s.len - 0.75, () => { sfx('heavy'); sfx('boom', 0.02, 0.8); this.shake(0.12); }]); hush(); if (s.kind === 'win') this.cues.push([1.2, () => { speak(s.id, f.char, 'w'); this.ui.line?.(LINES[f.char].w, f.color, lineLength(f.char, 'w') * 1000 + 500); speak(s.id, f.char, 'l', 1, lineLength(f.char, 'w') + 0.15); }], [1.35 + lineLength(f.char, 'w'), () => this.mood(f, 'laugh', lineLength(f.char, 'l'))]); else { voice(s.id, f.char, 'ko', 1, 0.12); this.cues.push([1.15, () => { speak(s.id, f.char, 'd'); this.ui.line?.(LINES[f.char].d, f.color, lineLength(f.char, 'd') * 1000 + 500); speak(s.id, f.char, 'c', 0.9, lineLength(f.char, 'd') + 0.15); }], [1.3 + lineLength(f.char, 'd'), () => this.mood(f, 'cry', lineLength(f.char, 'c'))]); } this.ui.outro?.(s.id, s.kind);
  }
  skipOutro() { while (this.queue?.length) this.nextScene(); this.panel = true; }
  endOutro() { scene(false); hush(); this.ui.line?.(''); this.vfx.sweep(); this.outroS = null; this.queue = []; this.stage.dimTo = 1; for (const f of this.fighters.values()) { f.root.visible = true; f.posing = false; } }
  victory(id) { this.winId = id; this.winT = this.time; const f = this.fighters.get(id); if (!f) return; f.posing = true; f.glow = 2.5; f.root.position.y = 0; f.play(`win${f.char[0].toUpperCase()}${f.char.slice(1)}`, { fade: 0.2, at: 0.1, speed: 1.25 }); f.bladesOn = true; }
  endPoses() { this.endIntro(); for (const f of this.fighters.values()) { f.posing = false; f.seq = -1; f.glow = 1; f.bladesOn = false; } }

  frame(dt) { const began = performance.now();
    if (this.hold) return; dt = Math.min(dt, 0.1); this.time += dt; this.resize();
    if (this.paused) { this.comp.render(0); return; }
    if (this.intro) this.introT += dt;
    if (this.outroS) {
      const s = this.outroS; s.t += dt; { const f = this.fighters.get(s.id); if (f) { f.ru.uRuP.value.w = s.t; s.sc.tick?.(f, this.vfx, s.t, this); } }
      for (const [at, fn] of this.cues) if (at > s.last && at <= s.t) fn();
      s.last = s.t; if (s.t >= s.len && this.queue.length) this.nextScene();
    } else if (this.mode === 'fight') { const now = performance.now(); this.advance(now); if (this.ahead) this.lead(dt, now - (this.offset ?? 0) - this.delay); }
    // Between rounds the winner gets a moment.
    if (this.mode === 'fight' && !this.outroS && !this.cine && this.koId !== null && this.winId === null && this.time - this.koT > 2 && this.over?.()) this.victory(this.alive().find(r => r.id === this.me)?.id ?? this.alive()[0].id);
    const adt = this.slow && !this.cine ? dt * 0.28 : dt;
    for (const [id, f] of this.fighters) {
      const o = this.rows.get(id);
      if (this.mode === 'fight' && o && !this.outroS && !this.cine && !(f.posing && this.winId === id) && !this.intro && o.st !== 'cine') { if (f.posing) { f.root.position.set(o.x, o.y, o.z); f.root.rotation.y = o.yaw; } else { f.sync(o); if (o.st === 'held') this.carried(f, o); } }
      if (f.rag && (this.cine || this.outroS || this.mode !== 'fight' || !o || !['fly', 'down', 'ko'].includes(o.st))) f.getUp(!this.cine && !this.outroS && this.mode === 'fight');
      if (o?.st === 'atk' && !this.cine && !this.outroS && this.mode === 'fight' && !f.posing) this.reachFor(f, o);
      f.cheap = this.fighters.size > 2 && this.mode === 'fight' && !this.cine && !this.outroS && !this.intro && this.winId === null && id !== this.me && id !== this.foeId && !f.rag && !f.posing && (this.tier < 2 || this.work > 9); f.update(adt, dt);
      f.fadeGhosts(dt);
      if (this.mode !== 'fight' || this.outroS) continue;
      const rush = o && !this.cine && ((o.st === 'atk' && (o.mv === 'volt' || o.mv === 'ult' || o.mv === 'shade' || o.mv === 'h2' || o.mv === 'bk' || (MOVES[o.mv]?.hv && o.t > 0.24 && o.t < 0.5))) || o.st === 'dodge');
      if (rush && this.tier > 0 && (f.ghostT = (f.ghostT ?? 0) - dt) <= 0) { f.ghostT = 0.05; f.ghost(this.scene, o.mv === 'volt' || o.mv === 'ult' ? 0.6 : 0.3); }
      // The power gathers in the hands before it goes off.
      if (o?.st === 'atk' && !this.cine && o.t < 0.42) {
        if (o.mv === 'ember' && o.t < 0.27) { const h = f.at('hand_r').lerp(f.at('hand_l'), 0.5); this.vfx.fire(h, 3, 0.05 + o.t * 0.3, 0.7 + o.t * 2); this.vfx.light(h, '#ff8a3c', 30, 0.12); }
        if (o.mv === 'titan') { const h = f.at('hand_r'); this.vfx.emit({ x: h.x, y: h.y, z: h.z, vx: (Math.random() - 0.5) * 2, vy: 1, vz: (Math.random() - 0.5) * 2, c: f.color, s: 0.16, life: 0.3, k: 2 }); }
        if (o.mv === 'volt' && Math.random() < dt * 40) this.vfx.bolt(f.at('hand_r'), f.at('foot_l'), f.color, 0.016, 0.12, 0.2);
      }
      const ci = this.cine ?? this.guests.get(id), strike = ci ? ci.a === f : o && o.st === 'atk' && o.t > 0.04 && o.t < 0.5;
      const wm = o && !ci && MOVES[o.mv]?.w ? o.mv.at(-1) : ci?.a === f && f.armed && CUT.test(f.name) ? f.name.at(-1) : '', cut = ci ? strike && wm : strike && wm && o.t > MOVES[o.mv].at * 0.6 && o.t < MOVES[o.mv].at + 0.2;
      this.vfx.trail(id, f.at(LIMB[o?.mv] ?? 'hand_r'), f.color, !!strike && !wm, dt);
      if (f.arm > 0.5) for (const s of f.weapon.l ? 'rl' : 'r') this.vfx.swoosh(id + s, f.edge(s), f.color, !!cut && (HANDS[wm].includes(s) || !f.weapon.l), dt); else for (const s of 'rl') this.vfx.swoosh(id + s, null, f.color, false, dt);
      if (cut && f.char === 'ember') { const [p, q] = f.edge('r'); this.vfx.fire(p.lerp(q, Math.random()), 2, 0.05, 0.6); }
      if (f.arm > 0.6 && f.char === 'volt' && Math.random() < dt * 5) { const [p, q] = f.edge(Math.random() < 0.5 ? 'r' : 'l'); this.vfx.bolt(p, q, f.color, 0.008, 0.1, 0.12); }
      if (f.char === 'ember' && (strike || this.cine?.a === f) && Math.random() < dt * 60) this.vfx.fire(f.at(LIMB[o?.mv] ?? 'hand_r'), 2, 0.05, 0.7);
      if (f.char === 'volt' && o?.st === 'atk' && o.mv === 'volt' && Math.random() < dt * 50) this.vfx.bolt(f.at('hand_l'), f.at('spine_03').sub(V3(Math.sin(o.yaw), 0, Math.cos(o.yaw)).multiplyScalar(1.6)), f.color, 0.03, 0.2, 0.3);
      if (o?.meter >= 100 && !this.cine && Math.random() < dt * 14) { const p = f.root.position, a = Math.random() * 6.28; this.vfx.emit({ x: p.x + Math.cos(a) * 0.45, y: 0.05, z: p.z + Math.sin(a) * 0.45, vy: 2.2, c: f.color, s: 0.07, life: 0.7, k: 3, drag: 0.4 }); }
    }
    this.inside(dt); let ci = 0, di = 0; const caught = new Set();
    if (!this.cine) for (const [id, x, z, yaw, kind] of this.shots ?? []) {
      if (kind === 'frost') { const w = this.shotSeen.get(id); if (!w || Math.hypot(w[0] - x, w[1] - z) > 0.52) { this.shotSeen.set(id, [x, z]); this.vfx.ice(V3(x + (Math.random() - 0.5) * 0.25, 0, z + (Math.random() - 0.5) * 0.25), 0.62 + Math.random() * 0.25, 0.75); this.vfx.smoke(V3(x, 0.2, z), '#bfe9ff', 2, 0.2); sfx('ice'); } continue; }
      if (kind === 'hex') continue;
      if (kind === 'msa') {
        const p = V3(x, 1.2 + Math.sin(this.time * 9) * 0.03, z); let w = this.shotSeen.get(id); if (!w) { let best = null, bd = 9; for (const q of this.fighters.values()) if (q.char === 'msa') { const d = q.root.position.distanceTo(p); if (d < bd) { bd = d; best = q; } } this.shotSeen.set(id, w = [best]); }
        if (w[0]) w[0].away = 0.3; const c = w[0]?.color ?? '#ffc23a'; this.fly(di++, p, yaw, c, 1.35); this.vfx.light(p, c, 14, 0.1); for (let i = 0; i < 3; i++) this.vfx.emit({ x: x - Math.sin(yaw) * 0.15, y: p.y, z: z - Math.cos(yaw) * 0.15, vx: -Math.sin(yaw) * 2 + Math.random() - 0.5, vy: Math.random() - 0.5, vz: -Math.cos(yaw) * 2 + Math.random() - 0.5, c, s: 0.1, life: 0.3, k: 3 }); continue;
      }
      if (kind === 'reaver') {
        // Whose hook is it? The one throwing in that direction.
        let best = null, bd = 9; for (const [fid, q] of this.fighters) { const o = this.rows.get(fid); if (q.char !== 'reaver' || o?.st !== 'atk' || o.mv !== 'reaver') continue; const d = Math.abs(Math.atan2(Math.sin(o.yaw - yaw), Math.cos(o.yaw - yaw))); if (d < bd) { bd = d; best = q; } }
        if (best) { best.hk = { p: V3(x, 1.28, z), t: 0.18 }; caught.add(best); this.vfx.emit({ x, y: 1.28, z, c: best.color, s: 0.12, life: 0.2, k: 2.5 }); } continue;
      }
      if (kind === 'ronin') { const m = this.crescents[ci++ % 3]; m.visible = true; m.position.set(x, 1.3, z); m.rotation.set(0, yaw, 0.1); if (Math.random() < 0.6) this.vfx.emit({ x: x + Math.cos(yaw) * (Math.random() * 2 - 1), y: 1.3, z: z - Math.sin(yaw) * (Math.random() * 2 - 1), c: '#ff5566', s: 0.07, life: 0.3, k: 3 }); this.vfx.light(m.position, '#ff3347', 22, 0.1); continue; }
      const p = V3(x, 1.15, z); this.vfx.fire(p, 5, 0.09, 1.1); this.vfx.emit({ x, y: 1.15, z, c: '#ffd9a0', s: 0.6, life: 0.06, k: 1.6 }); this.vfx.light(p, '#ff7a2c', 22, 0.1); }
    for (let i = ci; i < 3; i++) this.crescents[i].visible = false;
    for (const w of this.wheels) w.visible = w.userData.keep-- > 0;
    for (const d of this.drones) d.visible = d.userData.keep-- > 0;
    // The chain: out to the hook, tight on whoever it caught, or snaking home after a miss.
    if (!this.cine && !this.outroS) for (const [fid, f] of this.fighters) if (f.hk || f.hooked) {
      const h = f.at('hand_r'), b = f.hooked && this.fighters.get(f.hooked.v); let sag = 0;
      if (b && (f.hooked.t -= dt) > 0 && this.rows.get(fid)?.st === 'atk') f.hk = { p: b.at('spine_02'), t: 0.08 };
      else { f.hooked = null; if (f.hk && !caught.has(f)) { f.hk.t -= dt; f.hk.p.lerp(h, Math.min(1, dt * 14)); sag = 0.25; } }
      if (f.hk?.t > 0) this.vfx.links(h, f.hk.p, sag); else f.hk = null;
    }
    let bi = 0; for (const f of this.fighters.values()) if (f.root.visible && f.ru.uRu.value.y < 0.5) for (const n of ['foot_l', 'foot_r']) if (bi < 12) { const p = f.at(n), h = Math.max(0, p.y - 0.1); this.obj.position.set(p.x, 0.016, p.z); this.obj.scale.setScalar(Math.max(0.001, 0.85 - h * 0.7)); this.obj.updateMatrix(); this.soft.setMatrixAt(bi++, this.obj.matrix); }
    this.soft.count = bi; this.soft.instanceMatrix.needsUpdate = true;
    this.stage.update(dt); this.camera(dt); this.mark(dt); this.set.update(dt, this.cam);
    this.vfx.update(this.slow && !this.cine ? dt * 0.45 : dt, this.cam, this.r.domElement.height);
    this.whiteK *= Math.exp(-dt * 6); this.ui.white?.(this.whiteK);
    this.abK = (this.abK ?? 0) * Math.exp(-dt * 6); this.ab.offset.set(this.abK * 0.0035, this.abK * 0.002); this.abPass.enabled = this.tier >= 2 && this.abK > 0.05;
    this.impactT -= dt; const im = this.impactT > 0; this.con.contrast = im ? 0.24 : 0.06;
    this.sat.saturation = im ? -0.7 : this.outroS?.kind === 'lose' ? -0.45 : this.koId !== null && this.time - this.koT < 1.4 ? -0.55 : 0.08;
    // On strong graphics: soft shade in the creases, and a real lens for close-ups.
    if (this.ao.enabled) this.creases.uniforms.get('uTan').value.set(Math.tan(this.cam.fov * Math.PI / 360) * this.cam.aspect, Math.tan(this.cam.fov * Math.PI / 360));
    this.dof.enabled = this.tier >= 3 && !!(this.mode === 'menu' || this.cine || this.outroS || this.intro || this.winId !== null);
    if (this.dof.enabled) this.lens.cocMaterial.worldFocusDistance = this.cam.position.distanceTo(this.cl);
    // In a crowd the reflection and the shadows take turns, a frame each. At sixty frames a second nobody can tell.
    const crowd = this.fighters.size > 2 && !this.cine && !this.outroS && !this.intro; this.turn = !this.turn; this.r.shadowMap.autoUpdate = !crowd; if (crowd && this.turn) this.r.shadowMap.needsUpdate = true;
    // Every bone's place is worked out once here, not again for each picture taken.
    this.cam.updateMatrixWorld(); this.scene.updateMatrixWorld(); this.scene.matrixWorldAutoUpdate = false;
    if (!crowd || !this.turn) { const a = this.r.shadowMap.needsUpdate; this.r.shadowMap.needsUpdate = false; this.stage.reflect(this.r, this.cam); this.r.shadowMap.needsUpdate = a; }
    // Nobody pays for a fighter who isn't in the picture. A little beyond the edges still counts, for their shadow.
    const away = []; if (this.fighters.size > 2) { this.seenM.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.seenM); for (const f of this.fighters.values()) if (f.root.visible) { this.ball.center.copy(f.root.position); this.ball.center.y += 1; if (!this.frustum.intersectsSphere(this.ball)) { f.root.visible = false; away.push(f); } } }
    this.comp.render(dt); this.scene.matrixWorldAutoUpdate = true; for (const f of away) f.root.visible = true;
    this.work = (this.work ?? 5) * 0.95 + (performance.now() - began) * 0.05;
  }

  // Where a point sits on screen, in CSS pixels, or null when behind the camera.
  // Like project, but someone out of view comes back as a point on the edge, on the side they're on.
  edge(p, m = 46) {
    const w = this.cw, h = this.ch, v = p.clone().applyMatrix4(this.cam.matrixWorldInverse), back = v.z > -0.1; v.applyMatrix4(this.cam.projectionMatrix);
    let x = back ? -v.x : v.x, y = back ? -1 : v.y; if (back && Math.abs(x) < 1) x = (x < 0 ? -1 : 1) * Math.max(0.35, Math.abs(x));
    const px = (x + 1) / 2 * w, py = (1 - y) / 2 * h, off = back || px < 0 || px > w || py < 0 || py > h; return { off, x: off ? Math.max(m, Math.min(w - m, px)) : px, y: off ? Math.max(120, Math.min(h * 0.62, py)) : py };
  }
  project(p) { const v = p.clone().project(this.cam); return v.z > 1 ? null : { x: (v.x + 1) / 2 * this.cw, y: (1 - v.y) / 2 * this.ch }; }
}
