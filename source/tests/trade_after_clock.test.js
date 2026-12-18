'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../tools/builder/engine.js');
const { tradeAfterClock, closeTwins } = require('../tools/builder/bank/separate');

// Dennis, 2026-12-18: "replace 1 of the look alikes touching in many different ways not on route to the clock".
// Flat boards: every tile is free; tiles 8 apart do not touch, tiles 2 apart do. The clock is tile 2 (twin 3).
const board = (xs, faces, solution = xs.map((_, i) => i)) =>
  ({ tiles: xs.map(x => [x, 0, 0]), faces, down: [], obst: { keys: [] }, clock: { i: 2, n: 6 }, solution });
const plays = design => E.replay(design, design.solution, { strict: false }).ok;

// picture 1 four times: pair 0+1 before the clock, pair 4+5 after it, and tile 1 touches tile 4
const twoPairsTogether = () => board([0, 8, 16, 24, 10, 40, 48, 56, 64, 72], [1, 1, 9, 9, 1, 1, 2, 2, 3, 3]);

test('two pairs of one picture lying together: the pair taken after the clock trades its picture with another pair after the clock', () => {
  const design = twoPairsTogether();
  assert.equal(closeTwins(design).count, 1);
  const result = tradeAfterClock(design);
  assert.equal(result.after.count, 0);
  assert.deepEqual(result.design.faces.slice(0, 4), [1, 1, 9, 9], 'the pictures on the way to the clock stay');
  assert.equal(result.design.faces[4], result.design.faces[5], 'the traded pair is still a pair');
  assert.ok(plays(result.design), 'the stored route still plays');
  assert.deepEqual(design.faces, [1, 1, 9, 9, 1, 1, 2, 2, 3, 3], 'the board handed in is not changed');
});

test('a protected tile keeps its picture; the trade is made around it', () => {
  const result = tradeAfterClock(twoPairsTogether(), { protect: [4, 5] });
  assert.equal(result.after.count, 0);
  assert.deepEqual([result.design.faces[4], result.design.faces[5]], [1, 1]);
  assert.ok(plays(result.design));
});

test('a pair touching itself comes apart by trading one tile, and the stored route still plays', () => {
  // pair 4+5 (picture 1) lies together after the clock
  const result = tradeAfterClock(board([0, 8, 16, 24, 32, 34, 48, 56], [4, 4, 9, 9, 1, 1, 2, 2]));
  assert.equal(result.before.count, 1);
  assert.equal(result.after.count, 0);
  assert.ok(plays(result.design));
});

test('a trade the caller refuses is not kept', () => {
  const design = twoPairsTogether();
  const result = tradeAfterClock(design, { validate: () => ({ ok: false, why: 'clock' }) });
  assert.deepEqual(result.design.faces, design.faces);
  assert.equal(result.after.count, 1);
});

test('when no tile after the clock can help, a tile taken before the clock may trade', () => {
  // pair 4+5 lies together after the clock and nothing else is taken after it; pair 0+1 is taken before the clock
  const result = tradeAfterClock(board([0, 8, 16, 24, 32, 34], [4, 4, 9, 9, 1, 1]));
  assert.equal(result.after.count, 0);
  assert.ok(plays(result.design));
});

test('when every trade that lowers the touching is refused, a trade that leaves it the same may open one that lowers it', () => {
  // pair 4+5 (picture 1) lies together and tile 6 (picture 2) touches both. The caller allows picture 1 only on tiles 4-7
  // and only pictures 1 and 2 on tiles 4 and 5, so the first trade can only move the touching to picture 2.
  const design = board([0, 8, 16, 24, 32, 34, 34, 60, 70, 80], [4, 4, 9, 9, 1, 1, 2, 2, 3, 3]);
  design.tiles[6] = [34, 2, 0];
  const validate = d => [4, 5].every(t => [1, 2].includes(d.faces[t])) && d.faces.every((f, t) => f !== 1 || [4, 5, 6, 7].includes(t));
  assert.equal(tradeAfterClock(design, { validate, sideways: 0 }).after.count, 1);
  const result = tradeAfterClock(design, { validate });
  assert.equal(result.after.count, 0);
  assert.ok(validate(result.design) && plays(result.design));
});
