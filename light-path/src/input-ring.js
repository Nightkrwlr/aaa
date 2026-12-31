/**
 * Prototipo del aro. Tocar un espejo abre su aro; girarlo con el dedo mueve el espejo grado a grado (1:1, sin saltos al cogerlo) y
 * el rayo barre con él. Cada 22,5° hay un punto de encaje. Las piezas con raíl se arrastran cogiendo el propio espejo.
 */
const STEP = Math.PI / 8; const LOCK = 0.17; const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); const mod8 = (n) => ((n % 8) + 8) % 8;
/** meseta alrededor de cada posición: dentro, encajado; fuera, sigue al dedo de forma continua */
const notch = (raw) => { const n = Math.round(raw); const u = raw - n; const k = Math.max(0, Math.abs(u) - LOCK) / (0.5 - LOCK); return { n, at: n + Math.sign(u) * k * 0.5, free: k > 0 }; };

export function bindRing(G) {
  const c = G.canvas; const buzz = (D) => { if (D.touch) navigator.vibrate?.(10); };
  const polar = (P, x, y) => { const [gx, gz] = G.ground(x, y); const dx = gx - P.group.position.x; const dz = gz - P.group.position.z; return [Math.hypot(dx, dz), Math.atan2(dz, dx)]; };
  const grab = (D, x, y) => { D.mode = 'turn'; D.a = polar(D.P, x, y)[1]; D.acc = 0; D.r0 = G.state.r[D.P.i]; D.t0 = D.P.angleT; D.n = D.r0; D.grip = D.a; D.free = false; D.P.held = true; };
  const turn = (D, x, y) => {
    const [far, a] = polar(D.P, x, y); if (far < G.ringR * 0.35) { D.lost = true; return; } if (D.lost) { D.lost = false; D.a = a; } // cerca del centro el ángulo no significa nada
    D.acc += wrap(a - D.a); D.a = D.grip = a; const q = notch(D.r0 + D.acc / STEP); D.P.angleT = D.t0 + (q.at - D.r0) * STEP; const was = D.free; const moved = q.n !== D.n; D.n = q.n; D.free = q.free;
    if (moved || was !== q.free) { if (!D.did && (moved || q.free)) { G.push(); D.did = true; } G.place8(D.P.i, mod8(q.n), q.free); if (!q.free && (moved || was) && D.said !== q.n) { D.said = q.n; G.audio.turn(mod8(q.n)); buzz(D); } }
  };
  const slide = (D, x, y) => {
    const P = D.P; const R = P.p.rail; const [gx, gz] = G.ground(x, y); const ax = R[R.length - 1][0] - R[0][0]; const ay = R[R.length - 1][1] - R[0][1]; const len = Math.hypot(ax, ay); const unit = len / (R.length - 1);
    const raw = Math.min(R.length - 1, Math.max(0, D.s0 + ((gx - D.g[0]) * ax + (gz - D.g[1]) * ay) / len / unit)); const q = notch(raw); const was = D.free; const moved = q.n !== G.state.s[P.i]; D.free = q.free;
    if (moved || was !== q.free) { if (!D.did) { G.push(); D.did = true; } G.carry(P.i, q.n, q.free); if (!q.free && D.said !== q.n) { D.said = q.n; G.audio.slide(); buzz(D); } }
    P.sx = ((q.at - q.n) * ax) / (R.length - 1); P.sz = ((q.at - q.n) * ay) / (R.length - 1);
  };
  c.addEventListener('pointerdown', (e) => {
    if (G.drag || G.titleMode || !G.level || G.won || (e.pointerType === 'mouse' && e.button)) return; try { c.setPointerCapture(e.pointerId); } catch { /* el puntero ya no está */ }
    const x = e.clientX; const y = e.clientY; const touch = e.pointerType !== 'mouse'; const hit = G.hitAt(x, y, touch)?.P ?? null; const D = G.drag = { id: e.pointerId, touch, x0: x, y0: y, hit, P: null, mode: '', did: false, grip: null };
    // con el aro abierto manda el aro: solo su propio espejo, en el centro, tiene prioridad
    if (G.sel) { const [far] = polar(G.sel, x, y); if (hit !== G.sel && far > G.ringR * 0.5 && far < G.ringR * 1.75) { D.P = G.sel; D.ring = true; D.hold = polar(G.sel, x, y)[1]; return; } }
    if (hit) { D.P = hit; D.was = G.sel === hit; G.sel = hit; }
  });
  c.addEventListener('pointermove', (e) => {
    const D = G.drag; const x = e.clientX; const y = e.clientY; G.par.x = G.par.y = 0;
    if (!D) { if (e.pointerType === 'mouse' && G.level && !G.won) { const h = G.hitAt(x, y); c.style.cursor = h || (G.sel && polar(G.sel, x, y)[0] < G.ringR * 1.3) ? 'pointer' : 'default'; } return; }
    if (D.id !== e.pointerId || !D.P || G.won) return;
    if (!D.mode) {
      if (D.ring) { if (Math.hypot(x - D.x0, y - D.y0) < 4) return; grab(D, x, y); D.a = D.hold; } // el aro arranca desde donde se cogió: no pierde ni un grado
      else if (Math.hypot(x - D.x0, y - D.y0) < 8) return; else if (D.P.p.rail) { D.mode = 'slide'; D.g = G.ground(D.x0, D.y0); D.s0 = G.state.s[D.P.i]; D.said = D.s0; D.P.held = true; } else if (polar(D.P, x, y)[0] > G.ringR * 0.6) { grab(D, x, y); } else return;
    }
    if (D.mode === 'turn') turn(D, x, y); else slide(D, x, y);
  });
  const up = (e) => {
    const D = G.drag; if (D?.id !== e.pointerId) return; G.drag = null; const { P } = D;
    if (D.mode === 'turn') { P.held = false; P.angleT = D.t0 + (D.n - D.r0) * STEP; if (D.free) { G.place8(P.i, mod8(D.n), false); G.audio.turn(mod8(D.n)); } if (D.did && mod8(D.n) === D.r0) G.forget(); G.on.touch?.(); return; }
    if (D.mode === 'slide') { P.held = false; P.sx = P.sz = 0; if (D.free) G.carry(P.i, G.state.s[P.i], false); if (D.did && G.state.s[P.i] === D.s0) G.forget(); G.on.touch?.(); return; }
    if (e.type !== 'pointerup') return; if (D.ring) { if (D.hit) G.sel = D.hit; } else if (!D.P || D.was) G.sel = null; else G.audio.ui(1);
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, up);
  c.addEventListener('contextmenu', (e) => e.preventDefault());
}
