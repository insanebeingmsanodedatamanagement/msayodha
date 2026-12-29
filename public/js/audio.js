import { TAPE } from './tape.js';
// Recorded hits and music, with synthesised weight underneath. If a file won't load, the synth carries on alone.
let ac, out, room, music, tune, duck, noise, master, mouth, boost = 1, tension = 0, last = {};
let muted = localStorage.getItem('ll-mute') === '1', noMusic = localStorage.getItem('ll-music') === '0';
export const isMuted = () => muted, musicOff = () => noMusic;
export function setMuted(m) { muted = m; localStorage.setItem('ll-mute', m ? '1' : '0'); if (master) master.gain.setTargetAtTime(m ? 0 : 0.75, ac.currentTime, 0.03); }
export function setMusicOff(o) { noMusic = o; localStorage.setItem('ll-music', o ? '0' : '1'); setMusic(tension); }

// Browsers keep a page silent until the first tap or key, unless they already trust it: so try at once, and again on every tap.
export function unlock() {
  if (ac) { if (ac.state !== 'running') ac.resume().then(mix); return; }
  const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return;
  ac = new AC();
  // Speech and effects are levelled apart, so a shout never squashes the blow behind it. The last stage only catches peaks.
  const level = (thr, ratio, rel, to) => { const c = ac.createDynamicsCompressor(); c.threshold.value = thr; c.ratio.value = ratio; c.release.value = rel; c.connect(to); return c; };
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.75; master.connect(level(-3, 14, 0.09, ac.destination));
  out = ac.createGain(); out.connect(level(-12, 4, 0.12, master)); mouth = ac.createGain(); mouth.connect(level(-16, 3, 0.15, master));
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // Short echo off the buildings, so hits have space around them.
  const n = ac.sampleRate * 1.1 | 0, ir = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); let s = 0; for (let i = 0; i < n; i++) { s += ((Math.random() * 2 - 1) - s) * 0.28; b[i] = s * (1 - i / n) ** 3.2; } }
  const rv = ac.createConvolver(); rv.buffer = ir; room = ac.createGain(); room.gain.value = 0.55; room.connect(rv).connect(out);
  duck = ac.createGain(); duck.connect(master); music = ac.createGain(); music.gain.value = 0; music.connect(duck);
  setMusic(tension); // may have been asked for before the browser allowed sound
  beat(); decks(); loadHits(); loadVoices(); for (const c of ['ann', ...Object.keys(tapes)]) fetchVoice(c);
}

/* ---------- recorded hits: one file, cut up ---------- */
const CUTS = {heavy:[[0.1,0.633],[0.853,0.576],[1.549,0.648],[2.317,0.57],[3.007,0.761],[3.888,0.376]],hit:[[4.384,0.4],[4.904,0.384],[5.408,0.376],[5.904,0.384],[6.408,0.365],[6.893,0.464],[7.477,0.468],[8.065,0.55],[8.735,0.266],[9.121,0.401]],block:[[9.642,0.386],[10.148,0.55],[10.818,0.271],[11.209,0.285]],swing:[[11.614,0.096],[11.83,0.093],[12.043,0.106],[12.27,0.079]],whoosh:[[12.469,0.086],[12.675,0.091],[12.886,0.087],[13.092,0.107],[13.319,0.074]],slash:[[13.512,0.067],[13.699,0.059],[13.878,0.06]],clang:[[14.058,0.513],[14.691,0.463],[15.274,0.773]],draw:[[16.167,0.489],[16.776,0.433]]};
// effect -> [which cuts, volume, speed, echo, how much synth stays underneath]
const REC = { hit: ['hit', 1.5, 1, 0.25, 0.55], heavy: ['heavy', 1.9, 0.92, 0.45, 0.7], thud: ['heavy', 0.8, 0.8, 0.2, 0.8], block: ['block', 1.2, 1.1, 0.25, 0.6], whoosh: ['whoosh', 0.55, 0.85, 0.05, 0.4], swing: ['swing', 0.75, 0.6, 0.1, 0.6], slash: ['slash', 1.1, 0.8, 0.5, 0.8], clang: ['clang', 1.3, 1.15, 0.5, 0.55], parry: ['clang', 0.9, 1.6, 0.6, 0.9], draw: ['draw', 0.9, 1.2, 0.4, 0.7], ko: ['heavy', 2, 0.7, 0.9, 1] };
let hits = null, lastCut = {};
async function loadHits() {
  try {
    const b = await ac.decodeAudioData(await (await fetch('/sound/hits.mp3')).arrayBuffer()), d = b.getChannelData(0), r = b.sampleRate;
    // Browsers disagree by a few milliseconds about where an MP3 starts, so find the first sound of each cut.
    for (const list of Object.values(CUTS)) for (const c of list) { let i = Math.max(0, (c[0] - 0.05) * r | 0); const end = (c[0] + 0.09) * r | 0; while (i < end && Math.abs(d[i]) < 0.012) i++; if (i < end) c[0] = Math.max(0, i / r - 0.001); }
    hits = b;
  } catch { hits = null; }
}
function recorded(name, t, far = 1) {
  const [set, vol, speed, wet] = REC[name], list = CUTS[set]; let i = Math.random() * list.length | 0; if (i === lastCut[set]) i = (i + 1) % list.length; lastCut[set] = i;
  const s = ac.createBufferSource(), g = ac.createGain(), k = speed * (0.93 + Math.random() * 0.14); s.buffer = hits; s.playbackRate.value = k; g.gain.value = far * vol * (0.88 + Math.random() * 0.24); s.connect(g).connect(out);
  if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(room); } s.start(t, list[i][0], list[i][1]);
}

