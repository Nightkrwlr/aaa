import { defineConfig } from 'vite';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
/** escribe en sw.js la lista de ficheros y la versión de esta build */
const sw = () => ({ name: 'lp-sw', apply: 'build', closeBundle() {
  if (process.env.VITE_PROTO) return;
  const a = readdirSync('dist/assets').map((f) => `./assets/${f}`); const h = createHash('sha1'); h.update(readFileSync('dist/index.html')); a.forEach((f) => h.update(f));
  writeFileSync('dist/sw.js', readFileSync('dist/sw.js', 'utf8').replace('__V__', h.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(['./', './manifest.webmanifest', './icon.svg', ...a])));
} });
export default defineConfig({ base: './', plugins: [sw()], server: { port: 5180 }, build: { target: 'es2022', cssTarget: ['chrome107', 'safari16', 'firefox110'], chunkSizeWarningLimit: 1200, assetsInlineLimit: 0, rolldownOptions: { output: process.env.VITE_PROTO ? { codeSplitting: false } : { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] } } } } });
