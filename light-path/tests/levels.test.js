import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/core/levels.js';
import { trace, initialState, reflect, cellOf } from '../src/core/optics.js';
import { solve, cost } from '../src/core/solver.js';

test('reflejar dos veces en el mismo espejo devuelve la dirección original', () => { for (let r = 0; r < 8; r++) for (let d = 0; d < 8; d++) assert.equal(reflect(reflect(d, r), r), d); });
test('hay al menos 10 niveles con id correlativo', () => { assert.ok(LEVELS.length >= 10); LEVELS.forEach((l, i) => assert.equal(l.id, i + 1)); });
for (const lv of LEVELS) {
  test(`nivel ${lv.id} · ${lv.name.es}`, () => {
    const used = new Set();
    lv.pieces.forEach((p) => (p.rail ?? [[p.x, p.y]]).forEach(([x, y]) => { assert.ok(x >= 0 && y >= 0 && x < lv.w && y < lv.h, 'dentro del tablero'); const k = y * lv.w + x; assert.ok(!used.has(k), 'sin solapes'); used.add(k); }));
    assert.equal(lv.pieces.filter((p) => p.t === 'mote').length, 3);
    const ini = trace(lv, initialState(lv)); assert.equal(ini.solved, false, 'no empieza resuelto'); assert.equal(ini.lit, 0);
    const t = trace(lv, lv.sol); assert.ok(t.solved, 'la solución guardada funciona'); assert.equal(t.motes.size, 3, 'y recoge las tres semillas');
    const res = solve(lv, { limit: 3000, budget: 3e6 }); assert.equal(res.truncated, false); assert.equal(res.solutions.filter((s) => s.motes === 3).length, 1, 'la ruta perfecta es única');
    assert.ok(cost(lv, lv.sol) >= 1);
  });
}
