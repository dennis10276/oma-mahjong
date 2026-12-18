'use strict';
// Dennis 2026-12-18: "Cant you make the lookalike not happen at all? make sure the builder places the same tiles not together"
const test = require('node:test');
const assert = require('node:assert/strict');
const { dealApart, sameTogether, closeTwins } = require('../tools/builder/bank/separate');
const { dress, mutate } = require('../tools/builder/bank/parts_build');
const tiles = require('./fixtures/remix-307.json').design.tiles;   // a real layout, 84 tiles
const rng = seed => { let s = seed >>> 0 || 1; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); };
const sorted = list => list.slice().sort((a, b) => a - b);

test('counts the pairs of the same picture that lie together', () => {
  const row = [[0, 0, 0], [2, 0, 0], [4, 0, 0], [20, 0, 0]];
  assert.equal(sameTogether(row, [1, 1, 2, 2]), 1);
  assert.equal(sameTogether(row, [1, 2, 1, 2]), 0);   // a tile lies between 0 and 2
  assert.equal(sameTogether([[0, 0, 0], [4, 0, 0]], [1, 1]), 1);   // same row, a gap of one tile, nothing between
  assert.equal(sameTogether(row, [1, 2, 2, 1]), 1);
  assert.equal(sameTogether(row, [1, 2, 3, 1]), 0);
});

test('deals pictures that lie together apart, keeps every picture count and leaves fixed tiles alone', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const r = rng(seed), faces = tiles.map((_, i) => Math.floor(i / 2) % 21);   // neighbours in the list share a picture: many together
    const fixed = new Set([0, 1, 2, 3, 10, 11]);
    assert.ok(sameTogether(tiles, faces) > 10);
    const out = dealApart(tiles, faces, fixed, r);
    assert.deepEqual(sorted(out), sorted(faces));
    for (const tile of fixed) assert.equal(out[tile], faces[tile]);
    assert.ok(sameTogether(tiles, out) <= 3, 'seed ' + seed + ': ' + sameTogether(tiles, out) + ' pairs still together');   // 0-1, 2-3 and 10-11 are fixed
  }
});

const part = { labels: [0], tray: [0], down: [false], ice: [0], key: [false], lock: [false], clock: [true] };

test('a fresh deal has no two tiles of one picture together', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const deal = dress(tiles, [{ part, slots: [40] }], rng(seed));
    assert.ok(deal, 'seed ' + seed);
    assert.equal(sameTogether(tiles, deal.faces), 0, 'seed ' + seed);
    assert.equal(closeTwins(deal).meets, true);
  }
});

test('improving a board never puts more of the same picture together', () => {
  const r = rng(3), placed = [{ part, slots: [40] }];
  let board = dress(tiles, placed, r);
  for (let step = 0; step < 200; step++) {
    const next = mutate(board, placed, r);
    assert.ok(sameTogether(tiles, next.faces) <= sameTogether(tiles, board.faces), 'step ' + step);
    board = next;
  }
});