/* ---------- voices: real people, one file, cut up. att: effort, hurt, big: a bad one, ko: the last one ---------- */
const VOX = {m1:{att:[[0.1,0.195],[0.414,0.288],[0.823,0.223],[1.165,0.172]],hurt:[[1.458,0.235],[1.813,0.185],[2.118,0.37],[2.608,0.201],[2.93,0.181]],big:[[3.23,0.447],[3.797,0.349],[4.265,0.318],[4.703,0.348]],ko:[[5.172,0.528],[5.82,0.552]]},m2:{att:[[6.492,0.197],[6.809,0.297],[7.225,0.307],[7.652,0.392]],hurt:[[8.164,0.432],[8.716,0.502],[9.338,0.452],[9.91,0.437]],big:[[10.467,0.492],[11.079,0.522],[11.72,0.572]],ko:[[12.412,0.662],[13.194,0.572],[13.886,0.562]]},m3:{att:[[14.568,0.372],[15.06,0.637]],hurt:[[15.817,0.432],[16.368,0.57],[17.058,0.497]],big:[[17.675,0.582],[18.377,0.57],[19.067,0.649]],ko:[[19.837,1.602],[21.559,1.262]]},m4:{att:[[22.94,0.327],[23.387,0.182],[23.689,0.347],[24.156,0.447]],hurt:[[24.723,0.292],[25.135,0.372],[25.627,0.732]],big:[[26.479,0.647],[27.245,0.857],[28.222,0.767]],ko:[[29.109,1.182],[30.411,0.877],[31.408,0.907]]},w1:{att:[[32.435,0.187],[32.742,0.223],[33.085,0.218],[33.423,0.169],[33.712,0.156],[33.988,0.141]],hurt:[[34.249,0.189],[34.558,0.346],[35.024,0.209]],big:[[35.354,0.572],[36.045,0.357]],ko:[[36.522,1.072]]},w2:{att:[[37.714,0.275],[38.11,0.3],[38.53,0.253],[38.903,0.137],[39.159,0.177],[39.456,0.167]],hurt:[[39.743,0.243],[40.106,0.26],[40.486,0.3]],big:[[40.906,0.552],[41.578,0.687]],ko:[[42.385,0.837]]},w3:{att:[[43.342,0.173],[43.635,0.254],[44.01,0.331],[44.461,0.154],[44.735,0.159],[45.014,0.246]],hurt:[[45.38,0.227],[45.726,0.272],[46.119,0.316]],big:[[41.578,0.687],[46.554,0.802]],ko:[[47.476,0.642]]}};
// Who has which voice, how deep, and how much echo.
const WHO = { volt: ['m1', 1], ronin: ['m2', 0.97], titan: ['m3', 0.86], reaver: ['m4', 0.78, 0.5], ember: ['w3', 1.04], frost: ['w2', 1.03], shade: ['w1', 0.97], hex: ['w3', 0.95, 0.6], msa: ['m1', 0.93], doll: ['w3', 1.3, 0.6], baba: ['m2', 0.84, 0.3] };
let vox = null, spoke = {}, lastVox = {}, talking = [];
async function loadVoices() { try { vox = await ac.decodeAudioData(await (await fetch('/sound/voices.mp3')).arrayBuffer()); } catch { vox = null; } }
// id: whose mouth. One voice at a time per fighter; only something worse may cut in. Three at once in all, so six players don't become a crowd.
export function voice(id, char, kind, vol = 1, delay = 0) {
  if (!vox || muted || ac.state !== 'running' || !WHO[char]) return;
  const t = ac.currentTime + delay, rank = ['att', 'hurt', 'big', 'ko'].indexOf(kind), old = spoke[id]; if (old && t < old.end + 0.08 && rank <= old.rank) return;
  talking = talking.filter(v => v.end > t); if (rank < 3 && talking.length >= 3) return;
  const [set, k, wet = 0.16] = WHO[char], list = VOX[set][kind], key = char + kind; let i = Math.random() * list.length | 0; if (i === lastVox[key]) i = (i + 1) % list.length; lastVox[key] = i;
  if (old && t < old.end) old.g.gain.setTargetAtTime(0, t, 0.015);
  const s = ac.createBufferSource(), g = ac.createGain(), w = ac.createGain(), rate = k * (0.96 + Math.random() * 0.08), [at, len] = list[i]; s.buffer = vox; s.playbackRate.value = rate; g.gain.value = vol * [1, 1.2, 1.4, 1.7][rank]; w.gain.value = wet;
  s.connect(g).connect(out); g.connect(w).connect(room); s.start(t, Math.max(0, at - 0.01), len + 0.04); spoke[id] = { end: t + len / rate, rank, g }; talking.push(spoke[id]);
  if (rank > 1) { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.5, t, 0.02); duck.gain.setTargetAtTime(1, t + len * 0.7, 0.2); }
}

