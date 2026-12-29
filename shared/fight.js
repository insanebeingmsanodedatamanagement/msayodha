// MSA Yodha: the fight itself. No graphics and no networking, just the rules at 60 steps a second.
// Units are metres and seconds. A fighter with yaw 0 faces +z.

export const ARENA = 8.2;
export const BTN = { light: 1, heavy: 2, power: 4, ult: 8, block: 16, jump: 32, up: 64, down: 128, low: 256, arm: 512 }; // low: aim the next attack low without crouching first

export const CHARS = {
  volt: { name: 'Vajra', mass: 1, hp: 112, speed: 4.5, dmg: 1.005, cd: 4.5, power: 'Arc Dash', ult: 'Thunderhead', style: 'Fast and in your face', color: '#58c7ff' },
  ember: { name: 'Jwala', mass: 0.92, hp: 106, speed: 4.1, dmg: 1.075, cd: 3.1, power: 'Fire Bolt', ult: 'Burnout', style: 'Hits from range', color: '#ff6b2c' },
  shade: { name: 'Saaya', mass: 0.9, hp: 100, speed: 4.8, dmg: 1.055, cd: 4.4, power: 'Blink Strike', ult: 'Lights Out', style: 'Appears behind you', color: '#b377ff' },
  titan: { name: 'Parvat', mass: 1.3, hp: 122, speed: 3.5, dmg: 1.06, cd: 5.5, power: 'Ground Pound', ult: 'Faultline', style: 'Slow, tough, brutal', color: '#5fe39a' },
  frost: { name: 'Himani', mass: 0.95, hp: 107, speed: 4.2, dmg: 1.015, cd: 4.9, power: 'Ice Spikes', ult: 'Absolute Zero', style: 'Keeps you at arm’s length', color: '#c4ecff' },
  ronin: { name: 'Ranveer', mass: 1.05, hp: 114, speed: 4.2, dmg: 1.11, cd: 4.3, power: 'Crescent Wave', ult: 'One Cut', style: 'Calm, precise, deadly', color: '#ff3347' },
  reaver: { name: 'Kaal', mass: 1.08, hp: 115, speed: 4, dmg: 1.085, cd: 5.3, power: 'Grave Hook', ult: 'Dragged Under', style: 'Drags you to him', color: '#d3e83a' },
  hex: { name: 'Mayavi', mass: 0.95, hp: 100, speed: 4.4, dmg: 1.03, cd: 5.1, power: 'Dead Hands', ult: 'Nightmare', style: 'Never lets you stand still', color: '#ff4fae' },
  msa: { name: 'MSA', mass: 1, hp: 111, speed: 4.3, dmg: 1.08, cd: 4, power: 'Seeker Drone', ult: 'System Override', style: 'Clever, calm, one step ahead', color: '#ffc23a' },
  doll: { name: 'Gudiya', mass: 0.88, hp: 92, speed: 4.5, dmg: 0.91, cd: 5.6, power: 'Broken Crawl', ult: 'Playtime', style: 'Smiles. Never blinks.', color: '#f3dfc0' },
  baba: { name: 'Baba', mass: 1.02, hp: 122, speed: 4.1, dmg: 1.14, cd: 4, power: 'Cyclone Palm', ult: 'Sky Palm', style: 'Peaceful, until he isn’t', color: '#6f8cff' },
};

// at: when it connects. act: how long it stays dangerous. cancel: earliest moment the next hit of a chain can start.
// range: how far the fist or foot really gets, plus half a body. y: height of the blow above the attacker's feet; r: how tall it is.
export const MOVES = {
  l1: { dur: 0.34, at: 0.08, range: 1.15, y: 1.42, dmg: 4, stun: 0.38, kb: 1.3, cancel: 0.17, lunge: 4 },
  l2: { dur: 0.38, at: 0.1, range: 1.2, y: 1.42, dmg: 5, stun: 0.42, kb: 1.5, cancel: 0.2, lunge: 4.5 },
  l3: { dur: 0.62, at: 0.17, range: 1.3, y: 1.4, dmg: 9, kb: 5, up: 3.8, lunge: 5 },
  h: { dur: 0.46, at: 0.14, range: 1.4, y: 1.2, dmg: 9, stun: 0.5, kb: 4, lunge: 3.2 },
  h2: { dur: 0.64, at: 0.17, range: 1.15, y: 1.1, r: 0.5, dmg: 10, kb: 2.2, up: 6, lunge: 4 }, // uppercut: out of a chain, or up out of a crouch
  fp: { dur: 0.44, at: 0.13, range: 1.25, y: 1.35, dmg: 7, stun: 0.44, kb: 3, cancel: 0.27, lunge: 6 }, // forward: stepping straight
  bp: { dur: 0.53, at: 0.2, range: 1.2, y: 1.45, dmg: 9, stun: 0.62, kb: 4.5, lunge: 3.5 }, // back: spinning backfist
  dp: { dur: 0.31, at: 0.08, range: 1.15, y: 0.85, dmg: 4, stun: 0.34, kb: 1.2, cancel: 0.16 }, // crouching: body shot
  fk: { dur: 0.52, at: 0.16, range: 1.5, y: 0.98, dmg: 10, stun: 0.5, kb: 7.5, lunge: 5 }, // forward: side kick, shoves them away
  bk: { dur: 0.57, at: 0.2, range: 1.35, y: 1.5, dmg: 13, kb: 4.5, up: 3.6, lunge: 3.5 }, // back: spinning hook kick to the head
  dk: { dur: 0.5, at: 0.15, range: 1.35, y: 0.15, dmg: 7, kb: 1.4, up: 2.7 }, // crouching: sweep, takes the legs away
  ap: { dur: 0.42, at: 0.1, act: 0.3, range: 1.15, y: 0.9, r: 0.3, dmg: 7, stun: 0.45, kb: 2.5 }, // in the air
  air: { dur: 0.5, at: 0.09, act: 0.3, range: 1.35, y: 0.9, r: 0.25, dmg: 9, stun: 0.5, kb: 5.5 },
  slam: { dur: 0.95, at: 9, range: 1.8, y: 0.1, r: 0.2, dmg: 12, kb: 4, up: 3.8 },
  throw: { dur: 0.75, at: 0.16, range: 1.15, y: 1.35, dmg: 13, kb: 6.5, up: 3.6, lunge: 3 },
  volt: { dur: 0.62, at: 0.16, range: 1.5, y: 1, r: 0.3, dmg: 13, kb: 4, up: 3.6 },
  ember: { dur: 0.62, at: 0.26, range: 0, y: 1.2, dmg: 13, kb: 5, up: 3.2 },
  shade: { dur: 0.78, at: 0.34, range: 1.6, y: 1, r: 0.4, dmg: 13, stun: 0.7, kb: 2 },
  titan: { dur: 0.95, at: 0.42, range: 3.3, y: 0.05, r: 0.25, dmg: 15, kb: 4, up: 5 },
  frost: { dur: 0.64, at: 0.24, range: 0, y: 0.25, r: 0.25, dmg: 10, stun: 0.85, kb: 0.6 }, // spikes race along the floor: jump them, or be frozen to the spot
  ronin: { dur: 0.6, at: 0.22, range: 0, y: 1.3, r: 0.15, dmg: 12, kb: 4, up: 3.2 }, // a flying cut at chest height: goes through everyone, over anyone ducking
  reaver: { dur: 0.78, at: 0.2, range: 0, y: 1.3, r: 0.2, dmg: 6, stun: 0.7, kb: 0.1 }, // a hook on a chain: whoever it catches is dragged to him. Duck it, sidestep it or block it
  hex: { dur: 0.54, at: 0.13, range: 0, y: 0.2, r: 0.2, dmg: 11, stun: 0.95, kb: 0.1 }, // the dead reach up where the enemy is heading: jump, dodge, or turn back
  msa: { dur: 0.56, at: 0.2, range: 0, y: 1.2, r: 0.2, dmg: 12, stun: 0.6, kb: 3 }, // a drone that steers itself: duck it, block it, or dodge past it
  doll: { dur: 0.86, at: 0.2, range: 1.25, y: 0.2, r: 0.25, dmg: 12, stun: 0.9, kb: 0.4 }, // down on all fours and at your ankles: under anything thrown at her head. Jump it or block it
  baba: { dur: 0.74, at: 0.34, range: 2.25, y: 1, r: 0.6, dmg: 14, kb: 6, up: 4 }, // he whirls round and the air drags everyone close by towards him, then one palm throws them all back out
  ult: { dur: 0.8, at: 0.25, range: 2.4, y: 1, r: 0.5, dmg: 34, lunge: 8.5 },
};

