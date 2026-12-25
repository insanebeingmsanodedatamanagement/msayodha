// Clothes. The base bodies come in underwear, so each outfit is a shader that dresses the skin by
// position on the rest pose (hem heights, sleeve lengths), plus solid armour bolted to bones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A skull hammered out of old iron: sockets, a broken nose, hollow cheeks and a row of teeth, all in one sheet.
function skull() {
  const g = new THREE.SphereGeometry(1, 72, 64, Math.PI / 2 - 1.42, 2.84, Math.PI * 0.12, Math.PI * 0.76), P = g.attributes.position, col = [], bump = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2), st = THREE.MathUtils.smoothstep;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.abs(x), eye = Math.min(1, 1.5 * bump(a, y + (a - 0.38) * -0.35, 0.38, 0.13, 0.2, 0.15)), nose = Math.min(1, 1.5 * bump(a, y, 0, -0.17, 0.09 + 0.05 * st(-y, 0.05, 0.28), 0.12)), cheek = bump(a, y, 0.6, -0.42, 0.17, 0.2), brow = bump(a, y, 0.36, 0.34, 0.3, 0.07), bone = bump(a, y, 0.62, -0.1, 0.2, 0.08);
    const mouth = st(y, -0.72, -0.66) * (1 - st(y, -0.44, -0.4)) * (1 - st(a, 0.36, 0.44)), gap = Math.max(1 - st(Math.abs(((x * 10.5) % 1 + 1) % 1 - 0.5), 0.05, 0.14), 1 - st(Math.abs(y + 0.55), 0.012, 0.03)) * mouth;
    const d = 1 - 0.3 * eye - 0.12 * nose - 0.16 * cheek + 0.075 * brow + 0.07 * bone - 0.05 * gap + 0.025 * mouth, jaw = 1 - 0.3 * st(-y, 0.25, 0.95);
    P.setXYZ(i, x * jaw * (1 - 0.07 * cheek), y, z * d);
    const grime = 0.75 + 0.25 * Math.sin(x * 23 + y * 11) * Math.sin(y * 31 - x * 9), crack = 1 - 0.75 * (1 - st(Math.abs(x - 0.22 - Math.sin(y * 17) * 0.045), 0.006, 0.022)) * st(y, 0.3, 0.4), dark = (1 - eye) ** 1.6 * (1 - nose) ** 1.4 * (1 - 0.6 * cheek) * (1 - 0.92 * gap) * crack * grime * (1 + 0.35 * brow + 0.3 * bone);
    col.push(0.36 * dark, 0.32 * dark, 0.235 * dark);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
// A run of chain links along a closed loop of points, as one piece.
const loop = (n, at) => mergeGeometries(Array.from({ length: n }, (_, i) => { const p = at(i / n * 6.2832), q = at((i + 1) / n * 6.2832), g = new THREE.TorusGeometry(0.0145, 0.0048, 5, 9).scale(1, 1.5, 1).rotateY(i % 2 ? Math.PI / 2 : 0), d = q.clone().sub(p).normalize(); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).translate(p.x, p.y, p.z); }));
// A curved horn, thick at the root and sharp at the end.
const horn = (pts, r) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, 16, 1, 7), P = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i <= 16; i++) { const o = c.getPointAt(i / 16), k = r * (1 - i / 16.5) * (1 + 0.12 * (i % 2)); for (let j = 0; j < 8; j++) { v.fromBufferAttribute(P, i * 8 + j).sub(o).multiplyScalar(k).add(o); P.setXYZ(i * 8 + j, v.x, v.y, v.z); } } g.computeVertexNormals(); return g; };

// Weave in red and green, leather grain in blue and alpha: photographed surfaces every outfit shares.
export const uCloth = { value: null };
// 1 where the graphics can afford pores and light under the skin.
export const uFine = { value: 0 };
// Smooth noise, worked out once: looking it up costs a fraction of computing it for every pixel.
const uNoise = { value: (() => { const n = 32, d = new Uint8Array(n ** 3); let s = 7; for (let i = 0; i < d.length; i++) d[i] = (s = s * 16807 % 2147483647) >> 8 & 255; const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; })() };
export async function loadCloth() {
  try {
  const b = await createImageBitmap(await (await fetch('maps/cloth.webp')).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = uCloth.value = new THREE.Texture(b); t.premultiplyAlpha = false; t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  } catch { const t = uCloth.value = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1); t.needsUpdate = true; } // plain cloth beats no game
}

