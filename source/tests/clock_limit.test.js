const test = require('node:test');
const assert = require('node:assert/strict');
const { retime } = require('../tools/builder/trap_mixes');

function stack(clockMove) {
  const n = Math.ceil(clockMove / 2) * 2;
  return { tiles: Array.from({length:n}, (_, i) => [0, 0, n - i - 1]),
    faces: Array.from({length:n}, (_, i) => i >> 1), down: [], gold: [],
    obst: { ice: {}, keys: [], locks: [] }, clock: {i:clockMove - 1, n:99},
    solution: Array.from({length:n}, (_, i) => i) };
}

test('retiming supports a 25-move clock and includes spare in the limit', () => {
  const timed = retime(stack(25), 0);
  assert.equal(timed.ok, true, timed.why);
  assert.equal(timed.design.clock.n, 25);
  assert.equal(retime(stack(25), 1).ok, false);
});