export const ULT_SHARE = 0.28, HIT_SHARE = 0.18;

// Powers that travel. lo to hi: the height they cover. r: how wide. life and speed set how far they go.
export const SHOTS = {
  ember: { lo: 1.1, hi: 1.3, r: 0.7, life: 1.4, speed: 13 },
  frost: { lo: 0, hi: 0.45, r: 0.75, life: 0.48, speed: 11.5 },
  ronin: { lo: 1.15, hi: 1.45, r: 0.95, life: 0.62, speed: 15, through: true },
  reaver: { lo: 1.15, hi: 1.45, r: 0.6, life: 0.3, speed: 18, pull: 0.26 }, // pull: seconds to reel them in
  hex: { lo: 0, hi: 0.45, r: 0.95, life: 0.3, speed: 0, wait: 0.17, through: true }, // wait: the ground stirs before anything comes up
  msa: { lo: 1.05, hi: 1.35, r: 0.55, life: 1.2, speed: 8.5, home: 2.3 }, // home: how sharply it can turn after them
};

// Weapons. Drawn, they take over the punches; kicks and powers stay the same. t: how slow, reach: how far, dmg and kb: how hard.
export const WEAPONS = {
  volt: { name: 'Shock sticks', about: 'Two quick electric sticks', t: 0.86, reach: 1.45, dmg: 0.95, kb: 1 },
  ember: { name: 'Fire whip', about: 'A burning chain with a long reach', t: 1.22, reach: 2.45, dmg: 0.85, kb: 0.9 },
  shade: { name: 'Twin blades', about: 'Fast cuts from both hands', t: 0.94, reach: 1.45, dmg: 1.02, kb: 0.8 },
  titan: { name: 'War hammer', about: 'Slow, and it sends people flying', t: 1.5, reach: 1.8, dmg: 1.5, kb: 1.5 },
  frost: { name: 'Ice spear', about: 'Long thrusts that keep people away', t: 1.12, reach: 2.05, dmg: 0.95, kb: 1 },
  ronin: { name: 'Talwar', about: 'Clean, two-handed cuts', t: 1.04, reach: 1.65, dmg: 1.1, kb: 0.95 },
  reaver: { name: 'Reaping hooks', about: 'Two curved hooks that tear and pull', t: 1, reach: 1.5, dmg: 1.04, kb: 0.7 },
  hex: { name: 'Grave scythe', about: 'Wide, slow, terrible sweeps', t: 1.22, reach: 1.95, dmg: 1.12, kb: 1 },
  msa: { name: 'Light blade', about: 'A sword of hard light, and a shield to match', t: 0.98, reach: 1.62, dmg: 1.02, kb: 0.9 },
  doll: { name: 'Big scissors', about: 'Long, sharp and older than she is', t: 1, reach: 1.6, dmg: 1.03, kb: 0.8 },
  baba: { name: 'Old staff', about: 'Wide sweeps and long pokes from an old wooden staff', t: 1.12, reach: 1.9, dmg: 1.05, kb: 1.1 },
};
// 1, 2, 3: the combo. f: forward. b: back, an overhead that catches crouchers. d: at the legs. a: in the air. cos: swings that catch everyone in an arc.
const ARMED = {
  1: { dur: 0.4, at: 0.11, y: 1.42, dmg: 5, stun: 0.4, kb: 1.3, cancel: 0.2, lunge: 4 },
  2: { dur: 0.43, at: 0.12, y: 1.35, dmg: 6, stun: 0.44, kb: 1.5, cancel: 0.23, lunge: 4.5, cos: 0.5 },
  3: { dur: 0.69, at: 0.2, y: 1.2, r: 0.4, dmg: 10, kb: 4.5, up: 3.8, lunge: 5 },
  f: { dur: 0.5, at: 0.15, y: 1.3, dmg: 8, stun: 0.46, kb: 3, cancel: 0.3, lunge: 6 },
  b: { dur: 0.68, at: 0.25, y: 1, r: 0.6, dmg: 12, kb: 3, up: 4.4, lunge: 3.5 },
  d: { dur: 0.48, at: 0.15, y: 0.25, r: 0.2, dmg: 6, stun: 0.4, kb: 1.5, cancel: 0.24, low: true },
  a: { dur: 0.48, at: 0.11, act: 0.27, y: 0.9, r: 0.35, dmg: 8, stun: 0.48, kb: 3.5 },
};
for (const [c, w] of Object.entries(WEAPONS)) for (const [k, m] of Object.entries(ARMED)) {
  const o = MOVES[c + k] = { ...m, w: c, range: w.reach, dmg: m.dmg * w.dmg, kb: m.kb * w.kb };
  for (const n of ['dur', 'at', 'cancel']) if (m[n]) o[n] = m[n] * w.t;
}
// Heavy attacks: keep punch or kick held down and the first blow runs on into a big one. Everyone's looks different; all are equally strong.
// H: fists. K: feet. X: fists with the weapon out.
export const HEAVY = { volt: ['Thunder Fist', 'Storm Kick'], ember: ['Fire Palms', 'Burning Wheel'], shade: ['Shadow Cross', 'Night Flip'], titan: ['Mountain Hammer', 'Giant’s Boot'], frost: ['Rising Glacier', 'Icefall Axe'], ronin: ['Turning Fist', 'Lion Kick'], reaver: ['Bone Breaker', 'Coffin Knee'], hex: ['Witch’s Claws', 'Black Whirl'], msa: ['Shield Ram', 'Rocket Kick'], doll: ['Spinning Top', 'Snapped Leg'], baba: ['Hard Head', 'Flying Knees'] };
for (const c in HEAVY) {
  MOVES[c + 'H'] = { dur: 0.84, at: 0.36, range: 1.6, y: 1.2, r: 0.35, dmg: 14, kb: 7, up: 4, lunge: 6.5, hv: true };
  MOVES[c + 'K'] = { dur: 0.84, at: 0.36, range: 1.75, y: 1.15, r: 0.35, dmg: 13, kb: 8.5, up: 3.5, lunge: 6, hv: true };
  const w = WEAPONS[c], k = Math.sqrt(w.t); MOVES[c + 'X'] = { dur: 0.88 * k, at: 0.38 * k, range: w.reach + 0.1, y: 1.1, r: 0.6, dmg: 14 * Math.sqrt(w.dmg), kb: 6.5, up: 4.2, lunge: 6, hv: true, w: c };
}
// Grabs. Caught, you have a moment to slip out; after that you're going on the floor. Everyone throws in their own way, and all throws are equally strong.
// Each path: [time, how far round the thrower, how far away, height of the middle of the body, how far tipped over].
const HELD = 0.72, UP = 0.95; export const UPRIGHT = UP;
export const SLIP = 0.42; // how long there is to get out
export const THROWS = {
  slam: { at: 1.0, dur: 1.42, path: [[0, 0, HELD, UP, 0], [0.42, 0, 0.66, 1, 0], [0.68, 0, 0.14, 2.12, -1.5], [0.86, 0, 0.16, 2.2, -1.6], [1.0, 0, 1.05, 0.22, -1.57]] },
  over: { at: 0.9, dur: 1.36, path: [[0, 0, HELD, UP, 0], [0.42, 0, 0.6, UP, 0.2], [0.66, 0, 0.05, 1.78, 1.9], [0.78, 0, -0.55, 1.35, 3.3], [0.9, 0, -1.05, 0.22, 4.71]] },
  hip: { at: 0.86, dur: 1.3, path: [[0, 0, HELD, UP, 0], [0.42, -0.2, 0.56, UP, 0.25], [0.64, -1.5, 0.52, 1.3, 1.9], [0.86, -2.9, 1.0, 0.22, 4.71]] },
  spin: { at: 1.24, dur: 1.66, kb: 9, path: [[0, 0, HELD, UP, 0], [0.42, 0, 0.7, UP, 0], [0.58, 1.1, 1.1, 0.95, -1.2], [0.8, 4.6, 1.25, 1.0, -1.45], [1.02, 8.9, 1.28, 1.1, -1.45], [1.24, 12.57, 1.3, 1.2, -1.45]] },
  lift: { at: 1.04, dur: 1.44, path: [[0, 0, HELD, UP, 0], [0.42, 0, 0.62, 1.0, 0], [0.6, 0, 0.6, 1.5, -0.08], [0.88, 0, 0.6, 1.56, -0.08], [1.04, 0, 0.98, 0.22, -1.57]] },
  trip: { at: 0.7, dur: 1.16, path: [[0, 0, HELD, UP, 0], [0.42, 0, 0.64, UP, 0], [0.52, 0, 0.66, 1.02, -0.35], [0.7, 0, 0.95, 0.22, -1.52]] },
};
export const THROW = { volt: 'spin', ember: 'lift', shade: 'trip', titan: 'slam', frost: 'hip', ronin: 'over', reaver: 'lift', hex: 'lift', msa: 'hip', baba: 'spin', doll: 'trip' };
for (const c in THROW) { const w = THROWS[THROW[c]]; MOVES[c + 'G'] = { dur: w.dur, at: w.at, range: 1.2, y: 0.4, dmg: 14, kb: w.kb ?? 2.2, up: w.kb ? 3.4 : 2.6, grab: true }; }
export function carry(c, t) {
  const P = THROWS[THROW[c]].path; let i = 1; while (i < P.length - 1 && t > P[i][0]) i++;
  const a = P[i - 1], b = P[i], u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), k = u * u * (3 - 2 * u) * 0.5 + u * 0.5; return a.map((v, j) => v + (b[j] - v) * k).slice(1);
}
const LONG = 0.27; // how long a button is held before it counts
const POWERS = new Set([...Object.keys(CHARS), 'ult', 'slam']), HOLD = 0.28; // HOLD: how long an early press waits for its moment
export const LOST = 5; // seconds a weapon is gone after someone parries it away
export const DRAW = 0.25; // the shortest time between taking one out and putting it back
const HANDS = new Set(['idle', 'block', 'duck', 'jump', 'atk', 'land', 'guard', 'hit', 'dodge']); // when there's a hand free to do it
export const CINE = 5, cineLen = k => ({ reaver: 6.6, msa: 6.4, baba: 5.1, doll: 6.6 })[k] ?? CINE; // seconds an ultimate's cutscene lasts
const BOWL = { dmg: 5, stun: 0.42, kb: 2.5, y: 1.1 };
const G = 20, JUMP = 7.2, PARRY = 0.14, ROUND = 90, KO_SLOW = 1.5, AFTER = 3.6;
const FREE = new Set(['idle', 'block', 'duck']);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// The space a body fills, feet to head, given what it's doing. Ducking gets under high blows; tucked knees clear low ones.
export function body(f) {
  if (f.st === 'atk' && f.mv === 'doll' && f.t > 0.1 && f.t < 0.56) return [f.y, f.y + 0.8];
  if (f.st === 'duck' || (f.st === 'atk' && (MOVES[f.mv].low || f.mv === 'dp' || f.mv === 'dk' || (f.mv === 'h2' && f.t < 0.14)))) return [f.y, f.y + 1.05];
  if (f.st === 'jump' || (f.st === 'atk' && f.y > 0)) return [f.y + 0.65, f.y + 1.75];
  return [f.y, f.y + 1.75];
}
const r2 = n => Math.round(n * 100) / 100;

