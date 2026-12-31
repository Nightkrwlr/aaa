#!/usr/bin/env node
/**
 * Partida completa con ratón real sobre la build servida: entra desde la portada y resuelve todos los niveles abriendo
 * el aro de cada pieza y girándolo, y arrastrando las del raíl, como haría una persona. Falla si algún nivel no acaba o si hay errores en consola.
 *   node tools/play.mjs [desde] [hasta] [url] [táctil]
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const [from = '1', to = '15', url = 'http://localhost:5181/', touch = ''] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const vp = touch ? { width: 360, height: 740 } : { width: 960, height: 600 };
const p = await b.newPage({ viewport: vp, locale: 'es-ES', reducedMotion: 'reduce' }); const err = []; p.on('console', (m) => { if (m.type() === 'error') err.push(m.text().slice(0, 400)); }); p.on('pageerror', (e) => err.push('PAGE ' + e.message));
await p.goto(`${url}?manual&pr=0.4`); await p.waitForFunction(() => window.LP);
const step = (n, dt = 1 / 30) => p.evaluate(([k, d]) => { for (let i = 0; i < k; i++) LP.game.update(d); LP.ui.frame(); }, [n, dt]);
await p.evaluate((n) => { LP.ui.instant = true; for (let i = 1; i < n; i++) LP.store.data.done[i] = 1; LP.ui.title(); }, Number(from));
let bad = 0; await p.click('[data-a=play]'); await p.waitForSelector('.play');
for (let id = Number(from); id <= Number(to); id++) {
  await step(150); await p.evaluate(() => LP.step(2)); const cur = await p.evaluate(() => LP.game.level.id); if (cur !== id) { console.log(`✗ se esperaba el nivel ${id} y está el ${cur}`); bad++; break; }
  const jobs = await p.evaluate(() => LP.game.level.pieces.map((q, i) => ({ i, rail: !!q.rail, turn: (q.t === 'mirror' || q.t === 'split') && !q.fix })).filter((q) => q.rail || q.turn));
  let clicks = 0;
  const pos = (i, a = null) => p.evaluate(([k, w]) => { const g = LP.game; const o = g.pieces[k].group.position; const at = (x, y, z) => { const v = o.clone().set(x, y, z).project(g.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }; return w == null ? at(o.x, 0.4, o.z) : at(o.x + Math.cos(w) * g.ringR, 0.35, o.z + Math.sin(w) * g.ringR); }, [i, a]);
  const free = async (q) => p.evaluate(([x, y]) => x > 4 && y > 4 && x < innerWidth - 4 && y < innerHeight - 4 && document.elementFromPoint(x, y)?.id === 'gl', q);
  const pull = async (pts) => { await p.mouse.move(...pts[0]); await p.mouse.down(); for (const q of pts.slice(1)) { await p.mouse.move(...q); await step(2, 1 / 60); } await p.waitForTimeout(90); await step(8); await p.mouse.up(); await step(30); clicks++; };
  for (const j of jobs) {
    if (j.rail) { const [s0, s1] = await p.evaluate((i) => [LP.game.state.s[i], LP.game.level.sol.s[i]], j.i); if (s0 !== s1) { const a = await pos(j.i); const z = await p.evaluate((i) => { const g = LP.game; const [x, y] = g.level.pieces[i].rail[g.level.sol.s[i]]; const v = g.camera.position.clone().set(x - g.cx, 0.4, y - g.cy).project(g.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }, j.i); await pull([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => [a[0] + ((z[0] - a[0]) * k) / 8, a[1] + ((z[1] - a[1]) * k) / 8])); } }
    const n = j.turn ? await p.evaluate((i) => (((LP.game.level.sol.r[i] - LP.game.state.r[i] + 12) % 8) - 4), j.i) : 0;
    if (n) {
      if (await p.evaluate((i) => LP.game.sel?.i !== i, j.i)) { await p.mouse.click(...await pos(j.i)); clicks++; } await step(40); let path = null;
      for (let a0 = 0; a0 < 16 && !path; a0++) { const w = (k) => (a0 + (n * k) / 10) * (Math.PI / 8); const q = []; for (let k = 0; k <= 10; k++) q.push(await pos(j.i, w(k))); if ((await Promise.all(q.map(free))).every(Boolean)) path = q; }
      if (!path) { console.log(`✗ nivel ${id}: el aro de la pieza ${j.i} no se alcanza`); bad++; continue; } await pull(path);
    }
  }
  await step(170); await p.evaluate(() => LP.step(2)); const r = await p.evaluate(() => ({ won: LP.game.won, motes: LP.game.motes, screen: LP.ui.screen })); await p.waitForTimeout(60); const ok = r.won && r.motes === 3 && await p.evaluate((n) => LP.store.data.done[n] === 3, id);
  console.log(`${ok ? '✓' : '✗'} nivel ${id} · ${clicks} gestos · ganado ${r.won} · semillas ${r.motes}`); if (!ok) { bad++; await p.screenshot({ path: `/tmp/fallo-${id}.png` }); break; }
  if (id < Number(to)) { await p.click('[data-a=next]'); await p.waitForSelector('.play'); }
}
[...new Set(err)].forEach((e) => console.log('!!', e)); await b.close(); process.exit(bad || err.length ? 1 : 0);
