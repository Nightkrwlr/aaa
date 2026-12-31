/** Isla de un nivel: relieve, mapa de información (surcos, bordes, oclusión), árboles, hierba y flores. */
import * as THREE from 'three';
import { U, patch, noise3, rng } from './shared.js';
import { rockGeo, limb, leafGeo, bladeGeo, merge, at, shardGeo } from './geo.js';

const V3 = THREE.Vector3; const PAD = 5;
const M = {};
export function mats() {
  if (M.ground) return M;
  const std = (o, p) => patch(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o }), p);
  M.ground = std({}, { ground: true });
  M.rock = std({ color: '#a39c96' }, { moss: 1 });
  M.stone = std({ color: '#a9a39c' }, { moss: 0.35 });
  M.bark = std({ color: '#5a4238' }, { moss: 0.4 });
  M.bamboo = std({ color: '#7fa85a', roughness: 0.45 }, {});
  M.leaf = std({ side: THREE.DoubleSide, roughness: 0.75 }, { wind: 0.018, trans: true });
  M.blade = std({ side: THREE.DoubleSide, roughness: 0.8 }, { wind: 0.05, windRoot: true, trans: true });
  M.bloom = std({ side: THREE.DoubleSide, roughness: 0.6 }, { wind: 0.02, windRoot: true, grow: true, trans: true });
  M.ice = std({ color: '#a9c8f2', roughness: 0.16, metalness: 0.1, flatShading: true, emissive: '#22408a', emissiveIntensity: 0.35 }, {});
  M.lampGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.6) });
  return M;
}

/** casillas con suelo: las que tienen algo a una casilla de distancia */
function groundCells(level) {
  const s = new Set(); const add = (x, y) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a; const Y = y + b; if (X >= 0 && Y >= 0 && X < level.w && Y < level.h) s.add(Y * level.w + X); } };
  level.pieces.forEach((p) => (p.rail ?? [[p.x, p.y]]).forEach(([x, y]) => add(x, y))); return [...s].map((k) => [k % level.w, (k / level.w) | 0]);
}

