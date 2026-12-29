// Works out every fighter move once, here, so no phone has to: node tools/bake.js
// Reads the animation library and tools/clips.js, writes public/models/moves.bin. Run it after changing clips.js, a fighter's list or a move's timing in shared/fight.js.
import { readFile, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

// The game's modules say 'three/addons/', which only the web page's import map understands.
registerHooks?.({ resolve: (s, c, next) => next(s.startsWith('three/addons/') ? s.replace('three/addons/', 'three/examples/jsm/') : s, c) });
const THREE = await import('three'), { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js'), { buildClips } = await import('./clips.js');
const ROOT = new URL('..', import.meta.url), BODY = { male: ['volt', 'titan', 'ronin', 'reaver', 'msa', 'baba'], female: ['ember', 'shade', 'frost', 'hex', 'doll'] };

// Only the skeleton matters here, and Node can't open pictures, so materials are taken out first.
async function glb(path) {
  const b = await readFile(new URL(path, ROOT)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), rest = b.subarray(20 + n);
  delete j.materials; delete j.textures; delete j.images; delete j.samplers; for (const m of j.meshes ?? []) for (const p of m.primitives) delete p.material;
  let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - t.length % 4) % 4, 32)]); const h = Buffer.alloc(20); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + t.length + rest.length, 8); h.writeUInt32LE(t.length, 12); h.write('JSON', 16);
  const all = Buffer.concat([h, t, rest]); return new GLTFLoader().parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}

// File: length of the list, the list (JSON), then all numbers. Turns are kept as 16-bit whole numbers, times and places as they are.
// Numbers that come up again, which is most of them, are stored once. A joint that doesn't move is stored as a single key.
export async function bake() {
  const anims = [...(await glb('tools/anims1.glb')).animations, ...(await glb('tools/anims2.glb')).animations], names = [], small = [], big = [], at = new Map(); let ns = 0, nb = 0;
  const put = (v, turn) => { const a = turn ? Int16Array.from(v, x => Math.round(x * 32767)) : Float32Array.from(v), k = `${turn}${a.join()}`; let r = at.get(k); if (!r) { r = [turn ? ns : nb, a.length]; at.set(k, r); if (turn) { small.push(a); ns += a.length; } else { big.push(a); nb += a.length; } } return r; };
  const bodies = {};
  for (const [body, who] of Object.entries(BODY)) {
    const clips = buildClips((await glb(`public/models/${body}.glb`)).scene, anims, who);
    bodies[body] = Object.entries(clips).map(([name, c]) => [name, c.duration, c.tracks.map(t => {
      const turn = t instanceof THREE.QuaternionKeyframeTrack, z = t.getValueSize(), still = t.values.every((v, i) => Math.abs(v - t.values[i % z]) < 1e-5); let n = names.indexOf(t.name); if (n < 0) n = names.push(t.name) - 1;
      return [n, ...put(still ? t.times.slice(0, 1) : t.times, false), ...put(still ? t.values.slice(0, z) : t.values, turn)];
    })]);
  }
  let head = Buffer.from(JSON.stringify({ names, floats: nb, bodies })); head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]);
  const n = Buffer.alloc(4); n.writeUInt32LE(head.length); return Buffer.concat([n, head, ...[...big, ...small].map(a => Buffer.from(a.buffer))]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const b = await bake(); await writeFile(new URL('public/models/moves.bin', ROOT), b); console.log(`moves.bin: ${(b.length / 1024).toFixed(0)} KB`); }
