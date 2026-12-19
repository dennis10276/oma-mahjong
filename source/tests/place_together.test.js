'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../tools/builder/bank/parts');
const { places, placeTogether, shortage } = require('../tools/builder/bank/place_together');

// Two stacks of two, one stack of three and two loose tiles. A tile is 2 x 2; z is the layer.
const tiles = [
  [0, 0, 0], [0, 0, 1],                 // 0 under 1
  [6, 0, 0], [6, 0, 1],                 // 2 under 3
  [12, 0, 0], [12, 0, 1], [12, 0, 2],   // 4 under 5 under 6
  [18, 0, 0], [24, 0, 0],               // 7 and 8 lie alone
];
const host = { tiles, clock: { i: 8, n: 9 }, obst: { keys: [], locks: [], ice: {} } };
const part = fields => ({ level: 1, minutes: 1, on: [], side: [], tray: [], ...fields,
  down: fields.labels.map(() => false), ice: fields.labels.map(() => 0), key: fields.key ?? fields.labels.map(() => false),
  lock: fields.labels.map(() => false), clock: fields.clock ?? fields.labels.map(() => false), source: fields.labels.map((_, i) => i) });
// tile 0 lies on tile 1; the wrong move is the top tile
const topWrong = part({ on: [[0, 1]], choice: [0], labels: [0, 1] });
const bottomWrong = part({ on: [[0, 1]], choice: [1], labels: [0, 1] });

test('finds every exact place, the same ones parts.js accepts', () => {
  // a tile lies on every tile below it that it overlaps, so 6 lies on 4 as well as on 5
  const found = places(tiles, topWrong);
  assert.deepEqual(found.map(m => m.join('>')).sort(), ['1>0', '3>2', '5>4', '6>4', '6>5']);
  assert.ok(found.every(m => P.fits(tiles, topWrong, m)));
  assert.deepEqual(P.places(tiles, topWrong, 100, 1).map(m => m.join('>')).sort(), found.map(m => m.join('>')).sort());
});

test('keeps only places where the wrong move is free at the start', () => {
  const joint = placeTogether(host, [topWrong]);
  assert.deepEqual(joint.map(j => j.slots[0].join('>')).sort(), ['1>0', '3>2', '6>4', '6>5']);   // 5 lies under 6
  assert.deepEqual(placeTogether(host, [bottomWrong]), []);
  assert.deepEqual(shortage(host, [bottomWrong]), [{ part: 0, exact: 5, wrongFree: 0, offSpecials: 0 }]);
});

test('places several parts on separate tiles', () => {
  const joint = placeTogether(host, [topWrong, topWrong, topWrong], { limit: 20 });
  assert.ok(joint.length > 0);
  for (const { slots } of joint) assert.equal(new Set(slots.flat()).size, 6);
});

test('plain part tiles stay off the host clock and keys; a part key may take a host key', () => {
  const loose = part({ choice: [0], labels: [0] });
  const guarded = { ...host, obst: { ...host.obst, keys: [7] } };
  assert.ok(placeTogether(guarded, [loose], { limit: 20 }).every(j => ![7, 8].includes(j.slots[0][0])));
  const keyPart = part({ choice: [0], labels: [0], key: [true] });
  assert.ok(placeTogether(guarded, [keyPart], { limit: 20 }).some(j => j.slots[0][0] === 7));
});

test('ranks the place first where the twin of the wrong tile lies deepest', () => {
  // wrong tile alone; its twin (same picture) under one cover tile
  const buriedTwin = part({ on: [[2, 1]], choice: [0], labels: [0, 0, 1] });
  const best = placeTogether(host, [buriedTwin], { limit: 1 })[0];
  assert.equal(best.slots[0][1], 4);   // twin on the bottom of the stack of three: two tiles above it
});

test('a part of loose tiles on a wide board is searched to a cap instead of listing every place', () => {
  const wide = { tiles: Array.from({ length: 40 }, (_, i) => [i * 6, 0, 0]), clock: { i: 0, n: 9 }, obst: { keys: [] } };
  const loose = part({ choice: [0], labels: [0, 1, 2, 3, 4, 5, 6, 7] });
  assert.equal(places(wide.tiles, loose, { limit: 50 }).length, 50);
  const joint = placeTogether(wide, [loose, loose], { limit: 4 });
  assert.equal(joint.length, 4);
  assert.ok(new Set(joint.map(j => j.slots[0][0])).size > 1, 'the capped search still spreads over the board');
});

// A row of two, and rows of three with more tiles around the frozen tile. Thick ice hides a hand-written ice idea,
// so the place where the fewest other tiles can melt the frozen tile comes first.
const iceRows = [
  [0, 0, 0], [2, 0, 0], [4, 0, 0], [2, 2, 0], [3, 0, 1],   // 0 beside 1: tiles 2, 3 and 4 melt 1 too
  [0, 10, 0], [2, 10, 0],                                 // 5 beside 6: nothing else melts 6
  [0, 20, 0], [2, 20, 0], [4, 20, 0],                     // 7 beside 8: tile 9 melts 8 too
  [30, 0, 0],
];
const iceHost = { tiles: iceRows, clock: { i: 10, n: 9 }, obst: { keys: [], locks: [], ice: {} } };
const besideIce = extra => ({ ...part({ side: [[0, 1]], choice: [0], labels: [0, 1] }), ice: [0, 1], ...extra });

