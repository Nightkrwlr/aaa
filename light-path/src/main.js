import '@fontsource-variable/jost/wght.css';
import './ui/style.css';
import { Game, TITLE } from './game.js';
import { AudioEngine } from './audio/audio.js';
import { UI } from './ui/ui.js';
import { LEVELS, FREE_TEST } from './core/levels.js';

const Q = new URLSearchParams(location.search);
// prototipo de giro libre: un solo nivel, sin portada (npm run build:libre)
const PROTO = import.meta.env.VITE_PROTO === 'libre';
const store = { key: 'light-path-v1', data: { done: {}, music: 0.7, sfx: 0.8, quality: 0, lang: (navigator.language || 'es').startsWith('es') ? 'es' : 'en', sym: 0 }, load() { try { Object.assign(this.data, JSON.parse(localStorage.getItem(this.key) ?? '{}')); } catch { /* sin almacenamiento */ } }, save() { try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch { /* modo privado */ } } };
store.load();
const audio = new AudioEngine(); audio.vol.music = store.data.music; audio.vol.sfx = store.data.sfx;
const root = document.getElementById('ui'); let game = null; let fatal = false;
try { game = new Game(document.getElementById('gl'), audio, { quality: store.data.quality, pr: Number(Q.get('pr')) || 0, free: PROTO }); } catch (e) { console.error(e); fatal = true; }
const ui = new UI(root, { game, audio, store, levels: PROTO ? [FREE_TEST] : LEVELS, titleL: TITLE, fatal, proto: PROTO });
if (game) {
  game.load(TITLE); let last = performance.now(); let hidden = false;
  const loop = (now) => { requestAnimationFrame(loop); if (hidden) return; const ms = now - last; last = now; game.update(Math.min(0.1, ms / 1000)); game.render(); ui.frame(); if (ms < 200) game.adapt(ms); };
  if (!Q.has('manual')) requestAnimationFrame((t) => { last = t; loop(t); });
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; last = performance.now(); audio.suspend(hidden); });
  if (PROTO) { document.documentElement.classList.add('proto'); ui.instant = true; ui.play(0); } else game.fadeT = 0;
  if (Q.has('manual') || import.meta.env.DEV) window.LP = { game, ui, audio, store, levels: LEVELS, step(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) game.update(dt); game.render(); ui.frame(); } };
}
if ('serviceWorker' in navigator && import.meta.env.PROD && !PROTO && !Q.has('manual')) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
