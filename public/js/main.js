// Menus, controls, and the link between the screen and a room (online, or local against the CPU).
import { Room, DT, MAPS, EMOTES, EMOTE_GAP, BACK, WAIT } from '../shared/room.js';
import { CHARS, BTN, MOVES, WEAPONS, LOST, HEAVY } from '../shared/fight.js';
import { loadFighters, palette } from './fighter.js';
import { View } from './view.js';
import { turn, wide, high, spot, rect, ready as sideways } from './turn.js';
import { LINES } from './lines.js';
import { hush, unlock, sfx, announce, speak, setMusic, setMuted, isMuted, setMusicOff, musicOff } from './audio.js';

const $ = s => document.querySelector(s), ui = $('#ui'), hud = $('#hud'), callout = $('#callout');
const KEYS = Object.keys(CHARS);
let TOUCH = matchMedia('(pointer:coarse)').matches, menuOpen = false;
// Tiny DOM builder: text always goes in as text, so names can't inject markup.
function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) { if (v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'c') e.style.setProperty('--c', v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e;
}
const store = { get name() { return localStorage.getItem('ll-name') ?? ''; }, set name(v) { localStorage.setItem('ll-name', v); }, get char() { const c = localStorage.getItem('ll-char'); return CHARS[c] ? c : 'volt'; }, set char(v) { localStorage.setItem('ll-char', v); } };

// Inside the Android app the files come from the phone, so the app is told where the rooms are.
const NATIVE = location.hostname === 'appassets.androidplatform.net', SITE = NATIVE ? document.querySelector('meta[name=server]')?.content ?? '' : location.origin;
let view, screen = 'home', room = null, me = null, net = null, err = '', faces = Object.fromEntries(KEYS.map(k => [k, `faces/${k}.webp`])), link = null, lastPhase = '';
const invite = new URLSearchParams(location.search).get('room')?.toUpperCase().slice(0, 4) ?? '';

/* ---------- connection: both kinds expose send(msg) and close() ---------- */
// The place this player had in a room, kept for ten minutes, so closing the game by accident doesn't lose the match.
const kept = {
  get() { try { const l = JSON.parse(localStorage.getItem('ll-last')); return l && Date.now() - l.at < 600_000 ? l : null; } catch { return null; } },
  set(code, token) { localStorage.setItem('ll-last', JSON.stringify({ code, token, at: Date.now() })); }, clear() { localStorage.removeItem('ll-last'); back = null; },
};
let back = null;
function online(first) {
  if (!SITE) { goHome('Playing with friends isn’t switched on in this version yet. Fights against the CPU work without internet.'); return null; }
  let ws, closed = false, tries = 0, seat = null, heard = 0, soon = 0, slow = 0, lostAt = 0, keep = false, beats = 0;
  // Once a second we say hello and time the answer. No answer means bad internet: freeze, tell the player, and try a fresh connection.
  const lost = () => { if (closed || !seat) return; const old = ws; old.onclose = old.onmessage = old.onopen = null; /* the new connection takes the seat over; closing the old one first would count as leaving again */ setTimeout(() => { try { old.close(); } catch {} }, old.readyState === 1 ? 6000 : 0); retry(); };
  const retry = () => {
    if (seat) lostAt ||= performance.now(); if (navigator.onLine !== false) tries++; // being offline doesn't use up the tries
    if (tries > (seat ? 90 : 8)) { closed = keep = true; return goHome('Lost the connection to the server. Check your internet, then join again.'); }
    status(); freeze(true); clearTimeout(soon);
    soon = setTimeout(() => !closed && open(seat ? { t: 'join', code: seat.code, token: seat.token, name: store.name, char: store.char } : first), tries < 2 ? 0 : Math.min(3000, 350 * tries) + Math.random() * 300); // at once, then less and less often
  };
  // What's going on, and how long the others will wait.
  const status = () => {
    const s = Math.ceil(WAIT - (performance.now() - lostAt) / 1000), why = navigator.onLine === false ? 'You’re offline.' : 'Reconnecting…';
    flash(!seat ? why : screen !== 'fight' ? `${why} Your place is kept.` : s > 0 ? `${why} The fight waits ${s} s for you.` : `${why} You can fight again next round.`);
  };
  const freeze = on => { if (frozen === on) return; frozen = on; view.paused = on || !!room?.paused; };
  const beat = setInterval(() => {
    if (closed) return clearInterval(beat); const now = performance.now(); if (!seat || !heard) return; if (lostAt) status(); else if (++beats % 5 === 0) kept.set(seat.code, seat.token);
    if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'hb', k: Math.round(now) }));
    const quiet = now - heard; if (quiet > 7000) { heard = now; lost(); } else if (quiet > 2500 && screen === 'fight') { lostAt ||= now; status(); freeze(true); slow = 0; }
  }, 900);
  const net1 = () => { if (closed) return removeEventListener('online', net1); tries = 0; heard = performance.now(); lost(); }, net0 = () => { if (closed) return removeEventListener('offline', net0); if (seat) { lostAt ||= performance.now(); status(); freeze(true); } };
  addEventListener('online', net1); addEventListener('offline', net0);
  // Back from another app or a locked screen: phones often kill the connection without saying so. Ask at once instead of waiting to find out.
  const wake = () => {
    if (closed) { document.removeEventListener('visibilitychange', wake); return removeEventListener('pageshow', wake); } if (document.hidden || !seat) return;
    if (ws.readyState > 1) { tries = 0; return lost(); } if (ws.readyState !== 1 || performance.now() - heard < 2000) return;
    const was = heard; ws.send(JSON.stringify({ t: 'hb', k: Math.round(performance.now()) })); setTimeout(() => { if (!closed && heard === was) { tries = 0; lost(); } }, 1500);
  };
  document.addEventListener('visibilitychange', wake); addEventListener('pageshow', wake);
  const open = msg => {
    const mine = ws = new WebSocket(SITE.replace(/^http/, 'ws'));
    ws.onopen = () => ws.send(JSON.stringify(msg));
    ws.onmessage = e => {
      const m = JSON.parse(e.data); if (mine !== ws) return; heard = performance.now(); if (lostAt && m.t !== 'joined' && tries === 0) { lostAt = 0; flash(''); } /* it was only a hiccup */ if (frozen) { freeze(false); if (tries === 0) flash(''); }
      if (m.t === 'hb') { const ms = heard - m.k; if (view.ahead) view.ahead.rtt += (Math.min(0.6, ms / 1000) - view.ahead.rtt) * 0.3; slow = ms > 400 ? Math.min(5, slow + 1) : Math.max(0, slow - 1); if (slow >= 4) flash('Slow internet'); else if (slow === 0 && link === 'Slow internet' || link?.startsWith?.('Slow internet. ')) flash(''); return; }
      if (m.t === 'joined') { seat = m; api.lan = m.lan; tries = 0; me = m.id; sessionStorage.setItem('ll-seat', JSON.stringify({ code: m.code, token: m.token })); history.replaceState(null, '', `?room=${m.code}`); flash(''); kept.set(m.code, m.token); back = null; if (lostAt || first.token) { note('You’re back in.'); sfx('pick'); } lostAt = 0; }
      else if (m.t === 'err') { closed = true; sessionStorage.removeItem('ll-seat'); kept.clear(); goHome((seat || first.token) && /no room/.test(m.msg) ? 'That match is over and the room has closed. Make a new room to play again.' : m.msg); }
      else if (m.t === 'kicked') { closed = true; sessionStorage.removeItem('ll-seat'); kept.clear(); goHome('The host removed you from the room.'); }
      else receive(m);
    };
    ws.onclose = e => {
      if (closed) return;
      if (e.code === 4001) { closed = true; return goHome('This room is open in another tab.'); }
      retry();
    };
  };
  const api = { online: true, send: m => ws.readyState === 1 && ws.send(JSON.stringify(m)), tick() {}, close() { closed = true; frozen = false; clearInterval(beat); clearTimeout(soon); if (ws.readyState === 1) ws.send('{"t":"leave"}'); ws.close(); sessionStorage.removeItem('ll-seat'); if (!keep) kept.clear(); } };
  open(first); return api;
}
function local(practice = false) {
  const r = new Room({ snapEvery: 1, practice, out: (id, m) => { if (id === null || id === me) receive(structuredClone(m)); } });
  let acc = 0; me = 1;
  const s = JSON.parse(localStorage.getItem('ll-solo') ?? 'null'); if (s) for (const k in s) if (k in r.settings) r.settings[k] = s[k];
  r.settings.bots = Math.max(1, r.settings.bots); if (practice) Object.assign(r.settings, { bots: 1, mode: 'ffa', weapons: true });
  queueMicrotask(() => { me = r.add(store.name || 'You', 'me', store.char); receive({ t: 'refresh' }); if (practice) { lesson = 0; r.handle(me, { t: 'start' }); } });
  return { online: false, practice, room: r, send: m => { if (m.t === 'set' && m.k === 'bots' && !m.v) return; r.handle(me, m); if (!practice && (m.t === 'set' || m.t === 'kick')) localStorage.setItem('ll-solo', JSON.stringify(r.settings)); }, tick(dt) { acc = Math.min(acc + dt, 0.1); for (; acc >= DT; acc -= DT) r.tick(); }, close() {} };
}

function receive(m) {
  if (m.t === 'room') { const was = room?.phase; room = m; if (m.phase !== was) phase(m.phase, was); else if (screen === 'lobby') lobby(); else if (screen === 'final') again(); view.paused = frozen || !!m.paused; view.live = m.phase === 'play' && !m.paused; heldAt = performance.now(); if (m.paused !== wasPaused || m.paused) { if (wasPaused && !m.paused) menuOpen = false; if (m.paused !== wasPaused && screen === 'fight') { setMusic(m.paused ? 3 : 2); say(); clearTimeout(roundIntro.t); if (!m.paused && m.phase === 'intro' && m.n === 1) roundIntro.t = setTimeout(() => room?.phase === 'intro' && say('Round 1', 800), Math.max(0, m.left - 0.9) * 1000); } wasPaused = m.paused; if (screen === 'fight') pauseUi(); } buildHud(); }
  else if (m.t === 'note') { note(m.msg); if (/ joined| is ready/.test(m.msg)) sfx('pick'); else if (/ left | lost /.test(m.msg)) sfx('off'); if (m.no && screen === 'fight') pauseUi(); }
  else if (m.t === 'round') { newKills(m); view.me = me; view.unarmed = !room.settings.weapons; view.startRound(m, net.online ? 75 : 18); roundIntro(); }
  else if (m.t === 'y') view.hear(m);
  else if (m.t === 's') view.push(m.k, m.s);
  else if (m.t === 'emote') gotEmote(m);
  else if (m.t === 'skip') { view.endIntro(); clearTimeout(roundIntro.t); roundCall(1100); }
  else if (m.t === 'refresh') { if (screen === 'lobby') lobby(); }
}