export function buildIsland(level, world, quality, portrait = false) {
  const m = mats(); const group = new THREE.Group(); const disposables = []; const r = rng(level.seed ?? 1);
  const own = (g) => { disposables.push(g); return g; };
  const cx = (level.w - 1) / 2; const cy = (level.h - 1) / 2; const W = level.w + PAD * 2; const H = level.h + PAD * 2; const x0 = -W / 2; const z0 = -H / 2;
  const cells = groundCells(level).map(([x, y]) => [x - cx, y - cy]);
  const sd = level.seed ?? 1;
  const dist = (x, z) => { let d = 1e9; for (const [a, b] of cells) { const dx = Math.max(Math.abs(x - a) - 0.5, 0); const dz = Math.max(Math.abs(z - b) - 0.5, 0); const q = dx * dx + dz * dz; if (q < d) d = q; } return Math.sqrt(d); };
  const edge = (x, z) => { const d = dist(x, z); return d + (noise3(x * 0.55 + sd * 7, z * 0.55) - 0.5) * 0.75 * Math.min(1, d * 2); };
  const height = (x, z, d) => {
    const mound = Math.max(0, Math.min(1, (d - 0.1) / 0.4)); const n = noise3(x * 1.1, z * 1.1, sd) * 0.16 + noise3(x * 3.1, z * 3.1, sd) * 0.05;
    const t = Math.max(0, Math.min(1, (d - 0.92) / 1.15)); const s = t * t * (3 - 2 * t);
    const rough = (noise3(x * 1.7, z * 1.7, sd + 9) - 0.42) * 0.8 * Math.min(1, t * 4) + (noise3(x * 4.3, z * 4.3, sd + 3) - 0.5) * 0.28 * Math.min(1, t * 4);
    return mound * n * (1 - t) + rough * (1 - s * 0.6) - s * 2.1;
  };

  // relieve
  const res = quality.high ? 9 : 6; const nx = Math.round(W * res); const nz = Math.round(H * res);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3); const eMap = new Float32Array((nx + 1) * (nz + 1)); const idx = [];
  for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) { const x = x0 + (i / nx) * W; const z = z0 + (j / nz) * H; const d = edge(x, z); eMap[k] = d; pos[k * 3] = x; pos[k * 3 + 1] = height(x, z, d); pos[k * 3 + 2] = z; }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; const b = a + nx + 1; if (Math.min(eMap[a], eMap[b], eMap[a + 1], eMap[b + 1]) > 2.3) continue; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const ground = new THREE.Mesh(g, m.ground); ground.receiveShadow = true; ground.castShadow = false; ground.frustumCulled = false; group.add(ground);

  // mapa de información
  const N = 256; const data = new Uint16Array(N * N * 4); const hf = THREE.DataUtils.toHalfFloat;
  const objs = []; level.pieces.forEach((p) => { if (p.t === 'mote') return; const list = p.rail ?? [[p.x, p.y]]; objs.push({ a: [list[0][0] - cx, list[0][1] - cy], b: [list[list.length - 1][0] - cx, list[list.length - 1][1] - cy], k: p.rail ? 0.22 : p.t === 'rock' ? 0.62 : 0.5 }); });
  for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q += 4) {
    const x = x0 + ((i + 0.5) / N) * W; const z = z0 + ((j + 0.5) / N) * H; let dm = 9; let ao = 1;
    for (const o of objs) { const ex = o.b[0] - o.a[0]; const ez = o.b[1] - o.a[1]; const L = ex * ex + ez * ez; const t = L ? Math.max(0, Math.min(1, ((x - o.a[0]) * ex + (z - o.a[1]) * ez) / L)) : 0; const d = Math.hypot(x - o.a[0] - ex * t, z - o.a[1] - ez * t); if (d < dm) dm = d; ao *= 1 - o.k * Math.exp(-((d / 0.47) ** 2) * 1.1); }
    const u = Math.min(nx, Math.round(((i + 0.5) / N) * nx)); const v = Math.min(nz, Math.round(((j + 0.5) / N) * nz));
    data[q] = hf(dm); data[q + 1] = hf(Math.min(9, edge(x, z))); data[q + 2] = hf(ao); data[q + 3] = hf(eMap[v * (nx + 1) + u] > 9 ? 0 : 1);
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; own(tex);
  U.uInfo.value = tex; U.uInfoRect.value.set(x0, z0, 1 / W, 1 / H); U.uBoard.value.set(level.w / 2, level.h / 2); U.uGroundMode.value = world.ground; world.Cc.forEach((c, i) => U[`uC${i + 1}`].value.copy(c));

  // utilidades de siembra
  const dummy = new THREE.Object3D(); const col = new THREE.Color();
  const scatter = (n, lo, hi, fn) => { let c = 0; for (let k = 0; k < n * 30 && c < n; k++) { const x = x0 + r() * W; const z = z0 + r() * H; const d = edge(x, z); if (d < lo || d > hi) continue; if (fn(x, height(x, z, d), z, d, c) !== false) c++; } return c; };
  const inst = (geo, mat, n, shadow = true) => { const im = new THREE.InstancedMesh(own(geo), mat, n); im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = r(); geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 1)); disposables.push(im); group.add(im); return im; };
  const palette = (list) => list.map((c) => new THREE.Color(c));

  // rocas de la orilla
  for (let v = 0; v < 3; v++) { const n = 14; const im = inst(rockGeo(sd + v * 3 + 40, 3), m.rock, n); im.count = scatter(n, 0.75, 1.75, (x, y, z, d, i) => { const s = 0.12 + r() ** 2 * 0.42 * (z > cy * 0.6 ? 0.6 : 1); dummy.position.set(x, y + s * 0.15, z); dummy.rotation.set(r() * 0.5, r() * 6.3, r() * 0.5); dummy.scale.set(s * (0.8 + r() * 0.6), s * (0.6 + r() * 0.5), s); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }); }
  // islotes lejanos entre la niebla
  { const im = inst(rockGeo(sd + 77, 4), m.rock, 16, false); let c = 0; for (let k = 0; k < 16; k++) { const a0 = Math.atan2(world.night.sunDir.z, world.night.sunDir.x); let a = (r() - 0.5) * 3.9; a = a0 + a + Math.sign(a) * 0.2; const R = 19 + r() * 52; const s = 1 + r() * 2.2 + R * 0.045; dummy.position.set(Math.cos(a) * R, -0.9, Math.sin(a) * R); dummy.rotation.set(0, r() * 6, 0); dummy.scale.set(s, s * (0.7 + r() * 1.5), s); dummy.updateMatrix(); im.setMatrixAt(c++, dummy.matrix); } im.count = c; }

  // hierba y flores
  const pb = palette(world.blade); const nb = quality.high ? 5200 : 2000; const blades = inst(bladeGeo(), m.blade, nb, false);
  blades.count = scatter(nb, 0.2, 1.05, (x, y, z, d, i) => { const tuft = noise3(x * 1.6 + 40, z * 1.6, sd); if (tuft < 0.42) return false; const s = 0.06 + (tuft - 0.4) * 0.42 * (0.5 + r()); dummy.position.set(x, y - 0.01, z); dummy.rotation.set((r() - 0.5) * 0.7, r() * 6.3, (r() - 0.5) * 0.7); dummy.scale.set(0.022 + r() * 0.012, s, s); dummy.updateMatrix(); blades.setMatrixAt(i, dummy.matrix); blades.setColorAt(i, col.lerpColors(pb[0], pb[1], r())); });
  const flower = merge([0, 1, 2, 3, 4].map((k) => at(leafGeo(0.5, 0.36, 0.1), 0, 1, 0, 1.15, (k / 5) * Math.PI * 2, 0)).concat([at(new THREE.PlaneGeometry(0.05, 1), 0, 0.5, 0)]));
  { const p = flower.attributes.position; const uv = flower.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5, Math.max(0, Math.min(1, p.getY(i)))); }
  const pf = palette(world.bloom); const nf = quality.high ? 520 : 240; const blooms = inst(flower, m.bloom, nf, false);
  blooms.count = scatter(nf, 0.16, 1.0, (x, y, z, d, i) => { if (noise3(x * 1.3, z * 1.3, sd + 60) < 0.4) return false; const s = 0.1 + r() * 0.12; dummy.position.set(x, y - 0.02, z); dummy.rotation.set((r() - 0.5) * 0.5, r() * 6.3, (r() - 0.5) * 0.5); dummy.scale.setScalar(s); dummy.updateMatrix(); blooms.setMatrixAt(i, dummy.matrix); blooms.setColorAt(i, pf[(r() * 3) | 0]); });

  // árboles: siempre en la esquina lejana, que es «el fondo» tanto en horizontal como en vertical
  const corner = (ox, oz) => { let bx = 0; let bz = 0; let bd = 1e9; for (let k = 0; k < 500; k++) { const x = x0 + r() * W; const z = z0 + r() * H; const d = edge(x, z); if (d < 0.5 || d > 0.85) continue; const q = Math.hypot(x - ox, z - oz) + (portrait ? Math.max(0, x + level.w / 2) : Math.max(0, z + level.h / 2)) * 1.6 * (ox < 0 && oz < 0 ? 1 : 0); if (q < bd) { bd = q; bx = x; bz = z; } } return new V3(bx, height(bx, bz, dist(bx, bz)) - 0.08, bz); };
  const A = corner(-level.w / 2 - 0.6, -level.h / 2 - 0.6); const spots = [A, portrait ? corner(-level.w / 2 - 0.8, level.h / 2 - 0.4) : corner(level.w / 2 - 0.4, -level.h / 2 - 0.8)];
  const leavesAt = []; const wood = [];
  if (world.tree === 'sakura') spots.forEach((p, i) => sakura(p, i ? 0.62 : 1, r, wood, leavesAt));
  if (world.tree === 'bamboo') spots.forEach((p, i) => bamboo(p, i ? 9 : 15, r, wood, leavesAt, edge, height));
  if (world.tree === 'pine') { spots.forEach((p, i) => pine(p, i ? 0.7 : 1, r, wood, leavesAt)); pine(corner(-level.w / 2 - 1, level.h * 0.05), 0.5, r, wood, leavesAt); }
  const wm = new THREE.Mesh(own(merge(wood)), world.tree === 'bamboo' ? m.bamboo : m.bark); wm.castShadow = wm.receiveShadow = true; group.add(wm);
  const pl = palette(world.leaf); const keep = quality.high ? 1 : 0.55; const L = leavesAt.filter(() => r() < keep); const li = inst(leafGeo(1, world.tree === 'sakura' ? 0.75 : world.tree === 'bamboo' ? 0.16 : 0.2, 0.14), m.leaf, L.length);
  const q = new THREE.Quaternion(); const zAxis = new V3(0, 0, 1);
  L.forEach((o, i) => { if (o.q) dummy.quaternion.copy(o.q); else { q.setFromUnitVectors(zAxis, o.n); dummy.quaternion.copy(q); dummy.rotateZ(r() * 6.3); dummy.rotateX((r() - 0.5) * 1.1); } dummy.position.copy(o.p); const s = o.s / Math.sqrt(keep); dummy.scale.setScalar(s); dummy.updateMatrix(); li.setMatrixAt(i, dummy.matrix); const k = r(); col.lerpColors(pl[0], k < 0.5 ? pl[1] : pl[2], r() * 0.9); col.multiplyScalar(0.72 + 0.4 * (o.shade ?? 1)); li.setColorAt(i, col); });

  return { group, height: (x, z) => height(x, z, edge(x, z)), treeAt: A, dispose() { disposables.forEach((d) => d.dispose()); group.removeFromParent(); } };
}

