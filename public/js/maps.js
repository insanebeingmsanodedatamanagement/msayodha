// The photographed arenas: a real sky and horizon wrapped round the fight, real ground underfoot, and built scenery between.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { ARENA } from '../shared/fight.js';

const NOISE = /* glsl */`
  float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= .5; } return s; }`;

// sky: turn of the photo, brightness, tint. lights: key, warm rim, cool rim, sky/ground. fog: colour and thickness.
export const LOOKS = {
  roof: { fog: ['#0d1626', 0.0135], key: '#dbe7ff', warm: '#ff8a45', cool: '#3fa9ff', hemi: ['#7f9ccc', '#2a1c16'], base: [2.5, 2.6, 2.2, 0.55], env: 0.75, dust: '#8a93a0', splash: '#9fc4ff' },
  shrine: { photo: 'shrine', turn: 0.5, gain: 0.95, tint: '#ffe2c4', lift: 2.6, fog: ['#c08a5a', 0.006], key: '#ffe0b8', warm: '#ff9a4a', cool: '#7f9cff', hemi: ['#a9b8e0', '#6a4a30'], base: [3, 3, 1.5, 0.5], env: 0.8, dust: '#b09a7c', splash: '#d8c4a0', motes: 0, wet: 1, ground: 'stone', scale: 3.2, tone: '#a89a8c', edge: '#b9a892' },
  foundry: { photo: 'foundry', turn: 0.2, gain: 0.34, tint: '#ffb487', lift: 3, fog: ['#2a120a', 0.012], key: '#ffe6d0', warm: '#ff5a1c', cool: '#4f8fd8', hemi: ['#6d7a90', '#a83c10'], base: [2.6, 2.3, 1.7, 0.6], env: 0.55, dust: '#8a7a70', splash: '#ffb060', motes: 1, ground: 'plate', scale: 1.7, tone: '#8d8a88', edge: '#e0a020' },
  lake: { photo: 'lake', turn: 0.75, gain: 0.5, tint: '#a9c8ff', lift: 2.2, fog: ['#5d7a9c', 0.011], key: '#e6f0ff', warm: '#ff9c5c', cool: '#5fc0ff', hemi: ['#a8c8f0', '#5a7090'], base: [2.3, 2.3, 2.3, 0.6], env: 0.75, dust: '#dfeaf5', splash: '#e8f4ff', motes: 2, ground: 'snow', scale: 4, tone: '#c4d4e4', edge: '#ffffff', ice: 1, aurora: 1 },
  jungle: { photo: 'jungle', turn: 0.1, gain: 0.86, tint: '#eaf2cc', lift: 2.4, fog: ['#5f7a4c', 0.012], key: '#fff3c8', warm: '#ffd27a', cool: '#6fdcb0', hemi: ['#b6d8a0', '#4a4a2c'], base: [3.1, 2.4, 1.8, 0.6], env: 0.8, dust: '#8f8a66', splash: '#cfe4a8', motes: 3, wet: 1, ground: 'rock', scale: 4.4, tone: '#8b9070', edge: '#93a866' },
  haveli: { photo: 'haveli', turn: 0.31, gain: 1.15, tint: '#b9b4ff', lift: 2.6, fog: ['#2a2448', 0.022], key: '#c8ccff', warm: '#ff5a4a', cool: '#7a6cff', hemi: ['#7d78c8', '#2a1a2c'], base: [2.6, 2.3, 2.4, 0.6], env: 0.7, dust: '#8a86a0', splash: '#b8b0ff', motes: 4, wet: 1, ground: 'stone', scale: 3.2, tone: '#6c6a84', edge: '#8a80b8', moon: 1 },
};

const small = matchMedia('(pointer:coarse)').matches && matchMedia('(hover:none)').matches;
async function image(url, w, h) {
  const r = await fetch(url); if (!r.ok) throw new Error(url);
  const b = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', ...(w ? { resizeWidth: w, resizeHeight: h } : {}) });
  const t = new THREE.Texture(b); t.flipY = false; t.needsUpdate = true; return t;
}
const kept = new Map();
// Colour in one picture; surface slope and roughness packed together in another.
async function surface(k) {
  if (!kept.has(k)) kept.set(k, Promise.all([image(`maps/${k}_c.webp`), image(`maps/${k}_n.webp`)]).then(([c, n]) => {
    c.colorSpace = THREE.SRGBColorSpace; for (const t of [c, n]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; } return { c, n };
  }));
  return kept.get(k);
}
const NORMAL = THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.z = sqrt(max(.05, 1. - dot(mapN.xy, mapN.xy))); mapN.xy *= normalScale;');
export function textured(s, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: s.c, normalMap: s.n, roughness: 1, ...o });
  m.onBeforeCompile = p => { p.fragmentShader = p.fragmentShader.replace('#include <normal_fragment_maps>', NORMAL).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D(normalMap, vNormalMapUv).b;'); };
  m.customProgramCacheKey = () => 'textured'; return m;
}
const uv = (g, x, y) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * x, a.getY(i) * y); return g; };

