#!/usr/bin/env node
/**
 * forge — busca niveles candidatos: coloca piezas al azar, traza la luz, pone los lotos donde la luz muere y se queda
 * solo con los tableros cuya solución de tres semillas es única (comprobado con el solucionador exhaustivo).
 *   node tools/forge.mjs <receta> [segundos] [semilla]
 */
import { trace, initialState, cellOf, DX, DY, isTurnable } from '../src/core/optics.js';
import { solve, cost, ascii } from '../src/core/solver.js';

const R = {
  tres:     { w: 7, h: 5, mirror: 3, goals: 1, rocks: 5, cost: [4, 9], any: 8 },
  rail1:    { w: 7, h: 5, mirror: 1, rail: 1, goals: 1, rocks: 4, cost: [3, 7], any: 8 },
  split1:   { w: 7, h: 5, mirror: 2, split: 1, goals: 2, rocks: 4, cost: [4, 9], any: 8 },
  splitrail:{ w: 8, h: 5, mirror: 2, rail: 1, split: 1, goals: 2, rocks: 5, cost: [6, 12], any: 10 },
  prism1:   { w: 7, h: 6, mirror: 2, prism: 1, goals: 3, rocks: 4, cost: [4, 10], any: 10 },
  filter1:  { w: 8, h: 6, mirror: 3, split: 1, filter: 2, goals: 2, rocks: 4, cost: [6, 13], any: 14, color: 2 },
  portal1:  { w: 9, h: 6, mirror: 3, rail: 1, portal: 1, goals: 1, rocks: 6, cost: [7, 14], any: 14 },
  bell1:    { w: 8, h: 6, mirror: 3, split: 1, bell: 1, goals: 2, rocks: 5, cost: [6, 13], any: 14 },
  prism2:   { w: 9, h: 6, mirror: 4, rail: 1, prism: 1, goals: 3, rocks: 5, cost: [8, 16], any: 24 },
  portal2:  { w: 9, h: 7, mirror: 4, split: 1, portal: 1, bell: 1, goals: 2, rocks: 6, cost: [9, 18], any: 30 },
  white:    { w: 9, h: 7, mirror: 5, prism: 1, goals: 1, merge: true, rocks: 4, cost: [7, 18], any: 40 },
  mix:      { w: 9, h: 7, mirror: 5, prism: 1, goals: 2, merge: true, rocks: 5, cost: [8, 20], any: 40 },
  gran1:    { w: 10, h: 7, mirror: 4, rail: 1, split: 1, prism: 1, bell: 1, goals: 4, rocks: 6, cost: [10, 22], any: 60 },
  gran2:    { w: 10, h: 7, mirror: 5, rail: 1, split: 1, prism: 1, portal: 1, bell: 1, goals: 4, rocks: 5, cost: [11, 26], any: 90 },
};
const [name, secs = '20', seed0 = '1'] = process.argv.slice(2);
const spec = R[name]; if (!spec) { console.log('recetas:', Object.keys(R).join(' ')); process.exit(1); }
let s = Number(seed0) * 7919 + 13;
const rnd = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (n) => Math.floor(rnd() * n);
const { w, h } = spec;

function layout() {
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

const t0 = Date.now(); let best = []; let tried = 0;
while (Date.now() - t0 < Number(secs) * 1000) {
  tried++;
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
  const freeK = []; for (let k = 0; k < w * h; k++) if (!lv.occ.has(k) && !on.has(k)) freeK.push(k);
  freeK.sort(() => rnd() - 0.5).slice(0, spec.rocks).forEach((k) => { lv.pieces.push({ t: 'rock', x: k % w, y: (k / w) | 0 }); lv.occ.add(k); });
  // estado inicial revuelto
  const solR = lv.pieces.map((p) => p.r); const solS = lv.pieces.map((p) => p.s);
  let okInit = false;
  for (let k = 0; k < 12 && !okInit; k++) {
    lv.pieces.forEach((p, i) => { if (isTurnable(p)) p.r = (solR[i] + 1 + ri(7)) % 8; if (p.rail) p.s = ri(p.rail.length); });
    const ti = trace(lv, initialState(lv));
    okInit = !ti.solved && ti.lit === 0 && ti.segs.length >= 2 && ti.motes.size <= 1;
  }
  if (!okInit) continue;
  const res = solve(lv, { limit: 400, budget: 60000 });
  if (res.truncated) continue;
  const full = res.solutions.filter((q) => q.motes === 3);
  if (full.length !== 1 || res.solutions.length > spec.any) continue;
  const c = cost(lv, full[0]); if (c < spec.cost[0] || c > spec.cost[1]) continue;
  const cx = t.segs.reduce((a, g) => a + g.len, 0);
  // lo ideal: una única ruta perfecta y alguna alternativa imperfecta (se resuelve sin agobio y luego apetece perfeccionar)
  const n = res.solutions.length; const score = (n === 1 ? 6 : n <= 8 ? 14 : 14 - n * 0.2) + cx * 0.4 + t.segs.length + (lv.pieces.filter((p) => p.t === 'mirror').length);
  delete lv.occ; best.push({ score, lv, any: res.solutions.length, c, sol: full[0] });
  best.sort((a, b) => b.score - a.score); best = best.slice(0, 4);
}
console.log(`receta ${name}: ${tried} intentos`);
for (const b of best) {
  console.log(`\n── nota ${b.score.toFixed(1)} · soluciones ${b.any} · toques ${b.c}`);
  console.log(ascii(b.lv, { r: b.sol.r, s: b.sol.s }));
  console.log(JSON.stringify(b.lv.pieces.map((p) => { const q = { ...p }; if (q.r === undefined) delete q.r; if (q.s === undefined) delete q.s; return q; })));
}