function sakura(base, s, r, wood, leaves) {
  const tips = [];
  const grow = (p, dir, len, rad, depth) => {
    const pts = [p.clone()]; const rr = [rad]; const n = 5; const d = dir.clone(); let q = p.clone();
    for (let i = 1; i <= n; i++) { d.add(new V3((r() - 0.5) * 0.45, (r() - 0.32) * 0.26, (r() - 0.5) * 0.45)).normalize(); q = q.clone().addScaledVector(d, len / n); pts.push(q); rr.push(rad * (1 - (i / n) * 0.42)); if (depth > 1 && i > 2) tips.push([q, depth]); }
    wood.push(limb(pts, rr, depth ? 6 : 10)); if (depth >= 3) { tips.push([q, 3]); return; }
    const k = depth ? 2 : 4; for (let i = 0; i < k; i++) { const a = (i / k) * 6.28 + r() * 1.4; const nd = d.clone().multiplyScalar(0.55).add(new V3(Math.cos(a) * 0.85, 0.28 + r() * 0.3, Math.sin(a) * 0.85)).normalize(); grow(q, nd, len * (0.62 + r() * 0.2), rad * 0.56, depth + 1); }
  };
  grow(base, new V3(0.18, 1, 0.1).normalize(), 1.15 * s, 0.15 * s, 0);
  const total = Math.round(6800 * s); for (let i = 0; i < total; i++) { const [c] = tips[(r() * tips.length) | 0]; const n = new V3(r() * 2 - 1, r() * 1.6 - 0.6, r() * 2 - 1).normalize(); const R = 0.36 * s * r() ** 0.45; const p = c.clone().addScaledVector(n, R); p.y += 0.06; leaves.push({ p, n: n.clone().add(new V3(0, 0.5, 0)).normalize(), s: (0.04 + r() * 0.036) * (0.7 + s * 0.4), shade: 0.45 + n.y * 0.5 + 0.3 * (R / (0.36 * s)) }); }
}
function bamboo(base, n, r, wood, leaves, edge, height) {
  for (let k = 0; k < n; k++) {
    const x = base.x + (r() - 0.5) * 1.5; const z = base.z + (r() - 0.5) * 1.0; const d = edge(x, z); if (d < 0.32 || d > 1.1) continue; const h = 2.0 + r() * 1.7; const lean = new V3((r() - 0.6) * 0.5, 0, (r() - 0.7) * 0.4); const pts = []; const rr = []; const seg = 9; const b = new V3(x, height(x, z, d) - 0.05, z);
    for (let i = 0; i <= seg; i++) { const t = i / seg; const p = b.clone().addScaledVector(lean, t * t).add(new V3(0, h * t, 0)); const w = 0.036 * (1 - t * 0.6); if (i) { pts.push(p.clone().add(new V3(0, -0.018, 0)), p.clone().add(new V3(0, -0.006, 0)), p.clone().add(new V3(0, 0.008, 0))); rr.push(w, w * 1.3, w); } else { pts.push(p); rr.push(w); }
      if (t > 0.35) for (let j = 0; j < 15; j++) { const a = r() * 6.28; const out = new V3(Math.cos(a), -0.35 - r() * 0.55, Math.sin(a)).normalize(); const R = 0.08 + r() * 0.42 * (1.15 - t * 0.5); const e = p.clone().add(new V3(Math.cos(a) * R, (r() - 0.35) * 0.3, Math.sin(a) * R)); const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), out); leaves.push({ p: e, n: out, q, s: 0.17 + r() * 0.13, shade: 0.4 + t * 0.7 }); } }
    wood.push(limb(pts, rr, 7));
  }
}
function pine(base, s, r, wood, leaves) {
  const h = 2.5 * s; wood.push(limb([base, base.clone().add(new V3(0.02, h * 0.5, 0)), base.clone().add(new V3(0, h, 0))], [0.09 * s, 0.055 * s, 0.01], 8));
  const layers = 9; for (let l = 0; l < layers; l++) { const t = l / (layers - 1); const y = h * (0.2 + t * 0.78); const R = (1 - t) * 0.82 * s + 0.07; const nb = Math.round(13 - t * 7);
    for (let b = 0; b < nb; b++) { const a = (b / nb) * 6.28 + l * 0.7 + r() * 0.3; const L = R * (0.8 + r() * 0.35);
      for (let k = 0; k < 13; k++) { const u = 0.12 + (k / 13) * 0.88; const p = base.clone().add(new V3(Math.cos(a) * L * u, y - u * u * 0.3 * s * (1 - t * 0.5), Math.sin(a) * L * u)); const side = (k % 2 ? 1 : -1) * (0.55 + r() * 0.5); const out = new V3(Math.cos(a + side), -0.18 + r() * 0.35, Math.sin(a + side)).normalize(); const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), out); leaves.push({ p, n: out, q, s: (0.24 - u * 0.09) * (0.55 + s * 0.45), shade: 0.35 + u * 0.75 }); } } }
}

