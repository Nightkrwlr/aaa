import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/core/levels.js';
import { traceFree, poses } from '../src/core/free.js';
import { isTurnable } from '../src/core/optics.js';

test('ningún rayo se desvía de su ángulo ni salta al llegar a una pieza', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let n = 0;
  for (const L of LEVELS) for (let k = 0; k < 400; k++) {
    const st = { r: L.pieces.map((p) => (isTurnable(p) ? rnd() * 8 : p.r ?? 0)), s: L.pieces.map((p) => (p.rail ? rnd() * (p.rail.length - 1) : 0)) }; const P = poses(L, st);
    for (const g of traceFree(L, P).segs) {
      const dx = g.x1 - g.x0; const dy = g.y1 - g.y0; const side = Math.abs(dx * Math.sin(g.a) - dy * Math.cos(g.a)); n++;
      assert.ok(side < 1e-9 && dx * Math.cos(g.a) + dy * Math.sin(g.a) > 0, `nivel ${L.id}: el rayo acaba a ${side.toFixed(3)} casillas de su línea (${L.pieces[g.end]?.t})`);
      if (g.end >= 0 && L.pieces[g.end].t === 'mirror') { const q = P[g.end]; assert.ok(Math.abs((g.x1 - q.x) * Math.sin(q.a) - (g.y1 - q.y) * Math.cos(q.a)) < 1e-9, 'el impacto cae sobre el cristal'); }
    }
  }
  assert.ok(n > 10000);
});
