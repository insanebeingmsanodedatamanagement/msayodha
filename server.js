import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room, DT } from './shared/room.js';
import { ratings } from './ratings.js';
import { fighters } from './fighters.js';

const lanIp = () => {
  const all = Object.entries(os.networkInterfaces()).filter(([n]) => !/vEthernet|VirtualBox|VMware|WSL|Loopback|Tailscale/i.test(n)).flatMap(([, a]) => a).filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'));
  return (all.find(a => a.address.startsWith('192.168.')) ?? all[0])?.address;
};
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.hdr': 'application/octet-stream', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const MOUNTS = { '/shared/': 'shared', '/lib/three/': 'node_modules/three/build', '/lib/addons/': 'node_modules/three/examples/jsm', '/lib/post/': 'node_modules/postprocessing/build', '/': 'public' };
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so codes never spell anything
const MAX_ROOMS = 500, EMPTY_MS = 600_000, MAX_CLIENTS = 3000, IDLE_MS = 120_000;
// How many people may be in online rooms at once. Small free servers need a low number; everyone else can still fight the CPU.
const maxPlayers = () => Math.max(2, Number(process.env.MAX_PLAYERS) || (process.env.RENDER ? 16 : 1000));
// How much one address may do. A family or a classroom behind one router stays well under these.
const PER_IP = { sockets: 40, create: 15, miss: 15, asks: 1500 }, MINUTE = 60_000;
// Behind a hosting company's proxy every visitor seems to come from the proxy. IP_HEADER names the header that carries the real address.
const IP_HEADER = (process.env.IP_HEADER ?? '').toLowerCase();
// Other pages that may connect, such as the Android app's own: comma-separated origins.
const ORIGINS = new Set(['https://appassets.androidplatform.net', ...(process.env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean)]);
const loopback = a => /^(::1|(::ffff:)?127\.)/.test(a ?? '');

