// Builds the installable Android app: node android/build.mjs --sdk <build-tools folder> --platform <android.jar> --key <keystore> --pass <password file> [--server https://your-game-address] [--out file.apk]
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { appFiles, fileFor } from '../server.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const SDK = arg('sdk'), JAR = arg('platform'), KEY = arg('key'), PASS = arg('pass'), SERVER = (arg('server', '')).replace(/\/$/, ''), { version } = JSON.parse(fs.readFileSync(path.join(HERE, '../package.json'), 'utf8'));
if (![SDK, JAR, KEY, PASS].every(Boolean)) { console.error('Needs --sdk, --platform, --key and --pass. See android/README.md.'); process.exit(1); }
if (SERVER && !/^https:\/\/[\w.-]+(:\d+)?$/.test(SERVER)) { console.error('--server must look like https://example.com'); process.exit(1); }
const OUT = path.resolve(arg('out', path.join(HERE, 'MSA-Yodha.apk'))), W = fs.mkdtempSync(path.join(os.tmpdir(), 'yodha-')), win = process.platform === 'win32', [a, b, c] = version.split('.').map(Number), code = a * 10000 + b * 100 + c;
const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java', javac = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'javac') : 'javac', run = (f, ...args) => execFileSync(f, args, { stdio: ['ignore', 'inherit', 'inherit'] }), tool = n => path.join(SDK, n + (win ? '.exe' : ''));
// The game's own files, exactly the ones the website serves.
const www = path.join(W, 'assets/www'); let total = 0;
for (const [url] of await appFiles()) { const to = path.join(www, url === '/' ? 'index.html' : url); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(fileFor(url === '/' ? '/index.html' : url), to); total += fs.statSync(to).size; }
const page = path.join(www, 'index.html'); let html = fs.readFileSync(page, 'utf8').replace(/<link rel="manifest"[^>]*>\s*/, ''); if (SERVER) html = html.replace('</head>', `<meta name="server" content="${SERVER}">\n</head>`); fs.writeFileSync(page, html);
const hash = createHash('sha256').update(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).digest('base64');
const policy = `default-src 'self'; script-src 'self' 'sha256-${hash}' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' blob: data: ${SERVER && `${SERVER} ${SERVER.replace('https', 'wss')}`}; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'`;
const res = path.join(W, 'res'); fs.cpSync(path.join(HERE, 'app/res'), res, { recursive: true }); fs.writeFileSync(path.join(res, 'values/policy.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="policy" translatable="false">"${policy.replaceAll("'", "\\'")}"</string><string name="server" translatable="false">${SERVER ? new URL(SERVER).host : ''}</string></resources>\n`);
const at = n => path.join(W, n); for (const d of ['gen', 'classes', 'dex']) fs.mkdirSync(at(d));
run(tool('aapt2'), 'compile', '--dir', res, '-o', at('res.zip'));
run(tool('aapt2'), 'link', '-o', at('base.apk'), '-I', JAR, '--manifest', path.join(HERE, 'app/AndroidManifest.xml'), '--java', at('gen'), '--min-sdk-version', '26', '--target-sdk-version', '36', '--version-code', String(code), '--version-name', version, at('res.zip'));
const src = []; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.java') && src.push(path.join(d, e.name)); }; walk(path.join(HERE, 'app/java')); walk(at('gen'));
run(javac, '-nowarn', '-source', '17', '-target', '17', '-encoding', 'UTF-8', '-classpath', JAR, '-d', at('classes'), ...src);
const cls = []; const find = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? find(path.join(d, e.name)) : cls.push(path.join(d, e.name)); }; find(at('classes'));
run(java, '-cp', path.join(SDK, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', JAR, '--output', at('dex'), ...cls);
execFileSync(tool('aapt'), ['add', at('base.apk'), 'classes.dex'], { cwd: at('dex'), stdio: ['ignore', 'ignore', 'inherit'] });
// Added by name, always with forward slashes: aapt2 on Windows writes backslashes, and then Android can't find a single file.
const put = []; const list = d => { for (const e of fs.readdirSync(at(d), { withFileTypes: true })) e.isDirectory() ? list(`${d}/${e.name}`) : put.push(`${d}/${e.name}`); }; list('assets');
for (let i = 0; i < put.length; i += 60) execFileSync(tool('aapt'), ['add', '-0', '.mp3', '-0', '.webp', '-0', '.woff2', at('base.apk'), ...put.slice(i, i + 60)], { cwd: W, stdio: ['ignore', 'ignore', 'inherit'] });
{ const zip = fs.readFileSync(at('base.apk')).toString('latin1'); if (put.some(n => !zip.includes(n)) || zip.includes('assets\\') || zip.includes('www\\')) throw new Error('The game files are not in the app the way Android needs them.'); }
run(tool('zipalign'), '-f', '-P', '16', '4', at('base.apk'), at('aligned.apk'));
run(java, '-jar', path.join(SDK, 'lib/apksigner.jar'), 'sign', '--ks', KEY, '--ks-pass', 'file:' + PASS, '--out', OUT, at('aligned.apk')); fs.rmSync(OUT + '.idsig', { force: true });
run(java, '-jar', path.join(SDK, 'lib/apksigner.jar'), 'verify', '--verbose', OUT);
fs.rmSync(W, { recursive: true, force: true }); console.log(`${OUT}\nversion ${version} (${code}), ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB, ${(total / 1e6).toFixed(1)} MB unpacked, online rooms: ${SERVER || 'not set'}`); process.exit(0);
