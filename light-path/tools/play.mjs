#!/usr/bin/env node
/**
 * Partida completa con ratón real sobre la build servida: entra desde la portada y resuelve todos los niveles apuntando
 * la luz desde cada pieza, como haría una persona. Falla si algún nivel no acaba o si hay errores en consola.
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
  for (const j of jobs) {
    if (j.rail && await p.evaluate((i) => LP.game.state.s[i] !== LP.game.level.sol.s[i], j.i)) { const [x, y] = await p.evaluate((i) => { const g = LP.game; const [a, c] = g.level.pieces[i].rail[g.level.sol.s[i]]; const v = g.camera.position.clone().set(a - g.cx, 0.1, c - g.cy).project(g.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }, j.i); await p.mouse.click(x, y); await step(20); clicks++; }
    if (j.turn && await p.evaluate((i) => LP.game.state.r[i] !== LP.game.level.sol.r[i], j.i)) {
      const [a, z] = await p.evaluate((i) => { const g = LP.game; const inc = g.incoming(i); const r = g.level.sol.r[i]; const ang = inc != null ? ((r - inc) * Math.PI) / 4 : (r * Math.PI) / 8 + Math.PI / 2; const o = g.pieces[i].group.position; const at = (x, y, w) => { const v = o.clone().set(x, y, w).project(g.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }; return [at(o.x, 0.4, o.z), at(o.x + Math.cos(ang) * 1.3, 0.35, o.z + Math.sin(ang) * 1.3)]; }, j.i);
      await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...z, { steps: 5 }); await p.mouse.up(); await step(20); clicks++;
    }
  }
  await step(170); await p.evaluate(() => LP.step(2)); const r = await p.evaluate(() => ({ won: LP.game.won, motes: LP.game.motes, screen: LP.ui.screen })); await p.waitForTimeout(60); const ok = r.won && r.motes === 3 && await p.evaluate((n) => LP.store.data.done[n] === 3, id);
  console.log(`${ok ? '✓' : '✗'} nivel ${id} · ${clicks} gestos · ganado ${r.won} · semillas ${r.motes}`); if (!ok) { bad++; await p.screenshot({ path: `/tmp/fallo-${id}.png` }); break; }
  if (id < Number(to)) { await p.click('[data-a=next]'); await p.waitForSelector('.play'); }
}
[...new Set(err)].forEach((e) => console.log('!!', e)); await b.close(); process.exit(bad || err.length ? 1 : 0);
