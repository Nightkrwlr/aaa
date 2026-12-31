/**
 * Óptica de Light Path. Módulo puro (sin three ni DOM): lo usan el juego, el solucionador y las pruebas.
 *
 * La luz viaja por el centro de las casillas en 8 direcciones (d = 0..7, pasos de 45°; 0 = +x, 2 = +y).
 * Un espejo tiene 8 orientaciones (r = 0..7, pasos de 22,5°), de modo que reflejar es exactamente d' = r − d:
 * cada toque gira el espejo 22,5° y el rayo reflejado 45°. Todo se queda siempre en la rejilla.
 *
 * El color es una máscara de bits: 1 coral · 2 jade · 4 azul (7 = luz blanca).
 */
export const DX = [1, 1, 0, -1, -1, -1, 0, 1];
export const DY = [0, 1, 1, 1, 0, -1, -1, -1];
const mod8 = (n) => ((n % 8) + 8) % 8;

/** piezas que el jugador puede girar */
export const isTurnable = (p) => (p.t === 'mirror' || p.t === 'split') && !p.fix;
export const isMovable = (p) => !!p.rail;

export const reflect = (d, r) => mod8(r - d);

/** estado inicial de un nivel: orientación y posición en el raíl de cada pieza */
export const initialState = (level) => ({
  r: level.pieces.map((p) => p.r ?? 0),
  s: level.pieces.map((p) => p.s ?? 0),
});
export const cloneState = (st) => ({ r: st.r.slice(), s: st.s.slice() });

export function cellOf(level, state, i) {
  const p = level.pieces[i];
  if (!p.rail) return [p.x, p.y];
  const s = state.s[i]; const k = Math.floor(s); if (k === s) return p.rail[s];
  const [ax, ay] = p.rail[k]; const [bx, by] = p.rail[k + 1]; return [ax + (bx - ax) * (s - k), ay + (by - ay) * (s - k)]; // giro libre: entre dos casillas
}

/** excepción ligera que usa el solucionador: «necesito saber cómo está girada la pieza i» */
export class NeedPiece { constructor(i) { this.i = i; } }

const MAX_SEGMENTS = 96;

function pass(level, state, openGates) {
  const { w, h, pieces } = level;
  const grid = new Int16Array(w * h).fill(-1);
  for (let i = 0; i < pieces.length; i++) {
    if (i === state.gone) continue; // pieza en el aire mientras se arrastra: no toca la luz
    const [x, y] = cellOf(level, state, i);
    grid[y * w + x] = i;
  }
  const segs = [];
  const goals = new Map(); const bells = new Set(); const motes = new Set(); const used = new Set();
  const seen = new Set();
  const queue = [];
  const emit = (x, y, d, c, parent, dist, from) => {
    if (!c) return;
    const k = ((y * w + x) * 8 + d) * 8 + c;
    if (seen.has(k) || segs.length + queue.length >= MAX_SEGMENTS) return;
    seen.add(k); queue.push({ x, y, d, c, parent, dist, from });
  };
  for (let i = 0; i < pieces.length; i++) if (pieces[i].t === 'src') emit(pieces[i].x, pieces[i].y, pieces[i].d, pieces[i].c ?? 7, -1, 0, i);

  for (let q = 0; q < queue.length; q++) {
    const b = queue[q];
    const step = b.d & 1 ? Math.SQRT2 : 1;
    let x = b.x; let y = b.y; let n = 0; const hits = [];
    let end = -1;
    for (;;) {
      x += DX[b.d]; y += DY[b.d]; n++;
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      const i = grid[y * w + x];
      if (i < 0) continue;
      const p = pieces[i];
      if (p.t === 'mote') { motes.add(i); hits.push({ i, at: n * step }); continue; }
      if (p.t === 'bell') { bells.add(p.g); used.add(i); hits.push({ i, at: n * step }); continue; }
      if (p.t === 'gate' && openGates.has(p.g)) { used.add(i); hits.push({ i, at: n * step }); continue; }
      if ((p.t === 'mirror' || p.t === 'split') && state.r[i] >= 0 && i !== state.free && reflect(b.d, state.r[i]) === b.d) continue; // de canto: la luz pasa rozando
      end = i; break;
    }
    const len = n * step;
    const id = segs.length;
    segs.push({ id, x0: b.x, y0: b.y, x1: x, y1: y, d: b.d, c: b.c, len, start: b.dist, parent: b.parent, from: b.from, end, hits, out: end < 0 });
    if (end < 0) continue;
    const p = pieces[end]; const dist = b.dist + len;
    used.add(end);
    switch (p.t) {
      case 'mirror':
        if (state.r[end] < 0) throw new NeedPiece(end);
        if (end !== state.free) emit(x, y, reflect(b.d, state.r[end]), b.c, id, dist, end); break;
      case 'split':
        if (state.r[end] < 0) throw new NeedPiece(end);
        emit(x, y, b.d, b.c, id, dist, end);
        if (end !== state.free) emit(x, y, reflect(b.d, state.r[end]), b.c, id, dist, end); break;
      case 'prism':
        emit(x, y, mod8(b.d - 1), b.c & 1, id, dist, end);
        emit(x, y, b.d, b.c & 2, id, dist, end);
        emit(x, y, mod8(b.d + 1), b.c & 4, id, dist, end); break;
      case 'filter': emit(x, y, b.d, b.c & p.c, id, dist, end); break;
      case 'portal': {
        const o = pieces.findIndex((z, j) => j !== end && z.t === 'portal' && z.g === p.g);
        used.add(o);
        emit(pieces[o].x, pieces[o].y, b.d, b.c, id, dist, o); break;
      }
      case 'goal': goals.set(end, (goals.get(end) ?? 0) | b.c); break;
      default: break; // roca, puerta cerrada, fuente: la luz se detiene
    }
  }
  return { segs, goals, bells, motes, used };
}

/**
 * Traza toda la luz de un nivel. Las puertas se resuelven por punto fijo: abrir una puerta solo puede añadir luz,
 * así que el proceso es monótono y siempre termina.
 */
export function trace(level, state) {
  let open = new Set(); let res;
  for (let k = 0; k < 8; k++) {
    res = pass(level, state, open);
    let grew = false;
    for (const g of res.bells) if (!open.has(g)) { grew = true; break; }
    if (!grew) break;
    open = new Set([...open, ...res.bells]);
  }
  res.open = open;
  res.solved = true; res.lit = 0; res.goalCount = 0;
  level.pieces.forEach((p, i) => {
    if (p.t !== 'goal') return;
    res.goalCount++;
    if ((res.goals.get(i) ?? 0) === (p.c ?? 7)) res.lit++; else res.solved = false;
  });
  return res;
}
