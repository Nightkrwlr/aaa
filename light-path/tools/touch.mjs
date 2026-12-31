#!/usr/bin/env node
/**
 * Gestos táctiles de verdad (eventos touch del navegador) sobre la build servida: toque limpio, toque con temblor, barridos,
 * raíl, dedo apoyado y pellizco. Dice qué hace cada gesto y falla si alguno no hace lo esperado.
 *   node tools/touch.mjs [url]
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const url = process.argv[2] ?? 'http://localhost:5181/';
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true, locale: 'es-ES' }); const p = await c.newPage(); const cdp = await c.newCDPSession(p);
const err = []; p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') err.push(m.text().slice(0, 300)); });
await p.goto(`${url}?manual&pr=0.2`); await p.waitForFunction(() => window.LP);
const step = (n) => p.evaluate((k) => { for (let i = 0; i < k; i++) LP.game.update(1 / 60); }, n);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const load = async (id) => { await p.evaluate((n) => { LP.ui.instant = true; LP.ui.play(n); }, id); await p.waitForTimeout(400); await step(260); await p.evaluate(() => LP.step(4)); };
const info = (i) => p.evaluate((k) => { const g = LP.game; const q = g.pieces[k]; const v = q.group.position.clone().setY(0.4).project(g.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight, r: g.state.r[k], s: g.state.s[k], T: Math.round(q.angleT / (Math.PI / 8)), a: q.angle, px: q.group.position.x, pz: q.group.position.z, hist: g.history.length }; }, i);
const find = (kind) => p.evaluate((k) => LP.game.level.pieces.findIndex((q) => q.t === 'mirror' && !q.fix && (k === 'rail' ? q.rail : !q.rail)), kind);
let bad = 0; const say = (ok, name, text) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}: ${text}`); };
/** arrastre desde el centro de la pieza; devuelve cuánto ha girado en cada tramo */
const swipe = async (i, dx, dy, n = 10, ms = 16) => { const q = await info(i); await send('touchStart', [[q.x, q.y]]); let first = null; const seq = []; for (let k = 1; k <= n; k++) { await wait(ms); await send('touchMove', [[q.x + (dx * k) / n, q.y + (dy * k) / n]]); await step(3); const z = await info(i); if (first === null && (Math.abs(z.a - q.a) > 0.01 || Math.hypot(z.px - q.px, z.pz - q.pz) > 0.01)) first = Math.round((Math.hypot(dx, dy) * k) / n); seq.push(z.T - q.T); } await send('touchEnd', []); await step(30); const z = await info(i); return { steps: z.T - q.T, slots: z.s - q.s, first, seq, big: Math.max(0, ...seq.map((v, k) => Math.abs(v - (seq[k - 1] ?? 0)))) }; };

await load(1); let i = await find('turn');
{ const q = await info(i); await send('touchStart', [[q.x, q.y]]); await wait(60); await send('touchEnd', []); await step(20); const z = await info(i); say(z.T - q.T === 1, 'toque limpio', `${z.T - q.T} paso`); }
{ let n = 0; for (const [dx, dy] of [[11, 3], [-10, 6], [4, -13], [-3, 12]]) { const q = await info(i); await send('touchStart', [[q.x, q.y]]); await wait(30); await send('touchMove', [[q.x + dx, q.y + dy]]); await wait(30); await send('touchEnd', []); await step(20); const z = await info(i); if (z.T - q.T === 1) n++; } say(n === 4, 'toque con temblor de 11-13 px', `${n} de 4 giran un paso`); }
{ const r = []; for (const d of [40, 90, 140]) r.push([d, await swipe(i, d, 0, d / 5)]); say(r.every(([d, q]) => q.steps && Math.abs(Math.abs(q.steps) - d / 46) < 1.01 && q.big <= 1 && q.first <= 20), 'barrido horizontal', r.map(([d, q]) => `${d} px → ${q.steps} pasos (se mueve a los ${q.first} px, salto máx ${q.big})`).join(' · ')); }
{ const l = await swipe(i, -90, 4, 18); const d = await swipe(i, 6, 90, 18); say(Math.abs(l.steps) >= 1 && Math.abs(l.steps) <= 3 && Math.abs(d.steps) >= 1 && Math.abs(d.steps) <= 3 && l.big <= 1 && d.big <= 1, 'barrido a la izquierda y hacia abajo', `${l.steps} y ${d.steps} pasos`); }
{ const q = await info(i); await send('touchStart', [[q.x + 12, q.y - 4]]); let last = q.T; let flips = 0; for (let k = 0; k < 16; k++) { await wait(12); await send('touchMove', [[q.x + (k % 2 ? 6 : -6), q.y + (k % 4 < 2 ? 5 : -5)]]); await step(2); const z = await info(i); if (z.T !== last) { flips++; last = z.T; } } await send('touchEnd', []); await step(20); say(flips === 0, 'dedo quieto que tiembla sobre el espejo', `${flips} giros sin querer`); }
{ const q = await info(i); await send('touchStart', [[30, 700, 1]]); await wait(500); await send('touchStart', [[30, 700, 1], [q.x, q.y, 2]]); await wait(60); await send('touchEnd', [[30, 700, 1]]); await send('touchEnd', []); await step(20); const z = await info(i); say(z.T - q.T === 1, 'toque con otro dedo apoyado en el borde', `${z.T - q.T} paso`); }
{ const z0 = await p.evaluate(() => LP.game.orbit.zoom); await send('touchStart', [[150, 400, 1], [260, 400, 2]]); for (let k = 1; k <= 6; k++) { await wait(16); await send('touchMove', [[150 - k * 8, 400, 1], [260 + k * 8, 400, 2]]); } await send('touchEnd', []); await step(10); const z1 = await p.evaluate(() => LP.game.orbit.zoom); say(z1 < z0 - 0.1, 'pellizco', `zoom ${z0.toFixed(2)} → ${z1.toFixed(2)}`); await p.evaluate(() => { LP.game.orbit.zoom = 1; }); await step(60); }
{ await send('touchStart', [[60, 660]]); for (let k = 1; k <= 10; k++) { await wait(12); await send('touchMove', [[60 + k * 10, 660]]); } await send('touchEnd', []); const az = await p.evaluate(() => Math.abs(LP.game.orbit.az)); say(az > 0.08 && az < 0.26, 'girar la cámara con 100 px', `${((az * 180) / Math.PI).toFixed(0)}°`); }
await load(3); i = await find('rail');
{ const m = await p.evaluate((k) => { const g = LP.game; const L = g.level.pieces[k].rail; const at = ([x, y]) => { const v = g.pieces[k].group.position.clone().set(x - g.cx, 0.35, y - g.cy).project(g.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }; const s = g.state.s[k]; const o = s + 1 < L.length ? s + 1 : s - 1; const a = at(L[s]); const e = at(L[o]); return { dx: e[0] - a[0], dy: e[1] - a[1], dir: o - s }; }, i); const a = await swipe(i, m.dx * 1.05, m.dy * 1.05, 12); const back = await swipe(i, m.dx * 0.25 * -1, m.dy * 0.25 * -1, 6); say(a.slots === m.dir && a.steps === 0 && back.slots === 0 && a.first <= 22, 'mover por el raíl una casilla', `${a.slots} casilla, empieza a los ${a.first} px; amago de un cuarto: ${back.slots}`); }
[...new Set(err)].forEach((e) => console.log('!!', e)); await b.close(); console.log(bad ? `${bad} gestos fallan` : 'todos los gestos bien'); process.exit(bad || err.length ? 1 : 0);
