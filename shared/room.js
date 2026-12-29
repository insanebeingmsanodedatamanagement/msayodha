// One room: who's in it, the settings, and the run of rounds. It has no idea about sockets,
// so the server runs it for online rooms and the browser runs it directly for CPU fights.
import { Fight, CHARS, BTN, think } from './fight.js';
import { tell } from './ahead.js';

export const MAX = 6;
export const DT = 1 / 60;
export const MAPS = { roof: 'Rooftop', shrine: 'Old courtyard', foundry: 'Foundry', lake: 'Frozen lake', jungle: 'Jungle ruins', haveli: 'Haunted haveli' };
const BOT_NAMES = ['Arjun', 'Kabir', 'Meera', 'Veer', 'Tara', 'Rohan'];
const SKILL = { easy: 0.08, normal: 0.5, hard: 1 };
// How long the entrances last, by how many are fighting.
// Each one who speaks stays until they've finished what they say. In a crowd only the first and the last do: one opens, one answers. TALK: how long that takes, in seconds. LINE_AT: when they start.
const TALK = {"baba":3.14,"doll":2.27,"ember":2.07,"frost":1.19,"hex":1.88,"msa":2.75,"reaver":1.31,"ronin":2.07,"shade":1.39,"titan":1.23,"volt":1.3};
export const LINE_AT = n => n > 3 ? 0.25 : 0.55, SPEAKS = (i, n) => n < 4 || i === 0 || i === n - 1, entrance = (c, n, i = 0) => Math.max(n > 3 ? 1.9 : n > 2 ? 2.6 : 3.1, SPEAKS(i, n) ? LINE_AT(n) + (TALK[c] ?? 1) + 0.45 : 0);
export const BACK = 32; // seconds from the end of a match until everyone is back in the room: closing scenes, then the results
const INTRO = fs => 0.9 + fs.reduce((s, f, i) => s + entrance(f.char, fs.length, i), 0), GO = 1.6, GRACE = 90;
// Online pauses: anyone may stop the fight, but only so often and only for so long.
export const PAUSES = 5, PAUSE = 60, COUNT = 3, WAIT = 40; // WAIT: how long a match stands still for someone whose internet has gone
// How many times a match waits for the same person's internet before going on without them.
export const WAITS = 3;
const COOL = 1.5;
// Quick emotes. Only for show: they never touch the fight. Players only, CPUs keep quiet.
export const EMOTES = { come: 'Come on!', laugh: 'Ha ha ha!', easy: 'Too easy', nice: 'Nice one!', bow: 'Good fight', hype: 'Let’s go!' };
export const EMOTE_GAP = 1.5;
const KEYS = Object.keys(CHARS);

export const cleanName = n => String(n ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 14) || 'Fighter';

export class Room {
  // out(playerId | null, message): null means everyone.
  // tally(list): told after every round between real players who all stayed: [fighter, won], for the balance numbers.
  constructor({ code = '', out, tally, rng = Math.random, snapEvery = 2, settings = {}, practice = false }) {
    Object.assign(this, { code, out, tally, rng, snapEvery, practice, dummy: 'stand' });
    this.players = new Map();
    this.settings = { mode: 'ffa', wins: 2, bots: 1, skill: 'normal', map: 'roof', weapons: true, ...settings }; this.map = 'roof';
    this.phase = 'lobby'; this.host = null; this.left = 0; this.n = 0; this.ticks = 0; this.time = 0; this.joins = 0; this.paused = false; this.hold = null; this.cool = 0; this.gone = []; this.past = new Map(); this.match = 0;
    this.syncBots();
  }

  humans() { return [...this.players.values()].filter(p => !p.bot).sort((a, b) => a.join - b.join); }
  get empty() { return !this.humans().some(p => p.on); }
  get busy() { return this.phase === 'intro' || this.phase === 'play'; }
  freeSlot() { for (let i = 0; i < MAX; i++) if (!this.players.has(i)) return i; return -1; }

