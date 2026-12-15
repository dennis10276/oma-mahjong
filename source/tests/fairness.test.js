'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { guessFree, keysApart } = require('../tools/builder/bank/fairness.js');

// Calibrated on Dennis's notes (2026-12-14): lab draft 351 needs a guess (the whale's partner hidden under the
// lollipop must turn out to be a whale); live 320 does not (tile 71 parks with a hidden partner, but the way to the
// clock never depends on what a hidden tile is).
test('draft 351 bets on what the tile under the whale and the lollipop is: a guess', () => {
  assert.equal(guessFree(require('./fixtures/draft-351-whale.json').design).result, 'no');
});

test('live 320 parks a tile whose partner is hidden, but bets on nothing: no guess', () => {
  assert.equal(guessFree(require('./fixtures/live-320.json').design).result, 'yes');
});

test('a proved hidden-picture gamble identifies exactly which two tiles were swapped', () => {
  const {firstHiddenBet}=require('../tools/builder/bank/fairness');
  const E=require('../tools/builder/engine');
  const d=require('./fixtures/draft-351-whale.json').design;
  const win=E.winnable(E.game(d),E.start(E.game(d)),{nodes:300000,ms:3000});
  assert.equal(win.result,'win');
  const bet=firstHiddenBet({...d,solution:E.flatten(win.path)});
  assert.ok(d.down.includes(bet.revealed));
  assert.ok(d.down.includes(bet.alternative));
  assert.notEqual(d.faces[bet.revealed],d.faces[bet.alternative]);
  assert.equal(firstHiddenBet({...d,down:[],solution:E.flatten(win.path)}),null);
});

test('live 341: a search that runs out of steps is no proof of a guess', () => {
  assert.equal(guessFree(require('./fixtures/live-341.json').design).result, 'yes');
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

test('a guess search that runs out of time says unknown', () => {
  assert.equal(guessFree(require('./fixtures/live-341.json').design, { ms: 1 }).result, 'unknown');
});