export function skyMaterial(look, tex, shared) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...shared, tSky: { value: tex }, uTurn: { value: look.turn }, uGain: { value: look.gain }, uTint: { value: new THREE.Color(look.tint) }, uLift: { value: look.lift }, uHot: { value: 1 }, uAur: { value: look.aurora ?? 0 }, uMoon: { value: look.moon ?? 0 } },
    // The lower half is pressed flat, so the photo's own ground lies on the floor and meets ours.
    vertexShader: `uniform float uLift; varying vec3 vD; void main(){ vec3 p = position; vD = p; if (p.y < 0.) { float a = -uLift * 1.5; p *= p.y < a ? -uLift / p.y : 1. - p.y * p.y / (3. * a * a); } p.y += uLift; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `${NOISE} varying vec3 vD; uniform sampler2D tSky; uniform vec3 uTint; uniform float uTurn, uGain, uHot, uAur, uMoon, uTime, uFlash, uDim;
      void main(){ vec3 d = normalize(vD); vec2 q = vec2(fract(atan(d.z, d.x) / 6.28318 + uTurn), asin(clamp(d.y, -1., 1.)) / 3.14159 + .5);
        vec3 c = textureLod(tSky, q, 0.).rgb; float l = max(c.r, max(c.g, c.b)); c *= uGain * uTint * (1. + uHot * 2.2 * pow(l, 9.));
        if (uAur > 0. && d.y > .04) {
          vec2 s = d.xz / (d.y + .25); float w = fbm(s * 1.1 + vec2(uTime * .02, 0.)), v = 0.;
          for (int i = 0; i < 3; i++) { float k = float(i), y = s.y * .55 + sin(s.x * (1.1 + k * .4) + w * 4. + uTime * .07 + k * 2.) * .5 - .9 + k * .8; v += exp(-abs(y) * 5.) * (.45 + .55 * n2(vec2(s.x * 9. + k * 5., uTime * .25))); }
          c = mix(c, c * .38, smoothstep(.05, .5, d.y)); c += mix(vec3(.04, .62, .38), vec3(.32, .2, .75), smoothstep(.25, .8, d.y)) * v * .5 * smoothstep(.03, .14, d.y);
          vec2 st = d.xz / (1. + d.y) * 90.; float h = h2(floor(st)); c += step(.988, h) * smoothstep(.35, .0, length(fract(st) - .5)) * smoothstep(.15, .5, d.y) * .9;
        }
        // A big moon behind torn cloud, and mist lying along the ground.
        if (uMoon > 0.) {
          vec3 mn = normalize(vec3(-.42, .36, -.83)); float md = dot(d, mn); vec2 s = d.xz / (abs(d.y) + .3); float cl = fbm(s * 1.6 + uTime * .015), up = smoothstep(-.02, .2, d.y);
          c += up * (vec3(.05, .045, .12) + vec3(.1, .09, .2) * smoothstep(.35, .8, cl)); float disc = smoothstep(.9955, .9965, md); c += vec3(.9, .88, 1.) * (disc * (1.5 - .7 * fbm(d.xy * 26.)) + pow(max(md, 0.), 90.) * .4) * (1. - .75 * smoothstep(.45, .7, cl));
          c += vec3(.16, .14, .3) * exp(-abs(d.y - .02) * 11.) * (.35 + fbm(d.xz * 3.5 + vec2(uTime * .03, d.y * 9.)));
        }
        gl_FragColor = vec4(c * uDim * (1. + uFlash), 1.); }`,
  });
}

function ground(look, s, shared, tFloor, mir) {
  const m = new THREE.MeshStandardMaterial({ map: s.c, normalMap: s.n, color: look.tone, roughness: 1, transparent: true });
  const u = { tFloor, uIce: { value: look.ice ?? 0 }, uEdge: { value: new THREE.Color(look.edge) }, uHazard: { value: look.ground === 'plate' ? 1 : 0 }, uWet: { value: look.wet ?? 0 }, ...mir };
  m.onBeforeCompile = p => {
    Object.assign(p.uniforms, u);
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying vec4 vMir; uniform mat4 uMirM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = vec2(position.x, -position.y); vMir = uMirM * vec4(position, 1.);');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform sampler2D tFloor; uniform float uIce, uHazard, uWet, uMirK; uniform sampler2D tMirror; varying vec4 vMir; uniform vec3 uEdge; float gIce, gR, gWet;')
      // A real mirror image of the fighters and the scenery: sharp in puddles and clear ice, smeared on worn steel.
      .replace('#include <opaque_fragment>', `
        if (uMirK > .5 && gR < 13.) {
          float fres = pow(1. - saturate(dot(normalize(vViewPosition), normalize(vNormal))), 3.), rough = mix(.018, .003, max(gIce, gWet)); vec2 q = vMir.xy / vMir.w + (normal.xy - normalize(vNormal).xy) * mix(.05, .018, max(gIce, gWet)); vec3 rf = vec3(0.);
          for (int i = 0; i < 6; i++) { float a = float(i) * 2.4, r = sqrt((float(i) + .5) / 6.) * rough; rf += min(texture2D(tMirror, q + vec2(cos(a), sin(a) * 1.8) * r).rgb, vec3(3.)); }
          float k = max(gIce * (.16 + .7 * fres), max(uHazard * (.07 + .5 * fres), gWet * (.3 + .65 * fres))) * smoothstep(13., 9., gR); outgoingLight = mix(outgoingLight, rf / 6., k);
        }
        #include <opaque_fragment>`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec4 fl = texture2D(tFloor, vP / 34. + .5); gR = length(vP); diffuseColor.rgb *= .55 + .75 * fl.g;
        gIce = uIce * smoothstep(.62, .3, fl.r + smoothstep(6., 9.5, gR) * .7 - .12);
        float crack = pow(1. - abs(2. * fl.b - 1.), 14.) + .6 * pow(1. - abs(2. * texture2D(tFloor, vP / 11. + .2).b - 1.), 22.);
        crack *= clamp(1.2 - max(fwidth(vP.x), fwidth(vP.y)) * 14., 0., 1.); vec3 ice = mix(vec3(.008, .035, .055), vec3(.03, .11, .15), fl.g) + vec3(.35, .55, .65) * crack * .3; diffuseColor.rgb = mix(diffuseColor.rgb, ice, gIce); gWet = uWet * smoothstep(.5, .72, fl.r); diffuseColor.rgb *= 1. - gWet * .55;
        float line = smoothstep(.09, .07, abs(gR - ${(ARENA + 0.1).toFixed(2)})) * (1. - uIce);
        float an = atan(vP.y, vP.x); vec3 mark = mix(uEdge, uEdge * mix(1., .06, step(.5, fract(an * 40. / 6.28318 + gR * 1.4))), uHazard); line = max(line, uHazard * smoothstep(.3, .28, abs(gR - ${(ARENA + 0.1).toFixed(2)})));
        diffuseColor.rgb = mix(diffuseColor.rgb, mark * (.35 + .5 * fl.g), line * smoothstep(.25, .5, fl.b) * .85);
        diffuseColor.a = smoothstep(16.8, 12.5, gR + (fl.g - .5) * 3.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness * texture2D(normalMap, vNormalMapUv).b, .2 + .25 * crack, gIce), .08, gWet);')
      .replace('#include <normal_fragment_maps>', NORMAL.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1. - max(gIce * .93, gWet * .9));'));
  };
  m.customProgramCacheKey = () => 'ground';
  // Solid in the middle, see-through only at the rim where it melts into the photo. Drawn after the fighters, so nothing hidden is painted.
  const solid = m.clone(); solid.onBeforeCompile = m.onBeforeCompile; solid.customProgramCacheKey = m.customProgramCacheKey; solid.transparent = false; m.depthWrite = false;
  const f = new THREE.Group(), k = 34 / look.scale;
  for (const [geo, mat, order] of [[new THREE.CircleGeometry(10.9, 64), solid, 5], [new THREE.RingGeometry(10.9, 17, 64, 1), m, -5]]) {
    const p = geo.attributes.position, a = geo.attributes.uv; for (let i = 0; i < p.count; i++) a.setXY(i, p.getX(i) / 34 * k, p.getY(i) / 34 * k);
    const o = new THREE.Mesh(geo, mat); o.rotation.x = -Math.PI / 2; o.position.y = 0.006; o.receiveShadow = true; o.renderOrder = order; f.add(o);
  }
  return f;
}

const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
// Boulders: a ball knocked out of shape. Two shapes, turned and stretched, are enough for a landscape.
function rockGeo(seed, detail = 4) {
  const g = new THREE.SphereGeometry(1, detail * 7, detail * 5), p = g.attributes.position, v = new THREE.Vector3(), R = rnd(seed), planes = Array.from({ length: 16 }, () => [new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), 0.62 + R() * 0.3]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of planes) { const o = v.dot(n) - d; if (o > 0) v.addScaledVector(n, -o * 0.92); } p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return uv(g, 3, 2);
}
const at = (o, x, y, z, ry = 0, s = [1, 1, 1], rx = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(...s); o.updateMatrix(); return o.matrix; };
function many(group, geo, mat, list, shadow = false) { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((a, i) => m.setMatrixAt(i, at(o, ...a))); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; group.add(m); return m; }
const ringOf = (n, r, f, off = 0) => Array.from({ length: n }, (_, i) => { const a = (i + off) / n * Math.PI * 2; return f(Math.cos(a) * r, Math.sin(a) * r, a, i); });

