#!/usr/bin/env node
/** Mide el audio sin oírlo: genera música y efectos en un OfflineAudioContext y comprueba picos, volumen y tono. node tools/audio-check.mjs [carpeta para los WAV] */
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import fs from 'node:fs';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright'); }
const out = process.argv[2]; const src = fs.readFileSync(new URL('../src/audio/audio.js', import.meta.url), 'utf8').replace('export class', 'window.AE = class');
const b = await pw.chromium.launch(); const p = await b.newPage(); await p.addScriptTag({ content: src });
for (const [name, world, secs, ev] of [['musica-1', 0, 40, []], ['musica-2', 1, 40, []], ['musica-3', 2, 40, []], ['efectos', 0, 26, ['mirror', 'split', 'prism', 'filter', 'portal', 'bell', 'gate', 'mote', 'goal', 'turn', 'slide', 'win']]]) {
  const r = await p.evaluate(async ([w, s, E]) => {
    const c = new OfflineAudioContext(2, 44100 * s, 44100); const a = new window.AE(c); a.world = w; if (E.length) a.vol.music = 0; a.start(); if (!E.length) { a.layer = 0.6; a.schedule(s); }
    const now = { t: 0 }; if (E.length) { const fake = new Proxy(c, { get: (o, k) => (k === 'currentTime' ? now.t : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) }); a.ctx = fake; E.forEach((e, i) => { now.t = 2.6 + i * 1.7; if (e === 'turn') a.turn(); else if (e === 'slide') a.slide(); else if (e === 'win') a.win(3); else a.hit(e, i % 5); }); }
    const buf = await c.startRendering(); const L = buf.getChannelData(0); const R = buf.getChannelData(1); const seg = []; const W = 44100 * (E.length ? 1.7 : 5); for (let k = E.length ? 2.6 * 44100 : 0; k + W <= L.length; k += W) { let q = 0; let m = 0; for (let i = k | 0; i < k + W; i++) { q += L[i] * L[i]; m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); } seg.push([+(20 * Math.log10(Math.sqrt(q / W) + 1e-9)).toFixed(1), +m.toFixed(3)]); }
    let bad = 0; let jump = 0; for (let i = 1; i < L.length; i++) { if (!Number.isFinite(L[i])) bad++; jump = Math.max(jump, Math.abs(L[i] - L[i - 1])); } const pcm = new Int16Array(L.length * 2); for (let i = 0; i < L.length; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
    let bin = ''; const u = new Uint8Array(pcm.buffer); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768)); return { seg, bad, jump: +jump.toFixed(3), wav: btoa(bin) };
  }, [world, secs, ev]);
  console.log(name, 'NaN', r.bad, 'salto máx', r.jump); console.log('  [RMS dB, pico]', r.seg.map((x, i) => (ev[i] ? ev[i] + ' ' : '') + x.join('/')).join('  '));
  if (out) { fs.mkdirSync(out, { recursive: true }); const d = Buffer.from(r.wav, 'base64'); const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); fs.writeFileSync(`${out}/${name}.wav`, Buffer.concat([h, d])); }
}
await b.close();
