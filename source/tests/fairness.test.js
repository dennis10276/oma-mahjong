'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { guessFree, keysApart } = require('../tools/builder/bank/fairness.js');

// K (clock, picture 3) lies under X (picture 0). X's only partner Y is face-down under Z.
// The clock in 2 forces X into the tray first: only a guess tells where X's partner is.
const board = ({ downY = true, n = 2 } = {}) => ({
  tiles: [[0, 0, 0], [0, 0, 1], [8, 0, 0], [8, 0, 1], [16, 0, 0], [24, 0, 0]],
  faces: [3, 0, 0, 1, 1, 3], down: downY ? [2] : [], obst: {}, clock: { i: 0, n },
});

test('a route that must park a tile whose every partner is hidden is a guess', () => {
  assert.equal(guessFree(board()).result, 'no');
});

test('the same route is thinking when the partner can be seen', () => {
  const r = guessFree(board({ downY: false }));
  assert.equal(r.result, 'yes');
  assert.ok(r.route.length >= 2);
});

// Keys 1 and 2 (picture 5) with lock 3; key 2 sits on key 1.
const keyed = (k2) => ({
  tiles: [[0, 0, 0], [8, 0, 0], k2, [24, 0, 0], [32, 0, 0], [40, 0, 0]],
  faces: [3, 5, 5, 3, 1, 1], down: [], obst: { keys: [1, 2], locks: [3] }, clock: { i: 0, n: 6 },
});

test('a key lying on its partner key is too easy together', () => {
  assert.equal(keysApart(keyed([8, 0, 1])).ok, false);
});

test('two keys both free at the start are too easy together', () => {
  assert.equal(keysApart(keyed([16, 0, 0])).ok, false);
});

test('keys in separate places, each under its own cover, are fine', () => {
  const d = keyed([16, 0, 0]);
  d.tiles.push([8, 0, 1], [8, 0, 2], [16, 0, 1], [16, 0, 2]);
  d.faces.push(4, 4, 6, 6);
  assert.equal(keysApart(d).ok, true);
});

test('keys that one dig frees together are too easy together', () => {
  const d = keyed([10, 0, 0]);
  d.tiles.push([9, 0, 1], [9, 0, 2]);   // one stack lies across both neighbouring keys
  d.faces.push(4, 4);
  assert.equal(keysApart(d).ok, false);
  assert.equal(keysApart(d).why, 'one dig frees both keys');
});

test('a free key and a covered key elsewhere are fine', () => {
  const d = keyed([16, 0, 0]);
  d.tiles.push([8, 0, 1], [8, 0, 2]);
  d.faces.push(4, 4);
  assert.equal(keysApart(d).ok, true);
});