  // Fighter nobody has yet, if there is one.
  freshChar() {
    const used = new Set([...this.players.values()].map(p => p.char));
    const free = KEYS.filter(k => !used.has(k)), from = free.length ? free : KEYS;
    return from[this.rng() * from.length | 0];
  }
  smallTeam() { const n = [0, 0]; for (const p of this.players.values()) n[p.team]++; return n[1] < n[0] ? 1 : 0; }

  add(name, token, char) {
    let id = this.freeSlot(), old = null;
    if (id < 0) {
      // Full of CPUs: the new person takes one over, wins and all.
      old = [...this.players.values()].reverse().find(p => p.bot);
      if (!old) return null;
      id = old.id;
    }
    const pick = Object.hasOwn(CHARS, char ?? '') ? char : null;
    this.players.set(id, {
      id, name: this.unique(cleanName(name), id), bot: false, on: true, gone: 0, wins: old?.wins ?? 0, pauses: PAUSES, token, join: ++this.joins,
      char: this.busy && old ? old.char : pick ?? this.freshChar(), team: old?.team ?? this.smallTeam(), in: { x: 0, z: 0, b: 0 }, latch: 0,
    });
    this.host ??= id;
    if (this.phase === 'lobby') this.syncBots();
    if (this.code) { const n = this.humans().length; this.note(`${this.players.get(id).name} joined.${n === 6 ? ' The room is full.' : ` ${n} of 6 players.`}`, id); }
    this.sendRoom();
    this.catchUp(id);
    return id;
  }

  // Is there still a place for whoever holds this token? For the "Rejoin" button: which part of the match it is, and how long the others will wait.
  place(token) {
    const p = this.humans().find(q => q.token === token); if (!p && !this.past.has(token)) return null;
    return { busy: this.busy, left: p && !p.left && this.hold?.wait && !this.hold.back ? Math.ceil(this.hold.left) : 0, next: !p || !!p.left };
  }
  // Someone whose place was given up while they were away gets their name, fighter and rounds back.
  comeBack(token) {
    const o = this.past.get(token); if (!o) return null; const id = this.add(o.name, token, o.char); if (id === null) return null; this.past.delete(token);
    const p = this.players.get(id); if (o.match === this.match) { p.wins = o.wins; p.pauses = o.pauses; p.waited = o.waited; } this.sendRoom(); return id;
  }

  rejoin(token) {
    const p = this.humans().find(q => q.token === token);
    if (!p) return null;
    // Nobody at all was here: don't drop them into a fight that starts moving at once.
    if (this.busy && this.code && this.empty && !this.hold) { this.paused = true; this.hold = { by: p.id, left: WAIT, back: 0, wait: true }; }
    p.on = true; p.quit = false; p.gone = 0; const out = p.left; p.left = false;
    if (this.busy) this.note(out ? `${p.name} is back, and fights again next round.` : `${p.name} is back.`, p.id);
    this.waitOn();
    if (p.hosted || !this.players.get(this.host)?.on) this.host = p.id; // a short drop doesn't cost anyone their room
    p.hosted = false;
    this.sendRoom();
    this.catchUp(p.id);
    return p.id;
  }

  unique(name, id) {
    const used = [...this.players.values()].filter(p => p.id !== id).map(p => p.name);
    let n = name;
    for (let k = 2; used.includes(n); k++) n = `${name.slice(0, 12)} ${k}`;
    return n;
  }