test('a part that names its own melters takes the place with the fewest other melters first', () => {
  for (let seed = 1; seed <= 5; seed++) assert.deepEqual(placeTogether(iceHost, [besideIce({ ownMelters: true })], { seed })[0].slots[0], [5, 6]);
});

test('a measured part with ice has no such preference', () => {
  const first = new Set();
  for (let seed = 1; seed <= 12; seed++) first.add(placeTogether(iceHost, [besideIce({})], { seed })[0].slots[0].join('>'));
  assert.ok(first.size > 1);
});

// Dennis 2026-12-18: the roof has to go anyway and tiles underneath can never go first, so the melters that are a real
// choice are the tiles at the side and in the next row. A hand-written trap can name "a lies in the row above b".
const twoRows = [
  [0, 0, 0], [2, 0, 0], [4, 0, 0],     // 0 1 2
  [1, 2, 0], [3, 2, 0],                // 3 lies under 0 and 1 on the screen, 4 under 1 and 2
  [20, 0, 0], [22, 0, 0],              // a row with nothing below it
  [40, 0, 0],
];
const rowHost = { tiles: twoRows, clock: { i: 7, n: 9 }, obst: { keys: [], locks: [], ice: {} } };

test('a trap that names a tile in the row above is only placed where one lies there', () => {
  const rowPart = { ...part({ choice: [0], labels: [0, 1] }), row: [[0, 1]] };
  assert.deepEqual(places(twoRows, rowPart).map(m => m.join('>')).sort(), ['0>3', '1>3', '1>4', '2>4']);
});

test('a trap that names rows keeps its other tiles out of the next row', () => {
  // side by side and nothing else: with rows named, a tile of the pair may not also lie in the other's next row (never true
  // for a side pair), and a third unrelated tile may not lie in the row above or below either of them
  const strict = { ...part({ side: [[0, 1]], choice: [0], labels: [0, 1, 2] }), row: [] };
  const found = places(twoRows, strict).map(m => m.join(','));
  assert.ok(found.includes('5,6,7'));
  assert.ok(!found.includes('0,1,3'));    // 3 lies in the row below 0 and 1
});

test('a measured part does not look at rows', () => {
  const loose = part({ side: [[0, 1]], choice: [0], labels: [0, 1, 2] });
  assert.ok(places(twoRows, loose).map(m => m.join(',')).includes('0,1,3'));
});

test("a part's clock is only placed where the clock shows a corner", () => {
  // 0 lies wholly under 1; 2 lies under 3, which covers one quarter of it; 4 lies alone
  const stacks = [[0, 0, 0], [0, 0, 1], [6, 0, 0], [7, 1, 1], [12, 0, 0]];
  const board = { tiles: stacks, clock: { i: -1 }, obst: { keys: [], locks: [], ice: {} } };
  const roofed = part({ on: [[0, 1]], choice: [0], labels: [0, 1], clock: [false, true] });
  assert.deepEqual(placeTogether(board, [roofed], { limit: 20 }).map(j => j.slots[0].join('>')), ['3>2']);
  // a part without a clock takes both stacks
  const plain = part({ on: [[0, 1]], choice: [0], labels: [0, 1] });
  assert.deepEqual(placeTogether(board, [plain], { limit: 20 }).map(j => j.slots[0].join('>')).sort(), ['1>0', '3>2']);
});

test("a part's key or clock is not placed on a tile that is free at the start, unless it is frozen or is the wrong tile", () => {
  // a row of two (both free) and a row of three (the middle one is not free)
  const rows = [[0, 0, 0], [2, 0, 0], [0, 4, 0], [2, 4, 0], [4, 4, 0]];
  const board = { tiles: rows, clock: { i: -1 }, obst: { keys: [], locks: [], ice: {} } };
  const found = p => placeTogether(board, [p], { limit: 20 }).map(j => j.slots[0].join(',')).sort();
  const pair = fields => part({ side: [[0, 1]], choice: [0], labels: [0, 1], ...fields });
  assert.deepEqual(found(pair({})), ['0,1', '2,3']);
  assert.deepEqual(found(pair({ key: [false, true] })), ['2,3']);
  assert.deepEqual(found(pair({ clock: [false, true] })), ['2,3']);
  assert.deepEqual(found({ ...pair({ key: [false, true] }), ice: [0, 1] }), ['0,1', '2,3']);   // a frozen key cannot be taken at the start
  assert.deepEqual(found(pair({ key: [true, false] })), ['0,1', '2,3']);   // the wrong tile has to be free
});
