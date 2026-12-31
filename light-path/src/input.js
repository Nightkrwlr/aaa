/**
 * Girar los espejos con su aro. Mismo criterio con dedo y con ratón:
 *  · tocar un espejo abre su aro; tocar fuera lo cierra.
 *  · girar el aro mueve el espejo a la vez que el dedo y el rayo barre con él. Se puede coger por cualquier punto, sin saltos.
 *  · arrastrar un espejo con raíl lo mueve por el raíl.
 *  · arrastrar en vacío: asomarse alrededor del jardín. Dos dedos a la vez: zoom.
 *
 * Los eventos solo anotan dónde está el dedo. El movimiento se calcula una vez por fotograma en `step`, así que es igual de suave
 * lleguen como lleguen los toques.
 */
import { isTurnable } from './core/optics.js';
const STEP = Math.PI / 8; const TAU = Math.PI * 2; const SOFT = 0.5; const LOCK = 0.03; const FREE = 0.06; const PINCH_MS = 250;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)); const mod8 = (n) => ((n % 8) + 8) % 8; const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); const ease = (dt, k) => 1 - Math.exp(-dt * k);
/** imán suave: va algo más lento cerca de cada posición y algo más rápido entre dos, sin escalones en ningún punto */
const magnet = (u, soft) => u - (soft / TAU) * Math.sin(TAU * u);