  // Nobody is swapped for a CPU. A lost connection stops the match for a while; leaving on purpose puts you out of it.
  drop(id, forGood) {
    const p = this.players.get(id);
    if (!p || p.bot) return;
    p.on = p.ready = p.wants = false; p.in = { x: 0, z: 0, b: 0 }; p.latch = 0; p.gone = forGood ? GRACE : 0; p.quit = !!forGood;
    const rest = this.humans().filter(q => q.on);
    if (this.host === id) { this.host = rest[0]?.id ?? null; p.hosted = !forGood; }
    if (this.busy && this.code) {
      if (forGood || p.waited >= WAITS) this.takeOut(p); // only so many waits per match, so nobody can stall it
      else if (rest.length) { p.waited = (p.waited ?? 0) + 1; this.paused = true; this.hold = { by: id, left: WAIT, back: 0, wait: true }; this.note(`${p.name} lost connection. Waiting for them.`); }
    } else if (this.code && rest.length) { p.told = forGood; this.note(forGood ? `${p.name} left the room.` : `${p.name} lost connection. Keeping their place for a moment.`); }
    // Never leave everyone stuck behind a pause whose owner has gone.
    if (this.hold?.by === id && !this.hold.wait) this.countIn(); else if (this.paused && !this.hold) this.paused = false;
    this.waitOn();
    this.reap();
    this.sendRoom();
  }

  takeOut(p) {
    if (p.left) return; p.left = true; this.g?.leave(p.id); this.note(`${p.name} left the match.`, p.id);
  }
  // Still waiting for somebody? If not, count everyone back in.
  waitOn() { if (!this.hold?.wait) return; const p = this.humans().find(q => !q.on && !q.left); if (p) { this.hold.by = p.id; this.hold.back = 0; } else this.countIn(); }

  // Players who are gone lose their place between rounds, never in the middle of one. Their names stay on show in the room.
  reap(between) {
    if (this.phase !== 'lobby' && !between) return; // the closing scene still needs everyone who fought
    for (const p of this.humans()) if (!p.on && (p.left || p.gone >= GRACE)) { this.players.delete(p.id); if (this.code && !p.quit) { this.past.set(p.token, { name: p.name, char: p.char, wins: p.wins, pauses: p.pauses, waited: p.waited, match: this.match }); if (this.past.size > 12) this.past.delete(this.past.keys().next().value); } if (this.code && !p.left && !p.told) this.note(`${p.name} left the room.`); if (this.code) this.gone = [...this.gone.filter(g => g.name !== p.name), { name: p.name, char: p.char }].slice(-4); }
    if (this.phase === 'lobby') this.syncBots();
  }

  note(msg, not) { for (const p of this.humans()) if (p.on && p.id !== not) this.out(p.id, { t: 'note', msg }); }
  countIn() { if (this.hold && !this.hold.back) this.hold.back = COUNT; }
  release() { this.paused = false; this.hold = null; this.cool = COOL; }

  // With nobody else in the match a pause is simply on or off. With friends it stops the fight for everyone and belongs to whoever asked for it.
  get shared() { return !!this.code && this.humans().filter(p => p.on && !p.left).length > 1; }
  refuse(p, msg) { this.out(p.id, { t: 'note', msg, no: true }); }
  pause(p, on) {
    if (!this.busy) return;
    if (!this.hold && !this.shared) { if (this.paused !== on) { this.paused = on; this.sendRoom(); } return; }
    p.wants = false;
    if (!on) { if (this.hold && !this.hold.back && (this.hold.by === p.id || this.host === p.id)) { if (this.hold.wait) for (const q of this.humans()) if (!q.on) this.takeOut(q); this.countIn(); this.sendRoom(); } return; }
    // Asked for during the 3, 2, 1: stop again before the fight is back.
    if (this.paused && !(this.hold?.back && !this.hold.wait)) return;
    if (p.pauses <= 0) return this.refuse(p, 'You’ve used all your pauses for this match. The fight goes on.');
    // Straight after another pause it waits a moment, then stops the fight. It never opens a menu over a fight that carries on.
    if (this.cool > 0) { p.wants = true; return; }
    p.pauses--; this.paused = true; this.hold = { by: p.id, left: PAUSE, back: 0 }; this.sendRoom();
  }

  syncBots() {
    const want = Math.min(this.settings.bots, MAX - this.humans().length);
    const bots = [...this.players.values()].filter(p => p.bot);
    while (bots.length > want) this.players.delete(bots.pop().id);
    while (bots.length < want) {
      const id = this.freeSlot(), used = new Set([...this.players.values()].map(p => p.name));
      const p = { id, name: BOT_NAMES.find(n => !used.has(n)) ?? `CPU ${id}`, bot: true, on: true, wins: 0, char: this.freshChar(), team: this.smallTeam() };
      this.players.set(id, p); bots.push(p);
    }
  }

