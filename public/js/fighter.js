// A 3D fighter: body, hair, outfit and animation, driven by the state the rules send.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { dress, armAttribute, armour, loadCloth } from './outfits.js';
import { CHARS, MOVES, WEAPONS } from '../shared/fight.js';
import { Ragdoll } from './ragdoll.js';
import { ruin, ruinable } from './ruin.js';
import { fuseOnto } from './fuse.js';
import { weapon, Chain, strips, HOLSTER, coil, drone, windKey } from './weapons.js';

const DIMS = {
  male: { shoulder: 0.212, wrist: 0.706, shoulderY: 1.455, head: 1.6 },
  female: { shoulder: 0.152, wrist: 0.641, shoulderY: 1.418, head: 1.55 },
};
export const LOOK = {
  volt: { body: 'male', hair: [['Hair_SimpleParted', '#cfe6f2']], brow: '#8fa3ad', scale: 1 },
  ember: { body: 'female', hair: [['Hair_Long', '#c8300f']], brow: '#6b1c0c', scale: 0.98 },
  shade: { body: 'female', hair: [['Hair_BuzzedFemale', '#191322']], brow: '#1c1526', scale: 0.98, tone: '#d8c2c9', eyes: true },
  titan: { body: 'male', hair: [['Hair_Buzzed', '#1d1712'], ['Hair_Beard', '#1d1712']], brow: '#1d1712', scale: 1.13, wide: 1.1, tone: '#b08468' },
  frost: { body: 'female', hair: [['Hair_Buns', '#e6eef4']], brow: '#a9b7c2', scale: 0.99, tone: '#efe6ea' },
  ronin: { body: 'male', hair: [['Hair_SimpleParted', '#17120f']], brow: '#17120f', scale: 1.02, tone: '#d9b79c' },
  reaver: { body: 'male', hair: [], brow: '#0b0a08', scale: 1.06, pale: [0.75, 0.86, 0.8], eyes: true },
  doll: { body: 'female', hair: [['Hair_Buns', '#4a2413']], brow: '#2a130a', scale: 0.93, head: 1.2, eyes: 'dark' },
  baba: { body: 'male', hair: [['Hair_Buzzed', '#8f8a82'], ['Hair_Beard', '#c4bfb5']], brow: '#c9c4ba', scale: 1.0, tone: '#a97450' },
  msa: { body: 'male', hair: [['Hair_SimpleParted', '#0f0c0b']], brow: '#0f0c0b', scale: 1.01, tone: '#cfa284' },
  hex: { body: 'female', hair: [['Hair_Long', '#0c090d']], brow: '#0c090d', scale: 1.02, pale: [1.35, 1.72, 1.95], eyes: true },
};

// state -> how to play it. at: start offset in the clip, v: speed.
const ACT = {
  l1: ['Punch_Jab', 1.8, 0.02], l2: ['Punch_Cross', 2.1, 0.02], l3: ['hook', 1.45, 0], h: ['kick', 1.55, 0], h2: ['upper', 1.1, 0],
  fp: ['stepPunch', 1, 0], bp: ['spinFist', 1, 0], dp: ['lowJab', 1, 0], fk: ['sideKick', 1, 0], bk: ['spinKick', 1, 0], dk: ['sweep', 1, 0], ap: ['airPunch', 1, 0],
  air: ['airKick', 1, 0], slam: ['pound', 0.9, 0.06], throw: ['grab', 1, 0],
  volt: ['arcDash', 1, 0], ember: ['cast', 1, 0], shade: ['xslash', 1, 0], titan: ['pound', 1, 0], frost: ['spikes', 1, 0], ronin: ['crescent', 1, 0], reaver: ['hook2', 1, 0], hex: ['grave', 1.1, 0], msa: ['cast', 1.2, 0], baba: ['wheel', 0.59, 0], doll: ['dollCrawl', 1, 0], ult: ['arcDash', 0.75, 0],
};

// Where in each clip the blow lands. Wind-ups are stretched or squeezed so that this moment meets the rules exactly.
const LANDS = { l1: 0.218, l2: 0.272, l3: 0.29, h: 0.264, h2: 0.22, fp: 0.16, bp: 0.24, dp: 0.1, fk: 0.19, bk: 0.24, dk: 0.18 };
// Weapon strikes are timed straight from the rules.
for (const k in MOVES) if (MOVES[k].w || MOVES[k].hv || MOVES[k].grab) ACT[k] = [k, 1, 0];

// The second and third person to pick the same fighter get different lights.
const ALT = { volt: ['#58c7ff', '#ffe04a', '#ff6fb0'], ember: ['#ff6b2c', '#4f8dff', '#c8ff5a'], shade: ['#b377ff', '#ff7ad9', '#4df0d0'], titan: ['#5fe39a', '#ffb02e', '#ff5a4a'], frost: ['#c4ecff', '#8ff5c0', '#ffc3ea'], ronin: ['#ff3347', '#ffc23d', '#5f9bff'], reaver: ['#d3e83a', '#ff8a2a', '#4fe0ff'], hex: ['#ff4fae', '#8affc1', '#ffb03a'], msa: ['#ffc23a', '#4fe3ff', '#7dff8a'], baba: ['#6f8cff', '#ffb347', '#5ff0c8'], doll: ['#f3dfc0', '#7fffd4', '#ff8fd0'] };
export function palette(list) {
  const n = {}, out = new Map();
  for (const [id, c] of list) { const k = n[c] = (n[c] ?? -1) + 1; out.set(id, ALT[c][k % 3]); }
  return out;
}

