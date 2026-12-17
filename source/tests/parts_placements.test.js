'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { build } = require('../tools/builder/bank/parts_build');
const { places } = require('../tools/builder/bank/parts');

test('a bounded geometry pass stops when its placement budget is exhausted', () => {
  const tiles = [[0, 0, 0], [2, 0, 0], [4, 0, 0], [6, 0, 0]];
  const part = { source: [4, 5], on: [], side: [[0, 1]] };
  assert.deepEqual(places(tiles, part, 1, 31, new Set(), 0), []);
  assert.equal(places(tiles, part, 1, 31).length, 1);
});

test('pre-fit trap parts must use separate slots in the proposed base', () => {
  const layout = { level: 350, tiles: [[0, 0, 0], [2, 0, 0], [4, 0, 0], [6, 0, 0]] };
  const part = { source: [4, 5], on: [], side: [[0, 1]] };
  assert.deepEqual(build({ layout, parts: [part, part], placements: [[0, 1], [1, 2]], wallMs: 0 }),
    { fail: 'placementMismatch' });
  assert.deepEqual(build({ layout, parts: [part], placements: [[0, 9]], wallMs: 0 }),
    { fail: 'placementMismatch' });
  assert.deepEqual(build({ layout, parts: [part], placements: [[1, 2]], wallMs: 0 }),
    { fail: 'noWinnableDeal' });
});