const COMMON = /* glsl */`
  uniform highp sampler3D uNoise; uniform float uGl;
  float vn(vec3 x){ vec3 i = floor(x), f = x - i; f = f*f*(3.-2.*f); return texture(uNoise, (i + f + .5) / 32.).r; }
  float bnd(float v, float a, float b){ return step(a, v) * step(v, b); }
  float seam(float v, float at, float w){ return 1. - smoothstep(w * .5, w, abs(v - at)); }
  struct Cloth { float on; vec3 col; float rough; float metal; vec3 glow; float thick; float fold; };
  void put(inout Cloth c, float m, vec3 col, float rough, float metal, float thick, float fold){
    if (m > .5) { c.on = 1.; c.col = col; c.rough = rough; c.metal = metal; c.thick = thick; c.fold = fold; } }
`;
// p: rest position. a: how far down the arm (0 shoulder, 1 wrist, >1 hand, -1 not an arm). g: glow colour.
const WEAR = {
  volt: `
    float leg = step(p.y, 1.03) * step(a, -.5);
    put(c, leg, vec3(.035,.045,.07), .72, .0, .012, 1.);
    put(c, step(p.y,.36)*step(a,-.5), vec3(.02,.022,.03), .38, .1, .02, .15);
    put(c, step(p.y,.035)*step(a,-.5), vec3(.75,.8,.85), .5, .0, .024, 0.);
    float top = bnd(p.y, .98, 1.5) * step(a, -.5) + bnd(a, -.5, .62);
    put(c, top, vec3(.055,.085,.15), .45, .15, .014, .6);
    float panel = step(a,-.5) * bnd(p.y, 1.16, 1.5) * step(.085 + (1.5-p.y)*.12, abs(p.x));
    put(c, panel, vec3(.62,.68,.74), .4, .1, .017, .25);
    // Collar, sitting on the neck itself.
    put(c, bnd(p.y + p.z*.45, 1.462, 1.535)*step(a,-.5)*step(length(p.xz-vec2(0.,-.04)), .115), vec3(.02,.022,.03), .5, .1, .012, .1);
    put(c, bnd(a,.8,1.42), vec3(.02,.022,.03), .5, .1, .006, .1);
    put(c, bnd(p.y,.992,1.04)*step(a,-.5), vec3(.016,.018,.024), .4, .2, .022, .0);
    float s = step(a,-.5) * bnd(p.y,1.03,1.5) * seam(abs(p.x), .085+(1.5-p.y)*.12, .009);
    s += bnd(a,-.2,.62) * seam(p.y, 1.455, .008) + seam(a,.62,.03) * step(-.5,a);
    s += step(a,-.5) * bnd(p.y,.36,.98) * seam(p.z, -.03, .007) * step(.1, abs(p.x));
    c.glow += g * s * 2.2;`,
  ember: `
    put(c, step(p.y, 1.0)*step(a,-.5), vec3(.05,.03,.032), .8, .0, .02, 1.6);
    put(c, step(p.y,.30)*step(a,-.5), vec3(.028,.02,.018), .36, .05, .024, .15);
    put(c, bnd(p.y, .97, 1.47)*step(a,-.5)*step(abs(p.x),.185), vec3(.17,.028,.02), .42, .05, .012, .35);
    put(c, bnd(p.y, .97, 1.44)*step(a,-.5)*step(.055+(p.y-.97)*.09, abs(p.x))*step(abs(p.x),.175), vec3(.03,.022,.022), .34, .05, .018, .25);
    put(c, bnd(p.y,.992,1.04)*step(a,-.5), vec3(.06,.03,.018), .45, .05, .024, .0);
    put(c, bnd(a,.42,1.12), mix(vec3(.05,.035,.03), vec3(.11,.075,.06), step(.5, fract(a*14.+p.z*6.))), .85, .0, .007, .2);
    float cr = pow(1.-abs(2.*vn(p*26.)-1.), 9.) * smoothstep(.1,.9,a);
    c.glow += g * cr * 1.6 * step(-.5,a) * step(a,1.5);
    c.glow += g * 1.6 * step(a,-.5) * (bnd(p.y,.97,1.44) * seam(abs(p.x), .055+(p.y-.97)*.09, .007) * step(0.,p.z) + bnd(p.y,.52,.96)*seam(p.z,-.03,.006)*step(.12,abs(p.x)));`,
  shade: `
    put(c, step(p.y, 1.545), vec3(.022,.018,.036), .62, .05, .008, .5);
    put(c, bnd(p.y,1.4,1.612)*step(a,-.5)*step(-.03,p.z), vec3(.03,.024,.05), .5, .1, .007, .4);
    put(c, bnd(p.y,.985,1.075)*step(a,-.5), vec3(.085,.035,.15), .7, .0, .014, 1.2);
    put(c, bnd(p.y,1.012,1.044)*step(a,-.5), vec3(.02,.014,.034), .45, .1, .02, .0);
    put(c, step(p.y,.985)*step(.42,p.y)*step(a,-.5), vec3(.022,.018,.034), .78, .0, .014, 1.3);
    put(c, step(p.y,.42)*step(a,-.5), vec3(.013,.012,.02), .34, .15, .016, .1);
    put(c, bnd(a,.38,1.05), vec3(.013,.012,.02), .3, .4, .015, .0);
    float s = step(a,-.5)*bnd(p.y,1.06,1.42)*seam(abs(p.x), .05+pow(abs(p.y-1.2),1.3)*.5, .006);
    s += bnd(a,.38,1.05)*seam(fract(a*5.),.5,.08) + step(a,-.5)*bnd(p.y,.1,.42)*seam(fract(p.y*11.),.5,.06)*step(0.,p.z);
    c.glow += g * s * 1.7;`,
  titan: `
    put(c, step(p.y, 1.02)*step(a,-.5), vec3(.055,.06,.05), .85, .0, .026, 1.7);
    put(c, step(p.y,.34)*step(a,-.5), vec3(.05,.035,.022), .55, .05, .012 + .02*smoothstep(.09,.16,p.y), .3);
    put(c, bnd(a,.92,1.4), vec3(.045,.032,.022), .6, .05, .008, .1);
    // Bracers laced round the forearms, banded at both ends.
    put(c, bnd(a,.6,1.), vec3(.075,.045,.027), .5, .05, .014, .15);
    put(c, bnd(a,.6,.635)+bnd(a,.965,1.), vec3(.16,.17,.18), .42, .7, .018, .0);
    // Sash round the waist, and the harness that carries the shoulder plates.
    put(c, bnd(p.y,.955,1.075)*step(a,-.5), vec3(.16,.062,.032), .8, .0, .014, 1.5);
    put(c, bnd(p.y,.997,1.037)*step(a,-.5), vec3(.045,.028,.018), .45, .05, .022, .0);
    float d = .849*(p.x-.01) - .528*(p.y-1.275), h = step(a,-.5)*bnd(p.y,1.07,1.56);
    put(c, h*step(abs(d),.031), vec3(.062,.036,.021), .5, .05, .011, .2);
    put(c, h*step(abs(d),.031)*step(.024,abs(d)), vec3(.03,.018,.011), .6, .05, .012, .0);
    float t = h*step(abs(d),.031)*seam(d,.0,.0045);
    // Ink bands on the bare arm, and a lit lace on each bracer.
    float arm = step(p.x,.0)*step(-.5,a);
    t += arm*(seam(a,.17,.014)+seam(a,.32,.014)+.6*seam(a,.245,.008)) + step(-.5,a)*seam(a,.8,.012);
    c.glow += g * t * 1.25;`,
  // A long white winter coat over navy, frost creeping up the gloves.
  frost: `
    float bd = step(a,-.5);
    put(c, step(p.y, 1.02)*bd, vec3(.045,.065,.12), .6, .0, .012, .7);
    put(c, step(p.y,.46)*bd, vec3(.42,.49,.56), .42, .05, .02, .15);
    put(c, bnd(p.y,.435,.485)*bd, vec3(.72,.78,.84), .95, .0, .036, .9);
    put(c, (bnd(p.y,.9,1.47)*bd + bnd(a,-.5,.66)), vec3(.46,.53,.6), .5, .05, .017, .45);
    put(c, bnd(p.y,.9,1.47)*bd*step(0.,p.z)*step(abs(p.x), .04+(p.y-.9)*.1), vec3(.05,.075,.14), .5, .1, .013, .4);
    put(c, bnd(p.y,.985,1.045)*bd, vec3(.03,.045,.085), .4, .15, .025, .0);
    put(c, bnd(a,.66,1.42), vec3(.04,.06,.11), .4, .1, .007, .15);
    put(c, bnd(a,.62,.72), vec3(.72,.78,.84), .95, .0, .024, .8);
    float cr = pow(1.-abs(2.*vn(p*24.)-1.), 12.) * smoothstep(.7,1.15,a) * step(a,1.5);
    float s = bd*bnd(p.y,.9,1.45)*step(0.,p.z)*seam(abs(p.x), .04+(p.y-.9)*.1, .006) + step(-.5,a)*step(a,.6)*seam(p.y,1.425,.005);
    s += bd*bnd(p.y,.1,.43)*step(.02,p.z)*seam(fract(p.y*9.),.5,.05)*step(abs(abs(p.x)-.115),.03);
    c.glow += g * (cr * 1.3 + s * .8);`,
  // Crossed robe and wide pleated trousers, black over blood red.
  ronin: `
    float bd = step(a,-.5), fr = step(0.,p.z);
    float pl = .75 + .35*step(.5, fract(atan(p.z, abs(p.x)-.11)*2.2));
    put(c, bnd(p.y,.17,1.04)*bd, vec3(.034,.03,.038)*pl, .88, .0, .02 + .03*smoothstep(.95,.3,p.y), 2.);
    put(c, step(p.y,.17)*bd, vec3(.16,.145,.125)*(.7+.5*step(.5,fract(p.y*26.))), .9, .0, .009, .2);
    float v = fr*step(1.2,p.y)*step(abs(p.x), (p.y-1.2)*.3);
    put(c, (bnd(p.y,1.02,1.5)*bd*(1.-v) + bnd(a,-.5,.5)), vec3(.2,.016,.02), .82, .0, .019 + .012*smoothstep(.1,.5,a), 1.2);
    put(c, bnd(p.y,1.05,1.5)*bd*fr*(1.-v)*step(abs(abs(p.x)-(p.y-1.2)*.3-.018), .018), vec3(.02,.018,.022), .6, .0, .024, .2);
    put(c, bnd(p.y,.965,1.1)*bd, vec3(.022,.02,.024), .7, .05, .03, .5);
    put(c, bnd(p.y,1.015,1.05)*bd, vec3(.32,.2,.05), .5, .3, .034, .1);
    put(c, bnd(a,.56,1.02), vec3(.022,.02,.025), .38, .35, .014, .1);
    put(c, bnd(a,.6,.63)+bnd(a,.76,.79)+bnd(a,.93,.96), vec3(.24,.02,.022), .5, .1, .019, .0);
    put(c, bnd(a,1.02,1.14), vec3(.16,.145,.125), .9, .0, .006, .2);
    float s = bd*seam(p.y,1.032,.006) + bd*bnd(p.y,.25,.95)*seam(p.z,-.02,.006)*step(.14,abs(p.x)) + step(-.5,a)*seam(a,.49,.012);
    c.glow += g * s * 1.5;`,
  // Rotten leather with bone showing through, arms bound in filthy bandage.
  reaver: `
    float bd = step(a,-.5), fr = step(0.,p.z), ax = abs(p.x);
    put(c, step(p.y, 1.03)*bd, vec3(.03,.029,.026), .92, .0, .02, 2.);
    put(c, step(p.y,.4)*bd, vec3(.025,.022,.018), .6, .1, .022, .5);
    put(c, bd*step(p.y,.4)*step(.5,fract(p.y*15.)), vec3(.075,.068,.055), .95, .0, .027, .4);
    put(c, (bnd(p.y,1.02,1.52)*bd + bnd(a,-.5,.2)), vec3(.026,.025,.024), .7, .05, .018, .9);
    float rib = seam(fract(p.y*15.5 - ax*1.9), .5, .2)*bnd(p.y,1.13,1.4)*step(.016,ax)*step(ax,.15)*bd*fr + bnd(p.y,1.16,1.4)*step(ax,.012)*bd*fr;
    put(c, step(.35,rib), vec3(.36,.32,.23), .7, .0, .025, .3);
    put(c, bnd(a,.3,1.16), mix(vec3(.13,.12,.095), vec3(.06,.055,.045), step(.62,fract(a*13. + p.z*3.))), 1., .0, .009, .5);
    float s = bd*bnd(p.y,1.1,1.42)*fr*seam(ax, .155, .006) + bnd(a,.3,1.16)*seam(fract(a*4.3+.2),.5,.03);
    c.glow += g * s * 1.1;`,
  // A dark jacket with circuits running through it, zipped to the neck, over plain black.
  msa: `
    float bd = step(a,-.5), fr = step(0.,p.z), ax = abs(p.x);
    put(c, step(p.y, 1.03)*bd, vec3(.028,.031,.04), .7, .0, .014, 1.);
    put(c, bnd(p.y,.46,.6)*bd*fr, vec3(.05,.055,.066), .4, .2, .02, .1);
    put(c, step(p.y,.3)*bd, vec3(.55,.58,.62), .42, .1, .02, .15);
    put(c, (bnd(p.y,1.0,1.5)*bd + bnd(a,-.5,.93)), vec3(.045,.05,.063), .42, .1, .017, .6);
    put(c, bnd(p.y,1.24,1.5)*bd*step(.07,ax) + bnd(a,-.5,.22), vec3(.52,.55,.6), .45, .1, .02, .3);
    put(c, bnd(p.y,1.0,1.5)*bd*fr*step(ax,.022), vec3(.012,.013,.018), .3, .4, .019, .0);
    put(c, bnd(p.y + p.z*.45, 1.462, 1.55)*bd*step(length(p.xz-vec2(0.,-.04)), .115), vec3(.03,.033,.042), .4, .1, .014, .1);
    put(c, bnd(p.y,.992,1.04)*bd, vec3(.014,.015,.02), .4, .2, .024, .0);
    put(c, bnd(a,.93,1.12), vec3(.014,.015,.02), .5, .1, .007, .1);
    // Tracks: straight runs that step sideways, with a dot at each corner.
    float run = step(.5, fract(p.y*3.3)), tx = ax - (.115 + .022*run), tk = bd*fr*bnd(p.y,1.05,1.42)*(seam(tx,.0,.0045) + seam(fract(p.y*3.3 + .5), .5, .014)*bnd(ax,.115,.137));
    tk += step(-.5,a)*step(a,.9)*seam(p.z, -.035 + .014*step(.5,fract(a*4.)), .0045);
    tk += bd*bnd(p.y,.62,.98)*seam(p.z,-.02,.005)*step(.12,ax) + bd*seam(p.y,.3,.007);
    c.glow += g * tk * 1.7;`,
  // An old teacher of wrestlers: blue cotton tied at the waist, a mustard shawl over one shoulder. No marks or symbols of any faith.
  baba: `
    float bd = step(a,-.5), fr = step(0.,p.z), ax = abs(p.x);
    float pl = .7 + .4*step(.45, fract(atan(p.z, abs(p.x)-.1)*2.6 + p.y*.6));
    put(c, bnd(p.y,.3 + .03*vn(p*18.),1.05)*bd, vec3(.035,.1,.24)*pl, .85, .0, .02 + .022*smoothstep(1.,.35,p.y), 2.);
    put(c, bnd(p.y,.3,.345)*bd, vec3(.62,.38,.08), .5, .35, .046, .2);
    put(c, bnd(p.y,.985,1.06)*bd, vec3(.5,.26,.03), .8, .0, .035, .9);
    float sl = (p.y-1.27) - p.x*1.05;
    put(c, bd*bnd(p.y,1.03,1.5)*step(-.13,sl)*step(sl,.12)*step(-.16,p.x), vec3(.52,.3,.045)*(.8+.35*step(.5,fract(sl*22.))), .85, .0, .022, 1.6);
    put(c, bd*bnd(p.y,1.03,1.5)*seam(sl,.112,.014)*step(-.16,p.x), vec3(.05,.12,.28), .7, .0, .025, .1);
    // Leather wraps on the wrists, a cord on each arm.
    put(c, bnd(a,.86,.93)+bnd(a,.05,.1), vec3(.16,.05,.02), .5, .1, .012, .2);`,
  // Porcelain, cracked and badly mended; a party dress nobody has washed for eighty years.
  doll: `
    float bd = step(a,-.5), ax = abs(p.x), fr = step(.02,p.z), head = step(1.49,p.y)*bd;
    float n1 = vn(p*vec3(15.,13.,15.)+vec3(3.,1.,0.)), cr = smoothstep(.975,.997, 1.-abs(2.*n1-1.)) * smoothstep(.42,.6, vn(p*5.+7.));
    put(c, 1., vec3(.86,.79,.71)*(.9+.14*vn(p*4.)), .2, .0, .0, -1.);
    // Rouge, a painted mouth with the corners drawn on too far, lashes under the eyes.
    float ch = head*fr*smoothstep(.024,.006, length(vec2(ax-.047,p.y-1.602))); c.col = mix(c.col, vec3(.72,.16,.13), ch*.6);
    float smile = 1.572 + pow(max(ax-.012,0.)*14., 2.)*.045;
    c.col = mix(c.col, vec3(.4,.02,.03), head*step(.06,p.z)*(1.-smoothstep(.0045,.0075,abs(p.y-1.574)))*step(ax,.017));
    c.col = mix(c.col, vec3(.16,.02,.02), head*step(.03,p.z)*(1.-smoothstep(.0008,.0022,abs(p.y-smile)))*bnd(ax,.012,.052));
    float jt = seam(a,.5,.02)+seam(a,.97,.022)+seam(a,.03,.02)+bd*(seam(p.y,.5,.008)+seam(p.y,.105,.008))+bd*seam(p.y+p.z*.45,1.463,.006);
    c.col *= (1.-.88*clamp(cr*1.2,0.,1.))*(1.-.8*clamp(jt,0.,1.)); c.rough = mix(c.rough,.8,clamp(cr+jt,0.,1.));
    c.glow += vec3(1.,.09,.05)*cr*max(0.,uGl-1.2)*2.4;
    float dirt = .55+.6*vn(p*11.);
    float st = step(.5,fract(p.y*17.)); put(c, step(p.y,.92)*step(.115,p.y)*bd*step(p.y,.47+.012*sin(p.x*90.)), mix(vec3(.42,.37,.31),vec3(.12,.02,.025),st)*dirt, .85, .0, .006, .4);
    put(c, step(p.y,1.04)*step(.53+.008*sin(p.x*140.),p.y)*bd, vec3(.055,.03,.034)*dirt, .92, .0, .016, 1.5);
    float nk = length(vec2(p.x, p.z+.03)), frill = .098 + .008*sin(atan(p.x,p.z)*26.);
    put(c, bnd(p.y,.99,1.56)*bd*max(step(p.y+p.z*.3,1.462), step(.075,nk)), vec3(.2,.018,.028)*dirt, .8, .0, .016, 1.1);
    put(c, bd*fr*bnd(p.y,1.04,1.44)*step(ax,.017+.005*sin(p.y*150.)), vec3(.42,.37,.3)*dirt, .85, .0, .021, .5);
    put(c, bd*bnd(p.y,1.42,1.56)*step(p.y+p.z*.3,1.482)*step(nk,frill), vec3(.42,.37,.3)*dirt, .85, .0, .024, .4);
    put(c, bnd(a,-.6,.26), vec3(.2,.018,.028)*dirt, .8, .0, .042*(1.-smoothstep(.0,.27,abs(a-.1)))+.012, 1.4);
    put(c, bnd(a,.225,.29), vec3(.55,.49,.4)*dirt, .85, .0, .022, .6);
    put(c, bnd(p.y,.985,1.045)*bd, vec3(.07,.012,.016), .5, .0, .024, .2);`,
  // Black lace to the throat, hands dipped in something that never washed off.
  hex: `
    float bd = step(a,-.5), fr = step(0.,p.z), ax = abs(p.x);
    put(c, step(p.y, 1.02)*bd, vec3(.016,.012,.018), .5, .05, .009, .5);
    put(c, step(p.y,.36)*bd, vec3(.012,.01,.014), .3, .2, .015, .1);
    put(c, bnd(p.y,1.0,1.485)*bd, vec3(.02,.012,.02), .75, .0, .012, .8);
    put(c, bnd(p.y,1.0,1.3)*bd, vec3(.045,.012,.03), .35, .1, .018, .5);
    put(c, bnd(a,-.5,.12), vec3(.02,.012,.02), .75, .0, .01, .8);
    put(c, step(.72 + .1*vn(p*30.), a), vec3(.012,.008,.012), .45, .1, .002, .0);
    put(c, bd*step(.045,p.z)*bnd(p.y,1.585 + .02*vn(p*60.),1.638)*step(abs(ax-.031), .0045), vec3(.008,.004,.008), .4, .0, .0, .0);
    float lace = bd*fr*bnd(p.y,1.03,1.3)*seam(ax, abs(fract(p.y*13.)-.5)*.09, .005);
    float vein = pow(1.-abs(2.*vn(p*26.)-1.), 14.) * smoothstep(.4,.72,a) * step(a,1.5);
    c.glow += g * (lace * 1.2 + vein * 1.1 + bd*seam(p.y,1.3,.005)*.8);`,
};

