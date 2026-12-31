#!/usr/bin/env node
/**
 * Resuelve los niveles usando solo la bombilla: la pulsa, lleva la pieza con el dedo hasta la marca dorada, con hasta 1,2° de error, y repite.
 * Comprueba además que cada pista se ve (aro abierto con marca, o silueta en el raíl, y texto).   node tools/hint.mjs [desde] [hasta] [url] [carpeta de capturas]
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const [from = '1', to = '15', url = 'http://localhost:5181/', out = ''] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true, locale: 'es-ES' }); const p = await c.newPage(); const cdp = await c.newCDPSession(p); const err = []; p.on('pageerror', (e) => err.push(e.message));
await p.goto(`${url}?manual&pr=${out ? 1 : 0.2}`); await p.waitForFunction(() => window.LP);
let clock = 0; const origin = await p.evaluate(() => { const t = performance.now(); window.T0 = t; LP.game.now = () => window.T0; return performance.timeOrigin + t; });
const step = async (n) => { clock += (n * 1000) / 60; await p.evaluate((k) => { for (let i = 0; i < k; i++) { window.T0 += 1000 / 60; LP.game.update(1 / 60); } LP.ui.frame(); }, n); };
const send = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, timestamp: (origin + clock) / 1000, touchPoints: pts.map(([x, y]) => ({ x, y })) }); await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)))); };
const at = (x, z, y = 0.35) => p.evaluate(([a, h, d]) => { const g = LP.game; const v = g.camera.position.clone().set(a, h, d).project(g.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }, [x, y, z]);
const pull = async (path) => { await send('touchStart', [path[0]]); for (const q of path.slice(1)) { await send('touchMove', [q]); await step(2); } await step(14); await send('touchEnd', []); await step(8); };
const see = () => p.evaluate(() => { const g = LP.game; const i = g.hinted; if (i < 0) return { h: null, solved: g.T.solved, won: g.won }; const P = g.pieces[i]; const o = P.group.position; const el = document.querySelector('.tip'); return { i, h: g.hintStep(), solved: g.T.solved, x: o.x, z: o.z, R: g.ringR, turn: g.toTurn(i) * 22.5, ring: g.sel === P && g.ring.u.uHint.value > 0.5 && g.ring.mesh.visible, ghost: g.ghost.visible, gx: g.ghost.position.x, gz: g.ghost.position.z, text: el.classList.contains('hint') && el.textContent }; });
let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let bad = 0;
for (let id = Number(from); id <= Number(to); id++) {
  await p.evaluate((n) => { LP.ui.instant = true; LP.store.data.ring = 1; LP.ui.play(n - 1); }, id); await p.waitForFunction((n) => LP.game.level?.id === n && LP.ui.screen === 'play', id); await step(200);
  let taps = 0; let shown = true; let slid = false; let solved = false;
  while (taps < 14 && !solved) {
    await p.evaluate(() => document.querySelector('[data-a=hint]').click()); taps++; await step(50); let q = await see(); if (!q.h) { solved = q.solved; break; }
    for (let k = 0; k < 6 && q.h && q.h !== 'ok'; k++) {
      shown &&= !!q.text && (q.h === 'slide' ? q.ghost : q.ring); if (out && (k === 0 || q.h === 'slide')) { await p.evaluate(() => LP.step(1, 0.001)); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/${id}-${taps}-${q.h}.png` }); }
      if (q.h === 'slide') { slid = true; const A = await at(q.x, q.z, 0.4); const B = await at(q.gx, q.gz, 0.4); await pull(Array.from({ length: 13 }, (_, j) => [A[0] + ((B[0] - A[0]) * j) / 12, A[1] + ((B[1] - A[1]) * j) / 12])); }
      else { const d = q.turn + (rnd() - 0.5) * 2.4; let path = null; for (let a0 = 0; a0 < 360 && !path; a0 += 20) { const r = []; for (let j = 0; j <= 12; j++) { const w = ((a0 + (d * j) / 12) * Math.PI) / 180; r.push(await at(q.x + Math.cos(w) * q.R, q.z + Math.sin(w) * q.R)); } if (r.every(([x, y]) => x > 4 && x < 408 && y > 70 && y < 725)) path = r; } if (!path) break; await pull(path); }
      q = await see();
    }
    solved = (await see()).solved;
  }
  await step(400); const won = await p.evaluate(() => LP.game.won); const ok = won && shown; if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} nivel ${id}: ${won ? 'ganado' : 'sin ganar'} con ${taps} toques de bombilla · pistas visibles: ${shown ? 'todas' : 'no'}${slid ? ' · con raíl' : ''}`);
}
[...new Set(err)].forEach((e) => console.log('!!', e)); await b.close(); console.log(bad ? `${bad} fallos` : 'todo bien'); process.exit(bad || err.length ? 1 : 0);