let wasPaused = false, frozen = false, finalAt = 0, heldAt = 0;
// Wipes everything a match leaves behind, whatever moment it was left at: paused, mid-cutscene, knocked out.
function clearMatch() {
  menuOpen = wasPaused = false; stageMenu.on = false; clearTimeout(final.t); clearTimeout(roundIntro.t);
  closeEmotes(); for (const b of bubbles.values()) b.el.remove(); bubbles.clear();
  view.paused = false; view.panel = false; view.endOutro(); document.body.classList.remove('cine');
}
function phase(p, was) {
  if (p !== 'lobby') document.querySelector('dialog')?.close();
  clearMatch();
  if (p === 'lobby' || p === 'final') KILLS.n = 0;
  if (p === 'lobby') { screen = 'lobby'; setMusic(1); hud.hidden = true; say(); lobby(); }
  else if (p === 'intro' || p === 'play') { screen = 'fight'; ui.replaceChildren(); hud.hidden = false; setMusic(2, room.map); if (p === 'play' && was !== 'play') { view.endPoses(); say('Fight', 950); announce('fight'); sfx('bell'); sfx('boom'); } }
  else if (p === 'final') { screen = 'final'; setMusic(3); hud.hidden = true; final(); }
  touchUi();
}
// Tap or press anything to skip the entrances. Online, everybody has to.
function offerSkip() {
  const el = h('div', { id: 'skip' }, PHONE || TOUCH ? 'Tap to skip' : 'Press Enter to skip'), t0 = performance.now(); let on = true; document.body.append(el);
  const end = () => { if (!on) return; on = false; el.remove(); clearInterval(watch); removeEventListener('pointerdown', go); removeEventListener('keydown', key); };
  const go = e => { if (performance.now() - t0 < 500 || e?.target?.closest?.('button,dialog')) return; net?.send({ t: 'skip' }); el.textContent = 'Waiting for the others…'; if (!net?.online) end(); }, key = e => { if (e.code === 'Enter' || e.code === 'Space') go(); };
  const watch = setInterval(() => { if (!view.intro) end(); }, 100); addEventListener('pointerdown', go); addEventListener('keydown', key);
}
function roundIntro() {
  if (room.phase !== 'intro' || net.practice) return;
  if (room.n === 1 && room.left > 2) { view.startIntro(room.left); offerSkip(); clearTimeout(roundIntro.t); roundIntro.t = setTimeout(() => room.phase === 'intro' && roundCall(1250), (room.left - 1.55) * 1000); } else roundCall(1200);
}
// Tell the camera which part of the screen the room's panels leave open.
function gap() {
  const q = s => rect(document.querySelector(s)), a = q('.lobby .roster'), b = q('.lobby .rules'), c = q('.lobby .pick'), t = q('.lobby .bar'), edge = b?.width ? b.left : wide() - 14; if (!a || !c || edge - a.right < 60) { view.free = null; return; }
  const top = t.bottom - 8, low = c.top - (high() > 620 ? 44 : 0); view.free = { x: (a.right + edge) / 2 / wide(), w: (edge - a.right) / wide(), y: (top + low) / 2 / high(), h: Math.max(0.3, (low - top) / high()) };
}
addEventListener('resize', () => requestAnimationFrame(() => screen === 'lobby' && gap()));
// The fighters, in a strip you swipe or step through. It remembers where it was when the room redraws, then glides to the pick.
let slid = null;
function slider(now, pick) {
  const step = d => pick(KEYS[(KEYS.indexOf(now) + d + KEYS.length) % KEYS.length]);
  const strip = h('div.cards', { role: 'radiogroup', 'aria-label': 'Choose your fighter' }, KEYS.map(k => h('button', { c: CHARS[k].color, role: 'radio', 'data-k': k, 'aria-checked': String(k === now), onclick: () => pick(k) }, h('img', { src: faces[k], alt: '', draggable: 'false' }), h('b', {}, CHARS[k].name))));
  strip.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); strip.scrollLeft += e.deltaY; } }, { passive: false });
  strip.addEventListener('scroll', () => { if (strip.isConnected && slid && performance.now() > slid.till) slid.x = strip.scrollLeft; }, { passive: true });
  requestAnimationFrame(() => {
    const c = strip.querySelector('[aria-checked=true]'); if (!c || !strip.isConnected) return; const to = c.offsetLeft - (strip.clientWidth - c.offsetWidth) / 2, moved = slid?.k !== now;
    if (!slid) strip.scrollLeft = to; else { strip.scrollLeft = slid.x; if (moved) strip.scrollTo({ left: to, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
    if (!slid || moved) slid = { k: now, x: to, till: performance.now() + 600 }; // the lobby may redraw while it's still sliding
  });
  return h('div.slide', {}, tool('back', 'Previous fighter', () => step(-1)), strip, tool('next', 'Next fighter', () => step(1)));
}
// Everything still to play for: the next round decides it.
function roundCall(ms) {
  const w = room.settings.wins, close = w > 1 && new Set(room.players.filter(p => p.wins === w - 1).map(p => p.team)).size > 1; say(close ? 'Final round' : `Round ${room.n}`, ms); announce(close ? 'final' : `r${Math.min(5, room.n)}`); if (room.n === 1) sfx('horn'); setTimeout(() => sfx('dhol'), 350);
}

let sayT, noteT;
// Short news for everyone: who left, who is back, why a pause was refused.
function note(t) { let b = $('#note'); if (!b) { b = h('div', { id: 'note', role: 'status' }); document.body.append(b); } b.textContent = t; b.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => b.classList.remove('on'), 4200); }
function say(text, ms) { clearTimeout(sayT); callout.replaceChildren(...(text ? [h('p', {}, text)] : [])); if (ms) sayT = setTimeout(() => callout.replaceChildren(), ms); }
function perfect(id) {
  const p = room.players.find(q => q.id === id), my = room.players.find(q => q.id === me), ours = !!p && !!my && (id === me || room.settings.mode === 'teams' && p.team === my.team);
  say('Perfect', 1700); callout.firstChild.className = ours ? 'perfect' : 'perfect lost'; callout.firstChild.append(h('small', {}, ours ? 'No health lost' : `${p?.name ?? 'They'} lost no health`));
  announce('perfect', 0.12); sfx(ours ? 'perfect' : 'crushed');
}
function card(top, big, c, ms) { clearTimeout(sayT); if (ms) sayT = setTimeout(() => callout.replaceChildren(), ms); callout.replaceChildren(h('div.card', { c }, h('span', {}, top), h('p', {}, big))); }
function flash(t) { link = t; let b = $('#net'); if (!t) return b?.remove(); if (!b) { b = h('div', { id: 'net', role: 'status', style: 'position:fixed;top:0;left:50%;transform:translateX(-50%);background:#ff9a4d;color:#1b0d03;font-weight:700;padding:6px 18px;z-index:9' }); document.body.append(b); } b.textContent = t; }

const colorOf = p => palette(room.players.map(q => [q.id, q.char])).get(p.id);

/* ---------- menus ---------- */
const show = p => ui.replaceChildren(p);
const seg = (label, opts, val, set, dis) => h('div.seg', { role: 'radiogroup', 'aria-label': label }, opts.map(([v, t]) => h('button', { role: 'radio', 'aria-checked': String(v === val), disabled: dis, onclick: () => { sfx('tick'); set(v); } }, t)));

// Puts fighters on the roof behind a menu: one on the front page, everybody in a room.
// You picked them: they step into the light, show what they can do, and say so. Flicking past quickly, only the last one speaks.
function greet(id, char, f) {
  const x = view.vfx, at = f.root.position, chest = at.clone().setY(1.15); f.glow = 4; x.ring(at.clone().setY(0.03), f.color, 3.4, 0.7); x.ring(at.clone().setY(0.05), '#ffffff', 1.6, 0.35); x.burst(chest, f.color, 34, 5); x.light(chest, f.color, 70, 0.5); x.flashAt(chest, f.color, 1.5, 0.22); view.kick = 1.1;
  hush(); clearTimeout(greet.t); greet.t = setTimeout(() => {
    if (view.mode !== 'menu' || view.fighters.get(id) !== f || f.shown !== char) return; f.glow = 1.4; sfx({ volt: 'zap', ember: 'fire', shade: 'blink', titan: 'boom', frost: 'break', ronin: 'draw', reaver: 'clang', hex: 'blink', msa: 'lock', baba: 'gong', doll: 'musicbox' }[char] ?? 'charge');
    f.show(); if (char === 'hex' || char === 'doll') setTimeout(() => view.fighters.get(id) === f && view.mood(f, 'laugh', 0.9), 650); view.flair(id, 'hype'); speak(id, char, 's');
    bubbles.get(id)?.el.remove(); const el = h('div.bubble', { c: f.color }, LINES[char].s); el.style.visibility = 'hidden'; document.body.append(el); bubbles.set(id, { el, until: performance.now() + 2200 });
  }, 230);
}
function stageMenu(list, focus, line) {
  view.mode = 'menu'; view.endCine(); view.endIntro(); view.winId = null; view.koId = null; view.slow = 0; view.lineup = line;
  const fresh = !stageMenu.on; stageMenu.on = true;
  // Whoever isn't made yet joins the line a moment later, one by one, so the screen never freezes for them.
  const late = view.missing(list).filter(([id]) => id !== focus), turnOf = stageMenu.turn = {}, all = list; view.cast(list, late.map(l => l[0])); view.focus = focus;
  if (late.length) view.make(late[0][1], late[0][2]).then(() => { if (stageMenu.turn === turnOf && view.mode === 'menu') stageMenu(all, focus, line); }, () => {});
  const rest = list.filter(([id]) => id !== focus);
  for (const [id, char] of list) {
    // Up to three in a line; more than that stand like a team photo, the back row looking through the gaps.
    const f = view.fighters.get(id), i = rest.findIndex(r => r[0] === id), side = i % 2 ? -1 : 1, back = i > 1;
    if (!f) continue; if (back) f.root.position.set([0.55, -0.55, 1.65][i - 2], 0, -1.15); else f.root.position.set(i < 0 ? 0 : side * 1.05, 0, i < 0 ? 0.1 : -0.15); f.root.rotation.y = i < 0 ? -0.25 : back ? 0 : -side * 0.22;
    if (!fresh && f.shown === char) continue;
    f.reset(); f.shown = char; f.play('guard', { loop: true, fade: 0, at: (id * 0.37) % 1 }); f.fade = 1; f.glow = 1.4;
    view.vfx.ring(f.root.position, f.color, i < 0 ? 2.2 : 1.2, 0.6);
    if (id === focus && !fresh) greet(id, char, f);
  }
}

const ICON = { insta: '<defs><linearGradient id="ig1" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fd5"/><stop offset=".12" stop-color="#fd5"/><stop offset=".48" stop-color="#ff543e"/><stop offset="1" stop-color="#c837ab"/></linearGradient><radialGradient id="ig2" cx="-.05" cy="0" r=".95"><stop offset="0" stop-color="#3771c8"/><stop offset=".2" stop-color="#3771c8"/><stop offset="1" stop-color="#60f" stop-opacity="0"/></radialGradient></defs><rect width="24" height="24" rx="5.6" fill="url(#ig1)"/><rect width="24" height="24" rx="5.6" fill="url(#ig2)"/><g fill="none" stroke="#fff" stroke-width="1.75"><rect x="4.4" y="4.4" width="15.2" height="15.2" rx="4.5"/><circle cx="12" cy="12" r="3.6"/></g><circle cx="16.45" cy="7.55" r="1.05" fill="#fff"/>', linkedin: '<rect width="24" height="24" rx="3" fill="#0a66c2"/><path fill="#fff" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.128 2.062 2.062 0 0 1 0 4.128zm1.782 13.019H3.555V9h3.564v11.452z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  sound: '<path d="M4 9.5v5h3.5L12 19V5L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11"/>', mute: '<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', edit: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>', copy: '<path d="M9 9h10v11H9zM5 15V4h10"/>',
  come: '<circle cx="12" cy="12" r="9"/><path d="M7 8.500l3 1.500M17 8.500l-3 1.500M8.500 15.500c2 1 5 .5 7-1.500"/>', laugh: '<circle cx="12" cy="12" r="9"/><path d="M7 10l1.500-1.500L10 10M14 10l1.500-1.500L17 10M7.500 13h9a4.500 4.500 0 01-9 0z"/>',
  easy: '<circle cx="12" cy="12" r="9"/><path d="M4 9h16M6.500 9c0 4 4.500 4 5 0M12.500 9c.5 4 5 4 5 0M9 16h6"/>', nice: '<path d="M4 11h3.500v8H4zM7.500 11L11 4c2 0 2.500 1.500 2 5.500h6l-1.500 9.500h-10"/>',
  bow: '<path d="M7.500 4h9v5a4.500 4.500 0 01-9 0zM7.500 5.500H4c0 3 1.500 4.500 3.500 4.500M16.500 5.500H20c0 3-1.500 4.500-3.500 4.500M12 13.500V18M8 20h8"/>', hype: '<path d="M12 3c1 4 5.500 5.500 5.500 11a5.500 5.500 0 01-11 0c0-2 1-3 2-4.500 1 1.500 1.500 1.500 2 1.500C11 8 10.500 6 12 3z"/>',
  talk: '<path d="M4 5h16v11h-8l-4.500 4v-4H4zM8.500 10.500h.01M12 10.500h.01M15.500 10.500h.01"/>',
  grab: '<path d="M4 12a4 4 0 014-4h2M20 12a4 4 0 00-4-4h-2M4 12a4 4 0 004 4h2M20 12a4 4 0 01-4 4h-2M12 5v3M12 16v3M9.500 12h5"/>', hit: '<path d="M6 11V8.500a1.700 1.700 0 013.400 0V8a1.700 1.700 0 013.400 0v.5a1.700 1.700 0 013.400 0v1a1.500 1.500 0 013 0V14a6 6 0 01-6 6h-2c-3 0-5.200-2-5.200-5v-2.500a1.700 1.700 0 013.400 0h3.400"/>', kick: '<path d="M8 3.500h6v8.500l5.500 3.500c1 .7 1 1.500 1 3.500H8zM8 16h7"/>', block: '<path d="M12 3l7.500 2.500V12c0 4.500-3.500 7.500-7.500 9-4-1.500-7.500-4.500-7.500-9V5.500z"/>', power: '<path d="M13.500 2.500L5 13.500h6l-1 8 8.500-11.500H12.500z"/>', arm: '<path d="M19.500 3.500l-10 10M19.500 3.500l-.5 4-7.500 7.500M6.500 12l5.500 5.500M8.500 15.500L4 20"/>',
  gear: '<path d="M5 7h8M17 7h2M5 17h2M11 17h8"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const icon = n => { const s = h('span.ic', { 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24">${ICON[n]}</svg>`; return s; };
const tool = (n, label, onclick, props = {}) => h('button.tool', { 'aria-label': label, title: label, 'data-k': label, onclick, ...props }, icon(n));
const item = (label, hint, onclick, prime) => h(prime ? 'button.item.prime' : 'button.item', { onclick: () => { sfx('pick'); onclick(); } }, h('b', {}, label), hint ? h('small', {}, hint) : null);
const root = document.documentElement, canFull = () => !!(document.fullscreenEnabled ?? document.webkitFullscreenEnabled);
const goFull = root.requestFullscreen ?? root.webkitRequestFullscreen, inFull = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement);
const flipFull = () => inFull() ? (document.exitFullscreen ?? document.webkitExitFullscreen).call(document) : goFull.call(root);
const tools = () => h('div.tools', {},
  tool(isMuted() ? 'mute' : 'sound', 'Sound', e => { setMuted(!isMuted()); e.currentTarget.replaceChildren(icon(isMuted() ? 'mute' : 'sound')); e.currentTarget.setAttribute('aria-pressed', String(!isMuted())); }, { 'aria-pressed': String(!isMuted()) }),
  canFull() && !NATIVE ? tool('full', 'Full screen', flipFull) : null, tool('gear', 'Settings', settings));

/* ---------- windows on top of a menu ---------- */
function modal(title, cls, ...kids) {
  document.querySelector('dialog')?.close();
  const d = h('dialog', { class: cls, 'aria-label': title }, h('div.mhead', {}, h('h2', {}, title), tool('close', 'Close', () => d.close())), ...kids);
  d.addEventListener('close', () => d.remove()); d.addEventListener('pointerdown', e => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
// Clears everything the game keeps on this device. Asks twice.
function wipe() {
  let sure = false; return h('button', { onclick: e => { if (!sure) { sure = true; e.currentTarget.textContent = 'Tap again to erase'; return; } for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s)) if (k.startsWith('ll-')) s.removeItem(k); location.href = location.pathname; } }, 'Erase my data');
}
function settings() {
  const body = h('div.opt'), onoff = [[true, 'On'], [false, 'Off']];
  const draw = () => {
    const at = document.activeElement, key = at?.textContent, g = at?.parentElement?.getAttribute('aria-label');
    body.replaceChildren(h('span', {}, 'Sound'), seg('Sound', onoff, !isMuted(), v => { setMuted(!v); draw(); }), h('span', {}, 'Music'), seg('Music', onoff, !musicOff(), v => { setMusicOff(!v); draw(); }),
      h('span', {}, 'Emotes'), seg('Emotes', [[true, 'Everyone'], [false, 'Only mine']], !hushed(), v => { localStorage.setItem('ll-hush', v ? '0' : '1'); draw(); }),
      h('span', {}, 'Graphics'), seg('Graphics', [['auto', 'Auto'], ['0', 'Low'], ['1', 'Medium'], ['2', 'High'], ['3', 'Ultra']], localStorage.getItem('ll-quality') ?? 'auto', v => { view.setQuality(v).then(draw); draw(); }),
      ...(canFull() ? [h('span', {}, 'Full screen'), seg('Full screen', onoff, inFull(), async v => { if (v !== inFull()) try { await flipFull(); } catch {} draw(); })] : []));
    for (const b of body.querySelectorAll('button')) if (g && b.textContent === key && b.parentElement.getAttribute('aria-label') === g) b.focus();
  };
  draw();
  modal('Settings', 'modal', body, h('p.note', {}, `Auto tests this device and picks the best look that still runs smoothly${view.auto ? `. Right now: ${['Low', 'Medium', 'High', 'Ultra'][view.tier]}` : ''}.`), h('div.legal', {}, h('button', { onclick: () => window.legal('rules') }, 'Rules'), h('button', { onclick: () => window.legal('privacy') }, 'Privacy'), wipe()), maker()).addEventListener('close', () => { const t = ui.querySelector('.tools'); t?.replaceWith(tools()); });
}
// Asks for a name, then carries on.
function askName(then) {
  const i = h('input', { maxlength: 14, value: store.name, placeholder: 'Your name', autocomplete: 'nickname', 'aria-label': 'Your name' });
  const d = modal('Your name', 'modal', h('form', { onsubmit: e => { e.preventDefault(); const v = i.value.trim(); if (!v) return i.focus(); store.name = v; d.close(); then ? then() : home(); } }, h('p.note', {}, 'This is what your friends see above your fighter.'), i, h('button.go', {}, then ? 'Continue' : 'Save')));
  i.focus(); i.select();
}
const connect = msg => { err = ''; if (navigator.onLine === false) return note('You’re offline. Fight the CPU and Practice still work; playing friends needs a connection.'); const go = () => { const l = kept.get(); net = online({ ...msg, ...(l && msg.code === l.code ? { token: l.token } : {}), name: store.name, char: store.char }); }; store.name ? go() : askName(go); };
function askCode() {
  const i = h('input.code', { maxlength: 4, placeholder: 'ABCD', autocomplete: 'off', autocapitalize: 'characters', 'aria-label': 'Room code' }), bad = h('p.err', { role: 'alert' });
  const d = modal('Join a room', 'modal', h('form', { onsubmit: e => { e.preventDefault(); const c = i.value.trim().toUpperCase(); if (c.length !== 4) { bad.textContent = 'Room codes are 4 letters.'; return i.focus(); } d.close(); connect({ t: 'join', code: c }); } }, h('p.note', {}, 'Type the 4-letter code from your friend.'), i, bad, h('button.go', {}, 'Join')));
  i.focus();
}

const BLURB = { volt: 'Lunge straight through people in a streak of lightning.', ember: 'Throw a fireball that explodes on contact.', shade: 'Vanish and strike from behind.', titan: 'Smash the floor and launch everyone close by.', frost: 'Send ice spikes along the floor. They freeze whoever doesn’t jump.', ronin: 'Throw a flying cut that goes through everyone. Duck it.', reaver: 'Throw a hook on a chain and drag them to you. Duck or block it.', hex: 'Dead hands rise under the enemy and hold them. Turn back, dodge or jump.', msa: 'Send a drone that chases the enemy. Duck it, block it or dodge past it.', doll: 'Drop on all fours and scuttle at their ankles, under anything thrown high. Jump it or block it.', baba: 'Whirl round, drag everyone close by towards you, then throw them all back with one palm.' };
// Bars come from the real rules, so they can't drift from how a fighter plays.
const stat = (label, k, get) => { const all = KEYS.map(q => get(CHARS[q])), lo = Math.min(...all), hi = Math.max(...all), v = 0.35 + 0.65 * (get(CHARS[k]) - lo) / (hi - lo); return [h('span', {}, label), h('i', { style: `--v:${v.toFixed(2)}` })]; };
const about = k => { const c = CHARS[k], w = WEAPONS[k]; return h('div.about', { c: c.color }, h('h3', {}, c.name), h('p.style', {}, c.style), h('p', {}, h('b', {}, c.power), ` ${BLURB[k]}`), h('p.wpn', {}, h('b', {}, w.name), ` ${w.about}.`), h('p.wpn.hvy', {}, h('b', {}, 'Heavy attacks'), ` ${HEAVY[k].join(', ')}.`), h('div.stats', {}, stat('Speed', k, x => x.speed), stat('Damage', k, x => x.dmg), stat('Health', k, x => x.hp))); };
const step = d => { store.char = KEYS[(KEYS.indexOf(store.char) + d + KEYS.length) % KEYS.length]; sfx('pick'); redraw(() => home(home.code)); };
// Keep keyboard focus where it was after a redraw.
function redraw(fn) {
  const key = e => (e?.dataset?.k ?? e?.textContent) + '|' + (e?.parentElement?.getAttribute?.('aria-label') ?? ''), was = ui.contains(document.activeElement) ? key(document.activeElement) : null;
  fn(); if (was) for (const b of ui.querySelectorAll('button')) if (key(b) === was) { b.focus({ preventScroll: true }); break; }
}

/* ---------- emotes ---------- */
const EKEYS = Object.keys(EMOTES), bubbles = new Map(), hushed = () => localStorage.getItem('ll-hush') === '1';
let emoteAt = -9e9;
const canEmote = () => !!room && !room.paused && !document.querySelector('dialog') && !document.body.classList.contains('cine') && (screen === 'lobby' || (screen === 'final' && !!ui.querySelector('.end')) || (screen === 'fight' && room.phase === 'play' && !menuOpen));
function emote(v) {
  closeEmotes(); const now = performance.now(); if (!v || !canEmote() || now - emoteAt < EMOTE_GAP * 1000 + 60) return;
  emoteAt = now; net.send({ t: 'emote', v });
}
function gotEmote({ id, v }) {
  const p = room?.players.find(q => q.id === id); if (!p || !EMOTES[v] || (hushed() && id !== me)) return;
  if (screen === 'final' && !ui.querySelector('.end')) return;
  bubbles.get(id)?.el.remove(); if (document.querySelector('.panel')) return; const el = h('div.bubble', { c: colorOf(p), role: 'status', 'aria-label': `${p.name}: ${EMOTES[v]}` }, icon(v), EMOTES[v]); el.style.visibility = 'hidden'; document.body.append(el);
  bubbles.set(id, { el, until: performance.now() + 2300 }); if (v !== 'laugh' || !speak(id, p.char, 'l')) sfx(`em_${v}`);
  if (screen !== 'final') { view.fighters.get(id)?.emote(v); view.flair(id, v); }
}
// Words stay above the head of whoever said them, or beside their name on the results.
function emoteTick() {
  for (const [id, b] of bubbles) {
    if (performance.now() > b.until) { b.el.remove(); bubbles.delete(id); continue; }
    let p = null; const row = ui.querySelector(`.score [data-p="${id}"]`), f = view.fighters.get(id);
    if (row) { const r = rect(row); p = { x: r.left + r.width / 2, y: r.top + r.height / 2 + 22 }; }
    else if (f && !document.body.classList.contains('cine')) { const head = f.at('Head'); p = view.project(head.setY(head.y + 0.34)); if (p && H?.tags.has(id) && screen === 'fight') p.y -= 30; }
    b.el.style.visibility = p ? '' : 'hidden';
    if (p) { const w = b.w ??= b.el.offsetWidth / 2 + 8; b.el.style.transform = `translate(${Math.max(w, Math.min(wide() - w, p.x))}px,${Math.max(54, p.y)}px) translate(-50%,-100%)`; }
  }
  if ($('#emo') && !canEmote()) closeEmotes();
}
function closeEmotes() { $('#emo')?.remove(); for (const b of document.querySelectorAll('.emobtn')) b.setAttribute('aria-expanded', 'false'); }
function openEmotes(at) {
  if ($('#emo')) return closeEmotes(); if (!canEmote()) return;
  const box = h('div', { id: 'emo', role: 'group', 'aria-label': 'Emotes' }, EKEYS.map((k, i) => h('button', { onclick: () => emote(k) }, icon(k), h('span', {}, EMOTES[k]), TOUCH ? null : h('kbd', {}, String(i + 1)))));
  document.body.append(box); at.setAttribute('aria-expanded', 'true'); const r = rect(at), w = box.offsetWidth, t = box.offsetHeight, up = r.top > high() / 2;
  box.style.left = `${Math.max(10, Math.min(wide() - w - 10, r.left + r.width / 2 - w / 2))}px`; box.style.top = `${Math.max(8, Math.min(high() - t - 8, up ? r.top - t - 10 : r.bottom + 10))}px`;
}
const emoteBtn = cls => h(`button.emobtn.${cls}`, { 'aria-label': 'Emotes', title: 'Emotes', 'aria-expanded': 'false', 'data-k': 'emotes', onclick: e => openEmotes(e.currentTarget) }, icon('talk'), cls === 'wide' ? h('span', {}, 'Emotes') : null);
addEventListener('pointerdown', e => { if ($('#emo') && !e.target.closest('#emo,.emobtn')) closeEmotes(); }, true);
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code); if (n) emote(EKEYS[n[1] - 1]);
});