let A = null;
// Every move, worked out ahead of time by tools/bake.js.
async function loadMoves(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), { names, floats, bodies } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const F = new Float32Array(b, 4 + n, floats), Q = Float32Array.from(new Int16Array(b, 4 + n + floats * 4), v => v / 32767), out = {};
  for (const body in bodies) { out[body] = {}; for (const [name, secs, tracks] of bodies[body]) out[body][name] = new THREE.AnimationClip(name, secs, tracks.map(([i, t, tn, v, vn]) => { const turn = names[i].endsWith('.quaternion'); return new (turn ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)(names[i], F.subarray(t, t + tn), (turn ? Q : F).subarray(v, v + vn)); })); }
  return out;
}
export async function loadFighters(onProgress = () => {}) {
  if (A) return A;
  const L = new GLTFLoader();
  let done = 0;
  const files = [...['male', 'female', 'hair'].map(n => L.loadAsync(`models/${n}.glb`)), loadMoves('models/moves.bin')];
  const [male, female, hair, clips] = await Promise.all([...files.map(p => p.then(g => { onProgress(++done / files.length); return g; })), loadCloth()]);
  const hairs = {};
  for (const s of hair.scenes) s.traverse(o => { if (o.isSkinnedMesh) hairs[o.name] = o; });
  A = { body: { male: male.scene, female: female.scene }, hairs, clips };
  return A;
}

const v = new THREE.Vector3(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), aimV = new THREE.Vector3(), sideV = new THREE.Vector3(), inv = new THREE.Matrix4();

