/** Núcleo del juego: carga jardines, anima la luz, atiende al jugador y mueve la cámara. */
import * as THREE from 'three';
import { U, BEAM_Y, patch } from './gfx/shared.js';
import { WORLDS, lightColor } from './gfx/worlds.js';
import { Sky } from './gfx/sky.js';
import { Water } from './gfx/water.js';
import { buildIsland } from './gfx/island.js';
import { buildPiece, buildRail, geos, haloMat } from './gfx/pieces.js';
import { Beams, Petals } from './gfx/beams.js';
import { Post } from './gfx/post.js';
import { Dial } from './gfx/dial.js';
import { bindInput } from './input.js';
import { bindRing } from './input-ring.js';
import { Ring, RING_Y } from './gfx/ring.js';
import { DX, DY, trace, initialState, cloneState, cellOf, isTurnable, isMovable } from './core/optics.js';

const RAIL_C = new THREE.Color(1, 0.72, 0.36);
const SPEED = 9; const STEP = Math.PI / 8; const SWING = 0.2; // casillas por segundo · paso de giro · duración del giro
const { lerp, clamp, damp } = THREE.MathUtils;

/** diorama de la portada: ya resuelto, para que la luz se vea nada más entrar */
export const TITLE = { id: 0, world: 0, w: 9, h: 5, seed: 7, title: true, pieces: [
  { t: 'src', x: 0, y: 3, d: 0 }, { t: 'mirror', x: 3, y: 3, r: 7, fix: true }, { t: 'split', x: 5, y: 1, r: 1, fix: true }, { t: 'mirror', x: 7, y: 3, r: 7, fix: true }, { t: 'goal', x: 8, y: 2, c: 7 }, { t: 'mirror', x: 5, y: 3, r: 2, fix: true }, { t: 'goal', x: 6, y: 0, c: 7 }, { t: 'rock', x: 1, y: 1 }, { t: 'rock', x: 3, y: 0 }] };

