#!/usr/bin/env node
/**
 * Partida completa con ratón real sobre la build servida: entra desde la portada y resuelve todos los niveles tocando y
 * arrastrando las piezas, como haría una persona. Falla si algún nivel no acaba o si hay errores en consola.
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
  const where = (i) => p.evaluate((k) => { const g = LP.game; const v = g.pieces[k].group.position.clone().setY(0.4).project(g.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }, i);
  const cell = (i, s) => p.evaluate(([k, q]) => { const g = LP.game; const [x, y] = g.level.pieces[k].rail[q]; const v = g.pieces[k].group.position.clone().set(x - g.cx, 0.35, y - g.cy).project(g.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }, [i, s]);
  const jobs = await p.evaluate(() => { const L = LP.game.level; return L.pieces.map((q, i) => ({ i, rail: !!q.rail, turn: q.t === 'mirror' || q.t === 'split', s: L.sol.s[i] })).filter((q) => q.turn); });
  let clicks = 0;
  for (const j of jobs) {
    if (j.rail && await p.evaluate((q) => LP.game.state.s[q.i] !== q.s, j)) { const [x, y] = await where(j.i); const [tx, ty] = await cell(j.i, j.s); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move((x + tx) / 2, (y + ty) / 2, { steps: 4 }); await p.mouse.move(tx, ty, { steps: 4 }); await p.mouse.up(); await step(20); clicks++; }
    for (let k = 0; k < 8 && await p.evaluate((q) => LP.game.state.r[q] !== LP.game.level.sol.r[q], j.i); k++) { const [x, y] = await where(j.i); await p.mouse.click(x, y); await step(5); clicks++; }
  }
  await step(170); await p.evaluate(() => LP.step(2)); const r = await p.evaluate(() => ({ won: LP.game.won, motes: LP.game.motes, screen: LP.ui.screen })); await p.waitForTimeout(60); const ok = r.won && r.motes === 3 && await p.evaluate((n) => LP.store.data.done[n] === 3, id);
  console.log(`${ok ? '✓' : '✗'} nivel ${id} · ${clicks} gestos · ganado ${r.won} · semillas ${r.motes}`); if (!ok) { bad++; await p.screenshot({ path: `/tmp/fallo-${id}.png` }); break; }
  if (id < Number(to)) { await p.click('[data-a=next]'); await p.waitForSelector('.play'); }
}
[...new Set(err)].forEach((e) => console.log('!!', e)); await b.close(); process.exit(bad || err.length ? 1 : 0);