// Which attack a press means, or null. held: every button down. b: the ones just pressed. lean: 1 pushing at the enemy, -1 away.
// The screen asks the same question, so your own fighter can start moving before the server has answered.
export function pick(f, held, b, lean) {
  if (b & BTN.ult) return f.meter >= 100 ? 'ult' : 'throw'; // one button: the ultimate when it's ready, a grab until then
  if (b & BTN.power && !f.cd) return f.char;
  if (b & BTN.arm || !(b & (BTN.light | BTN.heavy))) return null;
  const punch = b & BTN.light, low = held & (BTN.down | BTN.low), way = lean > 0.45 ? 'f' : lean < -0.45 ? 'b' : '';
  if (punch && held & BTN.block) return 'throw';
  if (punch && f.arm) return f.char + (low ? 'd' : way || 1);
  return low ? (punch ? 'dp' : 'dk') : way ? way + (punch ? 'p' : 'k') : punch ? 'l1' : 'h';
}

export class Fight {
  // list: [{ id, char, team }]
  constructor(list, rng = Math.random, { weapons = true, practice = false, slick = false } = {}) {
    this.rng = rng; this.weapons = weapons; this.practice = practice; this.slick = slick; // slick: ice underfoot, so everyone slides
    this.t = 0; this.left = ROUND; this.over = false; this.ending = 0; this.slow = 0;
    this.ev = []; this.shots = []; this.shotId = 0; this.cine = null; this.duels = [];
    this.fs = list.map((p, i) => {
      const a = Math.PI / 2 + i / list.length * Math.PI * 2, d = list.length === 2 ? 2.2 : 4;
      const c = CHARS[p.char];
      return {
        id: p.id, char: p.char, team: p.team, c, x: Math.sin(a) * -d, z: Math.cos(a) * d, y: 0, vx: 0, vz: 0, vy: 0, yaw: wrap(Math.atan2(Math.sin(a) * d, -Math.cos(a) * d)),
        hp: c.hp, meter: 0, guard: 100, cd: 0, st: 'idle', t: 0, dur: 0, mv: '', seq: 0, hitSet: new Set(), lag: 0, inv: 0,
        held: -1, combo: 0, juggle: 0, bounced: false, buf: 0, bufT: 0, prev: 0, dealt: 0, hits: 0, best: 0, parries: 0, arm: false, lost: 0, sw: 0, brain: {}, foe: null, mx: 0, mz: 0,
      };
    });
    this.by = Object.fromEntries(this.fs.map(f => [f.id, f]));
  }

  alive(id) { return !!this.by[id] && this.by[id].st !== 'ko'; }
  foes(f) { return this.fs.filter(q => q.team !== f.team && q.st !== 'ko' && q.st !== 'cine'); }

  set(f, st, dur = 0, mv = '') { f.st = st; f.t = 0; f.dur = dur; f.mv = mv; f.seq = (f.seq + 1) % 1000; f.hitSet.clear(); }

