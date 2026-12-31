/**
 * Buscador de soluciones con giro libre. Sigue la luz: cada espejo que se ilumina prueba a apuntar a cada pieza a la que podría enviarla,
 * por el centro y por los lados, y cada pieza con raíl se prueba en varios puntos. Encuentra atajos en diagonal que en una rejilla no existirían.
 */
import { traceFree, poses } from './free.js';
import { isTurnable, cellOf } from './optics.js';
const AIMS = ['goal', 'mirror', 'split', 'prism', 'filter', 'portal', 'bell', 'gate'];

/** onSolve(estado, usados) por cada solución; devuelve el número de trazados */
export function solveFree(level, { max = 9, side = [0, -0.24, 0.24], rails = 4, budget = 2e6, onSolve }) {
  const P = level.pieces; const turn = P.map(isTurnable); let n = 0; const rail = P.map((p, i) => (p.rail ? i : -1)).filter((i) => i >= 0);
  const walk = (r, s, set) => {
    if (n++ > budget) return; const pose = poses(level, { r, s }); const T = traceFree(level, pose);
    // primer espejo iluminado que aún no se ha decidido
    let i = -1; let seg = null; for (const g of T.segs) if (g.end >= 0 && turn[g.end] && !set.has(g.end)) { i = g.end; seg = g; break; }
    if (T.solved) { const used = [...T.used].filter((k) => turn[k]); if (used.every((k) => set.has(k))) { if (onSolve({ r: r.slice(), s: s.slice() }, used, T) === false) n = Infinity; return; } }
    if (i < 0 || set.size >= max) return; const cand = [];
    for (let j = 0; j < P.length; j++) { if (j === i || !AIMS.includes(P[j].t)) continue; const dx = pose[j].x - pose[i].x; const dy = pose[j].y - pose[i].y; const D = Math.hypot(dx, dy); if (D < 0.6) continue; const a = Math.atan2(dy, dx); for (const o of side) cand.push((a + Math.asin(Math.min(0.9, o / D)) + seg.a) / 2); }
    cand.push(seg.a); // de canto: la luz pasa rozando
    set.add(i); for (const a of cand) { r[i] = ((((a * 8) / Math.PI) % 8) + 8) % 8; walk(r, s, set); if (n > budget) break; } set.delete(i);
  };
  const place = (k, s) => { if (k === rail.length) { walk(P.map((p) => p.r ?? 0), s, new Set()); return; } const i = rail[k]; const m = P[i].rail.length - 1; for (let q = 0; q <= m * (rails / 2); q++) { s[i] = q / (rails / 2); place(k + 1, s); } };
  place(0, P.map((p) => p.s ?? 0)); return n;
}

/**
 * Juega como una persona siguiendo la ruta perfecta: coloca cada espejo, en el orden de la luz, en un punto cualquiera de la zona en la que
 * el rayo sigue haciendo lo que debe, y corrige con el siguiente. Devuelve la zona más estrecha que encuentra (en grados) y si gana.
 */
export function human(level, rnd, { sloppy = 0.7, reach = 9, step = 0.1 } = {}) {
  const P = level.pieces; const st = { r: level.sol.r.slice(), s: level.sol.s.slice() }; const good = traceFree(level, poses(level, st)); const order = [];
  for (const g of good.segs) if (g.end >= 0 && isTurnable(P[g.end]) && !order.includes(g.end)) order.push(g.end);
  // lo que hace cada espejo: a qué piezas llega la luz que sale de él, hasta el siguiente espejo
  const key = (T, i) => { const out = new Set(); const go = (id, thru) => { for (const g of T.segs) if (g.parent === id && (!thru || g.a === thru.a)) { if (g.end >= 0) { out.add(`${g.end}:${g.c}`); if (!isTurnable(P[g.end])) go(g.id); else if (P[g.end].t === 'split') go(g.id, g); } } }; for (const g of T.segs) if (g.end === i) go(g.id); return out; };
  const want = order.map((i) => key(good, i)); let narrow = 99; let which = -1;
  for (let k = 0; k < order.length; k++) {
    const i = order[k]; const base = st.r[i]; const ok = (d) => { st.r[i] = base + d / 22.5; const T = traceFree(level, poses(level, st)); const h = key(T, i); for (const w of want[k]) if (!h.has(w)) return false; return true; };
    const zone = []; for (let d = -reach; d <= reach; d += step) if (ok(d)) zone.push(d); if (!zone.length) return { narrow: 0, which: i, won: false };
    // tramo continuo más cercano a la ruta perfecta
    let a = zone.reduce((m, d) => (Math.abs(d) < Math.abs(m) ? d : m), 99); let b = a; while (ok(b + step) && b < reach) b += step; while (ok(a - step) && a > -reach) a -= step;
    if (b - a < narrow) { narrow = b - a; which = i; } st.r[i] = base + ((a + b) / 2 + ((b - a) / 2) * sloppy * (rnd() * 2 - 1)) / 22.5;
  }
  const T = traceFree(level, poses(level, st)); return { narrow, which, won: T.solved, motes: T.motes.size };
}

/** ¿cuántos espejos hacen falta como poco? Mezcla el buscador con pruebas al azar, que ven lo que él no contempla */
export function shortest(level, { budget = 6e4, random = 0, rnd = Math.random, below = 0 } = {}) {
  let best = 99; let state = null; const see = (st, used) => { if (used.length < best) { best = used.length; state = st; } return !(best < below); };
  const n = solveFree(level, { budget, onSolve: see }); if (best < below) return { best, state, full: true };
  for (let k = 0; k < random; k++) { const st = { r: level.pieces.map((p) => (isTurnable(p) ? rnd() * 8 : p.r ?? 0)), s: level.pieces.map((p) => (p.rail ? rnd() * (p.rail.length - 1) : 0)) }; const T = traceFree(level, poses(level, st)); if (T.solved) see(st, [...T.used].filter((i) => isTurnable(level.pieces[i]))); }
  return { best, state, full: n <= budget };
}

export function ascii(level, state) {
  const G = Array.from({ length: level.h }, () => Array(level.w).fill('·')); const ch = { src: '☼', goal: '✿', mirror: '/', split: '%', prism: '△', filter: 'o', portal: '@', bell: '!', gate: '=', rock: '#', mote: '*' };
  level.pieces.forEach((p) => p.rail?.forEach(([x, y]) => { G[y][x] = '-'; })); level.pieces.forEach((p, i) => { const [x, y] = cellOf(level, state, i); G[y][x] = ch[p.t]; }); return G.map((r) => r.join(' ')).join('\n');
}