/* ---------- lines: words, not shouts. p: a power, u: an ultimate, w: winning, i: walking in ---------- */
// One small tape per fighter, fetched when they're picked or walk in, so nobody waits for voices they won't hear.
const tapes = {};
export function fetchVoice(char) {
  const q = tapes[char] ??= { buf: null, job: null }; if (q.buf || q.job || !TAPE[char] || !ac) return q.job ?? Promise.resolve(q.buf);
  return q.job = (async () => { try { q.buf = await ac.decodeAudioData(await (await fetch(`/sound/say/${char}.mp3`)).arrayBuffer()); } catch { q.buf = null; } q.job = null; return q.buf; })();
}
// Speaks over that fighter's own grunts. Only being knocked out cuts it short.
export function speak(id, char, key, vol = 1, delay = 0) {
  const cut = TAPE[char]?.[key], tape = tapes[char]?.buf; if (muted || ac?.state !== 'running' || !cut) return false;
  // Still on its way: say it the moment it arrives, unless the moment has passed.
  if (!tape) { const asked = ac.currentTime; fetchVoice(char).then(b => { const late = ac.currentTime - asked; if (b && late < delay + 1.2) speak(id, char, key, vol, Math.max(0, delay - late)); }); return true; }
  const t = ac.currentTime + delay, old = spoke[id]; if (old && t < old.end) { if (old.rank >= 2.5 && old.rank !== 3) return false; old.g.gain.setTargetAtTime(0, t, 0.02); }
  const s = ac.createBufferSource(), g = ac.createGain(), w = ac.createGain(); s.buffer = tape; g.gain.value = vol * 1.35; w.gain.value = WHO[char][2] ?? 0.22; s.connect(g).connect(mouth); g.connect(w).connect(room);
  s.start(t, cut[0], cut[1] + 0.03); spoke[id] = { end: t + cut[1], rank: 2.5, g }; talking.push(spoke[id]);
  duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.4, t, 0.04); duck.gain.setTargetAtTime(1, t + cut[1], 0.25); return true;
}
// The announcer: his own channel, over everything, one call at a time.
let calling = null;
// soft: a small call, which never talks over another one. Says whether it was made.
export function announce(key, delay = 0, soft = false) {
  const cut = TAPE.ann?.[key], said = tapes.ann?.buf; if (muted || !cut || ac?.state !== 'running') return;
  if (!said) { const asked = ac.currentTime; fetchVoice('ann').then(b => { const late = ac.currentTime - asked; if (b && late < delay + 0.8) announce(key, Math.max(0, delay - late)); }); return; } // still on its way
  const t = ac.currentTime + delay; if (soft && calling?.end > t) return false; if (calling && calling.end > t) calling.g.gain.setTargetAtTime(0, t, 0.09);
  const s = ac.createBufferSource(), g = ac.createGain(), w = ac.createGain(); s.buffer = said; g.gain.value = 1.6; w.gain.value = 0.12; /* the hall is already in the recording */ s.connect(g).connect(mouth); g.connect(w).connect(room); s.start(t, cut[0], cut[1]); calling = { end: t + cut[1], g, key };
  duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.35, t, 0.03); duck.gain.setTargetAtTime(1, t + cut[1] * 0.6, 0.3); // the echo may fade under the fight
  return true;
}
export const lineLength = (char, key) => TAPE[char]?.[key]?.[1] ?? 0;
export const talkingNow = () => Object.values(spoke).some(v => v.rank === 2.5 && v.end > ac.currentTime);
// Everyone goes quiet except these.
export function hush(keep = []) { if (!ac) return; for (const [id, v] of Object.entries(spoke)) if (!keep.includes(id) && v.end > ac.currentTime) { v.g.gain.cancelScheduledValues(ac.currentTime); v.g.gain.setTargetAtTime(0, ac.currentTime, 0.04); v.end = 0; } }

