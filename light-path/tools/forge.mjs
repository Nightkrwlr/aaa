#!/usr/bin/env node
/**
 * forge — busca niveles candidatos: coloca piezas al azar, traza la luz por la rejilla, pone los lotos donde la luz muere y
 * reparte las rocas donde tapan atajos. Se queda con los tableros que, con giro libre, piden puntería cómoda y casi todos los espejos.
 *   node tools/forge.mjs <receta> [segundos] [semilla]        nivel nuevo
 *   node tools/forge.mjs <receta>~<nivel> [segundos] [semilla]  variaciones de un nivel: mueve algunas de sus piezas
 *   node tools/forge.mjs rocas:<nivel> [segundos] [semilla]   conserva un nivel y recoloca solo sus rocas
 */
import { trace, initialState, cellOf, DX, DY, isTurnable } from '../src/core/optics.js';
import { traceFree, poses } from '../src/core/free.js';
import { human, shortest, ascii } from '../src/core/solver.js';
import { LEVELS } from '../src/core/levels.js';

const R = {
  tres:     { w: 7, h: 5, mirror: 3, goals: 1, rocks: 5 },
  rail1:    { w: 7, h: 5, mirror: 1, rail: 1, goals: 1, rocks: 4 },
  split1:   { w: 7, h: 5, mirror: 2, split: 1, goals: 2, rocks: 4 },
  splitrail:{ w: 8, h: 5, mirror: 2, rail: 1, split: 1, goals: 2, rocks: 5 },
  prism1:   { w: 7, h: 6, mirror: 2, prism: 1, goals: 3, rocks: 4 },
  filter1:  { w: 8, h: 6, mirror: 3, split: 1, filter: 2, goals: 2, rocks: 4, color: 2 },
  portal1:  { w: 9, h: 6, mirror: 3, rail: 1, portal: 1, goals: 1, rocks: 6 },
  bell1:    { w: 8, h: 6, mirror: 3, split: 1, bell: 1, goals: 2, rocks: 5 },
  prism2:   { w: 9, h: 6, mirror: 4, rail: 1, prism: 1, goals: 3, rocks: 5 },
  portal2:  { w: 9, h: 7, mirror: 4, split: 1, portal: 1, bell: 1, goals: 2, rocks: 6 },
  white:    { w: 9, h: 7, mirror: 5, prism: 1, goals: 1, merge: true, rocks: 4 },
  mix:      { w: 9, h: 7, mirror: 5, prism: 1, goals: 2, merge: true, rocks: 5 },
  gran1:    { w: 10, h: 7, mirror: 4, rail: 1, split: 1, prism: 1, bell: 1, goals: 4, rocks: 6 },
  gran2:    { w: 10, h: 7, mirror: 5, rail: 1, split: 1, prism: 1, portal: 1, bell: 1, goals: 4, rocks: 5 },
};
const [name, secs = '20', seed0 = '1'] = process.argv.slice(2);
const old = name?.startsWith('rocas:') ? LEVELS[Number(name.slice(6)) - 1] : null; const [recipe, from] = (name ?? '').split('~'); let seedLevel = from ? LEVELS[Number(from) - 1] : null; const spec = old ?? R[recipe]; if (!spec) { console.log('recetas:', Object.keys(R).join(' ')); process.exit(1); }
let s = Number(seed0) * 7919 + 13;
const rnd = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (n) => Math.floor(rnd() * n);
const { w, h } = spec;