/* ---------- the installed app ---------- */
let ask = null, fresh = false; const APP = () => NATIVE || matchMedia('(display-mode:standalone)').matches || matchMedia('(display-mode:fullscreen)').matches && !document.fullscreenElement || navigator.standalone;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; if (screen === 'home' && view) redraw(() => home(home.code)); });
addEventListener('appinstalled', () => { ask = null; note('Installed. Open MSA Yodha from your apps.'); if (screen === 'home') redraw(() => home(home.code)); });
async function install() {
  if (ask) { const a = ask; ask = null; a.prompt(); await a.userChoice.catch(() => {}); return redraw(() => home(home.code)); }
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  modal('Install the app', 'modal', h('div', {}, h('p', {}, ios ? 'In Safari, tap Share, then Add to Home Screen.' : PHONE ? 'Open the browser menu (the three dots), then tap Install app or Add to Home screen.' : 'In Chrome or Edge, click the install icon at the right end of the address bar.'), h('p', {}, h('b', {}, 'No install option?'), ' Private and Incognito windows can’t install apps, and neither can the browser inside Instagram or WhatsApp. Open this page in a normal window.'), h('p', {}, 'It gets its own icon and fills the screen. Fights against the CPU and Practice work without internet.')));
}
// Keep a copy of the game on the device. A newer version swaps in the next time you're on the front page.
function keepOffline() {
  if (NATIVE || !('serviceWorker' in navigator) || navigator.webdriver && !new URLSearchParams(location.search).has('app')) return;
  let had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
    // A tab left open looks for a new version now and then, and whenever you come back to it. Never in the middle of a fight.
    const look = () => { if (screen === 'home' && !document.hidden) reg.update().catch(() => {}); }; setInterval(look, 60000); document.addEventListener('visibilitychange', look);
    // This visit's arenas and music are kept for next time; an installed game keeps everything.
    navigator.serviceWorker.ready.then(r => r.active?.postMessage(APP() ? { all: true } : { used: performance.getEntriesByType('resource').map(x => new URL(x.name)).filter(u => u.origin === location.origin).map(u => u.pathname) }));
  }).catch(() => {});
  addEventListener('appinstalled', () => navigator.serviceWorker.ready.then(r => r.active?.postMessage({ all: true })));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) { had = true; return; } fresh = true; if (screen === 'home' && !document.querySelector('dialog')) location.reload(); });
}

