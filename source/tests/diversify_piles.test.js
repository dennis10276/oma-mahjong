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

test('the range selector prioritizes the 90 percent cap over a cluster of broad overlaps', () => {
  const { pickShapes } = require(modulePath);
  const row = y => [0, 2, 4, 6, 8, 10].map(x => [x, y]);
  const footprint = (...rows) => rows.flat().map(cell => cell.join(',')).join(';');
  const a = footprint(row(0), row(2), row(4));
  const b = footprint(row(0), row(2), [[0, 4], [2, 4], [4, 4], [6, 4], [8, 4]]);
  const transpose = floor => floor.split(';').map(cell => cell.split(',').reverse().join(','));
  const d = transpose(a);
  const c = d.slice(0, -2).join(';');
  const fixed = floor => ({ options: [{ floor, resemblance: 1 }] });
  const preferred = { floor: a, resemblance: 1 };
  const belowCap = { floor: d.join(';'), resemblance: 0.9 };
  assert.equal(pickShapes([fixed(b), fixed(c), fixed(c), fixed(c), { options: [preferred, belowCap] }])[4], belowCap);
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

test('the opening audit finds a free clock and a free key even on a board with a valid solution', () => {
  const { openingSpecials } = require('../tools/builder/bank/harden');
  const { canWinBefore } = require(modulePath);
  const { APPROVED_CLOCK_FLOOR } = require('../tools/builder/bank/build_stacked_parts');
  const file = path.join(path.dirname(input), 'levels-hard.silhouettes.draft.js');
  const silhouettes = vm.runInNewContext(fs.readFileSync(file, 'utf8') + ';HARD_LEVELS');
  const short = Hard.unpack(364, silhouettes.levels[364 - silhouettes.from]);
  const longer = Hard.unpack(373, silhouettes.levels[373 - silhouettes.from]);
  assert.ok(E.trace(E.game(short), short.solution).ok);
  assert.deepEqual(openingSpecials(short), { clockFree: true, freeKeys: [28] });
  assert.deepEqual(openingSpecials(longer), { clockFree: false, freeKeys: [64] });
  assert.equal(canWinBefore(short, short.tiles, APPROVED_CLOCK_FLOOR), 'win');
  assert.equal(canWinBefore(longer, longer.tiles, APPROVED_CLOCK_FLOOR), 'lose');
});

test('an appended finish pair can keep both original losing decisions and the clock on 397', () => {
  const { finishPairs } = require('../tools/builder/bank/expand_finish');
  const { prepareBoard, verifyShape, provedClock, canWinBefore } = require(modulePath);
  const file = path.join(path.dirname(input), 'levels-hard.silhouettes.draft.js');
  const silhouettes = vm.runInNewContext(fs.readFileSync(file, 'utf8') + ';HARD_LEVELS');
  const board = Hard.unpack(397, silhouettes.levels[397 - silhouettes.from]);
  const witnesses = [
    { at: 3, wrong: [75], runway: 5, afterClock: false },
    { at: 56, wrong: [47], runway: 4, afterClock: true },
  ];
  const base = E.trace(E.game(board), board.solution);
  const before = provedClock(board);
  const fit = [...finishPairs(board, 397)].find(candidate => {
    const route = E.trace(E.game(candidate), candidate.solution);
    if (!route.ok || route.clockStart !== base.clockStart) return false;
    return E.flatten(route.acts.slice(0, -2)).join() === board.solution.join() &&
      verifyShape(prepareBoard(candidate, witnesses), candidate.tiles) &&
      canWinBefore(candidate, candidate.tiles, before) === 'lose';
  });
  assert.ok(fit);
  assert.equal(fit.tiles.length, 84);
});

test('whole-shelf layouts can move a wide end to the middle while leaving its tile stack intact', () => {
  const { shelfLayouts } = require('../tools/builder/bank/shelf_layouts');
  const { floorResemblance } = require(modulePath);
  const floor = [[0, 0, 0], [2, 0, 0], [4, 0, 0], [6, 0, 0], [0, 2, 0], [2, 2, 0], [4, 2, 0], [6, 2, 0],
    [2, 4, 0], [4, 4, 0], [2, 6, 0], [4, 6, 0], [2, 8, 0], [4, 8, 0], [2, 10, 0], [4, 10, 0], [1, 0, 1]];
  const found = [...shelfLayouts(floor)].find(tiles => tiles[0][1] > 0 && tiles[0][1] < Math.max(...tiles.map(t => t[1]))
    && floorResemblance(floor, tiles) < 0.8);
  assert.ok(found);
  assert.deepEqual(found[16].map((v, i) => v - found[0][i]), [1, 0, 1]);
});

test('the catalog hourglass can carry the two existing decisions and clock challenge on 405', () => {
  const { fitOutline } = require('../tools/builder/bank/shelf_layouts');
  const { layouts } = require('../tools/builder/bank/hand');
  const { rng, outline } = require('../tools/builder/bank/remix');
  const { prepareBoard, verifyShape, provedClock, canWinBefore } = require(modulePath);
  const file = path.join(path.dirname(input), 'levels-hard.varied.draft.js');
  const varied = vm.runInNewContext(fs.readFileSync(file, 'utf8') + ';HARD_LEVELS');
  const board = Hard.unpack(405, varied.levels[405 - varied.from]);
  const witnesses = [
    { at: 11, wrong: [33], runway: 3, afterClock: false },
    { at: 10, wrong: [36], runway: 4, afterClock: false },
  ];
  const base = prepareBoard(board, witnesses);
  const template = layouts()[1006];
  const mirrored = template.tiles.map(([x, y, z]) => [-x, y, z]);
  const left = Math.min(...mirrored.map(([x]) => x));
  const candidates = [template, { tiles: mirrored.map(([x, y, z]) => [x - left, y, z]) }];
  const fit = candidates.flatMap(shape => [...fitOutline(base, shape, rng(board.level))])
    .find(tiles => verifyShape(base, tiles) && outline({ tiles }) !== outline(board));
  assert.ok(fit);
  assert.equal(outline({ tiles: fit }), outline(template));
  assert.equal(canWinBefore(board, fit, provedClock(board)), 'lose');
});