const flameMat = shared => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: shared,
  vertexShader: 'varying vec2 vU; varying float vI; void main(){ vU = uv; vec4 o = instanceMatrix * vec4(0., 0., 0., 1.); vI = o.x * 3.1 + o.z; float s = length(instanceMatrix[0].xyz); vec4 m = viewMatrix * o; m.xy += position.xy * s * vec2(1., 1.7); gl_Position = projectionMatrix * m; }',
  fragmentShader: `${NOISE} varying vec2 vU; varying float vI; uniform float uTime, uDim; void main(){ vec2 p = vec2((vU.x - .5) * 2., vU.y); float n = fbm(vec2(p.x * 2.2 + vI, p.y * 2.4 - uTime * 2.6 + vI)); float w = (1. - p.y) * .75 + .05; float f = smoothstep(w, w * .15, abs(p.x + (n - .5) * p.y * 1.3)) * smoothstep(0., .1, p.y) * smoothstep(1., .35, p.y + (1. - n) * .5); gl_FragColor = vec4(mix(vec3(1.4, .22, .03), vec3(3., 1.7, .6), f * f) * f * uDim, 1.); }`,
});
const flames = (group, shared, list) => { const m = many(group, new THREE.PlaneGeometry(1, 1).translate(0, 0.42, 0), flameMat(shared), list, false); m.renderOrder = 3; return m; };

