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

test('four independent measured parts can support both players, without credit for post-clock or overlapping choices', () => {
  const { denseEvidence } = require('../tools/builder/bank/build_stacked_parts');
  const donors = ['first', 'first', 'second', 'second'].map((player, index) => ({
    level: 272 + index, decision: 0, minutes: { [player]: 4 },
    measuredMs: { [player]: 150000 }, removals: { [player]: 10 },
  }));
  const evidence = donors.map((_, part) => ({ part, at: part + 1, wrong: [part + 4], runway: 4 }));
  const players = ['first', 'second'];
  const proved = denseEvidence(evidence, donors, players, 5);
  assert.equal(proved.parts.length, 4);
  assert.deepEqual(proved.sourceMinutes, { first: 5, second: 5 });
  assert.deepEqual(proved.sourceMinutesPerMove, { first: 0.25, second: 0.25 });
  assert.equal(denseEvidence(evidence, donors, players, 4), null);
  const overlapping = evidence.map(row => row.part === 3 ? { ...row, wrong: evidence[0].wrong } : row);
  assert.equal(denseEvidence(overlapping, donors, players, 5), null);
});