export class Game {
  constructor(canvas, audio, opts) {
    this.canvas = canvas; this.audio = audio; this.on = {}; this.time = 0;
    const coarse = matchMedia('(pointer: coarse)').matches; const weak = coarse || (navigator.hardwareConcurrency ?? 8) <= 4;
    const high = opts.quality === 1 || (opts.quality !== 2 && !weak);
    this.quality = { high, msaa: opts.quality === 2 ? 0 : high ? 4 : 2, refl: high ? 768 : 384, shadow: high ? 2048 : 1024 };
    this.maxPR = Math.min(devicePixelRatio || 1, high ? 2 : 1.75); this.pr = Math.min(this.maxPR, high ? 1.5 : 1.25); if (opts.pr) { this.pr = this.maxPR = opts.pr; this.fixedPR = true; }
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = true;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(32, 1, 0.3, 420);
    this.sky = new Sky(r); this.scene.add(this.sky.mesh); this.water = new Water(this.quality.refl); this.scene.add(this.water.mesh);
    this.key = new THREE.DirectionalLight(0xffffff, 2); this.key.castShadow = true; this.key.shadow.mapSize.setScalar(this.quality.shadow); this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.025; this.key.shadow.radius = 2.4; this.scene.add(this.key, this.key.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
    this.beams = new Beams(r, this.scene, this.quality); this.petals = new Petals(this.scene, []); this.post = new Post(r, this.quality); this.dial = new Dial(this.scene); this.sel = null; this.selEnd = 0; this.focus = 0; this.hand = null;
    this.pieces = []; this.rails = []; this.entries = new Map(); this.dying = []; this.dawn = 0; this.dawnT = 0; this.bakeAt = 0; this.fade = 1; this.fadeT = 1;
    this.cam = { az: 0, pitch: 0.9, dist: 14, tx: 0, ty: 0.2, tz: 0 }; this.camT = { ...this.cam }; this.orbit = { az: 0, pitch: 0, zoom: 1 }; this.par = { x: 0, y: 0 };
    this.ghost = this.makeGhost(); if (opts.ring) { this.ring = new Ring(this.scene); bindRing(this); } else bindInput(this); this.resize(); addEventListener('resize', () => this.resize());
  }

  // ── carga ─────────────────────────────────────────────
  load(level, { keep = null } = {}) {
    this.island?.dispose(); this.pieces.forEach((p) => p.dispose()); this.rails.forEach((m) => { m.geometry.dispose(); m.removeFromParent(); });
    this.level = level; const w = this.world = WORLDS[level.world]; this.portrait = this.aspect < 0.85; this.cx = (level.w - 1) / 2; this.cy = (level.h - 1) / 2;
    this.state = keep ?? initialState(level); this.history = []; this.entries.clear(); this.dying = []; this.won = false; this.solvedAt = 0; this.hinted = -1; this.ghost.visible = false; this.swing = null; this.drag = null; this.sel = null; this.hand = null;
    this.island = buildIsland(level, w, this.quality, this.portrait); this.scene.add(this.island.group); this.water.palette(w); this.petals.palette(w.leaf[0], w.leaf[1]); this.beams.area(level.w, level.h);
    this.pieces = level.pieces.map((p, i) => { const P = buildPiece(p, w); P.i = i; const [x, y] = cellOf(level, this.state, i); P.px = x - this.cx; P.pz = y - this.cy; P.group.position.set(P.px, 0, P.pz); P.angle = P.angleT = (this.state.r[i] ?? 0) * STEP; this.scene.add(P.group); return P; });
    this.rails = level.pieces.filter((p) => p.rail).map((p) => { const m = buildRail(p.rail.map(([x, y]) => [x - this.cx, y - this.cy])); this.scene.add(m); return m; });
    this.dawn = this.dawnT = level.title ? 0.0 : 0; U.uWake.value.set(0, 0, level.title ? 400 : -20, 0); this.wakeR = null; this.petals.set(level.title ? 0.35 : 0); this.titleMode = !!level.title;
    this.applyLight(true); this.orbit = { az: 0, pitch: 0, zoom: 1 }; this.fit();
    const s = Math.max(level.w, level.h) / 2 + 3.2; const c = this.key.shadow.camera; c.left = -s; c.right = s; c.top = s; c.bottom = -s; c.near = 1; c.far = 40; c.updateProjectionMatrix();
    this.lightAt = this.time + (level.title ? 0.2 : 0.9); this.audio.setWorld(level.world); this.audio.layer = 0; this.recompute(); this.shadowDirty = 3;
    // entrada de cámara: desde lejos y bajo hasta el tablero
    if (!level.title) { Object.assign(this.cam, { ...this.camT, dist: this.camT.dist * 1.5, pitch: this.camT.pitch * 0.45, az: this.camT.az - 0.55 }); } else Object.assign(this.cam, this.camT);
    this.camEase = level.title ? 1 : 1.5;
  }
  applyLight(bake) {
    const w = this.world; const k = this.dawn; const a = w.night; const b = w.dawn; Sky.apply(w, k);
    this.key.color.lerpColors(a.key, b.key, k); this.key.intensity = lerp(a.keyI, b.keyI, k); this.key.position.lerpVectors(a.keyDir, b.keyDir, k).normalize().multiplyScalar(18);
    this.hemi.color.lerpColors(a.hemi, b.hemi, k); this.hemi.groundColor.lerpColors(a.hemiG, b.hemiG, k); this.hemi.intensity = lerp(a.hemiI, b.hemiI, k); this.scene.environmentIntensity = lerp(a.env, b.env, k);
    if (bake) this.sky.bake(this.scene);
  }

  // ── cámara ────────────────────────────────────────────
  fit() {
    const L = this.level; const c = this.camT; const sun = this.world.night.sunDir; const sunAz = Math.atan2(-sun.x, -sun.z);
    if (L.title) { const p = this.aspect < 0.85; Object.assign(c, { az: sunAz + (p ? 0.0 : 0.1), pitch: p ? 0.2 : 0.165, dist: p ? 24 : 13.5, tx: p ? 0.2 : 0, ty: p ? 0.9 : 1.5, tz: 0 }); return; }
    if (this.won) { Object.assign(c, { az: sunAz + (this.aspect < 0.85 ? 0.03 : 0.16) + wrapNear(this.cam.az, sunAz), pitch: this.aspect < 0.85 ? 0.175 : 0.19, dist: Math.max(L.w, L.h) * (this.aspect < 0.85 ? 2.7 : 1.3) + 4.5, tx: 0, ty: this.aspect < 0.85 ? 0.7 : 0.95, tz: 0 }); return; }
    const long = this.aspect < 0.85 && L.w > L.h; c.az = long ? Math.PI / 2 : 0; c.pitch = this.aspect < 0.85 ? 1.0 : 0.86; c.tx = 0; c.ty = 0.2; c.tz = 0;
    const cam = this.probe ??= new THREE.PerspectiveCamera(); cam.fov = this.camera.fov; cam.aspect = this.aspect; cam.near = 0.1; cam.far = 100; cam.updateProjectionMatrix(); const v = new THREE.Vector3();
    const pad = this.ring && this.aspect < 0.85 ? 0.82 : 0.25; const X = L.w / 2 + pad; const Z = L.h / 2 + pad; const top = this.aspect < 0.85 ? 0.74 : 0.8; const bot = this.aspect < 0.85 ? -0.68 : -0.69; let lo = 5; let hi = 60; let shift = 0;
    for (let n = 0; n < 22; n++) { const d = (lo + hi) / 2; this.place(cam, { ...c, dist: d }); cam.updateMatrixWorld(); let ax = 0; let y0 = 9; let y1 = -9; for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const h of [0, 1]) { v.set(sx * X, h, sz * Z).project(cam); ax = Math.max(ax, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } const ok = ax < 0.94 && (y1 - y0) < top - bot; shift = (y1 + y0) / 2 - (top + bot) / 2; if (ok) hi = d; else lo = d; }
    c.dist = hi; const k = shift * hi * Math.tan((cam.fov * Math.PI) / 360) / Math.sin(c.pitch); c.tx = -Math.sin(c.az) * k; c.tz = -Math.cos(c.az) * k;
  }
  place(cam, c) { const cp = Math.cos(c.pitch); cam.position.set(c.tx + Math.sin(c.az) * cp * c.dist, c.ty + Math.sin(c.pitch) * c.dist, c.tz + Math.cos(c.az) * cp * c.dist); cam.lookAt(c.tx, c.ty, c.tz); }
  resize() {
    const w = innerWidth; const h = innerHeight; this.aspect = w / h; this.renderer.setPixelRatio(1); this.renderer.setSize(Math.round(w * this.pr), Math.round(h * this.pr), false); this.camera.aspect = this.aspect; this.camera.fov = this.aspect < 0.85 ? 38 : 32; this.camera.updateProjectionMatrix(); this.post.size(Math.round(w * this.pr), Math.round(h * this.pr)); this.beams.dustMat.uniforms.uPx.value = (h * this.pr) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    if (this.level) { if ((this.aspect < 0.85) !== this.portrait && !this.won) this.load(this.level, { keep: this.state }); else this.fit(); }
  }

  // ── luz ───────────────────────────────────────────────
  recompute() {
    const T = this.T = trace(this.level, this.state); const now = Math.max(this.time, this.lightAt ?? 0); const next = new Map(); const list = []; const pcs = this.level.pieces;
    for (const g of T.segs) {
      const key = `${g.from}|${g.x0},${g.y0}|${g.d}|${g.c}`; let e = this.entries.get(key); const par = list[g.parent];
      if (e) { // tramo que ya existía: conserva su avance y, si ahora llega más lejos, sigue creciendo desde donde estaba
        const f = this.front(e, now); if (g.len > e.g.len && f >= e.g.len - 1e-3) { e.t0 = now - f / SPEED; e.wait = null; } if (g.end !== e.g.end) e.fired.delete('end'); e.at = f; e.g = g; e.kept = true;
      } else e = { key, g, t0: 0, fired: new Set(), depth: par ? par.depth + 1 : 0, show: 0, at: 0, kept: false };
      list[g.id] = e; next.set(key, e);
    }
    // tiempos de llegada; varias pasadas porque una estela espera a que suene su carillón, que puede estar en otro tramo
    for (let n = 0; n < 3; n++) for (const e of list) {
      const par = list[e.g.parent];
      if (!e.kept) {
        const pe = par ? this.arrive(par, par.g.len) : now; e.t0 = Math.max(now, pe); const S = this.swing;
        if (S && par && S.i === e.g.from && e.g.d !== par.g.d && pe <= S.end) { e.show = S.end; e.t0 = S.end - e.g.len / SPEED; } // el barrido del giro ya ocupa ese espacio: aparece entero
      }
      const gate = e.g.hits.find((h) => pcs[h.i].t === 'gate'); if (!gate || e.at >= gate.at) continue;
      let tb = Infinity; for (const o of list) for (const q of o.g.hits) if (pcs[q.i].t === 'bell' && pcs[q.i].g === pcs[gate.i].g) tb = Math.min(tb, this.arrive(o, q.at));
      e.wait = { at: gate.at - 0.32, until: Math.max(tb + 0.55, e.t0 + (gate.at - 0.32) / SPEED) };
    }
    for (const [k, e] of this.entries) if (!next.has(k)) { e.die = this.time; e.fast = this.swing && this.swing.i === e.g.from; this.dying.push(e); }
    list.forEach((e) => { e.kept = false; }); this.entries = next; this.solvedAt = 0;
  }
  arrive(e, d) { const t = e.t0 + d / SPEED; return e.wait && d > e.wait.at ? Math.max(t, e.wait.until + (d - e.wait.at) / SPEED) : t; }
  front(e, now) { let d = (now - e.t0) * SPEED; if (e.wait && d > e.wait.at) d = Math.min(d, Math.max(e.wait.at, e.wait.at + (now - e.wait.until) * SPEED)); return clamp(d, 0, e.g.len); }

  /** longitud libre de un rayo a cualquier ángulo (solo mientras el espejo gira) */
  cast(x, z, a, skip) { let best = 7; const dx = Math.cos(a); const dz = Math.sin(a); for (const P of this.pieces) { if (P === skip || P.p.t === 'mote' || P.p.t === 'bell' || (P.p.t === 'gate' && P.open > 0.5)) continue; const ex = P.group.position.x - x; const ez = P.group.position.z - z; const t = ex * dx + ez * dz; if (t < 0.3) continue; const d2 = ex * ex + ez * ez - t * t; const R = 0.3; if (d2 < R * R) best = Math.min(best, t - Math.sqrt(R * R - d2) * 0.8); } return best; }

  drawBeams(dt) {
    const now = this.time; const B = this.beams; const { cx, cy } = this; B.begin(); const lit = new Map(); const hitNow = [];
    const flick = 1 + Math.sin(now * 9.1) * 0.015; let done = true;
    const draw = (e, alpha, f) => { const g = e.g; const k = f / g.len; const x0 = g.x0 - cx; const z0 = g.y0 - cy; const ex = (g.x1 - g.x0); const ez = (g.y1 - g.y0); let a = 0; if (g.from >= 0 && this.level.pieces[g.from].t === 'src') a = 0.2 / g.len; const b = k; const ext = g.out ? 1 + 3.2 / g.len : 1; if (b * ext <= a) return; B.seg(x0 + ex * a, z0 + ez * a, x0 + ex * b * ext, z0 + ez * b * ext, lightColor(g.c), alpha * flick, g.start, g.out && k > 0.98); if (k < 0.999) B.glow(x0 + ex * b, BEAM_Y, z0 + ez * b, 0.75, lightColor(g.c), 1.2 * alpha); };
    for (const e of this.entries.values()) {
      if (now < e.show || now < e.t0) { done = false; continue; }
      const f = this.front(e, now); draw(e, 1, f); if (f < e.g.len - 1e-3) done = false;
      for (const h of e.g.hits) if (f >= h.at) { lit.set(h.i, (lit.get(h.i) ?? 0) | e.g.c); if (!e.fired.has(h.i)) { e.fired.add(h.i); hitNow.push([h.i, e]); } }
      if (e.g.end >= 0 && f >= e.g.len - 1e-3) { lit.set(e.g.end, (lit.get(e.g.end) ?? 0) | e.g.c); if (!e.fired.has('end')) { e.fired.add('end'); hitNow.push([e.g.end, e]); } }
    }
    this.dying = this.dying.filter((e) => { const k = 1 - (now - e.die) / (e.fast ? 0.05 : 0.22); if (k <= 0 || e.die < e.t0) return false; draw(e, k * k, this.front(e, e.die)); return true; });
    // barrido continuo durante el giro
    const S = this.swing ?? (this.state.free != null ? { i: this.state.free, end: Infinity } : null); if (S) { const P = this.pieces[S.i]; if (now >= S.end) this.swing = null; else for (const e of this.entries.values()) if (e.g.end === S.i || e.g.hits.some((h) => h.i === S.i)) { if (this.front(e, now) < e.g.len - 1e-3) continue; const a = 2 * P.angle - (e.g.d * Math.PI) / 4; const x = P.group.position.x; const z = P.group.position.z; const L = this.cast(x, z, a, P); B.seg(x, z, x + Math.cos(a) * L, z + Math.sin(a) * L, lightColor(e.g.c), 0.85, e.g.start + e.g.len, L >= 7); } }
    // estado de las piezas
    this.pieces.forEach((P, i) => {
      const t = P.p.t; const m = lit.get(i) ?? 0;
      if (t === 'src') return; if (t === 'goal') { const ok = m === P.p.c; P.partial = m && !ok ? 1 : 0; if (ok && !P.target) this.chime(P, 'goal', 2); P.light(ok, m); } else if (t === 'gate') { let open = false; this.pieces.forEach((Q, j) => { if (Q.p.t === 'bell' && Q.p.g === P.p.g && lit.has(j)) open = true; }); if (open && !P.target) this.chime(P, 'gate', 0); P.light(open, m); } else P.light(!!m, m);
      for (const g of P.glows) B.glow(P.group.position.x, g.y, P.group.position.z, g.size(), g.color, g.k(), t === 'src' ? 1 : 0);
      if (m && (t === 'mirror' || t === 'split' || t === 'prism')) B.glow(P.group.position.x, BEAM_Y, P.group.position.z, 1.15, lightColor(m), 0.55 * P.lit, 1);
      if (P.flash > 0) { P.flash -= dt * 1.8; B.glow(P.group.position.x, P.p.t === 'goal' ? 0.5 : BEAM_Y, P.group.position.z, 1.2 + (1 - P.flash) * 1.8, lightColor(P.flashC ?? 7), Math.max(0, P.flash) ** 2 * 1.1, 1); }
    });
    for (const [i, e] of hitNow) { const P = this.pieces[i]; P.flash = 1; P.flashC = e.g.c; if (P.p.t !== 'goal' && P.p.t !== 'gate' && P.p.t !== 'rock' && P.p.t !== 'src') this.chime(P, P.p.t, e.depth); }
    this.updateDial(dt); B.end();
    const T = this.T; let nLit = 0; let n = 0; this.pieces.forEach((P) => { if (P.p.t === 'goal') { n++; if (P.target) nLit++; } }); this.audio.layer = nLit / Math.max(1, n);
    const motes = this.pieces.filter((P) => P.p.t === 'mote' && P.target).length; if (motes !== this.motes) { this.motes = motes; this.on.motes?.(motes); }
    if (!this.titleMode && T.solved && done && nLit === n && !this.won && !this.drag) { if (!this.solvedAt) this.solvedAt = now; if (now - this.solvedAt > 0.55) this.win(); } else if (!T.solved) this.solvedAt = 0;
  }
  chime(P, type, depth) { if (this.titleMode || this.time < 0.5) return; this.audio.hit(type, depth, clamp(P.group.position.x / 6, -0.7, 0.7)); if (type === 'goal') navigator.vibrate?.(18); }

  // ── acciones ──────────────────────────────────────────
  push() { this.history.push(cloneState(this.state)); if (this.history.length > 200) this.history.shift(); this.on.move?.(this.history.length); }
  turn(i, dir = 1, record = true) { return this.setR(i, this.state.r[i] + dir, record); }
  /** orienta una pieza por el camino corto; devuelve si ha cambiado algo */
  setR(i, r, record = true) {
    r = ((r % 8) + 8) % 8; if (this.won || this.titleMode || !isTurnable(this.level.pieces[i]) || this.state.r[i] === r) return false; if (record) this.push(); const P = this.pieces[i];
    const d = ((r - this.state.r[i] + 12) % 8) - 4; this.state.r[i] = r; P.angleT += d * STEP; this.swing = { i, end: this.time + SWING }; this.audio.turn(r); this.touched(i); this.recompute(); this.shadowDirty = 3; return true;
  }
  /** prototipo del aro: orientación r; libre = entre dos posiciones, el rayo barre con el espejo en lugar de encajar */
  place8(i, r, free) { this.state.r[i] = r; this.state.free = free ? i : undefined; this.swing = free ? null : { i, end: this.time }; this.touched(i); this.recompute(); this.shadowDirty = 3; }
  /** prototipo del aro: casilla s del raíl; en el aire = entre dos casillas, la luz pasa de largo */
  carry(i, s, air) { this.state.s[i] = s; this.state.gone = air ? i : undefined; this.swing = null; this.touched(i); this.recompute(); this.shadowDirty = 3; }
  /** olvida el último apunte del historial (el gesto terminó donde empezó) */
  forget() { this.history.pop(); this.on.move?.(this.history.length); }
  /** dirección con la que llega la luz a una pieza (0..7) o null si está a oscuras; cuenta también la que pasa rozando */
  incoming(i) {
    const [x, y] = cellOf(this.level, this.state, i);
    for (const g of this.T.segs) { if (g.from === i) continue; const n = Math.max(Math.abs(g.x1 - g.x0), Math.abs(g.y1 - g.y0)); for (let k = 1; k <= n; k++) if (g.x0 + DX[g.d] * k === x && g.y0 + DY[g.d] * k === y) return g.d; }
    return null;
  }
  /** orientación con la que la pieza i enviaría su luz directamente a la pieza j, o null si no puede */
  link(i, j) {
    const inc = this.incoming(i); if (inc == null || i === j) return null; const [x, y] = cellOf(this.level, this.state, i); const [u, v] = cellOf(this.level, this.state, j); const dx = u - x; const dy = v - y; if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return null;
    const d = DX.findIndex((q, k) => q === Math.sign(dx) && DY[k] === Math.sign(dy)); const r = (d + inc) % 8; const st = cloneState(this.state); st.r[i] = r; return trace(this.level, st).segs.some((g) => g.from === i && g.d === d && g.end === j) ? r : null;
  }
  select(P, secs = 0) { this.sel = P; this.selEnd = this.time + secs; }
  updateDial(dt) {
    if (this.ring) { if (this.won) this.sel = null; const D = this.drag; const P = this.drag?.mode === 'slide' ? null : this.sel; const px = innerHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.cam.dist); this.ringR = Math.max(1.15, 82 / px); this.ring.update(dt, this.time, P, this.ringR, D?.ring || D?.mode === 'turn' ? D.grip ?? D.hold : null, !(D?.mode === 'turn' && D.free), P && this.incoming(P.i) != null ? lightColor(P.mask) : (this.pale ??= new THREE.Color(0.8, 0.88, 1))); this.railBeads(); return; }
    if (this.sel && !this.drag && this.time > this.selEnd) this.sel = null; if (this.won || this.titleMode) this.sel = null; const P = this.sel; const D = this.drag?.kind === 'aim' ? this.drag : null;
    if (P) { const inc = D ? D.inc : this.incoming(P.i); const r = this.state.r[P.i]; const lit = inc != null; let dir = lit ? ((r - inc) * Math.PI) / 4 : r * STEP + Math.PI / 2; if (!lit && D?.hand != null && Math.cos(D.hand - dir) < 0) dir += Math.PI; this.dial.update(dt, this.time, P, dir, D?.hand ?? null, lit ? ((inc + 4) * Math.PI) / 4 : null, lit ? lightColor(P.mask) : (this.pale ??= new THREE.Color(0.75, 0.85, 1))); } else this.dial.update(dt, this.time, null);
    this.focus += ((D?.moved ? 1 : 0) - this.focus) * (1 - Math.exp(-dt * 7));
    // casillas libres de los raíles: cuentas de luz que invitan a tocarlas
    this.railBeads();
  }
  railBeads() {
    if (!this.won) for (const Q of this.pieces) if (Q.p.rail) Q.p.rail.forEach(([x, y], k) => { if (k !== this.state.s[Q.i]) this.beams.glow(x - this.cx, 0.1, y - this.cy, 0.3, RAIL_C, 0.55 + 0.25 * Math.sin(this.time * 2.4 - k * 0.9)); });
  }
  slideTo(i, s, record = true) { if (this.won || this.state.s[i] === s) return; if (record) this.push(); this.state.s[i] = s; this.swing = null; this.audio.slide(); this.touched(i); this.recompute(); }
  touched(i) { if (this.guide) { this.pieces.forEach((P) => { P.guide = false; }); this.guide = false; } this.hand = null; if (this.hinted === i && this.level.sol.r[i] === this.state.r[i] && this.level.sol.s[i] === this.state.s[i]) this.clearHint(); }
  restore(st) { this.swing = null; this.pieces.forEach((P, i) => { const d = st.r[i] - this.state.r[i]; const k = ((d % 8) + 12) % 8 - 4; P.angleT += k * STEP; }); this.state = cloneState(st); this.clearHint(); this.recompute(); this.audio.slide(); this.on.move?.(this.history.length); }
  undo() { if (!this.won && this.history.length) this.restore(this.history.pop()); }
  restart() { if (this.won) { this.load(this.level); return; } if (this.history.length) { this.history = []; this.restore(initialState(this.level)); } }
  makeGhost() { const g = geos(); const G = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.05, 0.42), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }); const a = new THREE.Mesh(g.ring, m); const b = new THREE.Mesh(g.halo, haloMat()); const c = new THREE.Mesh(g.disc, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.65, 0.25), transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending })); c.position.y = BEAM_Y; a.scale.setScalar(1.0); G.add(a, b, c); G.visible = false; G.renderOrder = 30; this.scene.add(G); this.ghostM = [m, b.material, c.material]; return G; }
  /** señala la siguiente pieza por colocar siguiendo el camino de la luz y muestra su silueta */
  hint() {
    const i = this.nextStep(); if (i < 0) return; const L = this.level; const [x, y] = cellOf(L, L.sol, i); this.hinted = i; this.ghost.position.set(x - this.cx, 0, y - this.cy); this.ghost.rotation.y = -L.sol.r[i] * STEP; this.ghost.visible = true; this.teach(i); this.audio.ui(2);
  }
  nextStep() {
    if (this.won || this.titleMode) return -1; const L = this.level; const order = []; (this.good ??= new Map()).has(L.id) || this.good.set(L.id, trace(L, L.sol)); this.good.get(L.id).segs.forEach((g) => { if (g.end >= 0 && !order.includes(g.end)) order.push(g.end); });
    return order.find((i) => (isTurnable(L.pieces[i]) || L.pieces[i].rail) && (this.state.r[i] !== L.sol.r[i] || this.state.s[i] !== L.sol.s[i])) ?? -1;
  }
  /** gesto que enseña la mano animada: apuntar desde la pieza i hacia su destino o tocar su casilla del raíl */
  teach(i) {
    const L = this.level; const [x, y] = cellOf(L, L.sol, i); const a = [x - this.cx, y - this.cy]; this.pieces.forEach((P) => { P.guide = P.i === i; }); this.guide = true; if (this.state.s[i] !== L.sol.s[i] && !this.ring) { this.hand = { i, a, b: a, t: this.time }; return; }
    const g = this.good.get(L.id).segs.find((q) => q.from === i && (L.pieces[i].t !== 'split' || q.d === (((L.sol.r[i] - (this.incoming(i) ?? 0)) % 8) + 8) % 8)); if (!g || this.ring) return; const n = Math.min(1, 2.6 / g.len); this.hand = { i, a, b: [a[0] + (g.x1 - g.x0) * n, a[1] + (g.y1 - g.y0) * n], t: this.time };
  }
  clearHint() { this.hinted = -1; this.ghost.visible = false; this.hand = null; }
  win() {
    this.won = true; this.clearHint(); const goals = this.pieces.filter((P) => P.p.t === 'goal'); const g = goals[goals.length - 1].group.position; this.wakeR = 0; U.uWake.value.set(g.x, g.z, 0, 0); this.dawnT = 1; this.fit(); this.camEase = 4.2; this.audio.win(this.motes); navigator.vibrate?.([20, 60, 30]); this.on.win?.(this.motes);
  }

  // ── entrada ───────────────────────────────────────────
  /** qué hay bajo el dedo: una pieza o una casilla libre de raíl; gana lo más cercano */
  hitAt(x, y, touch = false) {
    const v = this.hv ??= new THREE.Vector3(); let best = null; let bd = 1e9; const unit = innerHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.cam.dist);
    const near = (X, Y, Z, rad, o) => { v.set(X, Y, Z).project(this.camera); const q = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - x, (0.5 - v.y * 0.5) * innerHeight - y); if (q < rad && q < bd) { bd = q; best = o; } };
    for (const P of this.pieces) {
      const turn = isTurnable(P.p); if (!turn && !isMovable(P.p)) continue; const g = P.group.position; near(g.x, 0.4, g.z, Math.max(touch ? 40 : 26, unit * (touch ? 0.75 : 0.62)), { P, turn });
      if (P.p.rail) P.p.rail.forEach(([a, b], k) => { if (k !== this.state.s[P.i]) near(a - this.cx, 0.1, b - this.cy, Math.max(touch ? 30 : 20, unit * 0.5), { P, turn, slot: k }); });
    }
    return best;
  }
  ground(x, y) { const r = this.ray ??= new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera); const d = r.ray.direction; const o = r.ray.origin; const t = (RING_Y - o.y) / d.y; return [o.x + d.x * t, o.z + d.z * t]; }
  // ── bucle ─────────────────────────────────────────────
  update(dt) {
    this.time += dt; const t = this.time; U.uTime.value = t; if (!this.level) return;
    // cámara
    const c = this.cam; const T = this.camT; this.camEase = Math.max(0.22, (this.camEase ?? 1) - dt * (this.won ? 0.45 : 0.55)); const h = this.camEase * 0.55; const k = 1 - Math.exp(-dt / h); const o = this.won || this.titleMode ? { az: Math.sin(t * 0.09) * 0.1, pitch: Math.sin(t * 0.13) * 0.015, zoom: 1 } : this.orbit;
    if (this.won) o.az += this.orbit.az * 0.6; c.az += (T.az + o.az - c.az) * k; c.pitch += (clamp(T.pitch + o.pitch, 0.12, 1.4) - c.pitch) * k; c.dist += (T.dist * o.zoom - c.dist) * k; for (const q of ['tx', 'ty', 'tz']) c[q] += (T[q] - c[q]) * k;
    const s = this.sm ??= { x: 0, y: 0 }; s.x = damp(s.x, this.par.x, 2, dt); s.y = damp(s.y, this.par.y, 2, dt); this.place(this.camera, { ...c, az: c.az - s.x * 0.035, pitch: c.pitch + s.y * 0.02 }); this.camera.updateMatrixWorld();
    // piezas
    this.pieces.forEach((P, i) => { const goal = P.angleT + (P.off || 0); const d = goal - P.angle; P.angle += d * (1 - Math.exp(-dt * (P.held ? (this.ring ? 70 : 32) : 20))); if (Math.abs(d) < 0.002) P.angle = goal; else this.shadowDirty = 2; const [x, y] = cellOf(this.level, this.state, i); if (P.p.rail) { const px = x - this.cx + (P.sx || 0); const pz = y - this.cy + (P.sz || 0); const g = P.group.position; const m = 1 - Math.exp(-dt * (P.held ? (this.ring ? 60 : 30) : 16)); if (Math.abs(px - g.x) + Math.abs(pz - g.z) > 0.002) { g.x += (px - g.x) * m; g.z += (pz - g.z) * m; this.shadowDirty = 2; } } P.update(dt, t); });
    if (this.ghost.visible) { const q = 0.5 + 0.5 * Math.sin(t * 3.2); this.ghostM[0].opacity = 0.3 + 0.4 * q; this.ghostM[1].uniforms.uA.value = 0.5 + 0.5 * q; this.ghostM[2].opacity = 0.08 + 0.16 * q; }
    // amanecer
    if (this.wakeR != null) { this.wakeR += dt * (1.1 + this.wakeR * 0.42); U.uWake.value.z = Math.min(this.wakeR, 60); this.petals.set(clamp((this.wakeR - 2) / 9, 0, 1) * 0.9); }
    if (this.dawn < this.dawnT) { this.dawn = Math.min(this.dawnT, this.dawn + dt / 4.6); const e = this.dawn; const lin = this.dawn; this.dawn = e * e * (3 - 2 * e); const bake = t > this.bakeAt || lin >= this.dawnT; if (bake) this.bakeAt = t + 0.3; this.applyLight(bake); this.dawn = lin; this.shadowDirty = 2; }
    this.drawBeams(dt); this.fade += (this.fadeT - this.fade) * (1 - Math.exp(-dt * 5));
  }
  render() {
    const f = this.post.mFin.uniforms; const cam = this.camera; f.uTime.value = this.time; f.uFade.value = this.fade < 0.004 ? 0 : this.fade; const low = this.won || this.titleMode;
    const dist = this.cam.dist; f.uCam.value.z = dist; f.uCam.value.w = low ? Math.max(4, dist * 0.42) : Math.max(this.level.w, this.level.h) * 0.62; f.uDof.value = low ? 0.55 : 0.9; const v = (this.sv ??= new THREE.Vector3()).copy(U.uSunDir.value).multiplyScalar(300).add(cam.position); v.project(cam); const vis = v.z < 1 ? clamp(1.35 - Math.max(Math.abs(v.x), Math.abs(v.y)), 0, 1) : 0; f.uSun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, vis); f.uSunC.value.copy(U.uSunCol.value); f.uExp.value = lerp(1.3, 0.98, this.dawn) * (1 - 0.2 * this.focus);
    // la sombra solo se rehace cuando algo se mueve; el resto del tiempo, a ritmo lento para las piezas que flotan
    this.frame = (this.frame ?? 0) + 1; if (this.shadowDirty > 0 || this.frame % (this.quality.high ? 3 : this.lite ? 24 : 10) === 0) { this.renderer.shadowMap.needsUpdate = true; this.shadowDirty--; }
    // los reflejos del agua cambian despacio y desde arriba apenas se ven: no hace falta rehacerlos en cada fotograma
    this.water.every = this.lite ? (low ? 2 : 6) : this.quality.high ? 1 : low ? 1 : 3;
    this.post.render(this.scene, cam);
  }
  /**
   * Calidad según lo que tarde cada fotograma: primero aligera reflejos y antialias y luego baja la resolución. Mide tandas de 24
   * fotogramas, así que un móvil justo se recupera en un par de segundos. Si bajar no acelera nada (pantalla limitada a 30 Hz,
   * ahorro de batería), devuelve la resolución y no insiste.
   */
  adapt(ms) {
    if (this.fixedPR || this.settled) return; const A = this.ad ??= { n: -12, ms: [], prev: 0, stall: 0, back: this.pr }; if (++A.n <= 0) return; A.ms.push(ms); if (A.n < 24) return;
    const avg = A.ms.sort((a, b) => a - b)[12]; A.n = -5; A.ms = []; // mediana: un tirón al cargar no cuenta
    if (avg > 20.5) {
      if (A.prev && avg > A.prev * 0.94) { if (++A.stall >= 2) { this.settled = true; this.pr = A.back; this.resize(); return; } } else { A.stall = 0; A.back = this.pr; }
      A.prev = avg; this.capped = true; if (!this.lite) { this.lite = true; this.post.msaa(0); } else if (this.pr > 0.7) { this.pr = Math.max(0.7, this.pr * clamp(Math.sqrt(17 / avg), 0.72, 0.9)); this.resize(); } else this.settled = true;
    } else { A.prev = 0; A.stall = 0; if (avg < 12.5 && this.pr < this.maxPR && !this.capped) { this.pr = Math.min(this.maxPR, this.pr * 1.15); this.resize(); } }
  }
}
/** vuelta completa más cercana, para que la cámara no gire por el lado largo */
function wrapNear(cur, target) { return Math.round((cur - target) / (Math.PI * 2)) * Math.PI * 2; }