  target(f, ix = 0, iz = 0) {
    let best = null, bs = Infinity;
    for (const q of this.foes(f)) {
      const dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz) || 0.01;
      // Nearest wins, but holding towards someone picks them, and we don't flip-flop.
      const s = d - (ix * dx + iz * dz) / d * 1.5 - (q.id === f.foe ? 0.8 : 0);
      if (s < bs) { bs = s; best = q; }
    }
    f.foe = best?.id ?? null;
    return best;
  }

  step(dt, inputs = {}) {
    if (this.over) return;
    if (this.cine) {
      this.cine.t += dt;
      if (this.cine.t >= cineLen(this.cine.k)) { const c = this.cine; this.cine = null; this.endCine(c); }
      return;
    }
    for (const c of this.duels) if ((c.t += dt) >= cineLen(c.k)) this.endCine(c);
    this.duels = this.duels.filter(c => c.t < cineLen(c.k));
    if (this.slow > 0) { this.slow -= dt; dt *= 0.28; }
    this.t += dt;
    if (this.ending) { this.ending -= dt; if (this.ending <= 0) this.over = true; }
    else if (!this.practice) { this.left = Math.max(0, this.left - dt); if (!this.left && !this.duels.length) this.timeUp(); }
    for (const f of this.fs) this.fighter(f, dt, inputs[f.id] ?? { x: 0, z: 0, b: 0, p: 0 });
    this.separate();
    this.bowl();
    this.moveShots(dt);
    if (!this.ending && new Set(this.fs.filter(f => f.st !== 'ko').map(f => f.team)).size <= 1) { this.ending = AFTER; this.flawless(); }
  }

  timeUp() {
    const teams = new Map();
    for (const f of this.fs) if (f.st !== 'ko') teams.set(f.team, Math.max(teams.get(f.team) ?? 0, f.hp / f.c.hp));
    const top = Math.max(...teams.values());
    const kept = [...teams].filter(e => e[1] === top);
    this.timed = kept.length === 1 ? kept[0][0] : null;
    this.ending = 2; this.decided = true;
    this.ev.push(['time']); this.flawless();
  }

  // A round won without losing any health at all, by anyone on the side that won it.
  flawless() {
    const w = this.winner, side = this.fs.filter(f => f.team === w);
    if (w !== null && side.length && side.every(f => f.st !== 'ko' && f.hp >= f.c.hp) && this.fs.some(f => f.team !== w && !f.left)) { this.ev.push(['perfect', side[0].id]); this.ending = Math.max(this.ending, 3.2); }
  }

  // Winning team, or null for a draw. Only meaningful once over.
  get winner() {
    if (this.decided) return this.timed;
    return this.fs.find(f => f.st !== 'ko')?.team ?? null;
  }

  fighter(f, dt, i) {
    if (f.st === 'held') return this.held(f, dt, i);
    if (f.st === 'cine') return; // off in their own cutscene, and nobody can touch them
    if (!(i.b & (BTN.light | BTN.heavy))) f.held = -1; else if (i.p & (BTN.light | BTN.heavy)) f.held = 0; else if (f.held >= 0) f.held += dt;
    if (f.lag > 0) { f.lag -= dt; if (i.p) { f.buf = i.p; f.bufT = HOLD; } return; }
    f.was = f.t; f.t += dt;
    f.cd = Math.max(0, f.cd - dt); f.inv = Math.max(0, f.inv - dt);
    f.lost = Math.max(0, f.lost - dt);
    if (f.st !== 'block') f.guard = Math.min(100, f.guard + dt * 22);
    if (i.p) { f.buf = i.p; f.bufT = HOLD; } else if ((f.bufT -= dt) <= 0) f.buf = 0;
    const can = !this.decided && f.st !== 'ko';
    // Weapon out or away: on the run, in the air, in the middle of a kick. It never interrupts anything.
    f.sw = Math.max(0, f.sw - dt);
    if (f.buf & BTN.arm && can && HANDS.has(f.st) && !f.sw && !(f.st === 'atk' && (MOVES[f.mv].w || f.mv === 'ult'))) { f.buf &= ~BTN.arm; if (this.weapons && !f.lost) { f.sw = DRAW; this.draw(f, !f.arm); } }
    const len = Math.hypot(i.x, i.z), ix = len > 1 ? i.x / len : i.x, iz = len > 1 ? i.z / len : i.z;
    const ground = f.y <= 0;
    let wx = 0, wz = 0, grip = 5;
    f.mx = f.mz = 0;

    // Still holding the button after the first blow has landed or missed: here comes the big one.
    if (f.held > LONG && can && ground && !(i.b & BTN.block) && (f.st === 'idle' || f.st === 'duck' || (f.st === 'atk' && !POWERS.has(f.mv) && !MOVES[f.mv].hv && f.mv !== 'throw' && !MOVES[f.mv].grab && f.t > MOVES[f.mv].at + 0.1))) {
      f.held = -1; f.buf = 0; const foe = this.target(f, ix, iz); if (foe) f.yaw = Math.atan2(foe.x - f.x, foe.z - f.z);
      this.swing(f, f.char + (i.b & BTN.light ? (f.arm ? 'X' : 'H') : 'K'));
    }
    if (FREE.has(f.st) && can) {
      const foe = this.target(f, ix, iz);
      if (foe) this.turn(f, foe, dt * 10);
      const blocking = (i.b & BTN.block) && !(f.buf & ~BTN.block), duck = !blocking && !!(i.b & BTN.down);
      if (blocking && f.st !== 'block') this.set(f, 'block');
      if (!blocking && f.st === 'block') this.set(f, 'idle');
      if (duck && f.st !== 'duck') this.set(f, 'duck');
      if (!duck && f.st === 'duck') this.set(f, 'idle');
      if (f.st === 'idle') [wx, wz, grip] = this.walk(f, ix, iz); else grip = 14;
      this.act(f, i, ix, iz);
    } else if (f.st === 'atk') {
      const m = MOVES[f.mv], foe = this.by[f.foe];
      if (foe && f.t < m.at && f.y <= 0 && !m.grab) {
        this.turn(f, foe, dt * 3); // barely turns, so a side-step beats it
        // Step into range during the wind-up so hits land where you'd expect.
        const d = Math.hypot(foe.x - f.x, foe.z - f.z);
        if (m.lunge && d > 0.95 && d < m.range + 0.8) { wx = Math.sin(f.yaw) * m.lunge; wz = Math.cos(f.yaw) * m.lunge; grip = 16; }
      }
      this.attack(f, m, dt);
      if (f.st === 'atk' && m.cancel && f.t >= m.cancel && can) {
        if (f.buf & BTN.light) { this.swing(f, f.arm ? f.char + (m.w ? { 1: 2, f: 2 }[f.mv.at(-1)] ?? 3 : 2) : m.w ? 'l3' : { l1: 'l2', fp: 'l2', dp: 'h2' }[f.mv] ?? 'l3'); f.buf = 0; }
        else if (f.buf & BTN.heavy) { this.swing(f, f.mv === 'dp' || m.low ? 'dk' : 'h2'); f.buf = 0; }
        else if (f.buf & BTN.power || (f.buf & BTN.ult && f.meter >= 100)) this.act(f, i, ix, iz);
      }
      // Once the blow is spent, getting out of the way comes first, then the next attack. Nobody has to wait for their arm to come all the way home.
      if (f.st === 'atk' && ground && can && !POWERS.has(f.mv) && f.t > m.at + 0.12) {
        if (f.t > f.dur * 0.68 && (f.buf & (BTN.jump | BTN.up) || (i.b & BTN.block && !f.buf))) { this.set(f, 'idle'); if (f.buf) this.act(f, i, ix, iz); }
        else if (f.t > f.dur * 0.86 && f.buf) { this.set(f, 'idle'); this.act(f, i, ix, iz); }
      }
      if (f.st === 'atk' && f.t >= f.dur && f.y <= 0) this.set(f, 'idle');
    } else if (f.st === 'dodge') {
      const k = f.t < 0.34 ? 8.2 : 2.5; wx = Math.sin(f.yaw) * k; wz = Math.cos(f.yaw) * k; grip = 30;
      if (f.t >= f.dur) this.set(f, 'idle');
    } else if (f.st === 'jump') {
      wx = f.vx; wz = f.vz;
      if (f.t > 0.08 && can) {
        const s = Math.sin(f.yaw), c = Math.cos(f.yaw);
        if (f.buf & (BTN.heavy | BTN.light) && i.b & (BTN.down | BTN.low)) { this.swing(f, 'slam'); f.vy = 3; f.buf = 0; }
        else if (f.buf & BTN.heavy) { this.swing(f, 'air'); f.vx += s * 2.5; f.vz += c * 2.5; f.buf = 0; } // the kick throws your weight forward
        else if (f.buf & BTN.light) { this.swing(f, f.arm ? f.char + 'a' : 'ap'); f.buf = 0; }
      }
    } else if (f.st === 'hit' || f.st === 'broken' || f.st === 'land' || f.st === 'guard') {
      if (f.t >= f.dur) { this.set(f, f.st === 'guard' && (i.b & BTN.block) ? 'block' : 'idle'); if (f.t === 0) f.combo = 0; f.combo = 0; }
    } else if (f.st === 'down') {
      if (f.t >= f.dur) { this.set(f, 'rise', 0.62); f.inv = 0.95; }
    } else if (f.st === 'rise') {
      if (f.t >= f.dur) { this.set(f, 'idle'); f.combo = 0; }
    }

    if (f.st === 'down' || (f.st === 'ko' && ground)) {
      // Lying on wet concrete: a steady drag brings a sliding body to rest.
      const v = Math.hypot(f.vx, f.vz), k = Math.max(0, v - (this.slick ? 4.5 : 11) * dt) / (v || 1); f.vx *= k; f.vz *= k;
    } else if (ground && f.st !== 'fly') {
      const k = 1 - Math.exp(-grip * (this.slick ? 0.6 : 1) * dt);
      f.vx += (wx - f.vx) * k; f.vz += (wz - f.vz) * k;
    }
    f.x += f.vx * dt; f.z += f.vz * dt;
    if (f.y > 0 || f.vy > 0) {
      f.vy -= G * dt * (f.st === 'atk' && f.mv === 'slam' && f.t > 0.22 ? 3 : 1);
      f.y += f.vy * dt;
      if (f.y <= 0) { const fall = -f.vy; f.y = 0; f.vy = 0; this.land(f, fall); }
    }
    const d = Math.hypot(f.x, f.z);
    if (d > ARENA) {
      const nx = f.x / d, nz = f.z / d, out = f.vx * nx + f.vz * nz;
      f.x = nx * ARENA; f.z = nz * ARENA;
      if (out > 0) {
        const b = f.st === 'fly' ? 1.45 : 1; // bounce off the barrier
        f.vx -= nx * out * b; f.vz -= nz * out * b;
        if (f.st === 'fly' && out > 3) {
          this.ev.push(['wall', r2(f.x), r2(f.y + 0.8), r2(f.z), f.id]);
          // Hitting the barrier hurts, once per flight, and pops them back up.
          const by = this.by[f.from];
          if (!f.splat && by) { f.splat = true; f.vy = Math.max(f.vy, 3); this.hurt(by, f, 4); if (f.hp <= 0) this.ko(by, f, -nx, -nz); }
        }
      }
    }
  }

  // Walking with some weight: quickest forwards, slower sideways and back. Heavy fighters take longer to get going, and everyone
  // needs a moment to stop or change direction.
  walk(f, ix, iz, k = 1) {
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw), l = Math.hypot(ix, iz), fwd = l > 0.01 ? (ix * s + iz * c) / l : 0, v = f.c.speed * k * (fwd > 0 ? 0.9 + 0.1 * fwd : 0.9 + 0.1 * fwd * 1.2);
    f.mx = ix; f.mz = iz; const with_ = ix * f.vx + iz * f.vz;
    return [ix * v, iz * v, (l < 0.05 ? 9 : with_ < -0.2 ? 10 : 12) / (0.4 + 0.6 * f.c.mass)];
  }
  draw(f, on) { f.arm = on; this.ev.push(['draw', f.id, on ? 1 : 0]); }

  turn(f, foe, max) {
    const w = wrap(Math.atan2(foe.x - f.x, foe.z - f.z) - f.yaw);
    f.yaw = wrap(f.yaw + Math.max(-max, Math.min(max, w)));
  }

  act(f, i, ix, iz) {
    const b = f.buf;
    if (!b) return;
    f.buf = 0;
    // Attacks start facing the target, even straight out of a dodge past them.
    const foe = b & ~(BTN.jump | BTN.up | BTN.arm) ? this.target(f, ix, iz) : null;
    if (foe) f.yaw = Math.atan2(foe.x - f.x, foe.z - f.z);
    const mv = pick(f, i.b, b, ix * Math.sin(f.yaw) + iz * Math.cos(f.yaw));
    if (mv === 'ult') { f.meter = 0; f.inv = 0.35; this.swing(f, 'ult'); this.ev.push(['charge', f.id]); }
    else if (mv === f.char) this.power(f);
    else if (mv) this.swing(f, mv);
    else if (b & (BTN.jump | BTN.up)) { // `up` always jumps; the other one rolls the way you're pushing, or away from the enemy
      if (!(b & BTN.up)) { if (Math.hypot(ix, iz) <= 0.3) { const o = this.target(f); ix = o ? f.x - o.x : -Math.sin(f.yaw); iz = o ? f.z - o.z : -Math.cos(f.yaw); } f.yaw = Math.atan2(ix, iz); this.set(f, 'dodge', 0.5); f.inv = 0.32; this.ev.push(['dodge', f.id]); }
      else { this.set(f, 'jump'); f.vy = JUMP; f.y = 0.01; this.ev.push(['jump', f.id]); }
    }
  }

  swing(f, mv) { this.set(f, 'atk', MOVES[mv].dur, mv); this.ev.push(['swing', f.id, mv]); }

  power(f) {
    f.cd = f.c.cd;
    this.swing(f, f.char);
    this.ev.push(['power', f.id, f.char, r2(f.x), r2(f.z)]);
  }

  attack(f, m, dt) {
    const mv = f.mv, was = f.was; // the time a step ago, exactly: working it out again can round the wrong way and skip a blow
    if (mv === 'volt') {
      if (f.t > m.at && f.t < m.at + 0.2) {
        f.vx = Math.sin(f.yaw) * 24; f.vz = Math.cos(f.yaw) * 24;
        this.sweep(f, m, 1.35, -1);
      } else if (f.t >= m.at + 0.2 && was < m.at + 0.2) { f.vx *= 0.12; f.vz *= 0.12; }
      return;
    }
    if (mv === 'doll') {
      // She stops the moment she has hold of somebody.
      if (f.t > m.at && f.t < m.at + 0.3 && !f.hitSet.size) { f.vx = Math.sin(f.yaw) * 15; f.vz = Math.cos(f.yaw) * 15; this.sweep(f, m, m.range, 0.2); }
      if (f.hitSet.size || f.t >= m.at + 0.3) { f.vx *= 0.7; f.vz *= 0.7; }
      return;
    }
    if (m.grab) {
      f.vx = f.vz = 0; const q = this.by[f.hold]; if (was < m.at && f.t >= m.at && q?.st === 'held' && q.mv === String(f.id)) { this.hang(f, q); q.y = 0.02; f.hold = null; this.hit(f, q, m, mv); }
      return;
    }
    if (mv === 'throw') {
      // Only somebody with their feet on the floor can be picked up.
      if (f.t >= m.at && was < m.at + 0.08) { const q = this.inReach(f, m, m.range).find(o => o.y < 0.3 && o.st !== 'fly'); if (q) this.grab(f, q); }
      return;
    }
    if (m.y && !SHOTS[mv] && !['shade', 'titan', 'baba', 'doll', 'ult', 'slam'].includes(mv)) {
      // A fist or foot is dangerous for as long as it's out there, and only where it really is.
      if (f.t >= m.at && was < m.at + (m.act ?? 0.07)) this.sweep(f, m, m.range, m.cos);
      return;
    }
    // The whirl pulls in anyone near who isn't rolling away, and turns blows aside while it lasts. Blocking plants their feet a little.
    if (mv === 'baba' && f.t < m.at) f.inv = Math.max(f.inv, dt * 1.5);
    if (mv === 'baba' && f.t < m.at) for (const q of this.foes(f)) { const dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz) || 1; if (d < 3.1 && d > 0.95 && !['dodge', 'down', 'rise', 'held', 'cine'].includes(q.st)) { const k = (q.st === 'block' ? 1.4 : 3.6) * dt; q.x -= dx / d * k; q.z -= dz / d * k; } }
    if (was >= m.at || f.t < m.at) return;
    if (SHOTS[mv]) {
      if (mv === 'hex') {
        // Under wherever the one she's facing will be, if they're near enough.
        const q = this.by[f.foe], near = q && q.st !== 'ko' && Math.hypot(q.x - f.x, q.z - f.z) < 6.5, w = SHOTS.hex.wait + 0.03, x = near ? q.x + q.vx * w : f.x + Math.sin(f.yaw) * 3, z = near ? q.z + q.vz * w : f.z + Math.cos(f.yaw) * 3;
        this.shots.push({ id: ++this.shotId, k: mv, own: f.id, x, z, vx: 0, vz: 0, t: 0, hit: new Set() }); this.ev.push(['grave', r2(x), r2(z), f.id]); return;
      }
      const v = SHOTS[mv].speed; this.shots.push({ id: ++this.shotId, k: mv, own: f.id, x: f.x + Math.sin(f.yaw) * 0.8, z: f.z + Math.cos(f.yaw) * 0.8, vx: Math.sin(f.yaw) * v, vz: Math.cos(f.yaw) * v, t: 0, hit: new Set() });
    } else if (mv === 'shade') {
      const foe = this.by[f.foe];
      if (foe && foe.st !== 'ko' && Math.hypot(foe.x - f.x, foe.z - f.z) < 9) {
        f.x = foe.x - Math.sin(foe.yaw) * 1.2; f.z = foe.z - Math.cos(foe.yaw) * 1.2; f.vx = f.vz = 0;
        f.yaw = Math.atan2(foe.x - f.x, foe.z - f.z);
        this.ev.push(['blink', f.id, r2(f.x), r2(f.z)]);
      }
      f.pend = 0.14;
    } else if (mv === 'baba') {
      this.ev.push(['gale', r2(f.x), r2(f.z), f.id]);
      this.sweep(f, m, m.range, -1);
    } else if (mv === 'titan') {
      this.ev.push(['quake', r2(f.x), r2(f.z)]);
      this.sweep(f, m, m.range, -1);
    } else if (mv === 'ult') {
      const q = this.inReach(f, m, m.range, 0.3)[0];
      if (q) this.startCine(f, q);
    }
  }

  // cos given: anyone inside that cone (blasts). Otherwise a straight blow, half a metre wide.
  inReach(f, m, range, cos) {
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw), y = f.y + (m.y ?? 1), r = m.r ?? 0.1;
    return this.foes(f).filter(q => {
      if (f.hitSet.has(q.id) || q.inv > 0 || q.st === 'down' || q.st === 'rise' || q.st === 'held' || (q.juggle >= 4 && q.st === 'fly')) return false;
      const dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz) || 0.01, [lo, hi] = body(q);
      if (d > range || y + r < lo || y - r > hi) return false;
      const along = dx * s + dz * c;
      return d < 0.5 || (cos === undefined ? along > 0 && Math.abs(dx * c - dz * s) < 0.5 : along / d > cos);
    }).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z));
  }

  // In a crowd: a plain punch or kick stops at the first person it meets. Weapons, heavies, spins, sweeps and shockwaves
  // hurt everyone they touch, each for the full amount. Grabs and ultimates are for one. Teammates are never hurt.
  sweep(f, m, range, cos) { const one = cos === undefined && !m.w && !m.hv; for (const q of this.inReach(f, m, range, cos)) { if (one && f.hitSet.size) return; f.hitSet.add(q.id); this.hit(f, q, m, f.mv); } }

  hit(f, q, m, mv, from = f) {
    const dx = q.x - from.x, dz = q.z - from.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
    const [lo, hi] = body(q), at = [r2(q.x - nx * 0.25), r2(Math.max(lo + 0.1, Math.min(hi - 0.1, (from === f ? f.y : 0) + (mv === 'titan' || mv === 'slam' ? 0.6 : m.y ?? 1.2)))), r2(q.z - nz * 0.25)];
    const facing = -(nx * Math.sin(q.yaw) + nz * Math.cos(q.yaw));
    const heavy = !!m.up || m.w === 'titan' || ['h', 'fk', 'bp', 'air'].includes(mv);
    // Running into a blow, or behind one, makes it land harder. Heavier bodies move less.
    const rush = Math.max(0, Math.min(1, ((f.vx - q.vx) * nx + (f.vz - q.vz) * nz) / 9)), push = (m.kb ?? 2) * (1 + rush * 0.35) / q.c.mass, lift = m.up ? m.up / Math.sqrt(q.c.mass) : 0;
    if ((q.st === 'block' || q.st === 'guard') && facing > -0.1 && mv !== 'throw') {
      if (q.st === 'block' && q.t < PARRY && from === f) {
        // Perfect block: the attacker is left wide open.
        this.set(f, 'broken', 0.75); f.vx = -nx * -2; f.vz = -nz * -2;
        q.meter = Math.min(100, q.meter + 14); q.guard = 100;
        q.parries++; this.ev.push(['parry', ...at, q.id]);
        if (m.w && f.arm) { f.arm = false; f.lost = LOST; this.ev.push(['disarm', f.id, ...at]); }
        f.lag = q.lag = 0.12;
        return;
      }
      q.guard -= m.dmg * (m.hv ? 5 : 3.2);
      q.hp = Math.max(1, q.hp - m.dmg * 0.12);
      q.vx = nx * (m.kb ?? 2) * 0.8; q.vz = nz * (m.kb ?? 2) * 0.8;
      f.lag = q.lag = 0.05;
      if (q.guard <= 0) { q.guard = 60; this.set(q, 'broken', 1.25); this.ev.push(['break', ...at, q.id]); }
      else { this.set(q, 'guard', 0.24); this.ev.push(['block', ...at, q.id]); }
      return;
    }
    // Titan shrugs off light hits while winding up.
    const armor = q.st === 'atk' && q.char === 'titan' && (q.mv === 'titan' || MOVES[q.mv].w || q.mv === 'h' || q.mv === 'ult') && !heavy;
    // Caught in the middle of winding up their own blow: it lands harder and leaves them reeling.
    const counter = from === f && q.st === 'atk' && !armor && q.t < MOVES[q.mv].at && mv !== 'throw';
    q.combo++; q.from = f.id;
    const dmg = m.dmg * (counter ? 1.2 : 1) * (1 + rush * 0.12) * f.c.dmg * Math.max(0.4, 1 - (q.combo - 1) * 0.09);
    this.hurt(f, q, dmg);
    f.meter = Math.min(100, f.meter + dmg * 1.5);
    q.meter = Math.min(100, q.meter + dmg * 0.9);
    const lag = (heavy ? Math.min(0.15, 0.08 + m.dmg * 0.0032) : 0.055) + (counter ? 0.05 : 0); // harder blows hang in the air longer
    f.lag = q.lag = lag;
    f.hits++; f.best = Math.max(f.best, q.combo);
    this.ev.push(['hit', ...at, heavy ? 1 : 0, f.id, q.id, q.combo, mv, Math.round(dmg), counter ? 1 : 0]);
    if (q.hp <= 0) return this.ko(f, q, nx, nz);
    if (armor) return;
    if (mv !== 'titan' && mv !== 'slam' && from === f) q.yaw = Math.atan2(-nx, -nz);
    if (m.up || q.y > 0 || q.st === 'fly') {
      if (q.st === 'fly') q.juggle++; else q.juggle = 1;
      this.set(q, 'fly'); q.bounced = false; q.y = Math.max(q.y, 0.02);
      q.vy = lift || 3.2; q.vx = nx * push; q.vz = nz * push;
    } else {
      this.set(q, 'hit', m.stun + (counter ? 0.12 : 0), (m.y ?? 1.2) > 1.25 ? 'a' : 'b'); // head snaps back, or body folds
      q.vx = nx * push * 1.6; q.vz = nz * push * 1.6;
      if (from === f && f.y <= 0) { f.vx -= nx * push * 0.25; f.vz -= nz * push * 0.25; }
    }
  }

  // Got hold of somebody. Two people reaching for each other at once just push apart.
  grab(f, q) {
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw), mid = [r2((f.x + q.x) / 2), r2((f.z + q.z) / 2)];
    f.vx = f.vz = q.vx = q.vz = q.vy = 0; q.y = 0; q.lag = 0; q.buf = 0;
    if (q.st === 'atk' && (q.mv === 'throw' || MOVES[q.mv].grab)) return this.slip(q, f, mid);
    this.set(f, 'atk', MOVES[f.char + 'G'].dur, f.char + 'G'); f.hold = q.id; f.buf = 0; f.inv = 0.1; this.set(q, 'held', 9, String(f.id)); q.yaw = wrap(f.yaw + Math.PI); q.x = f.x + s * HELD; q.z = f.z + c * HELD; this.ev.push(['grab', ...mid, f.id, q.id]);
  }
  // q gets free of f.
  slip(q, f, mid) {
    const dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz) || 1; this.set(q, 'idle'); q.inv = 0.3; q.buf = 0; q.combo = 0; this.set(f, 'land', 0.42);
    q.vx = dx / d * 5; q.vz = dz / d * 5; f.vx = -dx / d * 4; f.vz = -dz / d * 4; this.ev.push(['escape', ...mid, q.id, f.id]);
  }
  held(q, dt, i) {
    q.t += dt; q.cd = Math.max(0, q.cd - dt); q.lost = Math.max(0, q.lost - dt); q.sw = Math.max(0, q.sw - dt); q.mx = q.mz = 0; q.held = -1; const f = this.by[q.mv];
    if (!f || f.st !== 'atk' || !MOVES[f.mv].grab || f.hold !== q.id) { this.set(q, 'idle'); q.y = 0; return; } // whoever had them was hit, or has gone
    // Dodge, jump or grab back in time and you're out. Mashing punches won't do it.
    if (q.t < SLIP && (i.p & (BTN.jump | BTN.up | BTN.ult) || (i.p & BTN.light && i.b & BTN.block))) return this.slip(q, f, [r2((f.x + q.x) / 2), r2((f.z + q.z) / 2)]);
    this.hang(f, q);
  }
  hang(f, q) {
    const [a, r, y] = carry(f.char, f.t), g = f.yaw + a; q.x = f.x + Math.sin(g) * r; q.z = f.z + Math.cos(g) * r; q.y = Math.max(0, y - UP); q.yaw = wrap(g + Math.PI); q.vx = q.vz = q.vy = 0;
    const d = Math.hypot(q.x, q.z); if (d > ARENA) { q.x *= ARENA / d; q.z *= ARENA / d; }
  }

  // Nothing decides a fight by itself. An ultimate costs everyone the same share of their health; any other single hit is capped below that.
  hurt(f, q, dmg, ult) { dmg = ult ? q.c.hp * ULT_SHARE : Math.min(dmg, q.c.hp * HIT_SHARE); q.hp = Math.max(this.practice ? 1 : 0, q.hp - dmg); f.dealt += dmg; }

  ko(f, q, nx, nz) {
    this.set(q, 'ko'); q.bounced = false; q.y = Math.max(q.y, 0.02); q.vy = 4.6; q.vx = nx * 5.5; q.vz = nz * 5.5;
    this.ev.push(['ko', q.id, f.id]);
    this.slow = KO_SLOW;
  }

  land(f, fall = 0) {
    if ((f.st === 'fly' || f.st === 'ko') && !f.bounced && fall > 3.5) {
      f.bounced = true; f.vy = fall * 0.3; f.y = 0.01; f.vx *= 0.62; f.vz *= 0.62; this.ev.push(['thud', r2(f.x), r2(f.z)]); return;
    }
    if (f.st === 'fly') { this.set(f, 'down', 0.55); f.juggle = 0; f.splat = false; }
    else if (f.st === 'ko') f.bounced = true;
    else if (f.st === 'jump') this.set(f, 'land', 0.12);
    else if (f.st === 'atk' && f.mv === 'slam') {
      this.ev.push(['slam', r2(f.x), r2(f.z)]);
      this.sweep(f, MOVES.slam, MOVES.slam.range, -1);
      if (f.st === 'atk') this.set(f, 'land', 0.4, 'slam');
    } else if (f.st === 'atk') this.set(f, 'land', 0.12);
  }

  // A body in the air is a weapon too: anyone it ploughs into gets knocked back.
  bowl() {
    for (const f of this.fs) {
      if (f.st !== 'fly' || Math.hypot(f.vx, f.vz) < 3) continue;
      const by = this.by[f.from]; if (!by) continue;
      for (const q of this.foes(by)) {
        if (q === f || f.hitSet.has(q.id) || q.inv > 0 || ['down', 'rise', 'fly', 'held'].includes(q.st) || f.y > 1.5 || Math.hypot(q.x - f.x, q.z - f.z) > 0.8) continue;
        f.hitSet.add(q.id); const lag = by.lag, vx = by.vx, vz = by.vz; this.hit(by, q, BOWL, 'bowl', { x: q.x - f.vx * 0.1, z: q.z - f.vz * 0.1 }); by.lag = lag; by.vx = vx; by.vz = vz; f.vx *= 0.4; f.vz *= 0.4;
      }
    }
  }

  separate() {
    for (const f of this.fs) if (f.pend > 0 && (f.pend -= 1 / 60) <= 0 && f.st === 'atk' && f.mv === 'shade') this.sweep(f, MOVES.shade, MOVES.shade.range, 0.2);
    const solid = this.fs.filter(f => !['ko', 'down', 'dodge', 'fly', 'cine', 'held'].includes(f.st) && !(f.st === 'atk' && MOVES[f.mv].grab) && f.y < 1);
    for (let a = 0; a < solid.length; a++) for (let b = a + 1; b < solid.length; b++) {
      const p = solid[a], q = solid[b], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 0.01;
      if (d >= 0.85) continue;
      const k = (0.85 - d) / d, u = q.c.mass / (p.c.mass + q.c.mass), w = 1 - u; // the lighter one gives way
      p.x -= dx * k * u; p.z -= dz * k * u; q.x += dx * k * w; q.z += dz * k * w;
    }
  }

  moveShots(dt) {
    // Someone on the hook: reeled in to arm's length, unless anything else happens to either of them first.
    for (const q of this.fs) if (q.pull) {
      const f = this.by[q.pull.by]; if (q.st !== 'hit' || f.st !== 'atk' || (q.pull.t -= dt) <= 0) { q.pull = null; continue; }
      const dx = q.x - f.x, dz = q.z - f.z, d = Math.hypot(dx, dz) || 1, k = Math.max(0, d - 1.05) * Math.min(1, dt / Math.max(dt, q.pull.t)); q.x -= dx / d * k; q.z -= dz / d * k; q.vx = q.vz = 0;
    }
    this.shots = this.shots.filter(s => {
      s.t += dt; s.x += s.vx * dt; s.z += s.vz * dt;
      const f = this.by[s.own], S = SHOTS[s.k]; if (S.wait > s.t) return true;
      if (S.wait && !s.up) { s.up = true; this.ev.push(['hands', r2(s.x), r2(s.z)]); }
      if (S.home) { const o = this.by[f.foe]; if (o && o.st !== 'ko' && o.st !== 'cine') { const a = Math.atan2(s.vx, s.vz), w = wrap(Math.atan2(o.x - s.x, o.z - s.z) - a), n = a + Math.max(-S.home * dt, Math.min(S.home * dt, w)); if (Math.abs(w) < 1.5) { s.vx = Math.sin(n) * S.speed; s.vz = Math.cos(n) * S.speed; } } }
      const q = this.foes(f).find(o => !s.hit.has(o.id) && o.inv <= 0 && !['down', 'rise', 'held'].includes(o.st) && body(o)[0] < S.hi && body(o)[1] > S.lo && Math.hypot(o.x - s.x, o.z - s.z) < S.r), out = Math.hypot(s.x, s.z) >= ARENA + 0.6;
      const gone = s.t >= S.life || out;
      if (!q && !gone) return true;
      if (s.k === 'ember') this.ev.push(['boom', r2(s.x), r2(s.z)]); else if (s.k === 'msa') this.ev.push(['pop', r2(s.x), r2(s.z), f.id]);
      if (q) { s.hit.add(q.id); const lag = f.lag; this.hit(f, q, MOVES[s.k], s.k, S.wait ? { x: f.x, z: f.z } : { x: s.x - s.vx * 0.05, z: s.z - s.vz * 0.05 }); if (s.k !== 'ember' && s.k !== 'msa') f.lag = lag; if (S.pull && q.st === 'hit') q.pull = { by: f.id, t: S.pull }; }
      return !!S.through && !gone;
    });
  }

  // Someone has left the match: they're out, and anything they were in the middle of is called off.
  leave(id) {
    const f = this.by[id]; if (!f || f.st === 'ko') return;
    for (const c of [this.cine, ...this.duels]) if (c && (c.a === id || c.v === id)) { const o = this.by[c.a === id ? c.v : c.a]; this.set(o, 'idle'); c.off = true; }
    if (this.cine?.off) this.cine = null; this.duels = this.duels.filter(c => !c.off); this.shots = this.shots.filter(s => s.own !== id);
    f.left = true; f.hp = 0; f.arm = false; f.vx = f.vz = 0; this.set(f, 'ko'); this.ev.push(['gone', id]);
  }

  startCine(f, q) {
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw);
    // Pull the pair inside the arena so the camera has room.
    const mx = f.x + s * 0.75, mz = f.z + c * 0.75, d = Math.hypot(mx, mz), k = d > 5.5 ? 5.5 / d : 1;
    f.x = mx * k - s * 0.75; f.z = mz * k - c * 0.75; q.x = mx * k + s * 0.75; q.z = mz * k + c * 0.75;
    q.yaw = wrap(f.yaw + Math.PI); f.y = q.y = f.vx = f.vz = q.vx = q.vz = f.vy = q.vy = 0;
    const c0 = { a: f.id, v: q.id, k: f.char, t: 0 };
    // Two left: everything stops for it. More than that: only these two are taken out of the fight, and nobody else waits.
    if (this.fs.filter(o => o.st !== 'ko').length <= 2) this.cine = c0; else { this.duels.push(c0); this.set(f, 'cine'); this.set(q, 'cine'); f.lag = q.lag = f.pend = q.pend = 0; }
    this.ev.push(['cine', f.id, q.id]);
  }

  endCine(e) {
    const f = this.by[e.a], q = this.by[e.v], s = Math.sin(f.yaw), c = Math.cos(f.yaw);
    this.hurt(f, q, 0, true);
    this.set(f, 'idle'); f.inv = 0.4;
    q.combo = 1;
    if (q.hp <= 0) this.ko(f, q, s, c);
    else { this.set(q, 'fly'); q.bounced = false; q.juggle = 9; q.y = 0.05; q.vy = 3.5; q.vx = s * 5; q.vz = c * 5; }
    this.ev.push(['cineEnd', f.id, q.id]);
  }

  snap(peek) {
    const s = {
      left: Math.ceil(this.left),
      f: this.fs.map(f => [f.id, r2(f.x), r2(f.y), r2(f.z), r2(f.yaw), r2(f.hp / f.c.hp), Math.round(f.meter), f.st, f.mv, f.seq, r2(f.t), r2(f.cd / f.c.cd), r2(f.mx), r2(f.mz), Math.round(f.guard), f.foe, f.arm ? 1 : f.lost ? 2 : 0, Math.round(100 - f.lost / LOST * 100)]),
      s: this.shots.map(p => [p.id, r2(p.x), r2(p.z), r2(Math.atan2(p.vx, p.vz)), p.k]),
      c: this.cine ? [this.cine.a, this.cine.v, this.cine.k, r2(this.cine.t)] : 0,
      ...(this.duels.length ? { d: this.duels.map(c => [c.a, c.v, c.k, r2(c.t)]) } : {}),
      w: this.slow > 0 ? 1 : 0,
      e: peek ? [] : this.ev,
    };
    if (!peek) this.ev = [];
    return s;
  }
}