/* ---------- music: two players that fade into each other, to change song or to loop ---------- */
// Some places have more than one tune; they take turns.
const TUNES = { shrine: ['shrine', 'shrine2'] }, turn = {};
const JOIN = 2.4; let deck = [], on = 0, song = '', want = 'menu', synth = false, soft;
function decks() {
  soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 18000; tune = ac.createGain(); tune.gain.value = 0; soft.connect(tune).connect(duck); level();
  deck = [0, 1].map(() => { const el = new Audio(); el.preload = 'auto'; const g = ac.createGain(); g.gain.value = 0; ac.createMediaElementSource(el).connect(g).connect(soft); el.addEventListener('error', () => { if (el.getAttribute('src')) synth = true; }); return { el, g }; });
  setInterval(mix, 250); mix();
}
const silent = () => noMusic || muted || !tension || document.hidden;
function cue(name) {
  const was = deck[on], now = deck[on ^= 1], t = ac.currentTime, first = !song, list = TUNES[name] ?? [name], file = list[(turn[name] = (turn[name] ?? -1) + 1) % list.length]; song = name;
  if (now.name !== file) { now.name = file; now.el.src = `/sound/${file}.mp3`; } else now.el.currentTime = 0;
  now.el.play().catch(() => { song = ''; }); // the browser is still waiting for a tap
  now.g.gain.cancelScheduledValues(t); now.g.gain.setTargetAtTime(1, t, first ? 0.4 : JOIN / 5); was.g.gain.cancelScheduledValues(t); was.g.gain.setTargetAtTime(0, t, JOIN / 5); was.off = t + JOIN;
}
function mix() {
  if (!deck.length || ac.state !== 'running') return;
  const a = deck[on], b = deck[on ^ 1], t = ac.currentTime;
  if (silent()) { for (const d of deck) if (!d.el.paused) d.el.pause(); return; }
  if (synth) return;
  if (song !== want) cue(want);
  else if (a.el.paused && !a.el.ended) a.el.play().catch(() => {});
  else if (a.el.ended || (a.el.duration > JOIN * 2 && a.el.currentTime > a.el.duration - JOIN)) cue(want);
  if (b.off && t > b.off && !b.el.paused) b.el.pause();
}
function level() {
  if (!ac) return; const t = ac.currentTime; music.gain.setTargetAtTime(noMusic ? 0 : [0, 0.22, 0.3, 0.1][tension], t, 0.3);
  if (!soft) return; soft.frequency.setTargetAtTime(tension === 3 ? 700 : 18000, t, 0.15); tune.gain.setTargetAtTime(noMusic ? 0 : [0, 0.66, 0.58, 0.42][tension], t, 0.3);
}

// Evens the effects out, measured so that every hit is clearly louder than the music.
const LEVEL = { whoosh: 22, swing: 20, draw: 2.4, clang: 2.6, crack: 3, hit: 3.6, heavy: 2.4, block: 4, parry: 1.8, break: 2, thud: 2.6, zap: 2.6, fire: 4, slash: 7, blink: 2, roar: 1.7, grunt: 2, fizzle: 2, charge: 1.6, lose: 1.5 };
let lvl = 1;
const amp = (t, dur, vol, atk = 0.002) => { vol *= lvl; const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); return g; };
function hiss(t, dur, freq, vol, type = 'bandpass', q = 1, to = freq, dest = out, wet = 0) {
  const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  const g = amp(t, dur, vol); s.connect(f).connect(g).connect(dest); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(room); } s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.02);
}
function tone(t, dur, from, to, vol, type = 'sine', dest = out, wet = 0, atk = 0.002) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(15, to), t + dur);
  const g = amp(t, dur, vol, atk); o.connect(g).connect(dest); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(room); } o.start(t); o.stop(t + dur + 0.02);
}
const vary = (n, k = 0.12) => n * (1 + (Math.random() - 0.5) * 2 * k);