// Leaning stalks, for ferns and long grass: n blades out of one root.
function tuft(n, seed, len, wide, bend) {
  const p = [], ix = [], R = rnd(seed), S = 5;
  for (let b = 0; b < n; b++) { const a = b / n * 6.283 + R(), l = len * (0.7 + R() * 0.5), w = wide * (0.7 + R() * 0.6), o = p.length / 3, c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i <= S; i++) { const t = i / S, r = bend * l * t * t + 0.05 * l * t, y = l * (t - 0.55 * bend * t * t * t), k = w * Math.sin(Math.min(1, t * 1.15 + 0.12) * 3.0); for (const q of [-1, 1]) p.push(c * r - s * k * q, y, s * r + c * k * q); if (i < S) { const j = o + i * 2; ix.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// Sticks from one point to another: trunks, branches, roots.
function sticks(group, geo, mat, list, shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  list.forEach(([a, b, r], i) => { d.subVectors(b, a); const l = d.length(); o.position.copy(a); o.quaternion.setFromUnitVectors(up, d.normalize()); o.scale.set(r, l * 1.03, r); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; group.add(m); return m;
}
function branch(out, R, at, dir, len, r, deep) {
  const end = at.clone().addScaledVector(dir, len); out.push([at, end, r]); if (!deep) return;
  for (let i = 0, n = deep > 2 ? 2 : 2 + (R() > 0.5); i < n; i++) { const d = dir.clone().add(new THREE.Vector3(R() - 0.5, R() * 0.55 - 0.12, R() - 0.5).multiplyScalar(1.5)).normalize(); branch(out, R, end, d, len * (0.6 + R() * 0.25), r * 0.62, deep - 1); }
}

const BUILD = {
  // Old stone halls the forest has taken back: broken pillars, roots, ferns, fires in bowls.
  async jungle(g, sh) {
    const [stone, wood, rock] = await Promise.all(['concrete', 'wood', 'rock'].map(surface)), R = ARENA + 0.8, r = rnd(53), V = (x, y, z) => new THREE.Vector3(x, y, z);
    const st = textured(stone, { color: '#9a9c7c' }), dark = textured(stone, { color: '#6d7458' }), moss = new THREE.MeshStandardMaterial({ color: '#5d7a2c', roughness: 1 }), bark = textured(wood, { color: '#6b5a40' }), rk = textured(rock, { color: '#7d8464' });
    const leaf = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, side: THREE.DoubleSide, forceSinglePass: true, emissive: c, emissiveIntensity: 0.07 });
    const drum = uv(new THREE.CylinderGeometry(0.5, 0.52, 1, 14), 3, 1), box = uv(new THREE.BoxGeometry(1, 1, 1), 2, 1), D = [], B = [], M = [], K = [];
    // Pillars: some whole and still holding a beam, some snapped short.
    const tall = [5, 5, 2.6, 5, 5, 1.7, 3.4, 5, 5, 2.2], P = ringOf(10, 12.1, (x, z, a) => [x, z, a], 0.5);
    P.forEach(([x, z, a], i) => { const n = tall[i]; B.push([x, 0.2, z, -a, [1.5, 0.4, 1.5]]); for (let y = 0; y < n; y++) { const h = Math.min(1, n - y); D.push([x + (r() - 0.5) * 0.05, 0.4 + y + h / 2, z + (r() - 0.5) * 0.05, r() * 6, [1 - y * 0.03, h * 0.98, 1 - y * 0.03]]); } if (n === 5) B.push([x, 5.55, z, -a, [1.35, 0.34, 1.35]]); M.push([x, 0.4 + n + (n === 5 ? 0.33 : 0), z, r() * 6, [0.5, 0.1, 0.5]]); });
    for (const [i, j] of [[0, 1], [3, 4], [7, 8]]) { const [a, b] = [P[i], P[j]], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, l = Math.hypot(a[0] - b[0], a[1] - b[1]) + 1.7, y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); K.push([x, 6.05, z, y, [l, 0.66, 1.1]], [x, 6.5, z, y, [l + 0.4, 0.26, 1.4]]); M.push([x, 6.62, z, y, [l * 0.42, 0.1, 0.6]]); }
    many(g, drum, st, D, true); many(g, box, dark, B); many(g, box, st, K, true); many(g, new THREE.SphereGeometry(1, 14, 8), moss, M, false);
    // What fell: drums on their sides and blocks half in the ground.
    many(g, drum, dark, [[-10.6, 0.42, 2.4, 0.5, [0.95, 1.6, 0.95], 0, 1.57], [10.7, 0.42, 3.5, 2.1, [0.95, 1.3, 0.95], 0, 1.57], [4.2, 0.42, -11, 1.1, [0.9, 1.7, 0.9], 0, 1.57]], true); many(g, box, st, ringOf(12, 11, (x, z) => [x * (1 + r() * 0.25), 0.1 + r() * 0.2, z * (1 + r() * 0.25), r() * 6, [0.5 + r(), 0.4 + r() * 0.5, 0.5 + r() * 0.6], r() * 0.4, r() * 0.4]), true);
    // Four great trees, their roots all over the stones.
    const T = [], limb = new THREE.CylinderGeometry(0.8, 1, 1, 9).translate(0, 0.5, 0); uv(limb, 2, 2);
    for (const a of [0.42, 2.0, 3.6, 5.3]) { const c = V(Math.cos(a) * 14.6, 0, Math.sin(a) * 14.6); T.push([c, V(c.x + r() - 0.5, 5, c.z + r() - 0.5), 0.85]); const t = T.at(-1)[1]; T.push([t, V(t.x + r() * 2 - 1, 11, t.z + r() * 2 - 1), 0.68]);
      for (let k = 0; k < 7; k++) { const q = a + Math.PI + (k - 3) * 0.42 + r() * 0.2; let p = V(c.x + Math.cos(q) * 0.4, 1.5, c.z + Math.sin(q) * 0.4), w = 0.3; for (const [d, y] of [[1.1, 0.5], [2.1, 0.2], [3.2 + r(), -0.05]]) { const n = V(c.x + Math.cos(q + (r() - 0.5) * 0.4) * d, y, c.z + Math.sin(q + (r() - 0.5) * 0.4) * d); T.push([p, n, w]); p = n; w *= 0.66; } } }
    sticks(g, limb, bark, T);
    // Creepers down from the beams.
    const L = [], N = []; for (const [x, , z, y, s] of K.filter((_, i) => i % 2 === 0)) for (let i = 0; i < 9; i++) { const o = (i / 8 - 0.5) * s[0] * 0.9, X = x + Math.cos(y) * o - x * 0.045, Z = z - Math.sin(y) * o - z * 0.045, len = 0.8 + r() * 2.4; N.push([X, 5.9 - len / 2, Z, 0, [1, len, 1]]); for (let q = 0; q < len; q += 0.17) L.push([X + (r() - 0.5) * 0.14, 5.9 - q, Z + (r() - 0.5) * 0.14, r() * 6, [1, 1, 1], r(), r()]); }
    many(g, new THREE.CylinderGeometry(0.014, 0.014, 1, 5), bark, N, false); many(g, new THREE.CircleGeometry(0.085, 5).scale(0.8, 1.3, 1), leaf('#4f8a2a'), L, false);
    const fern = tuft(11, 3, 1.05, 0.085, 0.85), grass = tuft(16, 8, 0.6, 0.018, 0.4), spot = (n, d0, d1, s0, s1) => Array.from({ length: n }, () => { const a = r() * 6.283, d = d0 + r() * (d1 - d0), s = s0 + r() * (s1 - s0); return [Math.cos(a) * d, 0, Math.sin(a) * d, r() * 6, [s, s, s]]; });
    many(g, fern, leaf('#4d8f2e'), spot(46, 10.4, 15, 0.7, 1.5), false); many(g, fern, leaf('#86a83a'), spot(20, 10.6, 14.5, 0.5, 1.1), false); many(g, grass, leaf('#6f9a3a'), spot(120, 9.9, 14.5, 0.6, 1.3), false);
    many(g, rockGeo(21), rk, spot(14, 13, 17, 0.5, 1.5).map(q => [q[0], 0.1, q[2], q[3], q[4]])); many(g, new THREE.SphereGeometry(1, 12, 7), moss, spot(16, 10.4, 14, 0.25, 0.7).map(q => [q[0], -0.05, q[2], q[3], [q[4][0], q[4][0] * 0.35, q[4][0]]]), false);
    // The ring: stub posts joined by thick rope.
    const at = ringOf(14, R, (x, z) => [x, z]); many(g, uv(new THREE.CylinderGeometry(0.13, 0.17, 0.95, 9), 1, 1), dark, at.map(([x, z], i) => [x, 0.46, z, i, [1, 0.8 + (i * 7 % 5) * 0.08, 1], Math.sin(i * 5) * 0.06, Math.cos(i * 3) * 0.06]), true);
    const rope = []; at.forEach(([x, z], i) => { const [u, w] = at[(i + 1) % 14]; let p = V(x, 0.78, z); for (let k = 1; k <= 6; k++) { const t = k / 6, n = V(x + (u - x) * t, 0.78 - 0.9 * t * (1 - t), z + (w - z) * t); rope.push([p, n, 0.028]); p = n; } }); sticks(g, new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#8a7448', roughness: 1 }), rope, false);
    const f = ringOf(5, 10.05, (x, z) => [x, z], 0.1); many(g, new THREE.LatheGeometry([[0.01, 0], [0.3, 0], [0.24, 0.12], [0.15, 0.25], [0.15, 0.75], [0.38, 0.95], [0.42, 1.08], [0.34, 1.06], [0.01, 0.98]].map(q => new THREE.Vector2(...q)), 12), dark, f.map(([x, z]) => [x, 0, z]), true);
    flames(g, sh, f.flatMap(([x, z]) => [[x, 1.02, z, 0, [0.85, 0.85, 0.85]], [x + 0.1, 1.0, z + 0.08, 0, [0.55, 0.55, 0.55]]]));
  },
  // The courtyard of an empty mansion under a big moon: dead trees, iron railings, candles somebody keeps lighting.
  async haveli(g, sh) {
    const [stone, wood] = await Promise.all(['concrete', 'wood'].map(surface)), R = ARENA + 0.8, r = rnd(66), V = (x, y, z) => new THREE.Vector3(x, y, z), iron = new THREE.MeshStandardMaterial({ color: '#1b1a24', roughness: 0.5, metalness: 0.75 });
    const st = textured(stone, { color: '#77728e' }), dark = textured(stone, { color: '#4c4862' }), bark = textured(wood, { color: '#3a3440' }), red = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.42, 0.22) }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.6) }), box = uv(new THREE.BoxGeometry(1, 1, 1), 2, 1);
    // Railings with spear tips, two bands, stone posts between.
    const bars = ringOf(120, R, (x, z, a, i) => [x, 0.6, z, 0, [1, i % 15 === 7 ? 0.62 : 1, 1], i % 15 === 7 ? 0.2 : 0, i % 15 === 7 ? 0.24 : 0]).filter((_, i) => i % 10); many(g, new THREE.CylinderGeometry(0.017, 0.017, 1.2, 5), iron, bars, true); many(g, new THREE.ConeGeometry(0.042, 0.16, 5), iron, bars.filter(b => !b[5]).map(([x, , z]) => [x, 1.27, z]), false);
    for (const y of [0.22, 1.02]) { const k = new THREE.Mesh(new THREE.TorusGeometry(R, 0.022, 5, 110), iron); k.rotation.x = Math.PI / 2; k.position.y = y; g.add(k); }
    const at = ringOf(12, R, (x, z, a) => [x, z, a]); many(g, box, st, at.map(([x, z, a]) => [x, 0.65, z, -a, [0.34, 1.3, 0.34]]), true); many(g, box, dark, at.map(([x, z, a]) => [x, 1.34, z, -a, [0.46, 0.1, 0.46]]), false);
    // Candles on the posts and in little crowds at their feet.
    const C = at.flatMap(([x, z], i) => { const n = i % 3 ? 1 : 0, q = n ? [[x, 1.39, z, 0, [1, 0.8 + r() * 0.8, 1]]] : [], k = 0.94; for (let j = 0; j < 3 + r() * 3; j++) q.push([x * k + (r() - 0.5) * 0.7, 0, z * k + (r() - 0.5) * 0.7, 0, [1, 0.5 + r() * 1.5, 1]]); return q; });
    many(g, new THREE.CylinderGeometry(0.035, 0.045, 0.16, 8).translate(0, 0.08, 0), new THREE.MeshStandardMaterial({ color: '#d8ccb0', roughness: 0.6, emissive: '#a8401c', emissiveIntensity: 0.35 }), C, false); many(g, new THREE.SphereGeometry(0.018, 7, 5).scale(1, 2.2, 1), glow, C.map(([x, y, z, , s]) => [x, y + 0.16 * s[1] + 0.035, z]), false);
    // Two arched gateways, one of them broken.
    const pil = uv(new THREE.LatheGeometry([[0.01, 0], [0.6, 0], [0.6, 0.35], [0.44, 0.5], [0.36, 0.9], [0.3, 3.0], [0.42, 3.15], [0.5, 3.4], [0.5, 3.55], [0.01, 3.55]].map(q => new THREE.Vector2(...q)), 14), 2, 3), P = [], X = [], A = [];
    for (const s of [-1, 1]) { const z = 12.3 * s; for (const x of [-4.2, -1.5, 1.5, 4.2]) if (s < 0 || x !== 4.2) P.push([x, 0, z]); else P.push([x, 0, z, 0, [1, 0.45, 1]]);
      for (const [x, w] of [[-2.85, 1.35], [0, 1.5], [2.85, 1.35]]) if (s < 0 || x < 2) for (let i = 0; i <= 12; i++) { const t = i / 12 * Math.PI, c = Math.cos(t), k = w - 0.12 + 0.07 * Math.abs(Math.sin(t * 6)); A.push([x + c * k, 3.55 + Math.sin(t) * k * 0.95, z, 0, [0.42, 0.36, 0.7], 0, t - Math.PI / 2]); }
      X.push(s < 0 ? [0, 5.35, z, 0, [9.6, 0.5, 1]] : [-1.6, 5.35, z, 0, [6.3, 0.5, 1], 0, 0.02]); if (s < 0) X.push([0, 5.75, z, 0, [10, 0.24, 1.3]]); else X.push([4.6, 0.3, 11.5, 0.7, [2.6, 0.5, 0.9], 0.1, 0.25]); }
    many(g, pil, st, P, true); many(g, box, dark, A, true); many(g, box, st, X, true);
    many(g, new THREE.CylinderGeometry(0.012, 0.012, 1, 5), iron, [-2.85, 0, 2.85].map(x => [x, 4.35, -12.3]), false); many(g, new THREE.CylinderGeometry(0.13, 0.17, 0.32, 6), iron, [-2.85, 0, 2.85].map(x => [x, 3.75, -12.3]), false); many(g, new THREE.CylinderGeometry(0.1, 0.13, 0.22, 6), red, [-2.85, 0, 2.85].map(x => [x, 3.55, -12.3]), false);
    // Dead trees.
    const T = []; for (const [a, h] of [[0.35, 2.6], [1.1, 2.1], [2.2, 2.4], [2.85, 2.8], [3.6, 2.3], [4.25, 2.0], [5.2, 2.3], [5.95, 2.7]]) branch(T, r, V(Math.cos(a) * 13.4, -0.1, Math.sin(a) * 13.4), V((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize(), h, 0.24, 4);
    sticks(g, uv(new THREE.CylinderGeometry(0.62, 1, 1, 6).translate(0, 0.5, 0), 1, 2), bark, T);
    // An empty swing, and the crows that watch.
    const sx = -10.9, sz = -4.6; sticks(g, new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0), bark, [[-1, -0.6], [-1, 0.6], [1, -0.6], [1, 0.6]].map(([k, q]) => [V(sx + q, 0, sz + k * 1.3), V(sx, 2.6, sz + k * 1.1), 0.06]).concat([[V(sx, 2.6, sz - 1.3), V(sx, 2.6, sz + 1.3), 0.06], [V(sx, 2.6, sz - 0.5), V(sx + 0.35, 0.62, sz - 0.42), 0.014], [V(sx, 2.6, sz + 0.5), V(sx + 0.28, 0.55, sz + 0.42), 0.014]])); many(g, box, bark, [[sx + 0.31, 0.58, sz, 0, [0.36, 0.05, 1.05], 0.08]], false);
    const crow = new THREE.MeshStandardMaterial({ color: '#0c0b12', roughness: 0.45 }), W = [[1, 0.4], [2, 2.6], [4, 1.2], [7, 5.1], [10, 3.3]].map(([i, y]) => [at[i][0], at[i][1], y]);
    many(g, new THREE.SphereGeometry(0.1, 9, 7).scale(1, 0.95, 1.7), crow, W.map(([x, z, y]) => [x, 1.52, z, y, [1, 1, 1], -0.45]), false); many(g, new THREE.SphereGeometry(0.065, 8, 6), crow, W.map(([x, z, y]) => [x + Math.sin(y) * 0.13, 1.68, z + Math.cos(y) * 0.13]), false); many(g, new THREE.ConeGeometry(0.022, 0.1, 5).rotateX(Math.PI / 2), iron, W.map(([x, z, y]) => [x + Math.sin(y) * 0.23, 1.67, z + Math.cos(y) * 0.23, y]), false);
    // Mist creeping round the edge.
    const fogm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: sh, side: THREE.DoubleSide, forceSinglePass: true, vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
      fragmentShader: `${NOISE} varying vec3 vP; uniform float uTime, uDim; void main(){ float r = length(vP.xz), n = fbm(vP.xz * .45 + vec2(uTime * .09, uTime * .04) + vP.y * 3.); float a = smoothstep(.3, .8, n) * smoothstep(5.5, 10.5, r) * smoothstep(17., 13., r) * .42; gl_FragColor = vec4(vec3(.3, .27, .52) * uDim, a); }` });
    for (const y of [0.18, 0.42, 0.7]) { const m = new THREE.Mesh(new THREE.RingGeometry(5.5, 17, 48, 1), fogm); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 6; g.add(m); }
  },
  // The courtyard of an old Indian palace on a festival evening: carved gates, domes, lanterns, marigolds, and coloured powder on the ground.
  async shrine(g, sh) {
    const [stone, wood, rock] = await Promise.all(['concrete', 'wood', 'rock'].map(surface)), R = ARENA + 0.8, std = (color, roughness = 0.9, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const st = textured(stone, { color: '#c08a62' }), dark = textured(stone, { color: '#8d6248' }), rk = textured(rock, { color: '#a08a78' }), brass = std('#c9973c', 0.35, 0.9), flower = std('#f08a12'), leaf = std('#3f6b2a'), cloth = new THREE.MeshStandardMaterial({ color: '#e8650f', side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.85 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 1.8, 0.55) }), lathe = pts => uv(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), 16), 2, 3);
    // Two gates facing each other: turned pillars, stepped lintel, three small domes.
    const pillar = lathe([[0.01, 0], [0.62, 0], [0.62, 0.35], [0.5, 0.42], [0.5, 0.75], [0.34, 0.85], [0.3, 1.7], [0.42, 1.8], [0.42, 1.95], [0.3, 2.05], [0.28, 3.1], [0.4, 3.2], [0.44, 3.35], [0.3, 3.5], [0.3, 3.9], [0.52, 4.25], [0.62, 4.3], [0.62, 4.5], [0.01, 4.5]]);
    const spire = lathe([[0.01, 0], [0.86, 0], [0.86, 0.12], [0.7, 0.16], [0.7, 0.5], [0.92, 0.56], [0.9, 0.64], [0.74, 0.7], [0.78, 0.95], [0.7, 1.25], [0.48, 1.52], [0.2, 1.7], [0.07, 1.8], [0.05, 1.95], [0.01, 2.05]]), box = uv(new THREE.BoxGeometry(1, 1, 1), 3, 1);
    const bell = new THREE.LatheGeometry([[0.01, 0.46], [0.05, 0.42], [0.16, 0.34], [0.17, 0.3], [0.13, 0.28], [0.15, 0.08], [0.18, 0.05], [0.16, 0], [0.01, 0]].map(q => new THREE.Vector2(...q)), 8), P = [], X = [], D = [], SP = [], BL = [], RO = [], FL = [], LV = [];
    const string = (x0, y0, z0, x1, y1, z1, sag, n) => { for (let i = 0; i <= n; i++) { const k = i / n; FL.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - sag * 4 * k * (1 - k), z0 + (z1 - z0) * k, i * 2.1, i % 2 ? [1, 0.8, 1] : [0.8, 0.7, 0.8]]); } };
    for (const s of [-1, 1]) { const z = 12.4 * s, f = z - s * 0.6;
      for (const x of [-4.1, -2.7, 2.7, 4.1]) P.push([x, 0, z]);
      X.push([0, 4.72, z, 0, [9.8, 0.44, 1.5]], [0, 5.42, z, 0, [9.0, 0.4, 1.2]]); D.push([0, 5.08, z, 0, [10.4, 0.28, 1.8]], [0, 5.74, z, 0, [9.6, 0.24, 1.5]]);
      for (const [x, k] of [[0, 1.25], [-3.4, 0.9], [3.4, 0.9]]) { SP.push([x, 5.86, z, 0, [k, k, k]]); }
      for (const x of [-1.5, 0, 1.5]) { const y = x ? 3.5 : 3.1; BL.push([x, y, z]); RO.push([x, (y + 0.4 + 4.5) / 2, z, 0, [1, 4.1 - y, 1]]); }
      for (const [x0, x1] of [[-4.6, -2.7], [-2.7, 0], [0, 2.7], [2.7, 4.6]]) string(x0, 4.5, f - s * 0.25, x1, 4.5, f - s * 0.25, 0.55, 20); for (const x of [-4.6, -2.7, 2.7, 4.6]) string(x, 4.45, f - s * 0.25, x, 3.1, f - s * 0.25, 0, 12);
      for (let x = -4.4; x <= 4.4; x += 0.4) LV.push([x, 4.38, f - s * 0.2, 0, [1, 1, 1]]); }
    many(g, pillar, st, P, true); many(g, box, st, X); many(g, box, dark, D); many(g, spire, dark, SP); many(g, bell, brass, BL, false); many(g, new THREE.CylinderGeometry(0.146, 0.155, 0.17, 8), glow, BL.map(([x, y, z]) => [x, y + 0.18, z]), false); many(g, new THREE.CylinderGeometry(0.016, 0.016, 1, 6), brass, RO, false);
    many(g, new THREE.SphereGeometry(0.055, 6, 4).scale(1, 2.1, 0.3), leaf, LV, false);
    // Lamp pillars round the edge, each with its flame.
    const L = ringOf(10, 10.1, (x, z, a) => [x, z, a], 0.5).filter(([x, z]) => Math.abs(x) > 3.2 || Math.abs(z) < 9);
    many(g, lathe([[0.01, 0], [0.4, 0], [0.4, 0.14], [0.3, 0.2], [0.2, 0.3], [0.14, 0.7], [0.2, 0.76], [0.13, 0.84], [0.12, 1.15], [0.3, 1.3], [0.34, 1.38], [0.26, 1.36], [0.01, 1.3]]), dark, L.map(([x, z]) => [x, 0, z]), true);
    many(g, new THREE.SphereGeometry(0.075, 10, 8).scale(1, 2, 1), glow, L.map(([x, z]) => [x, 1.5, z]), false);
    // Rail: short posts, marigold strings between them, a clay lamp at the foot of each.
    const N = 16, at = ringOf(N, R, (x, z) => [x, z]); many(g, uv(new THREE.CylinderGeometry(0.075, 0.1, 1, 12), 1, 2), dark, at.map(([x, z]) => [x, 0.5, z]), true); many(g, new THREE.SphereGeometry(0.11, 12, 9), brass, at.map(([x, z]) => [x, 1.05, z]), false);
    at.forEach(([x, z], i) => { const [u, w] = at[(i + 1) % N]; string(x, 0.92, z, u, 0.92, w, 0.3, 26); });
    many(g, new THREE.IcosahedronGeometry(0.075, 0), flower, FL, false);
    const diya = at.flatMap(([x, z]) => [[x * 0.965, z * 0.965]]); many(g, new THREE.CylinderGeometry(0.1, 0.055, 0.055, 12), std('#a34a22'), diya.map(([x, z]) => [x, 0.03, z]), false); many(g, new THREE.SphereGeometry(0.026, 8, 6).scale(1, 2, 1), glow, diya.map(([x, z]) => [x, 0.1, z]), false);
    // Festival flags on tall poles, a different colour on each.
    const pole = ringOf(6, 12.2, (x, z) => [x, z], 0.25).filter(([x]) => Math.abs(x) > 5.4), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1.1, 0, 0.8, 0.85, 0.12, 0, 0, 0, 0.8, 0.85, 0.12, 0.62, 0.45, -0.05, 0, 0, 0, 0.62, 0.45, -0.05, 1.05, 0.2, 0.06], 3)); tri.computeVertexNormals();
    many(g, new THREE.CylinderGeometry(0.035, 0.05, 6, 8), brass, pole.map(([x, z]) => [x, 3, z]), true); pole.forEach(([x, z], i) => { const m = cloth.clone(); m.color.set(['#c2185b', '#1e88c9', '#f0b429', '#2e9e5b'][i % 4]); many(g, tri, m, [[x, 4.85, z, i * 0.4 - 0.5]], false); });
    // Rangoli: rings of petals in coloured powder, worn thin in the middle where people fight.
    const ran = new THREE.Mesh(new THREE.CircleGeometry(4.6, 72), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: sh, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${NOISE} varying vec2 vP; uniform float uDim; float pet(float r, float a, float n, float r0, float h){ float k = abs(cos(a * n * .5)); return smoothstep(.05, -.02, abs(r - r0) - h * k * k); } void main(){ float r = length(vP), a = atan(vP.y, vP.x); vec4 c = vec4(0.);
        float m = pet(r, a, 16., 3.75, .42); c = mix(c, vec4(.75, .2, .03, 1.), m); m = pet(r, a, 16., 3.75, .22); c = mix(c, vec4(.85, .55, .05, 1.), m); m = pet(r, a + .196, 16., 2.75, .36); c = mix(c, vec4(.5, .03, .14, 1.), m); m = pet(r, a, 8., 1.6, .62); c = mix(c, vec4(.8, .42, .04, 1.), m); m = pet(r, a, 8., 1.6, .36); c = mix(c, vec4(.06, .28, .2, 1.), m);
        for (int i = 0; i < 4; i++) { float q = i == 0 ? 4.4 : i == 1 ? 3.24 : i == 2 ? 2.28 : .72; c = mix(c, vec4(.8, .76, .68, 1.), smoothstep(.045, .015, abs(r - q))); } vec2 d = vec2(fract(a / 6.28318 * 48.) - .5, (r - 4.22) * 1.8); c = mix(c, vec4(.8, .76, .68, 1.), smoothstep(.2, .12, length(d)));
        float worn = smoothstep(.28, .72, fbm(vP * 1.7) + .12 + r * .035) * (.55 + .45 * n2(vP * 42.)); gl_FragColor = vec4(c.rgb * .62 * mix(.25, 1., uDim), c.a * worn * .72); }` }));
    ran.rotation.x = -Math.PI / 2; ran.position.y = 0.006; ran.renderOrder = 1; g.add(ran);
    const r = rnd(77), spots = ringOf(26, 1, (x, z) => { const d = 13.5 + r() * 6, s = 0.5 + r() * 1.7; return [x * d, s * 0.15, z * d, r() * 6, [s * 1.2, s * 0.8, s]]; }).filter(([x, , z]) => Math.abs(x) > 6 || Math.abs(z) < 11);
    many(g, rockGeo(5), rk, spots.filter((_, i) => i % 2)); many(g, rockGeo(9), rk, spots.filter((_, i) => !(i % 2)));
  },
  async foundry(g, sh) {
    const [plate, conc] = await Promise.all(['plate', 'concrete'].map(surface)), R = ARENA + 0.75, steel = new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.42, metalness: 0.85 }), yellow = new THREE.MeshStandardMaterial({ color: '#c98a16', roughness: 0.5, metalness: 0.3 }), hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.1, 0.2) });
    // A channel of molten metal runs all the way round the ring.
    const lava = new THREE.Mesh(new THREE.RingGeometry(9.35, 11.4, 96, 1), new THREE.ShaderMaterial({ uniforms: sh, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${NOISE} varying vec2 vP; uniform float uTime, uDim; void main(){ float r = length(vP), a = atan(vP.y, vP.x); vec2 q = vP * .9 + vec2(-vP.y, vP.x) / r * uTime * .22; float n = fbm(q + fbm(q * 1.7 + uTime * .08) * 1.6), crust = smoothstep(.42, .6, n); float e = smoothstep(9.35, 9.6, r) * smoothstep(11.4, 11.15, r); vec3 c = mix(vec3(2.8, .95, .16), vec3(.16, .022, .008), crust * .93); c += vec3(2.4, 1.5, .4) * smoothstep(.34, .2, n); gl_FragColor = vec4(c * (.35 + .65 * e) * mix(.6, 1., uDim), 1.); }` }));
    lava.rotation.x = -Math.PI / 2; lava.position.y = 0.012; g.add(lava);
    for (const r of [9.35, 11.4]) { const k = new THREE.Mesh(new THREE.TorusGeometry(r, 0.13, 6, 90), textured(conc, { color: '#6a625c' })); k.rotation.x = Math.PI / 2; k.position.y = 0.04; k.receiveShadow = true; g.add(k); }
    many(g, new THREE.CylinderGeometry(0.045, 0.045, 1.05, 10), yellow, ringOf(24, R, (x, z) => [x, 0.52, z]), true);
    for (const y of [0.55, 1.04]) { const k = new THREE.Mesh(new THREE.TorusGeometry(R, 0.032, 7, 110), yellow); k.rotation.x = Math.PI / 2; k.position.y = y; g.add(k); }
    // Steel columns and roof trusses.
    const col = ringOf(8, 13.6, (x, z, a) => [x, 5, z, -a], 0.5), box = new THREE.BoxGeometry(1, 1, 1);
    many(g, box, steel, col.flatMap(([x, y, z, a]) => [[x, y, z, a, [0.08, 10, 0.6]], [x - Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, a, [0.52, 10, 0.07]].map((v, i) => i === 0 ? x : i === 2 ? z : v), [x + Math.sin(a) * 0.3, y, z + Math.cos(a) * 0.3, a, [0.55, 10, 0.07]], [x - Math.sin(a) * 0.3, y, z - Math.cos(a) * 0.3, a, [0.55, 10, 0.07]]]));
    many(g, box, yellow, col.map(([x, , z, a]) => [x, 0.7, z, a, [0.62, 0.35, 0.72]])); many(g, uv(new THREE.BoxGeometry(1.2, 0.5, 1.2), 1, 0.5), textured(conc, { color: '#7c746c' }), col.map(([x, , z, a]) => [x, 0.25, z, a]));
    const span = 2 * 13.6 * Math.sin(Math.PI / 8); many(g, box, steel, ringOf(8, 13.6 * Math.cos(Math.PI / 8), (x, z, a) => [x, 7.2, z, Math.PI / 2 - a, [span, 0.5, 0.25]]));
    // Ladles pouring metal into the channel, chains overhead.
    const pour = [[-10.4, -5.2], [10.4, -5.2], [0, 11.6], [-1.5, -11.5]], cup = new THREE.LatheGeometry([[0.01, 0], [0.75, 0.05], [0.95, 0.5], [1.05, 1.7], [1.15, 1.75], [1.15, 1.9], [0.98, 1.9], [0.9, 0.6]].map(p => new THREE.Vector2(...p)), 28);
    many(g, cup, new THREE.MeshStandardMaterial({ color: '#4a3a33', roughness: 0.75, metalness: 0.5, side: THREE.DoubleSide, forceSinglePass: true }), pour.map(([x, z]) => [x, 3.4, z, Math.atan2(-z, -x) * -1, [1, 1, 1], 0, -0.35]));
    many(g, new THREE.CircleGeometry(0.95, 24).rotateX(-Math.PI / 2), hot, pour.map(([x, z]) => [x, 5, z, Math.atan2(-z, -x) * -1, [1, 1, 1], 0, -0.35]), false);
    many(g, new THREE.CylinderGeometry(0.09, 0.05, 3.6, 10), hot, pour.map(([x, z]) => { const d = Math.hypot(x, z); return [x - x / d * 0.55, 1.8, z - z / d * 0.55]; }), false);
    const link = new THREE.TorusGeometry(0.075, 0.022, 6, 10), links = []; for (const [x, z] of [...pour, [-12, 4], [12, 5], [5, -13], [-7, 11]]) for (let i = 0; i < 26; i++) links.push([x, 5.6 + i * 0.12, z, i % 2 ? Math.PI / 2 : 0]); many(g, link, steel, links, false);
    many(g, uv(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 20), 2, 1), textured(plate, { color: '#b4502c' }), [[-12.6, 0.52, 1.2], [-12.5, 0.52, 2.2], [12.6, 0.52, -0.4], [12.7, 0.52, 0.7], [12.65, 1.56, 0.1], [6.2, 0.52, -12], [-6.4, 0.52, 12.2]]);
  },
  async lake(g, sh) {
    const [snow, rock, wood] = await Promise.all(['snow', 'rock', 'wood'].map(surface)), R = ARENA + 0.8, r = rnd(31);
    // Clear blue ice pushed up in blades around the ring.
    const ice = new THREE.MeshStandardMaterial({ color: '#7fc4e8', roughness: 0.08, metalness: 0.1, emissive: '#0c4a70', emissiveIntensity: 0.55, flatShading: true, transparent: true, opacity: 0.9 });
    const shard = new THREE.CylinderGeometry(0.02, 0.5, 1, 6, 3); { const p = shard.attributes.position, q = rnd(4); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + (q() - 0.5) * 0.09, p.getY(i) + 0.5, p.getZ(i) * 0.7); shard.computeVertexNormals(); }
    const S = []; for (const c of ringOf(11, 11.4, (x, z) => [x + r(), z + r()], 0.3)) for (let i = 0; i < 6; i++) { const h = (0.7 + r() * 2.7) * (i ? 0.65 : 1.15); S.push([c[0] + (r() - 0.5) * 2, -0.1, c[1] + (r() - 0.5) * 2, r() * 6, [h * 0.5, h, h * 0.5], (r() - 0.5) * 0.8, (r() - 0.5) * 0.8]); }
    many(g, shard, ice, S);
    const heap = ringOf(30, 1, (x, z) => { const d = 11.2 + r() * 5, s = 0.8 + r() * 1.6; return [x * d, -s * 0.12, z * d, r() * 6, [s * 1.7, s * 0.42, s * 1.3]]; });
    many(g, uv(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 3, 1), textured(snow, { color: '#cfdcea' }), heap, false);
    const boulders = ringOf(9, 13.4, (x, z) => { const s = 0.7 + r() * 1.3; return [x, s * 0.25, z, r() * 6, [s * 1.3, s, s]]; }, 0.7);
    many(g, rockGeo(12), textured(rock, { color: '#6a7480' }), boulders); many(g, uv(rockGeo(12), 1, 1), textured(snow, { color: '#dbe7f2' }), boulders.map(([x, y, z, a, s]) => [x, y + s[1] * 0.3, z, a, s.map(k => k * 0.86)]), false);
    many(g, uv(new THREE.CylinderGeometry(0.08, 0.1, 1.15, 10), 1, 2), textured(wood, { color: '#6d5a4c' }), ringOf(16, R, (x, z, a, i) => [x, 0.55, z, a, [1, 1, 1], Math.sin(i * 7) * 0.07, Math.cos(i * 5) * 0.07]), true);
    many(g, new THREE.SphereGeometry(0.115, 12, 7, 0, 7, 0, 1.7), textured(snow, { color: '#e4eef8' }), ringOf(16, R, (x, z) => [x, 1.1, z]), false);
    const k = new THREE.Mesh(new THREE.TorusGeometry(R, 0.025, 6, 100), new THREE.MeshStandardMaterial({ color: '#8d7f6c', roughness: 1 })); k.rotation.x = Math.PI / 2; k.position.y = 0.78; g.add(k);
    // Fires, for warmth and for the light on the fighters' backs.
    const iron = new THREE.MeshStandardMaterial({ color: '#1d2026', roughness: 0.6, metalness: 0.7 }), f = ringOf(5, 9.9, (x, z) => [x, z], 0.25);
    many(g, new THREE.CylinderGeometry(0.4, 0.2, 0.34, 14, 1, true), Object.assign(iron.clone(), { side: THREE.DoubleSide, forceSinglePass: true }), f.map(([x, z]) => [x, 1.1, z])); many(g, new THREE.CylinderGeometry(0.03, 0.03, 1.15, 6), iron, f.flatMap(([x, z]) => [0, 2.09, 4.19].map(a => [x + Math.cos(a) * 0.2, 0.5, z + Math.sin(a) * 0.2, 0, [1, 1, 1], Math.sin(a) * 0.25, -Math.cos(a) * 0.25])));
    many(g, new THREE.CircleGeometry(0.36, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.7, 0.1) }), f.map(([x, z]) => [x, 1.2, z]), false);
    flames(g, sh, f.flatMap(([x, z]) => [[x, 1.18, z, 0, [1.05, 1.05, 1.05]], [x + 0.12, 1.16, z + 0.1, 0, [0.7, 0.7, 0.7]]]));
  },
};