// The phone's back button, in the app. True means it did something here.
window.yodhaBack = () => { const d = document.querySelector('dialog'); if (d) { d.close(); return true; } if (screen === 'home') return false; if (screen === 'fight') pause(); else goHome(); return true; };
function goHome(msg = '') { if (fresh) return location.replace(location.pathname); net?.close(); net = null; room = null; me = null; err = msg; flash(''); screen = 'home'; clearMatch(); view.vfx.clear(); view.shots = []; view.whiteK = 0; view.frame1 = true; hud.hidden = true; document.querySelector('dialog')?.close(); say(); touchUi(); history.replaceState(null, '', location.pathname); setMusic(1); home(); }

// Who made the game, and where to find them.
const LINKS = [['insta', 'Instagram', 'https://www.instagram.com/msanodehub'], ['linkedin', 'LinkedIn', 'https://linkedin.com/in/mohamed-sadiq-ahmed-21bbb4421']];
const maker = () => h('p.maker', {}, h('span', {}, 'Created by ', h('b', {}, 'Mohamed Sadiq Ahmed')), ...LINKS.map(([k, t, href]) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${t} (opens in a new tab)`, title: t }, icon(k))));

// Everything about a fighter on one clean sheet. Small screens have no room for it anywhere else.
function openStats(k) {
  sfx('tick'); const box = h('div.fstats'), go = d => { k = KEYS[(KEYS.indexOf(k) + d + KEYS.length) % KEYS.length]; sfx('tick'); draw(); };
  const draw = () => { const c = CHARS[k], w = WEAPONS[k]; box.style.setProperty('--c', c.color); box.querySelector('.fbody')?.remove(); box.querySelector('.fname b').textContent = c.name; box.append(h('div.fbody', {},
    h('div.stats', {}, stat('Speed', k, x => x.speed), stat('Damage', k, x => x.dmg), stat('Health', k, x => x.hp)),
    h('dl', {}, ...[[c.power, BLURB[k]], [w.name, `${w.about}.`], ['Heavy attacks', `${HEAVY[k].join(', ')}.`]].flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])))); };
  box.append(h('div.fname', {}, tool('back', 'Previous fighter', () => go(-1)), h('b', { 'aria-live': 'polite' }), tool('next', 'Next fighter', () => go(1)))); draw();
  modal('Fighter stats', 'modal sheet stat', box);
}
const statBtn = () => h('button.alt.statbtn', { 'data-k': 'stats', onclick: () => openStats(store.char) }, 'Fighter stats');

/* ---------- who's here, and the stars ---------- */
const rnd = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''), HERE = (() => { try { let i = sessionStorage.getItem('ll-here'); if (!i) sessionStorage.setItem('ll-here', i = rnd()); return i; } catch { return rnd(); } })(); // one number per tab, so a refresh isn't a second person
let live = null, saidAt = 0;
async function api(url, o) { const r = await fetch(SITE + url, { cache: 'no-store', ...o }); if (!r.ok) throw new Error(String(r.status)); live = await r.json(); pulse(); }
// Says hello twice a minute while the game is on screen. No internet: the numbers simply go away.
async function hello() { if (document.hidden || !SITE) return; saidAt = performance.now(); try { await api(`/api/live?i=${HERE}`); } catch { live = null; pulse(); } }
setInterval(hello, 30000); addEventListener('visibilitychange', hello); addEventListener('online', hello); hello();
addEventListener('pagehide', () => { if (SITE) navigator.sendBeacon?.(`${SITE}/api/bye?i=${HERE}`); }); addEventListener('pageshow', e => { if (e.persisted) hello(); });
const many = (n, a, b) => `${n.toLocaleString('en')} ${n === 1 ? a : b}`, myStars = () => +(localStorage.getItem('ll-stars') ?? 0);
function pulse() {
  const box = ui.querySelector('.pulse'); if (!box) return; const at = document.activeElement?.closest('.pulse'), s = live?.stars; box.hidden = !live; if (!live) return;
  box.replaceChildren(h('span.on', {}, h('i'), many(live.on, 'online', 'online'), live.full ? h('small', {}, 'Rooms full') : null), !s ? null : h('button.rate', { class: 'rate' + (myStars() ? '' : ' ask'), 'aria-label': s?.n ? `Rated ${s.avg} out of 5 by ${many(s.n, 'player', 'players')}. Rate the game` : 'Rate the game', onclick: rateIt }, h('u', { 'aria-hidden': 'true' }, '★'), ...(s?.n ? [h('b', {}, s.avg.toFixed(1)), h('small', {}, `(${s.n.toLocaleString('en')})`)] : [h('b', {}, 'Rate')])) ?? ''); if (at) box.querySelector('button')?.focus();
}
function rateIt() {
  sfx('tick'); const row = h('div.stars', { role: 'group', 'aria-label': 'Your rating' }), total = h('p.total'), note = h('p.note', { role: 'status' }, 'This is a beta, a test version. Your stars help make it better.'); let busy = false;
  const draw = n => { [...row.children].forEach((b, i) => { b.classList.toggle('lit', i < n); b.setAttribute('aria-pressed', i + 1 === n); }); const s = live?.stars; total.textContent = s?.n ? `${s.avg.toFixed(1)} out of 5 from ${many(s.n, 'player', 'players')}` : 'No ratings yet. Be the first!'; };
  const give = async n => {
    if (busy) return; busy = true; draw(n); note.textContent = 'Saving…'; let id = localStorage.getItem('ll-rater'); if (!id) localStorage.setItem('ll-rater', id = rnd());
    try { await api('/api/rate', { method: 'POST', body: JSON.stringify({ id, stars: n }) }); localStorage.setItem('ll-stars', n); sfx('pick'); note.textContent = 'Thank you! You can change your stars any time.'; pulse(); }
    catch (e) { note.textContent = e.message === '429' ? 'Too many ratings from here. Try again later.' : 'That didn’t save. Check your internet and try again.'; }
    busy = false; draw(myStars());
  };
  for (let n = 1; n <= 5; n++) row.append(h('button', { 'aria-label': many(n, 'star', 'stars'), onclick: () => give(n) }, '★'));
  draw(myStars()); modal('Rate the game', 'modal ratebox', row, total, note);
}

function home(code = '') { DUEL.run = null;
  home.code = code; stageMenu([[0, store.char]], 0, false);
  show(h('div.home', {},
    h('header.bar', {}, h('button.tagbtn', { 'data-k': 'name', 'aria-label': 'Change your name', onclick: () => askName() }, h('small', {}, 'Playing as'), h('b', {}, store.name || 'Set your name'), icon('edit')), h('div.pulse', { hidden: true }), tools()),
    h('div.main', {}, h('h1.logo', {}, 'MSA ', h('br'), 'Yodha', h('sup', {}, 'Beta')), code ? h('p.lead', {}, `You’re invited to room ${code}.`) : null, err ? h('p.err', { role: 'alert' }, err) : null,
      h('nav.menu', { 'aria-label': 'Main menu' }, code ? item(`Join room ${code}`, 'Fight your friends', () => connect({ t: 'join', code }), true) : item('Fight the CPU', 'Up to five opponents', () => { err = ''; net = local(); }, true),
        item('Create a room', 'Get a code to share', () => connect({ t: 'create' })), code ? item('Fight the CPU', 'Play on your own', () => { err = ''; net = local(); }) : item('Join a room', 'Enter a friend’s code', askCode), item('Practice', 'Learn one move at a time', () => { err = ''; net = local(true); }), item('How to play', '', controls), item('Settings', '', settings), APP() ? null : item('Install the app', '', install)), maker()),
    h('div.showcase', {}, about(store.char), statBtn(), h('div.flip', {}, tool('back', 'Previous fighter', () => step(-1)), h('span', {}, `${KEYS.indexOf(store.char) + 1} / ${KEYS.length}`), tool('next', 'Next fighter', () => step(1)))))); pulse(); backItem(); wayBack(); if (performance.now() - saidAt > 8000) hello();
}

// Closed the game, or lost the internet for a long time? If the place is still there, the menu offers the way back first.
let backAt = -1e9;
async function wayBack() {
  const l = kept.get(); if (!l || !SITE || net || document.hidden || performance.now() - backAt < 4000) return; backAt = performance.now();
  try { const s = await (await fetch(`${SITE}/api/seat`, { method: 'POST', cache: 'no-store', body: JSON.stringify({ code: l.code, token: l.token }) })).json(); if (s.ok) back = { ...s, ...l, till: performance.now() + s.left * 1000 }; else if (s.ok === false) kept.clear(); } catch { return; /* no internet: look again later */ }
  backItem();
}
function backItem() {
  const nav = ui.querySelector('.home .menu'); if (!nav || net) return; let b = nav.querySelector('[data-k=rejoin]'); if (!back) return b?.remove();
  const s = Math.ceil((back.till - performance.now()) / 1000), hint = !back.busy ? `Room ${back.code}` : s > 0 ? `Waiting ${s} s for you` : 'You join the next round', name = back.busy ? 'Rejoin the match' : 'Back to your room';
  if (!b) { b = item('', ' ', () => { const l = kept.get(); if (l) connect({ t: 'join', code: l.code }); }, true); b.dataset.k = 'rejoin'; nav.prepend(b); }
  b.firstChild.textContent = name; b.lastChild.textContent = hint;
}
setInterval(() => { if (screen === 'home' && !net) { backItem(); wayBack(); } }, 1000);

/* ---------- pause ---------- */
function pause(on = !menuOpen) {
  if (screen !== 'fight' || !room) return;
  menuOpen = on; down.clear(); touchB = 0; stick.x = stick.y = 0; sendInput(true);
  net.send({ t: 'pause', v: on }); if (!net.online) setMusic(on ? 3 : 2);
  // Online the server decides, so the menu waits for its answer and never says paused while the fight goes on.
  if (!net.online || !on || room.paused) pauseUi();
}
function pauseUi() {
  const host = room.host === me, held = room.paused, k = room.hold, who = room.players.find(p => p.id === k?.by)?.name, mine = k?.by === me, left = room.players.find(p => p.id === me)?.pauses ?? 0;
  if ((!menuOpen && !held) || k?.back) { ui.replaceChildren(); touchUi(); return; }
  show(h('div.panel', { role: 'dialog', 'aria-label': 'Pause menu' }, h('h1.logo', {}, held ? 'Paused' : 'Menu'),
    !net.online ? null : h('p.lead', {}, !held ? 'The fight is still going, so be quick.' : !k ? 'You’re the only one here, so take as long as you like.' : k?.wait ? `${who} lost connection. If they aren’t back in time, they’re out of the match.` : mine ? 'You paused the fight for everyone.' : `${who} paused the fight for everyone.`),
    held && k ? h('p.hold', {}, k?.wait ? 'Waiting ' : 'Carries on in ', h('b', { id: 'hold' }, ''), mine ? ` · ${left ? `${left} pause${left > 1 ? 's' : ''} left this match` : 'that was your last pause this match'}` : '') : null,
    h('nav.menu', { 'aria-label': 'Pause menu' }, !held || !k || mine || host ? item(!held ? 'Back to the fight' : k?.wait ? `Carry on without ${who}` : 'Resume', '', () => pause(false), true) : null,
      host && !net.practice ? item('Restart match', '', () => { menuOpen = false; net.send({ t: 'restart' }); }) : null, host && !net.practice ? item(net.online ? 'Back to the room' : 'Change fighters', '', () => { menuOpen = false; net.send({ t: 'lobby' }); }) : null,
      item('How to play', '', controls), item('Settings', '', settings), item('Leave', '', () => goHome()))));
  $('#touch').hidden = true; ui.querySelector('.prime')?.focus({ preventScroll: true }); holdTick();
}
// Counts the pause down on every screen, then 3, 2, 1 back into the fight.
function holdTick() {
  const k = room?.hold; if (!k || screen !== 'fight') return; const t = (performance.now() - heldAt) / 1000;
  if (k.back) { const n = String(Math.max(1, Math.ceil(k.back - t))); if (holdTick.n !== n || !callout.textContent) { holdTick.n = n; say(n); sfx('tick'); } } else { const b = $('#hold'), s = `${Math.max(0, Math.ceil(k.left - t))} s`; if (b && b.textContent !== s) b.textContent = s; }
}
// Switching away or taking a call pauses for you, if you still have one.
document.addEventListener('visibilitychange', () => { if (document.hidden && net && !menuOpen && !room?.paused) pause(true); });

function controls() {
  const P = TOUCH ? 'Hit' : 'J', K = TOUCH ? 'Kick' : 'K', B = TOUCH ? 'Block' : 'Shift', D = TOUCH ? '↓' : 'S', L = TOUCH ? '←' : 'A', R = TOUCH ? '→' : 'D', U = TOUCH ? 'Flick ↑' : 'E', W = TOUCH ? '↑' : 'W';
  const row = (keys, name, d) => h('li', {}, h('div.caps', {}, keys.map(k => h('kbd', {}, k))), h('div', {}, h('b', {}, name), d ? h('p', {}, d) : null));
  const d = modal('How to play', 'modal wide', h('div.cols', {}, h('ul.keys', {}, h('h3', {}, 'Moving'),
    row([L, R], 'Back and forward', 'One on one you are always on the left. In a crowd, the ring under your feet shows which one is you.'), row([W, D], 'Step forward and back', 'Walk around your enemy, or out of the way of a straight attack.'), row(['3+'], 'In a group', 'A punch, kick, grab or ultimate hurts one enemy. Weapons, heavy attacks, spins, sweeps and shockwaves hurt every enemy they touch. Teammates are never hurt.'), row([U], 'Jump', 'Clears sweeps and shockwaves.'), TOUCH ? null : row(['C'], 'Crouch', 'High punches and kicks go over you.'), row([TOUCH ? 'Tap Block' : 'Space'], 'Dodge', 'Rolls the way you’re moving, or backwards. Nothing can hit you as you roll.'), row([TOUCH ? 'Hold Block' : B], 'Block', 'Block at the last moment to parry.'), row([TOUCH ? 'Grab' : 'I'], 'Grab and throw', 'Beats blocking. Works until your meter is full, then I is your ultimate and Shift with J still grabs.'.replace(...(TOUCH ? [/ Works.*/, ''] : ['', '']))), row([TOUCH ? 'Tap Block' : 'Space'], 'Escape a grab', 'Dodge the moment they catch you. Rolling, jumping or ducking stops them catching you at all.'), row([TOUCH ? 'Power' : 'L'], 'Power', 'Recharges in seconds.'), row([TOUCH ? '…' : '1–6'], 'Emotes', TOUCH ? 'Tap the speech bubble next to pause.' : 'Say something with a move. Stand still to do it.'), row([TOUCH ? 'Power' : 'I'], 'Ultimate', TOUCH ? 'When your meter is full, Power glows and becomes your ultimate.' : 'When your meter is full.'), row([TOUCH ? 'Weapon' : 'Q'], 'Weapon', `Takes it out or puts it away, for as long as you like. ${P} then swings it, and all the directions still work. If someone parries it, you lose it for 5 seconds.`)),
    h('ul.keys', {}, h('h3', {}, 'Attacks'), row([P, P, P], 'Combo', `${K} instead of the last hit is an uppercut.`), row([TOUCH ? 'Hold Hit' : 'Hold J'], 'Heavy punch', 'Slow but huge. Different for every fighter, and bigger with a weapon.'), row([TOUCH ? 'Hold Kick' : 'Hold K'], 'Heavy kick', 'Breaks through blocking faster.'), row([R, P], 'Step-in punch', 'Leads into a combo.'), row([L, P], 'Spinning backfist'), row([D, P], 'Body shot', `${P} again: rising uppercut.`), row([K], 'Snap kick'), row([R, K], 'Side kick', 'Longest reach. Shoves them away.'), row([L, K], 'Spinning head kick', 'Strongest kick. Goes over a crouch.'), row([D, K], 'Leg sweep', 'Knocks them down unless they jump.'), row([U, P], 'Diving punch'), row([U, K], 'Flying kick', `Hold ${D} for a ground slam.`))),
    h('button.go', { onclick: () => d.close() }, 'Got it'));
}

const copyText = async t => { try { await navigator.clipboard.writeText(t); return true; } catch { const i = h('input', { value: t }); document.body.append(i); i.select(); const ok = document.execCommand('copy'); i.remove(); return ok; } };
// Friends who still have a say in when the fight starts.
const calls = p => !!net?.online && !p.bot && p.on && !p.left && p.id !== room.host, notYet = () => room.players.filter(p => calls(p) && !p.ready);
const names = l => l.length > 2 ? `${l.length} players` : l.map(p => p.name).join(' and ');
function slot(p, s, host, solo) {
  const cpu = p.bot, who = [p.id === me && 'You', p.id === room.host && net.online && 'Host', cpu && 'CPU', !p.on && 'Reconnecting', calls(p) && (p.ready ? 'Ready' : 'Not ready')].filter(Boolean).join(', ') || 'Friend', next = KEYS[(KEYS.indexOf(p.char) + 1) % KEYS.length], own = p.id === me || (host && cpu);
  return h(p.id === me ? 'li.me' : 'li', { c: colorOf(p) }, h('img', { src: faces[p.char], alt: '' }), h('div.who', {}, h('b', {}, p.name), h('small', {}, who, h('i', {}, ` ${CHARS[p.char].name}`))),
    calls(p) ? h(p.ready ? 'span.rdy.on' : 'span.rdy', { 'aria-hidden': 'true' }, p.ready ? 'Ready' : 'Wait') : null,
    s.mode === 'teams' ? h(`button.team.t${p.team}`, { 'data-k': `team${p.id}`, disabled: !own, 'aria-label': `${p.name}, team ${'AB'[p.team]}${own ? ', switch team' : ''}`, onclick: () => net.send({ t: 'team', id: p.id, v: 1 - p.team }) }, 'AB'[p.team]) : null,
    host && cpu ? h('button.swap', { 'data-k': `swap${p.id}`, 'aria-label': `${p.name} plays ${CHARS[p.char].name}, change fighter`, title: 'Change fighter', onclick: () => { sfx('tick'); net.send({ t: 'char', id: p.id, v: next }); } }, CHARS[p.char].name) : h('span.plays', {}, CHARS[p.char].name),
    host && p.id !== me ? tool('close', `Remove ${p.name}`, () => net.send({ t: 'kick', id: p.id }), { disabled: solo && room.players.length < 3 }) : h('span.gap'));
}
const withEmotes = t => { t.prepend(emoteBtn('tool.hb')); return t; };
const readyBtn = p => h(p.ready ? 'button.go.set' : 'button.go', { 'data-k': 'go', 'aria-pressed': String(!!p.ready), onclick: () => { sfx(p.ready ? 'tick' : 'pick'); net.send({ t: 'ready', v: !p.ready }); } }, p.ready ? 'Ready ✓' : 'I’m ready');
function lobby() {
  const mine = room?.players.find(p => p.id === me); if (!mine) return;
  stageMenu(room.players.map(p => [p.id, p.char]), me, true);
  const s = room.settings, host = room.host === me, set = (k, v) => net.send({ t: 'set', k, v }), bots = room.players.filter(p => p.bot).length, free = 6 - room.players.length;
  const here = ['localhost', '127.0.0.1'].includes(location.hostname), base = here && net.lan ? `http://${net.lan}` : SITE, url = `${base}/?room=${room.code}`;
  const rule = (label, short, opts, val, on, off) => h('div.rule', {}, h('p', {}, h('span', {}, label), h('i', {}, short)), seg(label, opts, val, on, !host || off));
  const maps = [...Object.keys(MAPS), 'random'], flip = d => { sfx('pick'); set('map', maps[(maps.indexOf(s.map) + d + maps.length) % maps.length]); };
  const ruleSet = () => [
      h('div.map', { role: 'group', 'aria-label': 'Map' }, tool('back', 'Previous map', () => flip(-1)), h('div', {}, h('small', {}, 'Map'), h('b', {}, MAPS[s.map] ?? 'Random')), tool('next', 'Next map', () => flip(1))),
      rule('Mode', 'Mode', [['ffa', 'Free for all'], ['teams', 'Teams']], s.mode, v => set('mode', v)),
      rule('Rounds to win', 'Rounds', [[1, '1'], [2, '2'], [3, '3']], s.wins, v => set('wins', v)),
      rule('Weapons', 'Weapons', [[true, 'On'], [false, 'Off']], s.weapons, v => set('weapons', v)),
      rule('CPU level', 'CPU', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], s.skill, v => set('skill', v), !bots)];
  if (MAPS[s.map]) view.stage.use(s.map);
  const sheet = document.querySelector('dialog .rules'); if (sheet) { const was = document.activeElement?.ariaLabel ?? document.activeElement?.textContent; sheet.replaceChildren(...ruleSet()); [...sheet.querySelectorAll('button')].find(b => (b.ariaLabel ?? b.textContent) === was)?.focus(); }
  const openRules = () => { sfx('tick'); modal('Match rules', 'modal sheet', h('div.rules', {}, ruleSet()), h('button.go', { onclick: () => document.querySelector('dialog').close() }, 'Done')); };
  redraw(() => show(h('div.lobby', {},
    h('header.bar', {}, tool('back', 'Leave', () => goHome()), h('h2', {}, net.online ? 'Online room' : 'Fight the CPU'),
      net.online ? h('div.invite', {}, h('small', {}, 'Room code'), h('b', {}, room.code), h('button.alt', { onclick: async e => { const b = e.currentTarget; b.lastChild.textContent = await copyText(url) ? 'Link copied' : 'Copy failed'; setTimeout(() => { b.lastChild.textContent = 'Copy invite link'; }, 1800); } }, icon('copy'), h('span', {}, 'Copy invite link'))) : null, host ? h('button.alt.rulesbtn', { 'data-k': 'rules', onclick: openRules }, h('span', {}, 'Match rules')) : null, withEmotes(tools())),
    h('section.box.roster', { 'aria-label': 'Players' }, h('div.cap', {}, h('h3', {}, 'Players'), h('span', {}, `${room.players.length} of 6`)),
      h('ul', {}, [...room.players].sort((p, q) => (q.id === me) - (p.id === me)).map(p => slot(p, s, host, !net.online)), room.gone.slice(-free).map(q => h('li.free.left', {}, h('img', { src: faces[q.char], alt: '' }), h('div.who', {}, h('b', {}, q.name), h('small', {}, 'Left')))), Array.from({ length: Math.max(0, free - room.gone.length) }, (_, i) => h('li.free', {}, i === 0 && host ? h('button', { 'data-k': 'add', onclick: () => { sfx('tick'); set('bots', bots + 1); } }, icon('plus'), 'Add CPU') : h('span', {}, 'Open slot')))),
      net.online ? h('p.note', {}, here ? (net.lan ? 'The invite link works for friends on your Wi-Fi.' : 'The invite link only works on this computer.') : 'Friends can join with the link or the code.') : null),
    // Only the host sets the rules, so only the host sees them: a panel where there's room for one, a button on a phone.
    host ? h('section.box.rules', { 'aria-label': 'Match rules' }, h('div.cap', {}, h('h3', {}, 'Match rules')), ruleSet()) : null,
    h('div.say', {}, emoteBtn('wide')),

    h('footer.pick', {}, slider(mine.char, k => { sfx('pick'); store.char = k; net.send({ t: 'char', v: k }); }),
      about(mine.char),
      h('div.start', {}, statBtn(), host ? h('button.go', { 'data-k': 'go', disabled: !!room.blocker || !!notYet().length, onclick: () => { sfx('pick'); net.send({ t: 'start' }); } }, 'Start fight') : readyBtn(mine),
        h('p.note', { role: 'status' }, host ? room.blocker ?? (notYet().length ? `Waiting for ${names(notYet())} to be ready` : '') : !mine.ready ? 'Press it when you’re set' : notYet().length ? `Waiting for ${names(notYet())}` : `Waiting for ${room.players.find(p => p.id === room.host)?.name ?? 'the host'} to start`)))))); gap();
}
// Arrow keys move through any menu list.
addEventListener('keydown', e => {
  const list = [...ui.querySelectorAll('.menu .item')]; if (!list.length || e.target.tagName === 'INPUT' || document.querySelector('dialog')) return;
  const d = e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0, i = list.indexOf(document.activeElement);
  if (d) { e.preventDefault(); list[i < 0 ? 0 : (i + d + list.length) % list.length].focus(); sfx('tick'); }
  else if (screen === 'home' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) step(e.code === 'ArrowLeft' ? -1 : 1);
});