const S = {
  whoosh: t => hiss(t, 0.17, vary(420), 0.2, 'bandpass', 2.2, vary(1300)),
  // Fist on body: a sharp slap, a meaty middle, a low thump.
  hit: t => { const k = vary(1); hiss(t, 0.035, 2600 * k, 0.75, 'bandpass', 0.9, 1500, out, 0.3); hiss(t, 0.09, 700 * k, 0.8, 'lowpass', 1.5, 180); tone(t, 0.14, 190 * k, 58, 0.95); },
  heavy: t => { const k = vary(1, 0.08); hiss(t, 0.05, 3000 * k, 0.9, 'bandpass', 0.8, 1200, out, 0.6); hiss(t, 0.18, 900, 1.1, 'lowpass', 1.6, 110, out, 0.4); tone(t, 0.36, 165 * k, 34, 1.25); tone(t + 0.004, 0.1, 330 * k, 90, 0.4, 'triangle'); },
  block: t => { tone(t, 0.11, vary(430), 240, 0.4, 'triangle', out, 0.3); hiss(t, 0.05, 1100, 0.5, 'bandpass', 1.4, 600); tone(t, 0.09, 130, 70, 0.5); },
  parry: t => { for (const [f, v] of [[1244, 0.26], [1865, 0.2], [2794, 0.13], [4186, 0.06]]) tone(t, 0.75, f, f * 0.997, v, 'sine', out, 0.7); hiss(t, 0.03, 5200, 0.5, 'highpass'); tone(t, 0.12, 160, 60, 0.6); },
  break: t => { for (let i = 0; i < 7; i++) tone(t + i * 0.022 * Math.random() * 3, 0.16, vary(2300, 0.5), vary(1500, 0.4), 0.13, 'triangle', out, 0.5); hiss(t, 0.16, 3400, 0.5, 'bandpass', 0.8, 900); tone(t, 0.3, 240, 50, 0.8); },
  thud: t => { tone(t, 0.22, vary(98), 34, 0.95); hiss(t, 0.09, 420, 0.5, 'lowpass', 1, 120, out, 0.2); },
  zap: t => { for (let i = 0; i < 5; i++) { const u = t + i * 0.024 + Math.random() * 0.012; tone(u, 0.03, vary(1900, 0.5), vary(260, 0.4), 0.26, 'square', out, 0.3); } hiss(t, 0.12, 4200, 0.35, 'bandpass', 3, 1400, out, 0.3); tone(t, 0.22, 118, 96, 0.3, 'sawtooth'); },
  thunder: t => { S.zap(t); hiss(t, 0.09, 2600, 1.1, 'lowpass', 0.8, 500, out, 1); hiss(t + 0.05, 2.1, 340, 1.2, 'lowpass', 0.8, 45, out, 0.6); tone(t, 1.4, 72, 25, 1.1); },
  fire: t => { hiss(t, 0.5, 260, 0.75, 'lowpass', 1.2, 900, out, 0.2); hiss(t + 0.05, 0.4, 620, 0.35, 'bandpass', 1, 250); },
  fizzle: t => { hiss(t, 0.5, 2400, 0.12, 'bandpass', 2, 700); tone(t, 0.3, 260, 110, 0.12, 'triangle'); },
  boom: t => { hiss(t, 0.06, 2200, 0.9, 'lowpass', 0.8, 700, out, 0.8); hiss(t, 0.85, 620, 1.2, 'lowpass', 1, 50, out, 0.6); tone(t, 0.75, 125, 27, 1.3); },
  blink: t => { tone(t, 0.26, 190, 1150, 0.2, 'sine', out, 0.8); tone(t, 0.26, 285, 1725, 0.1, 'triangle', out, 0.8); hiss(t, 0.2, 700, 0.18, 'bandpass', 3, 2600); },
  slash: t => { hiss(t, 0.1, vary(3600), 0.5, 'bandpass', 2.4, 1300, out, 0.4); tone(t, 0.32, vary(2650), 2350, 0.09, 'triangle', out, 0.8); tone(t, 0.26, vary(3900), 3600, 0.05, 'sine', out, 0.8); },
  charge: t => { for (const m of [1, 1.5, 2.01]) tone(t, 0.75, 62 * m, 250 * m, 0.17, 'sawtooth', out, 0.4, 0.25); hiss(t, 0.7, 240, 0.25, 'bandpass', 3, 1700); },
  roar: t => { for (const m of [1, 1.27, 1.94]) tone(t, 1.1, 112 * m, 70 * m, 0.2, 'sawtooth', out, 0.7, 0.08); hiss(t, 1, 480, 0.6, 'bandpass', 2, 300, out, 0.5); },
  grunt: t => { tone(t, 0.28, 135, 88, 0.22, 'sawtooth', out, 0.3, 0.04); hiss(t, 0.22, 460, 0.2, 'bandpass', 3, 300); },
  draw: t => { hiss(t, 0.2, 2200, 0.35, 'bandpass', 3, 5200, out, 0.4); for (const f of [1720, 2590]) tone(t + 0.06, 0.5, f, f * 1.01, 0.09, 'triangle', out, 0.7); tone(t, 0.08, 220, 120, 0.4); },
  clang: t => { for (const [f, v] of [[820, 0.22], [1390, 0.16], [2310, 0.1], [3480, 0.05]]) tone(t, 0.35, vary(f, 0.05), f * 0.98, v, 'triangle', out, 0.5); hiss(t, 0.03, 4200, 0.5, 'highpass'); tone(t, 0.1, 170, 70, 0.7); },
  crack: t => { hiss(t, 0.025, 5200, 1, 'highpass', 0.8, 3000, out, 0.9); hiss(t + 0.01, 0.12, 1800, 0.6, 'bandpass', 1, 500, out, 0.5); tone(t, 0.07, 900, 140, 0.5, 'triangle'); },
  swing: t => hiss(t, 0.24, vary(260), 0.3, 'bandpass', 1.6, vary(900)),
  ko: t => { S.boom(t); tone(t, 1.9, 52, 28, 1.1); for (const f of [196, 293.7, 392]) tone(t + 0.03, 1.9, f, f * 0.995, 0.1, 'triangle', out, 0.9); },
  bell: t => { for (const [f, v] of [[587, 0.24], [1175, 0.13], [1762, 0.07]]) tone(t, 1.5, f, f * 0.998, v, 'sine', out, 0.6); tone(t, 0.1, 200, 90, 0.4); },
  // Somebody else's victory: a gate closing, low horns, a drum that will not hurry.
  doom: t => { for (const [d, v] of [[0, 1], [0.62, 0.7], [1.24, 0.85]]) { tone(t + d, 0.7, 92, 34, 0.8 * v, 'sine', out, 0.5); hiss(t + d, 0.09, 260, 0.6 * v, 'lowpass', 1, 120, out, 0.4); } for (const [m, v] of [[1, 0.17], [1.189, 0.12], [1.498, 0.11], [2, 0.05]]) { tone(t + 0.05, 2.5, 73.4 * m, 71 * m, v, 'sawtooth', out, 0.8, 0.35); tone(t + 0.05, 2.5, 73.9 * m, 71.5 * m, v, 'triangle', out, 0.8, 0.35); } },
  // Falling: the air goes out of the room, then a slow heart.
  fall: t => { tone(t, 1.5, 210, 29, 0.6, 'sine', out, 0.7); hiss(t, 1.3, 1800, 0.35, 'lowpass', 1, 90, out, 0.6); for (const [d, v] of [[1.1, 1], [1.32, 0.6], [2.2, 0.8], [2.44, 0.5], [3.5, 0.6], [3.78, 0.35]]) { tone(t + d, 0.2, 68, 40, 0.75 * v, 'sine', out, 0.2); hiss(t + d, 0.03, 180, 0.4 * v, 'lowpass', 1, 90); } },
  // Won without a scratch: a hit, then bells running up into a bright chord. Lost to one: the same bells falling into a low drone.
  perfect: t => { tone(t, 0.5, 120, 40, 0.9, 'sine', out, 0.4); hiss(t, 0.5, 2500, 0.22, 'bandpass', 0.8, 9000, out, 0.7); [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => { tone(t + 0.06 + i * 0.065, 1.1, f, f, 0.17, 'triangle', out, 0.8); tone(t + 0.06 + i * 0.065, 0.7, f * 2.76, f * 2.75, 0.04, 'sine', out, 0.8); }); for (const f of [523.3, 784, 1046.5, 1568]) tone(t + 0.42, 1.7, f, f, 0.1, 'sine', out, 0.9); },
  crushed: t => { tone(t, 0.8, 105, 30, 1, 'sine', out, 0.5); hiss(t, 0.3, 700, 0.5, 'lowpass', 1.2, 90, out, 0.5); [784, 622.3, 523.3, 415.3, 311.1].forEach((f, i) => tone(t + 0.05 + i * 0.1, 0.9, f, f * 0.985, 0.14, 'triangle', out, 0.8)); for (const f of [77.8, 116.5, 155.6]) tone(t + 0.5, 1.6, f, f * 0.97, 0.16, 'sawtooth', out, 0.6); },
  win: t => [261.6, 329.6, 392, 523.3].forEach((f, i) => { tone(t + i * 0.11, i === 3 ? 1.6 : 0.4, f, f, 0.2, 'triangle', out, 0.6); tone(t + i * 0.11, 0.4, f / 2, f / 2, 0.16, 'sawtooth', out, 0.3); }),
  lose: t => [293.7, 277.2, 261.6, 196].forEach((f, i) => tone(t + i * 0.24, i === 3 ? 1.7 : 0.5, f, f * 0.99, 0.2, 'triangle', out, 0.7, 0.02)),
  ice: t => { for (const [f, d, v] of [[2100, 0, 0.16], [3150, 0.02, 0.1], [1580, 0.05, 0.14], [2650, 0.08, 0.08]]) tone(t + d, 0.4, vary(f, 0.06), f * 0.98, v, 'triangle', out, 0.7); hiss(t, 0.16, 5200, 0.45, 'bandpass', 1.4, 2200, out, 0.4); tone(t, 0.16, 170, 60, 0.6); },
  chain: t => { for (let i = 0; i < 9; i++) { const d = i * 0.028 + Math.random() * 0.012; tone(t + d, 0.09, vary(2300, 0.3), 1800, 0.1, 'triangle', out, 0.4); hiss(t + d, 0.025, vary(4200), 0.35, 'bandpass', 3, 3000, out, 0.3); } tone(t, 0.12, 200, 90, 0.4); },
  dead: t => { for (const m of [1, 1.06, 1.5, 2.13]) tone(t, 0.9, 96 * m, 58 * m, 0.16, 'sawtooth', out, 0.8, 0.12); hiss(t, 0.8, 900, 0.5, 'bandpass', 5, 260, out, 0.8); hiss(t + 0.05, 0.14, 300, 0.9, 'lowpass', 1, 90); },
  wail: t => { for (const [m, v] of [[1, 0.16], [1.01, 0.14], [1.5, 0.07]]) { tone(t, 0.5, 420 * m, 980 * m, v, 'sawtooth', out, 0.9, 0.1); tone(t + 0.45, 0.9, 980 * m, 360 * m, v, 'sawtooth', out, 0.9, 0.02); } hiss(t, 1.2, 1400, 0.3, 'bandpass', 4, 700, out, 0.9); },
  // Emotes: a few soft notes each, so you know which it is without looking.
  em_come: t => [[392, 0], [523, 0.13]].forEach(([f, d]) => tone(t + d, 0.16, f, f * 1.06, 0.2, 'triangle', out, 0.3, 0.01)),
  em_laugh: t => [660, 587, 660, 587, 494].forEach((f, i) => tone(t + i * 0.11, 0.09, f, f * 0.86, 0.18, 'triangle', out, 0.3, 0.008)),
  em_easy: t => [[523, 0], [494, 0.14], [392, 0.28]].forEach(([f, d]) => tone(t + d, 0.2, f, f * 0.97, 0.18, 'triangle', out, 0.3, 0.01)),
  em_nice: t => { for (let i = 0; i < 4; i++) { hiss(t + 0.2 + i * 0.26, 0.05, vary(1500), 0.5, 'bandpass', 1.2, 900, out, 0.4); tone(t + 0.2 + i * 0.26, 0.05, 420, 260, 0.12, 'triangle'); } },
  em_bow: t => [[330, 0], [494, 0.02], [659, 0.04]].forEach(([f, d]) => tone(t + d, 0.8, f, f, 0.12, 'sine', out, 0.6, 0.02)),
  em_hype: t => [[392, 0], [523, 0.1], [659, 0.2], [784, 0.3]].forEach(([f, d]) => tone(t + d, 0.16, f, f, 0.19, 'triangle', out, 0.4, 0.008)),
  // MSA's machines: a lock-on, a thin beam, something being switched off.
  lock: t => { for (const [d, f] of [[0, 1320], [0.07, 1320], [0.14, 1980]]) tone(t + d, 0.06, f, f, 0.2, 'square', out, 0.3); hiss(t, 0.2, 3000, 0.12, 'bandpass', 6, 5200, out, 0.3); },
  beam: t => { tone(t, 0.55, 880, 220, 0.2, 'sawtooth', out, 0.5, 0.01); tone(t, 0.5, 1330, 340, 0.12, 'square', out, 0.5, 0.01); hiss(t, 0.5, 5200, 0.35, 'bandpass', 4, 1500, out, 0.4); },
  off: t => { tone(t, 0.7, 660, 60, 0.3, 'triangle', out, 0.6, 0.004); tone(t, 0.5, 990, 70, 0.12, 'square', out, 0.6, 0.004); },
  // Before the bell: a dhol roll, and for the very first round a battle horn.
  dhol: t => { for (const [d, lo, v] of [[0, 1, 0.8], [0.17, 0, 0.45], [0.26, 0, 0.5], [0.35, 1, 0.85], [0.52, 0, 0.5], [0.61, 1, 0.75], [0.7, 0, 0.6], [0.78, 1, 1]]) { if (lo) tone(t + d, 0.3, 118, 62, 0.55 * v, 'sine', out, 0.3); else tone(t + d, 0.09, 330, 290, 0.26 * v, 'triangle', out, 0.25); hiss(t + d, lo ? 0.03 : 0.02, lo ? 700 : 2600, 0.3 * v, 'bandpass', 1.2, lo ? 400 : 1800, out, 0.2); } },
  horn: t => { for (const [m, v] of [[1, 0.13], [2, 0.06], [3, 0.03]]) { tone(t, 1.5, 131 * m, 147 * m, v, 'sawtooth', out, 0.8, 0.28); tone(t + 0.03, 1.45, 132 * m, 148 * m, v * 0.8, 'sine', out, 0.8, 0.3); } },
  // Baba's: a gong, and a deep hum.
  gong: t => { for (const [m, v, d] of [[1, 0.34, 2.4], [2.02, 0.2, 1.8], [2.74, 0.13, 1.4], [4.1, 0.08, 0.9], [5.6, 0.04, 0.6]]) tone(t, d, 132 * m, 131 * m, v, 'sine', out, 0.7, 0.004); hiss(t, 0.05, 1800, 0.35, 'bandpass', 1, 700, out, 0.4); },
  hum: t => { for (const [m, v] of [[1, 0.2], [1.005, 0.18], [2, 0.12], [3.01, 0.05]]) tone(t, 2.2, 98 * m, 97 * m, v, 'triangle', out, 0.8, 0.5); },
  // A music box that has been left in the damp: a plain little tune, some teeth missing, the pitch never quite right.
  musicbox: (t, slow = 1) => { [76, 79, 83, 82, 79, 76, 75, 71, 76, 79, 84, 83].forEach((n, i) => { if (i === 6) return; const f = 440 * 2 ** ((n - 69) / 12) * (1 + Math.sin(i * 2.4) * 0.009) / (slow > 1 ? 1 + i * 0.025 : 1), at = t + i * 0.19 * (slow > 1 ? slow + i * 0.09 : 1); tone(at, 0.9, f, f * 0.999, 0.15, 'sine', out, 0.8); tone(at, 0.35, f * 3.01, f * 3, 0.05, 'sine', out, 0.6); tone(at, 0.06, f * 6.3, f * 6, 0.03, 'triangle'); }); },
  musicslow: t => S.musicbox(t, 1.6),
  // Dry wood turning in a socket.
  creak: t => { let q = t; for (let i = 0; i < 9; i++) { q += 0.012 + Math.random() * 0.018 + i * 0.002; hiss(q, 0.02, vary(1500 - i * 60, 0.25), 0.55, 'bandpass', 9, vary(900, 0.2), out, 0.4); tone(q, 0.018, vary(240 + i * 14, 0.15), 160, 0.16, 'square', out, 0.3); } },
  snip: t => { hiss(t, 0.07, 3600, 0.45, 'bandpass', 5, 6800, out, 0.4); hiss(t + 0.07, 0.03, 7000, 0.6, 'highpass', 1, 7000, out, 0.5); tone(t + 0.07, 0.3, 3100, 3080, 0.1, 'triangle', out, 0.7); },
  tick: t => tone(t, 0.045, 880, 720, 0.13, 'triangle'),
  pick: t => { tone(t, 0.08, 330, 495, 0.2, 'triangle', out, 0.3); tone(t + 0.06, 0.14, 660, 660, 0.14, 'triangle', out, 0.3); },
};
// Cutscenes put their effects at the front: there's no fight noise to compete with.
export function scene(on) { boost = on ? 1.7 : 1; }
const PUNCHY = new Set(['hit', 'heavy', 'block', 'parry', 'break', 'boom', 'clang', 'crack', 'thunder', 'ko', 'thud']);
// far: under 1 for things happening to other people, across the arena.
export function sfx(name, delay = 0, far = 1) {
  if (!ac || muted || ac.state !== 'running') return;
  const t = ac.currentTime + delay; if (t - (last[name] ?? -1) < 0.03) return; last[name] = t; const rec = hits && REC[name]; lvl = boost * far * (LEVEL[name] ?? 1) * (rec ? REC[name][4] : 1); S[name](t); lvl = 1; if (rec) recorded(name, t, far * boost);
  // The music steps back for a moment so the blow lands.
  if (far > 0.6 && PUNCHY.has(name)) { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.35, t, 0.008); duck.gain.setTargetAtTime(1, t + 0.12, 0.12); }
}

