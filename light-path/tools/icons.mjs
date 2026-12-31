#!/usr/bin/env node
/** Genera los iconos PNG a partir de public/icon.svg */
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import fs from 'node:fs';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const svg = fs.readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8'); const b = await pw.chromium.launch(); const p = await b.newPage();
for (const [n, s, mask] of [['icon-192', 192], ['icon-512', 512], ['icon-maskable', 512, true]]) { await p.setViewportSize({ width: s, height: s }); await p.setContent(`<style>body{margin:0;background:transparent}svg{display:block;width:${s}px;height:${s}px}</style>${mask ? svg.replace('rx="112"', '').replace('viewBox="0 0 512 512"', 'viewBox="-40 -40 592 592" style="background:linear-gradient(#2a1f58,#141338)"') : svg}`); await p.screenshot({ path: new URL(`../public/${n}.png`, import.meta.url).pathname, omitBackground: !mask }); }
await b.close();
