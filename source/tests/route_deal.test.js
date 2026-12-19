'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../tools/builder/engine.js');
const { routeDeal } = require('../tools/builder/bank/route_deal');

// three rows of four tiles, and four tiles on top of the middle row
const row = (y, z) => [0, 2, 4, 6].map(x => [x, y, z]);
const tiles = [...row(0, 0), ...row(2, 0), ...row(4, 0), ...row(2, 1)];
const random = seed => { let s = seed; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); };
// part tiles: 12 and 13 on top (their twins lie outside the part), 0 and 11 are each other's twin
const fixed = new Set([12, 13, 0, 11]);
const board = (obst = {}) => ({ tiles, faces: [9, 0, 0, 1, 1, 2, 2, 3, 3, 7, 8, 9, 7, 8, 4, 4], down: [], clock: { i: 5, n: 30 },
  obst: { ice: {}, keys: [], locks: [], ...obst } });

test('the order found wins the dealt board in the real game and takes the clock at the move it says', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const out = routeDeal(board(), fixed, { r: random(seed) });
    assert.ok(out.deal, 'seed ' + seed + ': ' + out.why);
    const played = E.trace(E.game({ ...out.deal, clock: { i: 5, n: out.clockAt } }), out.deal.solution);
    assert.equal(played.ok, true, 'seed ' + seed);
    assert.equal(played.clockStart, out.clockAt);
  }
});

test('part tiles keep their pictures and every picture comes in pairs', () => {
  const before = board(), out = routeDeal(before, fixed, { r: random(7) });
  for (const tile of fixed) assert.equal(out.deal.faces[tile], before.faces[tile]);
  const count = new Map();
  for (const face of out.deal.faces) count.set(face, (count.get(face) || 0) + 1);
  assert.deepEqual([...count.values()].filter(n => n % 2), []);
});

test('a low target takes the clock as early as the pile allows', () => {
  // the clock (5) lies under 12 and 13 and between 4 and 6: both covers and one neighbour go first
  const out = routeDeal(board(), fixed, { target: 0, r: random(3) });
  assert.ok(out.clockAt <= 8, 'clock at ' + out.clockAt);
});

test('a lock on one of its own keys gives no route', () => {
  const out = routeDeal(board({ keys: [1, 2], locks: [5, 1] }), fixed, { r: random(1) });
  assert.equal(out.deal, undefined);
  assert.equal(out.why, 'never');
});