export function bindInput(G) {
  const c = G.canvas; const pts = new Map(); let pinch = null; const buzz = (D) => { if (D.touch) navigator.vibrate?.(9); };
  const gap = () => { const a = pts.get(pinch.a); const b = pts.get(pinch.b); return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
  const polar = (P, x, y) => { const [gx, gz] = G.ground(x, y); const dx = gx - P.group.position.x; const dz = gz - P.group.position.z; return [Math.hypot(dx, dz), Math.atan2(dz, dx)]; };
  /** posición de la pieza en unidades de paso (giro) o de casilla (raíl) */
  const pose = (D, v) => { if (D.mode === 'turn') { D.P.angleT = D.P.angle = v * STEP; return; } const R = D.P.p.rail; const s = G.state.s[D.P.i]; const n = R.length - 1; D.P.sx = ((v - s) * (R[n][0] - R[0][0])) / n; D.P.sz = ((v - s) * (R[n][1] - R[0][1])) / n; };
  const commit = (D, n, free) => { if (D.mode === 'turn') G.orient(D.P.i, mod8(n), free); else G.carry(D.P.i, n, free); };

  G.lag = G.lagT = 24; const now = () => G.now?.() ?? performance.now();
  /** nueva posición del dedo, con la hora a la que de verdad se tocó; al frenar se hace caso antes, para no pasarse */
  const aim = (D, to, t) => { if (G.free) { const l = D.trail[D.trail.length - 1]; const age = now() - l.t; if (D.got && age < 90) G.lagT = clamp(Math.max(age + 3, G.lagT - 0.25), 18, 75); if (t > l.t) D.trail.push({ t, v: to }); else l.v = to; D.got = true; D.to = to; return; } const ms = t - D.at; if (ms > 0.5) { const v = ((to - D.to) * 1000) / Math.max(ms, 4); const slowing = v * D.vel < 0 || Math.abs(v) < Math.abs(D.vel); D.vel += (v - D.vel) * (1 - Math.exp(-ms / (slowing ? 10 : 26))); D.at = t; } D.to = to; };
  /**
   * Giro libre: la pieza va por donde ha pasado el dedo y nada más. Se dibuja un pelo por detrás, uniendo toques reales, así que es suave
   * sin tener que adivinar. Ese retraso es el que necesita cada móvil según cada cuánto entrega los toques (de 18 a 75 ms): si el dedo para, para; nunca se pasa ni vuelve atrás. Al soltar se queda exactamente donde se ve.
   */
  const stepFree = (D, dt) => {
    if (D.done) { finish(D); return; }
    G.lag += (G.lagT - G.lag) * ease(dt, 9); const t = D.clock = Math.max(D.clock, now() - G.lag); const Q = D.trail; while (Q.length > 1 && Q[1].t <= t) Q.shift(); const [a, b] = Q; const goal = !b || t <= a.t ? a.v : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
    D.raw += (goal - D.raw) * ease(dt, 45 + 75 * clamp(Math.abs(goal - D.raw) * 6, 0, 1)); if (Math.abs(goal - D.raw) < 0.002) D.raw = goal;
    if (!D.did) { if (Math.abs(D.raw - D.base) < 0.004) return; G.push(); D.did = true; } G.put(D.P.i, D.mode, D.raw); pose(D, D.raw);
  };
  /** un fotograma de movimiento; lo llama Game.update */
  const step = (D, dt) => {
    if (G.free) { stepFree(D, dt); return; }
    // los toques llegan a trompicones y con retraso: se sigue hasta ahora con la velocidad que llevaba el dedo, y dos filtros redondean el resto
    const late = Math.max(0, now() - D.at); if (late > 70) D.vel *= Math.exp(-dt * 18);
    const speed = Math.abs(D.vel); if (!D.done) { const goal = clamp(D.to + (D.vel * Math.min(late, 48)) / 1000, D.lo, D.hi); const k = ease(dt, 55); D.near += (goal - D.near) * k; D.raw += (D.near - D.raw) * k; }
    D.soft += (SOFT / (1 + (speed / 2.5) ** 2) - D.soft) * ease(dt, 10); // girando deprisa el imán casi desaparece
    const n = D.done ? D.n : Math.round(D.raw); const u = D.raw - n;
    // al parar cerca de una posición, o al soltar, se asienta sola en ella
    const rest = D.done || (speed < 0.35 && Math.abs(u) < 0.3); D.pull += ((rest ? 1 : 0) - D.pull) * ease(dt, D.done ? 13 : rest ? 7 : 16);
    const v = n + (D.done ? u : magnet(u, D.soft)) * (1 - D.pull); pose(D, v); const off = Math.abs(v - n); const free = D.free ? off > LOCK : off > FREE;
    if (n !== D.n || free !== D.free) { if (!D.did) { G.push(); D.did = true; } D.n = n; D.free = free; commit(D, n, free); pose(D, v); if (!free && D.said !== n) { D.said = n; if (D.mode === 'turn') G.audio.turn(mod8(n)); else G.audio.slide(); buzz(D); } }
    if (D.done && off < 0.002) finish(D);
  };
  const finish = (D) => {
    if (G.move !== D) return; G.move = null;
    if (G.free) { D.P.live = false; D.P.sx = D.P.sz = 0; if (D.did && Math.abs(D.raw - D.base) < 0.02) G.forget(); if (D.did) G.on.touch?.(); return; }
    if (D.free) commit(D, D.n, false); D.P.live = false; if (D.mode === 'turn') D.P.angleT = D.P.angle = D.n * STEP; else D.P.sx = D.P.sz = 0;
    if (D.did && (D.mode === 'turn' ? G.state.r[D.P.i] === D.r0 : G.state.s[D.P.i] === D.r0)) G.forget(); if (D.did) G.on.touch?.();
  };
  G.stepMove = (dt) => { if (G.move) step(G.move, dt); }; G.endMove = () => { if (G.move) { G.move.done = true; finish(G.move); } };
  const start = (D, mode) => {
    G.endMove(); D.mode = mode; const { P } = D; P.live = true; const at = mode === 'turn' ? P.angle / STEP : G.state.s[P.i]; Object.assign(D, { raw: at, near: at, to: at, base: at, vel: 0, at: D.at, trail: [{ t: D.at, v: at }], clock: 0, soft: SOFT, lo: mode === 'turn' ? -Infinity : 0, hi: mode === 'turn' ? Infinity : P.p.rail.length - 1, n: Math.round(at), said: Math.round(at), r0: mode === 'turn' ? G.state.r[P.i] : G.state.s[P.i], acc: 0, pull: 0, free: false, did: false, done: false }); G.move = D;
  };
  const drop = () => { const D = G.drag; G.drag = null; if (!D) return null; if (D.P && D.touch) D.P.hoverT = 0; if (D.kind === 'cam' && D.touch) G.orbit.az = G.orbit.pitch = 0; if (G.free && D.moved && D.P) G.pan.to = G.pan.x; if (G.move === D && G.free) D.done = true; else if (G.move === D) { D.done = true; D.n = clamp(Math.round(D.to), D.lo, D.hi); if (D.n !== (D.mode === 'turn' ? Math.round(D.P.angle / STEP) : G.state.s[D.P.i])) D.free = true; } return D; };

  c.addEventListener('pointerdown', (e) => {
    const touch = e.pointerType !== 'mouse'; if (!touch && e.button) return; const x = e.clientX; const y = e.clientY; try { c.setPointerCapture(e.pointerId); } catch { /* el puntero ya no está */ }
    pts.set(e.pointerId, { x, y, t: e.timeStamp }); if (G.titleMode || !G.level) return; const hit = G.won ? null : G.hitAt(x, y, touch); const far = G.sel ? polar(G.sel, x, y)[0] / G.ringR : 9;
    // con un aro abierto manda el aro; en su centro, su espejo; más allá, cualquier otra pieza
    const ring = !G.won && G.sel && hit !== G.sel && far > 0.45 && far < (hit ? 1.25 : 1.8);
    if (pts.size === 2 && !pinch) { const [[a, A], [b]] = [...pts]; if (e.timeStamp - A.t < PINCH_MS || !(hit || ring)) { drop(); pinch = { a, b, k: 1 }; pinch.k = gap() * G.orbit.zoom; return; } }
    if (pinch || (G.drag && G.drag.kind !== 'cam')) return; drop();
    const D = G.drag = { id: e.pointerId, kind: ring ? 'ring' : hit ? 'piece' : 'cam', P: ring ? G.sel : hit, hit, touch, x0: x, y0: y, x, y, t: e.timeStamp, moved: false, grip: null };
    if (ring) { D.a = D.grip = polar(D.P, x, y)[1]; } else if (hit) { D.was = G.sel === hit; G.select(hit); D.a = polar(hit, x, y)[1]; hit.hoverT = 1; if (touch) hit.hover = Math.max(hit.hover, 0.6); }
  });
  c.addEventListener('pointermove', (e) => {
    const x = e.clientX; const y = e.clientY; const q = pts.get(e.pointerId); if (q) { q.x = x; q.y = y; }
    if (e.pointerType === 'mouse' && !G.free && !G.drag && !G.sel) { G.par.x = (x / innerWidth) * 2 - 1; G.par.y = (y / innerHeight) * 2 - 1; } else if (e.pointerType !== 'mouse') G.par.x = G.par.y = 0;
    if (pinch) { if (e.pointerId === pinch.a || e.pointerId === pinch.b) G.orbit.zoom = clamp(pinch.k / gap(), 0.55, 1.25); return; }
    const D = G.drag;
    if (!D) { if (e.pointerType === 'mouse' && G.level && !G.titleMode && !G.won) { const h = G.hitAt(x, y); const far = G.sel ? polar(G.sel, x, y)[0] / G.ringR : 9; G.pieces.forEach((o) => { o.hoverT = o === h ? 1 : 0; }); c.style.cursor = h ? 'pointer' : far > 0.45 && far < 1.4 ? 'grab' : 'default'; } return; }
    if (D.id !== e.pointerId || (D.P && G.won)) return; const gone = Math.hypot(x - D.x0, y - D.y0);
    if (!D.moved) { if (gone < (D.kind === 'ring' ? 2 : D.touch ? 7 : 4)) { D.seen = e.timeStamp; return; } D.moved = true; D.at = D.seen ?? D.t; if (D.kind === 'cam') { D.x = x; D.y = y; D.az = G.orbit.az; D.pitch = G.orbit.pitch; G.camEase = Math.min(G.camEase, 0.35); } else if (D.kind === 'piece' && D.P.p.rail) { start(D, 'slide'); D.g = G.ground(D.x0, D.y0); } else if (isTurnable(D.P.p)) start(D, 'turn'); }
    if (D.kind === 'cam') { const k = D.touch ? 0.0021 : 0.0035; G.orbit.az = clamp(D.az - (x - D.x) * k, -0.75, 0.75); G.orbit.pitch = clamp(D.pitch + (y - D.y) * k * 0.8, -0.45, 0.4); return; }
    if (G.move !== D) return;
    if (D.mode === 'turn') { const [far, a] = polar(D.P, x, y); D.acc += wrap(a - D.a) * clamp(far / (G.ringR * 0.6), 0, 1) ** 2; D.a = D.grip = a; aim(D, D.base + D.acc / STEP, e.timeStamp); } // cerca del centro pesa cada vez menos: ahí el ángulo no significa nada
    else { const R = D.P.p.rail; const n = R.length - 1; const ax = R[n][0] - R[0][0]; const ay = R[n][1] - R[0][1]; const L2 = (ax * ax + ay * ay) / n; const [gx, gz] = G.ground(x, y); aim(D, clamp(D.base + ((gx - D.g[0]) * ax + (gz - D.g[1]) * ay) / L2, 0, n), e.timeStamp); }
  });
  const up = (e) => {
    pts.delete(e.pointerId); if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) { pinch = null; return; }
    if (G.drag?.id !== e.pointerId) return; const D = drop(); if (D.mode) G.on.turned?.(); if (e.type !== 'pointerup' || G.won) return;
    const tap = Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 9 && e.timeStamp - D.t < 350;
    if (D.kind === 'ring') { if (tap && D.hit && !D.did) { G.endMove(); G.select(D.hit); G.audio.ui(1); } } else if (D.kind === 'piece') { if (tap && !D.mode) { if (D.was) G.select(null); else G.audio.ui(1); } } else if (tap) G.select(null);
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, up);
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  c.addEventListener('wheel', (e) => { e.preventDefault(); G.orbit.zoom = clamp(G.orbit.zoom * Math.exp(e.deltaY * 0.0008), 0.55, 1.25); }, { passive: false });
}