  team(p) { return this.settings.mode === 'teams' ? p.team : p.id; }
  // null when the fight can start, otherwise why it can't.
  blocker() {
    const here = [...this.players.values()].filter(p => !p.left);
    if (here.length < 2) return 'Add a CPU or wait for a friend to join.';
    if (new Set(here.map(p => this.team(p))).size < 2) return 'Both teams need at least one fighter.';
    return null;
  }

  // Online, friends say when they're ready. The host is, by pressing start.
  waiting() { return this.code ? this.humans().filter(p => p.on && !p.left && p.id !== this.host && !p.ready) : []; }

  handle(id, m) {
    const p = this.players.get(id);
    if (!p || p.bot || !m) return;
    const host = id === this.host, lobby = this.phase === 'lobby', s = this.settings;
    if (m.t === 'in') {
      const x = Number(m.x), z = Number(m.z), b = m.b & 1023;
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      p.latch |= b & ~p.in.b; // so a tap shorter than a tick still counts
      p.in = { x: Math.max(-1, Math.min(1, x)), z: Math.max(-1, Math.min(1, z)), b };
      p.q = Number.isSafeInteger(m.q) ? m.q : 0; p.qa = 0; // which press this was, so their screen knows what has been heard
    } else if (m.t === 'char' && host && lobby && this.players.get(m.id)?.bot && Object.hasOwn(CHARS, String(m.v))) {
      this.players.get(m.id).char = m.v; this.sendRoom();
    } else if (m.t === 'char' && m.id === undefined && (lobby || this.phase === 'final') && Object.hasOwn(CHARS, String(m.v))) {
      p.char = m.v; this.sendRoom();
    } else if (m.t === 'team' && lobby && (m.v === 0 || m.v === 1)) {
      const q = host && m.id !== undefined ? this.players.get(m.id) : p;
      if (q && (q === p || q.bot)) { q.team = m.v; this.sendRoom(); }
    } else if (m.t === 'ready' && (lobby || this.phase === 'final') && typeof m.v === 'boolean') {
      if (!!p.ready === m.v || host) return; p.ready = m.v; if (m.v) this.note(`${p.name} is ready.`, id); this.sendRoom();
    } else if (host && m.t === 'set' && lobby) {
      if (m.k === 'mode' && ['ffa', 'teams'].includes(m.v)) s.mode = m.v;
      if (m.k === 'wins' && [1, 2, 3].includes(m.v)) s.wins = m.v;
      if (m.k === 'bots' && Number.isInteger(m.v) && m.v >= 0 && m.v < MAX) s.bots = m.v;
      if (m.k === 'skill' && Object.hasOwn(SKILL, m.v)) s.skill = m.v;
      if (m.k === 'map' && (m.v === 'random' || Object.hasOwn(MAPS, String(m.v)))) s.map = m.v;
      if (m.k === 'weapons' && typeof m.v === 'boolean') s.weapons = m.v;
      this.syncBots(); this.sendRoom();
    } else if (host && m.t === 'kick' && lobby) {
      const q = this.players.get(m.id);
      if (!q || q.id === id) return;
      if (q.bot) { this.players.delete(q.id); s.bots = [...this.players.values()].filter(b => b.bot).length; return this.sendRoom(); }
      this.out(q.id, { t: 'kicked' });
      this.players.delete(q.id);
      this.syncBots(); this.sendRoom();
    } else if (host && m.t === 'start' && (lobby || this.phase === 'final')) {
      if (this.waiting().length) return this.sendRoom();
      // A new match never starts with somebody who isn't there. They can still come back into the room.
      for (const q of this.humans()) if (!q.on) q.gone = GRACE; this.phase = 'lobby'; this.reap();
      if (this.blocker()) return this.sendRoom();
      for (const q of this.players.values()) { q.wins = 0; q.pauses = PAUSES; q.waited = 0; q.st = null; q.ready = q.wants = false; }
      this.gone = []; this.n = 0; this.cool = 0; this.match++;
      const all = Object.keys(MAPS), other = all.filter(k => k !== this.map);
      this.map = s.map === 'random' ? other[this.rng() * other.length | 0] : s.map;
      this.nextRound();
    } else if (m.t === 'emote') {
      if (!Object.hasOwn(EMOTES, String(m.v)) || p.left || this.paused || this.phase === 'intro' || (this.phase === 'play' && this.g?.cine) || this.time < (p.quiet ?? 0)) return;
      p.quiet = this.time + EMOTE_GAP; this.out(null, { t: 'emote', id, v: m.v });
    } else if (m.t === 'skip' && this.phase === 'intro' && this.n === 1 && !this.paused && this.left > 1.5) {
      // Everyone here has to want to skip the entrances.
      p.skip = true; if (this.humans().every(q => q.skip || !q.on)) { this.left = 1.4; this.out(null, { t: 'skip' }); this.sendRoom(); }
    } else if (m.t === 'pause') { this.pause(p, !!m.v);
    } else if (host && m.t === 'restart' && this.busy) {
      this.toLobby(); for (const q of this.humans()) q.ready = true; this.handle(id, { t: 'start' });
    } else if (host && m.t === 'lobby' && this.phase !== 'lobby') this.toLobby();
  }