// Leaves, sparks or snow drifting through the arena. One shader, one draw.
export function motes(shared) {
  const N = 900, R = rnd(99), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(N * 4).map(() => R()), 4)); g.instanceCount = N;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uKind: { value: 0 } }, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `attribute vec4 seed; uniform float uTime, uKind; varying vec2 vQ; varying vec3 vC; varying float vA;
      void main(){ float t = uTime + seed.z * 60.; vec3 p; vec2 q = position.xy; float s; vQ = q;
        if (uKind < .5) { p = vec3(mod(seed.x * 30. + t * (.7 + seed.w * .5), 30.) - 15., 7. - mod(seed.y * 7. + t * (.42 + seed.w * .3), 7.), seed.w * 30. - 15. + sin(t * .8 + seed.x * 9.) * .7); float a = t * (1.5 + seed.x * 2.); q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); q.y *= .35 + .65 * abs(sin(t * 2.1 + seed.y * 6.)); s = .045 + seed.x * .035; vC = mix(vec3(.75, .16, .03), vec3(1.1, .55, .1), seed.y); vA = step(seed.z, .3); }
        else if (uKind < 1.5) { p = vec3(seed.x * 26. - 13. + sin(t + seed.y * 9.) * .6, mod(seed.y * 7. + t * (.6 + seed.w * 1.1), 7.), seed.w * 26. - 13. + cos(t * .8 + seed.x * 9.) * .6); s = .008 + seed.x * .012; vC = vec3(4., 1.3, .25) * (.5 + .5 * sin(t * 9.)); vA = (1. - p.y / 7.) * step(seed.z, .55); }
        // Fireflies, or cold little lights that drift.
        else if (uKind > 2.5) { float q4 = step(3.5, uKind); p = vec3(seed.x * 28. - 14. + sin(t * .35 + seed.y * 9.) * 1.4, .25 + seed.y * 3.6 + sin(t * .5 + seed.w * 9.) * .5, seed.w * 28. - 14. + cos(t * .3 + seed.x * 9.) * 1.4); s = .014 + seed.x * .02; vC = mix(vec3(1.7, 2., .35), vec3(.75, .6, 2.6), q4) * pow(.5 + .5 * sin(t * (1.2 + seed.w)), 2.); vA = step(seed.z, .22); }
        else { p = vec3(mod(seed.x * 26. + t * .8, 26.) - 13., 7. - mod(seed.y * 7. + t * (.55 + seed.w * .5), 7.), seed.w * 26. - 13. + sin(t * .7 + seed.x * 9.) * .5); s = .009 + seed.x * .013; vC = vec3(.85, .92, 1.); vA = .85; }
        vec4 v = viewMatrix * vec4(p, 1.); vA *= smoothstep(.5, 2., -v.z); v.xy += q * s; gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'uniform float uKind, uDim; varying vec2 vQ; varying vec3 vC; varying float vA; void main(){ float r = uKind < .5 ? abs(vQ.x) + vQ.y * vQ.y * .8 : length(vQ), a = smoothstep(1., uKind < .5 ? .85 : .2, r) * vA; if (a < .02) discard; gl_FragColor = vec4(vC * uDim, a); }',
  }));
  m.frustumCulled = false; m.renderOrder = 4; return m;
}

// Lets the screen draw between two heavy steps.
const pause = () => new Promise(r => setTimeout(r, 20));
// Fetches and builds one arena. Returns its scenery and the light it gives off.
export async function buildMap(k, { shared, tFloor, pmrem, mir }) {
  const look = LOOKS[k], g = new THREE.Group();
  const [photo, hdr, s] = await Promise.all([image(`maps/${look.photo}.webp`, ...(small ? [2048, 1024] : [])), new HDRLoader().loadAsync(`maps/${look.photo}.hdr`), surface(look.ground), BUILD[k](g, shared)]);
  photo.colorSpace = THREE.SRGBColorSpace; photo.generateMipmaps = false; photo.minFilter = THREE.LinearFilter; photo.wrapS = THREE.RepeatWrapping; photo.anisotropy = 1;
  const ball = new THREE.SphereGeometry(75, 96, 48), sky = new THREE.Mesh(ball, skyMaterial(look, photo, shared)); sky.frustumCulled = false; sky.renderOrder = 10; await pause(); const floor = ground(look, s, shared, tFloor, mir); g.add(sky, floor); await pause();
  // The light comes from the same photo, with the sun at its real strength.
  hdr.minFilter = hdr.magFilter = THREE.LinearFilter; const m = skyMaterial({ ...look, lift: 0.001, aurora: 0, moon: 0, gain: k === 'haveli' ? 2.2 : 1 }, hdr, { uTime: { value: 0 }, uFlash: { value: 0 }, uDim: { value: 1 } }); m.uniforms.uHot.value = 0;
  m.vertexShader = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'; m.fragmentShader = m.fragmentShader.replace('gl_FragColor =', 'c = min(c, vec3(30.)); gl_FragColor =');
  const es = new THREE.Scene(); es.add(new THREE.Mesh(ball, m)); const env = pmrem().fromScene(es, 0, 0.1, 300).texture; m.dispose(); hdr.dispose();
  return { g, env, floor, textures: [photo, s.c, s.n] };
}
