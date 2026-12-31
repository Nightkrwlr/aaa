/** Interfaz en DOM sobre el lienzo: portada, constelación de niveles, marcador, ajustes y final de nivel. */
import * as THREE from 'three';
import { T } from './i18n.js';
const I = (d, x = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${x}>${d}</svg>`;
const IC = {
  back: I('<path d="M15 5l-7 7 7 7"/>'), hint: I('<path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.2 1.1 2.2h5c0-1 .4-1.600 1.100-2.200A6 6 0 0 0 12 3z"/>'), undo: I('<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5.500 5.500 0 0 1 0 11h-3"/>'), restart: I('<path d="M19 12a7 7 0 1 1-2.200-5.100"/><path d="M19.500 3.500v4h-4"/>'), gear: I('<circle cx="12" cy="12" r="3.200"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>'), web: I('<path d="M8 5.500v13l10.500-6.500z"/>'), droid: I('<path d="M5 17v-3.500a7 7 0 0 1 14 0V17zM8 7.500L6.500 5M16 7.500L17.500 5"/><path d="M9.500 13.500h.01M14.500 13.500h.01" stroke-width="2.200"/>'), next: I('<path d="M5 12h13M13 6.500l5.500 5.500-5.500 5.500"/>'), stars: I('<circle cx="6" cy="17" r="1.600"/><circle cx="11" cy="8" r="1.600"/><circle cx="18" cy="13" r="1.600"/><path d="M6.900 15.600l3.300-6.200M12.400 9l4.200 3.100"/>'), phones: I('<path d="M4 15v-2a8 8 0 0 1 16 0v2"/><rect x="3.500" y="14" width="4" height="6" rx="1.500"/><rect x="16.500" y="14" width="4" height="6" rx="1.500"/>'), lock: I('<rect x="6" y="11" width="12" height="8" rx="2"/><path d="M9 11V8.500a3 3 0 0 1 6 0V11"/>'),
};
const seed = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500c.9 6.200 3.300 9.400 9.500 10.500-6.200 1.100-8.600 4.300-9.500 10.500-.9-6.200-3.300-9.400-9.500-10.500C8.700 10.900 11.100 7.700 12 1.500z"/></svg>';
const logo = `<h1 class="logo" aria-label="Light Path"><span class="w" aria-hidden="true"><i>L</i><i class="ray"></i><i>G</i><i>H</i><i>T</i></span><span class="w" aria-hidden="true"><i>P</i><i class="pr"><svg viewBox="0 0 40 44"><path d="M20 3 37 41H3z"/></svg></i><i>T</i><i>H</i></span></h1>`;
// posiciones de la constelación de cada mundo (0..100)
const SKYMAP = [[[8, 66], [27, 34], [48, 58], [69, 24], [91, 48]], [[9, 32], [29, 62], [50, 30], [70, 66], [92, 36]], [[8, 58], [28, 26], [49, 62], [72, 38], [91, 68]]];
const SYM = { 1: '▲', 2: '●', 4: '■', 3: '▲●', 5: '▲■', 6: '●■', 7: '▲●■' };
const CSSCOL = { 1: '#ff7d72', 2: '#5fe39a', 4: '#6fa4ff', 3: '#ffc45c', 5: '#f07ee0', 6: '#5fe0ee', 7: '#ffe9c4' };

export class UI {
  constructor(root, ctx) {
    Object.assign(this, ctx); this.root = root; this.screen = ''; this.cur = 0;
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; this.audio.start(); this.act(b.dataset.a, b.dataset.v, b); });
    root.addEventListener('input', (e) => { const k = e.target.dataset.vol; if (!k) return; this.audio.start(); this.store.data[k] = Number(e.target.value) / 100; this.audio.setVolume(k, this.store.data[k]); e.target.style.setProperty('--v', e.target.value + '%'); this.store.save(); });
    addEventListener('keydown', (e) => this.key(e));
    document.addEventListener('pointerdown', () => { if (this.screen === 'play') this.audio.start(); });
    if (this.game) { this.game.on = { motes: (n) => this.motes(n), win: (n) => this.win(n), touch: () => this.tip(false), turned: () => { if (!this.store.data.ring) { this.store.data.ring = 1; this.store.save(); } }, move: (n) => { const u = this.q('[data-a=undo]'); if (u) u.disabled = !n; } }; }
    this.title();
  }
  get t() { return T[this.store.data.lang]; }
  q(s) { return this.root.querySelector(s); }
  get unlocked() { let n = 0; while (n < this.levels.length && this.store.data.done[this.levels[n].id] != null) n++; return n; }
  set(name, html) { this.screen = name; clearTimeout(this.timer); this.root.className = name; this.root.innerHTML = html; document.documentElement.lang = this.store.data.lang; }

  title() {
    const t = this.t; document.title = 'Light Path';
    if (this.fatal) { this.set('title', `<main class="hero">${logo}<p class="tag">${t.noGL}</p></main>`); return; }
    const some = this.unlocked > 0;
    this.set('title', `<main class="hero">${logo}<p class="tag">${t.tag}</p><nav class="cta"><button class="btn main" data-a="play">${IC.web}<span>${some ? t.cont : t.play}</span></button><button class="btn" data-a="app">${IC.droid}<span>${t.app}<small>${t.soon}</small></span></button></nav></main>
    <div class="corner"><button class="ico" data-a="map" title="${t.levels}" aria-label="${t.levels}">${IC.stars}</button><button class="ico" data-a="settings" title="${t.set}" aria-label="${t.set}">${IC.gear}</button></div><p class="phones">${IC.phones}${t.phones}</p>`);
  }
  map() {
    const t = this.t; const un = this.unlocked; const all = this.levels.length * 3; const got = Object.values(this.store.data.done).reduce((a, b) => a + b, 0);
    this.set('map', `<header><button class="ico" data-a="home" aria-label="${t.back}">${IC.back}</button><h2>${t.levels}</h2><p class="count">${seed}<b>${got}</b><span>/ ${all}</span></p></header><main class="worlds">${t.worlds.map((name, w) => {
      const L = this.levels.filter((l) => l.world === w); const P = SKYMAP[w]; const seg = P.slice(1).map((p, i) => `<line x1="${P[i][0]}" y1="${P[i][1]}" x2="${p[0]}" y2="${p[1]}" class="${this.store.data.done[L[i].id] != null ? 'on' : ''}"/>`).join('');
      return `<section class="w${w}"><h3>${name}</h3><div class="sky"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${seg}</svg>${L.map((l, i) => { const n = l.id - 1; const d = this.store.data.done[l.id]; const open = n <= un; return `<button class="star ${d != null ? 'done' : open ? 'open' : 'shut'}" style="left:${P[i][0]}%;top:${P[i][1]}%" data-a="level" data-v="${n}" ${open ? '' : 'disabled'} aria-label="${l.id}. ${l.name[this.store.data.lang]}"><b>${l.id}</b><em>${open ? l.name[this.store.data.lang] : ''}</em><span class="sd">${d != null ? [0, 1, 2].map((k) => `<i class="${k < d ? 'on' : ''}">${seed}</i>`).join('') : ''}</span></button>`; }).join('')}</div></section>`; }).join('')}</main>`);
  }
  play(n) {
    this.cur = n; const g = this.game; const L = this.levels[n]; g.fadeT = 1; this.set('wait', ''); this.audio.setWorld(L.world);
    this.timer = setTimeout(() => { g.load(L); g.fade = 1; g.fadeT = 0; this.hud(); }, this.instant ? 0 : 480);
  }
  hud() {
    const t = this.t; const L = this.levels[this.cur]; const tip = this.store.data.ring || L.id < 3 ? t.tips[L.id] : t.tips[1]; const lang = this.store.data.lang; document.title = `${L.name[lang]} · Light Path`;
    this.set('play', `<header><button class="ico" data-a="map" aria-label="${t.back}" title="${t.levels}">${IC.back}</button><div class="name"><small>${t.worlds[L.world]} · ${L.id}</small><h2>${L.name[lang]}</h2></div><div class="seeds" aria-label="${t.seeds}">${[0, 1, 2].map(() => `<i>${seed}</i>`).join('')}</div></header><p class="tip ${tip ? 'show' : ''}">${tip ?? ''}</p><div class="syms"></div><footer><button class="ico" data-a="undo" disabled aria-label="${t.undo}" title="${t.undo}">${IC.undo}</button><button class="ico" data-a="restart" aria-label="${t.restart}" title="${t.restart}">${IC.restart}</button><button class="ico" data-a="hint" aria-label="${t.hint}" title="${t.hint}">${IC.hint}</button><button class="ico" data-a="settings" aria-label="${t.set}" title="${t.set}">${IC.gear}</button></footer>`);
    this.touches = 0; this.hintNow = this.hintMsg = null; this.game.motes = -1; this.handEl = null; if (!this.game.history.length && (L.id === 1 || L.id === 4 || !this.store.data.ring)) { const n = L.id === 4 && this.store.data.ring ? L.pieces.findIndex((p) => p.rail) : this.game.nextStep(); if (n >= 0) this.game.teach(n); }
    if (this.store.data.sym) { const box = this.q('.syms'); this.marks = this.game.pieces.filter((P) => (P.p.t === 'goal' || P.p.t === 'filter') && L.pieces.some((p) => p.c && p.c !== 7)).map((P) => { const el = document.createElement('span'); el.textContent = SYM[P.p.c]; el.style.color = CSSCOL[P.p.c]; box.append(el); return [el, P]; }); } else this.marks = null;
  }
  tip() { this.touches = (this.touches ?? 0) + 1; if (this.touches >= 2) this.q('.tip')?.classList.remove('show'); }
  motes(n) { this.root.querySelectorAll('.play .seeds i, .seeds i').forEach((el, k) => el.classList.toggle('on', k < n)); }
  win(n) {
    const L = this.levels[this.cur]; const d = this.store.data.done; d[L.id] = Math.max(d[L.id] ?? 0, n); this.store.save(); const t = this.t; const last = this.cur === this.levels.length - 1; const lang = this.store.data.lang;
    this.root.classList.add('won'); this.timer = setTimeout(() => {
      this.set('end', `<section class="card" role="status"><div class="big">${[0, 1, 2].map((k) => `<i class="${k < n ? 'on' : ''}" style="--d:${k * 0.32 + 0.3}s">${seed}</i>`).join('')}</div><h2>${last ? t.end : L.name[lang]}</h2><p>${n === 3 ? t.perfect : t.missing}</p><nav><button class="ico" data-a="replay" aria-label="${t.again}" title="${t.again}">${IC.restart}</button>${last ? `<button class="btn main" data-a="map"><span>${t.map}</span></button>` : `<button class="btn main" data-a="next"><span>${t.next}</span>${IC.next}</button>`}<button class="ico" data-a="map" aria-label="${t.map}" title="${t.map}">${IC.stars}</button></nav></section>`);
    }, this.instant ? 0 : 2600);
  }
  settings() {
    const t = this.t; const D = this.store.data; const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="set" data-v="${k}:${v}" class="${String(D[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`; const rng = (k) => `<input type="range" min="0" max="100" value="${Math.round(D[k] * 100)}" style="--v:${Math.round(D[k] * 100)}%" data-vol="${k}" aria-label="${t[k]}">`;
    this.dialog(`<h2>${t.set}</h2><div class="rows"><label>${t.music}</label>${rng('music')}<label>${t.sfx}</label>${rng('sfx')}<label>${t.quality}</label>${seg('quality', [[0, t.q0], [1, t.q1], [2, t.q2]])}<label>${t.sym}</label>${seg('sym', [[1, t.on], [0, t.off]])}<label>${t.lang}</label>${seg('lang', [['es', 'Español'], ['en', 'English']])}</div><footer><button class="txt" data-a="reset">${t.reset}</button><button class="btn main" data-a="close"><span>${t.close}</span></button></footer>`);
  }
  dialog(html) { this.q('dialog')?.remove(); const d = document.createElement('dialog'); d.innerHTML = html; this.root.append(d); d.showModal(); d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); d.addEventListener('close', () => d.remove()); }

  act(a, v, b) {
    const g = this.game; if (!['undo', 'restart', 'hint'].includes(a)) this.audio.ui(a === 'play' || a === 'next' ? 3 : 0);
    switch (a) {
      case 'play': this.play(Math.min(this.unlocked, this.levels.length - 1)); break;
      case 'level': this.play(Number(v)); break; case 'next': this.play(this.cur + 1); break; case 'replay': this.play(this.cur); break;
      case 'map': this.map(); break;
      case 'home': if (g.level.title) this.title(); else { g.fadeT = 1; this.set('wait', ''); this.timer = setTimeout(() => { g.load(this.titleL); g.fade = 1; g.fadeT = 0; this.title(); }, this.instant ? 0 : 480); } break;
      case 'app': this.dialog(`<div class="droid">${IC.droid}</div><h2>${this.t.appT}</h2><p>${this.t.appB}</p><footer><button class="btn main" data-a="close"><span>${this.t.ok}</span></button></footer>`); break;
      case 'settings': this.settings(); break; case 'close': this.q('dialog')?.close(); break;
      case 'undo': g.undo(); break; case 'restart': g.restart(); break; case 'hint': g.hint(); break;
      case 'reset': if (b.dataset.sure) { this.store.data.done = {}; this.store.save(); this.q('dialog')?.close(); if (this.screen === 'map') this.map(); else if (this.screen === 'title') this.title(); } else { b.dataset.sure = 1; b.textContent = this.t.resetQ; } break;
      case 'set': { const [k, x] = v.split(':'); const D = this.store.data; if (String(D[k]) === x) break; D[k] = k === 'lang' ? x : Number(x); this.store.save(); if (k === 'quality') { location.reload(); break; } const s = this.screen; if (s === 'title') this.title(); else if (s === 'map') this.map(); else if (s === 'play') { const u = this.q('[data-a=undo]').disabled; this.hud(); this.q('[data-a=undo]').disabled = u; } this.settings(); break; }
      default:
    }
  }
  key(e) {
    if (this.q('dialog') || e.ctrlKey || e.metaKey) return; const k = e.key.toLowerCase();
    if (this.screen === 'play') { if (k === 'z') this.game.undo(); if (k === 'r') this.game.restart(); if (k === 'h') this.game.hint(); if (k === 'escape') this.act('map'); } else if (this.screen === 'end' && (k === 'enter' || k === ' ') && document.activeElement === document.body) this.q('.btn.main')?.click(); else if (this.screen === 'map' && k === 'escape') this.act('home');
  }
  /** mano que enseña el gesto: se posa en la pieza, gira el aro o la arrastra por el raíl y se levanta */
  hand() {
    const G = this.game; const H = this.screen === 'play' && !G.drag && !G.won ? G.hand : null; let el = this.handEl; if (!H) { if (el) el.style.opacity = 0; return; }
    if (!el?.isConnected) { el = this.handEl = document.createElement('div'); el.className = 'hand'; el.innerHTML = '<i></i><b></b>'; this.root.append(el); }
    const v = this.v ??= new THREE.Vector3(); const at = ([x, z]) => { v.set(x, 0.35, z).project(G.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }; const open = H.turn != null && G.sel?.i === H.i; const tap = H.turn != null && !open; const [ax, ay] = at(H.a);
    const t = ((G.time - H.t - 1.1) % 2.8) / 2.8; if (G.time - H.t < 1.1) { el.style.opacity = 0; return; } const s = (a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
    const k = s(0.22, 0.62); let x = ax; let y = ay; if (open) { const w = H.from + H.turn * k; [x, y] = at([H.a[0] + Math.cos(w) * G.ringR, H.a[1] + Math.sin(w) * G.ringR]); } else if (H.b) { const [bx, by] = at(H.b); x += (bx - ax) * k; y += (by - ay) * k; } const press = s(0.08, 0.18) * (1 - s(0.72, 0.82)); el.style.opacity = s(0, 0.1) * (1 - s(0.8, 0.95));
    el.firstChild.style.transform = `translate(${ax}px,${ay}px) rotate(${Math.atan2(y - ay, x - ax)}rad) scaleX(${tap || open ? 0 : Math.hypot(x - ax, y - ay) / 100})`; el.lastChild.style.transform = `translate(${x}px,${y}px) scale(${1.25 - press * 0.35})`; el.lastChild.style.setProperty('--p', press);
  }
  /** texto de la pista: qué hacer con la pieza señalada */
  hintText() {
    const h = this.screen === 'play' ? this.game.hintStep() : null; const now = this.game.time; if (h) this.hintMsg = { h, until: now + (h === 'ok' ? 3.5 : 0.2) }; const m = this.hintMsg; const live = m && now < m.until && this.screen === 'play' ? m.h : null; if (live === this.hintNow) return; this.hintNow = live;
    const el = this.q('.tip'); if (!el) return; if (live) { el.textContent = this.t[{ slide: 'hSlide', turn: 'hTurn', ok: 'hOk' }[live]]; el.classList.add('hint'); el.classList.toggle('done', live === 'ok'); } else el.classList.remove('hint', 'done', 'show');
  }
  frame() { if (this.game?.level) { this.hand(); this.hintText(); } if (!this.marks || this.screen !== 'play') return; const v = this.v ??= new THREE.Vector3(); for (const [el, P] of this.marks) { v.copy(P.group.position).setY(1.15).project(this.game.camera); el.style.transform = `translate(-50%,-50%) translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - v.y * 0.5) * innerHeight).toFixed(1)}px)`; } }
}
