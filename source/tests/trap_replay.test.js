'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const checkerPath = '../tools/trap-analysis/replay.js';
let analyze;
try {
  ({ analyze } = require(checkerPath));
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND' || !error.message.includes(checkerPath)) throw error;
}

const chips = [0, 0, 1, 1, 2, 2, 3, 3];
const row = [[0, 0, 0], [3, 0, 0], [6, 0, 0], [9, 0, 0], [12, 0, 0], [15, 0, 0], [18, 0, 0], [21, 0, 0]];
const take = (t, i, m, tr) => [t, 'state', { a: [[i, 0]], m, tr }];
const end = (t, r) => [t, 'end', { r }];
function attempt(at, events, { clock = { i: 0, n: 5 }, partial = false, down = [], lv = 300 } = {}) {
  const init = {
    key: 'L' + lv, at, partial, tiles: row,
    state: { f: chips, a: row.map(() => 1), d: row.map((_, i) => +down.includes(i)), m: 0, tr: [], ck: clock },
  };
  return { createdAt: at * 1000, chunk: { seq: 0, data: JSON.stringify({ init, events }) } };
}
function inspect(replays, opts) {
  assert.equal(typeof analyze, 'function', 'Replay checker should export analyze');
  return analyze(replays, 300, 300, opts)[0];
}

test('first winnable clock time precedes the whole-board finish and caps long event gaps', () => {
  const result = inspect({ a: attempt(1, [
    take(70000, 0, 1, [0]), take(71000, 1, 2, []), take(72000, 2, 3, [2]),
    take(73000, 3, 4, []), take(74000, 4, 5, [4]), take(75000, 5, 6, []),
    take(76000, 6, 7, [6]), take(77000, 7, 8, []), end(80000, 'win'),
  ]) });
  assert.equal(result.status, 'cleared');
  assert.equal(result.activeMs, 60000);
  assert.equal(result.unassignedMs, 60000);
  assert.equal(result.minutes, 1);
  assert.equal(result.firstWinMs, 70000);
});

test('a solver budget that cannot prove a clock arrival propagates unknown', () => {
  const result = inspect({ a: attempt(1, [take(3000, 0, 1, [0]), end(4000, 'quit')]) }, { nodes: 0 });
  assert.equal(result.status, 'unknown');
  assert.equal(result.minutes, null);
  assert.equal(result.attributedMs, 0);
});

test('a first observed clock with a missing earlier try is incomplete', () => {
  const result = inspect({ b: attempt(2, [take(3000, 0, 1, [0]), end(4000, 'quit')]) });
  assert.equal(result.status, 'incomplete');
  assert.equal(result.minutes, null);
  assert.equal(result.clearedOnTry, 2);
});

test('restoring the board ends a proven loss and a later winnable clock can clear that try', () => {
  const result = inspect({ a: attempt(1, [
    take(1000, 2, 1, [2]), take(2000, 4, 2, [2, 4]), take(3000, 6, 3, [2, 4, 6]),
    take(4000, 0, 4, [2, 4, 6, 0]), [7000, 'state', { a: [[0, 1]], m: 3, tr: [2, 4, 6] }],
    take(8000, 3, 4, [4, 6]), take(9000, 0, 5, [4, 6, 0]), end(10000, 'quit'),
  ]) });
  assert.equal(result.status, 'cleared');
  assert.equal(result.activeMs, 9000);
  assert.equal(result.attributedMs, 3000);
  assert.equal(result.unassignedMs, 6000);
  assert.deepEqual(result.losses, [{
    at: 1, move: 4, tiles: [0], ms: 3000, removals: 1,
    before: { alive: [1, 1, 0, 1, 0, 1, 0, 1], tray: [2, 4, 6], moves: 3, clockTaken: false },
  }]);
});

test('a peek pair can take the clock on its last action with three waiting tiles', () => {
  const result = inspect({ a: attempt(1, [
    take(1000, 2, 1, [2]), take(2000, 4, 2, [2, 4]), take(3000, 6, 3, [2, 4, 6]),
    [4000, 'state', { a: [[0, 0], [1, 0]], m: 5 }], end(5000, 'quit'),
  ], { clock: { i: 0, n: 4 }, down: [0] }) });
  assert.equal(result.status, 'cleared');
  assert.equal(result.activeMs, 4000);
  assert.deepEqual(result.losses, []);
});

test('a truncated earlier try with no recorded clock arrival leaves the level incomplete', () => {
  const result = inspect({
    a: attempt(1, [take(3000, 2, 1, [2]), [3400, 'truncated']]),
    b: attempt(2, [take(5000, 0, 1, [0])]),
  });
  assert.equal(result.status, 'incomplete');
  assert.equal(result.activeMs, 8400);
  assert.equal(result.minutes, null);
});

test('a proved losing clock needs a later recoverable arrival before the clock clears', () => {
  const result = inspect({ a: attempt(1, [
    take(1000, 2, 1, [2]), take(2000, 4, 2, [2, 4]), take(3000, 6, 3, [2, 4, 6]),
    take(4000, 0, 4, [2, 4, 6, 0]), end(7000, 'stuck'),
  ]) });
  assert.equal(result.status, 'uncleared');
  assert.equal(result.activeMs, 7000);
  assert.equal(result.attributedMs, 3000);
  assert.equal(result.clearedOnTry, null);
  assert.equal(result.minutes, null);
});

test('undo from an expired deadline restores the earlier move count before replaying the clock', () => {
  const result = inspect({ a: attempt(1, [
    take(1000, 2, 1, [2]), take(2000, 3, 2, []), take(3000, 4, 3, [4]),
    [7000, 'state', { a: [[4, 1]], m: 2, tr: [] }],
    take(8000, 0, 3, [0]), end(9000, 'quit'),
  ], { clock: { i: 0, n: 3 } }) });
  assert.equal(result.status, 'cleared');
  assert.equal(result.attributedMs, 4000);
  assert.equal(result.activeMs, 8000);
});

test('an attempt without an end event counts its time and does not make the level incomplete', () => {
  const result = inspect({
    a: attempt(1, [take(3000, 2, 1, [2])]),
    b: attempt(2, [
      take(70000, 0, 1, [0]), take(71000, 1, 2, []), take(72000, 2, 3, [2]),
      take(73000, 3, 4, []), take(74000, 4, 5, [4]), take(75000, 5, 6, []),
      take(76000, 6, 7, [6]), take(77000, 7, 8, []), end(80000, 'win'),
    ]),
  });
  assert.equal(result.status, 'cleared');
  assert.equal(result.missingEnds, 1);
  assert.equal(result.activeMs, 63000);
  assert.equal(result.clearedOnTry, 2);
});
