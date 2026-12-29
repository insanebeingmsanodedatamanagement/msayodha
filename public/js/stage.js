// The arenas. The first is a rain-soaked rooftop above a city at night; maps.js builds the others when they're needed.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ARENA } from '../shared/fight.js';
import { LOOKS, buildMap, motes } from './maps.js';

const NOISE = /* glsl */`
  float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
  // 0 dry .. 1 standing water, shared by the floor and the mirror under it
  float wet(vec2 p){ return smoothstep(.42, .62, fbm(p * .42 + 3.)); }
`;
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4242);

function sign(text, color, w = 512, h = 160) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#05060a'; g.fillRect(0, 0, w, h);
  g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = color; g.font = `italic 800 ${h * 0.62}px "Barlow Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 6, w - 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Scenery never moves, so where each piece is gets worked out once instead of for every picture.
const still = g => { g.updateMatrixWorld(true); g.traverse(o => { o.matrixAutoUpdate = false; }); };

export class Stage {
  constructor(scene, renderer) {
    this.scene = scene; this.time = 0; this.flash = 0; this.dim = 1; this.dimTo = 1;
    this.u = { uTime: { value: 0 }, uFlash: { value: 0 }, uDim: { value: 1 } };
    this.r = renderer; this.root = scene; this.sets = {}; this.map = 'roof'; this.look = LOOKS.roof;
    scene.fog = new THREE.FogExp2('#0d1626', 0.0135);
    // Everything that belongs to the rooftop goes in one group, so it can be put away whole.
    scene = this.scene = new THREE.Group(); this.root.add(scene);
    this.bake(renderer); this.sky(); this.city(); this.floor(); this.props(); this.rain(); this.lights();
    // Light the fighters with the actual city, so metal and wet cloth pick up its colours.
    const pm = new THREE.PMREMGenerator(renderer);
    this.mirror.visible = this.rainMesh.visible = false;
    const env = this.root.environment = pm.fromScene(this.root, 0.03, 0.1, 300).texture;
    this.root.environmentIntensity = 0.75;
    this.mirror.visible = this.rainMesh.visible = true;
    pm.dispose();
    // The skyline is too far off to shift much, so photograph it once and use that as the backdrop:
    // same look for a fraction of the work. The signs stay real because they're close enough to notice.
    const others = [...scene.children, ...this.root.children].filter(o => o !== scene && o !== this.skyMesh && o !== this.cityMesh && o.visible); others.forEach(o => { o.visible = false; });
    const rt = new THREE.WebGLCubeRenderTarget(Math.min(innerWidth, innerHeight) < 600 ? 1024 : 1536, { colorSpace: THREE.SRGBColorSpace }), cc = new THREE.CubeCamera(1, 320, rt);
    cc.position.set(0, 1.5, 0); cc.update(renderer, this.root);
    others.forEach(o => { o.visible = true; }); this.skyMesh.visible = this.cityMesh.visible = false; this.root.background = rt.texture;
    this.sets.roof = { g: scene, env, bg: rt.texture }; still(scene); this.mirror.matrixAutoUpdate = true;
    this.motes = motes(this.u); this.motes.visible = false; this.root.add(this.motes);
  }

  // Fetch and prepare an arena without showing it. `compile` readies its shaders, so switching never stutters.
  load(k) {
    return this.sets[k] ? Promise.resolve(this.sets[k]) : (this.wait ??= {})[k] ??= (async () => {
      let pm; const s = await buildMap(k, { mir: this.mir, shared: this.u, tFloor: this.tFloor, pmrem: () => pm = new THREE.PMREMGenerator(this.r) }); pm.dispose();
      for (const t of s.textures) { this.r.initTexture(t); await new Promise(r => setTimeout(r, 30)); }
      s.bg = null; still(s.g); await this.compile?.(s.g); return this.sets[k] = s;
    })().catch(e => { delete this.wait[k]; throw e; });
  }
  // Show an arena, once it's ready. The latest request wins.
  use(k) {
    this.want = k; if (k === this.map) return Promise.resolve();
    if (this.sets[k]) { this.show(k); return Promise.resolve(); }
    return this.load(k).then(() => { if (this.want === k && this.map !== k) this.show(k); }, () => {}); // offline or missing: stay where we are
  }
  show(k) {
    const s = this.sets[k], L = this.look = LOOKS[k], S = this.root; this.map = k;
    for (const n in this.sets) { if (n === k) S.add(this.sets[n].g); else this.sets[n].g.removeFromParent(); }
    // One mirror serves every arena. Away from the rooftop it only takes the picture, and that arena's own floor decides where it shows.
    { const m = this.mirror, roof = k === 'roof'; (roof ? this.sets.roof.g : S).add(m); m.material.colorWrite = m.material.depthWrite = roof; m.position.y = roof ? -0.012 : 0.014; }
    S.environment = s.env; S.background = s.bg; S.fog.color.set(L.fog[0]); S.fog.density = L.fog[1];
    this.key.color.set(L.key); this.warm.color.set(L.warm); this.cool.color.set(L.cool); this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.base = L.base;
    this.motes.visible = L.motes !== undefined; if (L.motes !== undefined) this.motes.material.uniforms.uKind.value = L.motes;
  }

  // The floor's noise never changes, so work it out once instead of for every pixel of every frame.
  // r: puddles, g: grime, b: paint wear, a: fine ripple. Covers 34 x 34 m.
  bake(renderer) {
    const rt = new THREE.WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, depthBuffer: false });
    const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }', fragmentShader: `${NOISE} varying vec2 u; void main(){ vec2 p = (u - .5) * 34.; gl_FragColor = vec4(wet(p), fbm(p * 2.3), fbm(p * 1.7 + 20.), n2(p * 14.)); }` });
    const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); q.frustumCulled = false; s.add(q);
    renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null); m.dispose();
    this.tFloor = { value: rt.texture };
  }

  sky() {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${NOISE} varying vec3 d; uniform float uTime, uFlash, uDim;
        void main(){
          vec3 n = normalize(d); float y = n.y;
          vec3 c = mix(vec3(.30,.13,.075), vec3(.035,.075,.14), smoothstep(-.05,.22,y)); c = mix(c, vec3(.008,.014,.035), smoothstep(.15,.7,y));
          vec2 q = n.xz / (abs(y) + .22); float cl = fbm(q * 1.5 + uTime * .012);
          c = mix(c, c * 1.9 + vec3(.012,.018,.03), smoothstep(.4,.8,cl) * smoothstep(-.02,.15,y));
          vec3 moon = normalize(vec3(-.45,.42,-.8)); float md = dot(n, moon);
          c += vec3(.75,.85,1.) * (smoothstep(.9985,.9990,md) * 2.2 + pow(max(md,0.), 260.) * .5 + pow(max(md,0.), 18.) * .05) * (1. - .7*smoothstep(.45,.75,cl));
          c += vec3(.45,.6,1.) * uFlash * (.25 + cl) * smoothstep(-.1,.5,y);
          gl_FragColor = vec4(c * uDim, 1.);
        }`,
    });
    const s = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 20), m); s.frustumCulled = false;
    this.scene.add(this.skyMesh = s);
  }

  city() {
    const N = 170, mat = new THREE.MeshBasicMaterial({ color: '#0b111c' });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN2; varying float vId;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (instanceMatrix * vec4(position, 1.)).xyz; vN2 = normalize(mat3(instanceMatrix) * normal); vId = float(gl_InstanceID);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nvarying vec3 vW; varying vec3 vN2; varying float vId; uniform float uDim;`)
        .replace('#include <opaque_fragment>', `
          outgoingLight *= uDim * (.55 + .45 * vN2.x + .25 * vN2.z);
          if (abs(vN2.y) < .5) {
            float u = abs(vN2.x) > abs(vN2.z) ? vW.z : vW.x; vec2 g = vec2(u / .95, vW.y / 1.45), id = floor(g), f = fract(g);
            float r = h2(id + vId * 3.7), on = step(.62 + .3 * h2(vec2(vId, floor(id.y / 5.))), r);
            float win = smoothstep(.12,.18,f.x) * smoothstep(.88,.82,f.x) * smoothstep(.22,.28,f.y) * smoothstep(.82,.76,f.y);
            float aa = clamp(1. - max(fwidth(g.x), fwidth(g.y)) * .9, 0., 1.);
            vec3 wc = mix(vec3(1.,.62,.28), vec3(.45,.75,1.), step(.72, h2(vec2(vId, 2.))));
            outgoingLight += wc * mix(.05, on * win * (.10 + h2(id + 9.) * .42), aa) * uDim * smoothstep(-34., 5., vW.y);
          }
          #include <opaque_fragment>`);
    };
    const b = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, N), o = new THREE.Object3D();
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2 * 5.03, d = 34 + (i / N) * 105 + rnd() * 10, w = 8 + rnd() * 10, h = 32 + rnd() ** 2 * 62 + d * 0.12;
      o.position.set(Math.cos(a) * d, -40 + h / 2, Math.sin(a) * d); o.scale.set(w, h, 8 + rnd() * 10); o.rotation.y = Math.round(rnd() * 4) * Math.PI / 2; o.updateMatrix(); b.setMatrixAt(i, o.matrix);
    }
    b.frustumCulled = false;
    this.scene.add(this.cityMesh = b);
    this.signs = [];
    for (const [text, col, x, y, z, w, h] of [['NOVA', '#ff5a36', -21, 6, -23, 12, 3.8], ['MSA YODHA', '#58c7ff', 9, 8.5, -27, 17, 5], ['24 HRS', '#ffb347', 27, 5, -9, 9, 3], ['ORBIT', '#5fe39a', -27, 7, 9, 10, 3.2], ['HOTEL', '#ff4f7b', 23, 6.5, 20, 11, 3.4], ['METRO', '#8fb4ff', -8, 8, 28, 12, 3.8]]) {
      const m = new THREE.MeshBasicMaterial({ map: sign(text, col), color: new THREE.Color(1.9, 1.9, 1.9), fog: false, side: THREE.DoubleSide, forceSinglePass: true });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.lookAt(0, y, 0); this.scene.add(p); this.signs.push(m);
    }
  }

  floor() {
    const mirror = this.mirror = new Reflector(new THREE.CircleGeometry(17, 48), {
      textureWidth: 960, textureHeight: 540, clipBias: 0.002, multisample: 0,
      shader: {
        name: 'WetMirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, tFloor: { value: null } },
        vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv4; varying vec2 vP; void main(){ vUv4 = textureMatrix * vec4(position, 1.); vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `${NOISE} uniform sampler2D tDiffuse, tFloor; uniform float uTime; varying vec4 vUv4; varying vec2 vP;
          void main(){
            vec2 uv = vUv4.xy / vUv4.w; vec4 fl = texture2D(tFloor, vec2(vP.x, -vP.y) / 34. + .5); float w = fl.r;
            // Raindrop rings disturb the water.
            vec2 wob = vec2(0.);
            for (int i = 0; i < 2; i++) { vec2 g = vP * (1.3 + float(i) * .7) + float(i) * 9.1, id = floor(g); float t = fract(uTime * .9 + h2(id)); vec2 c = fract(g) - .3 - .4 * vec2(h2(id + 1.), h2(id + 2.)); float r = length(c); wob += normalize(c + 1e-4) * sin((r - t * .45) * 60.) * smoothstep(.06, 0., abs(r - t * .45)) * (1. - t); }
            uv += wob * .006 + (vec2(fl.a, fract(fl.a * 7.)) - .5) * mix(.035, .004, w);
            float b = mix(.017, .0025, w); vec3 s = vec3(0.);
            for (int i = 0; i < 6; i++) { float a = float(i) * 2.4, r = sqrt((float(i) + .5) / 6.); s += texture2D(tDiffuse, uv + vec2(cos(a), sin(a) * 1.8) * r * b).rgb; }
            gl_FragColor = vec4(min(s / 6., vec3(3.)) * .85, 1.);
          }`,
      },
    });
    mirror.material.uniforms.tFloor.value = this.tFloor.value; mirror.rotation.x = -Math.PI / 2; mirror.position.y = -0.012;
    this.scene.add(mirror);
    const m = this.floorMat = new THREE.MeshStandardMaterial({ color: '#2c3138', roughness: 0.8, metalness: 0, transparent: true });
    // The floor that shows the reflection can't be in it.
    const take = mirror.onBeforeRender; mirror.onBeforeRender = () => {};
    // Taken before the main picture rather than in the middle of it: nested, every material gets checked twice, every frame.
    this.reflect = (r, cam) => { if (!mirror.visible) return; const f = this.sets[this.map]?.floor; mirror.updateWorldMatrix(true, false); if (f) f.visible = false; take.call(mirror, r, this.root, cam); if (f) f.visible = true; };
    this.uMirror = { value: 1 }; this.mir = { tMirror: { value: mirror.getRenderTarget().texture }, uMirM: mirror.material.uniforms.textureMatrix, uMirK: { value: 1 } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u, { uMirror: this.uMirror, tFloor: this.tFloor });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = vec2(position.x, -position.y);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nvarying vec2 vP; uniform sampler2D tFloor; uniform float uMirror, uDim; float gW, gPaint;`)
        .replace('#include <map_fragment>', `
          vec4 fl = texture2D(tFloor, vP / 34. + .5); gW = fl.r; float r = length(vP), g = fl.g, fine = fl.a;
          vec2 t = abs(fract(vP / 2.4 + .5) - .5) * 2.4; float joint = smoothstep(.022, .008, min(t.x, t.y));
          vec3 c = diffuseColor.rgb * (.55 + .5 * g + .18 * fine); c *= 1. - joint * .65;
          float an = atan(vP.y, vP.x), wear = smoothstep(.28, .5, fl.b);
          gPaint = smoothstep(.07, .055, abs(r - ${ARENA.toFixed(1)}));
          gPaint = max(gPaint, smoothstep(.05, .035, abs(r - 2.7)));
          gPaint = max(gPaint, step(.5, fract(an * 24. / 6.28318)) * smoothstep(.13, .115, abs(r - 7.75)));
          vec2 h = abs(vP); float H = max(step(abs(h.x - .85), .22) * step(h.y, 1.55), step(h.x, .85) * step(h.y, .2)); gPaint = max(gPaint, H);
          gPaint *= wear * .8;
          c = mix(c, vec3(.75,.50,.16), gPaint * .8);
          diffuseColor.rgb = c * mix(1., uMirror > .5 ? .5 : .8, gW);
          float fres = pow(1. - saturate(normalize(cameraPosition - vec3(vP.x, 0., vP.y)).y), 2.5);
          diffuseColor.a = 1. - uMirror * mix(.10 + .28 * fres, .38 + .5 * fres, gW) * (1. - gPaint * .3);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.62, .09, gW);');
    };
    const f = this.floorMesh = new THREE.Mesh(new THREE.CircleGeometry(17, 64), m); f.rotation.x = -Math.PI / 2; f.receiveShadow = true;
    this.scene.add(f);
  }

  props() {
    const S = this.scene, conc = new THREE.MeshStandardMaterial({ color: '#23272f', roughness: 0.75 }), metal = new THREE.MeshStandardMaterial({ color: '#4c5561', roughness: 0.38, metalness: 0.85 }), dark = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.5, metalness: 0.6 });
    const add = (g, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; S.add(o); return o; };
    add(new THREE.CylinderGeometry(17, 17, 40, 48, 1, true), conc, 0, -20.05, 0);
    add(new THREE.TorusGeometry(16.7, 0.32, 8, 64), conc, 0, 0.32, 0).rotation.x = Math.PI / 2;
    // Barrier: posts with lamps, two lit cables.
    const R = ARENA + 0.75, n = 20, post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.07, 0.95, 10), dark, n), cap = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.45, 0.45) }), n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; o.position.set(Math.cos(a) * R, 0.475, Math.sin(a) * R); o.updateMatrix(); post.setMatrixAt(i, o.matrix); o.position.y = 1; o.updateMatrix(); cap.setMatrixAt(i, o.matrix); }
    post.castShadow = true; S.add(post, cap);
    for (const y of [0.42, 0.8]) { const c = add(new THREE.TorusGeometry(R, 0.014, 6, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.6, 0.16) }), 0, y, 0); c.rotation.x = Math.PI / 2; c.castShadow = false; }
    // Rooftop clutter.
    for (const [x, z, r] of [[-11.8, -7.5, 0.6], [12.2, -6.5, -0.5], [-12.6, 5.5, 1.9], [10.6, 9.2, 2.4]]) {
      add(new THREE.BoxGeometry(2.6, 1.5, 1.9), metal, x, 0.75, z, r);
      const fan = add(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 24), dark, x, 1.56, z); fan.castShadow = false;
      add(new THREE.BoxGeometry(2.7, 0.12, 2), dark, x, 1.5, z, r);
    }
    add(new THREE.CylinderGeometry(1.7, 1.7, 3, 28), metal, -5.5, 4.4, -13.2); add(new THREE.ConeGeometry(1.9, 1, 28), dark, -5.5, 6.4, -13.2);
    for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) add(new THREE.CylinderGeometry(0.08, 0.08, 3, 8), dark, -5.5 + x, 1.45, -13.2 + z);
    add(new THREE.CylinderGeometry(0.06, 0.12, 9, 8), dark, 7.2, 4.5, -13.4);
    this.beacon = new THREE.MeshBasicMaterial({ color: '#f00' }); add(new THREE.SphereGeometry(0.14, 12, 8), this.beacon, 7.2, 9.1, -13.4);
    add(new THREE.BoxGeometry(4.4, 3, 3), conc, 13.4, 1.5, 2.2, 0.2);
    const door = add(new THREE.PlaneGeometry(1.1, 2.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.9, 0.4) }), 11.12, 1.06, 2.66, -Math.PI / 2 + 0.2); door.castShadow = false;
  }

  rain() {
    const N = 2600, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(N * 4); for (let i = 0; i < s.length; i++) s[i] = rnd();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = N;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: `attribute vec4 seed; uniform float uTime; varying float vA;
        void main(){ vec3 p = vec3(seed.x * 26. - 13., 0., seed.y * 26. - 13.); float sp = 13. + seed.w * 5.; p.y = 11. - mod(uTime * sp + seed.z * 11., 11.); p.x += (11. - p.y) * .09;
          vec4 a = viewMatrix * vec4(p, 1.), b = viewMatrix * vec4(p + vec3(-.045, .52, 0.), 1.); vec2 d = normalize(b.xy - a.xy + 1e-5), n = vec2(-d.y, d.x);
          vec4 q = mix(a, b, position.y); q.xy += n * position.x * .0045; vA = (.10 + seed.w * .12) * smoothstep(.6, 2.5, -q.z); gl_Position = projectionMatrix * q; }`,
      fragmentShader: 'varying float vA; uniform float uFlash, uDim; void main(){ gl_FragColor = vec4(vec3(.62,.76,1.) * vA * uDim * (1. + uFlash * 3.), 1.); }',
    });
    this.rainMesh = new THREE.Mesh(g, m); this.rainMesh.frustumCulled = false; this.scene.add(this.rainMesh);
  }

  lights() {
    const S = this.root;
    this.key = new THREE.DirectionalLight('#dbe7ff', 2.5); this.key.castShadow = true;
    Object.assign(this.key.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 1, far: 40 }); this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.02; this.key.shadow.radius = 2.4;
    this.warm = new THREE.DirectionalLight('#ff8a45', 2.6); this.cool = new THREE.DirectionalLight('#3fa9ff', 2.2);
    // On strong graphics the low sun behind the fighters throws long shadows towards you.
    Object.assign(this.warm.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 34 }); this.warm.shadow.mapSize.set(1536, 1536); this.warm.shadow.bias = -0.0005; this.warm.shadow.normalBias = 0.03; this.warm.shadow.radius = 2.6;
    this.hemi = new THREE.HemisphereLight('#7f9ccc', '#2a1c16', 0.55);
    S.add(this.key, this.key.target, this.warm, this.warm.target, this.cool, this.cool.target, this.hemi);
    this.base = [2.5, 2.6, 2.2, 0.55];
  }
  // Keep the key light over the camera's shoulder and the coloured rims behind the fighters.
  aim(yaw, c) {
    const put = (l, a, h, d) => { l.position.set(c.x + Math.sin(yaw + a) * d, h, c.z + Math.cos(yaw + a) * d); l.target.position.set(c.x, 0.9, c.z); };
    put(this.key, -0.75, 11, 9); put(this.warm, 2.35, 5, 11); put(this.cool, -2.3, 5, 11);
  }

  strike(k = 1) { this.flash = Math.max(this.flash, k); }

  update(dt) {
    this.time += dt; this.u.uTime.value = this.time; this.mirror.material.uniforms.uTime.value = this.time;
    if (this.map === 'roof' && Math.random() < dt / 14) this.strike(0.5);
    this.flash *= Math.exp(-dt * 6); this.dim += (this.dimTo - this.dim) * Math.min(1, dt * 9);
    const fl = this.flash * (0.7 + 0.3 * Math.sin(this.time * 70));
    this.u.uFlash.value = fl; this.u.uDim.value = this.dim;
    [this.key, this.warm, this.cool, this.hemi].forEach((l, i) => { l.intensity = this.base[i] * this.dim + (i === 0 ? fl * 3 : i === 3 ? fl * 2.5 : 0); });
    this.root.environmentIntensity = this.look.env * this.dim; this.root.backgroundIntensity = this.dim + fl * 1.6;
    this.beacon.color.setRGB(this.time % 1.6 < 0.8 ? 4 : 0.15, 0, 0);
    this.signs[0].color.setScalar((Math.sin(this.time * 31) > 0.93 ? 0.5 : 1.9) * this.dim);
    for (let i = 1; i < this.signs.length; i++) this.signs[i].color.setScalar(1.9 * this.dim);
  }

  // Shadows a level draws that no material has been built for yet, and switching them on.
  needs(tier) { return tier >= 1 && !this.key.castShadow || tier >= 3 && !this.warm.castShadow; }
  allow(tier) { if (tier >= 1) this.key.castShadow = true; if (tier >= 3) this.warm.castShadow = true; }
  quality(tier) {
    const hi = tier >= 2;
    this.mirror.visible = hi; this.uMirror.value = this.mir.uMirK.value = hi ? 1 : 0;
    this.floorMesh.renderOrder = hi ? 0 : 5;
    this.floorMat.transparent ||= hi;
    this.mirror.getRenderTarget().setSize(tier >= 3 ? 960 : 560, tier >= 3 ? 540 : 315);
    this.rainMesh.geometry.instanceCount = tier >= 3 ? 2600 : tier === 2 ? 1500 : 600;
    this.motes.geometry.instanceCount = [250, 450, 700, 900][tier];
    // Switching a light's shadow off rebuilds every shader, which freezes the fight. Once it's on, leave it on and just stop drawing it.
    for (const [l, on] of [[this.key, tier >= 1], [this.warm, tier >= 3]]) { if (on) l.castShadow = true; l.shadow.autoUpdate = on; l.shadow.intensity = on ? 1 : 0; }
    const s = tier >= 3 ? 2048 : 1024;
    if (this.key.shadow.mapSize.x !== s) { this.key.shadow.mapSize.set(s, s); this.key.shadow.map?.dispose(); this.key.shadow.map = null; }
  }
}