// 0 off, 1 the calm menu song, 2 fighting (each map has its own song), 3 the same song, muffled: paused or a cutscene
export function setMusic(n, map) { tension = n; if (n === 1) want = 'menu'; else if (map) want = map; level(); mix(); }
let step = 0, next = 0;
const BASS = [55, 55, 0, 55, 65.4, 0, 55, 0, 55, 55, 0, 49, 0, 49, 73.4, 65.4], LEAD = [0, 0, 440, 0, 0, 523.3, 0, 392, 0, 0, 440, 0, 329.6, 0, 0, 0];
function pluck(t, f, dur, vol, cut) { // bass or lead note through a closing filter: warm, no fizz
  const o = ac.createOscillator(), p = ac.createOscillator(), l = ac.createBiquadFilter(), g = amp(t, dur, vol, 0.005); o.type = p.type = 'sawtooth'; o.frequency.value = f; p.frequency.value = f * 1.006;
  l.type = 'lowpass'; l.Q.value = 5; l.frequency.setValueAtTime(cut, t); l.frequency.exponentialRampToValueAtTime(Math.max(90, f * 1.2), t + dur); o.connect(l); p.connect(l); l.connect(g).connect(music); for (const x of [o, p]) { x.start(t); x.stop(t + dur + 0.02); }
}
function beat() {
  setInterval(() => {
    if (ac.state !== 'running' || !synth || silent()) return;
    if (next < ac.currentTime) next = ac.currentTime + 0.05;
    while (next < ac.currentTime + 0.25) {
      const s = step % 16, bar = (step / 16 | 0) % 8, m = [1, 1, 0.891, 1.189, 1, 1, 0.794, 0.891][bar], t = next, hot = tension === 2;
      if (hot && (s % 4 === 0 || s === 14)) tone(t, 0.2, 135, 40, 1, 'sine', music);
      if (hot && (s === 4 || s === 12)) { hiss(t, 0.11, 1500, 0.55, 'bandpass', 0.9, 800, music); tone(t, 0.1, 210, 130, 0.4, 'triangle', music); }
      if (hot && s % 2 === 0) hiss(t, 0.02, 6500, 0.09, 'bandpass', 2, 6500, music);
      const n = BASS[s] * m; if (n && (hot || s % 4 === 0)) pluck(t, n, hot ? 0.19 : 0.6, 0.5, hot ? 900 : 420);
      const e = LEAD[s] * m; if (e && (hot ? bar > 3 : bar % 2)) pluck(t, e, 0.32, hot ? 0.13 : 0.09, 2200);
      if (s === 0) for (const k of [2, 3, 4.757]) tone(t, 1.75, 55 * k * m, 55 * k * m, 0.09, 'triangle', music, 0, 0.35);
      step++; next += 60 / 132 / 4;
    }
  }, 80);
}
// Phones and hidden tabs: stop making noise when nobody is looking.
document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) { for (const d of deck) d.el.pause(); ac.suspend(); } else ac.resume(); });
export const meters = () => { const a = [out, mouth, duck].map(n => { const q = ac.createAnalyser(); q.fftSize = 2048; n.connect(q); return q; }), b = new Float32Array(2048); return () => a.map(q => { q.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / 2048); }); };
export const soundState = () => ({ ac: ac?.state, song, want, tension, synth, hits: !!hits, vox: !!vox, said: !!tapes.ann?.buf, tapes: Object.keys(tapes).filter(c => tapes[c].buf), ann: calling && calling.end > ac.currentTime ? calling.key : null, lines: Object.fromEntries(Object.entries(spoke).map(([k, v]) => [k, [v.rank, +(v.end - ac.currentTime).toFixed(2)]])), spoke: Object.keys(spoke).length, on, decks: deck.map(d => [d.name, d.el.paused, d.el.currentTime, d.g.gain.value]) });
