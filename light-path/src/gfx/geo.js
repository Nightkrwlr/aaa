/** Geometría procedural: nada de modelos externos. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise3, rng } from './shared.js';
export { mergeGeometries };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => { const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? V(...s) : V(s, s, s)); return g.applyMatrix4(m); };
export const merge = (list) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }));

/** perfil de revolución con chaflanes suaves */
export const lathe = (pts, seg = 40) => new THREE.LatheGeometry((pts[0][1] > pts[pts.length - 1][1] ? pts.slice().reverse() : pts).map(([x, y]) => new THREE.Vector2(x, y)), seg);

/** roca tallada: esfera con ruido, recortada por planos al azar */
export function rockGeo(seed, detail = 5, sx = 1, sy = 1, sz = 1) {
  const r = rng(seed * 977 + 5); let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const cuts = Array.from({ length: 11 }, () => { const n = V(r() * 2 - 1, r() * 1.5 - 0.5, r() * 2 - 1).normalize(); return [n, 0.62 + r() * 0.24]; });
  const p = g.attributes.position; const v = V(0, 0, 0); const o = seed * 13.7;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const n = noise3(v.x * 1.3 + o, v.y * 1.3, v.z * 1.3); v.multiplyScalar(0.82 + 0.34 * n);
    for (const [cn, cd] of cuts) { const d = v.dot(cn); if (d > cd) v.addScaledVector(cn, -(d - cd) * 0.86); }
    const f = noise3(v.x * 5 + o, v.y * 5, v.z * 5) - 0.5; v.multiplyScalar(1 + f * 0.06); p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
  }
  g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2)); return g;
}

/** tubo de radio variable a lo largo de una lista de puntos */
export function limb(points, radii, seg = 8) {
  const pos = []; const nor = []; const uv = []; const idx = []; let up = V(0.31, 0.17, 0.93).normalize();
  points.forEach((p, i) => {
    const t = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize(); const a = up.clone().cross(t).normalize(); const b = t.clone().cross(a); up = b.clone().cross(a).lengthSq() > 0 ? up : V(1, 0, 0);
    for (let k = 0; k <= seg; k++) { const w = (k / seg) * Math.PI * 2; const n = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)); const q = p.clone().addScaledVector(n, radii[i]); pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push(k / seg, i / points.length); }
  });
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k; const b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

/** pétalo de loto curvado; v va de la base (0) a la punta (1) */
export function petalGeo(len = 1, wid = 0.42, curl = 0.35) {
  const nu = 8; const nv = 14; const pos = []; const uv = []; const idx = [];
  for (let j = 0; j <= nv; j++) { const v = j / nv; const w = wid * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.9) ** 0.85) * (1 - 0.25 * v) + 0.004;
    for (let i = 0; i <= nu; i++) { const u = (i / nu) * 2 - 1; const cup = (u * u) * 0.2 * wid * 2; pos.push(u * w, v * len * (1 - 0.06 * u * u), cup * (1 - v * 0.4) + Math.sin(v * 2.6) * -0.16 * len + curl * len * v * v * 0.6); uv.push(i / nu, v); } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; const b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** hoja en rombo doblada; la usan copas, matas y pétalos sueltos */
export function leafGeo(l = 1, w = 0.5, bend = 0.12) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -w / 2, l * 0.45, bend * l, 0, l * 0.5, 0, w / 2, l * 0.45, bend * l, 0, l, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 0, 0, 0.45, 0.5, 0.5, 1, 0.45, 0.5, 1], 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(5).fill([0, 0, 1]).flat(), 3)); g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4]); return g;
}
export function bladeGeo() {
  const g = new THREE.BufferGeometry(); const pos = []; const uv = []; const nor = []; const idx = []; const n = 4;
  for (let i = 0; i <= n; i++) { const v = i / n; const w = 0.5 * (1 - v * v); pos.push(-w, v, v * v * 0.5, w, v, v * v * 0.5); uv.push(0, v, 1, v); nor.push(0, 0.8, 0.6, 0, 0.8, 0.6); if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** cristal hexagonal acabado en punta */
export function shardGeo(h = 1, r = 0.2, sides = 6) {
  return lathe([[0.0001, 0], [r * 0.9, 0], [r, h * 0.12], [r * 0.92, h * 0.72], [0.0001, h]], sides).toNonIndexed();
}
