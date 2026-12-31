/**
 * Gestos sobre el jardín. Mismo criterio con dedo y con ratón:
 *  · toque: un paso de giro. Un dedo siempre tiembla algo, así que un toque corto cuenta aunque se desplace un poco.
 *  · deslizar sobre un espejo: gira con recorrido fijo (PX píxeles por paso, da igual lo cerca del centro que se toque). La
 *    pieza acompaña al dedo desde el primer momento y encaja en cada paso, con holgura para que no baile entre dos.
 *  · deslizar una pieza con raíl: la pieza sigue al dedo por el raíl.
 *  · deslizar en vacío: cámara. Dos dedos a la vez: zoom. Un dedo ya apoyado (el pulgar que sujeta el móvil) no estorba.
 */
import { isTurnable } from './core/optics.js';
const PX = 46; const SNAP = 0.62; const SLACK = 0.14; // píxeles por paso · fracción de paso que lo confirma · holgura del raíl, en casillas
const STEP = Math.PI / 8; const TAP_PX = 18; const TAP_MS = 320; const PINCH_MS = 250;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function bindInput(G) {
  const c = G.canvas; const pts = new Map(); let pinch = null; const buzz = (e) => { if (e.pointerType !== 'mouse') navigator.vibrate?.(8); };
  const gap = () => { const a = pts.get(pinch.a); const b = pts.get(pinch.b); return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
  const drop = () => { const D = G.drag; G.drag = null; if (D?.P) { D.P.off = D.P.sx = D.P.sz = 0; D.P.held = false; if (D.touch) D.P.hoverT = 0; } return D; };

  c.addEventListener('pointerdown', (e) => {
    const touch = e.pointerType !== 'mouse'; if (!touch && e.button !== 0 && e.button !== 2) return;
    try { c.setPointerCapture(e.pointerId); } catch { /* el puntero ya no está */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); if (G.titleMode || !G.level) return;
    const P = G.won ? null : G.pickAt(e.clientX, e.clientY, touch);
    if (pts.size === 2 && !pinch) { const [[a, A], [b]] = [...pts]; if (e.timeStamp - A.t < PINCH_MS || !P) { drop(); pinch = { a, b, k: 1 }; pinch.k = gap() * G.orbit.zoom; return; } }
    if (pinch || G.drag?.P) return; drop();
    G.drag = { id: e.pointerId, P, touch, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, moved: false, back: e.button === 2 || e.shiftKey, acc: 0, rec: false };
    if (P) { P.hoverT = 1; if (touch) P.hover = Math.max(P.hover, 0.6); } // respuesta visible en el mismo fotograma del toque
  });

  const begin = (D, e) => {
    D.moved = true; D.x = e.clientX; D.y = e.clientY; D.az = G.orbit.az; D.pitch = G.orbit.pitch; if (!D.P) { G.camEase = Math.min(G.camEase, 0.35); return; }
    D.P.held = true; const [x, y] = G.screenOf(D.P); const dx = e.clientX - D.x0; const dy = e.clientY - D.y0;
    if (D.P.p.rail) { D.g = G.ground(e.clientX, e.clientY); D.from = D.P.p.rail[G.state.s[D.P.i]]; return; }
    // el frente de la pieza acompaña al dedo; en vertical, el lado por el que se ha cogido
    D.flat = Math.abs(dx) >= Math.abs(dy); D.sign = D.flat ? -1 : D.x0 >= x ? 1 : -1;
  };
  const rotate = (D, e) => {
    D.acc += ((D.flat ? e.clientX - D.x : e.clientY - D.y) * D.sign) / PX; D.x = e.clientX; D.y = e.clientY;
    while (Math.abs(D.acc) > SNAP) { const s = Math.sign(D.acc); G.turn(D.P.i, s, !D.rec); D.rec = true; D.acc -= s; buzz(e); }
    D.P.off = D.acc * 0.55 * STEP;
  };
  const slide = (D, e) => {
    const { P } = D; const R = P.p.rail; const [gx, gz] = G.ground(e.clientX, e.clientY); const tx = D.from[0] + gx - D.g[0]; const ty = D.from[1] + gz - D.g[1];
    const far = ([x, y]) => Math.hypot(x - tx, y - ty); let b = G.state.s[P.i]; const cur = far(R[b]); let bd = cur; R.forEach((q, k) => { const d = far(q); if (d < bd) { bd = d; b = k; } });
    if (b !== G.state.s[P.i] && bd < cur - SLACK) { G.slideTo(P.i, b, !D.rec); D.rec = true; buzz(e); }
    // punto del raíl más cercano al dedo: la pieza se asoma hacia él sin llegar a separarse de la luz
    const s = G.state.s[P.i]; const [ox, oy] = R[s]; let px = 0; let py = 0; let best = far(R[s]);
    for (const q of [R[s - 1], R[s + 1]]) if (q) { const vx = q[0] - ox; const vy = q[1] - oy; const k = clamp(((tx - ox) * vx + (ty - oy) * vy) / (vx * vx + vy * vy), 0, 1); const d = Math.hypot(ox + vx * k - tx, oy + vy * k - ty); if (d < best) { best = d; px = vx * k; py = vy * k; } }
    P.sx = px * 0.5; P.sz = py * 0.5;
  };
  c.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { G.par.x = (e.clientX / innerWidth) * 2 - 1; G.par.y = (e.clientY / innerHeight) * 2 - 1; } else G.par.x = G.par.y = 0;
    const q = pts.get(e.pointerId); if (q) { q.x = e.clientX; q.y = e.clientY; }
    if (pinch) { if (e.pointerId === pinch.a || e.pointerId === pinch.b) G.orbit.zoom = clamp(pinch.k / gap(), 0.55, 1.25); return; }
    const D = G.drag;
    if (!D) { if (e.pointerType === 'mouse' && G.level && !G.titleMode && !G.won) { const P = G.pickAt(e.clientX, e.clientY); G.pieces.forEach((o) => { o.hoverT = o === P ? 1 : 0; }); c.style.cursor = P ? 'pointer' : 'default'; } return; }
    if (D.id !== e.pointerId || (D.P && G.won)) return;
    if (!D.moved) { if (Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < (D.touch ? 9 : 6)) return; begin(D, e); return; }
    if (!D.P) { const k = D.touch ? 0.0021 : 0.0035; G.orbit.az = clamp(D.az - (e.clientX - D.x) * k, -0.75, 0.75); G.orbit.pitch = clamp(D.pitch + (e.clientY - D.y) * k * 0.8, -0.45, 0.4); } else if (D.P.p.rail) slide(D, e); else if (isTurnable(D.P.p)) rotate(D, e);
  });

  const up = (e) => {
    pts.delete(e.pointerId); if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) { pinch = null; return; }
    if (G.drag?.id !== e.pointerId) return; const D = drop(); if (!D.P || D.rec || e.type !== 'pointerup') return;
    const quick = e.timeStamp - D.t < TAP_MS; const tap = !D.moved || (quick && Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < TAP_PX);
    if (tap) { G.turn(D.P.i, D.back ? -1 : 1); buzz(e); } else if (quick && Math.abs(D.acc) > 0.2) { G.turn(D.P.i, Math.sign(D.acc)); buzz(e); } // barrido corto y rápido: un paso hacia ese lado
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, up);
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  c.addEventListener('wheel', (e) => { e.preventDefault(); G.orbit.zoom = clamp(G.orbit.zoom * Math.exp(e.deltaY * 0.0008), 0.55, 1.25); }, { passive: false });
}