// The page may only run its own files: nothing injected, nothing from another site, and no other site may frame it.
let inline = '';
async function safety(req) {
  inline ||= [...(await readFile(path.join(ROOT, 'public/index.html'), 'utf8')).matchAll(/<script type="importmap">([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
  const host = /^[\w.\-[\]:]{1,120}$/.test(req.headers.host ?? '') ? req.headers.host : '', tls = req.headers['x-forwarded-proto'] === 'https';
  return {
    'content-security-policy': `default-src 'self'; script-src 'self' ${inline} 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' blob: data: ${host ? `${tls ? 'wss' : 'ws'}://${host}` : ''}; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=()',
    ...(tls ? { 'strict-transport-security': 'max-age=31536000' } : {}),
  };
}

const gzipAsync = promisify(gzip), brotliAsync = promisify(brotliCompress), zipped = new Map();
// Level 5 takes no longer than gzip and comes out about an eighth smaller.
const squeeze = { gzip: b => gzipAsync(b), br: b => brotliAsync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }) };
// A file's tag comes from what's in it, not its date: hosts give every file a new date with each update, and everyone would download the whole game again.
const tags = new Map();
async function tagOf(file) { const { mtimeMs, size } = await stat(file), k = `${mtimeMs},${size}`, had = tags.get(file); if (had?.k === k) return had.tag; const tag = createHash('sha1').update(await readFile(file)).digest('hex').slice(0, 14); tags.set(file, { k, tag }); return tag; }
// The rest is kept on the device once it has been used, or all at once when the game is installed.
const LATER = /^\/(maps|art|icons)\/|^\/sound\/(?!hits|voices)/;

// Everything the installed app needs, with a tag per file: our own files, plus only the library files they really import.
let listed = null, listedAt = 0;
export const appFiles = () => { const now = Date.now(); if (!listed || now - listedAt > 3000) { listedAt = now; listed = listFiles(); listed.catch(() => { listed = null; }); } return listed; };
export const fileFor = url => { const m = Object.keys(MOUNTS).find(k => url.startsWith(k)); return path.join(ROOT, MOUNTS[m], url.slice(m.length)); };
async function listFiles() {
  const out = new Map(), at = fileFor;
  const add = async url => {
    if (out.has(url)) return; const file = at(url); out.set(url, await tagOf(file)); if (!url.endsWith('.js')) return;
    for (const [, a, b] of (await readFile(file, 'utf8')).matchAll(/(?:from|import)\s*\(?\s*(?:'([^'\n]+)'|"([^"\n]+)")/g)) {
      const s = a ?? b, to = s === 'three' ? '/lib/three/three.module.js' : s === 'postprocessing' ? '/lib/post/index.js' : s.startsWith('three/addons/') ? '/lib/addons/' + s.slice(13) : /^\.{1,2}\//.test(s) ? new URL(s, 'http://x' + url).pathname : null;
      if (to) await add(to).catch(() => out.delete(to));
    }
  };
  const walk = async (dir, url) => { for (const e of await readdir(dir, { withFileTypes: true })) if (e.isDirectory()) await walk(path.join(dir, e.name), url + e.name + '/'); else if (TYPES[path.extname(e.name)] && !['sw.js', 'index.html'].includes(e.name) && !url.startsWith('/shots/')) await add(url + e.name); };
  await add('/index.html'); await walk(path.join(ROOT, 'public'), '/');
  out.set('/', out.get('/index.html')); out.delete('/index.html');
  return [...out];
}

async function serve(req, res) {
  try {
    for (const [k, v] of Object.entries(await safety(req))) res.setHeader(k, v);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/health') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }).end('ok'); return; }
    if (p === '/') p = '/index.html';
    if (p === '/sw.js') {
      const files = (await appFiles()).map(([u, t]) => LATER.test(u) ? [u, t, 1] : [u, t]), js = (await readFile(path.join(ROOT, 'public/sw.js'), 'utf8')).replace('__VERSION__', createHash('sha1').update(JSON.stringify(files)).digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(files));
      res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-cache' }); res.end(req.method === 'HEAD' ? undefined : js); return;
    }
    const mount = Object.keys(MOUNTS).find(m => p.startsWith(m)) ?? '/';
    const base = path.join(ROOT, MOUNTS[mount]);
    const file = path.join(base, p.slice(mount.length));
    const type = TYPES[path.extname(file)];
    if (!file.startsWith(base + path.sep) || !type) throw 0;
    const etag = `"${await tagOf(file)}"`;
    const head = { 'content-type': type, 'cache-control': 'no-cache', etag, vary: 'accept-encoding' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, head).end(); return; }
    // Compress once and keep it: the 3D library and models shrink a lot.
    const takes = req.headers['accept-encoding'] ?? '', how = /\bbr\b/.test(takes) ? 'br' : /\bgzip\b/.test(takes) ? 'gzip' : null; let body = null;
    // Phones ask for music in pieces and won't play it otherwise.
    if (type === 'audio/mpeg') {
      const all = await readFile(file), m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? ''); head['accept-ranges'] = 'bytes'; head['cache-control'] = 'public, max-age=86400';
      if (!m || (!m[1] && !m[2])) { res.writeHead(200, { ...head, 'content-length': all.length }); res.end(req.method === 'HEAD' ? undefined : all); return; }
      const from = m[1] ? +m[1] : Math.max(0, all.length - m[2]), to = m[1] && m[2] ? Math.min(+m[2], all.length - 1) : all.length - 1;
      if (from > to) { res.writeHead(416, { 'content-range': `bytes */${all.length}` }).end(); return; }
      res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${all.length}`, 'content-length': to - from + 1 }); res.end(req.method === 'HEAD' ? undefined : all.subarray(from, to + 1)); return;
    }
    if (how && (!type.startsWith('image/') || type === 'image/svg+xml')) { const k = file + etag + how; body = zipped.get(k); if (!body) { zipped.set(k, body = readFile(file).then(squeeze[how])); body.catch(() => zipped.delete(k)); } head['content-encoding'] = how; }
    body = await (body ?? readFile(file));
    res.writeHead(200, head);
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    if (res.headersSent) { res.destroy(); return; }
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
}

export function start(port = 0, { ratingsFile = path.join(ROOT, 'data/ratings.json'), fightersFile = path.join(ROOT, 'data/fighters.json') } = {}) {
  const votes = ratings({ file: ratingsFile }), book2 = fighters({ file: fightersFile });
  const rooms = new Map(); // code -> { room, socks: Map<playerId, ws>, emptyAt }
  const server = http.createServer({ requestTimeout: 30_000, headersTimeout: 10_000, maxHeaderSize: 8192 }, (req, res) => busy(req) ? res.writeHead(429, { 'content-type': 'text/plain', 'retry-after': '60' }).end('Too many requests. Wait a minute.') : req.url.startsWith('/api/') ? api(req, res).catch(() => { if (res.headersSent) res.destroy(); else res.writeHead(500).end(); }) : serve(req, res));
  // What each address has done in the last minute.
  const seen = new Map(), book = ip => { let b = seen.get(ip); if (!b) seen.set(ip, b = { sockets: 0, create: 0, miss: 0, asks: 0, at: Date.now() }); if (Date.now() - b.at > MINUTE) { b.create = b.miss = b.asks = 0; b.at = Date.now(); } return b; };
  // null when a proxy hides who it is: better no limit than one limit shared by everybody.
  // Render's front door writes cf-connecting-ip itself, so unlike x-forwarded-for a visitor can't fake it.
  const who = req => { const cf = process.env.RENDER && req.headers['cf-connecting-ip']; if (cf) return String(cf).slice(0, 64); const h = IP_HEADER && req.headers[IP_HEADER]; if (h) return String(h).split(',')[0].trim().slice(0, 64); return IP_HEADER || req.headers['x-forwarded-for'] ? null : req.socket.remoteAddress; };
  // Another website must not be able to open connections, or rate, through a visitor's browser.
  const ours = (origin, req) => { if (!origin || ORIGINS.has(origin)) return true; try { return new URL(origin).host === req.headers.host; } catch { return false; } };
  // Opening the game takes about a hundred requests; this only stops a machine asking for thousands.
  const busy = req => { const ip = who(req); return !!ip && req.url !== '/health' && ++book(ip).asks > PER_IP.asks; };
  // How many are here and the stars: GET /api/live?i=<random id>. Rating: POST /api/rate {id, stars}.
  async function api(req, res) {
    for (const [k, v] of Object.entries(await safety(req))) res.setHeader(k, v); const { origin } = req.headers, u = new URL(req.url, 'http://x');
    if (origin && ORIGINS.has(origin)) { res.setHeader('access-control-allow-origin', origin); res.setHeader('cross-origin-resource-policy', 'cross-origin'); } res.setHeader('vary', 'origin'); res.setHeader('cache-control', 'no-store');
    const say = (code, m = {}) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(m)); if (!ours(origin, req)) return say(403);
    if (u.pathname === '/api/live' && req.method === 'GET') return say(200, { ...await votes.live(u.searchParams.get('i'), who(req)), ...(playing() >= maxPlayers() ? { full: true } : {}) });
    if (u.pathname === '/api/bye' && req.method === 'POST') { votes.bye(u.searchParams.get('i')); req.resume(); return say(200); }
    if (u.pathname === '/api/fighters' && req.method === 'GET') return say(200, await book2.show());
    const seatAsk = u.pathname === '/api/seat'; if (!seatAsk && u.pathname !== '/api/rate' || req.method !== 'POST') return say(404);
    let s = '', m = null; for await (const c of req) if ((s += c).length > 300) { say(413); req.destroy(); return; } try { m = JSON.parse(s); } catch { /* rubbish */ }
    // Closed the game by accident? This says whether their place is still there. It gives nothing away without the secret token.
    if (seatAsk) { const at = typeof m?.token === 'string' && rooms.get(String(m.code ?? ''))?.room.place(m.token); return say(200, at ? { ok: true, ...at } : { ok: false }); }
    const code = await votes.rate(m?.id, m?.stars, who(req)); say(code, code === 200 ? await votes.live(null) : {});
  }
  const allowed = ({ origin, req }, done) => {
    if (!ours(origin, req)) return done(false, 403, 'Forbidden');
    const ip = who(req); if (wss.clients.size >= MAX_CLIENTS || ip && book(ip).sockets >= PER_IP.sockets) return done(false, 429, 'Too many connections');
    done(true);
  };
  const wss = new WebSocketServer({ server, maxPayload: 1024, verifyClient: allowed, /* fight news repeats itself a lot, so it squeezes well */ perMessageDeflate: { threshold: 80, serverMaxWindowBits: 12, clientNoContextTakeover: true, zlibDeflateOptions: { level: 3, memLevel: 5 }, concurrencyLimit: 8 } });
  const playing = () => { let n = 0; for (const r of rooms.values()) n += r.socks.size; return n; }, FULL = 'Online play is full right now. Try again in a few minutes. You can fight the CPU any time.';
  wss.on('error', () => {});
  const send = (ws, m) => ws.readyState === 1 && ws.send(typeof m === 'string' ? m : JSON.stringify(m));

  function makeRoom() {
    let code;
    do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
    const r = { socks: new Map(), emptyAt: 0 };
    r.room = new Room({
      code, tally: book2.add,
      out(id, m) {
        if (id !== null) { const ws = r.socks.get(id); if (ws) send(ws, m); return; }
        const s = JSON.stringify(m);
        for (const ws of r.socks.values()) {
          // Hopelessly behind: cut it loose and let it reconnect to a fresh state.
          if (ws.bufferedAmount > 1e6) ws.terminate(); else send(ws, s);
        }
      },
    });
    rooms.set(code, r);
    return r;
  }

  function seat(ws, r, m) {
    const token = typeof m.token === 'string' && m.token.length < 64 ? m.token : null;
    let id = token && r.room.rejoin(token);
    if (typeof id !== 'number' && playing() >= maxPlayers()) { if (!r.socks.size && !r.room.players.size) rooms.delete(r.room.code); return send(ws, { t: 'err', msg: FULL }); }
    let tk = token; if (typeof id !== 'number' && token) id = r.room.comeBack(token);
    if (typeof id !== 'number') { tk = randomUUID(); id = r.room.add(m.name, tk, m.char); }
    if (id === null) return send(ws, { t: 'err', msg: 'That room is full.' });
    const old = r.socks.get(id);
    r.socks.set(id, ws);
    if (old && old !== ws) { old.seat = null; old.close(4001, 'replaced'); }
    ws.seat = { r, id };
    send(ws, { t: 'joined', id, token: tk, code: r.room.code, ...(ws.local && lanIp() ? { lan: `${lanIp()}:${server.address().port}` } : {}) });
    r.room.sendRoom();
    r.room.catchUp(id);
  }

  function unseat(ws, forGood) {
    if (!ws.seat) return;
    const { r, id } = ws.seat;
    ws.seat = null;
    r.socks.delete(id);
    r.room.drop(id, forGood);
  }

  wss.on('connection', (ws, req) => {
    // Someone playing on the host computer gets a link that also works for friends on their Wi-Fi.
    ws.local = loopback(req.socket.remoteAddress) && !req.headers['x-forwarded-for'] && /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host ?? '');
    ws.up = true; ws.budget = 150; ws.over = ws.miss = 0; ws.since = Date.now();
    const ip = who(req), mine = ip ? book(ip) : null; if (mine) mine.sockets++;
    ws.on('pong', () => { ws.up = true; });
    ws.on('error', () => {});
    ws.on('close', () => { if (mine) mine.sockets--; unseat(ws, false); });
    const onMessage = data => {
      if (--ws.budget < 0) { if (++ws.over > 1500) ws.terminate(); return; }
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (!ws.seat) {
        if (ip) book(ip);
        if (m.t === 'create') {
          if (mine && ++mine.create > PER_IP.create) return send(ws, { t: 'err', msg: 'Too many new rooms. Wait a minute, then try again.' });
          if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'err', msg: 'The server is full right now. Try again in a few minutes.' });
          if (playing() >= maxPlayers()) return send(ws, { t: 'err', msg: FULL });
          seat(ws, makeRoom(), { name: m.name, char: m.char });
        } else if (m.t === 'join') {
          const code = String(m.code ?? '').toUpperCase(), r = rooms.get(code);
          // Guessing codes to walk into strangers' rooms gets slow very quickly.
          if (Date.now() - (ws.missAt ?? 0) > MINUTE) { ws.miss = 0; ws.missAt = Date.now(); }
          if (mine && mine.miss >= PER_IP.miss || ws.miss >= 8) return send(ws, { t: 'err', msg: 'Too many wrong codes. Wait a minute, then try again.' });
          if (r) seat(ws, r, m); else { ws.miss++; if (mine) mine.miss++; } if (!r) send(ws, { t: 'err', msg: `There’s no room ${code.slice(0, 4)}. Check the code, or make a new room.` });
        }
      } else if (m.t === 'leave') { unseat(ws, true); ws.close(); }
      else if (m.t === 'hb') {
        ws.heard = performance.now(); send(ws, { t: 'hb', k: m.k });
        // They went quiet and now they're back: count everyone in again.
        if (ws.quiet) { ws.quiet = false; const { r, id } = ws.seat, p = r.room.players.get(id); if (!p || r.room.rejoin(p.token) === null) { ws.seat = null; r.socks.delete(id); ws.close(); } }
      }
      else {
        const { r } = ws.seat, target = m.t === 'kick' ? r.socks.get(m.id) : null;
        r.room.handle(ws.seat.id, m);
        if (target?.seat && !r.room.players.has(target.seat.id)) { r.socks.delete(target.seat.id); target.seat = null; target.close(); }
      }
    };
    // One odd message must never stop the game for everybody else.
    ws.on('message', data => { try { onMessage(data); } catch (e) { console.error('message ignored:', e?.message); } });
  });

  let last = performance.now(), acc = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    acc = Math.min(acc + (now - last) / 1000, 0.25); last = now;
    for (; acc >= DT; acc -= DT) for (const [code, r] of rooms) {
      if (r.room.empty) {
        r.emptyAt ||= now;
        if (now - r.emptyAt > EMPTY_MS) rooms.delete(code);
        continue; // paused while nobody is connected
      }
      r.emptyAt = 0;
      try { r.room.tick(); } catch (e) {
        console.error(`room ${code} crashed`, e);
        rooms.delete(code);
        for (const ws of r.socks.values()) { ws.seat = null; ws.close(1011); }
      }
    }
  }, 8);
  const refill = setInterval(() => { for (const ws of wss.clients) { if (ws.budget >= 0) ws.over = 0; ws.budget = 150; } }, 1000);
  // Slow or frozen internet doesn't always close the connection. Players say hello about once a second; when that stops mid-fight, the match waits for them.
  const listen = setInterval(() => {
    const now = performance.now();
    for (const ws of wss.clients) if (ws.seat && ws.heard && !ws.quiet && now - ws.heard > 3000 && ws.seat.r.room.busy) { ws.quiet = true; ws.seat.r.room.drop(ws.seat.id, false); }
  }, 500);
  const beat = setInterval(() => {
    const now = Date.now(); for (const [ip, b] of seen) if (b.sockets <= 0 && now - b.at > MINUTE) seen.delete(ip);
    for (const ws of wss.clients) { if (!ws.up || !ws.seat && now - ws.since > IDLE_MS) ws.terminate(); else { ws.up = false; ws.ping(); } }
  }, 15000);

  return new Promise((ok, no) => {
    server.once('error', no);
    server.listen(port, () => ok({
      port: server.address().port, rooms, votes, tally: book2,
      stop() { book2.save(); [loop, refill, listen, beat].forEach(clearInterval); for (const ws of wss.clients) ws.terminate(); wss.close(); server.close(); },
    }));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Hosts stop a server politely before an update; say goodbye so players reconnect to the new one.
  const { port, stop, votes, tally } = await start(Number(process.env.PORT) || 3000);
  // Whatever goes wrong with one visitor, everyone else keeps playing.
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, x => console.error(`${e}:`, x?.stack ?? x));
  for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => { stop(); const end = () => process.exit(0); setTimeout(end, 4000); setTimeout(() => tally.save().then(end, end), 300); });
  console.log(`MSA Yodha is running\n  On this computer:  http://localhost:${port}`);
  if (!votes.lasting && process.env.RENDER) console.log('  Star ratings are switched off: to keep them, set SUPABASE_URL and SUPABASE_KEY (see README.md).');
  for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`  On the same Wi-Fi: http://${a.address}:${port}`);
}
