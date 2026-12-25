// Joins the many small pieces of a fighter into a few meshes. Looks identical; the graphics chip gets a third of the work orders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M4 = new THREE.Matrix4(), look = m => [m.type, m.color?.getHex(), m.roughness, m.metalness, m.emissive?.getHex(), m.emissiveIntensity, m.flatShading, m.side, m.transparent, m.opacity, m.depthWrite, m.blending].join();
const plain = o => o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !o.children.length && !Array.isArray(o.material) && !o.material.map && !Object.hasOwn(o.material, 'onBeforeCompile') && (o.material.isMeshStandardMaterial || o.material.isMeshBasicMaterial);
// A copy with only position and normal, always indexed, moved to where the piece sits.
function baked(o, m) {
  const g = new THREE.BufferGeometry(), s = o.geometry, n = s.attributes.position.count; g.setAttribute('position', s.attributes.position.clone()); if (!s.attributes.normal) { const c = s.clone(); c.computeVertexNormals(); g.setAttribute('normal', c.attributes.normal); } else g.setAttribute('normal', s.attributes.normal.clone());
  const ix = s.index ? Array.from(s.index.array) : Array.from({ length: n }, (_, i) => i); if (m.determinant() < 0) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
  g.setIndex(ix); return g.applyMatrix4(m);
}
const groups = (list, key) => { const by = new Map(); for (const o of list) { const k = key(o); by.has(k) ? by.get(k).push(o) : by.set(k, [o]); } return by.values(); };

// Pieces that never move against each other: a weapon.
export function fuse(group) {
  for (const set of groups(group.children.filter(plain), o => `${look(o.material)},${o.castShadow},${!!o.userData.light}`)) {
    if (set.length < 2) continue; const m = new THREE.Mesh(mergeGeometries(set.map(o => { o.updateMatrix(); return baked(o, o.matrix); })), set[0].material);
    m.castShadow = set[0].castShadow; if (set[0].userData.light) m.userData.light = true; m.visible = set[0].visible; group.remove(...set); group.add(m);
  }
  return group;
}
// Armour bolted to different bones: one mesh that follows them all.
export function fuseOnto(model, pieces) {
  const bones = [...new Set(pieces.map(o => o.parent))], sk = new THREE.Skeleton(bones, bones.map(b => b.matrixWorld.clone().invert()));
  for (const set of groups(pieces.filter(plain), o => `${look(o.material)},${o.castShadow}`)) {
    const geo = mergeGeometries(set.map(o => {
      o.updateWorldMatrix(true, false); const g = baked(o, o.matrixWorld), n = g.attributes.position.count, b = bones.indexOf(o.parent), I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { I[i * 4] = b; W[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); return g;
    }));
    const m = new THREE.SkinnedMesh(geo, set[0].material); m.castShadow = set[0].castShadow; m.receiveShadow = set[0].receiveShadow; m.frustumCulled = false; for (const o of set) o.removeFromParent(); model.add(m); m.bind(sk, M4.identity().clone());
  }
}
