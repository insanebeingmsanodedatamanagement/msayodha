// How even are the fighters? Every pair fights many rounds, CPU against equal CPU, at three levels of skill, plus crowds of six.
// node tools/balance.js [rounds per pair and skill, default 40] [name=value ...], e.g. volt.dmg=1.1 tries a number without changing the game.
import { Fight, CHARS, think } from '../shared/fight.js';
const DT = 1 / 60, K = Object.keys(CHARS), N = +(process.argv[2] ?? 40), SKILLS = [0.3, 0.6, 1];
for (const s of process.argv.slice(3)) { const [k, v] = s.split('='), [c, n] = k.split('.'); CHARS[c][n] = +v; }
const seeded = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function sim(chars, skill, seed) {
  const g = new Fight(chars.map((char, id) => ({ id, char, team: id })), seeded(seed));
  for (let i = 0; i < 60 * 200 && !g.over; i++) { const inp = {}; for (const f of g.fs) if (g.alive(f.id)) inp[f.id] = think(g, f.id, skill, DT); g.step(DT, inp); g.ev = []; }
  return g.winner;
}
const won = {}, all = {}, pair = {}; for (const k of K) { won[k] = [0, 0, 0, 0]; all[k] = [0, 0, 0, 0]; pair[k] = {}; }
let seed = 1; const pick = seeded(99);
for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) { let a = 0, n = 0;
  SKILLS.forEach((s, q) => { for (let r = 0; r < N; r++) { const flip = r % 2, two = flip ? [K[j], K[i]] : [K[i], K[j]], w = sim(two, s, seed++ * 7919); if (w === null) continue; n++; all[K[i]][q]++; all[K[j]][q]++; won[two[w]][q]++; if (two[w] === K[i]) a++; } });
  pair[K[i]][K[j]] = a / n; pair[K[j]][K[i]] = 1 - a / n; }
for (let r = 0; r < N * 11; r++) { const six = [...K].map(k => [pick(), k]).sort((a, b) => a[0] - b[0]).slice(0, 6).map(x => x[1]), w = sim(six, 0.6, seed++ * 7919); for (const k of six) all[k][3]++; if (w !== null) won[six[w]][3]++; }
const pc = x => String(Math.round(x * 100)).padStart(4);
console.log(`Wins in %, even is 50 (six-way: 17). ${N} rounds per pair and skill.\nfighter   easy norm hard  ALL  six   worst / best opponent`);
for (const k of K.map(k => [k, won[k].slice(0, 3).reduce((a, b) => a + b) / all[k].slice(0, 3).reduce((a, b) => a + b)]).sort((a, b) => b[1] - a[1])) { const v = Object.entries(pair[k[0]]).sort((a, b) => a[1] - b[1]); console.log(k[0].padEnd(9), ...[0, 1, 2].map(q => pc(won[k[0]][q] / all[k[0]][q])), pc(k[1]), pc(won[k[0]][3] / all[k[0]][3]), '  ', v[0][0], pc(v[0][1]), '/', v.at(-1)[0], pc(v.at(-1)[1])); }