/** variación de un nivel: cambia de sitio y de giro unas pocas piezas, sin lotos, semillas ni rocas (se vuelven a repartir) */
function vary(L) {
  const occ = new Set(); const pieces = L.pieces.map((p, i) => ({ ...p, r: isTurnable(p) ? L.sol.r[i] : p.r, s: p.rail ? L.sol.s[i] : p.s })).filter((p) => !['goal', 'mote', 'rock'].includes(p.t));
  pieces.forEach((p) => { if (p.r === undefined) delete p.r; if (p.s === undefined) delete p.s; (p.rail ?? [[p.x, p.y]]).forEach(([x, y]) => occ.add(y * w + x)); });
  for (let k = 1 + ri(4); k > 0; k--) { const p = pieces[ri(pieces.length)]; if (p.t === 'src') continue;
    if (p.rail) { const dx = ri(3) - 1; const dy = ri(3) - 1; const q = p.rail.map(([x, y]) => [x + dx, y + dy]); p.rail.forEach(([x, y]) => occ.delete(y * w + x)); if (q.every(([x, y]) => x >= 0 && y >= 0 && x < w && y < h && !occ.has(y * w + x))) p.rail = q; p.rail.forEach(([x, y]) => occ.add(y * w + x)); p.s = ri(p.rail.length); } else { const x = ri(w); const y = ri(h); if (occ.has(y * w + x)) continue; occ.delete(p.y * w + p.x); p.x = x; p.y = y; occ.add(y * w + x); }
    if (isTurnable(p) && ri(2)) p.r = ri(8); }
  if (ri(2)) { const m = pieces.filter(isTurnable); m[ri(m.length)].r = ri(8); }
  return { w, h, pieces, occ };
}

function layout() {
  if (seedLevel) return vary(seedLevel);
  const occ = new Set(); const pieces = [];
  const free = () => { for (let k = 0; k < 60; k++) { const x = ri(w); const y = ri(h); if (!occ.has(y * w + x)) { occ.add(y * w + x); return [x, y]; } } return null; };
  const add = (o) => { const c = free(); if (!c) return; pieces.push({ x: c[0], y: c[1], ...o }); };
  // la fuente, en el borde y mirando hacia dentro
  { const side = ri(3); let x; let y; let d; if (side < 2) { x = side ? w - 1 : 0; y = ri(h); d = side ? 4 : 0; } else { x = ri(w); y = ri(2) ? 0 : h - 1; d = y ? 6 : 2; } occ.add(y * w + x); pieces.push({ t: 'src', x, y, d }); }
  for (let i = 0; i < (spec.mirror ?? 0); i++) add({ t: 'mirror', r: ri(8) });
  for (let i = 0; i < (spec.split ?? 0); i++) add({ t: 'split', r: ri(8) });
  for (let i = 0; i < (spec.prism ?? 0); i++) add({ t: 'prism' });
  const cols = [1, 2, 4].sort(() => rnd() - 0.5);
  for (let i = 0; i < (spec.filter ?? 0); i++) add({ t: 'filter', c: cols[i] });
  for (let i = 0; i < (spec.portal ?? 0); i++) { add({ t: 'portal', g: i }); add({ t: 'portal', g: i }); }
  for (let i = 0; i < (spec.bell ?? 0); i++) { add({ t: 'bell', g: i }); add({ t: 'gate', g: i }); }
  for (let i = 0; i < (spec.rail ?? 0); i++) {
    const n = 3 + ri(2); const hor = ri(2);
    for (let k = 0; k < 40; k++) {
      const x = ri(hor ? w - n + 1 : w); const y = ri(hor ? h : h - n + 1);
      const rail = Array.from({ length: n }, (_, j) => (hor ? [x + j, y] : [x, y + j]));
      if (rail.some(([a, b]) => occ.has(b * w + a))) continue;
      rail.forEach(([a, b]) => occ.add(b * w + a));
      pieces.push({ t: 'mirror', r: ri(8), rail, s: ri(n) }); break;
    }
  }
  return { w, h, pieces, occ };
}

