// One party: roster, settings, rounds and scoring. Has no idea about sockets, so the
// server runs it for online rooms and the browser runs it directly for CPU matches.
import { GAMES } from './games.js';

export const MAX = 8;
export const DT = 1 / 60;
const BOT_NAMES = ['Biscuit', 'Pogo', 'Noodle', 'Marbles', 'Pickle', 'Skipper', 'Domino', 'Crayon'];
const SKILL = { easy: 0.15, normal: 0.55, hard: 1 };
const INTRO = 3.5, SCORE = 4.5, GRACE = 25;
const IDLE = { x: 0, y: 0, a: false };

export const cleanName = n => String(n ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 14) || 'Player';

export class Room {
  // out(playerId | null, message): null means everyone.
  constructor({ code = '', out, rng = Math.random, snapEvery = 2, settings = {} }) {
    Object.assign(this, { code, out, rng, snapEvery });
    this.players = new Map();
    this.settings = { game: 'mix', rounds: 5, bots: 2, skill: 'normal', ...settings };
    this.phase = 'lobby';
    this.host = null;
    this.left = 0; // seconds left in a timed phase
    this.n = 0;
    this.ticks = 0;
    this.time = 0;
    this.syncBots();
  }

  humans() { return [...this.players.values()].filter(p => !p.bot); }
  get empty() { return !this.humans().some(p => p.on); }

  freeSlot() { for (let i = 0; i < MAX; i++) if (!this.players.has(i)) return i; return -1; }

  add(name, token) {
    let id = this.freeSlot(), score = 0;
    if (id < 0) {
      // Full of CPUs: the new person takes one over, score and all.
      const bot = [...this.players.values()].reverse().find(p => p.bot);
      if (!bot) return null;
      id = bot.id; score = bot.score;
    }
    this.players.set(id, { id, name: this.unique(cleanName(name), id), bot: false, on: true, gone: 0, score, token, in: { ...IDLE }, latch: false });
    if (this.host === null) this.host = id;
    if (this.phase === 'lobby') this.syncBots();
    this.sendRoom();
    this.catchUp(id);
    return id;
  }

  rejoin(token) {
    const p = this.humans().find(q => q.token === token);
    if (!p) return null;
    p.on = true; p.gone = 0;
    if (!this.players.get(this.host)?.on) this.host = p.id;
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

  // Dropped connections get a grace period; a CPU steers for them meanwhile.
  drop(id, forGood) {
    const p = this.players.get(id);
    if (!p || p.bot) return;
    p.on = false; p.in = { ...IDLE }; p.gone = forGood ? GRACE : 0;
    if (this.host === id) this.host = (this.humans().find(q => q.on) ?? { id: null }).id;
    this.reap();
    this.sendRoom();
  }

  reap() {
    if (this.phase === 'intro' || this.phase === 'play') return;
    for (const p of this.humans()) if (!p.on && p.gone >= GRACE) this.players.delete(p.id);
    if (this.phase === 'lobby') this.syncBots();
  }

  syncBots() {
    const want = Math.min(this.settings.bots, MAX - this.humans().length);
    let bots = [...this.players.values()].filter(p => p.bot);
    while (bots.length > want) this.players.delete(bots.pop().id);
    while (bots.length < want) {
      const id = this.freeSlot();
      const used = new Set([...this.players.values()].map(p => p.name));
      const p = { id, name: BOT_NAMES.find(n => !used.has(n)) ?? `CPU ${id}`, bot: true, on: true, score: 0 };
      this.players.set(id, p); bots.push(p);
    }
  }

  handle(id, m) {
    const p = this.players.get(id);
    if (!p || p.bot || !m) return;
    const host = id === this.host;
    if (m.t === 'in') {
      const x = Number(m.x), y = Number(m.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      p.in = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), a: !!m.a };
      if (m.a) p.latch = true; // so a tap shorter than a tick still counts
    } else if (m.t === 'emote') {
      if (!Number.isInteger(m.e) || m.e < 0 || m.e > 3 || this.time - (p.emoted ?? -9) < 0.7) return;
      p.emoted = this.time;
      this.out(null, { t: 'emote', id, e: m.e });
    } else if (host && m.t === 'set' && this.phase === 'lobby') {
      const s = this.settings;
      if (m.k === 'game' && (m.v === 'mix' || Object.hasOwn(GAMES, m.v))) s.game = m.v;
      if (m.k === 'rounds' && [3, 5, 9].includes(m.v)) s.rounds = m.v;
      if (m.k === 'bots' && Number.isInteger(m.v) && m.v >= 0 && m.v < MAX) s.bots = m.v;
      if (m.k === 'skill' && Object.hasOwn(SKILL, m.v)) s.skill = m.v;
      this.syncBots();
      this.sendRoom();
    } else if (host && m.t === 'kick' && this.phase === 'lobby') {
      const q = this.players.get(m.id);
      if (!q || q.bot || q.id === id) return;
      this.out(q.id, { t: 'kicked' });
      this.players.delete(q.id);
      this.syncBots();
      this.sendRoom();
    } else if (host && m.t === 'start' && (this.phase === 'lobby' || this.phase === 'final')) {
      if (this.phase === 'final') { this.phase = 'lobby'; this.reap(); }
      if (this.players.size < 2) return this.sendRoom();
      for (const q of this.players.values()) q.score = 0;
      this.n = 0;
      this.bag = [];
      this.nextRound();
    } else if (host && m.t === 'lobby' && this.phase === 'final') {
      this.toLobby();
    }
  }

