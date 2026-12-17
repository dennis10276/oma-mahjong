'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../tools/builder/engine');

test('a frozen neighbour caught in a thaw loop does not count as another way to open the ice', () => {
  const { thawSets } = require('../tools/builder/bank/ice_choices');
  const tiles = [[0, 0, 0], [0, 2, 0], [0, 4, 0], [0, 6, 0]];
  const board = { tiles, faces: [1, 1, 2, 2], down: [], obst: { ice: { 1: 1, 2: 1, 3: 1 } } };
  assert.deepEqual(thawSets(E.game(board), 1), [[0]]);
  const alternate = { ...board, obst: { ice: { 1: 1, 2: 1 } } };
  assert.deepEqual(thawSets(E.game(alternate), 1), [[0], [2]]);
});

test('a two-hit tile needs different groups of neighbours and does not count changing their order', () => {
  const { thawSets } = require('../tools/builder/bank/ice_choices');
  const tiles = [[2, 2, 0], [2, 0, 0], [2, 4, 0], [4, 2, 0]];
  const board = { tiles: tiles.slice(0, 3), faces: [1, 2, 3], down: [], obst: { ice: { 0: 2 } } };
  assert.deepEqual(thawSets(E.game(board), 0), [[1, 2]]);
  assert.deepEqual(thawSets(E.game({ ...board, tiles, faces: [1, 2, 3, 4] }), 0), [[1, 2], [2, 3]]);
  assert.deepEqual(thawSets(E.game({ ...board, tiles, faces: [1, 2, 3, 4] }), 0, { withinPile: true }), []);
});