  toLobby() {
    this.phase = 'lobby'; this.g = null; this.paused = false; this.hold = null;
    for (const q of this.players.values()) { q.wins = 0; q.wants = false; }
    this.reap(); this.sendRoom();
  }

  nextRound() {
    this.reap(true);
    if (this.blocker()) return this.toLobby();
    this.n++;
    this.g = new Fight([...this.players.values()].map(p => ({ id: p.id, char: p.char, team: this.team(p) })), this.rng, { weapons: this.settings.weapons, practice: this.practice, slick: this.map === 'lake' });
    for (const p of this.players.values()) p.latch = 0;
    this.phase = 'intro'; this.left = this.practice ? 0.6 : this.n === 1 ? INTRO(this.g.fs) : GO; for (const p of this.players.values()) p.skip = false;
    this.sendRoom();
    this.out(null, this.roundMsg());
  }

  roundMsg() { return { t: 'round', n: this.n, map: this.map, k: Math.round(this.time * 1000), who: this.g.fs.map(f => [f.id, f.char, f.team]), s: this.g.snap(true) }; }
  catchUp(id) { if (this.g && this.phase !== 'lobby') this.out(id, this.roundMsg()); }

  endRound() {
    const w = this.g.winner;
    for (const p of this.players.values()) { const f = this.g.by[p.id], t = p.st ??= { dealt: 0, hits: 0, best: 0, parries: 0 }; if (f) { t.dealt += f.dealt; t.hits += f.hits; t.parries += f.parries; t.best = Math.max(t.best, f.best); } }
    const won = [...this.players.values()].filter(p => w !== null && this.team(p) === w);
    for (const p of won) p.wins++;
    this.winners = won.map(p => p.id);
    const all = [...this.players.values()].filter(p => this.g.by[p.id]); if (w !== null && all.length > 1 && all.every(p => !p.bot && !p.left && p.on)) this.tally?.(all.map(p => [this.g.by[p.id].char, this.team(p) === w]));
    // Nobody left to fight: whoever stayed has won the match.
    if (won.length && (won.some(p => p.wins >= this.settings.wins) || this.blocker())) { this.phase = 'final'; this.left = BACK; this.reap(); this.sendRoom(); } else this.nextRound();
  }

