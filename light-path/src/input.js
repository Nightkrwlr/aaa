/**
 * Apuntar la luz. Mismo criterio con dedo y con ratón:
 *  · arrastrar desde un espejo: la luz sale hacia el dedo. No hace falta precisión: hay ocho direcciones de 45° cada una.
 *  · tocar un espejo y luego tocar el lugar al que debe ir la luz: lo mismo, en dos toques. Si ese lugar es otro espejo, queda
 *    elegido, así que el camino entero se traza tocando: espejo, espejo, loto.
 *  · tocar otra vez el espejo elegido: un paso de giro, para ajustar sin moverse del sitio.
 *  · tocar el raíl o deslizar por él: la pieza va hasta el dedo.
 *  · arrastrar en vacío: asomarse alrededor del jardín. Dos dedos a la vez: zoom.
 */
const QUARTER = Math.PI / 4; const STEP = Math.PI / 8; const HOLD = 0.62; const SLACK = 0.14; const PINCH_MS = 250;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)); const mod8 = (n) => ((n % 8) + 8) % 8; const wrap8 = (n) => mod8(n + 4) - 4;

export function bindInput(G) {
  const c = G.canvas; const pts = new Map(); let pinch = null; const buzz = (D) => { if (D.touch) navigator.vibrate?.(8); };
  const gap = () => { const a = pts.get(pinch.a); const b = pts.get(pinch.b); return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
  const drop = () => { const D = G.drag; G.drag = null; if (!D) return null; if (D.P) { D.P.off = D.P.sx = D.P.sz = 0; D.P.held = false; if (D.touch) D.P.hoverT = 0; } if (D.kind === 'cam' && D.touch) G.orbit.az = G.orbit.pitch = 0; return D; };

  /** orienta la pieza para que la luz salga hacia el punto (x, y) de la pantalla */
  const aim = (D, x, y) => {
    const { P } = D; const i = P.i; const [gx, gz] = G.ground(x, y); const dx = gx - P.group.position.x; const dz = gz - P.group.position.z; const far = Math.hypot(dx, dz);
    if (far < 0.42) { if (D.did && far < 0.3) { D.hand = null; D.dir = null; G.setR(i, D.r0, false); P.off = 0; } return; } // volver al centro deja la pieza como estaba
    const phi = Math.atan2(dz, dx); D.hand = phi; let raw; let r;
    if (D.inc != null) { raw = phi / QUARTER; if (D.dir == null || Math.abs(wrap8(raw - D.dir)) > HOLD) D.dir = mod8(Math.round(raw)); r = mod8(D.dir + D.inc); P.off = wrap8(raw - D.dir) * 0.3 * STEP; } else { raw = (phi - Math.PI / 2) / STEP; if (D.dir == null || Math.abs(wrap8(raw - D.dir)) > HOLD) D.dir = mod8(Math.round(raw)); r = D.dir; P.off = wrap8(raw - D.dir) * 0.3 * STEP; }
    if (G.setR(i, r, !D.did)) { D.did = true; buzz(D); }
  };
  const slide = (D, x, y) => {
    const { P } = D; const R = P.p.rail; const [gx, gz] = G.ground(x, y); const tx = gx + G.cx; const ty = gz + G.cy; const far = ([a, b]) => Math.hypot(a - tx, b - ty);
    let b = G.state.s[P.i]; const cur = far(R[b]); let bd = cur; R.forEach((q, k) => { const d = far(q); if (d < bd) { bd = d; b = k; } }); if (b !== G.state.s[P.i] && bd < cur - SLACK) { G.slideTo(P.i, b, !D.did); D.did = true; buzz(D); }
    // la pieza se asoma hacia el dedo sin llegar a separarse de la luz
    const s = G.state.s[P.i]; const [ox, oy] = R[s]; let px = 0; let py = 0; let best = far(R[s]);
    for (const q of [R[s - 1], R[s + 1]]) if (q) { const vx = q[0] - ox; const vy = q[1] - oy; const k = clamp(((tx - ox) * vx + (ty - oy) * vy) / (vx * vx + vy * vy), 0, 1); const d = Math.hypot(ox + vx * k - tx, oy + vy * k - ty); if (d < best) { best = d; px = vx * k; py = vy * k; } }
    P.sx = px * 0.5; P.sz = py * 0.5;
  };

  c.addEventListener('pointerdown', (e) => {
    const touch = e.pointerType !== 'mouse'; if (!touch && e.button !== 0 && e.button !== 2) return; const x = e.clientX; const y = e.clientY;
    try { c.setPointerCapture(e.pointerId); } catch { /* el puntero ya no está */ }
    pts.set(e.pointerId, { x, y, t: e.timeStamp }); if (G.titleMode || !G.level) return; const hit = G.won ? null : G.hitAt(x, y, touch);
    if (pts.size === 2 && !pinch) { const [[a, A], [b]] = [...pts]; if (e.timeStamp - A.t < PINCH_MS || !hit) { drop(); pinch = { a, b, k: 1 }; pinch.k = gap() * G.orbit.zoom; return; } }
    if (pinch || (G.drag && G.drag.kind !== 'cam')) return; drop();
    const D = G.drag = { id: e.pointerId, kind: 'cam', P: null, touch, x0: x, y0: y, moved: false, back: e.button === 2 || e.shiftKey, did: false, hand: null, dir: null };
    if (hit?.slot != null || (hit && !hit.turn)) { D.kind = 'rail'; D.P = hit.P; D.P.held = true; G.select(null); slide(D, x, y); } else if (hit || (G.sel && !G.won)) { D.kind = 'aim'; D.P = hit ? hit.P : G.sel; D.free = !hit; D.again = G.sel === D.P; D.inc = G.incoming(D.P.i); D.r0 = G.state.r[D.P.i]; D.from = hit && G.tapSel && G.sel && !D.again ? G.sel : null; if (!D.from) G.select(D.P, 6); }
    if (D.P) { D.P.hoverT = 1; if (touch) D.P.hover = Math.max(D.P.hover, 0.6); }
  });
  c.addEventListener('pointermove', (e) => {
    const x = e.clientX; const y = e.clientY; if (e.pointerType === 'mouse') { G.par.x = (x / innerWidth) * 2 - 1; G.par.y = (y / innerHeight) * 2 - 1; } else G.par.x = G.par.y = 0;
    const q = pts.get(e.pointerId); if (q) { q.x = x; q.y = y; }
    if (pinch) { if (e.pointerId === pinch.a || e.pointerId === pinch.b) G.orbit.zoom = clamp(pinch.k / gap(), 0.55, 1.25); return; }
    const D = G.drag;
    if (!D) { if (e.pointerType === 'mouse' && G.level && !G.titleMode && !G.won) { const h = G.hitAt(x, y); G.pieces.forEach((o) => { o.hoverT = o === h?.P ? 1 : 0; }); c.style.cursor = h ? 'pointer' : 'default'; } return; }
    if (D.id !== e.pointerId || (D.P && G.won)) return;
    if (!D.moved) { if (Math.hypot(x - D.x0, y - D.y0) < (D.touch ? 8 : 5)) return; D.moved = true; D.x = x; D.y = y; D.az = G.orbit.az; D.pitch = G.orbit.pitch; if (D.P) D.P.held = true; if (D.kind === 'aim') G.select(D.P, 6); else if (!D.P) G.camEase = Math.min(G.camEase, 0.35); }
    if (D.kind === 'aim') aim(D, x, y); else if (D.kind === 'rail') slide(D, x, y); else { const k = D.touch ? 0.0021 : 0.0035; G.orbit.az = clamp(D.az - (x - D.x) * k, -0.75, 0.75); G.orbit.pitch = clamp(D.pitch + (y - D.y) * k * 0.8, -0.45, 0.4); }
  });
  /** toque sobre un espejo con otro ya elegido: si la luz puede ir de uno a otro, la envía; en los dos casos elige el nuevo */
  const chain = (D) => { const r = G.link(D.from.i, D.P.i); if (r != null && G.setR(D.from.i, r)) { buzz(D); D.step = true; } G.select(D.P, 6); G.tapSel = true; };
  const up = (e) => {
    pts.delete(e.pointerId); if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) { pinch = null; return; }
    if (G.drag?.id !== e.pointerId) return; const D = G.drag; const real = e.type === 'pointerup' && !G.won;
    if (D.kind === 'aim' && real && D.hand == null && !D.did) { if (D.from) chain(D); else if (D.free) { aim(D, e.clientX, e.clientY); } else if (D.again) { G.turn(D.P.i, D.back ? -1 : 1); buzz(D); D.step = true; } }
    if (D.kind === 'aim') { if (D.did && G.state.r[D.P.i] === D.r0) G.forget(); if (G.sel) G.select(D.P, D.hand != null ? (D.free ? 2.4 : 0.7) : 6); G.tapSel = D.hand == null; if (D.hand != null) G.on.aimed?.(); }
    drop(); if (D.did || D.step) G.on.touch?.();
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(n, up);
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  c.addEventListener('wheel', (e) => { e.preventDefault(); G.orbit.zoom = clamp(G.orbit.zoom * Math.exp(e.deltaY * 0.0008), 0.55, 1.25); }, { passive: false });
}