function final() {
  const w = room.players.filter(p => room.winners.includes(p.id)), won = room.winners.includes(me), host = room.host === me;
  finalAt = performance.now();
  // Closing scenes first, then the results. Any key, click or tap skips ahead.
  const loser = room.players.find(p => p.id === me && !won && view.fighters.has(me)) ?? room.players.find(p => !room.winners.includes(p.id) && view.fighters.has(p.id));
  ui.replaceChildren(); clearTimeout(final.t); setMusic(3);
  if (w[0] && loser && view.fighters.has(w[0].id)) {
    document.body.classList.add('cine'); const wait = view.outro(w[0].id, loser.id, won);
    const reveal = () => { clearTimeout(final.t); removeEventListener('pointerdown', skip); removeEventListener('keydown', skip); if (screen !== 'final') return; view.panel = true; document.body.classList.remove('cine'); callout.replaceChildren(); setMusic(1); results(w, won, host); };
    const skip = e => { e?.preventDefault(); /* or the same key press would also start a rematch */ view.skipOutro(); reveal(); };
    final.t = setTimeout(reveal, wait * 1000); setTimeout(() => { if (screen === 'final' && !ui.firstChild) { addEventListener('pointerdown', skip); addEventListener('keydown', skip); } }, 500);
  } else results(w, won, host);
}
function results(w, won, host) {
  announce(won ? 'win' : room.players.some(p => p.id === me) ? 'lose' : 'winner', 0.15);
  const all = [...room.players].sort((a, b) => room.winners.includes(b.id) - room.winners.includes(a.id) || b.wins - a.wins || (b.st?.dealt ?? 0) - (a.st?.dealt ?? 0));
  // One honour each at most, and only for something actually done.
  const honour = new Map(); for (const [k, t] of [['dealt', 'Most damage'], ['best', 'Longest combo'], ['parries', 'Best defence'], ['hits', 'Most hits']]) { const p = all.filter(q => !honour.has(q.id)).sort((a, b) => (b.st?.[k] ?? 0) - (a.st?.[k] ?? 0))[0]; if (p && p.st?.[k] > (k === 'best' ? 1 : 0) && all.every(q => (q.st?.[k] ?? 0) <= p.st[k])) honour.set(p.id, t); }
  const num = (n, t) => h('span', {}, h('b', {}, String(n)), t), max = Math.max(1, ...all.map(p => p.st?.dealt ?? 0));
  show(h(`div.panel.end${won ? '.won' : ''}`, {}, h('h1.logo', {}, won ? 'Victory' : 'Defeat'), h('p.lead', {}, won ? `You rule the ${MAPS[room.map].toLowerCase()}.` : `${w.map(p => p.name).join(' and ')} took it.`),
    h(`ul.score${all.length > 3 ? '.many' : ''}`, {}, all.map((p, i) => h(p.id === me ? 'li.me' : 'li', { 'data-p': String(p.id), style: `--c:${colorOf(p)};animation-delay:${0.15 + i * 0.09}s` }, h('img', { src: faces[p.char], alt: '' }),
      h('div.who', {}, h('b', {}, p.name), h('small', {}, p.left ? 'Left the match' : honour.get(p.id) ?? CHARS[p.char].name)),
      h('div.pips', { role: 'img', 'aria-label': `${p.wins} ${p.wins === 1 ? 'round' : 'rounds'} won` }, Array.from({ length: room.settings.wins }, (_, k) => h(k < p.wins ? 'i.on' : 'i'))),
      p.st ? h('div.nums', {}, num(Math.round(p.st.dealt), 'damage'), num(p.st.best, 'combo'), num(p.st.parries, p.st.parries === 1 ? 'parry' : 'parries')) : null, h('u', { style: `--v:${(p.st?.dealt ?? 0) / max}` })))),
    h('nav.menu', { 'aria-label': 'What next' }, h('div', { id: 'again' }), host ? item(net.online ? 'Back to the room' : 'Change fighters', '', () => net.send({ t: 'lobby' })) : null, item('Leave', '', () => goHome())),
    emoteBtn('wide'), net.online ? h('p.note', { id: 'back' }) : null));
  again(); ui.querySelector('.prime')?.focus({ preventScroll: true });
  // Everyone goes back to the same room by themselves; nobody has to rejoin.
  const upd = () => { const b = $('#back'); if (!b) return; b.textContent = `Everyone goes back to room ${room.code} in ${Math.max(0, Math.ceil(BACK - (performance.now() - finalAt) / 1000))}.`; setTimeout(upd, 250); }; upd();
}