  // Practice: the sparring partner does one thing at a time, and nobody runs out of health.
  partner(g, id) {
    const f = g.by[id], foe = g.target(f), still = { x: 0, z: 0, b: 0, p: 0 };
    for (const q of g.fs) { if (q.hp < q.c.hp * 0.35 && q.st === 'idle') q.hp = q.c.hp; if (q.id !== id && this.full) q.meter = 100; }
    if (!foe || g.cine) return still;
    if (this.dummy === 'block') return { ...still, b: BTN.block };
    if (this.dummy === 'stand') return still;
    const dx = foe.x - f.x, dz = foe.z - f.z, d = Math.hypot(dx, dz) || 1;
    if (d > 1.05) return { x: dx / d, z: dz / d, b: 0, p: 0 };
    this.beat = (this.beat ?? 1) - DT;
    if (this.beat > 0) return still;
    this.beat = 1.7;
    return this.dummy === 'low' ? { ...still, b: BTN.down, p: BTN.heavy } : { ...still, p: BTN.light };
  }

  // Advance by exactly DT.
  tick() {
    if (this.paused) {
      // A friend came back while someone had stopped the fight alone: from here it's a shared pause.
      if (!this.hold && this.shared) { this.hold = { by: this.host, left: PAUSE, back: 0 }; this.sendRoom(); }
      const h = this.hold; if (!h) return;
      if (h.back) { if ((h.back -= DT) <= 0) { this.release(); this.sendRoom(); } } else if ((h.left -= DT) <= 0) { if (h.wait) for (const q of this.humans()) if (!q.on) this.takeOut(q); this.countIn(); this.sendRoom(); }
      return;
    }
    if (this.cool > 0 && (this.cool -= DT) <= 0) { const p = this.humans().find(q => q.wants && q.on && !q.left); for (const q of this.humans()) q.wants = false; if (p) { this.pause(p, true); if (this.paused) return; } }
    this.time += DT; this.ticks++;
    let gone = false;
    for (const p of this.humans()) if (!p.on && (p.gone += DT) >= GRACE && p.gone - DT < GRACE) gone = true;
    if (gone && !this.busy) { this.reap(); this.sendRoom(); }
    if (this.phase === 'intro') {
      if ((this.left -= DT) <= 0) { this.phase = 'play'; this.sendRoom(); }
    } else if (this.phase === 'final' && this.code) {
      // Online, everyone ends up back in their room without anyone having to do it.
      if ((this.left -= DT) <= 0) this.toLobby();
    } else if (this.phase === 'play') {
      const g = this.g, inputs = {}, skill = SKILL[this.settings.skill];
      for (const p of this.players.values()) {
        if (!g.alive(p.id)) continue;
        if (p.bot && this.practice) inputs[p.id] = this.partner(g, p.id);
        else if (p.bot) inputs[p.id] = think(g, p.id, skill, DT);
        else { inputs[p.id] = { ...p.in, p: p.latch }; p.latch = 0; }
      }
      g.step(DT, inputs);
      for (const p of this.players.values()) p.qa = (p.qa ?? 0) + 1;
      // News goes out at once. Online, each player also hears exactly how their own fighter is doing.
      if (this.ticks % this.snapEvery === 0 || g.ev.length || g.over) { if (this.code) for (const p of this.players.values()) if (!p.bot && p.on && g.by[p.id]) this.out(p.id, tell(g, g.by[p.id], p.q ?? 0, p.qa)); this.out(null, { t: 's', k: Math.round(this.time * 1000), s: g.snap() }); }
      if (g.over) this.endRound();
    }
  }

  sendRoom() {
    this.out(null, {
      t: 'room', code: this.code, phase: this.phase, host: this.host, settings: this.settings, n: this.n, left: this.left, paused: this.paused, hold: this.hold && { ...this.hold }, map: this.map, blocker: this.blocker(), gone: this.gone, shared: this.shared,
      players: [...this.players.values()].sort((a, b) => a.id - b.id).map(({ id, name, bot, on, wins, char, team, pauses, left, ready, st }) => ({ id, name, bot, on, wins, char, team, pauses, left: !!left, ready: !!ready, ...(this.phase === 'final' ? { st } : {}) })),
      ...(this.phase === 'final' ? { winners: this.winners } : {}),
    });
  }
}
