import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, FREE_TEST } from '../src/core/levels.js';
import { traceFree, poses } from '../src/core/free.js';
import { trace, initialState, isTurnable } from '../src/core/optics.js';

test('giro libre: la ruta perfecta de cada nivel sigue valiendo, con las tres semillas', () => {
  for (const L of [...LEVELS, FREE_TEST]) { const T = traceFree(L, poses(L, L.sol)); assert.ok(T.solved && T.motes.size === 3, `nivel ${L.id}`); assert.ok(!traceFree(L, poses(L, initialState(L))).solved, `nivel ${L.id} empieza resuelto`); }
});
test('giro libre: en las 8 posiciones de siempre ilumina los mismos lotos', () => {
  for (const L of LEVELS) assert.deepEqual([...traceFree(L, poses(L, L.sol)).goals].sort(), [...trace(L, L.sol).goals].sort(), `nivel ${L.id}`);
});
test('giro libre: el nivel de prueba no se resuelve con un solo espejo', () => {
  const L = FREE_TEST; const [m, v] = L.pieces.map((p, i) => (isTurnable(p) ? i : -1)).filter((i) => i >= 0);
  for (let a = 0; a < 8; a += 0.01) for (let s = 0; s <= 3; s += 0.5) for (const rv of [0, 2, 4, 6]) { const r = L.sol.r.slice(); r[m] = a; r[v] = rv; const st = { r, s: L.sol.s.slice() }; st.s[v] = s; const T = traceFree(L, poses(L, st)); assert.ok(!T.solved || T.used.has(v), `atajo con ${a} en ${s}`); }
});