export function dress(mat, char, color, dims) {
  const u = {
    uGlowC: { value: new THREE.Color(color) }, uGlow: { value: 1 }, uFlash: { value: 0 }, uFlashC: { value: new THREE.Color('#fff') },
    uCloth, uNoise, uFine, uGl: null, uFade: { value: 0 }, uTime: { value: 0 }, uRim: { value: 1 }, uTone: { value: new THREE.Color(dims.tone ?? '#fff') },
  };
  u.uGl = u.uGlow;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    const fn = `${COMMON}
      Cloth wear(vec3 p, float a, vec3 g){ Cloth c = Cloth(0., vec3(0.), 1., 0., vec3(0.), 0., 0.); ${WEAR[char]} return c; }`;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aArm; varying vec3 vRest; varying float vArm;\n${fn}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest = position; vArm = aArm;
        // Toes tuck in, so the boot's own toe cap covers them.
        transformed += objectNormal * (aArm < -.5 && position.y < .08 ? (position.z > .015 ? -.016 : -.012) : wear(position, aArm, vec3(0.)).thick);${char === 'doll' ? `
        // A toy's chest is flat: nothing under the pinafore but cloth.
        if (aArm < -.5 && position.y > 1.0 && position.y < 1.46) transformed.z = min(transformed.z, .082 - .55 * position.x * position.x);` : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest; varying float vArm; uniform vec3 uGlowC, uFlashC, uTone; uniform float uFine, uGlow, uFlash, uFade, uTime, uRim; uniform sampler2D uCloth; vec4 gFab;\n${fn}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float fadeN = 0.;
        if (uFade > 0.) { fadeN = vn(vRest * 22. + uTime * 3.); if (fadeN < uFade) discard; }
        Cloth cl = wear(vRest, vArm, uGlowC); float v9 = vn(vRest * 9.);
        // Flat-wrap the fabric: round the body for the trunk and legs, along the sleeve for arms.
        vec2 fuv = vArm > -.5 ? vec2(vRest.x, vRest.y + vRest.z) : vec2(vRest.x + vRest.z * sign(vRest.x + .0001), vRest.y);
        gFab = texture2D(uCloth, fuv * 5.5) * 2. - 1.; float hide = step(cl.rough, .56);
        gFab.xy = mix(gFab.xy, (texture2D(uCloth, fuv * 3.4).ba * 2. - 1.), hide);
        float rawk = step(0., cl.fold); gFab.xy *= rawk; float weave = clamp(1. + (gFab.x + gFab.y) * .45, .45, 1.45);
        diffuseColor.rgb = mix(diffuseColor.rgb * uTone, cl.col * weave * mix(1., .72 + .5 * v9, rawk), cl.on);
        // Skin: blood close to the surface, and shade where the light can't get in.
        diffuseColor.rgb *= mix(vec3(1.) , vec3(1.03, .96, .93), (1. - cl.on) * v9);
        if (cl.on < .5) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.35, .5, .15))), diffuseColor.rgb, .74) * vec3(1.02, 1., 1.03);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor * .78 + gFab.x * .05, .3, 1.), clamp(cl.rough + (gFab.x) * .18, .15, 1.), cl.on);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = cl.on * cl.metal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          normal = normalize(mix(normal, nonPerturbedNormal, cl.on * .65));
          // Creases: bump from folded noise, stretched so it reads as hanging cloth.
          float hgt = (pow(vn(vRest * vec3(16., 7., 16.) + 3.), 2.) * .02 + vn(vRest * vec3(38., 15., 38.)) * .004);
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
          vec3 grad = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
          normal = normalize(max(abs(det), 1e-9) * normal - grad * max(cl.fold, 0.));
          // Threads and grain, on the surface's own axes.
          vec3 tx = normalize(cross(vec3(0., 1., 0.), normal) + 1e-4), ty = cross(normal, tx);
          normal = normalize(normal + (tx * gFab.x + ty * gFab.y) * .55 * cl.on);
          // Pores and fine lines on bare skin.
          if (uFine > .5 && cl.on < .5) { vec2 po = texture2D(uCloth, fuv * 17.).ba * 2. - 1.; float near = smoothstep(7., 2.2, vViewPosition.z); normal = normalize(normal + (tx * po.x + ty * po.y) * .2 * near); }
        }`)
      // Skin lets light in: the edge of a shadow glows faintly red instead of going grey.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (uFine > .5 && cl.on < .5) { vec3 al = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.02)); float L = dot(al, vec3(.333)); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.09, .024, .012) * smoothstep(0., .22, L) * (1. - smoothstep(.22, .9, L)) + diffuseColor.rgb * vec3(.03, .014, .01) * (1. - smoothstep(0., .22, L)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rim = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 3.);
        totalEmissiveRadiance += cl.glow * (uGlow * .3) + uGlowC * rim * (-.045 + .1 * uGlow) * uRim + (1. - cl.on) * diffuseColor.rgb * vec3(.16, .05, .03) * rim + uFlashC * uFlash * (.07 + rim * 1.2);
        if (uFade > 0.) totalEmissiveRadiance += uGlowC * 6. * smoothstep(uFade + .09, uFade, fadeN);`);
  };
  mat.customProgramCacheKey = () => `wear-${char}`;
  mat.userData.u = u;
  return u;
}

