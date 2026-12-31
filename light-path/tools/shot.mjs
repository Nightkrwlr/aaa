#!/usr/bin/env node
/**
 * Capturas deterministas con Chromium sobre la build servida (npm run build && npm run preview -- --port 5181).
 *   node tools/shot.mjs salida.png 1280x720 'LP.ui.play(0); await S(0.6); LP.step(60)' [url]
 * Dentro del guion: LP (juego), S(segundos reales de espera), LP.step(fotogramas, dt).
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const [out, size = '1280x720', script = '', url = 'http://localhost:5181/'] = process.argv.slice(2); const [width, height] = size.split('x').map(Number);
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width, height }, locale: 'es-ES', reducedMotion: 'reduce' }); const err = []; p.on('console', (m) => { if (/GPU stall|toNonIndexed/.test(m.text())) return; if (['error', 'warning'].includes(m.type())) err.push(m.text().slice(0, 700)); }); p.on('pageerror', (e) => err.push('PAGE ' + e.stack));
await p.goto(`${url}?manual&pr=1`); await p.waitForFunction(() => window.LP, null, { timeout: 20000 }).catch(() => err.push('sin LP'));
const t0 = Date.now(); const r = await p.evaluate(`(async()=>{ const S=(s)=>new Promise((r)=>setTimeout(r,s*1000)); LP.ui.instant=true; ${script}; return window.R??null; })()`).catch((e) => err.push('EVAL ' + e.message));
if (out !== '-') await p.screenshot({ path: out }); console.log(out, `${Date.now() - t0} ms`, r ? JSON.stringify(r) : ''); [...new Set(err)].slice(0, 6).forEach((e) => console.log('!!', e)); await b.close();