export class Fighter {
  constructor(char, color = CHARS[char].color) {
    const look = LOOK[char], dims = DIMS[look.body];
    this.char = char; this.color = color;
    this.root = new THREE.Group();
    this.model = cloneRig(A.body[look.body]);
    this.root.add(this.model);
    this.bones = {};
    this.blades = [];
    let body;
    this.model.traverse(o => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.frustumCulled = false; o.castShadow = o.receiveShadow = true;
      if (/Superhero|SuperHero/.test(o.name)) body = o;
      if (o.name === 'Eyebrows') { o.material = o.material.clone(); o.material.color.set(look.brow); o.castShadow = false; }
      if (o.name === 'Eyes' && look.eyes === 'dark') o.material = new THREE.MeshStandardMaterial({ color: '#060304', roughness: 0.04, metalness: 0.1, emissive: '#ff1226', emissiveIntensity: 0.05 });
      else if (o.name === 'Eyes' && look.eyes) { o.material = new THREE.MeshStandardMaterial({ color: '#fff', emissive: this.color, emissiveIntensity: 1.6, map: o.material.map }); }
    });
    body.geometry = body.geometry.clone();
    armAttribute(body, dims);
    body.material = body.material.clone();
    this.u = dress(body.material, char, this.color, { tone: look.tone }); if (look.pale) this.u.uTone.value.setRGB(...look.pale);
    this.body = body;
    for (const [name, col] of look.hair) {
      const src = A.hairs[name], m = src.clone();
      m.material = src.material.clone(); m.material.color.set(col); m.material.roughness = 0.55;
      m.bind(new THREE.Skeleton(body.skeleton.bones, src.skeleton.boneInverses), src.bindMatrix);
      m.frustumCulled = false; m.castShadow = true;
      body.parent.add(m);
    }
    this.model.updateMatrixWorld(true);
    const worn = []; for (const [bone, mesh] of armour(char, this.color, dims)) {
      mesh.updateMatrixWorld(true);
      this.bones[bone].attach(mesh);
      if (mesh.userData.blade) this.blades.push(mesh); else worn.push(mesh);
    }
    this.model.updateMatrixWorld(true); fuseOnto(this.model, worn);
    // Weapons are gripped in the resting hands, pointing the way the thumb does.
    const w = this.weapon = weapon(char, this.color); this.gear = [];
    for (const s of ['r', 'l']) if (w[s]) {
      const h = this.bones[`hand_${s}`], k = this.bones[`middle_01_${s}`] ?? h; h.getWorldPosition(v).lerp(k.getWorldPosition(new THREE.Vector3()), 0.85); w[s].position.copy(v); w[s].position.y -= 0.025; w[s].updateMatrixWorld(true); h.attach(w[s]); this.gear.push(w[s]);
      w[s].userData.size = w[s].scale.x; const g = w[s], keep = () => ({ p: g.position.clone(), q: g.quaternion.clone(), k: g.scale.x }), [bone, at, dir] = HOLSTER[char][s];
      // Remember both places it can be: in the hand, and resting on the body.
      const hand = { b: h, ...keep() }; this.model.add(g); g.position.set(...at); g.scale.setScalar(1); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v.set(...dir).normalize()); if (char === 'titan') g.rotateZ(Math.PI / 2); g.updateMatrixWorld(true); this.bones[bone].attach(g);
      g.userData.hand = hand; g.userData.rest = { b: this.bones[bone], ...keep() }; g.userData.side = s; g.userData.held = false;
    }
    if (char === 'ember') { const k = this.coil = coil(this.color); k.position.set(-0.185, 0.93, 0.02); k.rotation.y = Math.PI / 2; this.model.add(k); k.updateMatrixWorld(true); this.bones.pelvis.attach(k); this.chain = new Chain(this.color); this.root.add(this.chain.mesh); }
    if (char === 'msa') { this.drone = drone(this.color); this.drone.position.set(-0.6, 1.75, -0.2); this.root.add(this.drone); }
    if (char === 'doll') { this.key = windKey(); this.key.position.set(0, 1.27, -0.155); this.model.add(this.key); this.key.updateMatrixWorld(true); this.bones.spine_02.attach(this.key); }
    this.strips = strips(char); for (const t of this.strips) { this.bones[t.bone].worldToLocal(t.local = t.pin.clone()); this.root.add(t.mesh); }
    // Meshes that follow the same bones the same way share one skeleton, so it's worked out and sent to the graphics chip once, not once for each.
    { const S = this.body.skeleton, near = (a, b) => a.elements.every((x, i) => Math.abs(x - b.elements[i]) < 1e-5); this.model.traverse(o => { const s = o.isSkinnedMesh && o.skeleton; if (s && s !== S && s.bones.length === S.bones.length && s.bones.every((b, i) => b === S.bones[i] && near(s.boneInverses[i], S.boneInverses[i]))) o.skeleton = S; }); }
    this.tiny = []; this.model.traverse(o => { if (o.name === 'Eyebrows' || o.name === 'Eyes' && char !== 'doll' && !look.eyes) this.tiny.push(o); });
    // Every piece of them shares one set of controls for coming apart in a defeat.
    this.ru = ruin(); this.solid = []; const done = new Map(); this.root.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; if (o.castShadow) this.solid.push(o); if (!o.material.isMeshStandardMaterial) return; if (!done.has(o.material)) done.set(o.material, ruinable(o.name === 'Eyes' ? o.material.clone() : o.material, this.ru)); o.material = done.get(o.material); });
    this.arm = 0; this.armed = false; this.clock = 0; this.lash = 0; this.rattle = 0; this.ja = new THREE.Vector3(1, 0, 0); this.js = [0, 1, 2, 3].map(() => ({ a: 0, v: 0 })); this.lp = new THREE.Vector3(); this.lv = new THREE.Vector3();
    if (look.head) { this.bones.Head.scale.setScalar(look.head); this.model.traverse(o => { if (o.name === 'Eyes') this.eyes = o.material; }); }
    this.mirth = this.sob = this.tick = 0; this.nod = { t: 1, on: 0, roll: 0, yaw: 0, k: 0 };
    this.bladeLen = this.blades.map(b => b.scale.y);
    this.model.scale.set(look.scale * (look.wide ?? 1), look.scale, look.scale * (look.wide ?? 1));
    this.clips = A.clips[look.body];
    this.mix = new THREE.AnimationMixer(this.model);
    this.pool = {}; this.twisted = [];
    this.cur = null; this.seq = -1; this.hips = 0; this.flash = 0; this.fade = 0; this.fadeTo = 0; this.glow = 1; this.blade = 0;
    this.play('guard', { loop: true, fade: 0 });
  }

  play(name, { speed = 1, at = 0, loop = false, fade = 0.08, force = true } = {}) {
    if (this.armed && this.clips[`${name}_${this.char}`]) name += `_${this.char}`; // the same stance, holding a weapon
    else if (this.clips[`${name}-${this.char}`]) name += `-${this.char}`; // or their own way of doing it
    // Taking a weapon out mid-stride: the same step carries on, only the arms change.
    const base = name.replace(/[_-][a-z]+$/, ''); if (loop && this.cur && this.base === base && this.name !== name) { at = this.cur.time; fade = Math.max(fade, 0.24); } this.base = base;
    if (!this.clips[name]) { console.error('No animation called', name); name = 'guard'; }
    if (!force && this.name === name) { this.cur.timeScale = speed; return this.cur; }
    const p = this.pool[name] ??= [0, 1].map(() => this.mix.clipAction(this.clips[name].clone()));
    const a = this.cur === p[0] ? p[1] : p[0];
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true;
    a.time = at; a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (this.cur) { if (fade) this.cur.crossFadeTo(a, fade, false); else this.cur.stop(); }
    this.cur = a; this.name = name;
    return a;
  }

  // An attack: the wind-up takes exactly as long as the rules say, plus however late their answer will be.
  strike(mv, late = 0, wait = 0) {
    const [c, s, o] = ACT[mv], at = MOVES[mv].at, land = LANDS[mv] ?? o + at * s; if (at > 1) { this.wind = null; return this.play(c, { speed: s, at: o + late * s, fade: 0.05 }); }
    const slow = (land - o) / (at + wait); this.wind = { left: at + wait - late, land, after: s }; this.play(c, { speed: late < at ? slow : s, at: late < at ? o + late * slow : land + (late - at) * s, fade: 0.04 });
  }
  // The button was pressed: go now, and let the rules catch up.
  lead(mv, wait) { this.em = null; this.pre = { mv, age: 0 }; this.strike(mv, 0, wait); }

  // A quick gesture, only while standing still. Moving, attacking or being hit ends it at once.
  emote(v) {
    if (this.rag || !this.clips[`em_${v}`] || (this.row && this.st !== 'idle')) return;
    this.em = { v: `em_${v}`, left: this.clips[`em_${v}`].duration }; this.play(this.em.v, { fade: 0.16 });
  }

  // f: a fighter row from a snapshot, already interpolated by the view.
  sync(f) {
    if (f.st !== 'held' && this.root.rotation.x) { this.root.rotation.x = 0; this.root.rotation.order = 'XYZ'; }
    // Both hands are needed to throw somebody.
    const armed = f.arm === 1 && !(f.st === 'atk' && (f.mv === 'throw' || MOVES[f.mv]?.grab)); if (armed !== this.armed) { this.armed = armed; if (f.st === 'idle' || f.st === 'block' || f.st === 'duck') this.seq = -1; }
    this.gone = f.arm === 2; if (this.gone) this.arm = 0;
    this.mv = f.mv; this.mt = f.t; this.row = f;
    if (this.rag) { if (f.st === 'fly' || f.st === 'down' || f.st === 'ko') { this.st = f.st; this.seq = f.seq; this.root.position.set(f.x, f.y, f.z); this.root.rotation.y = f.yaw; return; } this.getUp(); }
    if (this.pre) {
      const p = this.pre;
      if (f.st === 'atk' && f.mv === p.mv && f.seq !== this.seq) { this.seq = f.seq; this.st = 'atk'; this.pre = null; const w = this.wind; if (w) { w.left = MOVES[f.mv].at - f.t; this.cur.timeScale = w.left > 0.02 ? Math.max(0.15, (w.land - this.cur.time) / w.left) : w.after; } }
      else if (p.age < 0.7 && (f.st === 'idle' || f.st === 'block' || f.st === 'duck')) { this.hipsTo = 0; this.root.position.set(f.x, f.y, f.z); this.root.rotation.y = f.yaw; return; }
      else { this.pre = null; this.wind = null; this.seq = -1; this.name = ''; }
    }
    if (f.seq !== this.seq || f.st !== this.st) {
      this.wind = null;
      const fresh = f.seq !== this.seq;
      this.seq = f.seq; this.st = f.st;
      const late = Math.min(f.t, 0.25);
      if (f.st === 'atk') this.strike(f.mv, late);
      else if (f.st === 'held') this.play('held', { loop: true, fade: 0.06 });
      else if (f.st === 'hit') this.play(f.mv === 'a' ? 'hitA' : 'hitB', { fade: 0.03 });
      else if (f.st === 'guard') this.play('blockHit', { fade: 0.03 });
      else if (f.st === 'fly' || f.st === 'ko') { if (fresh || this.name !== 'Hit_Knockback') this.play('Hit_Knockback', { speed: 1.15, at: 0.06, fade: 0.05 }); }
      else if (f.st === 'rise') this.play('LayToIdle', { speed: 2.4, fade: 0.1 });
      else if (f.st === 'dodge') this.play('Roll', { speed: 2.5, at: 0.18, fade: 0.05 });
      else if (f.st === 'jump') this.play('leap', { at: late, fade: 0.05 });
      else if (f.st === 'duck') this.play('duck', { loop: true, fade: 0.07 });
      else if (f.st === 'land') this.play('NinjaJump_Land', { speed: 1.8, at: 0.16, fade: 0.06 });
      else if (f.st === 'broken') this.play('Zombie_Idle_Loop', { loop: true, speed: 1.6, fade: 0.1 });
      else if (f.st === 'block') this.play('block', { loop: true, fade: 0.07 });
      else if (f.st === 'down' && this.name !== 'Hit_Knockback') this.play('Hit_Knockback', { at: 0.7, fade: 0.1 });
    }
    let hips = 0; if (f.st !== 'idle') this.em = null;
    if (f.st === 'idle') {
      // Feet go by how fast the body is really moving, so they never skate, and they keep stepping until it has stopped.
      const sp = Math.hypot(this.lv.x, this.lv.z), dir = Math.hypot(f.mx, f.mz) > 0.15 && sp < 0.8 ? [f.mx, f.mz] : [this.lv.x, this.lv.z];
      if (sp > 0.9 || Math.hypot(f.mx, f.mz) > 0.15) this.em = null;
      if (this.em) this.play(this.em.v, { fade: 0.16, force: false });
      else if (sp < 0.9) this.play('guard', { loop: true, fade: 0.2, force: false });
      else {
        // Legs follow the direction of travel while the chest stays on the opponent.
        const s = Math.sin(f.yaw), c = Math.cos(f.yaw), ang = Math.atan2(dir[0] * c - dir[1] * s, dir[0] * s + dir[1] * c), v = Math.max(1.3, sp);
        // Four sets of footwork; the hips only ever make up the small difference, as a person's would.
        const q = Math.abs(ang) < 0.9 ? 'run' : Math.abs(ang) > 2.25 ? 'stepB' : ang > 0 ? 'stepL' : 'stepR';
        this.play(q, { loop: true, fade: 0.18, force: false, speed: q === 'run' ? v / 4 : v / (q === 'stepB' ? 2.9 : 2.1) });
        const off = q === 'run' ? ang : q === 'stepB' ? ang - Math.sign(ang) * Math.PI : ang - Math.sign(ang) * Math.PI / 2;
        hips = Math.max(-0.42, Math.min(0.42, off * 0.55));
      }
    }
    this.hipsTo = hips;
    this.root.position.set(f.x, f.y, f.z);
    this.root.rotation.y = f.yaw;
  }

  // Not in the middle of things, in a crowd: their body moves every other picture. Where they stand is still exact every time.
  update(dt, real = dt) {
    if (this.cheap !== this.wasCheap) { this.wasCheap = this.cheap; for (const o of this.tiny) o.visible = !this.cheap; }
    if (this.cheap && (this.skip = !this.skip)) { this.owed = [dt, real]; return; }
    if (this.owed) { dt += this.owed[0]; real += this.owed[1]; this.owed = null; }
    // A blow that lands stops both bodies dead for an instant.
    if (this.hold > 0) { this.hold -= real; dt *= 0.06; }
    if (this.rag) { this.rag.step(dt, this.row, this.st === 'ko'); this.rag.apply(); this.shine(real); this.dangle(real); return; }
    if (this.hipKeep) { this.bones.pelvis.position.copy(this.hipKeep); this.hipKeep = null; }
    // The mixer only writes bones whose animation changed, so last frame's twist has to come off first
    // or it adds up and wrings the body like a towel.
    while (this.twisted.length) { const [b, k] = this.twisted.pop(); b.quaternion.copy(k); }
    if (this.pre) this.pre.age += dt;
    if (this.wind && (this.wind.left -= dt) <= 0) { this.cur.timeScale = this.wind.after; this.wind = null; }
    if (this.em && (this.em.left -= dt) <= 0) { this.em = null; this.play('guard', { loop: true, fade: 0.25 }); }
    this.mix.update(dt);
    this.hips += ((this.hipsTo ?? 0) - this.hips) * Math.min(1, real * 12);
    if (Math.abs(this.hips) > 0.01) {
      this.twist(this.bones.pelvis, this.hips);
      this.twist(this.bones.spine_01, -this.hips * 0.4); this.twist(this.bones.spine_03, -this.hips * 0.4);
    }
    this.feel(real); this.react(real); this.reach(real); this.land(real); this.settle(real); this.shine(real); this.dangle(real);
  }

  // One of their own moves for being picked.
  show() { const n = `pick-${this.char}`; if (this.rag || !this.clips[n]) return; this.em = { v: n, left: this.clips[n].duration }; this.play(n, { fade: 0.14 }); }

  // Laughing and crying shake the whole body; and the doll's head has a mind of its own.
  feel(dt) {
    const B = this.bones, y = this.root.rotation.y, side = () => sideV.set(Math.cos(y), 0, -Math.sin(y));
    if (this.mirth > 0) { this.mirth -= dt; const k = Math.min(1, this.mirth * 3), s = Math.sin(this.clock * (this.char === 'titan' || this.char === 'baba' ? 15 : 21)); side(); this.twist(B.spine_02, (-0.05 + s * 0.05) * k, sideV); this.twist(B.neck_01, (-0.1 + s * 0.03) * k, sideV); this.twist(B.Head, (-0.12 + s * 0.06) * k, sideV); }
    if (this.sob > 0) { this.sob -= dt; const k = Math.min(1, this.sob * 3), s = Math.abs(Math.sin(this.clock * 5.5)) + 0.3 * Math.sin(this.clock * 17); side(); this.twist(B.spine_02, (0.06 + s * 0.06) * k, sideV); this.twist(B.Head, (0.14 - s * 0.07) * k, sideV); }
    if (!this.eyes) return;
    const n = this.nod, calm = !this.posing && (this.st === 'idle' || !this.row) && !this.em; n.t -= dt;
    if (n.t <= 0) { n.on ^= 1; if (n.on) { n.roll = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.55); n.yaw = Math.random() < 0.3 ? (Math.random() < 0.5 ? -1.3 : 1.3) : 0; n.t = 0.25 + Math.random() * 0.8; } else n.t = 0.5 + Math.random() * 1.6; }
    const to = n.on && calm ? 1 : 0; n.k += (to - n.k) * Math.min(1, dt * 14); if (n.k < 0.02) return;
    this.twist(B.Head, n.yaw * n.k); aimV.set(Math.sin(y), 0, Math.cos(y)); this.twist(B.Head, n.roll * n.k * 0.7, aimV); this.twist(B.neck_01, n.roll * n.k * 0.3, aimV);
  }

  shine(real) {
    const u = this.u;
    this.flash = Math.max(0, this.flash - real * 7);
    this.fade += (this.fadeTo - this.fade) * Math.min(1, real * 14);
    u.uFlash.value = this.flash; u.uTime.value += real; u.uFade.value = this.fade < 0.02 ? 0 : this.fade;
    // The more she's hurt, the less of the doll is left: cracks open and something lights up behind the eyes.
    const rage = this.eyes && this.row ? 1 - Math.max(0, this.row.hp) / CHARS.doll.hp : 0;
    u.uGlow.value += (this.glow + rage * 1.8 - u.uGlow.value) * Math.min(1, real * 8); if (this.eyes) { this.eyes.emissiveIntensity = Math.max(0.05, (u.uGlow.value - 1.15) * 1.7 * (Math.sin(this.clock * 31) > -0.9 ? 1 : 0.2)); if (this.key) this.key.children[0].rotation.z += real * (this.st === 'atk' ? 14 : 1.6); }
    if (this.blades.length) {
      const on = (this.bladesOn || this.st === 'atk') && !this.armed ? 1 : 0;
      this.blade += (on - this.blade) * Math.min(1, real * 18);
      this.blades.forEach((b, i) => { b.visible = this.blade > 0.04; b.scale.y = this.bladeLen[i] * this.blade; });
    }
  }

  // Knocked off their feet: the animation lets go and the body falls by itself.
  fling(v, y, k) {
    if (!this.rag) {
      this.root.updateMatrixWorld(true); const seen = Object.values(this.bones).map(b => [b, b.quaternion.clone()]);
      this.rag = new Ragdoll(this);
      while (this.twisted.length) { const [b, o] = this.twisted.pop(); b.quaternion.copy(o); }
      if (this.hipKeep) { this.bones.pelvis.position.copy(this.hipKeep); this.hipKeep = null; }
      this.clean = Object.values(this.bones).map(b => [b, b.quaternion.clone()]); this.cleanHip = this.bones.pelvis.position.clone();
      for (const [b, o] of seen) b.quaternion.copy(o);
    }
    this.rag.fling(v, y, k);
  }
  // Hand the bones back to the animation, easing out of however the body was lying.
  getUp(ease = true) {
    if (!this.rag) return; this.rag = null;
    this.lay = ease ? { t: 1, q: Object.values(this.bones).map(b => [b, b.quaternion.clone()]), p: this.bones.pelvis.position.clone() } : null;
    for (const [b, o] of this.clean) b.quaternion.copy(o); this.bones.pelvis.position.copy(this.cleanHip); this.seq = -1; this.name = '';
  }
  settle(dt) {
    const l = this.lay; if (!l) return; if ((l.t -= dt / 0.34) <= 0) { this.lay = null; return; }
    const w = l.t * l.t * (3 - 2 * l.t); for (const [b, o] of l.q) { this.twisted.push([b, b.quaternion.clone()]); b.quaternion.slerp(o, w); }
    this.hipKeep = this.bones.pelvis.position.clone(); this.bones.pelvis.position.lerp(l.p, w);
  }
  // Put the fist or foot on what it's hitting. aim: { limb, p, w }, set by the view for this frame only.
  land(dt) {
    const to = this.aim; this.aim = null; this.aimW = (this.aimW ?? 0) + ((to?.w ?? 0) - (this.aimW ?? 0)) * Math.min(1, dt * 30); if (to) this.aimed = to; if (this.aimW < 0.03 || !this.aimed) return;
    const { limb, p } = this.aimed, s = limb.at(-1), [up, lo] = limb.startsWith('hand') ? ['upperarm_', 'lowerarm_'] : ['thigh_', 'calf_'], U = this.bones[up + s], L = this.bones[lo + s], E = this.bones[limb], at = o => o.getWorldPosition(new THREE.Vector3());
    this.root.updateMatrixWorld(true); const u = at(U), l = at(L), e = at(E), goal = e.clone().lerp(p, this.aimW), len = (u.distanceTo(l) + l.distanceTo(e)) * 0.97 + (limb.startsWith('hand') ? 0.07 : 0.05), miss = goal.distanceTo(u) - len;
    if (goal.distanceTo(e) > 0.75) return;
    // Out of reach: the whole body goes in behind it.
    if (miss > 0) { this.model.position.z += Math.min(0.28, miss) * this.aimW; this.root.updateMatrixWorld(true); }
    for (let i = 0; i < 4; i++) for (const b of [L, U]) { const o = at(b), h = at(E).sub(o).normalize(), w = goal.clone().sub(o).normalize(), ax = h.clone().cross(w), n = ax.length(); if (n > 1e-3) this.twist(b, Math.min(0.5, Math.atan2(n, h.dot(w))), ax.divideScalar(n)); }
  }

  // Hands go to where the weapon rests, take hold of it (or leave it there), and come back.
  reach(dt) {
    const to = this.armed ? 1 : 0; if (this.arm === to) return;
    // Unhurried normally; straight into the hand if the first swing is already on its way.
    const pace = this.armed && this.st === 'atk' && MOVES[this.mv]?.w ? 11 : 2.9;
    this.arm = to ? Math.min(1, this.arm + dt * pace) : Math.max(0, this.arm - dt * pace);
    const k = Math.sin(this.arm * Math.PI) ** 2 * (this.st === 'atk' ? 0.55 : 1); if (((this.bare || this.gone) && !this.conjure) || k < 0.03) return;
    this.root.updateMatrixWorld(true);
    // The chest turns a little into the reach.
    this.twist(this.bones.spine_02, (this.gear.length > 1 ? 0 : 0.3) * k * (this.char === 'ember' ? -0.6 : 1));
    for (const g of this.gear) {
      const s = g.userData.side, r = g.userData.rest, goal = r.b.localToWorld(aimV.copy(r.p)).clone(), hand = this.bones[`hand_${s}`];
      for (let i = 0; i < 4; i++) for (const n of ['lowerarm_', 'upperarm_']) {
        const b = this.bones[n + s], o = b.getWorldPosition(new THREE.Vector3()), h = hand.getWorldPosition(new THREE.Vector3()).sub(o).normalize(), w = goal.clone().sub(o).normalize(), ax = h.clone().cross(w), l = ax.length(); if (l < 1e-3) continue;
        this.twist(b, Math.min(0.9, Math.atan2(l, h.dot(w))) * (n === 'lowerarm_' ? 0.55 : 0.8) * k, ax.divideScalar(l));
      }
    }
  }

  // After the body has moved: draw the weapon in or out, then let the chain and cloth follow.
  dangle(dt) {
    this.clock += dt; const on = this.arm > 0.45;
    for (const g of this.gear) {
      const u = g.userData; const o = on ? u.hand : u.rest;
      if (u.held !== on) { u.held = on; g.updateWorldMatrix(true, false); o.b.attach(g); u.from = { p: g.position.clone(), q: g.quaternion.clone(), t: 0 }; }
      // It travels the last bit into the hand, or home to its place, rather than jumping there.
      if (u.from) { const w = Math.min(1, (u.from.t += dt * (this.st === 'atk' && on ? 16 : 6.5))), e = w * w * (3 - 2 * w); g.position.lerpVectors(u.from.p, o.p, e); g.quaternion.slerpQuaternions(u.from.q, o.q, e); g.scale.setScalar(o.k); if (w >= 1) u.from = null; }
      for (const m of g.children) if (m.userData.light) m.visible = on;
      g.visible = !this.stowed && ((this.conjure && on) || (!this.bare && !this.gone)); if (on) g.scale.setScalar(u.size);
    }
    // The drone floats at the shoulder, a little behind the body, and is gone while it's off chasing somebody.
    if (this.drone) { const d = this.drone, t = this.clock, out = (this.away = Math.max(0, (this.away ?? 0) - dt)) > 0, k = d.scale.x + ((out ? 0.001 : 1) - d.scale.x) * Math.min(1, dt * 9); d.scale.setScalar(k); d.visible = k > 0.03; d.ring.rotation.y += dt * 7; d.position.lerp(aimV.set(-0.58, 1.72 + Math.sin(t * 1.9) * 0.05, -0.12 + Math.sin(t * 1.3) * 0.05), Math.min(1, dt * 5)); d.rotation.set(Math.sin(t * 1.3) * 0.08, Math.sin(t * 0.7) * 0.25, Math.sin(t * 1.7) * 0.1); }
    if (this.coil) this.coil.visible = !on && !this.bare && !this.gone;
    this.root.updateMatrixWorld(true);
    if (this.chain) {
      const c = this.chain; c.mesh.visible = on && this.arm > 0.4; if (!c.mesh.visible) c.fresh = true;
      else {
        const m = this.st === 'atk' && MOVES[this.mv]?.w ? MOVES[this.mv] : null; if (m && this.mvT === this.seq) this.whip += dt; else { this.whip = m ? this.mt : 0; this.mvT = this.seq; }
        // Out just before the blow lands, straight as it lands, then loose again.
        this.lash = Math.max(0, this.lash - dt);
        const k = this.lash > 0 ? Math.min(1, Math.sin(Math.min(1, this.lash / 0.4) * Math.PI) * 1.5) : m ? THREE.MathUtils.smoothstep(this.whip, m.at * 0.55, m.at) * (1 - THREE.MathUtils.smoothstep(this.whip, m.at + (m.act ?? 0.1), m.at + (m.act ?? 0.1) + 0.12)) : 0, y = this.root.rotation.y;
        this.gear[0].localToWorld(v.set(0, 0, 0.16)); aimV.set(Math.sin(y), 0, Math.cos(y)); if (m) aimV.y = (m.y + this.root.position.y - v.y) / 2.1; aimV.normalize(); sideV.set(Math.cos(y), 0.7, -Math.sin(y)).multiplyScalar(/[2d]$/.test(this.mv) ? -1 : 1);
        c.update(dt, v, inv.copy(this.root.matrixWorld).invert(), k, aimV, sideV, 0); c.mat.emissiveIntensity = 0.9 + k * 3;
      }
    }
    for (const t of this.strips) t.update(dt, this, this.clock);
  }
  // Both ends of the weapon's cutting part, for the streak it leaves.
  edge(side) { const g = this.weapon[side] ?? this.weapon.r; if (this.chain) return [this.chain.p[14].clone(), this.chain.tip().clone()]; return [g.localToWorld(new THREE.Vector3(0, 0, this.weapon.tip * 0.45)), g.localToWorld(new THREE.Vector3(0, 0, this.weapon.tip))]; }

  // Knocks the body about: hips, chest and head each swing on their own spring, away from the blow.
  jolt(dx, dz, k, y = 1.2) { const l = Math.hypot(dx, dz) || 1; this.ja.set(dz / l, 0, -dx / l); const hi = Math.max(0.25, Math.min(1, (y - 0.5) / 0.9)); this.js[0].v += k * 0.35; this.js[1].v += k * (1.15 - hi * 0.4); this.js[2].v += k * hi * 1.5; this.js[3].v += k * (Math.random() - 0.5) * 1.4; this.rattle = Math.min(0.12, 0.03 + k * 0.007); }
  react(dt) {
    const h = Math.min(dt, 0.033), K = [150, 130, 190, 140], D = [17, 13, 14, 12];
    this.js.forEach((s, i) => { s.v += (-K[i] * s.a - D[i] * s.v) * h; s.a = Math.max(-0.6, Math.min(0.6, s.a + s.v * h)); });
    const B = this.bones, [a, b, c, d] = this.js; if (Math.abs(b.a) + Math.abs(c.a) + Math.abs(d.a) > 0.006) { this.twist(B.spine_01, a.a + b.a * 0.4, this.ja); this.twist(B.spine_03, b.a * 0.7, this.ja); this.twist(B.spine_02, d.a); this.twist(B.neck_01, c.a, this.ja); }
    // Lean into speeding up, sit back when braking.
    const p = this.root.position, vx = (p.x - this.lp.x) / Math.max(dt, 1e-3), vz = (p.z - this.lp.z) / Math.max(dt, 1e-3); this.lp.copy(p);
    if (Math.hypot(vx, vz) < 14 && this.st === 'idle') { this.ax = (vx - this.lv.x) * 0.5 + (this.ax ?? 0) * 0.5; this.az = (vz - this.lv.z) * 0.5 + (this.az ?? 0) * 0.5; this.lv.x += (vx - this.lv.x) * Math.min(1, dt * 14); this.lv.z += (vz - this.lv.z) * Math.min(1, dt * 14); } else { this.lv.multiplyScalar(Math.exp(-dt * 9)); this.ax = this.az = 0; }
    // Eyes up, on the enemy, instead of on the floor.
    this.look = (this.look ?? 0) + ((/^(guard|step|run|block$)/.test(this.name) ? 1 : 0) - (this.look ?? 0)) * Math.min(1, dt * 9); if (this.look > 0.02) { const y = this.root.rotation.y; sideV.set(Math.cos(y), 0, -Math.sin(y)); this.twist(B.neck_01, -0.12 * this.look, sideV); this.twist(B.Head, -0.2 * this.look, sideV); }
    // Weight: the body tips into a start, back into a stop, and the hips dip as the feet take it.
    this.tx = (this.tx ?? 0) + ((this.ax ?? 0) * 0.05 - (this.tx ?? 0)) * Math.min(1, dt * 10); this.tz = (this.tz ?? 0) + ((this.az ?? 0) * 0.05 - (this.tz ?? 0)) * Math.min(1, dt * 10);
    // Run tall: the chest stays up and the eyes stay on the opponent.
    this.tall = (this.tall ?? 0) + ((this.name?.startsWith('run') ? 1 : 0) - (this.tall ?? 0)) * Math.min(1, dt * 9); if (this.tall > 0.02) { const y = this.root.rotation.y; sideV.set(Math.cos(y), 0, -Math.sin(y)); this.twist(B.spine_01, -0.2 * this.tall, sideV); this.twist(B.spine_03, -0.14 * this.tall, sideV); }
    const sp = Math.hypot(this.tx, this.tz); if (sp > 0.01) { sideV.set(this.tz / sp, 0, -this.tx / sp); this.twist(B.pelvis, Math.min(0.12, sp * 0.4), sideV); this.twist(B.spine_01, Math.min(0.2, sp * 0.7), sideV); this.twist(B.neck_01, -Math.min(0.2, sp * 0.6), sideV); }
    if (this.rattle > 0) { this.rattle -= dt; const k = this.rattle * 0.28; this.model.position.set((Math.random() - 0.5) * k, 0, (Math.random() - 0.5) * k); } else this.model.position.set(0, 0, 0);
  }

  twist(bone, ang, axis = UP) { // about a world axis, the vertical unless told otherwise, in place
    this.twisted.push([bone, bone.quaternion.clone()]);
    bone.parent.getWorldQuaternion(q);
    v.copy(axis).applyQuaternion(q.invert());
    bone.quaternion.premultiply(q.setFromAxisAngle(v, ang));
    bone.updateMatrixWorld(true);
  }

  at(bone, out = new THREE.Vector3()) { return this.bones[bone].getWorldPosition(out); }
  reset() { if (this.stowed) this.stowed = false; this.crumble(0, 0); this.ru.uRuK.value = 0; this.getUp(false); this.em = this.pre = this.wind = null; this.lay = this.aim = this.aimed = this.row = null; this.aimW = this.hold = 0; for (const s of this.js) s.a = s.v = 0; this.rattle = this.lash = 0; this.lv.set(0, 0, 0); this.armed = this.gone = this.conjure = false; this.arm = 0; this.tx = this.tz = this.ax = this.az = 0; this.lp.copy(this.root.position); for (const t of this.strips) t.fresh = true; if (this.chain) this.chain.fresh = true; this.seq = -1; this.st = ''; this.fade = this.fadeTo = 0; this.flash = 0; this.glow = 1; this.bladesOn = false; this.root.visible = true; this.posing = false; this.hips = this.hipsTo = 0; }

  // turn: how much has changed to ash, ice, stone. go: how much has already gone. how: colours and which way it spreads.
  crumble(turn, go, how) {
    const u = this.ru; u.uRu.value.set(turn, go); if (how) { u.uRuD.value.set(...how.dir); u.uRuP.value.set(how.grain ?? 16, how.bands ?? 0, how.rough ?? 1, 0); u.uRuT.value.set(how.tint); u.uRuC.value.set(how.edge); }
    const s = go < 0.55; if (s !== (this.shady ?? true)) { this.shady = s; for (const o of this.solid) o.castShadow = s; }
  }
  // Leave a glowing copy of the current pose behind.
  ghost(scene, k = 0.5) {
    this.ghosts ??= Array.from({ length: 5 }, () => {
      const m = new THREE.SkinnedMesh(this.body.geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(this.color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const sk = new THREE.Skeleton(this.body.skeleton.bones, this.body.skeleton.boneInverses); sk.computeBoneTexture(); sk.update = () => {};
      m.bind(sk, this.body.bindMatrix); m.frustumCulled = false; m.visible = false; return m;
    });
    const g = this.ghosts[this.gi = ((this.gi ?? 0) + 1) % 5];
    if (g.parent !== scene) scene.add(g);
    this.root.updateMatrixWorld(true); this.body.skeleton.update();
    g.skeleton.boneMatrices.set(this.body.skeleton.boneMatrices.subarray(0, this.body.skeleton.bones.length * 16)); g.skeleton.boneTexture.needsUpdate = true;
    g.visible = true; g.userData.k = k;
  }
  fadeGhosts(dt) { for (const g of this.ghosts ?? []) if (g.visible) { g.userData.k -= dt * 1.7; g.material.opacity = Math.max(0, g.userData.k); g.visible = g.userData.k > 0; } }

  // Fighters are parked, not destroyed, so bringing one back never makes the graphics card rebuild it.
  park() { this.root.removeFromParent(); for (const g of this.ghosts ?? []) g.visible = false; this.posing = false; this.shown = null; }
}
