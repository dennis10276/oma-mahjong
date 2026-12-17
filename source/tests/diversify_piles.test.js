'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const E = require('../tools/builder/engine');
const Hard = require('../www/hard');

const modulePath = '../tools/builder/bank/diversify_piles';
const input = path.join(__dirname, '../analysis/builder/bank/range-350-500/levels-hard.draft.js');
const table = vm.runInNewContext(fs.readFileSync(input, 'utf8') + ';HARD_LEVELS');
const draft = level => Hard.unpack(level, table.levels[level - table.from]);

test('floor comparison discounts translation, reflection and a half-tile offset', () => {
  const { floorResemblance } = require(modulePath);
  const floor = [[0, 0, 0], [2, 0, 0], [4, 0, 0], [6, 0, 0], [8, 0, 0], [0, 2, 0]];
  assert.equal(floorResemblance(floor, floor.map(([x, y, z]) => [20 - x, y + 3, z])), 1);
  const smallShift = floor.map((tile, i) => i === 5 ? [1, 2, 0] : tile);
  assert.ok(floorResemblance(floor, smallShift) > 0.8);
  const column = floor.map(([x, y, z]) => [y, x, z]);
  assert.ok(floorResemblance(floor, column) < 0.6);
});

test('a protected board must keep the delayed decisions in both clock phases', () => {
  const { prepareBoard, verifyShape } = require(modulePath);
  const board = draft(387);
  const witnesses = [
    { at: 6, wrong: [60], runway: 4, afterClock: false },
    { at: 60, wrong: [34], runway: 4, afterClock: true },
  ];
  const base = prepareBoard(board, witnesses);
  const result = verifyShape(base, board.tiles);
  assert.deepEqual(result.proved.map(row => row.afterClock), [false, true]);
  const step = E.trace(E.game(board), board.solution).states.findIndex(state => state.moves === 60);
  const right = E.flatten([E.trace(E.game(board), board.solution).acts[step]]);
  const impostor = prepareBoard(board, [witnesses[0], { ...witnesses[1], wrong: right }]);
  assert.equal(verifyShape(impostor, board.tiles), null);
});

test('the builder offers a visibly different outline on a real draft and keeps both decisions', () => {
  const { variants } = require(modulePath);
  const board = draft(387);
  const witnesses = [
    { at: 6, wrong: [60], runway: 4, afterClock: false },
    { at: 60, wrong: [34], runway: 4, afterClock: true },
  ];
  const option = variants(board, witnesses).find(candidate => candidate.resemblance < 0.85);
  assert.ok(option, 'expected a reshaped floor with more than a small offset');
  assert.deepEqual(option.proof.proved, witnesses);
});

test('the range selector avoids repeating an available distinct floor', () => {
  const { pickShapes } = require(modulePath);
  const option = (floor, resemblance = 1) => ({ floor, resemblance });
  const a = option('0,0;2,0;4,0;6,0');
  const b = option('0,0;0,2;0,4;0,6', 0.2);
  const rows = [
    { level: 386, options: [a] },
    { level: 387, options: [a, b] },
    { level: 388, options: [a] },
  ];
  assert.deepEqual(pickShapes(rows), [a, b, a]);
});

test('a clock shortcut is rejected even when the stored route keeps its clock move', () => {
  const { provedClock, canWinBefore } = require(modulePath);
  const board = { tiles: [[0, 0, 0], [2, 0, 0], [4, 0, 0], [6, 0, 0]], faces: [1, 1, 2, 2],
    clock: { i: 1, n: 2 }, down: [], obst: {}, solution: [0, 1, 2, 3] };
  const newTiles = [[0, 2, 0], ...board.tiles.slice(1)];
  assert.equal(provedClock(board), 2);
  assert.ok(E.trace(E.game({ ...board, tiles: newTiles }), board.solution).ok);
  assert.equal(canWinBefore(board, board.tiles, 2), 'lose');
  assert.equal(canWinBefore(board, newTiles, 2), 'win');
});
