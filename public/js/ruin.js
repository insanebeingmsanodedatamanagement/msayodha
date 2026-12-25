// How a beaten fighter comes apart: the whole figure (skin, hair, armour, weapon, cloth) turns to ash, ice or stone, then breaks away.
import * as THREE from 'three';

const HEAD = `uniform vec2 uRu; uniform vec4 uRuD, uRuP; uniform vec3 uRuT, uRuC; uniform float uRuK; varying vec3 vRu;
  float ruH(vec3 p){ p = fract(p*.3183099 + .1); p *= 17.; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
  float ruN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3. - 2.*f);
    return mix(mix(mix(ruH(i), ruH(i + vec3(1,0,0)), f.x), mix(ruH(i + vec3(0,1,0)), ruH(i + vec3(1,1,0)), f.x), f.y), mix(mix(ruH(i + vec3(0,0,1)), ruH(i + vec3(1,0,1)), f.x), mix(ruH(i + vec3(0,1,1)), ruH(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const BODY = `if (uRu.x > 0. || uRu.y > 0.) {
    float n = ruN(vRu*uRuP.x)*.65 + ruN(vRu*uRuP.x*2.7)*.35; n = mix(n, ruH(vec3(floor(vRu.y*28.), floor(uRuP.w*18.), 1.)), uRuP.y);
    float o = clamp(dot(vRu, uRuD.xyz) + uRuD.w, 0., 1.)*.72 + n*.28, d = uRu.y*1.08; if (o < d) discard;
    float t = smoothstep(0., .05, uRu.x*1.1 - o);
    diffuseColor.rgb = mix(diffuseColor.rgb, uRuT*(.5 + .8*n), t); roughnessFactor = mix(roughnessFactor, uRuP.z, t); metalnessFactor *= 1. - t; totalEmissiveRadiance *= 1. - t;
    totalEmissiveRadiance += uRuC*((1. - smoothstep(0., .045, o - d))*step(.001, uRu.y)*4. + t*uRuK*pow(1. - abs(2.*n - 1.), 14.)*2.5);
  }`;

export const ruin = () => ({ uRu: { value: new THREE.Vector2() }, uRuD: { value: new THREE.Vector4(0, 0.74, 0, 0) }, uRuP: { value: new THREE.Vector4(16, 0, 1, 0) }, uRuT: { value: new THREE.Color() }, uRuC: { value: new THREE.Color() }, uRuK: { value: 0 } });
// Teach a material to come apart, on top of whatever it already does.
export function ruinable(mat, u) {
  const was = mat.onBeforeCompile, key = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey() : 'plain';
  mat.onBeforeCompile = (s, r) => {
    was.call(mat, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRu;').replace('#include <project_vertex>', '#include <project_vertex>\nvRu = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <lights_physical_fragment>', BODY + '\n#include <lights_physical_fragment>');
  };
  mat.customProgramCacheKey = () => `ruin-${key}`; return mat;
}