// A rematch needs everybody too.
function again() {
  const box = $('#again'), mine = room?.players.find(p => p.id === me); if (!box || !mine) return; const wait = notYet(), host = room.host === me;
  box.replaceChildren(host ? h('button.item.prime', { 'data-k': 'again', disabled: !!wait.length, onclick: () => { sfx('pick'); net.send({ t: 'start' }); } }, h('b', {}, wait.length ? `Waiting for ${names(wait)}` : 'Fight again')) : h('button.item.prime', { 'data-k': 'again', 'aria-pressed': String(!!mine.ready), onclick: () => net.send({ t: 'ready', v: !mine.ready }) }, h('b', {}, mine.ready ? 'Ready ✓' : 'Ready for a rematch')));
}

/* ---------- fight HUD ---------- */
let H = null;
function buildHud() {
  if (!room || room.phase === 'lobby') return;
  const ps = [...room.players], my = ps.find(p => p.id === me), team = p => room.settings.mode === 'teams' ? p.team : p.id;
  const left = my ? ps.filter(p => team(p) === team(my)) : ps.slice(0, 1), rest = ps.filter(p => !left.includes(p));
  if (my) left.sort((a, b) => (b.id === me) - (a.id === me));
  if (ps.length > 3 && room.settings.mode === 'ffa') while (left.length < rest.length) left.push(rest.shift());
  H = { rows: new Map(), tags: new Map() };
  const side = (list, r) => h(`div.side${r ? '.r' : ''}`, {}, list.map(p => {
    const i = h('i'), u = h('u'), box = h('div', { c: colorOf(p) }, h('div.hp', {}, u, i), h('div.nm', { style: 'margin-top:6px' }, h('em', {}, CHARS[p.char].name), h('span', {}, p.name), h('div.pips', { role: 'img', 'aria-label': `${p.wins} of ${room.settings.wins} rounds won` }, Array.from({ length: room.settings.wins }, (_, k) => h(k < p.wins ? 'i.on' : 'i')))));
    H.rows.set(p.id, { i, u, box }); return box;
  }));
  H.clock = h('div.clock', { role: 'timer' }, '90'); H.combo = h('div.combo');
  const c = my ? CHARS[my.char] : null;
  if (c) { H.meter = h('i'); H.mt = h('div.mt', {}, H.meter); H.pw = h('span', {}, h('span.key', {}, 'L  '), c.power); H.ul = h('span', {}, h('span.key', {}, 'I  '), c.ult); if (room.settings.weapons) { H.wn = h('span', {}, h('span.key', {}, 'Q  '), WEAPONS[my.char].name); H.ws = h('b.ws', { role: 'status' }); H.wb = h('i'); } }
  hud.className = ps.length > 2 ? 'multi' : '';
  hud.replaceChildren(h('div.top', {}, side(left), H.clock, side(rest, true)), H.combo, c ? h('div.mine', { c: colorOf(my) }, H.wb ? h('div.wbox', {}, icon('arm'), h('div', {}, h('div.ab', {}, H.wn, H.ws), h('div.mt.wb', {}, H.wb))) : null, h('div.ab', {}, H.pw, H.ul), H.mt) : '', h('div.quit', {}, emoteBtn('pause'), h('button.pause', { 'aria-label': 'Pause', onclick: () => pause(true) }, h('i'), h('i'))));
  if (net.practice) lessonCard();
  if (ps.length > 2) for (const p of ps) { const t = h(p.id === me ? 'div.tag.me' : 'div.tag', { c: colorOf(p) }, p.id === me ? 'You' : p.name); hud.append(t); H.tags.set(p.id, t); }
}
/* ---------- practice: one move at a time ---------- */
let lesson = 0, doneAt = 0, watch = null;
const kicks = new Set(['h', 'fk', 'bk', 'dk', 'air']), mine = (e, f) => e[0] === 'hit' && e[5] === me && f(e[8], e[7]);
const k2 = (pc, touch) => TOUCH ? touch : pc;
// partner: what the other fighter does. ok: true when an event finishes the lesson. safe: get through one of their attacks in this state.
const LESSONS = [
  { t: 'Punch combo', d: () => `Get close and tap ${k2('J', 'Hit')} three times.`, ok: e => mine(e, (m, n) => n >= 3) },
  { t: 'Kick', d: () => `Press ${k2('K', 'Kick')}. Hold forward or back for different kicks.`, ok: e => mine(e, m => kicks.has(m)) },
  { t: 'Heavy attack', d: () => `Hold ${k2('J or K', 'Hit or Kick')} down. Your fighter winds up and lands a big one.`, ok: e => mine(e, m => !!MOVES[m]?.hv) },
  { t: 'Side kick', d: () => `Hold forward and press ${k2('K', 'Kick')}. It reaches furthest.`, ok: e => mine(e, m => m === 'fk') },
  { t: 'Block', partner: 'high', d: () => `Hold ${k2('Shift', 'Block')} while they punch.`, ok: e => (e[0] === 'block' || e[0] === 'parry') && e[4] === me },
  { get t() { return k2('Duck', 'Dodge'); }, partner: 'high', get safe() { return k2('duck', 'dodge'); }, d: () => k2('Hold C so the punch goes over your head.', 'Tap Block quickly to roll out of the way. Holding it blocks.') },
  { t: 'Jump', partner: 'low', safe: 'jump', d: () => `They sweep your legs. ${k2('Press E', 'Flick the stick up')} to jump over it.` },
  { t: 'Grab and throw', partner: 'block', d: () => `They are blocking. Get close and press ${k2('I', 'Grab')} to pick them up and throw them down.`, ok: e => mine(e, m => !!MOVES[m]?.grab) },
  { t: 'Power', d: c => `Press ${k2('L', 'Power')} for ${CHARS[c].power}.`, ok: (e, c) => mine(e, m => m === c) },
  { t: 'Take out your weapon', d: c => `Press ${k2('Q', 'Weapon')} for your ${WEAPONS[c].name.toLowerCase()}. Press it again to put it away.`, ok: e => e[0] === 'draw' && e[1] === me && e[2] },
  { t: 'Weapon combo', d: () => `With the weapon out, tap ${k2('J', 'Hit')} three times.`, ok: e => mine(e, (m, n) => MOVES[m]?.w && n >= 3) },
  { t: 'Overhead strike', d: () => `Weapon out, hold back and press ${k2('J', 'Hit')}.`, ok: (e, c) => mine(e, m => m === c + 'b') },
  { t: 'Ultimate', full: true, d: c => `Your meter is full. Get close and press ${k2('I', 'the glowing button')} for ${CHARS[c].ult}.`, ok: e => e[0] === 'cineEnd' },
];
function lessonCard() {
  const L = LESSONS[lesson], r = net.room, c = store.char; r.dummy = L?.partner ?? 'stand'; r.full = !!L?.full;
  hud.querySelector('.lesson')?.remove();
  hud.append(h('div.lesson', { role: 'status' }, L ? [h('small', {}, `${lesson + 1} of ${LESSONS.length}`), h('b', {}, doneAt ? 'Good' : L.t), h('p', {}, L.d(c)), h('button', { onclick: () => next() }, 'Skip')] : [h('b', {}, 'You know it all'), h('p', {}, 'Keep practising, or go and fight.'), h('button', { onclick: () => { goHome(); net = local(); } }, 'Fight the CPU')]));
}
function next() { doneAt = 0; watch = null; lesson++; sfx('pick'); lessonCard(); }
function pass() { if (doneAt || !LESSONS[lesson]) return; doneAt = performance.now(); sfx('parry'); lessonCard(); hud.querySelector('.lesson')?.classList.add('done'); }
function lessonEvent(e) {
  const L = LESSONS[lesson]; if (!L || doneAt) return;
  if (L.ok?.(e, store.char)) return pass();
  if (!L.safe) return;
  if (e[0] === 'swing' && e[1] !== me) watch = { at: performance.now() + 420, ok: false };
  if (e[0] === 'hit' && e[6] === me) watch = null;
}
function lessonTick(row) {
  if (doneAt && performance.now() - doneAt > 1100) return next();
  if (!watch) return; if (row.st === LESSONS[lesson]?.safe) watch.ok = true;
  if (performance.now() > watch.at) { const ok = watch.ok; watch = null; if (ok) pass(); }
}
let comboT = 0, lineT = 0;
function updateHud() {
  if (hud.hidden || !H || !view.snap) return;
  H.clock.textContent = view.snap.left;
  for (const [id, r] of H.rows) { const o = view.rows.get(id); if (!o) continue; const t = `scaleX(${Math.max(0, o.hp)})`; if (r.v !== t) { r.v = t; r.i.style.transform = r.u.style.transform = t; r.box.classList.toggle('out', o.st === 'ko'); } }
  const m = view.rows.get(me);
  if (net?.practice && m) lessonTick(m);
  if (m && H.wb) { H.wb.style.transform = `scaleX(${m.en / 100})`; const left = Math.max(1, Math.ceil((1 - m.en / 100) * LOST)), key = m.arm === 2 ? left : m.arm ? 'in' : 'ok'; if (H.wk !== key) { if (typeof H.wk === 'number' && key === 'ok') { sfx('draw'); H.box.classList.add('back'); setTimeout(() => H.box?.classList.remove('back'), 700); } H.wk = key; H.box = H.wb.closest('.wbox'); H.ws.textContent = m.arm === 2 ? `Back in ${left}s` : m.arm ? 'In hand' : 'Ready'; H.box.classList.toggle('drawn', m.arm === 1); H.box.classList.toggle('lost', m.arm === 2); if (T.arm) { T.arm.classList.toggle('hot', m.arm === 1); T.arm.classList.toggle('lost', m.arm === 2); T.arm.lastChild.textContent = m.arm === 2 ? `${left}s` : 'Weapon'; } } T.arm?.style.setProperty('--cd', m.arm === 2 ? 1 - m.en / 100 : 0); }
  if (m && H.meter) { H.meter.style.transform = `scaleX(${m.meter / 100})`; H.mt.classList.toggle('full', m.meter >= 100); if (H.uk !== m.meter >= 100) { H.uk = m.meter >= 100; H.ul.lastChild.textContent = H.uk ? CHARS[room.players.find(p => p.id === me)?.char]?.ult ?? 'Ultimate' : 'Grab'; } H.pw.classList.toggle('off', m.cd > 0); if (T.power) { const u = m.meter >= 100; if (T.power.u !== u) { T.power.u = u; T.power.classList.toggle('hot', u); T.power.lastChild.textContent = u ? 'Ultimate' : 'Power'; } T.power.style.setProperty('--cd', u ? 0 : m.cd); } }
  for (const [id, t] of H.tags) { const f = view.fighters.get(id), o = view.rows.get(id), p = f && o?.st !== 'ko' && !view.intro && view.edge(f.at('Head').setY(f.at('Head').y + 0.38)); t.classList.toggle('far', !!p?.off); if (p) p.y = Math.max(p.y, H.low ??= rect(hud.querySelector('.top')).bottom + 24); t.classList.toggle('foe', id === view.foeId && view.alive().length > 2); t.style.display = p ? '' : 'none'; if (p) t.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`; }
  if (comboT && performance.now() > comboT) { comboT = 0; H.combo.classList.remove('on'); }
}

// With three or more fighting, knock-outs are called like kills: the first of the match, then every extra one by the same fighter in a round.
const KILLS = { n: 0, by: new Map(), blood: false }, STREAK = { 2: ['Double kill', 'k2'], 3: ['Triple kill', 'k3'], 4: ['Monster kill', 'k4'], 5: ['Godlike', 'k5'] };
// One on one has its own calls. down: how far behind each has been this round. run: rounds won in a row, kept from one match to the next.
const DUEL = { down: new Map(), run: null, soft: 0, t: 0 };
function duelHit([, , , , , by, who, combo, , , counter]) {
  const a = view.rows.get(by), b = view.rows.get(who), two = view.fighters.size === 2; if (!a || !b) return; if (two) DUEL.down.set(who, Math.max(DUEL.down.get(who) ?? 0, a.hp - b.hp));
  if (net?.practice || !two && by !== me && who !== me) return; const now = performance.now(), key = combo === 6 ? 'combo' : counter ? 'counter' : null; if (!key || now - DUEL.soft < 7000) return;
  if (announce(key, 0.05, true)) DUEL.soft = now;
}
function duelKo([, who, by]) {
  if (view.fighters.size !== 2 || net?.practice || by === who) return; const r = DUEL.run = { id: by, n: DUEL.run?.id === by ? DUEL.run.n + 1 : 1 }, back = (DUEL.down.get(by) ?? 0) >= 0.35 && view.rows.get(by)?.hp <= 0.4;
  const [text, key] = back ? ['Comeback', 'comeback'] : r.n > 2 ? ['Unstoppable', 'unstop'] : r.n === 2 ? ['Dominating', 'dominate'] : []; if (!key) return; const n = room.n;
  clearTimeout(DUEL.t); DUEL.t = setTimeout(() => { if (screen !== 'fight' || room?.n !== n) return; card(room.players.find(p => p.id === by)?.name ?? '', text, view.fighters.get(by)?.color ?? '#fff', 1700); announce(key); sfx('boom'); }, 1500);
}
function newKills(m) { if (m.n === KILLS.n) return; DUEL.down.clear(); /* only back from a lost connection */ KILLS.n = m.n; KILLS.by.clear(); if (m.n === 1) KILLS.blood = false; }
function killCall([, who, by]) {
  if (view.fighters.size < 3 || net?.practice || by === who || !view.fighters.has(by)) return false;
  const n = (KILLS.by.get(by) ?? 0) + 1, first = !KILLS.blood; KILLS.by.set(by, n); KILLS.blood = true; const [text, key] = STREAK[Math.min(5, n)] ?? (first ? ['First blood', 'blood'] : []); if (!key) return false;
  card(room.players.find(p => p.id === by)?.name ?? '', text, view.fighters.get(by).color, 1900); announce(key, 0.12); sfx('boom', 0.1); return true;
}
function hooks() {
  view.ui = {
    line: (text, c, ms, wait = 0) => { const el = $('#line'); clearTimeout(lineT); if (!text) return el.replaceChildren(); lineT = setTimeout(() => { el.replaceChildren(h('p', { c }, text)); lineT = setTimeout(() => el.replaceChildren(), ms); }, wait); },
    white: k => { $('#white').style.opacity = k < 0.01 ? 0 : Math.min(0.9, k); },
    cine: (id, k) => { document.body.classList.toggle('cine', id !== null); if (id !== null) card(room.players.find(p => p.id === id)?.name ?? '', CHARS[k].ult, view.fighters.get(id).color, 1500); else callout.replaceChildren(); },
    name: id => { const p = room?.players.find(q => q.id === id); document.body.classList.toggle('cine', !!p); if (p) card(p.name, CHARS[p.char].name, colorOf(p)); else callout.replaceChildren(); },
    outro: (id, kind) => { const p = room.players.find(q => q.id === id); if (p) card(kind === 'win' ? 'Winner' : 'Defeated', p.name, view.fighters.get(id).color, 1900); },
    event: e => {
      if (net?.practice) lessonEvent(e);
      if (e[0] === 'disarm' && H && (e[1] === me || view.fighters.size === 2)) { H.combo.replaceChildren(h('small', {}, e[1] === me ? 'Weapon lost' : 'Disarmed')); H.combo.classList.add('on'); comboT = performance.now() + 1300; return; }
      if (e[0] === 'hit' && e[5] === me && e[10] && H) { H.combo.replaceChildren(h('small', {}, 'Counter')); H.combo.classList.add('on'); comboT = performance.now() + 900; return; }
      if (e[0] === 'hit' && e[5] === me && e[7] > 1 && H) { H.combo.replaceChildren(String(e[7]), h('small', {}, 'hits')); H.combo.classList.add('on'); comboT = performance.now() + 1100; }
      if (e[0] === 'parry' && e[4] === me && H) { H.combo.replaceChildren(h('small', {}, 'Parry')); H.combo.classList.add('on'); comboT = performance.now() + 900; }
      if (e[0] === 'perfect') { const n = room.n; setTimeout(() => { if (screen === 'fight' && room?.n === n) perfect(e[1]); }, 1250); }
      if (e[0] === 'time') { say('Time', 1400); announce('time'); }
      if (e[0] === 'grab' && e[4] === me && H) say(TOUCH ? 'Tap Block!' : 'Space!', 420);
      if (e[0] === 'escape' && (e[3] === me || e[4] === me) && H) { H.combo.replaceChildren(h('small', {}, e[3] === me ? 'Escaped' : 'They got out')); H.combo.classList.add('on'); comboT = performance.now() + 900; }
      if (e[0] === 'hit') duelHit(e);
      if (e[0] === 'ko' && !killCall(e)) { if (view.alive().length <= 2) { say('K.O.', 1700); announce('ko', 0.12); duelKo(e); } }
      if (e[0] === 'perfect') clearTimeout(DUEL.t);
    },
  };
}

/* ---------- controls ---------- */
const down = new Set(), T = {}, stick = { x: 0, y: 0, id: null };
const MAP = { KeyJ: BTN.light, KeyK: BTN.heavy, KeyL: BTN.power, KeyI: BTN.ult, KeyQ: BTN.arm, KeyC: BTN.down, KeyE: BTN.up, Space: BTN.jump, ShiftLeft: BTN.block, ShiftRight: BTN.block, KeyU: BTN.block };
let touchB = 0, sent = '', sentAt = 0;
addEventListener('keydown', e => { unlock(); if (e.target.tagName === 'INPUT' || screen !== 'fight' || document.querySelector('dialog')) return; if ($('#emo') && e.code === 'Escape') return closeEmotes(); if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); return pause(); } if (menuOpen || room?.paused) return; if (TOUCH && MAP[e.code]) { TOUCH = false; touchUi(); } if (MAP[e.code] || /^(Arrow|Key[WASD]$)/.test(e.code)) { e.preventDefault(); if (document.activeElement !== document.body) document.activeElement.blur(); down.add(e.code); sendInput(true); } });
addEventListener('keyup', e => { if (down.delete(e.code)) sendInput(true); });
addEventListener('blur', () => { down.clear(); sendInput(true); });
for (const n of ['pointerdown', 'touchend', 'click']) addEventListener(n, unlock);
// Touchscreen laptops and tablets: show the on-screen buttons the first time a finger is used.
addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !TOUCH) { TOUCH = true; touchUi(); } }, true);
function gamepad() {
  const g = navigator.getGamepads?.().find(Boolean); if (!g) return null;
  const on = i => g.buttons[i]?.pressed; let x = g.axes[0] ?? 0, y = g.axes[1] ?? 0; if (Math.hypot(x, y) < 0.25) x = y = 0; x += (on(15) ? 1 : 0) - (on(14) ? 1 : 0); y -= on(12) ? 1 : 0;
  return { x, y, start: !!on(9), b: (on(2) ? BTN.light : 0) | (on(3) ? BTN.heavy : 0) | (on(1) ? BTN.power : 0) | (on(5) ? BTN.ult : 0) | (on(7) ? BTN.arm : 0) | (on(4) ? BTN.block : 0) | (on(6) ? BTN.jump : 0) | (on(0) ? BTN.up : 0) | (on(13) ? BTN.down : 0) };
}
// A power that hasn't recharged says so, instead of nothing happening.
function notReady(el, btn = T.power) { sfx('tick'); for (const e of [el, btn]) if (e) { e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); } }
function sendInput(now) {
  if (!net || screen !== 'fight') return;
  const k = (...c) => c.some(x => down.has(x)) ? 1 : 0, g = gamepad();
  let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x + (g?.x ?? 0), y = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + stick.y + (g?.y ?? 0), b = touchB | (g?.b ?? 0);
  for (const c of down) b |= MAP[c] ?? 0;
  if (g?.start && !sendInput.start) pause(); sendInput.start = g?.start;
  // One on one, moving down the screen aims attacks low.
  if (view.mode === 'fight' && view.alive().length === 2 && y > 0.5 && y > Math.abs(x) * 0.8) b |= BTN.low;
  if (menuOpen) { x = y = b = 0; }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  // Screen directions become world directions. One on one, right always means towards the enemy and left means
  // away, even while the camera is still swinging round after someone changes sides.
  const a = (view.rows.get(me)?.st !== 'ko' ? view.wantYaw() : null) ?? view.camYaw ?? 0, wx = Math.cos(a) * x + Math.sin(a) * y, wz = -Math.sin(a) * x + Math.cos(a) * y;
  const m = { t: 'in', x: Math.round(wx * 100) / 100, z: Math.round(wz * 100) / 100, b }, key = JSON.stringify(m), t = performance.now();
  // Online the same news goes again now and then, so this screen and the server stay in step.
  if (key === sent && !(view.ahead && view.live && t - sentAt > 400)) return;
  if (!now && t - sentAt < 33 && b === sendInput.b) return;
  const fresh = b & ~(sendInput.b ?? 0); sent = key; sentAt = t; sendInput.b = b; if (view.ahead) m.q = view.ahead.press(m.x, m.z, b); net.send(m);
  // Your own fighter moves on the press itself; the rules confirm it a moment later.
  if (fresh && room?.phase === 'play' && !menuOpen) { view.press(b, fresh, wx, wz); const r = view.rows.get(me); if (r && ((fresh & BTN.power && r.cd > 0) || false)) notReady(H?.pw); if (r?.arm === 2 && fresh & BTN.arm) notReady(H?.ws, T.arm); }
}
function touchUi() {
  const on = TOUCH && screen === 'fight' && !menuOpen && !room?.paused, box = $('#touch'); box.hidden = !on; view.pads = TOUCH; document.body.classList.toggle('known', !net?.practice && +(localStorage.getItem('ll-hints') ?? 0) > 3); if (T.arm) T.arm.hidden = !room?.settings.weapons; document.body.classList.toggle('touch', on);
  if (!on || box.firstChild) return;
  const nub = h('i'), ring = h('div.stick', {}, nub), zone = h('div.zone', {}, ring); ring.style.bottom = '80px'; let cx, cy, calm = 0, up = false;
  const pulse = bit => { touchB |= bit; sendInput(true); setTimeout(() => { touchB &= ~bit; sendInput(true); }, 90); };
  const mv = e => {
    const p = spot(e); let x = (p.x - cx) / 52, y = (p.y - cy) / 52; const l = Math.hypot(x, y), t = performance.now(); if (l > 1) { x /= l; y /= l; }
    // A quick flick upwards jumps; pushing up slowly just walks.
    if (l < 0.35) { calm = t; up = false; } else if (!up && y < -0.75 && l > 0.85) { up = true; if (t - calm < 150) pulse(BTN.up); }
    stick.x = l < 0.2 ? 0 : x; stick.y = l < 0.2 ? 0 : y; nub.style.transform = `translate(${x * 40}px,${y * 40}px)`;
  };
  zone.addEventListener('pointerdown', e => { stick.id = e.pointerId; zone.setPointerCapture(e.pointerId); const r = rect(zone); ({ x: cx, y: cy } = spot(e)); ring.style.cssText = `left:${cx - r.left}px;top:${cy - r.top}px;bottom:auto`; mv(e); });
  zone.addEventListener('pointermove', e => e.pointerId === stick.id && mv(e));
  for (const n of ['pointerup', 'pointercancel']) zone.addEventListener(n, () => { stick.x = stick.y = 0; nub.style.transform = ''; });
  // Four buttons and a small one. bits: what it holds down. tap: what a quick tap does as well.
  const btn = (k, t, bits, tap) => {
    const b = T[k] = h(`button.${k}`, { 'aria-label': t }, icon(k), h('span', {}, t)); let bit = 0, at = 0;
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); at = performance.now(); touchB |= bit = bits(); b.classList.add('on'); sendInput(true); });
    b.addEventListener('pointerup', () => { if (tap && performance.now() - at < 180) pulse(tap); });
    for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { touchB &= ~bit; b.classList.remove('on'); sendInput(true); }); return b;
  };
  const full = () => (view.rows.get(me)?.meter ?? 0) >= 100;
  box.append(zone, h('div.pads', {}, btn('hit', 'Hit', () => BTN.light), btn('kick', 'Kick', () => BTN.heavy), btn('power', 'Power', () => full() ? BTN.ult : BTN.power), btn('block', 'Block', () => BTN.block, BTN.jump), btn('grab', 'Grab', () => BTN.block | BTN.light), btn('arm', 'Weapon', () => BTN.arm)));
  T.arm.hidden = !room?.settings.weapons;
  // The two things a button can't show, for the first few fights.
  const seen = +(localStorage.getItem('ll-hints') ?? 0); if (seen < 4 && !net?.practice) localStorage.setItem('ll-hints', seen + 1); if (seen < 3 && !net?.practice) { const hint = h('div.hints', {}, h('p', {}, h('b', {}, 'Drag'), ' to move', h('br'), h('b', {}, 'Flick up'), ' to jump'), h('p', {}, h('b', {}, 'Hold Hit or Kick'), h('br'), 'for a heavy attack'), h('p', {}, h('b', {}, 'Hold Block'), ' to block', h('br'), h('b', {}, 'Tap Block'), ' to dodge')); box.append(hint); setTimeout(() => hint.remove(), 11000); }
}

/* ---------- start ---------- */
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const ms = now - last; last = now;
  if (!view.paused) net?.tick(ms / 1000); sendInput(false);
  view.frame(ms / 1000); view.watch(ms); updateHud(); holdTick(); emoteTick();
}
// Phones and tablets play in landscape, filling the screen. One tap does it all: full screen, then the screen turned by the browser,
// or by us where the browser can't (see turn.js). Turning the phone by hand works at any moment too.
const PHONE = matchMedia('(pointer:coarse)').matches && (matchMedia('(hover:none)').matches || /Android|iP(hone|ad|od)/.test(navigator.userAgent)), UPRIGHT = matchMedia('(orientation:portrait)');
const isFull = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement) || matchMedia('(display-mode:fullscreen)').matches || matchMedia('(display-mode:standalone)').matches || navigator.standalone;
let entered = false, entering = false, noFull = !goFull || NATIVE;
// Some browsers never answer these requests, so nothing may wait for them for long. True if it worked in time.
const within = (ms, ask) => Promise.race([(async () => ask())().then(() => true, () => false), new Promise(r => setTimeout(r, ms, false))]);
const typing = () => document.activeElement?.tagName === 'INPUT'; // the keyboard changes the page's shape; the phone hasn't moved
const level = () => { if (PHONE && entered && !entering && !typing()) turn(UPRIGHT.matches); };
function gate() {
  if (!PHONE || !entered || entering) return; level();
  const el = $('#gate'), need = !noFull && !isFull();
  if (need && el.hidden && screen === 'fight' && !menuOpen) pause(true);
  if (need) document.querySelector('dialog')?.close(); // dialogs sit above everything, even this
  el.hidden = !need; $('#ui').inert = need;
}
async function enter() {
  if (entering) return; entered = entering = true; unlock(); $('#gate').hidden = true; $('#ui').inert = false;
  try {
    // A browser that won't fill the screen is asked once, and never holds up the game.
    if (!noFull && !isFull()) { await within(1200, () => goFull.call(root, { navigationUI: 'hide' })); if (!isFull()) noFull = true; }
    if (UPRIGHT.matches && await within(900, () => globalThis.screen.orientation.lock('landscape'))) for (let i = 0; i < 6 && UPRIGHT.matches; i++) await new Promise(r => setTimeout(r, 60));
  } finally { entering = false; }
  gate();
}
$('#gate').addEventListener('click', enter);
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => setTimeout(gate, 60));
UPRIGHT.addEventListener('change', () => setTimeout(gate, 60)); addEventListener('focusout', () => setTimeout(level, 400));

async function boot() {
  if (PHONE) sideways().catch(() => {});
  const bar = $('#load .meter b'), pct = $('#load em'), doing = $('#load p'), tip = $('#load q'), to = (k, t) => { bar.style.transform = `scaleX(${k})`; pct.textContent = `${Math.round(k * 100)}`; if (t) doing.textContent = t; };
  const tips = PHONE ? ['Block at the last moment to parry. It opens them up.', 'Tap Block to roll away. Hold it to block.', 'Flick the stick up to jump.', 'Grab beats blocking. Caught? Tap Block fast to slip out.', 'Weapons stay out for as long as you like.'] : ['Press Shift at the last moment to parry. It opens them up.', 'Space rolls you out of trouble.', 'Hold C and high punches go over your head.', 'I grabs and throws. It beats blocking. Caught? Hit Space fast to slip out.', 'Q takes your weapon out, for as long as you like.'];
  let ti = Math.random() * tips.length | 0; const turn = () => { tip.textContent = tips[ti++ % tips.length]; }; turn(); const tt = setInterval(turn, 3500);
  try {
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('webgl');
    // While someone reads the first screen, only download. Building the fighters behind it would make every tap and scroll stick.
    if (!$('#welcome').hidden) { (async () => { for (const n of ['male.glb', 'female.glb', 'hair.glb', 'moves.bin']) await (await fetch(`models/${n}`)).arrayBuffer(); })().catch(() => {}); await window.welcome; }
    await Promise.all([loadFighters(k => to(k * 0.7)), document.fonts.load('italic 800 40px "Barlow Condensed"')]);
    const paint = () => new Promise(r => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 120); });
    to(0.74, 'Lighting the arena'); await paint(); view = new View($('#c')); to(0.84, 'Warming up'); await paint(); await view.warm(store.char); to(0.97); hooks();
    $('#c').addEventListener('webglcontextlost', e => { e.preventDefault(); flash('Graphics stopped. Reloading…'); setTimeout(() => location.reload(), 1200); });
  } catch (e) {
    console.error(e); clearInterval(tt); tip.remove(); pct.remove(); $('#load p').textContent = e.message === 'webgl' ? 'Your browser can’t run 3D graphics. Try a recent Chrome, Edge or Firefox, with hardware acceleration switched on.' : 'The game couldn’t load. Check your connection, then refresh the page.'; $('#load .meter').remove(); return;
  }
  const seat = JSON.parse(sessionStorage.getItem('ll-seat') ?? 'null');
  setMusic(1); unlock(); home(invite);
  if (seat && seat.code === invite) net = online({ t: 'join', ...seat, name: store.name, char: store.char });
  view.frame(0.016); to(1); doing.textContent = 'Ready'; clearInterval(tt);
  if (PHONE) { const L = $('#load'); L.classList.add('ready'); doing.textContent = 'Tap to start'; await new Promise(r => L.addEventListener('click', r, { once: true })); sfx('pick'); enter(); }
  $('#load').classList.add('done'); setTimeout(() => $('#load').remove(), 900); requestAnimationFrame(loop);
  // An installed game on a computer gets the other arenas ready while nobody is fighting, so changing map is instant. Everyone else fetches only the one they need.
  if (!PHONE && APP()) (async () => { for (const k of Object.keys(MAPS)) { await new Promise(r => setTimeout(r, 900)); while (screen === 'fight') await new Promise(r => setTimeout(r, 1000)); await view.stage.load(k).catch(() => {}); } })();
  view.rest(() => screen === 'fight'); setTimeout(keepOffline, 2500);
  window.game = { get view() { return view; }, get room() { return room; }, get net() { return net; }, get me() { return me; } };
}
boot();