/** farol de piedra del segundo mundo (obstáculo) */
export function lanternGeo() {
  const hex = (r1, r2, h, y) => at(new THREE.CylinderGeometry(r1, r2, h, 6).toNonIndexed(), 0, y, 0);
  const stone = merge([hex(0.27, 0.33, 0.09, 0.045), hex(0.11, 0.15, 0.32, 0.24), hex(0.25, 0.15, 0.09, 0.44), hex(0.4, 0.4, 0.03, 0.8), hex(0.13, 0.41, 0.16, 0.89), hex(0.035, 0.07, 0.14, 1.03)].concat([0, 1, 2, 3, 4, 5].map((k) => { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; return at(new THREE.BoxGeometry(0.05, 0.32, 0.05).toNonIndexed(), Math.sin(a) * 0.2, 0.64, Math.cos(a) * 0.2, 0, a, 0); })));
  stone.computeVertexNormals(); return { stone, lamp: at(new THREE.CylinderGeometry(0.15, 0.15, 0.28, 6), 0, 0.63, 0) };
}
export function iceGeo(seed) {
  const r = rng(seed * 31 + 3); const l = [at(shardGeo(1.02, 0.2), 0, -0.02, 0, 0.06, r() * 6, 0.05)];
  for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.28 + r() * 0.7; const h = 0.35 + r() * 0.45; l.push(at(shardGeo(h, 0.09 + r() * 0.06), Math.cos(a) * 0.17, -0.02, Math.sin(a) * 0.17, Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45)); }
  const g = merge(l); g.computeVertexNormals(); return g;
}