// CPU opponent. skill runs from 0 (easy) to 1 (hard).
export function think(g, id, skill, dt) {
  const f = g.by[id], b = f.brain, rng = g.rng;
  const none = { x: 0, z: 0, b: 0, p: 0 };
  if (!f || f.st === 'ko' || f.st === 'cine' || g.cine) return none;
  // Caught: a quick opponent slips out, a slow one doesn't.
  if (f.st === 'held') { if (b.gripped !== f.seq) { b.gripped = f.seq; b.slipT = rng() < 0.12 + skill * 0.4 ? 0.16 + rng() * 0.22 : 9; } if (f.t > b.slipT) { b.slipT = 9; return { x: 0, z: 0, b: BTN.jump, p: BTN.jump }; } return none; }
  if (b.big) { if ((b.bigT -= dt) > 0 && (f.st === 'atk' || f.st === 'idle')) return { x: b.x ?? 0, z: b.z ?? 0, b: b.big, p: 0 }; b.big = 0; }
  b.wait = (b.wait ?? 0.4) - dt;
  if (b.hold > 0) b.hold -= dt;
  const foe = g.by[f.foe] && g.by[f.foe].st !== 'ko' ? g.by[f.foe] : g.target(f);
  if (!foe) return none;
  const dx = foe.x - f.x, dz = foe.z - f.z, d = Math.hypot(dx, dz) || 0.01, nx = dx / d, nz = dz / d;
  if (b.duck > 0) b.duck -= dt;
  const held = b.duck > 0 ? BTN.down : b.hold > 0 ? BTN.block : 0;
  // Keep a combo going.
  if (f.st === 'atk' && MOVES[f.mv].cancel && f.hitSet.size && !b.chained) {
    b.chained = true;
    if (rng() < 0.35 + skill * 0.6) return { ...none, p: rng() < 0.3 + skill * 0.2 && f.mv === 'l2' ? BTN.heavy : BTN.light };
  }
  if (f.st !== 'atk' || f.t < 0.03) b.chained = false;
  if (b.wait > 0) return { x: b.x ?? 0, z: b.z ?? 0, b: held, p: 0 };
  b.wait = 0.36 - skill * 0.26 + rng() * 0.08;
  const move = (fwd, side) => { b.x = nx * fwd - nz * side; b.z = nz * fwd + nx * side; };
  const press = (p, extra = 0) => { if (p & (BTN.light | BTN.heavy) && !extra && rng() < (foe.st === 'broken' || foe.st === 'block' ? 0.4 : 0.1) * (0.5 + skill * 0.5)) { b.big = p; b.bigT = 0.5; } return { x: b.x, z: b.z, b: extra | (b.big ?? 0), p }; };
  const shot = g.shots.find(s => g.by[s.own].team !== f.team && Math.hypot(s.x - f.x, s.z - f.z) < 3), danger = (foe.st === 'atk' && d < Math.max(2.6, MOVES[foe.mv].range + 0.4) && foe.t < MOVES[foe.mv].at) || !!shot;
  if (danger && rng() < 0.12 + skill * 0.6) {
    // Reads the height of what's coming: duck the high ones and answer low, jump the low ones.
    const m = shot ? MOVES[shot.k] : MOVES[foe.mv], y = (shot ? 0 : foe.y) + (m.y ?? 1), r = m.r ?? 0.1;
    if (rng() < 0.2 + skill * 0.35) {
      if (y - r > 1.05) { b.duck = 0.3; b.wait = 0.14; b.punish = foe.st === 'atk'; move(0, 0); return { x: 0, z: 0, b: BTN.down, p: 0 }; }
      if (y + r < 0.5) { move(0.5, 0); return press(BTN.up); }
    }
    if (foe.mv === 'ult' || foe.mv === 'throw' || rng() < 0.3) { const s = rng() < 0.5 ? 1 : -1; move(-0.5, s); return press(BTN.jump); }
    b.hold = 0.25 + rng() * 0.3; move(0, 0);
    return { x: 0, z: 0, b: BTN.block, p: 0 };
  }
  if (b.punish) { b.punish = false; if (d < 1.5) { b.duck = 0.1; move(0, 0); return press(rng() < 0.6 ? BTN.heavy : BTN.light, BTN.down); } }
  if (f.st === 'jump' && d < 2 && rng() < 0.7) return press(rng() < 0.6 ? BTN.heavy : BTN.light);
  const reach = f.arm ? Math.max(1.5, WEAPONS[f.char].reach - 0.05) : 1.5;
  const open = !['down', 'rise', 'dodge'].includes(foe.st) && foe.inv <= 0;
  if (f.meter >= 100 && d < 2.6 && open && foe.st !== 'atk' && rng() < 0.3 + skill * 0.5) { move(1, 0); return press(BTN.ult); }
  if (!f.cd && open && rng() < 0.12 + skill * 0.3) {
    const ok = { volt: d > 1.5 && d < 5, ember: d > 2.5, shade: d > 2 && d < 8, titan: d < 2.8, frost: d > 1.2 && d < 5, ronin: d > 1.8 && d < 8, reaver: d > 1.6 && d < 5.3, hex: d > 1 && d < 6, msa: d > 1.6 && d < 8, baba: d < 2.6, doll: d > 1.2 && d < 5 }[f.char];
    if (ok) { move(0, 0); return press(BTN.power); }
  }
  if (g.weapons && !f.arm && !f.lost && d > 1.9 && rng() < 0.1 + skill * 0.15) { move(0, 0); return press(BTN.arm); }
  if (d < reach && open) {
    if (rng() < 0.45 + skill * 0.45) {
      const lean = rng(); let low = 0;
      if (lean < 0.45) move(0, 0); else if (lean < 0.7) move(1, 0); else if (lean < 0.84) move(-1, 0); else { move(0, 0); low = BTN.down; }
      if (foe.st === 'block' && rng() < 0.25 + skill * 0.5) return press(BTN.light, BTN.block);
      const r = rng();
      if (d < 1.15 && f.meter < 100 && foe.y < 0.1 && rng() < 0.05 + skill * 0.05) { move(0, 0); return press(BTN.ult); }
      if (f.arm && (d > 1.4 || r < 0.8)) return press(BTN.light, low);
      return press(r < 0.56 ? BTN.light : r < 0.94 ? BTN.heavy : BTN.up, low);
    }
    move(rng() < 0.5 ? -0.8 : 0, rng() < 0.5 ? 0.8 : -0.8);
  } else if (open && d < reach + 1.1 && rng() < 0.1 + skill * 0.2) { move(1, 0); return press(rng() < 0.55 ? BTN.heavy : rng() < 0.6 ? BTN.light : BTN.up); }
  else if (!open) move(d < 2.4 ? -0.6 : 0.2, 0.5);
  else move(1, (rng() - 0.5) * 0.9);
  return { x: b.x, z: b.z, b: 0, p: 0 };
}
