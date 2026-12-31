import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/core/levels.js';
import { trace, initialState, isTurnable, reflect } from '../src/core/optics.js';
import { traceFree, poses } from '../src/core/free.js';
import { human, shortest } from '../src/core/solver.js';

const dice = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
test('reflejar dos veces en el mismo espejo devuelve la dirección original', () => { for (let r = 0; r < 8; r++) for (let d = 0; d < 8; d++) assert.equal(reflect(reflect(d, r), r), d); });
test('hay al menos 10 niveles con id correlativo', () => { assert.ok(LEVELS.length >= 10); LEVELS.forEach((l, i) => assert.equal(l.id, i + 1)); });
for (const lv of LEVELS) {
  test(`nivel ${lv.id} · ${lv.name.es}`, () => {
    const used = new Set(); const rnd = dice(40 + lv.id);
    lv.pieces.forEach((p) => (p.rail ?? [[p.x, p.y]]).forEach(([x, y]) => { assert.ok(x >= 0 && y >= 0 && x < lv.w && y < lv.h, 'dentro del tablero'); const k = y * lv.w + x; assert.ok(!used.has(k), 'sin solapes'); used.add(k); }));
    assert.equal(lv.pieces.filter((p) => p.t === 'mote').length, 3);
    const ini = traceFree(lv, poses(lv, initialState(lv))); assert.equal(ini.solved, false, 'no empieza resuelto'); assert.equal(ini.lit, 0);
    const t = traceFree(lv, poses(lv, lv.sol)); assert.ok(t.solved, 'la ruta perfecta funciona'); assert.equal(t.motes.size, 3, 'y recoge las tres semillas');
    assert.deepEqual([...t.goals].sort(), [...trace(lv, lv.sol).goals].sort(), 'igual que en la rejilla');
    // con pulso normal: cada espejo en un punto cualquiera de la zona buena
    const H = Array.from({ length: 40 }, () => human(lv, rnd, { step: 0.2 })); assert.ok(H.filter((h) => h.won && h.motes === 3).length >= 36, 'se gana con las tres semillas sin afinar'); const zone = H.map((h) => h.narrow).sort((a, b) => a - b)[4]; assert.ok(zone >= 2, `puntería cómoda: ${zone.toFixed(1)}°`);
    // sin atajos: apuntando en diagonal no se ahorran más que un espejo (dos en el 11, donde reunir los colores admite varias formas)
    const n = lv.pieces.filter(isTurnable).length; const need = n <= 3 ? n : n - (lv.id === 11 ? 2 : 1); const q = shortest(lv, { budget: 2e4, random: 6000, rnd, below: need }); assert.ok(q.best >= need, `atajo con ${q.best} de ${n} espejos: ${JSON.stringify(q.state)}`);
  });
}
