'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('only independent delayed choices before the winning clock carry source minutes', () => {
  const { creditComposition } = require('../tools/builder/bank/build_stacked_parts');
  const donors = [
    { level: 272, decision: 0, minutes: { first: 3 } },
    { level: 305, decision: 1, minutes: { second: 2 } },
    { level: 296, decision: 3, minutes: { first: 1, second: 1 } },
  ];
  const w = (part, at, wrong, runway) => ({ part, at, wrong: [wrong], runway });
  const branches = [w(0, 0, 8, 4), w(1, 4, 9, 5), w(2, 4, 9, 4), w(2, 12, 4, 8)];
  assert.deepEqual(creditComposition(branches, donors, ['first', 'second'], 10).sourceMinutes,
    { first: 3, second: 2 });
  assert.equal(creditComposition(branches, donors, ['first', 'second'], 4), null);
});
