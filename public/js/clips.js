// Turns the CC0 animation library into this game's move set, and adds the moves it lacks
// (fight stance, kick, uppercut, hit reactions) by posing the same skeleton.
import * as THREE from 'three';
import { MOVES, WEAPONS, THROW, THROWS } from '../shared/fight.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const LEGS = /^(pelvis|thigh|calf|foot|ball)/;

// who: the fighters that use this body, so only their weapon moves are made.
export function buildClips(rig, anims, who = []) {
  let gripFn;
  const src = Object.fromEntries(anims.map(a => [a.name, a]));
  const bones = {};
  rig.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const rest = Object.fromEntries(Object.entries(bones).map(([n, b]) => [n, b.quaternion.clone()]));
  const restHip = bones.pelvis.position.clone();
  const out = {};

  const clean = (a, name = a.name) => {
    const tr = a.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'pelvis.position').map(t => t.clone());
    return new THREE.AnimationClip(name, a.duration, tr);
  };
  for (const a of anims) out[a.name] = clean(a);

  // Freeze the rig in a clip at a moment.
  function pose(clip, t) {
    for (const n in bones) bones[n].quaternion.copy(rest[n]);
    bones.pelvis.position.copy(restHip);
    for (const tr of clip.tracks) {
      const [n, prop] = tr.name.split('.'), v = tr.createInterpolant().evaluate(t);
      if (bones[n]) bones[n][prop].fromArray(v);
    }
    rig.updateMatrixWorld(true);
  }
  const wq = new THREE.Quaternion(), pq = new THREE.Quaternion(), dq = new THREE.Quaternion();
  function turn(name, axis, ang) { // rotate a bone about a world axis
    const b = bones[name];
    b.getWorldQuaternion(wq); b.parent.getWorldQuaternion(pq);
    b.quaternion.copy(pq.invert().multiply(dq.setFromAxisAngle(axis, ang)).multiply(wq));
    b.updateMatrixWorld(true);
  }
  // Two-bone IK: put a hand or foot at a point and let the elbow or knee fall towards `pole`.
  const P = n => bones[n].getWorldPosition(new THREE.Vector3());
  function aim(name, from, to) {
    const b = bones[name];
    b.getWorldQuaternion(wq); b.parent.getWorldQuaternion(pq);
    b.quaternion.copy(pq.invert().multiply(dq.setFromUnitVectors(from.normalize(), to.normalize())).multiply(wq));
    b.updateMatrixWorld(true);
  }
  function reach(up, low, end, target, pole) {
    const s = P(up), e = P(low), h = P(end), a = s.distanceTo(e), b = e.distanceTo(h), to = target.clone().sub(s);
    const d = Math.min(to.length(), (a + b) * 0.995); to.normalize();
    const along = (a * a + d * d - b * b) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
    const side = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const elbow = s.clone().addScaledVector(to, along).addScaledVector(side, out);
    aim(up, e.clone().sub(s), elbow.clone().sub(s));
    aim(low, P(end).sub(P(low)), s.clone().addScaledVector(to, d).sub(P(low)));
  }
  const arm = (k, x, y, z, px = k === 'l' ? 0.6 : -0.6, py = -1, pz = -0.3) => reach(`upperarm_${k}`, `lowerarm_${k}`, `hand_${k}`, new THREE.Vector3(x, y, z), new THREE.Vector3(px, py, pz));
  function foot(k, at, rot) {
    reach(`thigh_${k}`, `calf_${k}`, `foot_${k}`, at, new THREE.Vector3(k === 'l' ? 0.15 : -0.15, 0, 1));
    const b = bones[`foot_${k}`]; b.parent.getWorldQuaternion(pq); b.quaternion.copy(pq.invert().multiply(rot)); b.updateMatrixWorld(true);
  }
  function shift(x, y, z) {
    const p = bones.pelvis, w = p.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(x, y, z));
    p.position.copy(p.parent.worldToLocal(w)); p.updateMatrixWorld(true);
  }
  // keys: [time, [[bone, axis, angle], ...], [hip shift]] all relative to one base pose.
  function author(name, base, at, keys) {
    const times = keys.map(k => k[0]), q = Object.fromEntries(Object.keys(bones).map(n => [n, []])), hip = [];
    // Ops run in order: [bone, axis, angle], ['hand', side, x, y, z, ...pole], ['foot', side, dx, dy, dz] (planted, plus an offset).
    for (const [, ops = [], hips, from] of keys) {
      pose(from?.[0] ?? base, from?.[1] ?? at);
      const plant = Object.fromEntries(['l', 'r'].map(k => [k, [P(`foot_${k}`), bones[`foot_${k}`].getWorldQuaternion(new THREE.Quaternion())]]));
      if (hips) shift(...hips);
      for (const [b, ax, ...an] of ops) {
        if (b === 'hand') arm(ax, ...an);
        else if (b === 'grip') gripFn(ax, ...an);
        else if (b === 'open') { for (const n in bones) if (/^(thumb|index|middle|ring|pinky)/.test(n)) { bones[n].quaternion.slerp(rest[n], ax); bones[n].updateMatrixWorld(true); } }
        else if (b === 'leg') reach(`thigh_${ax}`, `calf_${ax}`, `foot_${ax}`, new THREE.Vector3(an[0], an[1], an[2]), new THREE.Vector3(an[3] ?? 0, an[4] ?? 0.2, an[5] ?? 1));
        else if (b === 'foot') foot(ax, plant[ax][0].clone().add(new THREE.Vector3(...an)), plant[ax][1]);
        else turn(b, ax, an[0]);
      }
      for (const n in bones) q[n].push(...bones[n].quaternion.toArray());
      hip.push(...bones.pelvis.position.toArray());
    }
    out[name] = new THREE.AnimationClip(name, times.at(-1), [
      ...Object.keys(q).map(n => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, q[n])),
      new THREE.VectorKeyframeTrack('pelvis.position', times, hip),
    ]);
  }
  function join(name, a, b) {
    const tr = a.tracks.map(t => {
      const u = b.tracks.find(q => q.name === t.name), c = t.clone();
      if (!u) return c;
      c.times = new Float32Array([...t.times, ...Array.from(u.times, x => x + a.duration + 0.02)]);
      c.values = new Float32Array([...t.values, ...u.values]);
      return c;
    });
    out[name] = new THREE.AnimationClip(name, a.duration + b.duration + 0.02, tr);
  }

  const G = out.Punch_Jab, crouch = (k = 1) => [['thigh_l', X, -0.32 * k], ['calf_l', X, 0.55 * k], ['foot_l', X, -0.23 * k], ['thigh_r', X, -0.12 * k], ['calf_r', X, 0.5 * k], ['foot_r', X, -0.3 * k]];
  const sway = (k, y) => [...crouch(0.75 + k * 0.3), ['spine_01', X, 0.08 + k * 0.05], ['spine_02', Y, y], ['Head', Y, -y]];
  author('guard', G, 0, [[0, sway(0, 0), [0, -0.05, 0]], [0.45, sway(1, 0.05), [0.012, -0.075, 0]], [0.9, sway(0, 0), [0, -0.05, 0]], [1.35, sway(1, -0.05), [-0.012, -0.075, 0]], [1.8, sway(0, 0), [0, -0.05, 0]]]);
  const shell = k => [...crouch(1.3), ['spine_01', X, 0.2], ['spine_03', X, 0.16 + k], ['upperarm_l', X, -0.35], ['upperarm_r', X, -0.4], ['Head', X, 0.12]];
  author('block', G, 0, [[0, shell(0), [0, -0.1, 0]], [0.6, shell(0.04), [0, -0.105, 0]], [1.2, shell(0), [0, -0.1, 0]]]);
  author('blockHit', G, 0, [[0, shell(0), [0, -0.1, 0]], [0.05, shell(-0.35), [0, -0.12, -0.14]], [0.3, shell(0), [0, -0.1, 0]]]);
  author('hitA', G, 0, [[0, sway(0, 0), [0, -0.05, 0]], [0.06, [...crouch(1), ['spine_01', X, -0.35], ['spine_03', Y, 0.45], ['neck_01', Y, 0.55], ['Head', X, -0.4], ['upperarm_l', X, 0.5]], [0, -0.08, -0.08]], [0.2, [...crouch(1.1), ['spine_01', X, -0.2], ['spine_03', Y, 0.25], ['neck_01', Y, 0.25]], [0, -0.08, -0.05]], [0.45, sway(0, 0), [0, -0.05, 0]]]);
  // Backing away behind their own hands, shaking.
  const cower = (k, y) => [...crouch(1.5 + k * 0.12), ['spine_01', X, -0.16], ['spine_03', X, 0.2 + k * 0.03], ['spine_02', Y, y], ['Head', X, -0.16 + k * 0.04], ['Head', Y, -y + 0.12], ['upperarm_l', X, -0.42 + k * 0.05], ['upperarm_r', X, -0.36 - k * 0.05], ['lowerarm_l', X, -0.25], ['lowerarm_r', X, -0.2]];
  author('fear', G, 0, [0, 1, 0, 1, 0, 1, 0, 1, 0].map((k, i) => [i * 0.07, cower(k, Math.sin(i * 1.57) * 0.05), [k * 0.006, -0.13 - k * 0.008, -0.1]]));
  author('hitB', G, 0, [[0, sway(0, 0), [0, -0.05, 0]], [0.06, [...crouch(1.5), ['spine_01', X, 0.55], ['spine_03', Y, -0.35], ['Head', X, 0.35], ['upperarm_l', X, 0.6], ['upperarm_r', X, 0.6]], [0, -0.14, -0.12]], [0.22, [...crouch(1.3), ['spine_01', X, 0.35], ['spine_03', Y, -0.15]], [0, -0.1, -0.07]], [0.5, sway(0, 0), [0, -0.05, 0]]]);
  // Roundhouse: chamber, snap the shin through, recover.
  const out1 = [['pelvis', Y, 1.05], ['pelvis', X, -0.22], ['spine_01', X, -0.28], ['spine_02', Y, -0.35], ['thigh_r', X, -1.62], ['calf_r', X, 0.12], ['foot_r', X, 0.5], ['thigh_l', Y, 0.5], ['calf_l', X, 0.2], ['upperarm_r', X, 0.9], ['Head', X, 0.4], ['Head', Y, -0.5]];
  const cham = [['pelvis', Y, 0.7], ['spine_01', X, -0.12], ['spine_02', Y, -0.3], ['thigh_r', X, -1.5], ['calf_r', X, 1.9], ['foot_r', X, 0.4], ['Head', Y, -0.4]];
  author('kick', G, 0, [[0, sway(0, 0), [0, -0.05, 0]], [0.08, [...crouch(1.4), ['spine_02', Y, -0.3]], [0, -0.1, 0]], [0.2, cham, [0, 0, 0.02]], [0.27, out1, [0, 0.02, 0.08]], [0.37, out1, [0, 0.02, 0.09]], [0.5, cham, [0, 0, 0.03]], [0.72, sway(0, 0), [0, -0.05, 0]]]);
  author('airKick', G, 0, [[0, cham, [0, 0, 0]], [0.1, out1, [0, 0, 0.05]], [0.36, out1, [0, 0, 0.05]], [0.5, cham, [0, 0, 0]]]);
  const low = [...crouch(2.2), ['spine_01', X, 0.4], ['spine_02', Y, -0.6], ['upperarm_r', X, 0.9], ['lowerarm_r', X, 0.4]];
  const high = [['spine_01', X, -0.25], ['spine_02', Y, 0.7], ['upperarm_r', X, -1.15], ['lowerarm_r', X, 0.1], ['Head', X, -0.25], ['thigh_l', X, -0.15], ['calf_l', X, 0.15], ['foot_r', X, 0.6]];
  author('upper', G, 0, [[0, sway(0, 0), [0, -0.05, 0]], [0.12, low, [0, -0.26, 0]], [0.22, high, [0, 0.06, 0.08]], [0.36, high, [0, 0.05, 0.08]], [0.72, sway(0, 0), [0, -0.05, 0]]]);
  // Arms thrown wide, chest out: charging up.
  const roar = k => [...crouch(1.3), ['spine_01', X, -0.2 - k], ['Head', X, -0.25 - k], ['upperarm_l', Z, 0.75], ['upperarm_r', Z, -0.75], ['upperarm_l', X, 0.75], ['upperarm_r', X, 0.75], ['lowerarm_l', X, 0.9], ['lowerarm_r', X, 0.9], ['lowerarm_l', Z, 0.7], ['lowerarm_r', Z, -0.7]];
  author('charge', G, 0, [[0, low, [0, -0.2, 0]], [0.3, roar(0), [0, -0.1, 0]], [0.6, roar(0.06), [0, -0.12, 0]], [0.9, roar(0), [0, -0.1, 0]], [1.2, roar(0.06), [0, -0.12, 0]]]);

  const feet = [['foot', 'l', 0, 0, 0], ['foot', 'r', 0, 0, 0]], H = (k, ...p) => ['hand', k, ...p];
  // Footwork: hips and chest stay square to the opponent while the feet step under them.
  for (const [n, dx, dz] of [['stepL', 1, 0], ['stepR', -1, 0], ['stepB', 0, -1], ['stepF', 0, 1]]) {
    const T = 0.4, A = dx ? 0.15 : 0.23, K = 8, keys = [];
    for (let i = 0; i <= K; i++) {
      const at = p => { p %= 1; return p < 0.5 ? [A * (1 - 4 * p), 0] : [A * (-1 + 4 * (p - 0.5)), 0.1 * Math.sin((p - 0.5) * 2 * Math.PI)]; };
      const [l, ly] = at(i / K), [r, ry] = at(i / K + 0.5), bob = Math.abs(Math.sin(i / K * 2 * Math.PI));
      keys.push([i / K * T, [['spine_01', X, 0.1 - dz * 0.04], ['foot', 'l', dx * l, ly, dz * l], ['foot', 'r', dx * r, ry, dz * r]], [0, -0.09 + bob * 0.022, 0]]);
    }
    author(n, G, 0, keys);
  }
  // Powers and grabs. Times match the hit times in the rules.
  const rest0 = [0, [...sway(0, 0)], [0, -0.05, 0]], restAt = t => [t, [...sway(0, 0)], [0, -0.05, 0]];
  const lunge = k => [['pelvis', Y, 0.35], ['spine_01', X, 0.42], ['spine_02', Y, 0.25], ['Head', X, -0.4], ['foot', 'l', 0.03, 0, 0.42], ['foot', 'r', 0, 0.05 + k, -0.5], H('r', -0.02, 1.12 + k, 0.98), H('l', 0.42, 0.95, -0.42)];
  author('arcDash', G, 0, [rest0, [0.12, [['pelvis', Y, -0.5], ['spine_01', X, 0.4], ['Head', X, -0.25], ...feet, H('r', -0.4, 0.95, -0.4), H('l', 0.12, 1.2, 0.35)], [0, -0.3, -0.12]], [0.19, lunge(0), [0, -0.26, 0.18]], [0.38, lunge(0.04), [0, -0.24, 0.18]], [0.46, [['spine_01', X, 0.3], ...feet, H('r', -0.4, 1.0, 0.5), H('l', 0.35, 1.0, 0.1)], [0, -0.22, 0.08]], restAt(0.66)]);
  const hip = [['pelvis', Y, -0.65], ['spine_02', Y, -0.35], ['Head', Y, 0.8], ...feet, H('r', -0.36, 0.98, -0.02), H('l', -0.24, 1.04, 0.14, 0.4, -1, 0.3)];
  const thrust = z => [['pelvis', Y, 0.12], ['spine_01', X, 0.2], ['Head', X, -0.2], ['foot', 'l', 0.02, 0, 0.26], ['foot', 'r', 0, 0, -0.2], H('r', -0.055, 1.24, 0.66 + z), H('l', 0.055, 1.3, 0.66 + z)];
  author('cast', G, 0, [rest0, [0.1, hip, [-0.04, -0.2, -0.08]], [0.21, hip, [-0.05, -0.23, -0.1]], [0.27, thrust(0), [0, -0.17, 0.14]], [0.42, thrust(0.03), [0, -0.18, 0.15]], restAt(0.66)]);
  const cross = [['spine_01', X, 0.25], ['Head', X, -0.1], ...feet, H('r', 0.24, 1.42, 0.3, -0.5, -0.6, 0.4), H('l', -0.24, 1.36, 0.36, 0.5, -0.6, 0.4)];
  const wide = [['spine_01', X, -0.05], ['foot', 'l', 0.05, 0, 0.22], ['foot', 'r', 0, 0, -0.16], H('r', -0.78, 1.18, 0.22), H('l', 0.78, 1.18, 0.22)];
  const swept = [['spine_01', X, 0.3], ['Head', X, -0.25], ['foot', 'l', 0.05, 0, 0.22], ['foot', 'r', 0, 0, -0.16], H('r', -0.62, 0.9, -0.34), H('l', 0.62, 0.9, -0.34)];
  author('xslash', G, 0, [rest0, [0.14, cross, [0, -0.16, 0]], [0.42, cross, [0, -0.2, -0.04]], [0.49, wide, [0, -0.13, 0.1]], [0.57, swept, [0, -0.2, 0.14]], [0.66, swept, [0, -0.2, 0.14]], restAt(0.86)]);
  const over = [['spine_01', X, -0.35], ['spine_03', X, -0.15], ['Head', X, 0.1], ...feet, H('r', -0.07, 1.98, -0.16, -1, 0, 0.2), H('l', 0.07, 1.98, -0.16, 1, 0, 0.2)];
  const smash = [['spine_01', X, 0.75], ['spine_03', X, 0.2], ['Head', X, -0.5], ['foot', 'l', 0.05, 0, 0.12], ['foot', 'r', -0.04, 0, -0.08], H('r', -0.09, 0.28, 0.6, -1, 0, 0), H('l', 0.09, 0.28, 0.6, 1, 0, 0)];
  author('pound', G, 0, [rest0, [0.16, over, [0, 0, -0.04]], [0.34, over, [0, 0.03, -0.06]], [0.42, smash, [0, -0.4, 0.06]], [0.64, smash, [0, -0.41, 0.06]], restAt(0.98)]);
  author('spikes', G, 0, [rest0, [0.11, over, [0, 0.01, -0.05]], [0.23, smash, [0, -0.4, 0.06]], [0.42, smash, [0, -0.41, 0.06]], restAt(0.64)]);
  // Hand on the hilt, then one wide cut.
  const sheathe = y => [['pelvis', Y, 0.7], ['spine_01', X, 0.22], ['Head', Y, -0.6], ['foot', 'l', 0.05, 0, 0.2], ['foot', 'r', -0.03, 0, -0.12], H('r', 0.2, 1.05 + y, 0.2, -0.6, -0.5, 0.6), H('l', 0.24, 0.98, 0.04, 1, -0.4, -0.3)];
  const sever = r => [['pelvis', Y, -0.55], ['spine_01', X, 0.12], ['spine_02', Y, -0.3], ['Head', Y, 0.75], ['foot', 'l', 0.03, 0, 0.32], ['foot', 'r', 0, 0, -0.22], H('r', ...r), H('l', 0.26, 1.0, 0.0, 1, -0.3, -0.5)];
  author('crescent', G, 0, [rest0, [0.09, sheathe(0), [0, -0.18, -0.03]], [0.17, sheathe(0), [0, -0.21, -0.03]], [0.215, sever([-0.12, 1.36, 0.62]), [0, -0.18, 0.12]], [0.27, sever([-0.72, 1.42, 0.2]), [0, -0.18, 0.13]], [0.42, sever([-0.74, 1.4, 0.1]), [0, -0.18, 0.13]], restAt(0.6)]);
  // Round the head once, away, and then the haul back in.
  const swirl = g => [['pelvis', Y, 0.35], ['spine_01', X, -0.12], ['Head', Y, -0.3], ['foot', 'l', 0.05, 0, 0.12], ['foot', 'r', -0.04, 0, -0.1], H('r', -0.2 + Math.cos(g) * 0.2, 1.92, Math.sin(g) * 0.2), H('l', 0.2, 1.12, 0.28)];
  const haul = [['pelvis', Y, -0.3], ['spine_01', X, -0.2], ['Head', X, 0.12], ['Head', Y, 0.3], ['foot', 'l', 0.05, 0, 0.3], ['foot', 'r', -0.04, 0, -0.2], H('r', -0.26, 1.0, -0.02), H('l', 0.0, 1.12, 0.34)];
  author('hook2', G, 0, [rest0, [0.06, swirl(2.6), [0, -0.05, -0.04]], [0.12, swirl(5.2), [0, -0.05, -0.06]], [0.2, thrust(0), [0, -0.16, 0.12]], [0.4, thrust(0.02), [0, -0.17, 0.13]], [0.5, haul, [0, -0.2, -0.1]], [0.64, haul, [0, -0.2, -0.1]], restAt(0.8)]);
  // Palms to the ground, then drawing something up out of it.
  const claw = (y, z, l) => [['spine_01', X, l], ['Head', X, -l * 0.7], ['foot', 'l', 0.07, 0, 0.12], ['foot', 'r', -0.06, 0, -0.08], H('r', -0.26, y, z, 0, 1, 0.3), H('l', 0.26, y, z, 0, 1, 0.3)];
  author('grave', G, 0, [rest0, [0.1, claw(0.72, 0.4, 0.5), [0, -0.2, 0]], [0.22, claw(0.6, 0.45, 0.6), [0, -0.27, 0]], [0.42, claw(1.45, 0.42, -0.1), [0, -0.05, 0]], [0.52, claw(1.52, 0.38, -0.14), [0, -0.04, 0]], restAt(0.66)]);
  const grab = [['spine_01', X, 0.2], ['foot', 'l', 0, 0, 0.24], ['foot', 'r', 0, 0, -0.1], H('r', -0.16, 1.38, 0.58), H('l', 0.16, 1.38, 0.58)];
  author('grab', G, 0, [rest0, [0.13, grab, [0, -0.14, 0.1]], [0.2, grab, [0, -0.14, 0.1]], [0.36, [['pelvis', Y, 0.6], ['spine_02', Y, 0.7], ['spine_01', X, 0.3], ...feet, H('r', 0.32, 1.05, 0.5), H('l', 0.7, 1.0, 0.1)], [0, -0.2, 0]], restAt(0.75)]);

  // Moves picked by direction. `spin` turns the whole body; at() places things in the turned body's own frame.
  const inBody = a => (x, y, z) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
  const guardArms = (p, y = 1.36) => [H('r', ...p(-0.1, y, 0.3)), H('l', ...p(0.14, y - 0.03, 0.36))];
  const stand = p => [['leg', 'r', ...p(-0.13, 0.1, -0.12), ...p(-0.1, 0.1, 1)], ['leg', 'l', ...p(0.13, 0.1, 0.14), ...p(0.1, 0.1, 1)]];
  const low2 = [['spine_01', X, 0.42], ['spine_03', X, 0.12], ['Head', X, -0.42], ['foot', 'l', 0.05, 0, 0.08], ['foot', 'r', -0.05, 0, -0.06]];
  const ducked = k => [...low2, H('r', -0.1, 0.98 + k, 0.3), H('l', 0.12, 0.95 + k, 0.38)];
  author('duck', G, 0, [[0, ducked(0), [0, -0.46, -0.02]], [0.5, ducked(0.015), [0, -0.445, -0.02]], [1, ducked(0), [0, -0.46, -0.02]]]);
  const gut = [['pelvis', Y, 0.35], ...low2, ['spine_02', Y, 0.4], ['Head', Y, -0.5], H('r', -0.03, 0.86, 0.86), H('l', 0.2, 0.98, 0.22)];
  author('lowJab', G, 0, [[0, ducked(0), [0, -0.44, 0]], [0.05, [['pelvis', Y, -0.25], ...ducked(-0.04)], [0, -0.46, -0.04]], [0.1, gut, [0, -0.44, 0.08]], [0.16, gut, [0, -0.44, 0.08]], [0.32, ducked(0), [0, -0.44, 0]]]);
  const drive = [['pelvis', Y, 0.4], ['spine_01', X, 0.22], ['spine_02', Y, 0.35], ['Head', Y, -0.6], ['foot', 'l', 0.02, 0, 0.36], ['foot', 'r', 0, 0.03, -0.24], H('r', -0.02, 1.38, 0.95), H('l', 0.2, 1.28, 0.2)];
  author('stepPunch', G, 0, [rest0, [0.08, [['pelvis', Y, -0.35], ['spine_02', Y, -0.25], ['Head', Y, 0.45], ['foot', 'l', 0, 0.1, 0.2], ['foot', 'r', 0, 0, 0], H('r', -0.3, 1.25, -0.02), H('l', 0.12, 1.38, 0.42)], [0, -0.14, 0]], [0.16, drive, [0, -0.17, 0.12]], [0.24, drive, [0, -0.17, 0.12]], restAt(0.46)]);
  const spinArm = (a, r, lean = 0.1) => { const p = inBody(a); return [['pelvis', Y, a], ['spine_01', X, lean], ...stand(p), H('r', ...r), H('l', ...p(0.16, 1.3, 0.3))]; };
  author('spinFist', G, 0, [rest0, [0.07, spinArm(-1.3, inBody(-1.3)(0.05, 1.3, 0.3)), [0, -0.1, 0]], [0.15, spinArm(-2.9, inBody(-2.9)(0.02, 1.38, 0.32)), [0, -0.12, 0.02]], [0.23, spinArm(-4.35, [-0.1, 1.5, 0.86]), [0, -0.08, 0.08]], [0.31, spinArm(-4.9, [0.35, 1.45, 0.8]), [0, -0.08, 0.08]], [0.42, spinArm(-5.7, inBody(-5.7)(-0.2, 1.3, 0.35)), [0, -0.07, 0]], restAt(0.56)]);
  const chamber = p => [['pelvis', Y, 1.25], ['spine_01', X, -0.15], ['Head', Y, -1.0], ['leg', 'l', 0.02, 0.1, -0.02, 0.9, 0.1, 0.4], ['leg', 'r', -0.05, 0.95, 0.32, 0.7, 0.9, 0.2], H('r', -0.05, 1.25, 0.3), H('l', 0.3, 1.35, 0.1)];
  const thrustKick = [['pelvis', Y, 1.45], ['pelvis', X, -0.35], ['spine_01', X, -0.25], ['Head', Y, -1.1], ['leg', 'l', 0.02, 0.1, -0.04, 0.9, 0.1, 0.4], ['leg', 'r', -0.02, 1.02, 1.15, 0.6, 0.9, 0], H('r', -0.15, 1.1, 0.12), H('l', 0.3, 1.35, -0.1)];
  author('sideKick', G, 0, [rest0, [0.11, chamber(), [0, -0.03, 0]], [0.18, thrustKick, [0, -0.02, 0.1]], [0.27, thrustKick, [0, -0.02, 0.11]], [0.37, chamber(), [0, -0.03, 0.04]], restAt(0.54)]);
  const whirl = (a, foot, back = 0) => { const p = inBody(a); return [['pelvis', Y, a], ['pelvis', X, back * 0.6], ['spine_01', X, back], ['leg', 'r', 0, 0.1, 0, ...p(-0.1, 0.1, 1)], ['leg', 'l', ...foot, ...p(0.2, 0.6, 1)], ...guardArms(p)]; };
  author('spinKick', G, 0, [rest0, [0.07, whirl(1.4, inBody(1.4)(0.14, 0.12, 0.05)), [0, -0.1, 0]], [0.14, whirl(2.9, inBody(2.9)(0.2, 0.5, 0.05), -0.05), [0, -0.05, 0]], [0.22, whirl(4.3, [-0.3, 1.5, 0.95], -0.45), [0, -0.01, 0.02]], [0.3, whirl(4.95, [0.35, 1.45, 0.92], -0.45), [0, -0.01, 0.02]], [0.42, whirl(5.8, inBody(5.8)(0.2, 0.5, 0.2), -0.05), [0, -0.05, 0]], restAt(0.6)]);
  const scythe = (a, foot) => [['pelvis', Y, a], ['spine_01', X, 0.45], ['Head', X, -0.3], ['leg', 'l', 0.05, 0.1, 0.08, 0.5, 0.4, 1], ['leg', 'r', ...foot, -0.2, 1, 0.3], H('l', 0.42, 0.3, 0.1), H('r', -0.4, 0.75, -0.2)];
  author('sweep', G, 0, [[0, ducked(0), [0, -0.44, 0]], [0.09, scythe(-0.7, [-0.75, 0.1, 0.1]), [0, -0.56, 0]], [0.17, scythe(0.1, [-0.35, 0.09, 0.98]), [0, -0.58, 0.02]], [0.25, scythe(0.9, [0.35, 0.09, 0.98]), [0, -0.58, 0.02]], [0.35, scythe(1.2, [0.55, 0.1, 0.5]), [0, -0.54, 0]], [0.52, ducked(0), [0, -0.44, 0]]]);
  const knees = [['leg', 'r', -0.12, 0.6, -0.12, -0.1, 0.5, 1], ['leg', 'l', 0.12, 0.68, 0.1, 0.1, 0.5, 1]];
  const tucked = [['spine_01', X, 0.3], ['Head', X, -0.2], ...knees, H('r', -0.2, 1.2, 0.3), H('l', 0.22, 1.18, 0.34)];
  const reachUp = [['spine_01', X, 0.05], ['leg', 'r', -0.1, 0.02, -0.14], ['leg', 'l', 0.1, 0.06, 0.04], H('r', -0.28, 1.35, 0.25), H('l', 0.28, 1.4, 0.28)];
  author('leap', G, 0, [[0, reachUp, [0, 0, 0]], [0.13, tucked, [0, 0, 0]], [0.5, tucked, [0, 0, 0]], [0.68, reachUp, [0, -0.03, 0]], [0.9, reachUp, [0, -0.05, 0]]]);
  const drop = [['pelvis', Y, 0.35], ['spine_01', X, 0.55], ['Head', X, -0.3], ...knees, H('r', -0.03, 0.78, 0.8), H('l', 0.3, 1.15, 0.05)];
  author('airPunch', G, 0, [[0, tucked, [0, 0, 0]], [0.06, [['pelvis', Y, -0.3], ['spine_01', X, -0.1], ...knees, H('r', -0.3, 1.65, -0.05), H('l', 0.2, 1.3, 0.4)], [0, 0, 0]], [0.12, drop, [0, 0, 0]], [0.28, drop, [0, 0, 0]], [0.42, reachUp, [0, -0.03, 0]]]);

  // Heavy attacks: a long wind-up you can read, then everything behind one blow. It lands at 0.36 in the rules.
  const big = (n, wind, hit, thru, [w, h, u] = [[0, -0.16, -0.06], [0, -0.2, 0.14], [0, -0.2, 0.14]], mid) => author(n, G, 0, [rest0, [0.14, wind, w], [0.27, wind, [w[0], w[1] - 0.03, w[2] - 0.03]], ...(mid ? [[0.32, mid, [0, (w[1] + h[1]) / 2, (w[2] + h[2]) / 2]]] : []), [0.36, hit, h], [0.5, thru, u], [0.6, thru, u], restAt(0.84)]);
  const plant2 = [['foot', 'l', 0.05, 0, 0.28], ['foot', 'r', -0.03, 0, -0.2]], cocked = (r, l, y = -0.75) => [['pelvis', Y, y], ['spine_02', Y, y * 0.5], ['Head', Y, -y * 1.3], ...feet, H('r', ...r), H('l', ...l)];
  const flyKick = (y, foot, lean) => [['pelvis', Y, 1.35], ['pelvis', X, lean], ['spine_01', X, lean * 0.6], ['Head', Y, -1.05], ['leg', 'l', 0.05, y + 0.32, -0.1, 0.4, 0.2, 1], ['leg', 'r', ...foot, 0.6, 0.9, 0], H('r', -0.2, y + 1.1, 0.05), H('l', 0.34, y + 1.32, -0.05)];
  const heavies = {
    volt: () => { big('voltH', cocked([-0.42, 1.2, -0.38], [0.1, 1.4, 0.42]), [['pelvis', Y, 0.5], ['spine_01', X, 0.3], ['spine_02', Y, 0.4], ['Head', Y, -0.75], ...plant2, H('r', 0, 1.38, 1), H('l', 0.36, 1.1, -0.2)], [['pelvis', Y, 0.55], ['spine_01', X, 0.34], ['spine_02', Y, 0.42], ['Head', Y, -0.8], ...plant2, H('r', 0.03, 1.36, 0.98), H('l', 0.36, 1.1, -0.2)]);
      big('voltK', ducked(-0.05), flyKick(0.35, [0, 1.25, 1.2], -0.3), flyKick(0.12, [0, 1.15, 1.15], -0.28), [[0, -0.4, -0.05], [0, 0.32, 0.16], [0, 0.1, 0.2]]); },
    ember: () => { big('emberH', hip, thrust(0.04), thrust(0.02), [[-0.04, -0.24, -0.12], [0, -0.17, 0.18], [0, -0.18, 0.18]]);
      big('emberK', whirl(-0.8, inBody(-0.8)(0.14, 0.12, 0.05)), whirl(4.3, [-0.2, 1.4, 1], -0.4), whirl(5.2, [0.5, 1.35, 0.85], -0.4), [[0, -0.2, -0.02], [0, 0.05, 0.08], [0, 0.03, 0.08]], whirl(2.4, inBody(2.4)(0.25, 0.7, 0.1), -0.1)); },
    shade: () => { big('shadeH', cross, wide, swept, [[0, -0.26, -0.08], [0, -0.13, 0.14], [0, -0.2, 0.2]]);
      big('shadeK', ducked(-0.04), [['pelvis', X, -0.95], ['spine_01', X, -0.35], ['Head', X, 0.5], ['leg', 'r', -0.06, 1.5, 0.98, 0, 1, 0.2], ['leg', 'l', 0.12, 0.7, 0.7, 0, 1, 0.4], H('r', -0.5, 1.1, -0.5), H('l', 0.5, 1.1, -0.5)], [['pelvis', X, -1.3], ['spine_01', X, -0.4], ['Head', X, 0.3], ['leg', 'r', -0.06, 2.0, 0.45, 0, 1, 0.2], ['leg', 'l', 0.12, 1.2, 0.8, 0, 1, 0.4], H('r', -0.45, 0.7, -0.7), H('l', 0.45, 0.7, -0.7)], [[0, -0.42, -0.04], [0, 0.18, 0.06], [0, 0.3, -0.05]]); },
    titan: () => { big('titanH', over, smash, smash, [[0, 0.03, -0.08], [0, -0.36, 0.1], [0, -0.41, 0.1]]);
      const boot = (y, z, l) => [['pelvis', X, l], ['spine_01', X, -l * 0.6], ['leg', 'l', 0.08, 0.1, -0.06, 0.4, 0.1, 1], ['leg', 'r', -0.06, y, z, -0.1, 0.9, 0.6], H('r', -0.4, 1.2, 0.05), H('l', 0.4, 1.25, 0.1)]; big('titanK', boot(0.95, 0.3, -0.1), boot(1.12, 1.12, -0.3), boot(1.08, 1.1, -0.3), [[0, -0.02, -0.06], [0, -0.04, 0.14], [0, -0.05, 0.15]]); },
    frost: () => { big('frostH', low, high, high, [[0, -0.32, -0.02], [0, 0.06, 0.12], [0, 0.05, 0.12]]);
      const axe = (y, z, l) => [['pelvis', X, l], ['spine_01', X, -l * 0.5], ['leg', 'l', 0.08, 0.1, -0.04, 0.4, 0.1, 1], ['leg', 'r', -0.05, y, z, 0, 0.8, 0.8], H('r', -0.5, 1.25, -0.05), H('l', 0.5, 1.25, 0)]; big('frostK', axe(1.92, 0.42, -0.35), axe(1.15, 1.02, -0.25), axe(0.35, 0.8, 0.05), [[0, 0.02, 0], [0, 0, 0.12], [0, -0.12, 0.16]]); },
    ronin: () => { big('roninH', spinArm(0.6, inBody(0.6)(-0.05, 1.3, 0.3)), spinArm(-4.35, [-0.08, 1.45, 0.9]), spinArm(-5.1, [0.5, 1.4, 0.7]), [[0, -0.18, -0.03], [0, -0.1, 0.12], [0, -0.1, 0.12]], spinArm(-2.4, inBody(-2.4)(0.02, 1.36, 0.32)));
      big('roninK', chamber(), thrustKick, thrustKick, [[0, -0.08, -0.05], [0, -0.02, 0.16], [0, -0.02, 0.16]]); },
    reaver: () => { big('reaverH', cocked([-0.78, 1.5, -0.32], [0.2, 1.3, 0.35], -0.9), [['pelvis', Y, 0.4], ['spine_01', X, 0.35], ['spine_02', Y, 0.45], ['Head', Y, -0.7], ...plant2, H('r', -0.05, 1.32, 0.78, -1, 0.3, 0), H('l', 0.42, 1.0, -0.15)], [['pelvis', Y, 0.8], ['spine_01', X, 0.5], ['spine_02', Y, 0.6], ['Head', Y, -1.1], ...plant2, H('r', 0.5, 0.95, 0.42, -1, 0.3, 0), H('l', 0.42, 1.0, -0.25)]);
      const kneeP = (y, k) => [['pelvis', X, -0.25 * k], ['spine_01', X, 0.25], ['leg', 'l', 0.08, y, -0.12, 0.2, 0.1, 1], ['leg', 'r', -0.06, y + 0.72, 0.14, -0.05, 0.9, 1], H('r', -0.14, 1.25 + y - 0.2 * k, 0.3), H('l', 0.14, 1.25 + y - 0.2 * k, 0.3)]; big('reaverK', [...ducked(0.2).slice(0, -2), H('r', -0.18, 1.45, 0.62), H('l', 0.18, 1.45, 0.62)], kneeP(0.36, 1), kneeP(0.22, 1), [[0, -0.28, -0.04], [0, 0.24, 0.42], [0, 0.12, 0.42]]); },
    hex: () => { big('hexH', [['spine_01', X, -0.3], ['Head', X, 0.1], ...feet, H('r', -0.5, 1.95, -0.1, -1, 0, 0.2), H('l', 0.5, 1.95, -0.1, 1, 0, 0.2)], [['spine_01', X, 0.35], ['Head', X, -0.3], ...plant2, H('r', -0.14, 1.35, 0.72, -1, 0.3, 0), H('l', 0.14, 1.35, 0.72, 1, 0.3, 0)], [['spine_01', X, 0.6], ['Head', X, -0.5], ...plant2, H('r', 0.24, 0.8, 0.5, -1, 0.3, 0), H('l', -0.24, 0.85, 0.55, 1, 0.3, 0)], [[0, 0.02, -0.06], [0, -0.16, 0.16], [0, -0.24, 0.16]]);
      big('hexK', whirl(-1, inBody(-1)(0.14, 0.2, 0.05)), whirl(4.3, [-0.2, 1.5, 0.96], -0.5), whirl(5.4, [0.55, 1.6, 0.7], -0.5), [[0, 0.02, 0], [0, 0.2, 0.1], [0, 0.16, 0.1]], whirl(2.2, inBody(2.2)(0.25, 0.8, 0.1), -0.15)); },
    msa: () => { const ram = (z, y) => [['pelvis', Y, -0.55], ['spine_01', X, 0.3], ['Head', Y, 0.5], ['Head', X, -0.2], ['foot', 'l', 0.02, 0, 0.36], ['foot', 'r', 0, 0.02, -0.26], H('l', 0.02, y, z, 1, -0.4, 0), H('r', -0.38, 1.02, -0.1)]; big('msaH', cocked([-0.32, 1.1, 0], [0.12, 1.25, 0.18], 0.55), ram(0.72, 1.32), ram(0.74, 1.32), [[0, -0.2, -0.12], [0, -0.2, 0.2], [0, -0.2, 0.21]]);
      big('msaK', chamber(), flyKick(0.2, [0, 1.15, 1.2], -0.3), flyKick(0.12, [0, 1.12, 1.18], -0.3), [[0, -0.14, -0.06], [0, 0.16, 0.2], [0, 0.08, 0.24]]); },
  };
  heavies.baba = () => { const nod = (l, h, z) => [['pelvis', X, l * 0.4], ['spine_01', X, l], ['spine_03', X, l * 0.5], ['Head', X, h], ...plant2, H('r', -0.3, 1.0, z), H('l', 0.3, 1.0, z)]; big('babaH', [['spine_01', X, -0.45], ['spine_03', X, -0.2], ['Head', X, -0.35], ...feet, H('r', -0.14, 1.32, 0.42), H('l', 0.14, 1.32, 0.42)], nod(0.55, 0.3, -0.25), nod(0.62, 0.35, -0.3), [[0, -0.1, -0.14], [0, -0.12, 0.34], [0, -0.16, 0.36]]);
    const lotusKick = (y, l) => [['pelvis', X, l], ['spine_01', X, -l * 0.7], ['leg', 'l', -0.1, 0.78 + y, 0.46, 0.7, 0.3, 1], ['leg', 'r', 0.1, 0.74 + y, 0.52, -0.7, 0.3, 1], H('r', -0.035, 1.3 + y, 0.28, -1, -0.4, 0), H('l', 0.035, 1.3 + y, 0.28, 1, -0.4, 0)]; big('babaK', ducked(0), lotusKick(0.3, -0.35), lotusKick(0.14, -0.2), [[0, -0.4, -0.06], [0, 0.3, 0.42], [0, 0.12, 0.46]]); };
  for (const w of who) heavies[w]?.();
  // Throws. Hands stay on whoever is being thrown, along the path the rules use.
  { const hold = [['spine_01', X, 0.16], ['foot', 'l', 0, 0, 0.2], ['foot', 'r', 0, 0, -0.12], H('r', -0.15, 1.36, 0.56), H('l', 0.15, 1.36, 0.56)], hs = [0, -0.1, 0.06], round = (a, lean, x, y, z) => { const p = inBody(a), s = Math.cos(a); return [['pelvis', Y, a], ['spine_01', X, lean * s], ['spine_01', Z, -lean * Math.sin(a)], ...stand(p), H('r', ...p(-x, y, z)), H('l', ...p(x, y, z))]; };
    const T = {
      slam: d => [[0.42, hold, [0, -0.2, 0]], [0.68, over, [0, 0, -0.03]], [0.86, over, [0, 0.03, -0.06]], [1.0, smash, [0, -0.38, 0.06]], [1.16, smash, [0, -0.4, 0.06]]],
      over: d => [[0.42, round(0.5, 0.2, 0.15, 1.3, 0.5), [0, -0.18, 0]], [0.56, round(1.5, 0.4, 0.14, 1.5, 0.3), [0, -0.2, 0]], [0.7, round(2.6, 0.5, 0.13, 1.55, 0.3), [0, -0.12, 0]], [0.9, round(3.1, 0.9, 0.13, 0.55, 0.66), [0, -0.3, 0]], [1.04, round(3.1, 0.85, 0.13, 0.55, 0.66), [0, -0.3, 0]], [1.2, round(1.4, 0.2, 0.15, 1.2, 0.35), [0, -0.1, 0]]],
      hip: d => [[0.42, round(-0.4, 0.15, 0.17, 1.3, 0.5), [0, -0.16, 0]], [0.56, round(-1.4, 0.35, 0.18, 1.25, 0.46), [0, -0.2, 0]], [0.7, round(-2.2, 0.45, 0.16, 1.15, 0.5), [0, -0.18, 0]], [0.86, round(-2.9, 0.8, 0.14, 0.6, 0.66), [0, -0.3, 0]], [1.0, round(-2.9, 0.75, 0.14, 0.62, 0.64), [0, -0.3, 0]], [1.15, round(-1.3, 0.2, 0.15, 1.2, 0.35), [0, -0.1, 0]]],
      spin: d => [[0.42, hold, [0, -0.2, 0]], ...Array.from({ length: 10 }, (_, i) => { const t = 0.5 + i * 0.08, P = THROWS.spin.path; let j = 1; while (j < 5 && t > P[j][0]) j++; const u = (t - P[j - 1][0]) / (P[j][0] - P[j - 1][0]), a = P[j - 1][1] + (P[j][1] - P[j - 1][1]) * u; return [t, round(a, -0.28, 0.12, 1.05, 0.55), [0, -0.12, 0]]; }), [1.24, round(12.566, 0.3, 0.2, 1.3, 0.6), [0, -0.1, 0.08]], [1.38, round(12.566, 0.35, 0.28, 1.25, 0.62), [0, -0.12, 0.08]]],
      lift: d => { const up = y => [['spine_01', X, -0.12], ['spine_02', Y, 0.25], ['Head', X, -0.15], ...plant2, H('r', -0.05, y, 0.52), H('l', 0.42, 0.95, -0.12)]; return [[0.42, hold, [0, -0.16, 0]], [0.6, up(1.82), [0, -0.03, 0]], [0.88, up(1.88), [0, -0.02, -0.02]], [1.04, [['pelvis', Y, 0.2], ['spine_01', X, 0.8], ['spine_03', X, 0.2], ['Head', X, -0.5], ...plant2, H('r', -0.04, 0.42, 0.72), H('l', 0.45, 0.8, -0.1)], [0, -0.36, 0.08]], [1.2, [['pelvis', Y, 0.2], ['spine_01', X, 0.8], ['spine_03', X, 0.2], ['Head', X, -0.5], ...plant2, H('r', -0.04, 0.42, 0.72), H('l', 0.45, 0.8, -0.1)], [0, -0.37, 0.08]]]; },
      trip: d => [[0.42, hold, [0, -0.14, 0]], [0.52, [['spine_01', X, 0.2], ['pelvis', Y, -0.3], ['leg', 'r', 0.22, 0.14, 0.62, 0, 0.5, 1], ['foot', 'l', 0.05, 0, 0.05], H('r', -0.12, 1.32, 0.62), H('l', 0.16, 1.36, 0.6)], [0, -0.14, 0.04]], [0.7, [['spine_01', X, 0.72], ['Head', X, -0.4], ['pelvis', Y, -0.2], ['leg', 'r', 0.05, 0.12, -0.35, 0, 0.3, 1], ['foot', 'l', 0.05, 0, 0.22], H('r', -0.1, 0.55, 0.74), H('l', 0.16, 0.58, 0.7)], [0, -0.32, 0.1]], [0.86, [['spine_01', X, 0.7], ['Head', X, -0.4], ['pelvis', Y, -0.2], ['leg', 'r', 0.02, 0.12, -0.38, 0, 0.3, 1], ['foot', 'l', 0.05, 0, 0.22], H('r', -0.1, 0.55, 0.74), H('l', 0.16, 0.58, 0.7)], [0, -0.33, 0.1]]],
    };
    for (const w of who) author(w + 'G', G, 0, [[0, hold, hs], [0.12, hold, [0, -0.12, 0.08]], [0.26, hold, [0, -0.15, 0.03]], ...T[THROW[w]](), restAt(THROWS[THROW[w]].dur)]);
    // Caught by the collar: hands at the grip, feet kicking.
    const kickAt = k => [['Head', X, -0.12], ['spine_01', X, 0.06], ['leg', 'l', 0.12, 0.12 + k * 0.14, k * 0.16, 0.2, 0.2, 1], ['leg', 'r', -0.12, 0.26 - k * 0.14, 0.16 - k * 0.16, -0.2, 0.2, 1], H('r', -0.12, 1.34 + k * 0.03, 0.26), H('l', 0.12, 1.37 - k * 0.03, 0.26)]; author('held', G, 0, [[0, kickAt(0), [0, -0.02, 0]], [0.16, kickAt(1), [0, 0, 0]], [0.32, kickAt(0), [0, -0.02, 0]]]);
  }
  // Ways of standing and walking that belong to one person only.
  const own = [], manner = (c, keys) => { author(`guard-${c}`, G, 0, keys); own.push(c); }, gaits = () => { for (const c of own)
    for (const n of ['run', 'stepL', 'stepR', 'stepB']) {
      const base = out[n], d = base.duration, k = d / 0.9, tr = out[`guard-${c}`].tracks.filter(t => /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky|Head|neck)/.test(t.name)).map(t => { const q = t.clone(), m = Array.from(q.times).filter(x => x <= 0.901).length, z = q.getValueSize(); q.times = q.times.slice(0, m).map(x => x * k); q.values = q.values.slice(0, m * z); return q; }), has = new Set(tr.map(t => t.name));
      out[`${n}-${c}`] = new THREE.AnimationClip(`${n}-${c}`, d, [...base.tracks.filter(t => !has.has(t.name)).map(t => t.clone()), ...tr]);
    }
  };
  // Hung from strings by the wrists: whoever is up there dances whether they like it or not.
  { const hang = (a, b, l, r, h) => [['open', 0.7], ['spine_01', Z, h * 0.25], ['spine_01', X, 0.05], ['Head', X, 0.35], ['Head', Z, h], H('r', -0.34, a, 0.12, -1, 0, 0), H('l', 0.34, b, 0.12, 1, 0, 0), ['leg', 'r', -0.2, r, 0.12, -0.6, 0.4, 1], ['leg', 'l', 0.2, l, 0.12, 0.6, 0.4, 1]];
    author('puppet', G, 0, [[0, hang(1.95, 1.5, 0.12, 0.5, 0.4), [0, 0, 0]], [0.12, hang(1.95, 1.5, 0.12, 0.5, 0.4), [0, 0, 0]], [0.2, hang(1.35, 1.98, 0.55, 0.1, -0.5), [0, 0.03, 0]], [0.36, hang(1.35, 1.98, 0.55, 0.1, -0.5), [0, 0, 0]], [0.44, hang(1.98, 1.95, 0.3, 0.32, 0.1), [0, 0.04, 0]], [0.56, hang(1.98, 1.95, 0.3, 0.32, 0.1), [0, 0, 0]], [0.64, hang(1.95, 1.5, 0.12, 0.5, 0.4), [0, 0, 0]]]); }
  if (who.includes('hex')) {
    // Hunched, fingers spread, never quite still: a thing wearing a woman.
    const claw2 = (k, z) => [...crouch(1.15 + k * 0.12), ['open', 0.62], ['spine_01', X, 0.3 + k * 0.03], ['spine_03', X, 0.12], ['Head', X, -0.4], ['Head', Z, z], H('r', -0.4, 1.36 + k * 0.05, 0.38, -1, -0.1, 0), H('l', 0.38, 1.2 - k * 0.05, 0.46, 1, -0.1, 0)];
    manner('hex', [[0, claw2(0, 0.24), [0, -0.1, 0]], [0.45, claw2(1, 0.28), [0.014, -0.125, 0]], [0.9, claw2(0, 0.2), [0, -0.1, 0]], [1.0, claw2(0.2, -0.3), [0, -0.1, 0]], [1.35, claw2(1, -0.24), [-0.014, -0.125, 0]], [1.7, claw2(0.2, -0.28), [0, -0.1, 0]], [1.8, claw2(0, 0.24), [0, -0.1, 0]]]);
    const call = (y, z, l, r) => [['open', 0.6], ['spine_01', X, l], ['Head', X, -l * 0.7 - 0.12], ['Head', Z, r], ['foot', 'l', 0.07, 0, 0.12], ['foot', 'r', -0.06, 0, -0.08], H('r', -0.3, y, z, 0, 1, 0.3), H('l', 0.3, y, z, 0, 1, 0.3)];
    author('grave-hex', G, 0, [rest0, [0.1, call(0.7, 0.4, 0.55, 0.5), [0, -0.22, 0]], [0.22, call(0.55, 0.45, 0.65, -0.5), [0, -0.3, 0]], [0.42, call(1.7, 0.36, -0.3, 0.55), [0, -0.03, 0]], [0.52, call(1.78, 0.3, -0.36, -0.4), [0, -0.02, 0]], restAt(0.66)]);
  }
  if (who.includes('doll')) {
    const poise = (k, z, a = 0, b = 0) => [...crouch(0.45), ['open', 0.9], ['thigh_l', Y, -0.18], ['thigh_r', Y, 0.18], ['spine_01', Z, -z * 0.22], ['spine_01', X, 0.04], ['Head', Z, z], ['Head', X, 0.12], H('r', -0.33, 1.08 + k * 0.03 + a, 0.24, -1, 0.35, -0.3), H('l', 0.36, 1.26 - k * 0.03 + b, 0.2, 1, 0.35, -0.3)];
    manner('doll', [[0, poise(0, 0.42), [0, -0.03, 0]], [0.45, poise(1, 0.42), [0.01, -0.035, 0]], [0.9, poise(0, 0.36), [0, -0.03, 0]], [1.0, poise(0, -0.38, 0.2, -0.16), [0, -0.03, 0]], [1.35, poise(1, -0.38, 0.2, -0.16), [-0.01, -0.035, 0]], [1.7, poise(0, -0.34, 0.2, -0.16), [0, -0.03, 0]], [1.8, poise(0, 0.42), [0, -0.03, 0]]]);
    // Arms like two sticks on a pin: flung, not thrown.
    const st = [0, poise(0, 0.3), [0, -0.03, 0]], en = t => [t, poise(0, 0.3), [0, -0.03, 0]], swat = (k, up) => { const s = k === 'l' ? 1 : -1, o = k === 'l' ? 'r' : 'l'; return [['open', 1], ['pelvis', Y, -s * (up ? -0.4 : 0.5)], ['spine_02', Y, -s * (up ? -0.3 : 0.35)], ['Head', Y, s * (up ? -0.6 : 0.8)], ['Head', Z, s * (up ? 0.6 : -0.7)], ...feet, H(k, ...(up ? [s * 0.45, 1.92, -0.12] : [s * 0.02, 1.42, 0.82]), s, 0, 0), H(o, -s * 0.42, 0.9, -0.18, -s, 0, 0)]; };
    author('Punch_Jab-doll', G, 0, [st, [0.1, swat('l', 1), [0, -0.04, -0.04]], [0.218, swat('l', 0), [0, -0.1, 0.1]], [0.32, swat('l', 0), [0, -0.1, 0.1]], en(0.7)]);
    author('Punch_Cross-doll', G, 0, [st, [0.13, swat('r', 1), [0, -0.04, -0.04]], [0.272, swat('r', 0), [0, -0.1, 0.12]], [0.38, swat('r', 0), [0, -0.1, 0.12]], en(0.8)]);
    const clap = (w, y, z, h, l) => [['open', 1], ['spine_01', X, l], ['Head', Z, h], ['Head', X, -l], ...feet, H('r', -w, y, z, -1, 0.2, 0), H('l', w, y, z, 1, 0.2, 0)];
    author('hook-doll', G, 0, [st, [0.15, clap(0.78, 1.5, 0.05, 0.7, -0.2), [0, -0.02, -0.06]], [0.29, clap(0.07, 1.42, 0.74, -0.8, 0.22), [0, -0.12, 0.16]], [0.42, clap(0.07, 1.42, 0.74, -0.8, 0.22), [0, -0.12, 0.16]], en(0.82)]);
    const peg = (y, z, l) => [['open', 1], ['pelvis', X, l], ['spine_01', X, l * 0.5], ['Head', X, -l], ['Head', Z, 0.6], ['leg', 'l', 0.06, 0.1, -0.02, 0.3, 0.1, 1], ['leg', 'r', -0.05, y, z, -0.6, 0.6, 0.4], H('r', -0.5, 0.95, -0.3, -1, 0, 0), H('l', 0.5, 0.95, -0.3, 1, 0, 0)];
    author('kick-doll', G, 0, [st, [0.14, peg(0.2, -0.5, 0.15), [0, -0.02, 0]], [0.264, peg(1.18, 1.0, -0.38), [0, 0, 0.06]], [0.36, peg(1.18, 1.0, -0.38), [0, 0, 0.06]], en(0.72)]);
    // Down on all fours, elbows and knees higher than her back, the face still turned up at you.
    const crawl = k => [['open', 1], ['pelvis', X, 0.95], ['spine_01', X, 0.32], ['spine_03', X, 0.1], ['neck_01', X, -0.75], ['Head', X, -0.75], ['Head', Z, k ? 0.85 : -0.7], H('r', -0.42, k ? 0.07 : 0.2, k ? 0.86 : 0.5, -1, 0.9, 0), H('l', 0.42, k ? 0.2 : 0.07, k ? 0.5 : 0.86, 1, 0.9, 0), ['leg', 'r', -0.42, 0.09, k ? -0.62 : -0.25, -1, 0.9, 0.3], ['leg', 'l', 0.42, 0.09, k ? -0.25 : -0.62, 1, 0.9, 0.3]], down = [0, -0.56, -0.12];
    const loom = z => [['open', 0.75], ['spine_01', X, -0.18], ['Head', Z, z], ['Head', X, 0.2], ...feet, H('r', -0.3, 1.78, 0.42, -1, 0.3, 0), H('l', 0.3, 1.78, 0.42, 1, 0.3, 0)];
    author('dollCrawl', G, 0, [rest0, [0.1, crawl(0), [0, -0.5, -0.1]], ...[0, 1, 0, 1, 0, 1, 0, 1].map((k, i) => [0.16 + i * 0.05, crawl(k), down]), [0.62, loom(1.0), [0, -0.12, 0]], [0.7, loom(-0.9), [0, -0.1, 0]], en(0.86)]);
    author('crawl', G, 0, [[0, crawl(0), down], [0.14, crawl(1), down], [0.28, crawl(0), down]]);
    author('loom', G, 0, [[0, loom(0.9), [0, -0.05, 0]], [0.5, loom(0.95), [0, -0.05, 0]]]);
    // Everything goes round except the face.
    const top = a => { const p = inBody(a); return [['open', 1], ['pelvis', Y, a], ['spine_01', X, 0.04], ...stand(p), ['Head', Y, -a], H('r', ...p(-0.82, 1.4, 0), 0, -1, 0), H('l', ...p(0.82, 1.4, 0), 0, -1, 0)]; };
    author('dollH', G, 0, [st, [0.14, top(-5.7), [0, -0.12, -0.05]], [0.22, top(-5.2), [0, -0.12, -0.05]], [0.27, top(-3.6), [0, -0.05, 0]], [0.31, top(-1.6), [0, -0.03, 0.05]], [0.335, top(0), [0, -0.03, 0.1]], [0.36, top(1.45), [0, -0.05, 0.14]], [0.41, top(3), [0, -0.05, 0.14]], [0.46, top(4.5), [0, -0.05, 0.14]], [0.53, top(5.7), [0, -0.06, 0.12]], [0.62, top(6.28), [0, -0.06, 0.06]], en(0.84)]);
    // Her back folds the wrong way and the leg comes over the top.
    const snapL = (l, y, z, h) => [['open', 1], ['pelvis', X, l], ['spine_01', X, l * 0.8], ['spine_03', X, l * 0.4], ['Head', X, h], ['Head', Z, 0.5], ['leg', 'l', 0.07, 0.1, -0.06, 0.3, 0.1, 1], ['leg', 'r', -0.05, y, z, -0.5, 0.7, 0.4], H('r', -0.55, 1.0, -0.5, -1, 0, 0), H('l', 0.55, 1.0, -0.5, 1, 0, 0)];
    author('dollK', G, 0, [st, [0.14, snapL(0.45, 0.75, -0.75, -0.6), [0, -0.04, -0.05]], [0.27, snapL(0.55, 0.9, -0.72, -0.8), [0, -0.05, -0.08]], [0.36, snapL(-0.5, 1.25, 1.02, 0.7), [0, 0.02, 0.12]], [0.46, snapL(-0.8, 1.9, 0.5, 1.1), [0, 0.02, 0.1]], [0.58, snapL(-0.85, 1.95, 0.42, 1.2), [0, 0.02, 0.08]], en(0.84)]);
  }
  // Win and lose scenes: one of each per fighter.
  // Baba: sitting cross-legged on nothing at all, and the ring he throws.
  { const S = out.Idle_Loop, legs = [['leg', 'l', -0.17, 0.86, 0.26, 1, 0.15, 0.7], ['leg', 'r', 0.17, 0.83, 0.33, -1, 0.15, 0.7]], om = (h = 0.08) => [['Head', X, h], ...legs, H('r', -0.4, 0.98, 0.3), H('l', 0.4, 0.98, 0.3)], pray = (h = 0.1, l = legs) => [['Head', X, h], ...l, H('r', -0.035, 1.3, 0.27, -1, -0.4, 0), H('l', 0.035, 1.3, 0.27, 1, -0.4, 0)], flat0 = [['foot', 'l', 0.05, 0, 0.05], ['foot', 'r', -0.05, 0, 0]], bless = [['Head', X, -0.05], ...flat0, H('r', -0.3, 1.52, 0.34), H('l', 0.27, 1.0, 0.04, 1, 0, -0.6)];
    const haha = k => [['spine_01', X, -0.08 + k * 0.2], ['Head', X, -0.35 + k * 0.2], ...legs, H('r', -0.12, 1.06, 0.26), H('l', 0.14, 1.02, 0.26)], none = [0, 0, 0];
    author('lotus', S, 0, [[0, om(), none], [1.1, om(0.05), [0, 0.012, 0]], [2.2, om(), none]]);
    author('lotusPalm', S, 0, [[0, om(0), none], [0.3, [['Head', X, -0.2], ...legs, H('r', -0.22, 1.95, 0.2), H('l', 0.4, 0.98, 0.3)], none], [0.75, [['Head', X, -0.2], ...legs, H('r', -0.22, 1.98, 0.2), H('l', 0.4, 0.98, 0.3)], none], [0.9, [['Head', X, 0.15], ['spine_01', X, 0.2], ...legs, H('r', -0.2, 0.86, 0.6), H('l', 0.4, 0.98, 0.3)], none], [1.7, [['Head', X, 0.12], ['spine_01', X, 0.18], ...legs, H('r', -0.2, 0.86, 0.6), H('l', 0.4, 0.98, 0.3)], none], [2.3, om(), none]]);
    author('inBaba', S, 0, [[0, om(0.25), none], [1.0, om(0.2), none], [1.3, om(-0.1), none], [1.7, om(-0.1), none], [2.02, pray(0.05, flat0), [0, -0.12, 0]], [2.3, pray(0.2, flat0), [0, -0.02, 0]], [2.75, bless, none], [3.4, bless, none]]);
    author('winBaba', S, 0, [[0, [], none], [0.4, pray(0.15, flat0), none], [0.9, pray(0.1), none], [1.6, om(), none], [2.5, om(), none], ...[0, 1, 0, 1, 0, 1, 0, 1, 0, 1].map((k, i) => [2.75 + i * 0.15, haha(k), none]), [4.4, haha(0), none]]);
    author('loseBaba', S, 0, [[0, [['spine_01', X, 0.35], ...om(0.45)], none], [0.9, [['spine_01', X, 0.3], ...om(0.4)], none], [1.6, pray(0.05), none], [4.4, pray(0.12), none]]);
    const ringUp = [['spine_01', X, -0.1], ['Head', X, -0.1], ['pelvis', Y, -0.35], ...feet, H('r', -0.26, 1.98, -0.02), H('l', 0.2, 1.2, 0.4)], away = z => [['pelvis', Y, 0.35], ['spine_01', X, 0.22], ['Head', X, -0.2], ['foot', 'l', 0.03, 0, 0.3], ['foot', 'r', 0, 0, -0.2], H('r', 0.0, 1.34, 0.82 + z), H('l', 0.36, 1.05, -0.12)];
    author('wheel', G, 0, [rest0, [0.08, ringUp, [0, -0.06, -0.04]], [0.15, ringUp, [0, -0.08, -0.07]], [0.2, away(0), [0, -0.17, 0.13]], [0.34, away(0.02), [0, -0.17, 0.13]], restAt(0.62)]);
  }
  const S = out.Idle_Loop, KN = out.Fixing_Kneeling, kn = [KN, 1.6], still = [0, [], [0, 0, 0]];
  const fist = y => [['Head', X, -0.4], ['spine_03', X, -0.12], ['foot', 'l', 0.1, 0, 0.04], ['foot', 'r', -0.08, 0, 0], H('r', -0.2, 2.02 + y, 0.02, -1, 0, 0), H('l', 0.36, 0.94, 0.06)];
  const point = [['pelvis', Y, 0.3], ['Head', Y, -0.25], ['foot', 'l', 0.1, 0, 0.05], ['foot', 'r', -0.08, 0, 0], H('r', -0.12, 1.42, 0.68), H('l', 0.33, 1.0, -0.02, 1, 0, -0.6)];
  author('winVolt', S, 0, [still, [0.35, [['spine_01', X, 0.25], ...feet, H('r', -0.25, 0.95, 0.25), H('l', 0.25, 0.95, 0.25)], [0, -0.14, 0]], [0.62, fist(0), [0, -0.02, 0]], [1.7, fist(0.02), [0, -0.01, 0]], [2.05, point, [0, -0.02, 0]], [3.2, point, [0, -0.03, 0]], [4.4, point, [0, -0.02, 0]]]);
  const palm = y => [['pelvis', Y, -0.2], ['Head', X, 0.22], ['Head', Y, -0.15], ['foot', 'l', 0.05, 0, 0.06], ['foot', 'r', -0.04, 0, 0], H('r', -0.2, 1.24 + y, 0.4, -0.5, -1, 0), H('l', 0.27, 1.0, 0.02, 1, 0, -0.6)];
  const flick = [['pelvis', Y, 0.25], ['Head', X, -0.12], ['foot', 'l', 0.05, 0, 0.06], ['foot', 'r', -0.04, 0, 0], H('r', -0.66, 1.3, 0.22), H('l', 0.27, 1.0, 0.02, 1, 0, -0.6)];
  const cool = [['pelvis', Y, 0.25], ['Head', X, -0.1], ['Head', Y, -0.2], ['foot', 'l', 0.05, 0, 0.06], ['foot', 'r', -0.04, 0, 0], H('r', -0.27, 1.0, 0.02, -1, 0, -0.6), H('l', 0.27, 1.0, 0.02, 1, 0, -0.6)];
  author('winEmber', S, 0, [still, [0.45, palm(0), [0.02, -0.02, 0]], [1.1, palm(0.03), [0.02, -0.02, 0]], [1.7, palm(0), [0.02, -0.02, 0]], [1.88, flick, [0, -0.02, 0]], [2.2, flick, [0, -0.02, 0]], [2.65, cool, [0.03, -0.01, 0]], [4.4, cool, [0.03, -0.015, 0]]]);
  const low1 = up => [['spine_01', X, 0.5], ['Head', X, up], ['foot', 'l', 0.12, 0, 0.32], ['foot', 'r', -0.1, 0, -0.3], H('r', -0.72, 0.78, -0.1), H('l', 0.5, 0.72, 0.45)];
  author('winShade', S, 0, [still, [0.25, cross, [0, -0.1, 0]], [0.6, cross, [0, -0.12, 0]], [0.72, wide, [0, -0.1, 0]], [0.9, swept, [0, -0.2, 0]], [1.3, low1(0.35), [0, -0.4, 0]], [2.1, low1(0.35), [0, -0.41, 0]], [2.45, low1(-0.5), [0, -0.4, 0]], [4.4, low1(-0.52), [0, -0.415, 0]]]);
  const chest = k => [['spine_01', X, -0.12], ['Head', X, -0.25], ['foot', 'l', 0.14, 0, 0.03], ['foot', 'r', -0.14, 0, 0], H('r', ...(k ? [-0.07, 1.32, 0.24] : [-0.55, 1.3, 0.3])), H('l', ...(k ? [0.55, 1.3, 0.3] : [0.07, 1.32, 0.24]))];
  const flex = k => [['spine_01', X, -0.2 - k], ['Head', X, -0.42 - k], ['foot', 'l', 0.16, 0, 0.03], ['foot', 'r', -0.16, 0, 0], H('r', -0.5, 1.74, 0.04, -1, -0.4, 0), H('l', 0.5, 1.74, 0.04, 1, -0.4, 0)];
  author('winTitan', S, 0, [still, ...[0, 1, 2, 3, 4, 5].map(i => [0.35 + i * 0.19, chest(i % 2), [0, -0.05, 0]]), [1.65, [['spine_01', X, 0.4], ...feet, H('r', -0.3, 0.8, 0.35), H('l', 0.3, 0.8, 0.35)], [0, -0.18, 0]], [1.95, flex(0), [0, -0.04, 0]], [2.6, flex(0.06), [0, -0.05, 0]], [3.2, flex(0), [0, -0.04, 0]], [4.4, flex(0.05), [0, -0.05, 0]]]);
  // Emotes: short, and they start and end standing easy.
  const easy = [['foot', 'l', 0.06, 0, 0.05], ['foot', 'r', -0.06, 0, 0]], hipL = H('l', 0.27, 1.0, 0.02, 1, 0, -0.6);
  const call = k => [['pelvis', Y, 0.2], ['Head', X, -0.12 - k * 0.06], ...easy, H('r', -0.2, k ? 1.4 : 1.3, k ? 0.42 : 0.66, -0.5, -1, 0), hipL];
  author('em_come', S, 0, [still, [0.28, call(0), [0, -0.03, 0]], ...[1, 0, 1, 0, 1].map((k, i) => [0.44 + i * 0.17, call(k), [0, -0.03, 0]]), [1.4, call(0), [0, -0.03, 0]], [1.75, [], [0, 0, 0]]]);
  const haha = k => [['spine_01', X, 0.1 + k * 0.16], ['spine_03', X, k * 0.1], ['Head', X, -0.3 + k * 0.22], ...easy, H('r', -0.06, 1.1, 0.24), H('l', 0.12, 1.06, 0.22)];
  author('em_laugh', S, 0, [still, [0.22, haha(0), [0, -0.02, 0]], ...[1, 0, 1, 0, 1, 0, 1, 0].map((k, i) => [0.34 + i * 0.13, haha(k), [0, -0.03 - k * 0.025, 0]]), [1.75, [], [0, 0, 0]]]);
  // Brushes the dust off a shoulder.
  const dust = k => [['Head', Y, 0.55], ['Head', X, 0.14], ['spine_02', Y, -0.1], ...easy, H('r', k ? 0.3 : 0.1, k ? 1.5 : 1.47, k ? 0.2 : 0.27, -0.5, -0.6, 0.6), H('l', 0.3, 0.92, 0.06)];
  author('em_easy', S, 0, [still, [0.3, dust(0), [0, 0, 0]], [0.44, dust(1), [0, 0, 0]], [0.62, dust(0), [0, 0, 0]], [0.76, dust(1), [0, 0, 0]], [0.94, dust(0), [0, 0, 0]], [1.08, dust(1), [0, 0, 0]], [1.3, [['Head', X, -0.14], ...easy, H('r', -0.4, 1.02, 0.2), H('l', 0.4, 1.02, 0.2)], [0, 0, 0]], [1.75, [], [0, 0, 0]]]);
  const clap = k => [['Head', X, -0.04], ['spine_01', X, 0.04], ...easy, H('r', -0.045 - k * 0.2, 1.3, 0.36), H('l', 0.045 + k * 0.2, 1.33, 0.36)];
  author('em_nice', S, 0, [still, [0.2, clap(1), [0, 0, 0]], ...[0, 1, 0, 1, 0, 1, 0, 1].map((k, i) => [0.3 + i * 0.13, clap(k), [0, -0.01, 0]]), [1.65, [], [0, 0, 0]]]);
  // Fist in palm, then a bow.
  const fistPalm = (a, h) => [['spine_01', X, a], ['spine_02', X, a * 0.5], ['Head', X, h], ['foot', 'l', 0, 0, 0], ['foot', 'r', 0, 0, 0], H('r', -0.06, 1.32 - a * 0.28, 0.33 + a * 0.22, -1, -0.5, 0), H('l', 0.06, 1.33 - a * 0.28, 0.35 + a * 0.22, 1, -0.5, 0)];
  author('em_bow', S, 0, [still, [0.3, fistPalm(0, 0), [0, 0, 0]], [0.7, fistPalm(0.5, 0.2), [0, 0, -0.06]], [1.15, fistPalm(0.52, 0.2), [0, 0, -0.06]], [1.5, fistPalm(0, 0), [0, 0, 0]], [1.85, [], [0, 0, 0]]]);
  const pump = k => [['Head', X, -0.2 - k * 0.1], ['spine_03', X, -0.1], ['foot', 'l', 0.1, 0, 0.04], ['foot', 'r', -0.08, 0, 0], H('r', -0.26, k ? 1.98 : 1.62, 0.12, -1, -0.3, 0), H('l', 0.32, 1.12, 0.22, 1, -0.6, -0.3)];
  author('em_hype', S, 0, [still, [0.2, [['spine_01', X, 0.2], ...feet, H('r', -0.25, 1.0, 0.25), H('l', 0.25, 1.0, 0.25)], [0, -0.12, 0]], ...[1, 0, 1, 0, 1].map((k, i) => [0.38 + i * 0.18, pump(k), [0, k ? 0 : -0.05, 0]]), [1.3, pump(1), [0, 0, 0]], [1.7, [], [0, 0, 0]]]);
  const calm = [['pelvis', Y, 0.25], ['Head', X, -0.14], ['Head', Y, -0.2], ...easy, H('r', -0.46, 1.02, 0.24), H('l', 0.46, 1.02, 0.24)];
  author('winFrost', S, 0, [still, [0.5, palm(0.06), [0.02, -0.02, 0]], [1.5, palm(0.1), [0.02, -0.02, 0]], [1.75, palm(0.02), [0.02, -0.03, 0]], [2.05, calm, [0, 0, 0]], [3.2, calm, [0, 0.01, 0]], [4.4, calm, [0, 0, 0]]]);
  const flickOff = [['pelvis', Y, -0.35], ['Head', Y, 0.3], ...easy, H('r', -0.62, 1.08, 0.3), H('l', 0.27, 0.98, 0.04, 1, 0, -0.6)], atHip = d => [['pelvis', Y, 0.3], ['Head', Y, -0.2], ['Head', X, d], ...easy, H('r', 0.1, 1.08, 0.26, -0.6, -0.6, 0.3), H('l', 0.22, 0.98, 0.08, 1, -0.2, -0.4)];
  // Two fingers to the glasses; a wrist held up like a screen; a snap of the fingers.
  const specs = (y = 0) => [['Head', X, 0.12], ['pelvis', Y, 0.15], ...easy, H('r', -0.075, 1.66 + y, 0.2, -1, -0.6, 0), hipL], wristUp = (y = 0) => [['Head', X, 0.24], ['pelvis', Y, -0.2], ...easy, H('l', 0.02, 1.32 + y, 0.32, 1, -0.5, 0), H('r', -0.06, 1.34 + y, 0.4, -1, -0.5, 0)], snapF = (y = 0) => [['pelvis', Y, 0.25], ['Head', Y, -0.2], ...easy, H('r', -0.26, 1.55 + y, 0.4, -0.7, -1, 0), hipL], folded = (h = 0) => [['Head', X, h], ['spine_01', X, -0.06], ...easy, H('r', 0.13, 1.2, 0.27, -1, -0.4, 0.2), H('l', -0.13, 1.16, 0.3, 1, -0.4, 0.2)];
  author('specs', S, 0, [still, [0.3, specs(), [0, -0.02, 0]], [0.55, specs(0.012), [0, -0.02, 0]], [0.9, specs(0.012), [0, -0.02, 0]], [1.2, folded(-0.05), [0, -0.02, 0]], [2.4, folded(-0.08), [0, -0.02, 0]]]);
  author('snap', S, 0, [[0, folded(0), [0, 0, 0]], [0.25, snapF(), [0, -0.02, 0]], [0.55, snapF(), [0, -0.02, 0]], [0.62, snapF(-0.06), [0, -0.03, 0]], [1.4, snapF(-0.06), [0, -0.03, 0]]]);
  author('winMsa', S, 0, [still, [0.4, wristUp(), [0, -0.02, 0]], ...[0, 1, 2, 3].map(i => [0.65 + i * 0.22, wristUp(i % 2 ? 0.03 : 0), [0, -0.02, 0]]), [1.75, specs(), [0, -0.01, 0]], [2.2, specs(0.012), [0, -0.01, 0]], [2.7, folded(-0.08), [0, 0, 0]], [4.4, folded(-0.1), [0, 0, 0]]]);
  author('inMsa', S, 0, [[0, wristUp(), [0, 0, 0]], ...[0, 1, 2, 3].map(i => [0.25 + i * 0.25, wristUp(i % 2 ? 0.03 : 0), [0, -0.01, 0]]), [1.55, specs(), [0, -0.01, 0]], [2.0, specs(0.012), [0, -0.01, 0]], [2.4, folded(-0.06), [0, 0, 0]], [3.4, folded(-0.09), [0, 0, 0]]]);
  author('loseMsa', KN, 1.6, [[0, [...[['spine_01', X, 0.25], ['Head', X, 0.45]], H('r', -0.2, 0.12, 0.42), H('l', 0.2, 0.3, 0.36)]], [0.8, [['spine_01', X, 0.2], ['Head', X, 0.4], H('l', 0.02, 0.78, 0.36, 1, -0.5, 0), H('r', -0.06, 0.8, 0.4, -1, -0.5, 0)]], [1.7, [['spine_01', X, 0.2], ['Head', X, 0.35], H('l', 0.02, 0.78, 0.36, 1, -0.5, 0), H('r', -0.05, 0.86, 0.38, -1, -0.5, 0)]], [2.3, [['spine_01', X, -0.05], ['Head', X, -0.35], H('r', -0.075, 1.02, 0.22, -1, -0.6, 0), H('l', 0.22, 0.4, 0.2)]], [4.4, [['spine_01', X, -0.08], ['Head', X, -0.4], H('r', -0.25, 0.42, 0.2), H('l', 0.22, 0.4, 0.2)]]]);
  // One arm straight out, holding somebody up by the face. And the look he gives them.
  const choke = k => [['pelvis', Y, 0.35], ['spine_01', X, -0.08], ['Head', Y, -0.3], ['Head', X, -0.15], ...plant2, H('r', -0.02, 1.82 + k, 0.62), H('l', 0.42, 0.95, 0)];
  author('choke', G, 0, [rest0, [0.12, choke(-0.2), [0, -0.12, 0.06]], [0.4, choke(0.05), [0, -0.05, 0.05]], [1, choke(0.08), [0, -0.05, 0.05]], [1.6, choke(0.05), [0, -0.05, 0.05]]]);
  author('winRonin', S, 0, [still, [0.35, [['pelvis', Y, 0.3], ...easy, H('r', 0.1, 1.5, 0.3), H('l', 0.27, 0.98, 0.04, 1, 0, -0.6)], [0, -0.03, 0]], [0.55, flickOff, [0, -0.06, 0]], [1.1, flickOff, [0, -0.06, 0]], [1.6, atHip(0.1), [0, -0.03, 0]], [2.3, atHip(0.32), [0, -0.03, 0]], [2.5, atHip(0.35), [0, -0.02, 0]], [3.0, [['Head', X, -0.05], ...easy, H('r', -0.27, 0.92, 0.06), H('l', 0.27, 0.98, 0.04, 1, 0, -0.6)], [0, 0, 0]], [4.4, [['Head', X, -0.08], ...easy, H('r', -0.27, 0.92, 0.06), H('l', 0.27, 0.98, 0.04, 1, 0, -0.6)], [0, 0, 0]]]);
  const spin = i => [0.3 + i * 0.09, swirl(i * 1.571), [0, -0.03, 0]], lean = (t, h) => [['pelvis', Y, -0.3], ['spine_01', X, 0.1], ['Head', Z, t], ['Head', X, h], ['Head', Y, 0.28], ['foot', 'l', 0.08, 0, 0.16], ['foot', 'r', -0.07, 0, -0.06], H('r', -0.24, 1.02, 0.1), H('l', 0.05, 1.2, 0.36)];
  // The chain goes round well out to the side and above the hood, never through it.
  const aloft = g => [['pelvis', Y, 0.35], ['spine_01', X, -0.06], ['Head', Y, -0.3], ['foot', 'l', 0.05, 0, 0.12], ['foot', 'r', -0.04, 0, -0.1], H('r', -0.4 + Math.cos(g) * 0.09, 1.98, 0.04 + Math.sin(g) * 0.09, -1, 0, 0), H('l', 0.24, 1.05, 0.22)];
  author('winReaver', S, 0, [still, ...Array.from({ length: 15 }, (_, i) => [0.46 + i * 0.09, aloft(i * 1.571), [0, -0.03, 0]]), [1.86, thrust(0), [0, -0.12, 0.08]], [2.15, thrust(0), [0, -0.12, 0.08]], [2.4, lean(0, 0.05), [0, -0.08, 0]], [3.0, lean(0.35, 0.05), [0, -0.08, 0]], [4.4, lean(0.38, 0.05), [0, -0.09, 0]]]);
  const raise = (y, h) => [['spine_01', X, -0.08], ['Head', X, h], ...easy, H('r', -0.46, y, 0.2, 0, 1, 0.2), H('l', 0.46, y, 0.2, 0, 1, 0.2)];
  const gloat = (k, z) => [['open', 0.6], ['spine_01', X, 0.42 + k * 0.05], ['spine_03', X, 0.12], ['Head', X, -0.5], ['Head', Z, z], ...easy, H('r', -0.24, 1.3 + k * 0.04, 0.5, -1, -0.2, 0), H('l', 0.24, 1.22 - k * 0.04, 0.52, 1, -0.2, 0)];
  author('winHex', S, 0, [still, [0.4, [['spine_01', X, 0.15], ['Head', X, 0.5], ...easy, H('r', -0.36, 0.86, 0.16), H('l', 0.36, 0.86, 0.16)], [0, -0.02, 0]], [1.7, raise(1.62, -0.3), [0, 0, 0]], [2.3, raise(1.68, -0.32), [0, 0.01, 0]], [2.42, gloat(0, -0.75), [0, -0.12, 0]], [2.9, gloat(1, -0.8), [0, -0.14, 0]], [2.98, gloat(0, 0.7), [0, -0.12, 0]], [3.5, gloat(1, 0.75), [0, -0.14, 0]], [3.75, [['open', 0.6], ['spine_01', X, -0.35], ['spine_03', X, -0.15], ['Head', X, -0.5], ...easy, H('r', -0.6, 1.25, 0.25, 0, 1, 0.2), H('l', 0.6, 1.25, 0.25, 0, 1, 0.2)], [0, 0, 0]], [4.6, [['open', 0.6], ['spine_01', X, -0.4], ['spine_03', X, -0.18], ['Head', X, -0.55], ...easy, H('r', -0.64, 1.3, 0.22, 0, 1, 0.2), H('l', 0.64, 1.3, 0.22, 0, 1, 0.2)], [0, 0.01, 0]]]);
  // Entrances. Each fighter arrives in their own way, then holds a pose for the camera.
  { // A calm walk, arms loose. One step in front of the other.
    const T = 1.05, K = 12, keys = [];
    for (let i = 0; i <= K; i++) {
      const g = i / K * 2 * Math.PI, leg = p => { p %= 1; return p < 0.55 ? [0.27 * (1 - 2 * p / 0.55), 0] : [0.27 * (-1 + 2 * (p - 0.55) / 0.45), 0.11 * Math.sin((p - 0.55) / 0.45 * Math.PI)]; }, [l, ly] = leg(i / K), [r, ry] = leg(i / K + 0.5), s = Math.cos(g);
      keys.push([i / K * T, [['pelvis', Y, -s * 0.12], ['spine_02', Y, s * 0.2], ['Head', Y, -s * 0.08], ['foot', 'l', -0.05, ly, l], ['foot', 'r', 0.05, ry, r], H('r', -0.3, 0.9, 0.05 + s * 0.2), H('l', 0.3, 0.9, 0.05 - s * 0.2)], [Math.sin(g) * 0.02, -0.035 + Math.abs(Math.sin(g)) * 0.03, 0]]);
    }
    author('stroll', S, 0, keys);
  }
  const heroLand = [['spine_01', X, 0.42], ['Head', X, 0.25], H('r', -0.3, 0.09, 0.42), H('l', 0.52, 0.62, -0.22, 1, 0.2, -0.6)], heroLook = [['spine_01', X, 0.34], ['Head', X, -0.5], H('r', -0.3, 0.09, 0.42), H('l', 0.52, 0.62, -0.22, 1, 0.2, -0.6)];
  const wideFeet = [['foot', 'l', 0.12, 0, 0.06], ['foot', 'r', -0.1, 0, -0.02]];
  const between = k => [['spine_01', X, 0.12], ['Head', X, 0.18], ...wideFeet, H('r', -0.17 - k, 1.2, 0.34), H('l', 0.17 + k, 1.2, 0.34)], snapDown = [['spine_01', X, -0.1], ['spine_03', X, -0.1], ['Head', X, -0.22], ...wideFeet, H('r', -0.44, 0.9, 0.12), H('l', 0.44, 0.9, 0.12)];
  author('inVolt', S, 0, [[0, heroLand, [0, 0, 0], kn], [0.6, heroLand, [0, 0, 0], kn], [0.85, heroLook, [0, 0, 0], kn], [1.2, heroLook, [0, 0, 0], kn], [1.55, between(0.1), [0, -0.1, 0]], [2.0, between(0.02), [0, -0.12, 0]], [2.12, snapDown, [0, -0.02, 0]], [3.4, snapDown, [0, -0.03, 0]]]);
  const upHand = y => [['pelvis', Y, 0.25], ['Head', Y, -0.2], ['Head', X, 0.05], ...wideFeet, H('r', -0.24, y, 0.36, -0.5, -1, 0), H('l', 0.27, 1.0, 0.02, 1, 0, -0.6)];
  author('inEmber', S, 0, [[0, upHand(1.05), [0, 0, 0]], [0.3, upHand(1.5), [0, 0, 0]], [0.62, upHand(1.52), [0, 0, 0]], [0.7, upHand(1.42), [0, -0.02, 0]], [1.1, cool, [0.03, -0.01, 0]], [2.6, cool, [0.03, -0.015, 0]]]);
  author('inShade', S, 0, [[0, low1(0.3), [0, -0.4, 0]], [0.45, low1(-0.3), [0, -0.41, 0]], [0.75, cross, [0, -0.08, 0]], [1.0, cross, [0, -0.1, 0]], [1.1, wide, [0, -0.08, 0.02]], [2.4, wide, [0, -0.1, 0.02]]]);
  const slamK = [['spine_01', X, 0.62], ['Head', X, 0.2], H('r', -0.1, 0.34, 0.62, -1, 0, 0), H('l', 0.1, 0.34, 0.62, 1, 0, 0)];
  author('inTitan', S, 0, [[0, over, [0, 0, 0]], [0.46, over, [0, 0, 0]], [0.56, slamK, [0, 0, 0], kn], [1.35, slamK, [0, 0, 0], kn], [1.6, [['spine_01', X, 0.45], ['Head', X, -0.55], H('r', -0.1, 0.36, 0.6, -1, 0, 0), H('l', 0.1, 0.36, 0.6, 1, 0, 0)], [0, 0, 0], kn], [2.1, chest(0), [0, -0.06, 0]], [2.25, chest(1), [0, -0.06, 0]], [2.4, chest(0), [0, -0.06, 0]], [2.65, flex(0), [0, -0.03, 0]], [3.4, flex(0.05), [0, -0.04, 0]]]);
  if (who.includes('doll')) {
    const n0 = [0, 0, 0], sitD = (h, z, a = 0) => [['open', 0.9], ['spine_01', X, 0.16 + h * 0.3], ['Head', X, h], ['Head', Z, z], ['leg', 'l', 0.2, 0.09, 0.74, 0.1, 1, 0.2], ['leg', 'r', -0.2, 0.09, 0.76, -0.1, 1, 0.2], H('r', -0.32, 0.1 + a, 0.2, -1, 0.3, -0.4), H('l', 0.32, 0.1, 0.24, 1, 0.3, -0.4)], floor = [0, -0.8, 0];
    const strung = (y, h, z) => [['open', 0.8], ['spine_01', X, 0.05], ['Head', X, h], ['Head', Z, z], ['leg', 'l', 0.16, 0.08, 0.12, 0.5, 0.3, 1], ['leg', 'r', -0.18, 0.2, 0.05, -0.5, 0.3, 1], H('r', -0.36, y, 0.1, -1, 0, 0), H('l', 0.36, y + 0.06, 0.1, 1, 0, 0)];
    const slack = (z, y = 0) => [['open', 0.9], ['thigh_l', Y, -0.2], ['thigh_r', Y, 0.2], ['Head', Z, z], ['Head', X, 0.14], ['neck_01', Y, y * 0.4], ['Head', Y, y * 0.6], H('r', -0.36, 0.98, 0.1, -1, 0.2, -0.3), H('l', 0.36, 0.98, 0.1, 1, 0.2, -0.3)], hi = k => [['open', 0.9], ['thigh_l', Y, -0.2], ['thigh_r', Y, 0.2], ['Head', Z, -0.75], ['Head', X, 0.1], H('r', -0.42, 1.6, 0.22 + k * 0.02, -1, -0.3, 0), H('l', 0.36, 0.98, 0.1, 1, 0.2, -0.3), ['hand_r', Z, k * 0.5]];
    author('inDoll', S, 0, [[0, sitD(0.75, 0.25), floor], [0.5, sitD(0.75, 0.25), floor], [0.56, sitD(-0.25, -0.6), floor], [0.86, sitD(-0.25, -0.6), floor], [0.92, sitD(-0.2, 0.7), floor], [1.12, sitD(-0.2, 0.7), floor], [1.24, strung(1.5, 0.5, -0.4), [0, -0.42, 0]], [1.44, strung(1.9, 0.55, 0.4), [0, -0.02, 0]], [1.62, strung(1.95, 0.5, -0.3), [0, 0.05, 0]], [1.86, slack(0.5), n0], [2.2, slack(0.55), n0], [2.28, slack(0, 1.7), n0], [2.5, slack(0, 1.7), n0], [2.58, hi(-1), n0], [2.74, hi(1), n0], [2.9, hi(-1), n0], [3.06, hi(1), n0], [3.4, hi(0), n0]]);
    // A ballerina on a music box, until the tune stops with her back to you.
    const pir = [['open', 0.9], ['Head', X, -0.05], ['leg', 'l', 0.03, 0.12, 0.02], ['leg', 'r', -0.1, 0.56, 0.12, -1, 0.3, 0.5], H('r', -0.13, 1.93, 0.16, -1, 0.2, 0.3), H('l', 0.13, 1.93, 0.16, 1, 0.2, 0.3)];
    author('winDoll', S, 0, [[0, pir, [0, 0.05, 0]], [2.3, pir, [0, 0.05, 0]], [2.42, slack(0.2), n0], [2.8, slack(0.2), n0], [2.9, slack(0.1, 1.2), n0], [3.1, slack(0.1, 1.2), n0], [3.2, slack(0.1, 2.3), n0], [3.3, slack(0, 2.95), n0], [3.9, slack(0, 2.95), n0], [4.0, slack(0.7, 2.95), n0], [5.4, slack(0.75, 2.95), n0]]);
    const heap = (h, z, y) => [['open', 0.9], ['spine_01', X, 0.2 + h * 0.3], ['Head', X, h], ['Head', Z, z], H('r', -0.1, y, 0.16, -1, 0.1, 0), H('l', 0.12, y - 0.02, 0.18, 1, 0.1, 0)], broke = (h, z) => [['open', 0.9], ['spine_01', X, 0.3], ['spine_01', Z, -z * 0.2], ['Head', X, h], ['Head', Z, z], H('r', -0.34, 0.3, 0.16, -1, 0.2, 0), H('l', 0.36, 0.28, 0.2, 1, 0.2, 0)];
    author('loseDoll', KN, 1.6, [[0, heap(0.35, 0.2, 1.05), n0], [0.8, heap(0.3, -0.2, 1.08), n0], [1.4, heap(0.35, 0.25, 1.05), n0], [1.5, broke(0.1, -0.7), n0], [2.1, broke(0.1, -0.7), n0], [2.2, broke(0.35, 1.0), n0], [2.9, broke(0.4, 1.0), n0], [3.0, broke(0.6, 1.15), n0], [5, broke(0.6, 1.15), n0]]);
  }
  const frozen = [['pelvis', Y, -0.3], ['Head', X, 0.32], ...easy, H('r', 0.12, 1.28, 0.24, -0.5, -0.6, 0.4), H('l', -0.12, 1.22, 0.28, 0.5, -0.6, 0.4)], burst = [['spine_01', X, -0.16], ['Head', X, -0.3], ...wideFeet, H('r', -0.68, 1.06, 0.12), H('l', 0.68, 1.06, 0.12)];
  author('inFrost', S, 0, [[0, frozen, [0, 0, 0]], [1.35, frozen, [0, 0, 0]], [1.47, burst, [0, 0.01, 0]], [1.9, burst, [0, 0, 0]], [2.4, calm, [0, 0, 0]], [3.4, calm, [0, 0, 0]]]);
  author('inRonin', S, 0, [[0, sheathe(0), [0, -0.12, 0]], [0.55, sheathe(0), [0, -0.2, 0]], [0.62, sever([-0.12, 1.36, 0.62]), [0, -0.17, 0.08]], [0.69, sever([-0.74, 1.42, 0.16]), [0, -0.17, 0.1]], [1.25, sever([-0.75, 1.4, 0.1]), [0, -0.17, 0.1]], [1.6, atHip(0.15), [0, -0.03, 0]], [2.6, atHip(0.05), [0, -0.02, 0]]]);
  author('inReaver', S, 0, [[0, [['spine_01', X, 0.2], ['Head', X, 0.5], H('r', -0.3, 1.9, 0.15), H('l', 0.3, 1.75, 0.25)], [0, 0, 0]], [0.9, [['spine_01', X, 0.4], ['Head', X, 0.4], H('r', -0.42, 1.2, 0.35), H('l', 0.42, 1.1, 0.4)], [0, 0, 0]], [1.4, lean(0, 0.35), [0, -0.06, 0]], ...Array.from({ length: 9 }, (_, i) => [1.6 + i * 0.1, aloft(i * 1.571), [0, -0.04, 0]]), [2.55, lean(0.35, 0.02), [0, -0.08, 0]], [3.4, lean(0.38, 0.02), [0, -0.08, 0]]]);
  author('inHex', S, 0, [[0, [['spine_01', X, -0.05], ['Head', X, 0.5], ['leg', 'l', 0.05, 0.02, 0.02], ['leg', 'r', -0.05, -0.02, -0.06], ...[H('r', -0.62, 1.2, 0.05, 0, 1, 0.2), H('l', 0.62, 1.2, 0.05, 0, 1, 0.2)]], [0, 0, 0]], [1.5, [['spine_01', X, -0.05], ['Head', X, 0.4], ['leg', 'l', 0.05, 0.02, 0.02], ['leg', 'r', -0.05, -0.02, -0.06], H('r', -0.56, 1.3, 0.1, 0, 1, 0.2), H('l', 0.56, 1.3, 0.1, 0, 1, 0.2)], [0, 0, 0]], [2.0, [['Head', X, 0.2], ...easy, H('r', -0.36, 1.0, 0.24), H('l', 0.36, 0.95, 0.2)], [0, -0.04, 0]], [2.4, [['Head', Z, 0.36], ['Head', X, 0.05], ...easy, H('r', -0.1, 1.3, 0.34, -0.5, -1, 0), H('l', 0.36, 0.95, 0.16)], [0, 0, 0]], [2.68, [['Head', Z, 0.42], ['Head', X, 0.02], ...easy, H('r', -0.1, 1.32, 0.34, -0.5, -1, 0), H('l', 0.36, 0.95, 0.16)], [0, 0, 0]], [2.76, gloat(0, -0.85), [0, -0.12, 0.05]], [3.4, gloat(1, -0.95), [0, -0.14, 0.1]]]);
  const bow = [['spine_01', X, 0.25], ['Head', X, 0.45]];
  const reachUp2 = (y, h) => [['spine_01', X, -0.15], ['Head', X, h], H('r', -0.2, y, 0.32), H('l', 0.3, 0.7, 0.4)], shut = [['spine_01', X, 0.22], ['Head', X, 0.4], H('r', -0.12, 1.12, 0.12), H('l', 0.12, 1.12, 0.12)], open = y => [['spine_01', X, -0.3], ['Head', X, -0.55], H('r', -0.55, y, 0.12, 0, 1, 0.2), H('l', 0.55, y, 0.12, 0, 1, 0.2)];
  author('loseReaver', KN, 1.6, [[0, [...bow, H('r', -0.2, 0.3, 0.4), H('l', 0.2, 0.3, 0.4)]], [0.7, [...bow, H('r', -0.2, 0.3, 0.4), H('l', 0.2, 0.3, 0.4)]], [1.3, reachUp2(1.3, -0.3)], [2.0, reachUp2(1.42, -0.5)], [2.6, reachUp2(1.5, -0.6)], [4.4, reachUp2(1.55, -0.65)]]);
  author('loseHex', KN, 1.6, [[0, shut], [1.1, shut], [1.55, open(1.1)], [2.6, open(1.2)], [4.4, open(1.22)]]);
  author('loseFrost', KN, 1.6, [[0, [['spine_01', X, 0.05], ['Head', X, 0.2], H('r', -0.08, 0.78, 0.24), H('l', 0.1, 0.72, 0.22)]], [1.2, [['spine_01', X, 0.12], ['Head', X, 0.3], H('r', -0.08, 0.75, 0.24), H('l', 0.1, 0.7, 0.22)]], [4.4, [['spine_01', X, 0.16], ['Head', X, 0.4], H('r', -0.08, 0.72, 0.24), H('l', 0.1, 0.68, 0.22)]]]);
  const seat = h => [['spine_01', X, 0.06 + h * 0.4], ['Head', X, h], H('r', -0.17, 0.5, 0.2), H('l', 0.17, 0.5, 0.2)];
  author('loseRonin', KN, 1.6, [[0, [...bow, H('r', -0.1, 0.45, 0.36), H('l', 0.2, 0.12, 0.42)]], [0.9, [...bow, H('r', -0.1, 0.45, 0.36), H('l', 0.2, 0.12, 0.42)]], [1.6, seat(0)], [2.3, seat(0.1)], [3.0, seat(0.55)], [4.4, seat(0.6)]]);
  author('loseVolt', KN, 1.6, [[0, [...bow, H('r', -0.2, 0.75, 0.3), H('l', 0.2, 0.12, 0.42)]], [0.7, [...bow, H('r', -0.25, 1.05, 0.25), H('l', 0.2, 0.12, 0.42)]], [0.84, [...bow, H('r', -0.16, 0.1, 0.45), H('l', 0.2, 0.12, 0.42)]], [1.5, [...bow, H('r', -0.25, 1.0, 0.25), H('l', 0.2, 0.12, 0.42)]], [1.64, [...bow, H('r', -0.16, 0.1, 0.45), H('l', 0.2, 0.12, 0.42)]], [4.4, [['spine_01', X, 0.4], ['Head', X, 0.6], H('r', -0.16, 0.1, 0.45), H('l', 0.2, 0.12, 0.42)]]]);
  const ask = h => [['spine_01', X, -0.15], ['Head', X, h], H('r', -0.14, 0.9, 0.42, -0.6, -1, 0), H('l', 0.14, 0.88, 0.42, 0.6, -1, 0)];
  author('loseEmber', KN, 1.6, [[0, ask(0.2)], [1.6, ask(0.25)], [2.2, [['spine_01', X, 0.2], ['Head', X, 0.7], H('r', -0.2, 0.5, 0.22), H('l', 0.2, 0.5, 0.22)]], [4.4, [['spine_01', X, 0.26], ['Head', X, 0.75], H('r', -0.2, 0.48, 0.22), H('l', 0.2, 0.48, 0.22)]]]);
  const hurt = h => [['spine_01', X, 0.1], ['spine_02', Y, 0.3], ['Head', X, h], H('r', 0.12, 0.72, 0.2, -1, 0, 0.2), H('l', 0.32, 0.14, 0.36)];
  author('loseShade', KN, 1.6, [[0, hurt(0.5)], [0.9, hurt(0.45)], [1.4, hurt(-0.35)], [2.4, hurt(-0.35)], [4.4, hurt(0.2)]]);
  const LY = out.LayToIdle, ly = (t, a) => [t, [], undefined, [LY, a]];
  author('loseTitan', LY, 0, [ly(0, 0), ly(0.6, 0.02), ly(1.1, 0.35), ly(1.5, 0.6), ly(1.9, 0.64), ly(4.4, 0.64)]);
  join('hook', out.Melee_Hook, out.Melee_Hook_Rec);
  // Legs from the jog, arms stay up in guard.
  for (const [n, from] of [['run', 'Jog_Fwd_Loop']]) {
    const legs = out[from].tracks.filter(t => LEGS.test(t.name)), d = out[from].duration, k = d / 0.9;
    const arms = out.guard.tracks.filter(t => !LEGS.test(t.name)).map(t => {
      const c = t.clone(), n2 = Array.from(c.times).filter(x => x <= 0.9).length, sz = c.getValueSize();
      c.times = c.times.slice(0, n2).map(x => x * k); c.values = c.values.slice(0, n2 * sz); return c;
    });
    out[n] = new THREE.AnimationClip(n, d, [...legs.map(t => t.clone()), ...arms]);
  }

  gaits();
  /* ---------- picked in the menu: everyone answers in their own way ---------- */
  { const n = [0, 0, 0], low1 = [0, -0.08, 0], end = (t, o, h = n) => [t, o, h], hips = [H('r', -0.27, 1.0, 0.02, -1, 0, -0.6), H('l', 0.27, 1.0, 0.02, 1, 0, -0.6)], flatF = [['foot', 'l', 0.08, 0, 0.06], ['foot', 'r', -0.06, 0, -0.02]], arms0 = [H('r', -0.27, 0.92, 0.08), H('l', 0.27, 0.92, 0.08)];
    const jab = (k, o) => [['pelvis', Y, k === 'r' ? 0.3 : -0.3], ['Head', Y, k === 'r' ? -0.25 : 0.25], ...plant2, H(k, k === 'r' ? -0.04 : 0.04, 1.42, 0.72), H(o, o === 'r' ? -0.14 : 0.14, 1.36, 0.24)], tuck = [['spine_01', X, 0.12], ...plant2, H('r', -0.13, 1.36, 0.26), H('l', 0.13, 1.34, 0.32)];
    const P = {
      // Shadow-boxing, too quick to count.
      volt: () => [[0, tuck, low1], [0.12, jab('l', 'r'), low1], [0.22, tuck, low1], [0.32, jab('r', 'l'), low1], [0.42, tuck, low1], [0.52, jab('l', 'r'), low1], [0.64, [['pelvis', Y, -0.4], ['spine_01', X, 0.2], ...plant2, H('r', -0.3, 0.95, 0.2), H('l', 0.12, 1.3, 0.3)], [0, -0.18, 0]], [0.8, [['pelvis', Y, 0.3], ['spine_01', X, -0.15], ['Head', X, -0.15], ...plant2, H('r', -0.1, 1.75, 0.42), H('l', 0.2, 1.1, 0.12)], n], [1.5, [['pelvis', Y, 0.25], ['Head', X, -0.12], ...plant2, H('r', -0.1, 1.72, 0.42), H('l', 0.2, 1.1, 0.12)], n], end(1.9, tuck, low1)],
      // Draws a circle of fire in front of her and pushes it at you.
      ember: () => [...Array.from({ length: 7 }, (_, i) => { const g = i * 0.95; return [0.1 + i * 0.12, [['open', 0.8], ['spine_01', Z, Math.sin(g) * 0.1], ...flatF, H('r', Math.sin(g) * 0.42, 1.3 + Math.cos(g) * 0.36, 0.4), H('l', -Math.sin(g) * 0.42, 1.3 - Math.cos(g) * 0.36, 0.4)], [Math.sin(g) * 0.03, -0.05, 0]]; }), [1.0, [['open', 1], ['spine_01', X, 0.15], ...plant2, H('r', -0.12, 1.3, 0.66), H('l', 0.12, 1.3, 0.66)], [0, -0.12, 0.08]], [1.4, [['open', 1], ['spine_01', X, 0.15], ...plant2, H('r', -0.12, 1.3, 0.66), H('l', 0.12, 1.3, 0.66)], [0, -0.12, 0.08]], end(1.9, [['Head', Y, -0.2], ...flatF, ...hips])],
      // Passes a hand over her face, and looks at you from behind it.
      shade: () => [[0.05, [['Head', X, 0.3], ...flatF, ...arms0], n], [0.4, [['open', 0.9], ['Head', X, 0.25], ['pelvis', Y, 0.5], ['Head', Y, -0.3], ...flatF, H('r', 0.12, 1.62, 0.26, -1, -0.2, 0.3), H('l', 0.27, 1.0, -0.05)], low1], [0.95, [['open', 0.9], ['Head', X, 0.12], ['pelvis', Y, 0.5], ['Head', Y, -0.45], ...flatF, H('r', -0.22, 1.6, 0.26, -1, -0.2, 0.3), H('l', 0.27, 1.0, -0.05)], low1], [1.25, [['spine_01', X, 0.2], ['pelvis', Y, 0.6], ['Head', Y, -0.6], ...plant2, H('r', -0.6, 0.9, -0.2), H('l', 0.5, 1.0, 0.3)], [0, -0.22, 0]], end(2.1, [['spine_01', X, 0.2], ['pelvis', Y, 0.6], ['Head', Y, -0.6], ...plant2, H('r', -0.6, 0.92, -0.2), H('l', 0.5, 1.0, 0.3)], [0, -0.2, 0])],
      // Beats his chest twice and shows you both arms.
      titan: () => { const beat = (r, l) => [['spine_01', X, -0.1], ['Head', X, -0.15], ...wideFeet, H('r', -0.08, 1.32, r, -1, 0, 0), H('l', 0.08, 1.32, l, 1, 0, 0)], flex = k => [['spine_01', X, -0.05], ['Head', X, 0.08], ...wideFeet, H('r', -0.42, 1.72 + k, 0.08, -1, -0.15, 0), H('l', 0.42, 1.72 + k, 0.08, 1, -0.15, 0)]; return [[0.1, beat(0.42, 0.42), low1], [0.24, beat(0.2, 0.44), low1], [0.4, beat(0.44, 0.2), low1], [0.56, beat(0.2, 0.44), low1], [0.72, beat(0.44, 0.2), low1], [1.0, flex(0), low1], [1.2, flex(-0.04), low1], [1.4, flex(0.02), low1], end(2.1, flex(-0.02), low1)]; },
      // Breathes across her palm: a kiss, and it's snowing.
      frost: () => [[0.1, [...easy, ...arms0], n], [0.5, [['open', 0.9], ['Head', X, 0.2], ['pelvis', Y, -0.2], ...easy, H('r', -0.05, 1.42, 0.24, -1, -0.6, 0), H('l', 0.2, 1.12, 0.2)], n], [0.85, [['open', 0.9], ['spine_01', X, 0.08], ['Head', X, 0.05], ['pelvis', Y, -0.2], ...easy, H('r', -0.06, 1.42, 0.36, -1, -0.6, 0), H('l', 0.2, 1.12, 0.2)], n], [1.25, [['open', 1], ['spine_01', X, -0.05], ['Head', X, -0.1], ['pelvis', Y, 0.15], ...easy, H('r', -0.42, 1.4, 0.5), H('l', 0.3, 0.98, 0.05)], n], end(2.1, [['open', 1], ['Head', X, -0.08], ['pelvis', Y, 0.15], ...easy, H('r', -0.46, 1.34, 0.46), H('l', 0.3, 0.98, 0.05)])],
      // A short bow, then a thumb's width of steel.
      ronin: () => [[0.1, [...easy, ...arms0], n], [0.45, [['spine_01', X, 0.5], ['Head', X, 0.2], ...easy, H('r', -0.2, 0.78, 0.22), H('l', 0.2, 0.78, 0.22)], n], [0.75, [['spine_01', X, 0.5], ['Head', X, 0.2], ...easy, H('r', -0.2, 0.78, 0.22), H('l', 0.2, 0.78, 0.22)], n], [1.15, sheathe(0), [0, -0.16, 0]], [1.3, sheathe(0.03), [0, -0.17, 0]], [1.38, sheathe(-0.02), [0, -0.17, 0]], end(2.1, sheathe(0), [0, -0.16, 0])],
      // Rolls the head round on the neck. Then one finger: come here.
      reaver: () => { const beck = k => [['spine_01', X, 0.15], ['Head', Z, 0.3], ['Head', X, 0.1], ...wideFeet, H('r', -0.12, 1.36 + k * 0.05, 0.6 - k * 0.14, -1, -0.6, 0), H('l', 0.4, 0.92, 0.02)]; return [[0.15, [['Head', Z, 0.6], ...wideFeet, ...arms0], low1], [0.4, [['Head', X, 0.5], ['spine_01', X, 0.1], ...wideFeet, ...arms0], low1], [0.65, [['Head', Z, -0.6], ...wideFeet, ...arms0], low1], [0.95, beck(0), low1], [1.15, beck(1), low1], [1.35, beck(0), low1], [1.55, beck(1), low1], end(2.1, beck(0), low1)]; },
      // Folds up, and comes apart laughing.
      hex: () => [[0.1, [['spine_01', X, 0.5], ['Head', X, 0.4], ...easy, H('r', -0.14, 1.1, 0.2), H('l', 0.14, 1.1, 0.2)], low1], [0.5, [['spine_01', X, 0.55], ['Head', X, 0.45], ...easy, H('r', -0.14, 1.08, 0.2), H('l', 0.14, 1.08, 0.2)], low1], [0.6, gloat(0, 0.8), [0, -0.12, 0]], [1.0, gloat(1, 0.85), [0, -0.12, 0]], [1.08, gloat(0, -0.8), [0, -0.12, 0]], [1.45, gloat(1, -0.85), [0, -0.12, 0]], end(2.2, [['open', 0.6], ['spine_01', X, -0.3], ['Head', X, -0.4], ...easy, H('r', -0.62, 1.3, 0.24, 0, 1, 0.2), H('l', 0.62, 1.3, 0.24, 0, 1, 0.2)])],
      // Types three keys on his wrist, straightens his glasses, folds his arms.
      msa: () => [[0.15, wristUp(), n], ...[0, 1, 2, 3].map(i => [0.3 + i * 0.13, wristUp(i % 2 ? 0.03 : 0), n]), [1.05, specs(), n], [1.35, specs(0.012), n], [1.7, folded(-0.06), n], end(2.2, folded(-0.08))],
      // Palms together; then a hand raised in blessing.
      baba: () => [[0.1, [...easy, ...arms0], n], [0.4, [['open', 1], ['Head', X, 0.1], ...easy, H('r', -0.035, 1.3, 0.27, -1, -0.4, 0), H('l', 0.035, 1.3, 0.27, 1, -0.4, 0)], n], [0.75, [['open', 1], ['spine_01', X, 0.22], ['Head', X, 0.3], ...easy, H('r', -0.035, 1.26, 0.3, -1, -0.4, 0), H('l', 0.035, 1.26, 0.3, 1, -0.4, 0)], n], [1.25, [['open', 1], ['Head', X, -0.05], ...easy, H('r', -0.3, 1.52, 0.34), H('l', 0.27, 1.0, 0.04, 1, 0, -0.6)], n], end(2.2, [['open', 1], ['Head', X, -0.05], ...easy, H('r', -0.3, 1.5, 0.34), H('l', 0.27, 1.0, 0.04, 1, 0, -0.6)])],
      // A curtsey, like she was taught. Then the head goes round.
      doll: () => { const curt = (d, z, y = 0) => [['open', 0.9], ['spine_01', X, d * 0.5], ['Head', X, d * 0.5], ['Head', Y, y], ['Head', Z, z], ['foot', 'r', 0.12, 0, -0.24 * Math.min(1, d * 3)], H('r', -0.42, 0.86 - d * 0.1, 0.12, -1, 0.3, 0), H('l', 0.42, 0.86 - d * 0.1, 0.12, 1, 0.3, 0)]; return [[0.1, curt(0, 0), n], [0.5, curt(0.6, 0.1), [0, -0.2, 0]], [0.8, curt(0.6, 0.1), [0, -0.2, 0]], [1.15, curt(0, 0), n], [1.4, curt(0, 0), n], [1.47, curt(0, 1.1), n], [1.75, curt(0, 1.1), n], [1.82, curt(0, 0.3, 1.5), n], end(2.4, curt(0, 0.3, 1.5))]; },
    };
    for (const w of who) { const k = P[w](); author(`pick-${w}`, S, 0, k[0][0] > 0 ? [[0, [], n], ...k] : k); } }

  /* ---------- weapon moves ---------- */
  // Thumb-side of the fist in the resting pose is +z: that is where a weapon points.
  const restHand = {}; pose({ tracks: [] }, 0); for (const k of ['l', 'r']) restHand[k] = bones[`hand_${k}`].getWorldQuaternion(new THREE.Quaternion()).invert();
  function grip(k, x, y, z) {
    const b = bones[`hand_${k}`], now = b.getWorldQuaternion(new THREE.Quaternion()), dir = new THREE.Vector3(0, 0, 1).applyQuaternion(restHand[k]).applyQuaternion(now);
    b.parent.getWorldQuaternion(pq); b.quaternion.copy(pq.invert().multiply(new THREE.Quaternion().setFromUnitVectors(dir, new THREE.Vector3(x, y, z).normalize())).multiply(now)); b.updateMatrixWorld(true);
  }
  gripFn = grip;
  // One pose, as plain numbers so poses can be blended: turn, lean, hips up and forward, feet forward, then each hand and where its weapon points.
  const HOLD = {
    volt: { t: 0, l: 0.1, y: -0.07, z: 0, f: [0, 0], r: [-0.2, 1.2, 0.3], d: [0.25, 0.85, 0.5], q: [0.2, 1.3, 0.38], e: [-0.25, 0.8, 0.55] },
    shade: { t: 0, l: 0.18, y: -0.12, z: 0, f: [0.05, -0.05], r: [-0.24, 1.12, 0.26], d: [0.15, 0.35, 0.9], q: [0.17, 1.28, 0.4], e: [-0.55, 0.45, 0.7] },
    ember: { t: 0, l: 0.08, y: -0.06, z: 0, f: [0, 0], r: [-0.27, 1.12, 0.24], d: [-0.15, 0.3, 0.95], q: [0.2, 1.32, 0.34], e: [-0.2, 0.9, 0.2] },
    titan: { t: -0.35, l: 0.1, y: -0.1, z: 0, f: [0.06, -0.06], r: [-0.12, 1.16, 0.3], d: [-0.28, 0.85, 0.35] },
    frost: { t: -0.35, l: 0.1, y: -0.1, z: 0, f: [0.1, -0.08], r: [-0.26, 1.08, 0.08], d: [0.24, 0.16, 0.95] },
    reaver: { t: 0, l: 0.2, y: -0.14, z: 0, f: [0.06, -0.06], r: [-0.3, 1.08, 0.3], d: [0.2, 0.5, 0.85], q: [0.26, 1.2, 0.36], e: [-0.3, 0.6, 0.7] },
    hex: { t: -0.35, l: 0.06, y: -0.08, z: 0, f: [0.06, -0.06], r: [-0.16, 1.18, 0.3], d: [-0.5, 0.82, 0.22] },
    msa: { t: -0.3, l: 0.08, y: -0.1, z: 0, f: [0.1, -0.08], r: [-0.3, 1.1, 0.16], d: [0.1, 0.62, 0.75], q: [0.12, 1.3, 0.42], e: [-0.25, 0.95, 0.1] },
    doll: { t: -0.1, l: 0.03, y: -0.05, z: 0, f: [0.02, -0.02], r: [-0.34, 1.0, 0.26], d: [0.35, 0.2, 0.9], q: [0.38, 1.24, 0.2], e: [0.2, 0.6, 0.7] },
    baba: { t: -0.3, l: 0.05, y: -0.08, z: 0, f: [0.08, -0.06], r: [-0.18, 1.2, 0.3], d: [0.3, 0.88, 0.3] },
    ronin: { t: -0.15, l: 0.08, y: -0.1, z: 0, f: [0.1, -0.08], r: [-0.05, 1.14, 0.36], d: [0.08, 0.72, 0.68] },
  };
  // Two hands on one grip: how far behind the right hand the left one holds, or in front if negative.
  const TWO = { hex: 0.4, baba: 0.34, titan: 0.36, frost: -0.42, ronin: 0.13 };
  const flat = p => [p.t, p.l, p.y, p.z, ...p.f, ...p.r, ...p.d, ...p.q, ...p.e];
  const full = (w, p) => { const o = { ...HOLD[w], ...p }; if (TWO[w]) { const [x, y, z] = o.d, n = Math.hypot(x, y, z); o.q = [0, 1, 2].map(i => o.r[i] - o.d[i] / n * TWO[w]); o.e = o.d; } return o; };
  const ops = n => [['pelvis', Y, n[0] * 0.5], ['spine_01', X, n[1]], ['spine_02', Y, n[0] * 0.5], ['Head', Y, -n[0] * 0.85], ['Head', X, -n[1] * 0.6], ['foot', 'l', 0, Math.max(0, Math.sin(n[4] * 3)) * 0.02, n[4]], ['foot', 'r', 0, 0, n[5]], ['hand', 'r', n[6], n[7], n[8]], ['grip', 'r', n[9], n[10], n[11]], ['hand', 'l', n[12], n[13], n[14]], ['grip', 'l', n[15], n[16], n[17]]];
  // keys: [time, pose]. The hands follow smooth arcs between them.
  function arc(name, w, keys) {
    const K = keys.map(([t, p]) => [t, flat(full(w, p))]), out2 = [];
    for (let i = 0; i < K.length - 1; i++) {
      const [t0, b] = K[i], [t1, c] = K[i + 1], a = K[Math.max(0, i - 1)][1], d = K[Math.min(K.length - 1, i + 2)][1], N = Math.max(1, Math.min(4, Math.round((t1 - t0) / 0.035)));
      for (let s = 0; s < N; s++) { const u = s / N, u2 = u * u, u3 = u2 * u; out2.push([t0 + (t1 - t0) * u, b.map((v, j) => { const m0 = (c[j] - a[j]) * 0.32, m1 = (d[j] - v) * 0.32; return v * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + c[j] * (3 * u2 - 2 * u3) + m1 * (u3 - u2); })]); }
    }
    out2.push(K.at(-1)); author(name, G, 0, out2.map(([t, n]) => [t, ops(n), [0, n[2], n[3]]]));
  }
  // wind up, hit, follow through: placed on the clock the rules use.
  const hitClip = (w, k, wind, hit, thru) => { const m = MOVES[w + k], air = k === 'a'; arc(w + k, w, [[0, air ? { y: 0 } : {}], [m.at * 0.55, wind], [m.at, hit], [m.at + 0.09 * WEAPONS[w].t, thru], ...(air ? [[m.at + m.act, thru]] : []), [m.dur, air ? { y: 0 } : {}]]); };
  const STRIKES = {
    volt: {
      1: [{ t: -0.5, y: -0.1, r: [-0.36, 1.62, -0.02], d: [-0.2, 0.7, -0.7] }, { t: 0.45, y: -0.14, z: 0.08, f: [0.2, -0.05], r: [-0.04, 1.4, 0.55], d: [0.2, 0.1, 1] }, { t: 0.6, y: -0.16, z: 0.08, f: [0.2, -0.05], r: [0.28, 1.05, 0.42], d: [0.8, -0.35, 0.45] }],
      2: [{ t: 0.5, y: -0.1, f: [0.12, 0], q: [0.42, 1.5, 0.02], e: [0.7, 0.5, -0.5] }, { t: -0.4, y: -0.14, z: 0.1, f: [0.16, 0.05], q: [0.05, 1.36, 0.56], e: [-0.2, 0.05, 1] }, { t: -0.65, y: -0.15, z: 0.1, f: [0.16, 0.05], q: [-0.3, 1.18, 0.4], e: [-0.9, -0.1, 0.35] }],
      3: [{ l: -0.2, y: 0, r: [-0.22, 1.85, -0.05], d: [0, 0.45, -0.9], q: [0.22, 1.85, -0.05], e: [0, 0.45, -0.9] }, { l: 0.38, y: -0.22, z: 0.14, f: [0.32, -0.1], r: [-0.14, 1.22, 0.56], d: [0.05, 0.1, 1], q: [0.14, 1.22, 0.56], e: [-0.05, 0.1, 1] }, { l: 0.5, y: -0.28, z: 0.14, f: [0.32, -0.1], r: [-0.16, 0.8, 0.46], d: [0, -0.55, 0.8], q: [0.16, 0.8, 0.46], e: [0, -0.55, 0.8] }],
      f: [{ t: -0.55, y: -0.15, f: [0.14, 0], r: [-0.36, 1.2, -0.1], d: [0, 0.05, 1] }, { t: 0.55, l: 0.22, y: -0.2, z: 0.16, f: [0.38, -0.16], r: [-0.02, 1.34, 0.62], d: [0, 0.03, 1] }, { t: 0.5, l: 0.2, y: -0.2, z: 0.15, f: [0.38, -0.16], r: [-0.04, 1.32, 0.56], d: [0, 0.03, 1] }],
      b: [{ t: -0.8, l: -0.25, y: 0.02, z: -0.05, r: [-0.34, 1.85, -0.18], d: [-0.2, 0.3, -0.95], q: [0.05, 1.8, -0.1], e: [-0.1, 0.4, -0.9] }, { t: 0.5, l: 0.45, y: -0.26, z: 0.12, f: [0.3, -0.1], r: [-0.02, 1.1, 0.56], d: [0.1, 0, 1], q: [0.2, 1.05, 0.5], e: [0.05, 0, 1] }, { t: 0.6, l: 0.6, y: -0.32, z: 0.12, f: [0.3, -0.1], r: [0.05, 0.62, 0.48], d: [0.1, -0.6, 0.8], q: [0.26, 0.62, 0.44], e: [0.05, -0.6, 0.8] }],
      d: [{ t: -0.6, l: 0.45, y: -0.44, f: [0.1, -0.08], r: [-0.5, 0.8, 0.1], d: [-0.8, -0.2, 0.3] }, { t: 0.4, l: 0.6, y: -0.48, z: 0.06, f: [0.14, -0.1], r: [-0.05, 0.55, 0.6], d: [0.1, -0.35, 1] }, { t: 0.7, l: 0.55, y: -0.47, z: 0.05, f: [0.14, -0.1], r: [0.32, 0.6, 0.42], d: [0.9, -0.2, 0.3] }],
      a: [{ l: -0.15, y: 0, r: [-0.25, 1.85, 0], d: [0, 0.5, -0.8], q: [0.25, 1.85, 0], e: [0, 0.5, -0.8] }, { l: 0.5, y: 0, r: [-0.16, 1.1, 0.55], d: [0, -0.1, 1], q: [0.16, 1.1, 0.55], e: [0, -0.1, 1] }, { l: 0.6, y: 0, r: [-0.18, 0.85, 0.45], d: [0, -0.6, 0.75], q: [0.18, 0.85, 0.45], e: [0, -0.6, 0.75] }],
    },
    shade: {
      1: [{ t: -0.6, y: -0.16, r: [-0.5, 1.4, 0.05], d: [-0.9, 0.2, 0.1] }, { t: 0.45, y: -0.18, z: 0.1, f: [0.26, -0.05], r: [-0.02, 1.4, 0.56], d: [0.15, 0.05, 1] }, { t: 0.7, y: -0.18, z: 0.1, f: [0.26, -0.05], r: [0.36, 1.32, 0.34], d: [0.95, 0, 0.25] }],
      2: [{ t: 0.65, y: -0.16, f: [0.2, 0], q: [-0.2, 1.2, 0.34], e: [-0.9, -0.1, 0.3] }, { t: -0.2, y: -0.18, z: 0.12, f: [0.2, 0.08], q: [0.1, 1.38, 0.56], e: [0.1, 0.1, 1] }, { t: -0.55, y: -0.18, z: 0.12, f: [0.2, 0.08], q: [0.52, 1.45, 0.2], e: [0.95, 0.25, 0.1] }],
      3: [{ l: 0.3, y: -0.26, r: [0.2, 1.3, 0.34], d: [0.75, 0.6, 0.2], q: [-0.2, 1.26, 0.38], e: [-0.75, 0.6, 0.2] }, { l: 0.12, y: -0.16, z: 0.16, f: [0.36, -0.12], r: [-0.12, 1.3, 0.56], d: [-0.2, 0.05, 1], q: [0.12, 1.26, 0.56], e: [0.2, 0.05, 1] }, { l: 0.3, y: -0.24, z: 0.16, f: [0.36, -0.12], r: [-0.62, 1.0, 0.02], d: [-0.8, -0.3, -0.3], q: [0.62, 1.0, 0.02], e: [0.8, -0.3, -0.3] }],
      f: [{ t: -0.3, y: -0.2, f: [0.14, 0], r: [-0.3, 1.1, -0.08], d: [0, 0, 1], q: [0.3, 1.1, -0.06], e: [0, 0, 1] }, { t: 0.1, l: 0.34, y: -0.26, z: 0.2, f: [0.42, -0.2], r: [-0.07, 1.26, 0.64], d: [0, 0.03, 1], q: [0.07, 1.2, 0.62], e: [0, 0.03, 1] }, { t: 0.1, l: 0.3, y: -0.26, z: 0.19, f: [0.42, -0.2], r: [-0.14, 1.24, 0.6], d: [-0.2, 0.03, 1], q: [0.14, 1.18, 0.58], e: [0.2, 0.03, 1] }],
      b: [{ t: -0.7, l: 0.4, y: -0.34, r: [-0.42, 0.72, 0], d: [-0.2, -0.7, 0.3], q: [0.05, 0.78, 0.2], e: [-0.1, -0.7, 0.4] }, { t: 0.35, l: 0, y: -0.12, z: 0.12, f: [0.24, -0.06], r: [-0.08, 1.12, 0.6], d: [0, 0.25, 1], q: [0.14, 1.05, 0.56], e: [0, 0.2, 1] }, { t: 0.6, l: -0.2, y: 0, z: 0.1, f: [0.24, -0.06], r: [-0.05, 1.8, 0.35], d: [0.1, 0.9, 0.1], q: [0.2, 1.72, 0.36], e: [0.1, 0.9, 0.1] }],
      d: [{ t: 0.6, l: 0.5, y: -0.46, f: [0.1, -0.08], r: [0.2, 0.75, 0.3], d: [0.9, -0.2, 0.2] }, { t: -0.2, l: 0.6, y: -0.5, z: 0.06, f: [0.16, -0.1], r: [-0.1, 0.52, 0.58], d: [0, -0.35, 1] }, { t: -0.6, l: 0.5, y: -0.48, z: 0.05, f: [0.16, -0.1], r: [-0.56, 0.62, 0.24], d: [-0.95, -0.2, 0.1] }],
      a: [{ l: -0.15, y: 0, r: [0.1, 1.75, 0.1], d: [0.5, 0.6, -0.5], q: [-0.1, 1.7, 0.14], e: [-0.5, 0.6, -0.5] }, { l: 0.5, y: 0, r: [-0.1, 1.15, 0.55], d: [-0.1, -0.1, 1], q: [0.1, 1.12, 0.55], e: [0.1, -0.1, 1] }, { l: 0.6, y: 0, r: [-0.5, 0.9, 0.2], d: [-0.7, -0.5, 0.2], q: [0.5, 0.9, 0.2], e: [0.7, -0.5, 0.2] }],
    },
    ember: {
      1: [{ t: -0.55, l: -0.08, r: [-0.32, 1.78, -0.18], d: [-0.1, 0.5, -0.85] }, { t: 0.45, l: 0.2, y: -0.14, z: 0.08, f: [0.24, -0.06], r: [-0.05, 1.42, 0.56], d: [0, 0, 1] }, { t: 0.5, l: 0.24, y: -0.15, z: 0.08, f: [0.24, -0.06], r: [0.02, 1.2, 0.54], d: [0.1, -0.2, 1] }],
      2: [{ t: 0.55, y: -0.1, f: [0.12, 0], r: [0.24, 1.3, 0.3], d: [0.9, 0.2, -0.1] }, { t: -0.1, l: 0.12, y: -0.14, z: 0.08, f: [0.2, 0], r: [-0.14, 1.34, 0.56], d: [-0.1, 0, 1] }, { t: -0.45, l: 0.1, y: -0.14, z: 0.06, f: [0.2, 0], r: [-0.58, 1.25, 0.24], d: [-0.8, 0, 0.5] }],
      3: [{ t: -0.7, l: -0.2, y: 0.02, r: [-0.3, 1.88, -0.12], d: [0.4, 0.4, -0.8] }, { t: 0.5, l: 0.35, y: -0.24, z: 0.12, f: [0.36, -0.14], r: [-0.04, 1.24, 0.6], d: [0, -0.05, 1] }, { t: 0.6, l: 0.48, y: -0.3, z: 0.12, f: [0.36, -0.14], r: [0.06, 0.8, 0.5], d: [0.1, -0.4, 0.9] }],
      f: [{ t: -0.6, y: -0.14, f: [0.16, 0], r: [-0.42, 1.24, -0.2], d: [-0.1, 0.1, -1] }, { t: 0.6, l: 0.26, y: -0.22, z: 0.16, f: [0.42, -0.18], r: [-0.02, 1.36, 0.64], d: [0, 0, 1] }, { t: 0.55, l: 0.24, y: -0.22, z: 0.15, f: [0.42, -0.18], r: [-0.02, 1.3, 0.6], d: [0, 0, 1] }],
      b: [{ t: -0.9, l: -0.25, y: 0.02, z: -0.08, r: [-0.36, 1.86, -0.24], d: [-0.2, 0.2, -0.95] }, { t: 0.5, l: 0.4, y: -0.26, z: 0.06, f: [0.2, -0.16], r: [-0.04, 1.12, 0.6], d: [0, -0.1, 1] }, { t: 0.55, l: 0.5, y: -0.3, z: 0.06, f: [0.2, -0.16], r: [0.04, 0.72, 0.5], d: [0.05, -0.4, 0.9] }],
      d: [{ t: -0.6, l: 0.4, y: -0.42, f: [0.1, -0.08], r: [-0.55, 0.85, -0.05], d: [-0.8, 0, -0.4] }, { t: 0.35, l: 0.55, y: -0.48, z: 0.05, f: [0.14, -0.1], r: [-0.08, 0.55, 0.6], d: [0, -0.1, 1] }, { t: 0.6, l: 0.5, y: -0.47, z: 0.04, f: [0.14, -0.1], r: [0.28, 0.6, 0.44], d: [0.8, -0.1, 0.4] }],
      a: [{ t: -0.4, l: -0.15, y: 0, r: [-0.3, 1.85, -0.1], d: [0, 0.4, -0.9] }, { t: 0.4, l: 0.45, y: 0, r: [-0.06, 1.15, 0.58], d: [0, -0.3, 1] }, { t: 0.45, l: 0.5, y: 0, r: [0, 0.95, 0.5], d: [0, -0.5, 0.85] }],
    },
    frost: {
      1: [{ t: -0.35, y: -0.12, r: [-0.32, 1.14, -0.16], d: [0.16, 0.14, 1] }, { t: 0.4, l: 0.14, y: -0.17, z: 0.1, f: [0.3, -0.08], r: [-0.13, 1.28, 0.38], d: [0.1, 0.06, 1] }, { t: 0.32, l: 0.12, y: -0.16, z: 0.09, f: [0.3, -0.08], r: [-0.16, 1.25, 0.28], d: [0.1, 0.06, 1] }],
      2: [{ t: 0.55, y: -0.15, f: [0.2, 0], r: [-0.06, 1.18, 0.22], d: [0.95, 0.12, 0.1] }, { t: 0.05, l: 0.1, y: -0.17, z: 0.1, f: [0.24, 0], r: [-0.12, 1.24, 0.32], d: [0, 0.05, 1] }, { t: -0.55, l: 0.1, y: -0.17, z: 0.08, f: [0.24, 0], r: [-0.18, 1.2, 0.26], d: [-0.9, 0, 0.45] }],
      3: [{ t: -0.3, l: -0.24, y: 0.02, r: [-0.2, 1.6, -0.02], d: [0.05, 0.85, -0.35] }, { t: 0.2, l: 0.32, y: -0.22, z: 0.14, f: [0.36, -0.1], r: [-0.11, 1.12, 0.32], d: [0.02, 0.1, 1] }, { t: 0.25, l: 0.45, y: -0.28, z: 0.14, f: [0.36, -0.1], r: [-0.12, 0.92, 0.3], d: [0.02, -0.36, 0.93] }],
      f: [{ t: -0.55, y: -0.18, f: [0.14, 0], r: [-0.36, 1.12, -0.24], d: [0.14, 0.08, 1] }, { t: 0.5, l: 0.28, y: -0.26, z: 0.2, f: [0.46, -0.2], r: [-0.08, 1.22, 0.44], d: [0.04, 0.03, 1] }, { t: 0.46, l: 0.26, y: -0.25, z: 0.19, f: [0.46, -0.2], r: [-0.1, 1.2, 0.38], d: [0.04, 0.03, 1] }],
      b: [{ t: -0.5, l: -0.3, y: 0.03, z: -0.05, r: [-0.18, 1.66, -0.08], d: [0, 0.6, -0.78] }, { t: 0.1, l: 0.42, y: -0.26, z: 0.1, f: [0.32, -0.12], r: [-0.1, 1.02, 0.34], d: [0, 0, 1] }, { t: 0.12, l: 0.6, y: -0.35, z: 0.1, f: [0.32, -0.12], r: [-0.1, 0.72, 0.36], d: [0, -0.36, 0.92] }],
      d: [{ t: -0.7, l: 0.4, y: -0.42, f: [0.1, -0.08], r: [-0.3, 0.74, 0.06], d: [-0.75, -0.12, 0.5] }, { t: 0.2, l: 0.5, y: -0.46, z: 0.06, f: [0.18, -0.1], r: [-0.12, 0.62, 0.3], d: [0, -0.26, 1] }, { t: 0.65, l: 0.48, y: -0.45, z: 0.05, f: [0.18, -0.1], r: [-0.04, 0.66, 0.3], d: [0.8, -0.16, 0.45] }],
      a: [{ l: -0.2, y: 0, r: [-0.14, 1.58, 0.02], d: [0, 0.7, -0.5] }, { l: 0.45, y: 0, r: [-0.11, 1.15, 0.32], d: [0, -0.2, 1] }, { l: 0.58, y: 0, r: [-0.11, 0.95, 0.32], d: [0, -0.7, 0.7] }],
    },
    reaver: {
      1: [{ t: -0.6, l: 0.1, y: -0.14, r: [-0.5, 1.45, -0.05], d: [-0.6, 0.5, -0.3] }, { t: 0.35, l: 0.24, y: -0.18, z: 0.1, f: [0.28, -0.08], r: [-0.06, 1.34, 0.52], d: [0.35, 0.2, 0.9] }, { t: 0.7, l: 0.26, y: -0.2, z: 0.09, f: [0.28, -0.08], r: [0.24, 1.0, 0.24], d: [0.7, -0.3, 0.2] }],
      2: [{ t: 0.6, l: 0.12, y: -0.15, f: [0.18, 0], q: [0.5, 1.0, 0], e: [0.6, -0.4, -0.2] }, { t: -0.35, l: 0.14, y: -0.17, z: 0.1, f: [0.22, 0.03], q: [0.05, 1.3, 0.54], e: [-0.3, 0.3, 0.9] }, { t: -0.7, l: 0.05, y: -0.14, z: 0.09, f: [0.22, 0.03], q: [-0.24, 1.66, 0.26], e: [-0.6, 0.7, 0.1] }],
      3: [{ l: -0.1, y: -0.05, r: [-0.62, 1.55, 0.02], d: [-0.8, 0.4, 0.1], q: [0.62, 1.55, 0.02], e: [0.8, 0.4, 0.1] }, { l: 0.36, y: -0.22, z: 0.15, f: [0.34, -0.1], r: [-0.12, 1.28, 0.54], d: [0.5, 0, 0.85], q: [0.12, 1.28, 0.54], e: [-0.5, 0, 0.85] }, { l: 0.46, y: -0.26, z: 0.1, f: [0.34, -0.1], r: [0.12, 1.02, 0.26], d: [0.9, -0.2, 0.1], q: [-0.12, 1.06, 0.3], e: [-0.9, -0.2, 0.1] }],
      f: [{ t: -0.6, y: -0.18, f: [0.14, 0], r: [-0.4, 0.86, -0.12], d: [0, -0.3, 0.9] }, { t: 0.5, l: 0.16, y: -0.2, z: 0.18, f: [0.42, -0.16], r: [-0.04, 1.28, 0.58], d: [0.1, 0.5, 0.85] }, { t: 0.55, l: 0.05, y: -0.14, z: 0.17, f: [0.42, -0.16], r: [0.0, 1.62, 0.44], d: [0.15, 0.95, 0.1] }],
      b: [{ l: -0.28, y: 0.03, z: -0.05, r: [-0.24, 1.92, -0.1], d: [0, 0.5, -0.85], q: [0.24, 1.92, -0.1], e: [0, 0.5, -0.85] }, { l: 0.48, y: -0.28, z: 0.13, f: [0.32, -0.12], r: [-0.13, 1.08, 0.54], d: [0, 0, 1], q: [0.13, 1.08, 0.54], e: [0, 0, 1] }, { l: 0.66, y: -0.38, z: 0.12, f: [0.32, -0.12], r: [-0.18, 0.5, 0.4], d: [0.1, -0.7, 0.6], q: [0.18, 0.5, 0.4], e: [-0.1, -0.7, 0.6] }],
      d: [{ t: 0.6, l: 0.48, y: -0.45, f: [0.1, -0.08], q: [0.55, 0.62, 0.1], e: [0.8, -0.2, 0.3] }, { t: -0.3, l: 0.6, y: -0.48, z: 0.06, f: [0.16, -0.1], q: [0.05, 0.5, 0.58], e: [-0.2, -0.3, 1] }, { t: -0.65, l: 0.56, y: -0.47, z: 0.05, f: [0.16, -0.1], q: [-0.3, 0.58, 0.36], e: [-0.9, -0.1, 0.2] }],
      a: [{ l: -0.15, y: 0, r: [-0.45, 1.75, 0], d: [-0.5, 0.5, -0.4], q: [0.45, 1.75, 0], e: [0.5, 0.5, -0.4] }, { l: 0.5, y: 0, r: [-0.12, 1.12, 0.54], d: [0.3, -0.1, 1], q: [0.12, 1.12, 0.54], e: [-0.3, -0.1, 1] }, { l: 0.62, y: 0, r: [0.08, 0.82, 0.36], d: [0.5, -0.6, 0.5], q: [-0.08, 0.82, 0.36], e: [-0.5, -0.6, 0.5] }],
    },
    hex: {
      1: [{ t: -0.85, y: -0.12, f: [0.1, -0.05], r: [-0.4, 1.3, -0.02], d: [-0.85, 0.3, -0.45] }, { t: 0.1, l: 0.12, y: -0.16, z: 0.08, f: [0.26, -0.08], r: [-0.12, 1.26, 0.42], d: [-0.1, 0.12, 1] }, { t: 0.7, l: 0.14, y: -0.17, z: 0.07, f: [0.26, -0.08], r: [0.16, 1.16, 0.34], d: [0.92, -0.08, 0.4] }],
      2: [{ t: 0.8, y: -0.13, f: [0.2, 0], r: [0.2, 1.18, 0.28], d: [0.95, -0.1, -0.2] }, { t: 0, l: 0.1, y: -0.17, z: 0.09, f: [0.26, 0], r: [-0.08, 1.24, 0.42], d: [0.1, 0.1, 1] }, { t: -0.75, l: 0.08, y: -0.16, z: 0.07, f: [0.26, 0], r: [-0.34, 1.34, 0.24], d: [-0.9, 0.35, 0.2] }],
      3: [{ t: -0.7, l: 0.2, y: -0.28, r: [-0.36, 0.82, 0.06], d: [-0.6, -0.5, -0.4] }, { t: 0.15, l: 0.08, y: -0.14, z: 0.13, f: [0.34, -0.1], r: [-0.08, 1.14, 0.44], d: [0, 0.1, 1] }, { t: 0.6, l: -0.2, y: 0.02, z: 0.1, f: [0.34, -0.1], r: [0.06, 1.66, 0.24], d: [0.4, 0.9, 0] }],
      f: [{ t: -0.4, y: -0.16, f: [0.12, 0], r: [-0.24, 1.46, 0.02], d: [-0.1, 0.75, -0.6] }, { t: 0.2, l: 0.22, y: -0.22, z: 0.18, f: [0.44, -0.18], r: [-0.08, 1.3, 0.46], d: [0, 0.16, 1] }, { t: 0.3, l: 0.36, y: -0.26, z: 0.17, f: [0.44, -0.18], r: [-0.06, 1.0, 0.42], d: [0.1, -0.25, 0.95] }],
      b: [{ t: -0.2, l: -0.28, y: 0.03, z: -0.05, r: [-0.1, 1.82, -0.04], d: [0, 0.45, -0.88] }, { t: 0.05, l: 0.42, y: -0.25, z: 0.13, f: [0.34, -0.12], r: [-0.08, 1.12, 0.46], d: [0, 0.06, 1] }, { t: 0.05, l: 0.6, y: -0.35, z: 0.12, f: [0.34, -0.12], r: [-0.08, 0.7, 0.42], d: [0, -0.35, 0.93] }],
      d: [{ t: -0.9, l: 0.4, y: -0.42, f: [0.1, -0.08], r: [-0.42, 0.74, 0.02], d: [-0.95, -0.12, -0.2] }, { t: 0.15, l: 0.52, y: -0.46, z: 0.06, f: [0.2, -0.1], r: [-0.08, 0.6, 0.42], d: [0, -0.22, 1] }, { t: 0.85, l: 0.46, y: -0.44, z: 0.05, f: [0.2, -0.1], r: [0.22, 0.66, 0.28], d: [0.98, -0.12, 0.1] }],
      a: [{ l: -0.2, y: 0, r: [-0.12, 1.75, 0], d: [-0.2, 0.55, -0.8] }, { l: 0.46, y: 0, r: [-0.08, 1.15, 0.44], d: [0, -0.1, 1] }, { l: 0.6, y: 0, r: [-0.05, 0.86, 0.38], d: [0.1, -0.65, 0.75] }],
    },
    // Sword in one hand, a shield of light in the other: cut, shove with the shield, cut again.
    msa: {
      1: [{ t: -0.6, y: -0.12, r: [-0.45, 1.55, 0], d: [-0.6, 0.6, -0.5] }, { t: 0.4, l: 0.16, y: -0.17, z: 0.1, f: [0.28, -0.08], r: [-0.04, 1.38, 0.56], d: [0.1, 0.1, 1], q: [0.24, 1.2, 0.2] }, { t: 0.7, l: 0.2, y: -0.18, z: 0.1, f: [0.28, -0.08], r: [0.3, 1.1, 0.4], d: [0.9, -0.3, 0.3], q: [0.3, 1.15, 0.12] }],
      2: [{ t: 0.5, y: -0.16, f: [0.2, 0], q: [0.34, 1.2, 0.1], r: [-0.3, 1.05, 0.1] }, { t: -0.45, l: 0.2, y: -0.18, z: 0.12, f: [0.28, 0.02], q: [0.02, 1.34, 0.64], r: [-0.42, 1.05, -0.05], d: [-0.5, 0.5, -0.5] }, { t: -0.6, l: 0.2, y: -0.18, z: 0.12, f: [0.28, 0.02], q: [-0.06, 1.34, 0.6], r: [-0.46, 1.1, -0.08], d: [-0.6, 0.5, -0.5] }],
      3: [{ t: -0.8, l: -0.1, y: -0.06, r: [-0.5, 1.7, -0.12], d: [-0.4, 0.6, -0.7] }, { t: 0.45, l: 0.3, y: -0.22, z: 0.15, f: [0.38, -0.12], r: [-0.04, 1.2, 0.58], d: [0.05, 0, 1], q: [0.32, 1.15, 0.05] }, { t: 0.8, l: 0.4, y: -0.28, z: 0.14, f: [0.38, -0.12], r: [0.3, 0.8, 0.36], d: [0.8, -0.5, 0.3], q: [0.36, 1.1, 0] }],
      f: [{ t: -0.55, y: -0.2, f: [0.14, 0], r: [-0.38, 1.2, -0.1], d: [0.05, 0.05, 1] }, { t: 0.5, l: 0.26, y: -0.25, z: 0.2, f: [0.46, -0.2], r: [-0.02, 1.3, 0.64], d: [0, 0.03, 1], q: [0.3, 1.15, 0.05] }, { t: 0.45, l: 0.24, y: -0.25, z: 0.19, f: [0.46, -0.2], r: [-0.03, 1.28, 0.6], d: [0, 0.03, 1], q: [0.3, 1.15, 0.05] }],
      b: [{ t: -0.5, l: -0.24, y: 0.03, z: -0.05, r: [-0.24, 1.9, -0.1], d: [0, 0.4, -0.9] }, { t: 0.25, l: 0.42, y: -0.26, z: 0.13, f: [0.34, -0.12], r: [-0.04, 1.1, 0.58], d: [0, 0, 1], q: [0.3, 1.2, 0.15] }, { t: 0.3, l: 0.58, y: -0.35, z: 0.12, f: [0.34, -0.12], r: [0, 0.65, 0.48], d: [0.05, -0.5, 0.85], q: [0.34, 1.05, 0.1] }],
      d: [{ t: -0.7, l: 0.42, y: -0.43, f: [0.1, -0.08], r: [-0.5, 0.75, 0.05], d: [-0.85, -0.1, 0.2] }, { t: 0.3, l: 0.55, y: -0.47, z: 0.06, f: [0.18, -0.1], r: [-0.05, 0.55, 0.58], d: [0.05, -0.3, 1] }, { t: 0.7, l: 0.5, y: -0.46, z: 0.05, f: [0.18, -0.1], r: [0.32, 0.62, 0.36], d: [0.95, -0.15, 0.2] }],
      a: [{ l: -0.18, y: 0, r: [-0.25, 1.85, 0], d: [0, 0.5, -0.85] }, { l: 0.48, y: 0, r: [-0.05, 1.12, 0.56], d: [0, -0.1, 1] }, { l: 0.6, y: 0, r: [0, 0.86, 0.45], d: [0, -0.6, 0.8] }],
    },
    ronin: {
      1: [{ t: -0.5, l: -0.06, y: -0.1, r: [-0.2, 1.6, 0.1], d: [-0.2, 0.72, -0.66] }, { t: 0.3, l: 0.2, y: -0.17, z: 0.1, f: [0.3, -0.08], r: [-0.02, 1.32, 0.5], d: [0.05, 0.12, 1] }, { t: 0.62, l: 0.24, y: -0.19, z: 0.1, f: [0.3, -0.08], r: [0.2, 1.02, 0.4], d: [0.72, -0.5, 0.48] }],
      2: [{ t: 0.75, y: -0.16, f: [0.2, 0], r: [0.24, 1.14, 0.28], d: [0.82, -0.1, -0.4] }, { t: 0, l: 0.14, y: -0.18, z: 0.1, f: [0.26, 0], r: [0, 1.28, 0.5], d: [0, 0.05, 1] }, { t: -0.65, l: 0.1, y: -0.18, z: 0.08, f: [0.26, 0], r: [-0.34, 1.34, 0.32], d: [-0.92, 0.25, 0.2] }],
      3: [{ t: -0.6, l: 0.36, y: -0.32, r: [-0.26, 0.86, 0.14], d: [-0.4, -0.7, -0.45] }, { t: 0.2, l: 0.06, y: -0.14, z: 0.14, f: [0.36, -0.1], r: [-0.01, 1.12, 0.52], d: [0, 0.12, 1] }, { t: 0.4, l: -0.2, y: 0.01, z: 0.1, f: [0.36, -0.1], r: [0.06, 1.68, 0.3], d: [0.25, 0.94, 0.05] }],
      f: [{ t: -0.45, y: -0.2, f: [0.14, 0], r: [-0.22, 1.2, 0.06], d: [0.08, 0.05, 1] }, { t: 0.25, l: 0.3, y: -0.27, z: 0.2, f: [0.48, -0.2], r: [-0.01, 1.28, 0.6], d: [0, 0.03, 1] }, { t: 0.25, l: 0.28, y: -0.27, z: 0.19, f: [0.48, -0.2], r: [-0.01, 1.26, 0.56], d: [0, 0.03, 1] }],
      b: [{ t: -0.1, l: -0.26, y: 0.03, z: -0.05, r: [-0.04, 1.86, 0], d: [0, 0.5, -0.86] }, { t: 0.05, l: 0.42, y: -0.26, z: 0.14, f: [0.36, -0.12], r: [0, 1.08, 0.54], d: [0, 0.02, 1] }, { t: 0.05, l: 0.6, y: -0.36, z: 0.12, f: [0.36, -0.12], r: [0, 0.68, 0.48], d: [0, -0.4, 0.92] }],
      d: [{ t: -0.8, l: 0.4, y: -0.42, f: [0.1, -0.08], r: [-0.36, 0.8, 0.12], d: [-0.9, -0.1, 0] }, { t: 0.25, l: 0.54, y: -0.46, z: 0.06, f: [0.2, -0.1], r: [0, 0.62, 0.54], d: [0.05, -0.28, 1] }, { t: 0.75, l: 0.46, y: -0.44, z: 0.05, f: [0.2, -0.1], r: [0.34, 0.7, 0.32], d: [0.95, -0.12, 0.1] }],
      a: [{ l: -0.22, y: 0, r: [-0.05, 1.85, 0.02], d: [0, 0.5, -0.85] }, { l: 0.48, y: 0, r: [0, 1.12, 0.54], d: [0, -0.1, 1] }, { l: 0.62, y: 0, r: [0, 0.84, 0.44], d: [0, -0.65, 0.75] }],
    },
    titan: {
      1: [{ t: -0.9, y: -0.14, r: [-0.42, 1.35, 0.1], d: [-0.85, 0.35, -0.35] }, { t: 0.35, l: 0.18, y: -0.18, z: 0.1, f: [0.28, -0.08], r: [0, 1.3, 0.52], d: [0.05, 0.1, 1] }, { t: 0.85, l: 0.15, y: -0.18, z: 0.08, f: [0.28, -0.08], r: [0.34, 1.2, 0.3], d: [0.95, -0.05, 0.25] }],
      2: [{ t: 0.95, y: -0.16, f: [0.14, 0], r: [0.36, 1.15, 0.14], d: [0.85, 0.1, -0.5] }, { t: -0.1, l: 0.16, y: -0.18, z: 0.1, f: [0.24, 0], r: [0.02, 1.28, 0.52], d: [-0.05, 0.08, 1] }, { t: -0.7, l: 0.12, y: -0.18, z: 0.08, f: [0.24, 0], r: [-0.34, 1.32, 0.34], d: [-0.95, 0.1, 0.25] }],
      3: [{ t: -0.7, l: 0.5, y: -0.36, r: [-0.36, 0.68, 0.12], d: [-0.5, -0.75, -0.2] }, { t: 0.2, l: 0.05, y: -0.14, z: 0.12, f: [0.32, -0.1], r: [-0.02, 1.08, 0.54], d: [0, 0.15, 1] }, { t: 0.4, l: -0.25, y: 0.02, z: 0.08, f: [0.32, -0.1], r: [0.08, 1.7, 0.26], d: [0.15, 0.95, -0.15] }],
      f: [{ t: -0.4, y: -0.2, f: [0.14, 0], r: [-0.14, 1.12, 0.12], d: [0.05, 0.1, 1] }, { t: 0.2, l: 0.3, y: -0.26, z: 0.2, f: [0.44, -0.18], r: [0, 1.24, 0.62], d: [0, 0.05, 1] }, { t: 0.2, l: 0.28, y: -0.26, z: 0.19, f: [0.44, -0.18], r: [0, 1.22, 0.58], d: [0, 0.05, 1] }],
      b: [{ t: -0.2, l: -0.32, y: 0.03, z: -0.05, r: [-0.06, 1.95, -0.05], d: [0, 0.35, -0.95] }, { t: 0.05, l: 0.5, y: -0.28, z: 0.14, f: [0.34, -0.12], r: [0, 1.05, 0.56], d: [0, 0, 1] }, { t: 0.05, l: 0.72, y: -0.4, z: 0.12, f: [0.34, -0.12], r: [0, 0.55, 0.5], d: [0, -0.42, 0.9] }],
      d: [{ t: -0.9, l: 0.4, y: -0.4, f: [0.1, -0.08], r: [-0.42, 0.78, 0.08], d: [-0.9, -0.15, -0.1] }, { t: 0.3, l: 0.55, y: -0.44, z: 0.06, f: [0.18, -0.1], r: [0, 0.62, 0.54], d: [0.05, -0.32, 1] }, { t: 0.8, l: 0.45, y: -0.42, z: 0.05, f: [0.18, -0.1], r: [0.36, 0.72, 0.3], d: [0.95, -0.15, 0.1] }],
      a: [{ l: -0.25, y: 0, r: [-0.06, 1.92, 0], d: [0, 0.4, -0.9] }, { l: 0.5, y: 0, r: [0, 1.1, 0.54], d: [0, -0.1, 1] }, { l: 0.65, y: 0, r: [0, 0.8, 0.42], d: [0, -0.7, 0.7] }],
    },
  };
  // The staff borrows its shapes from the other long weapons: wide sweeps, a lunge, an overhead, and an upward swing.
  STRIKES.baba = { 1: STRIKES.hex[1], 2: STRIKES.hex[2], 3: STRIKES.titan[3], f: STRIKES.hex.f.map((p, i) => i ? { ...p, d: [0, 0.03, 1], r: [-0.06, 1.26, i === 1 ? 0.5 : 0.44] } : { ...p, r: [-0.3, 1.16, -0.05], d: [0.05, 0.05, 1] }), b: STRIKES.ronin.b, d: STRIKES.hex.d, a: STRIKES.titan.a };
  // The shears: slow arcs, sudden stabs.
  STRIKES.doll = { 1: STRIKES.hex[1], 2: STRIKES.hex[2], 3: STRIKES.ronin.a.map(p => ({ ...p, y: -0.14, z: 0.1 })), f: STRIKES.ronin.f, b: STRIKES.ronin.b, d: STRIKES.ronin.d, a: STRIKES.ronin.a };
  const SHELL = { doll: { t: 0, l: 0.05, y: -0.12, r: [-0.13, 1.3, 0.38], d: [0.75, 0.6, 0.1], q: [0.13, 1.3, 0.4], e: [-0.6, 0.7, 0.1] }, baba: { t: 0, l: 0.1, y: -0.12, r: [-0.17, 1.34, 0.4], d: [-0.95, 0.35, 0.1] }, msa: { t: -0.35, l: 0.18, y: -0.15, r: [-0.34, 1.05, 0.1], d: [0.1, 0.6, 0.7], q: [0.02, 1.36, 0.5], e: [-0.1, 1, 0.1] }, volt: { l: 0.15, y: -0.12, r: [0.08, 1.4, 0.36], d: [0.75, 0.65, 0.1], q: [-0.08, 1.38, 0.42], e: [-0.75, 0.65, 0.1] }, shade: { l: 0.2, y: -0.15, r: [0.08, 1.38, 0.36], d: [0.7, 0.7, 0.1], q: [-0.08, 1.35, 0.42], e: [-0.7, 0.7, 0.1] }, ember: { l: 0.18, y: -0.12, r: [-0.1, 1.42, 0.3], d: [0.3, 0.9, 0.1], q: [0.1, 1.42, 0.33], e: [-0.2, 0.9, 0.1] }, titan: { t: 0, l: 0.12, y: -0.12, r: [-0.18, 1.36, 0.42], d: [-1, 0.25, 0.05] }, frost: { t: 0, l: 0.12, y: -0.12, r: [-0.21, 1.3, 0.34], d: [0.97, 0.22, 0.1] }, ronin: { t: 0, l: 0.14, y: -0.12, r: [-0.13, 1.26, 0.38], d: [0.72, 0.68, 0.08] }, reaver: { l: 0.2, y: -0.15, r: [0.06, 1.36, 0.36], d: [0.7, 0.7, 0.15], q: [-0.06, 1.34, 0.42], e: [-0.7, 0.7, 0.15] }, hex: { t: 0, l: 0.1, y: -0.12, r: [-0.16, 1.34, 0.38], d: [-0.95, 0.4, 0.1] } };
  for (const w of who) {
    const h = HOLD[w], up = (p, k) => ({ ...p, y: (p.y ?? h.y) - k, r: (p.r ?? h.r).map((v, i) => i === 1 ? v - k * 0.8 : v), ...(h.q ? { q: (p.q ?? h.q).map((v, i) => i === 1 ? v - k * 0.8 : v) } : {}) });
    arc(`guard_${w}`, w, [[0, {}], [0.45, up({}, 0.018)], [0.9, {}], [1.35, up({}, 0.022)], [1.8, {}]]);
    arc(`block_${w}`, w, [[0, SHELL[w]], [0.6, up(SHELL[w], 0.008)], [1.2, SHELL[w]]]);
    arc(`blockHit_${w}`, w, [[0, SHELL[w]], [0.05, { ...up(SHELL[w], 0.03), z: -0.13, l: -0.05 }], [0.3, SHELL[w]]]);
    arc(`duck_${w}`, w, [[0, { ...up({}, 0.4), l: 0.42 }], [0.5, { ...up({}, 0.385), l: 0.42 }], [1, { ...up({}, 0.4), l: 0.42 }]]);
    for (const k in STRIKES[w]) hitClip(w, k, ...STRIKES[w][k]);
    { const m = MOVES[w + 'X'], B = STRIKES[w].b; arc(w + 'X', w, [[0, {}], [m.at * 0.36, STRIKES[w][2][0]], [m.at * 0.62, B[0]], [m.at * 0.82, B[0]], [m.at, B[1]], [m.at + 0.09, B[2]], [m.at + 0.24, B[2]], [m.dur, {}]]); }
    // Emotes with a weapon out: the same move, fingers still round the grip.
    for (const n of Object.keys(out).filter(k => /^em_[a-z]+$/.test(k))) {
      const base = out[n], grip = out[`guard_${w}`].tracks.filter(t => /^(thumb|index|middle|ring|pinky)/.test(t.name)).map(t => { const c = t.clone(), z = c.getValueSize(); c.times = c.times.slice(0, 1); c.values = c.values.slice(0, z); return c; });
      const has = new Set(grip.map(t => t.name)); out[`${n}_${w}`] = new THREE.AnimationClip(`${n}_${w}`, base.duration, [...base.tracks.filter(t => !has.has(t.name)).map(t => t.clone()), ...grip]);
    }
    // Same footwork, with the armed stance above the waist.
    for (const n of ['run', 'stepL', 'stepR', 'stepB', 'leap']) {
      const base = out[n], d = base.duration, k = d / 0.9, tr = out[`guard_${w}`].tracks.filter(t => /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(t.name)).map(t => { const c = t.clone(), m = Array.from(c.times).filter(x => x <= 0.901).length, z = c.getValueSize(); c.times = c.times.slice(0, m).map(x => x * k); c.values = c.values.slice(0, m * z); return c; });
      const has = new Set(tr.map(t => t.name)); out[`${n}_${w}`] = new THREE.AnimationClip(`${n}_${w}`, d, [...base.tracks.filter(t => !has.has(t.name)).map(t => t.clone()), ...tr]);
    }
  }
  pose(G, 0);
  for (const n in bones) bones[n].quaternion.copy(rest[n]);
  bones.pelvis.position.copy(restHip);
  return out;
}
