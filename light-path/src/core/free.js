/**
 * Óptica libre: la luz viaja en cualquier ángulo y cada espejo refleja según su orientación real, sin rejilla ni posiciones fijas.
 * Módulo puro, con el mismo resultado que `trace` de optics.js (segs, goals, bells, motes, open, solved) para que el juego use uno u otro.
 *
 * Las piezas son discos de radio generoso: basta con que el rayo toque cualquier parte de un loto o de un espejo. El rayo se refleja en el
 * punto del cristal al que llega, así que barrer con un espejo mueve la luz de forma continua, sin saltos.
 */
import { cellOf } from './optics.js';
const STEP = Math.PI / 8;
/** radio de cada pieza, en casillas */
export const RADIUS = { mirror: 0.4, split: 0.4, goal: 0.46, prism: 0.38, filter: 0.4, portal: 0.4, bell: 0.4, gate: 0.42, mote: 0.36, rock: 0.36, src: 0.3 };
const GLASS = 0.33; const EDGE = Math.sin(0.05); // media anchura del cristal · de canto (menos de 3°) la luz pasa rozando
const MAX = 72; const DEEP = 26;

/** posición y ángulo reales de cada pieza a partir del estado (r y s pueden tener decimales) */
export const poses = (level, state) => level.pieces.map((p, i) => { const [x, y] = cellOf(level, state, i); return { x, y, a: (state.r[i] ?? 0) * STEP }; });

function pass(level, pose, openGates) {
  const { w, h, pieces } = level; const segs = []; const goals = new Map(); const bells = new Set(); const motes = new Set(); const used = new Set(); const queue = []; const seen = new Set();
  const emit = (x, y, a, c, parent, dist, from, kind, key, deep) => {
    if (!c || deep > DEEP || segs.length + queue.length >= MAX) return; const dx = Math.cos(a); const dy = Math.sin(a);
    const same = `${from}|${c}|${Math.round(x * 60)}|${Math.round(y * 60)}|${Math.round(dx * 300)}|${Math.round(dy * 300)}`; if (seen.has(same)) return; seen.add(same); // dos espejos enfrentados
    queue.push({ x, y, a, dx, dy, c, parent, dist, from, key: `${key}>${from}${kind}${c}`, deep });
  };
  pieces.forEach((p, i) => { if (p.t === 'src') emit(p.x, p.y, (p.d * Math.PI) / 4, p.c ?? 7, -1, 0, i, 's', '', 0); });
  for (let q = 0; q < queue.length; q++) {
    const b = queue[q]; const far = []; let end = -1; let len = Infinity; let hx = 0; let hy = 0;
    // borde del jardín
    for (const [o, d, lo, hi] of [[b.x, b.dx, -1, w], [b.y, b.dy, -1, h]]) if (Math.abs(d) > 1e-9) len = Math.min(len, Math.max(0.01, ((d > 0 ? hi : lo) - o) / d));
    for (let i = 0; i < pieces.length; i++) {
      if (i === b.from) continue; const p = pieces[i]; const P = pose[i]; const ex = P.x - b.x; const ey = P.y - b.y; const t = ex * b.dx + ey * b.dy; if (t <= 0.02) continue;
      const off = ex * b.dy - ey * b.dx; const R = RADIUS[p.t]; if (Math.abs(off) >= R) continue; const cap = Math.sqrt(R * R - off * off);
      if (p.t === 'mote' || p.t === 'bell' || (p.t === 'gate' && openGates.has(p.g))) { far.push({ i, at: t }); continue; }
      let at = t; let x = b.x + b.dx * t; let y = b.y + b.dy * t;
      if (p.t === 'mirror' || p.t === 'split') {
        const mx = Math.cos(P.a); const my = Math.sin(P.a); const cross = b.dx * my - b.dy * mx; if (Math.abs(cross) < EDGE) continue;
        const u = Math.max(-GLASS, Math.min(GLASS, (ey * b.dx - ex * b.dy) / cross)); x = P.x + mx * u; y = P.y + my * u; at = (x - b.x) * b.dx + (y - b.y) * b.dy; // punto del cristal al que llega
      } else if (p.t === 'rock' || p.t === 'gate' || p.t === 'src') { at = t - cap * 0.85; x = b.x + b.dx * at; y = b.y + b.dy * at; } else if (p.t === 'goal') { x = P.x; y = P.y; } // el loto recoge la luz en su corazón
      if (at < len) { len = Math.max(0.01, at); end = i; hx = x; hy = y; }
    }
    if (end < 0) { hx = b.x + b.dx * len; hy = b.y + b.dy * len; }
    const id = segs.length; const hits = far.filter((f) => f.at < len).sort((m, n) => m.at - n.at); hits.forEach(({ i }) => { if (pieces[i].t === 'mote') motes.add(i); else { used.add(i); if (pieces[i].t === 'bell') bells.add(pieces[i].g); } });
    segs.push({ id, key: b.key, x0: b.x, y0: b.y, x1: hx, y1: hy, a: b.a, c: b.c, len, start: b.dist, parent: b.parent, from: b.from, end, hits, out: end < 0 }); if (end < 0) continue;
    const p = pieces[end]; const P = pose[end]; const dist = b.dist + len; used.add(end); const go = (a, c, kind, from = end, x = hx, y = hy) => emit(x, y, a, c, id, dist, from, kind, b.key, b.deep + 1);
    switch (p.t) {
      case 'mirror': go(2 * P.a - b.a, b.c, 'r'); break;
      case 'split': go(b.a, b.c, 't'); go(2 * P.a - b.a, b.c, 'r'); break;
      case 'prism': go(b.a - Math.PI / 4, b.c & 1, 'a'); go(b.a, b.c & 2, 'b'); go(b.a + Math.PI / 4, b.c & 4, 'c'); break;
      case 'filter': go(b.a, b.c & p.c, 'f'); break;
      case 'portal': { const o = pieces.findIndex((z, j) => j !== end && z.t === 'portal' && z.g === p.g); used.add(o); go(b.a, b.c, 'p', o, pose[o].x + hx - P.x, pose[o].y + hy - P.y); break; }
      case 'goal': goals.set(end, (goals.get(end) ?? 0) | b.c); break;
      default: break;
    }
  }
  return { segs, goals, bells, motes, used };
}

/** traza toda la luz; las puertas, por punto fijo como en `trace` */
export function traceFree(level, pose) {
  let open = new Set(); let res;
  for (let k = 0; k < 8; k++) { res = pass(level, pose, open); const n = open.size; open = new Set([...open, ...res.bells]); if (open.size === n) break; }
  res.open = open; res.solved = true; res.lit = 0; res.goalCount = 0;
  level.pieces.forEach((p, i) => { if (p.t !== 'goal') return; res.goalCount++; if ((res.goals.get(i) ?? 0) === (p.c ?? 7)) res.lit++; else res.solved = false; });
  return res;
}