/** distancia de una casilla al camino de la luz */
const near = (segs, x, y) => Math.min(...segs.map((g) => { const dx = g.x1 - g.x0; const dy = g.y1 - g.y0; const k = Math.max(0, Math.min(1, ((x - g.x0) * dx + (y - g.y0) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(g.x0 + dx * k - x, g.y0 + dy * k - y); }));
let climb = 0; const why = {}; const no = (k) => { why[k] = (why[k] ?? 0) + 1; };
const BUDGET = Number(process.env.BUDGET ?? 4e4); const ZONE = Number(process.env.ZONE ?? 2.2); const ROCKS = Number(process.env.ROCKS ?? 7);
function finish(lv, st, t) {
  lv.sol = { r: st.r.map((v) => v ?? 0), s: st.s.map((v) => v ?? 0) }; const n = lv.pieces.filter(isTurnable).length; const need = n <= 3 ? n : n - Number(process.env.SPARE ?? 1); // espejos de los que se puede prescindir sin que cuente como atajo
  const F = traceFree(lv, poses(lv, lv.sol)); if (!F.solved || F.motes.size !== 3) return no('rejilla');
  const zone = (low = ZONE) => { let z = 99; for (let k = 0; k < 10; k++) { const h = human(lv, rnd, { step: 0.2 }); if (!h.won || h.narrow < low) return 0; z = Math.min(z, h.narrow); } return z; };
  // al variar un nivel se avanza desde la variación con mejor puntería encontrada hasta ahora
  const z0 = zone(seedLevel ? Math.min(ZONE, climb + 0.01) : ZONE); if (seedLevel && z0 > climb) { climb = Math.min(z0, ZONE); seedLevel = { ...lv, pieces: lv.pieces.map((p) => ({ ...p })), sol: { r: lv.sol.r.slice(), s: lv.sol.s.slice() } }; } if (z0 < ZONE) return no('puntería');
  // cada roca tapa un atajo: se pone sobre su camino, lejos de la ruta perfecta
  let q; let rocks = 0; for (;;) {
    q = shortest(lv, { budget: BUDGET, below: need }); if (q.best >= need) { if (!q.full && !process.env.PARTIAL) return no('sin acabar'); q = shortest(lv, { budget: BUDGET, below: need, random: 25000, rnd }); if (q.best >= need) break; }
    if (rocks >= ROCKS) return no('muchas rocas'); const path = traceFree(lv, poses(lv, q.state)).segs; const c = [];
    for (let k = 0; k < w * h; k++) { const x = k % w; const y = (k / w) | 0; if (!lv.occ.has(k) && near(t.segs, x, y) > 0.7 && near(path, x, y) < 0.3) c.push([k, x, y]); } if (!c.length) return no('atajo sin tapar');
    const [k, x, y] = c[ri(c.length)]; lv.pieces.push({ t: 'rock', x, y }); lv.sol.r.push(0); lv.sol.s.push(0); lv.occ.add(k); rocks++;
  }
  const z = zone(); if (!z) return no('puntería'); if (rocks < 3) for (let k = 0; k < 30 && rocks < 3; k++) { const x = ri(w); const y = ri(h); if (!lv.occ.has(y * w + x) && near(t.segs, x, y) > 0.9) { lv.pieces.push({ t: 'rock', x, y }); lv.sol.r.push(0); lv.sol.s.push(0); lv.occ.add(y * w + x); rocks++; } }
  // estado inicial revuelto, a oscuras los lotos
  let ok = false; for (let k = 0; k < 20 && !ok; k++) { lv.pieces.forEach((p, i) => { if (isTurnable(p)) p.r = (lv.sol.r[i] + 1 + ri(7)) % 8; if (p.rail) p.s = ri(p.rail.length); }); const a = traceFree(lv, poses(lv, initialState(lv))); ok = !a.solved && a.goals.size === 0 && a.segs.length >= 2 && a.motes.size <= 1; } if (!ok) return no('inicio');
  const len = t.segs.reduce((a, g) => a + g.len, 0); const xs = lv.pieces.map((p) => p.x ?? p.rail[0][0]); const score = len * 0.5 + t.segs.length + Math.min(z, 4) * 2 - Math.max(0, rocks - 5) * 1.5 + (q.best === n ? 4 : 0) + (Math.max(...xs) - Math.min(...xs)) * 0.3;
  if (best.some((b) => JSON.stringify(b.lv.pieces.slice(0, 5)) === JSON.stringify(lv.pieces.slice(0, 5)) && b.score >= score)) return; best.push({ score, lv, z, min: q.best, n, rocks }); best.sort((a, b) => b.score - a.score); best = best.slice(0, 3);
}
const t0 = Date.now(); let best = []; let tried = 0;
while (Date.now() - t0 < Number(secs) * 1000) {
  tried++;
  if (old) { const pieces = old.pieces.filter((p) => p.t !== 'rock').map((p) => ({ ...p })); const lv = { w, h, pieces, occ: new Set(pieces.flatMap((p) => (p.rail ?? [[p.x, p.y]]).map(([x, y]) => y * w + x))) }; const st = { r: old.sol.r.slice(0, pieces.length), s: old.sol.s.slice(0, pieces.length) }; finish(lv, st, trace(lv, st)); continue; }
  const lv = layout(); const st = initialState(lv);
  let t = trace(lv, st);
  if (lv.pieces.some((p, i) => p.t !== 'src' && !t.used.has(i))) continue;
  // finales de rayo que salen del tablero → posibles lotos
  const ends = t.segs.filter((g) => g.out);
  const cellsOf = (g) => { const c = []; let x = g.x0; let y = g.y0; for (;;) { x += DX[g.d]; y += DY[g.d]; if (x < 0 || y < 0 || x >= w || y >= h) return c; if (!lv.occ.has(y * w + x)) c.push([x, y]); } };
  let goals = [];
  if (spec.merge) {
    if (ends.length < 2) continue;
    const count = new Map();
    ends.forEach((g, i) => cellsOf(g).forEach(([x, y]) => { const k = y * w + x; if (!count.has(k)) count.set(k, []); count.get(k).push(i); }));
    const need = spec.goals === 1 ? 7 : null;
    const cand = [...count].filter(([, v]) => { const m = v.reduce((a, i) => a | ends[i].c, 0); return v.length >= 2 && (need ? m === 7 : [3, 5, 6].includes(m)); });
    if (!cand.length) continue;
    const [k, v] = cand[ri(cand.length)];
    goals.push([k % w, (k / w) | 0]);
    const rest = ends.filter((_, i) => !v.includes(i));
    if (rest.length !== spec.goals - 1) continue;
    let ok = true; for (const g of rest) { const c = cellsOf(g).filter(([x, y]) => y * w + x !== k); if (!c.length) { ok = false; break; } goals.push(c[ri(c.length)]); }
    if (!ok) continue;
  } else {
    if (ends.length !== spec.goals) continue;
    let ok = true; for (const g of ends) { const c = cellsOf(g); if (!c.length) { ok = false; break; } goals.push(c[ri(c.length)]); }
    if (!ok || new Set(goals.map(String)).size !== goals.length) continue;
  }
  goals.forEach(([x, y]) => { lv.pieces.push({ t: 'goal', x, y, c: 7 }); lv.occ.add(y * w + x); });
  t = trace(lv, st);
  lv.pieces.forEach((p, i) => { if (p.t === 'goal') p.c = t.goals.get(i) ?? 0; });
  if (lv.pieces.some((p, i) => (p.t === 'goal' && !p.c) || (p.t !== 'src' && !t.used.has(i)))) continue;
  if (spec.color && new Set(lv.pieces.filter((p) => p.t === 'goal').map((p) => p.c)).size < spec.color) continue;
  if (spec.bell && trace({ ...lv, pieces: lv.pieces.filter((p) => p.t !== 'bell') }, { r: st.r.filter((_, i) => lv.pieces[i].t !== 'bell'), s: st.s.filter((_, i) => lv.pieces[i].t !== 'bell') }).solved) continue;
  // casillas del camino → semillas; el resto → rocas
  const on = new Map();
  for (const g of t.segs) { let x = g.x0; let y = g.y0; for (;;) { x += DX[g.d]; y += DY[g.d]; if (x < 0 || y < 0 || x >= w || y >= h || (x === g.x1 && y === g.y1)) break; const k = y * w + x; if (!lv.occ.has(k)) on.set(k, g.id); } }
  const keys = [...on.keys()].sort(() => rnd() - 0.5); const motes = []; const segUsed = new Set();
  for (const k of keys) { if (motes.length < 3 && !segUsed.has(on.get(k))) { motes.push(k); segUsed.add(on.get(k)); } }
  if (motes.length < 3) continue;
  motes.forEach((k) => { lv.pieces.push({ t: 'mote', x: k % w, y: (k / w) | 0 }); lv.occ.add(k); });
  finish(lv, st, t);
}
console.log(`receta ${name}: ${tried} intentos ${JSON.stringify(why)} puntería alcanzada ${climb.toFixed(1)}°`);
for (const b of best) {
  console.log(`\n── nota ${b.score.toFixed(1)} · mínimo ${b.min} de ${b.n} espejos · zona ${b.z.toFixed(1)}° · rocas ${b.rocks}`); console.log(ascii(b.lv, b.lv.sol));
  console.log('JSON ' + JSON.stringify({ name, score: b.score, w, h, sol: b.lv.sol, pieces: b.lv.pieces }));
}
