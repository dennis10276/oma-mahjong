'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('packing enforces the active Joker cadence and size exceptions', () => {
  const { slotIssue } = require('../tools/builder/bank/pack_stacked_range');
  const board = (tiles, joker) => ({ tiles: Array(tiles), faces: [joker ? 101 : 0] });
  assert.equal(slotIssue(350, board(96, true)), null);
  assert.equal(slotIssue(350, board(77, true)), 'tileCount');
  assert.equal(slotIssue(400, board(96, false)), 'missingJoker');
  assert.equal(slotIssue(399, board(77, true)), 'unscheduledJoker');
  assert.equal(slotIssue(399, board(76, false)), null);
  assert.equal(slotIssue(450, board(85, true)), null);
  assert.equal(slotIssue(500, board(77, true)), null);
});