// Marks which vertices are arm, and how far along it they are.
export function armAttribute(mesh, dims) {
  const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const isArm = mesh.skeleton.bones.map(b => /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/.test(b.name));
  const out = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (isArm[si.getComponent(i, k)]) w += sw.getComponent(i, k);
    out[i] = w > 0.5 ? (Math.abs(pos.getX(i)) - dims.shoulder) / (dims.wrist - dims.shoulder) : -1;
  }
  g.setAttribute('aArm', new THREE.BufferAttribute(out, 1));
}

const M = (color, rough, metal, extra) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const lit = (c, k = 1.3) => new THREE.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: k });

// Armour, placed in rest-pose world space and then parented to the named bone.
export function armour(char, color, d) {
  const steel = M('#7f8b9a', 0.5, 0.75), dark = M('#1a1d24', 0.42, 0.7), glow = lit(color), leather = M('#2a1c13', 0.65, 0.05);
  const out = [], add = (bone, geo, mat, x, y, z, s = [1, 1, 1], r = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(...s); m.rotation.set(...r); m.castShadow = true; out.push([bone, m]); return m;
  };
  const dome = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), ring = new THREE.TorusGeometry(1, 0.12, 8, 28), box = new THREE.BoxGeometry(1, 1, 1);
  const both = f => { f('l', 1); f('r', -1); };
  const sh = d.shoulder, sy = d.shoulderY, el = (d.shoulder + d.wrist) / 2;
  const fem = d.head <= 1.58;
  const knees = mat => both((s, k) => { add(`calf_${s}`, dome, mat, k * 0.112, 0.53, fem ? 0.006 : 0.03, [fem ? 0.043 : 0.05, 0.026, fem ? 0.056 : 0.07], [Math.PI / 2, 0, 0]); add(`calf_${s}`, dome, mat, k * 0.112, 0.47, fem ? -0.004 : 0.018, [fem ? 0.036 : 0.042, 0.022, fem ? 0.048 : 0.06], [Math.PI / 2 + 0.1, 0, 0]); });
  // Boots over the bare feet: heel and sole on the foot bone, toe cap on the ball so it bends.
  const boot = { volt: M('#12151c', 0.35, 0.2), ember: M('#1b1210', 0.4, 0.1), shade: M('#0b0a10', 0.35, 0.3), titan: M('#2b1e14', 0.6, 0.05), frost: M('#aebbc6', 0.45, 0.05), ronin: M('#15120f', 0.75, 0), reaver: M('#171411', 0.7, 0.1), hex: M('#0d0a0f', 0.35, 0.2), msa: M('#c3c9d1', 0.4, 0.05), baba: M('#5a3a22', 0.7, 0), doll: M('#0c090a', 0.12, 0.1) }[char];
  const sole = char === 'volt' ? M('#cdd6de', 0.5, 0) : M('#08080a', 0.7, 0), k0 = d.head > 1.58 ? 1 : 0.92, ball = new THREE.SphereGeometry(1, 20, 14);
  both((s, k) => {
    const x = k * 0.117;
    add(`foot_${s}`, ball, boot, x, 0.058, -0.055, [0.054 * k0, 0.06, 0.098 * k0]);
    add(`foot_${s}`, ball, boot, x, 0.052, 0.02, [0.053 * k0, 0.05, 0.09 * k0]);
    add(`ball_${s}`, ball, boot, x + k * 0.004, 0.038, 0.09, [0.056 * k0, 0.04, 0.072 * k0]);
    add(`foot_${s}`, box, sole, x, 0.008, -0.045, [0.088 * k0, 0.026, 0.2 * k0]);
    add(`ball_${s}`, box, sole, x + k * 0.004, 0.008, 0.09, [0.092 * k0, 0.024, 0.115 * k0]);
  });
  if (char === 'volt') {
    both((s, k) => {
      add(`upperarm_${s}`, dome, steel, k * (sh + 0.035), sy + 0.02, -0.06, [0.088, 0.07, 0.088], [0, 0, -k * 0.5]);
      add(`upperarm_${s}`, ring, glow, k * (sh + 0.05), sy + 0.024, -0.06, [0.08, 0.08, 0.05], [Math.PI / 2, -k * 0.5, 0]);
    });
    add('pelvis', box, glow, 0, 1.015, 0.114, [0.05, 0.03, 0.02]); knees(dark);
  } else if (char === 'ember') {
    add('upperarm_l', dome, dark, sh + 0.02, sy + 0.012, -0.05, [0.08, 0.066, 0.08], [0, 0, -0.5]);
    add('upperarm_l', dome, dark, sh + 0.065, sy - 0.005, -0.05, [0.07, 0.056, 0.072], [0, 0, -0.75]);
    add('pelvis', new THREE.CylinderGeometry(0.03, 0.03, 0.02, 20), glow, 0, 1.015, 0.108, [1, 1, 1], [Math.PI / 2, 0, 0]);
    knees(dark);
    both((s, k) => add(`lowerarm_${s}`, ring, glow, k * (d.wrist - 0.02), sy, -0.055, [0.036, 0.036, 0.05], [0, Math.PI / 2, 0]));
  } else if (char === 'shade') {
    // Hood, open at the face.
    const cloth = M('#151022', 0.85, 0, { side: THREE.DoubleSide, forceSinglePass: true });
    add('Head', new THREE.SphereGeometry(1, 28, 20, Math.PI * 0.5 + 0.78, Math.PI * 2 - 1.56, 0, Math.PI * 0.72), cloth, 0, d.head + 0.075, -0.018, [0.114, 0.15, 0.134], [-0.12, 0, 0]);
    add('spine_03', ring, cloth, 0, 1.475, -0.03, [0.1, 0.092, 0.42], [Math.PI / 2 - 0.2, 0, 0]);
    both((s, k) => {
      add(`upperarm_${s}`, dome, dark, k * (sh + 0.025), sy + 0.012, -0.05, [0.072, 0.056, 0.074], [0, 0, -k * 0.5]);
      const b = add(`lowerarm_${s}`, new THREE.ConeGeometry(1, 1, 4), lit(color, 4), k * (d.wrist + 0.2), sy + 0.045, -0.05, [0.02, 0.46, 0.006], [0, 0, -k * Math.PI / 2]);
      b.userData.blade = true; b.castShadow = false;
    });
  } else if (char === 'frost') {
    const fur = M('#d3dee8', 1, 0, { flatShading: true }), ice = M('#a9dcf5', 0.12, 0.15, { emissive: color, emissiveIntensity: 0.22, flatShading: true }), spike = new THREE.ConeGeometry(1, 1, 5), tuft = new THREE.IcosahedronGeometry(1, 1);
    // Fur collar: a ring of tufts, open at the throat.
    for (let i = 0; i < 15; i++) { const g = 0.55 + i / 14 * (Math.PI * 2 - 1.1), s = Math.sin(g), z = Math.cos(g); add('spine_03', tuft, fur, s * 0.112, 1.452 + (1 - z) * 0.012, -0.03 + z * 0.088, [0.04, 0.036, 0.038].map(v => v * (0.55 + 0.45 * Math.min(1, Math.min(i, 14 - i) / 3))), [i, i * 2, 0]); }
    // Crystals growing out of one shoulder, a few on the other.
    for (const [x, y, z, r, h, tilt, turn] of [[0.0, 0.05, -0.05, 0.026, 0.15, -0.35, 0], [0.045, 0.045, -0.075, 0.021, 0.12, -0.75, -0.3], [0.035, 0.04, -0.015, 0.018, 0.095, -0.6, 0.5], [0.08, 0.03, -0.045, 0.015, 0.075, -1.0, 0]]) add('upperarm_l', spike, ice, sh + x, sy + y, z, [r, h, r], [turn, 0, tilt]);
    for (const [x, y, z, r, h, tilt] of [[0.02, 0.045, -0.05, 0.018, 0.09, 0.5], [0.055, 0.035, -0.06, 0.014, 0.065, 0.85]]) add('upperarm_r', spike, ice, -sh - x, sy + y, z, [r, h, r], [0, 0, tilt]);
    // A thin crown of ice over the brow.
    for (const [g, h] of [[0, 0.06], [0.34, 0.042], [-0.34, 0.042], [0.64, 0.03], [-0.64, 0.03]]) add('Head', spike, ice, Math.sin(g) * 0.088, d.head + 0.148 + h * 0.35, -0.012 + Math.cos(g) * 0.105, [0.008, h, 0.008], [0.12 * Math.cos(g), 0, -0.25 * Math.sin(g)]);
    add('pelvis', new THREE.OctahedronGeometry(1), ice, 0, 1.015, 0.112, [0.022, 0.03, 0.014]);
  } else if (char === 'reaver') {
    const iron = M('#34312d', 0.45, 0.85), rag = M('#14130f', 1, 0, { side: THREE.DoubleSide, forceSinglePass: true }), eye = lit(color, 6), H = d.head;
    // A skull beaten out of iron, worn under a hood.
    add('Head', skull(), M('#ffffff', 0.6, 0.25, { vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true }), 0, H + 0.07, 0.006, [0.094, 0.14, 0.134]);
    both((s, k) => {
      add('Head', ball, eye, k * 0.036, H + 0.089, 0.108, [0.0085, 0.006, 0.006], [0, 0, k * 0.3]);
      add(`upperarm_${s}`, dome, iron, k * (sh + 0.03), sy + 0.02, -0.05, [0.085, 0.07, 0.09], [0, 0, -k * 0.45]);
      add(`upperarm_${s}`, mergeGeometries([[0, 0.12, 0, 0.11], [0.045, 0.085, 0.7, 0.085], [-0.035, 0.1, -0.35, 0.09]].map(([x, y, r, l]) => new THREE.ConeGeometry(0.013, l, 6).rotateZ(-k * r).translate(k * x, y - 0.03, 0))), iron, k * (sh + 0.03), sy + 0.02, -0.05);
    });
    add('Head', new THREE.SphereGeometry(1, 30, 22, Math.PI * 0.5 + 0.86, Math.PI * 2 - 1.72, 0, Math.PI * 0.76), rag, 0, H + 0.085, -0.012, [0.126, 0.172, 0.15], [-0.1, 0, 0]);
    add('Head', new THREE.ConeGeometry(0.075, 0.16, 12, 1, true), rag, 0, H + 0.2, -0.105, [1, 1, 0.8], [-2.1, 0, 0]);
    add('spine_03', ring, rag, 0, 1.51, -0.03, [0.125, 0.115, 0.6], [Math.PI / 2 - 0.2, 0, 0]);
    // Chains: twice round the waist, once across the chest.
    add('pelvis', mergeGeometries([loop(26, g => new THREE.Vector3(Math.sin(g) * 0.176, 1.02 + Math.sin(g + 0.6) * 0.022, Math.cos(g) * 0.135 - 0.005)), loop(26, g => new THREE.Vector3(Math.sin(g) * 0.18, 0.985 - Math.cos(g - 0.7) * 0.03, Math.cos(g) * 0.142 - 0.005))]), iron, 0, 0, 0);
    add('spine_02', loop(30, g => new THREE.Vector3(Math.sin(g) * 0.186, 1.27 + Math.sin(g) * 0.165, Math.cos(g) * 0.15 + 0.004)), iron, 0, 0, 0);
  } else if (char === 'msa') {
    const H = d.head, frame = M('#101216', 0.25, 0.7), lens = new THREE.MeshPhysicalMaterial({ color: '#0d0f14', roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.5, emissive: color, emissiveIntensity: 0.28, clearcoat: 1 }), white = M('#cfd5dc', 0.35, 0.2);
    // Glasses: two rounded lenses in a thin frame, a bridge, arms back to the ears, and a read-out along the top edge.
    const pane = new THREE.Shape(), w = 0.027, t = 0.018, r = 0.009; pane.moveTo(-w + r, -t); pane.lineTo(w - r, -t); pane.quadraticCurveTo(w, -t, w, -t + r); pane.lineTo(w, t - r); pane.quadraticCurveTo(w, t, w - r, t); pane.lineTo(-w + r, t); pane.quadraticCurveTo(-w, t, -w, t - r); pane.lineTo(-w, -t + r); pane.quadraticCurveTo(-w, -t, -w + r, -t);
    const edge = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pane.getPoints(6).slice(0, -1).map(p => new THREE.Vector3(p.x, p.y, 0)), true), 48, 0.0026, 6), gy = H + 0.086, gz = 0.128;
    both((s, k) => {
      add('Head', new THREE.ShapeGeometry(pane, 6), lens, k * 0.034, gy, gz, [1, 1, 1], [0, k * 0.16, 0]).castShadow = false; add('Head', edge, frame, k * 0.034, gy, gz, [1, 1, 1], [0, k * 0.16, 0]);
      add('Head', box, frame, k * 0.074, gy + 0.008, 0.062, [0.003, 0.007, 0.125], [0, -k * 0.1, 0]); add('Head', box, glow, k * 0.034, gy + 0.0195, gz + 0.0012, [0.034, 0.0022, 0.002], [0, k * 0.16, 0]);
      add(`upperarm_${s}`, dome, white, k * (sh + 0.03), sy + 0.02, -0.055, [0.078, 0.058, 0.082], [0, 0, -k * 0.5]); add(`upperarm_${s}`, box, glow, k * (sh + 0.066), sy + 0.056, -0.055, [0.012, 0.006, 0.07], [0, 0, -k * 0.6]);
    });
    add('Head', box, frame, 0, gy + 0.005, gz + 0.004, [0.016, 0.004, 0.004]);
    // An earpiece with a small light, and a screen on the left wrist.
    add('Head', new THREE.CylinderGeometry(0.022, 0.024, 0.016, 18), frame, 0.083, H + 0.075, -0.004, [1, 1, 1], [0, 0, Math.PI / 2]); add('Head', new THREE.CylinderGeometry(0.009, 0.009, 0.018, 12), glow, 0.085, H + 0.075, -0.004, [1, 1, 1], [0, 0, Math.PI / 2]);
    add('lowerarm_l', new THREE.CylinderGeometry(0.043, 0.047, 0.12, 14), white, d.wrist - 0.09, sy, -0.055, [1, 1, 1], [0, 0, Math.PI / 2]); add('lowerarm_l', box, glow, d.wrist - 0.09, sy + 0.046, -0.055, [0.075, 0.004, 0.042]);
    add('pelvis', box, frame, 0, 1.015, 0.118, [0.055, 0.032, 0.014]); add('pelvis', box, glow, 0, 1.015, 0.127, [0.034, 0.008, 0.004]); knees(white);
  } else if (char === 'baba') {
    const H = d.head, grey = M('#a9a49b', 0.95, 0), pale = M('#cfcac0', 0.95, 0), bead = M('#4a1d0d', 0.45, 0.05), brass = M('#b98a35', 0.35, 0.9), lock = (pts, r) => horn(pts, r);
    // Matted hair wound into a great knot, a few locks left hanging, and a beard down to the chest.
    add('Head', mergeGeometries([new THREE.TorusGeometry(0.052, 0.03, 8, 20).rotateX(Math.PI / 2).translate(0, H + 0.215, -0.045), new THREE.TorusGeometry(0.036, 0.027, 8, 18).rotateX(Math.PI / 2).translate(0.006, H + 0.258, -0.05), new THREE.SphereGeometry(0.036, 14, 10).translate(0.002, H + 0.292, -0.052)]), grey, 0, 0, 0);
    add('Head', new THREE.TorusGeometry(0.06, 0.0085, 6, 26), bead, 0, H + 0.236, -0.047, [1, 1, 1], [Math.PI / 2, 0, 0]);
    both((s, k) => add('Head', mergeGeometries([[0.086, 0.1, -0.03, 0.12, -0.2, 0.0], [0.08, 0.09, -0.075, 0.13, -0.23, -0.06], [0.05, 0.08, -0.115, 0.075, -0.25, -0.13], [0.018, 0.09, -0.125, 0.03, -0.24, -0.15]].map(([x, y, z, x2, y2, z2]) => lock([[k * x, H + y, z], [k * (x + 0.018), H - 0.02, z - 0.012], [k * x2, H + y2 * 0.6, z2], [k * (x2 - 0.004), H + y2, z2 + 0.01]], 0.016))), grey, 0, 0, 0));
    add('Head', mergeGeometries([[0, 0.05, 0.27], [0.03, 0.036, 0.22], [-0.03, 0.036, 0.23], [0.055, 0.024, 0.15], [-0.055, 0.024, 0.15]].map(([x, r, l]) => lock([[x * 0.9, H + 0.03, 0.085 - Math.abs(x) * 0.5], [x, H - 0.03, 0.115 - Math.abs(x) * 0.4], [x * 0.7, H - l * 0.6, 0.15 - Math.abs(x) * 0.3], [x * 0.3, H - l, 0.16]], r))), pale, 0, 0, 0);
    both((s, k) => add('Head', lock([[k * 0.006, H + 0.049, 0.122], [k * 0.034, H + 0.044, 0.116], [k * 0.062, H + 0.012, 0.092], [k * 0.072, H - 0.05, 0.078]], 0.0115), pale, 0, 0, 0));
    // A string of plain wooden beads, and a marigold garland below it.
    const strand = (n, r, w, drop, mat, geo) => add('spine_03', mergeGeometries(Array.from({ length: n }, (_, i) => { const g = i / n * 6.2832, f = (1 + Math.cos(g)) / 2; return geo(r * (0.85 + 0.3 * (i % 2))).translate(Math.sin(g) * w, 1.5 - f * f * drop, -0.045 + Math.cos(g) * 0.1 + f * f * 0.105); })), mat, 0, 0, 0);
    strand(40, 0.0125, 0.112, 0.2, bead, r => new THREE.SphereGeometry(r, 8, 6)); strand(34, 0.024, 0.135, 0.36, M('#e8790c', 0.9, 0, { flatShading: true }), r => new THREE.IcosahedronGeometry(r, 1));
    // Water pot on the hip, brass bands on the arms.
    add('pelvis', new THREE.SphereGeometry(0.052, 16, 12), brass, 0.19, 0.93, 0.0, [1, 0.9, 1]); add('pelvis', new THREE.CylinderGeometry(0.03, 0.022, 0.04, 14), brass, 0.19, 0.985, 0);
    both((s, k) => add(`lowerarm_${s}`, ring, brass, k * (d.wrist - 0.05), sy, -0.055, [0.035, 0.035, 0.06], [0, Math.PI / 2, 0]));
  } else if (char === 'doll') {
    const H = d.head, silk = M('#7a0f18', 0.6, 0, { side: THREE.DoubleSide, forceSinglePass: true }), hair = M('#4a2413', 0.55, 0.05), lace = M('#c9bca4', 0.95, 0, { side: THREE.DoubleSide, forceSinglePass: true }), jet = M('#0a0809', 0.1, 0.2);
    // Stiff ringlets, wound round and round, and a silk bow over each ear that has seen better days.
    const curl = (r, l, w) => { const P = Array.from({ length: 34 }, (_, i) => { const u = i / 33, g = u * w; return new THREE.Vector3(Math.cos(g) * r * (1 - u * 0.35), -u * l, Math.sin(g) * r * (1 - u * 0.35)); }); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 60, r * 0.62, 6); };
    both((s, k) => {
      add('Head', mergeGeometries([[0.092, 0.115, -0.02, 0.019, 0.21], [0.098, 0.105, -0.058, 0.018, 0.24], [0.08, 0.1, -0.094, 0.018, 0.22]].map(([x, y, z, r, l], i) => curl(r, l, k * (15 + i * 2)).translate(k * x, H + y, z))), hair, 0, 0, 0);
      const wing = new THREE.ConeGeometry(0.034, 0.075, 5, 1, true).scale(1, 1, 0.5); add('Head', mergeGeometries([wing.clone().rotateZ(k * 1.25).translate(-0.036, 0.012, 0), wing.clone().rotateZ(-k * 1.25).scale(1, 1, 1).translate(0.036, 0.012, 0), new THREE.SphereGeometry(0.014, 10, 8)]), silk, k * 0.096, H + 0.152, -0.012, [1, 1, 1], [0, k * 1.1, k * 0.25]);
    });
    // Lace at the throat, buttons down the front; the top one is missing.
    for (let i = 0; i < 16; i++) { const g = i / 16 * 6.283; add('spine_03', new THREE.ConeGeometry(0.03, 0.05, 4, 1, true), lace, Math.sin(g) * 0.088, 1.448 - 0.012 * Math.cos(g), -0.035 + Math.cos(g) * 0.082, [1, 1, 0.45], [1.15 * Math.cos(g), 0, -1.15 * Math.sin(g)]); }
    // A stiff toy pinafore: one flat bib from the collar to the waist, frilled down both sides and sewn up where it tore.
    const bibR = y => 0.136 - 0.2 * Math.max(0, y - 1.34) + 0.12 * Math.max(0, 1.2 - y), bibW = y => 0.9 - Math.max(0, 1.2 - y) * 1.5, bib = new THREE.PlaneGeometry(1, 1, 18, 14), bp = bib.attributes.position;
    const onBib = (u, y, o = 0) => { const g = u * bibW(y), r = bibR(y) + o; return [Math.sin(g) * r * 1.1, y, Math.cos(g) * r - 0.008]; };
    for (let i = 0; i < bp.count; i++) bp.setXYZ(i, ...onBib(bp.getX(i) * 2, 1.235 + bp.getY(i) * 0.41)); bib.computeVertexNormals();
    const apron = M('#8fa3bd', 0.95, 0, { side: THREE.DoubleSide, forceSinglePass: true }), thread = M('#5a0a10', 0.8, 0);
    add('spine_03', bib, apron, 0, 0, 0);
    add('spine_03', mergeGeometries([-1, 1].flatMap(u => Array.from({ length: 12 }, (_, i) => { const y = 1.05 + i * 0.034, p = onBib(u, y, 0.004); return new THREE.ConeGeometry(0.026, 0.046, 4, 1, true).scale(1, 1, 0.4).rotateZ(-u * 1.35).rotateY(u * 0.6).translate(p[0] + u * 0.012, y, p[2]); }))), lace, 0, 0, 0);
    add('spine_03', mergeGeometries(Array.from({ length: 6 }, (_, i) => { const p = onBib(-0.62 + i * 0.13, 1.17 + i * 0.02, 0.003); return new THREE.BoxGeometry(0.004, 0.026, 0.003).rotateZ(0.5).rotateY(p[0] * 5).translate(...p); })), thread, 0, 0, 0);
    for (const y of [1.36, 1.29, 1.22]) { const p = onBib(0.02 * Math.sin(y * 90), y, 0.004); add('spine_03', ball, jet, ...p, [0.012, 0.012, 0.007]); }
  } else if (char === 'hex') {
    const horns = M('#120c10', 0.32, 0.25), H = d.head, thorn = new THREE.ConeGeometry(0.008, 0.05, 5);
    // Two long horns and a ring of thorns.
    both((s, k) => { add('Head', horn([[k * 0.05, H + 0.17, 0.0], [k * 0.105, H + 0.235, -0.03], [k * 0.145, H + 0.32, -0.02], [k * 0.12, H + 0.41, 0.025]], 0.021), horns, 0, 0, 0); });
    add('Head', mergeGeometries([horn([[-0.082, H + 0.15, 0.02], [-0.05, H + 0.163, 0.082], [0, H + 0.166, 0.1], [0.05, H + 0.163, 0.082], [0.09, H + 0.15, 0.01]], 0.0065), ...[-0.055, -0.028, 0, 0.028, 0.055].map((x, i) => thorn.clone().rotateZ(-x * 7).translate(x, H + 0.186 + (i === 2 ? 0.006 : 0), 0.097 - x * x * 9))]), horns, 0, 0, 0);
    add('Head', new THREE.OctahedronGeometry(1), lit(color, 3), 0, H + 0.158, 0.106, [0.0085, 0.015, 0.006]);
    // Torn collar standing up behind the neck.
    const lace = M('#0b070c', 0.8, 0, { side: THREE.DoubleSide, forceSinglePass: true }); for (let i = 0; i < 7; i++) { const g = Math.PI + (i - 3) * 0.42, h = 0.13 - Math.abs(i - 3) * 0.018; add('spine_03', new THREE.ConeGeometry(0.036, h, 3, 1, true), lace, Math.sin(g) * 0.088, 1.45 + h / 2, -0.03 + Math.cos(g) * 0.075, [1, 1, 0.35], [-0.4 * -Math.cos(g), g, 0]); }
    both((s, k) => { for (let i = 0; i < 4; i++) add(`upperarm_${s}`, thorn, horns, k * (sh + 0.012 + i * 0.022), sy + 0.045 - i * 0.004, -0.045, [1.1, 0.9 + (i === 1) * 0.5, 1.1], [0, 0, -k * (0.1 + i * 0.22)]); });
  } else if (char === 'ronin') {
    const lacquer = M('#7c0d14', 0.3, 0.25), black = M('#121014', 0.35, 0.4), hair = M('#17120f', 0.6, 0), band = M('#a3121b', 0.8, 0);
    // Layered shoulder plates, laced one under the other.
    both((s, k) => { for (let i = 0; i < 4; i++) { const x = k * (sh - 0.005 + i * 0.043), y = sy + 0.068 - i * 0.004; add(`upperarm_${s}`, box, i % 2 ? black : lacquer, x, y, -0.055, [0.05, 0.012, 0.15 - i * 0.006], [0, 0, -k * 0.2]); add(`upperarm_${s}`, box, i % 2 ? black : lacquer, x, y - 0.032, 0.024 - i * 0.002, [0.05, 0.055, 0.01], [0.35, 0, -k * 0.2]); add(`upperarm_${s}`, box, i % 2 ? black : lacquer, x, y - 0.032, -0.134 + i * 0.002, [0.05, 0.055, 0.01], [-0.35, 0, -k * 0.2]); } });
    // Topknot, and a headband tied behind.
    add('Head', ball, hair, 0, d.head + 0.235, -0.075, [0.03, 0.036, 0.034]); add('Head', new THREE.CylinderGeometry(0.02, 0.026, 0.03, 12), band, 0, d.head + 0.212, -0.062, [1, 1, 1], [-0.4, 0, 0]);
    add('Head', new THREE.TorusGeometry(1, 0.075, 6, 36), band, 0, d.head + 0.128, -0.012, [0.0885, 0.113, 0.16], [Math.PI / 2 - 0.1, 0, 0]); add('Head', ball, band, 0, d.head + 0.112, -0.137, [0.018, 0.014, 0.012]);
    // The scabbard stays on the hip whether or not the sword is in it.
    const [x, y, z] = [0.148, 0.99, 0.02], dir = new THREE.Vector3(0.12, -0.42, -0.9).normalize(), saya = add('pelvis', new THREE.CylinderGeometry(0.017, 0.013, 0.72, 10), black, x + dir.x * 0.4, y + dir.y * 0.4, z + dir.z * 0.4); saya.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    const cap = add('pelvis', new THREE.CylinderGeometry(0.0195, 0.0195, 0.03, 10), band, x + dir.x * 0.2, y + dir.y * 0.2, z + dir.z * 0.2); cap.quaternion.copy(saya.quaternion);
  } else {
    // Three plates, each tucked under the one above, edged in darker iron.
    const iron = M('#5d646d', 0.52, 0.75), rim = M('#2b2622', 0.55, 0.5);
    for (const [x, y, w, t, r] of [[0.115, -0.022, 0.082, 0.05, -1.05], [0.07, 0, 0.096, 0.06, -0.8], [0.02, 0.018, 0.106, 0.072, -0.5]]) {
      add('upperarm_l', dome, iron, sh + x, sy + y, -0.055, [w, t, w * 1.02], [0, 0, r]);
      const e = add('upperarm_l', ring, rim, sh + x, sy + y, -0.055, [w * 0.985, w, 0.055], [Math.PI / 2, 0, 0]); e.rotation.set(0, 0, r); e.rotateX(Math.PI / 2);
    }
    add('pelvis', new THREE.CylinderGeometry(0.036, 0.04, 0.018, 8), iron, 0, 1.015, 0.122, [1, 1, 1], [Math.PI / 2, 0, 0]);
    add('pelvis', new THREE.CylinderGeometry(0.013, 0.013, 0.022, 16), glow, 0, 1.015, 0.122, [1, 1, 1], [Math.PI / 2, 0, 0]);
    add('pelvis', ball, M('#6e3a22', 0.85, 0), -0.165, 1.008, -0.012, [0.024, 0.032, 0.045]);
    knees(iron);
  }
  return out;
}
