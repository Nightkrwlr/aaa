/** Solucionador exhaustivo: solo ramifica las piezas que la luz llega a tocar. Lo usan las herramientas y las pruebas. */
import { trace, cellOf, isTurnable, NeedPiece } from './optics.js';

export function* railStates(level) {
  const idx = level.pieces.map((p, i) => (p.rail ? i : -1)).filter((i) => i >= 0);
  const s = level.pieces.map((p) => p.s ?? 0);
  function* go(k) {
    if (k === idx.length) {
      const seen = new Set(); let ok = true;
      for (let i = 0; i < level.pieces.length; i++) {
        const [x, y] = cellOf(level, { s }, i); const key = y * 100 + x;
        if (seen.has(key)) { ok = false; break; } seen.add(key);
      }
      if (ok) yield s.slice();
      return;
    }
    for (let v = 0; v < level.pieces[idx[k]].rail.length; v++) { s[idx[k]] = v; yield* go(k + 1); }
  }
  yield* go(0);
}

/** devuelve soluciones como { r, s, motes, used }; r = -1 en las piezas que la luz no necesita */
export function solve(level, { limit = 5000, budget = 4e5 } = {}) {
  const out = []; let nodes = 0; let truncated = false;
  const base = level.pieces.map((p) => (isTurnable(p) ? -1 : p.r ?? 0));
  for (const s of railStates(level)) {
    const stack = [base];
    while (stack.length) {
      if (++nodes > budget || out.length >= limit) { truncated = true; stack.length = 0; break; }
      const r = stack.pop();
      try {
        const t = trace(level, { r, s });
        if (t.solved) out.push({ r, s, motes: t.motes.size, used: t.used.size });
      } catch (e) {
        if (!(e instanceof NeedPiece)) throw e;
        for (let v = 7; v >= 0; v--) { const c = r.slice(); c[e.i] = v; stack.push(c); }
      }
    }
    if (truncated) break;
  }
  return { solutions: out, nodes, truncated };
}

/** toques mínimos desde el estado inicial (el giro puede ir en ambos sentidos; mover por el raíl cuenta como uno) */
export function cost(level, sol) {
  let n = 0;
  level.pieces.forEach((p, i) => {
    if (isTurnable(p) && sol.r[i] >= 0) { const k = (((sol.r[i] - (p.r ?? 0)) % 8) + 8) % 8; n += Math.min(k, 8 - k); }
    if (p.rail && sol.s[i] !== (p.s ?? 0)) n++;
  });
  return n;
}

export function ascii(level, state) {
  const G = Array.from({ length: level.h }, () => Array(level.w).fill('·'));
  const ch = { src: '☼', goal: '✿', mirror: '/', split: '%', prism: '△', filter: 'o', portal: '@', bell: '!', gate: '=', rock: '#', mote: '*' };
  level.pieces.forEach((p) => p.rail?.forEach(([x, y]) => { G[y][x] = '-'; }));
  level.pieces.forEach((p, i) => { const [x, y] = cellOf(level, state, i); G[y][x] = (p.t === 'mirror' && p.fix) ? 'F' : ch[p.t]; });
  return G.map((r) => r.join(' ')).join('\n');
}