  toLobby() {
    this.phase = 'lobby'; this.game = null;
    for (const q of this.players.values()) q.score = 0;
    this.reap();
    this.sendRoom();
  }

  pick() {
    if (this.settings.game !== 'mix') return this.settings.game;
    if (!this.bag.length) {
      this.bag = Object.keys(GAMES).sort(() => this.rng() - 0.5);
      // Never the same game twice in a row when the bag refills.
      if (this.bag.at(-1) === this.gid) this.bag.reverse();
    }
    return this.bag.pop();
  }

  nextRound() {
    this.reap();
    if (this.players.size < 2) return this.toLobby();
    this.n++;
    this.gid = this.pick();
    this.game = new GAMES[this.gid]([...this.players.keys()], this.rng);
    for (const p of this.players.values()) p.latch = false;
    this.phase = 'intro'; this.left = INTRO;
    this.sendRoom();
    this.out(null, this.roundMsg());
  }

  roundMsg() { return { t: 'round', game: this.gid, k: Math.round(this.time * 1000), full: this.game.full() }; }
  catchUp(id) { if (this.game && this.phase !== 'lobby') this.out(id, this.roundMsg()); }

  endRound() {
    const groups = this.game.result();
    let beaten = this.players.size;
    this.gains = {};
    groups.forEach((g, i) => {
      beaten -= g.length;
      for (const id of g) {
        const pts = beaten + (i === 0 && groups.length > 1 ? 1 : 0); // one per person beaten, plus one for the win
        this.gains[id] = pts;
        if (this.players.has(id)) this.players.get(id).score += pts;
      }
    });
    this.winners = groups.length > 1 ? groups[0] : [];
    this.phase = 'score'; this.left = SCORE;
    this.sendRoom();
  }

  // Advance by exactly DT.
  tick() {
    this.time += DT; this.ticks++;
    let gone = false;
    for (const p of this.humans()) if (!p.on && (p.gone += DT) >= GRACE && p.gone - DT < GRACE) gone = true;
    if (gone && this.phase === 'lobby') { this.reap(); this.sendRoom(); }

    if (this.phase === 'intro' || this.phase === 'score') {
      this.left -= DT;
      if (this.left > 0) return;
      if (this.phase === 'intro') { this.phase = 'play'; this.sendRoom(); }
      else if (this.n >= this.settings.rounds) { this.phase = 'final'; this.reap(); this.sendRoom(); }
      else this.nextRound();
    } else if (this.phase === 'play') {
      // Nobody wants to watch CPUs finish at normal speed.
      const watching = !this.humans().some(p => p.on && this.game.alive(p.id));
      for (let i = watching ? 3 : 1; i > 0 && !this.game.over; i--) this.stepGame();
      if (this.ticks % this.snapEvery === 0 || this.game.over) this.out(null, { t: 's', k: Math.round(this.time * 1000), s: this.game.snap() });
      if (this.game.over) this.endRound();
    }
  }

  stepGame() {
    const inputs = {}, skill = SKILL[this.settings.skill];
    for (const p of this.players.values()) {
      if (!this.game.alive(p.id) || !this.game.ps.some(q => q.id === p.id)) continue;
      if (p.bot || !p.on) inputs[p.id] = this.game.bot(p.id, p.bot ? skill : 0.4, DT);
      else { inputs[p.id] = { ...p.in, a: p.in.a || p.latch }; p.latch = false; }
    }
    this.game.step(DT, inputs);
  }

  sendRoom() {
    this.out(null, {
      t: 'room', code: this.code, phase: this.phase, host: this.host, settings: this.settings, n: this.n, left: this.left,
      players: [...this.players.values()].map(({ id, name, bot, on, score }) => ({ id, name, bot, on, score })),
      ...(this.phase === 'score' ? { gains: this.gains, winners: this.winners } : {}),
    });
  }
}
