'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const E = require('../tools/builder/engine.js');
const { wrongMoves, freshDonors } = require('../tools/builder/bank/new_traps');

const HAND = path.join(__dirname, '..', 'analysis', 'builder', 'hand');
const board = name => JSON.parse(fs.readFileSync(path.join(HAND, name + '.board.json'), 'utf8'));

test('a designed wrong move is found at a moment on the route where it is open and loses', () => {
  const { design, spec } = board('h1'), take = spec.baits[0].take;
  const [move] = wrongMoves(design, [take]);
  assert.deepEqual(move.tiles, take);
  assert.ok(move.runway >= 1);
  const game = E.game(JSON.parse(JSON.stringify(design)));
  assert.ok(E.legal(game, move.before).includes(take[0]));
  assert.equal(E.winnable(game, E.step(game, move.before, take[0]), { nodes: 200000, ms: 5000 }).result, 'lose');
  assert.equal(move.before.clockTaken, false);
});

test('a move of the winning route is not a wrong move', () => {
  const { design } = board('h1');
  assert.deepEqual(wrongMoves(design, [[design.solution[0]]]), []);
});

test('idea boards become unmeasured donors of 3 to 11 tiles, and boards without a losing wrong move are counted', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-traps-'));
  for (const name of ['h1', 'i2']) fs.copyFileSync(path.join(HAND, name + '.board.json'), path.join(dir, name + '.board.json'));
  const harmless = board('h1'); harmless.spec.baits = [{ take: [harmless.design.solution[0]] }];
  fs.writeFileSync(path.join(dir, 'z-harmless.board.json'), JSON.stringify(harmless));
  const bare = board('h1'); delete bare.spec.baits;
  fs.writeFileSync(path.join(dir, 'z-none.board.json'), JSON.stringify(bare));
  const { donors, skipped } = freshDonors(dir);
  assert.ok(donors.length >= 1);
  for (const donor of donors) {
    assert.equal(donor.fresh, true);
    assert.deepEqual(donor.minutes, {});
    assert.ok(donor.level >= 20000);
    assert.ok(donor.part.source.length >= 3 && donor.part.source.length <= 11);
    assert.ok(donor.part.choice.length >= 1);
  }
  const ids = donors.map(donor => donor.level + '/' + donor.decision);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(donors.some(donor => donor.name === 'h1'));
  assert.equal(skipped.neverLoses, 1);
  assert.equal(skipped.noWrongMoves, 1);
});

const recipe = { name: 'under-the-ice', title: 'The tile under the ice',
  tiles: { F: { picture: 'a', ice: 1 }, R: { picture: 'b' }, S: { picture: 'c' }, S2: { picture: 'c' } },
  on: [['R', 'F'], ['F', 'S2']], side: [['S', 'F']], wrong: ['S'] };

test('a hand-written trap file becomes one unmeasured donor that names its own melters', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-parts-'));
  fs.writeFileSync(path.join(dir, 'under-the-ice.part.json'), JSON.stringify(recipe));
  const { donors } = freshDonors(dir);
  assert.equal(donors.length, 1);
  const [donor] = donors, { part } = donor;
  assert.equal(donor.fresh, true);
  assert.equal(donor.name, 'under-the-ice');
  assert.equal(donor.title, 'The tile under the ice');
  assert.ok(donor.level >= 30000);
  assert.deepEqual(part.source, [0, 1, 2, 3]);
  assert.deepEqual(part.on, [[1, 0], [0, 3]]);
  assert.deepEqual(part.side, [[2, 0]]);
  assert.deepEqual(part.choice, [2]);
  assert.deepEqual(part.labels, [0, 1, 2, 2]);
  assert.deepEqual(part.ice, [1, 0, 0, 0]);
  assert.deepEqual(part.tray, []);
  assert.equal(part.ownMelters, true);
  assert.deepEqual([part.key, part.lock, part.clock, part.down].map(list => list.some(Boolean)), [false, false, false, false]);
});

test('a trap file that names a tile it does not have is refused by name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-parts-'));
  fs.writeFileSync(path.join(dir, 'broken.part.json'), JSON.stringify({ ...recipe, wrong: ['X'] }));
  assert.throws(() => freshDonors(dir), /broken\.part\.json.*X/);
});

// Seen on the first trial boards: the ice part bit, but the winning route itself melted the ice with the "wrong" tile, after the clock.
const { ideaHolds } = require('../tools/builder/bank/new_traps');
const icePartOf = () => ({ ice: [1, 0, 0], choice: [2] });   // tile 0 frozen, tile 2 the wrong melter

test('an ice idea holds when the route opens the frozen tile before the clock without the wrong melter', () => {
  assert.equal(ideaHolds({ solution: [11, 10, 30, 12], clock: { i: 30 } }, icePartOf(), [10, 11, 12]), true);
});

test('it does not hold when the route itself uses the wrong melter first, or opens the ice only after the clock', () => {
  assert.equal(ideaHolds({ solution: [12, 11, 10, 30], clock: { i: 30 } }, icePartOf(), [10, 11, 12]), false);
  assert.equal(ideaHolds({ solution: [11, 30, 10, 12], clock: { i: 30 } }, icePartOf(), [10, 11, 12]), false);
});

test('a frozen clock counts as opened in time, and a part without ice has no ice idea to hold', () => {
  assert.equal(ideaHolds({ solution: [11, 10, 12], clock: { i: 10 } }, icePartOf(), [10, 11, 12]), true);
  assert.equal(ideaHolds({ solution: [11, 10, 12], clock: { i: 10 } }, { ice: [0, 0, 0], choice: [2] }, [10, 11, 12]), null);
});

test('a hand-written part keeps its number when other part files are added beside it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-parts-'));
  fs.writeFileSync(path.join(dir, 'under-the-ice.part.json'), JSON.stringify(recipe));
  const before = freshDonors(dir).donors[0].level;
  fs.writeFileSync(path.join(dir, 'a-first.part.json'), JSON.stringify({ ...recipe, name: 'a-first' }));
  const after = freshDonors(dir).donors;
  assert.equal(after.find(donor => donor.name === 'under-the-ice').level, before);
  assert.notEqual(after.find(donor => donor.name === 'a-first').level, before);
});

test('a trap file can name pictures that wait in the tray when the trap is met', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-parts-'));
  fs.writeFileSync(path.join(dir, 'waiting.part.json'), JSON.stringify({ ...recipe, name: 'waiting', waiting: ['c'] }));
  assert.deepEqual(freshDonors(dir).donors[0].part.tray, [2]);
  fs.writeFileSync(path.join(dir, 'waiting.part.json'), JSON.stringify({ ...recipe, name: 'waiting', waiting: ['z'] }));
  assert.throws(() => freshDonors(dir), /waiting\.part\.json.*z/);
});

// A wall of ice that only opens after the clock is part of some ideas: the file then names the tiles that must go first.
test('a trap file can name which tiles the route must take before the wrong tile and no later than the clock', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-parts-'));
  fs.writeFileSync(path.join(dir, 'first.part.json'), JSON.stringify({ ...recipe, name: 'first', first: ['R'] }));
  const { part } = freshDonors(dir).donors[0];   // tiles F, R, S, S2; F frozen; wrong S
  assert.deepEqual(part.first, [1]);
  assert.equal(ideaHolds({ solution: [11, 30, 12, 10], clock: { i: 30 } }, part, [10, 11, 12, 13]), true);    // R, clock, S; F after the clock
  assert.equal(ideaHolds({ solution: [12, 11, 30, 10], clock: { i: 30 } }, part, [10, 11, 12, 13]), false);   // S before R
});

test('a trap file with an empty list has no order to hold', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-parts-'));
  fs.writeFileSync(path.join(dir, 'first.part.json'), JSON.stringify({ ...recipe, name: 'first', first: [] }));
  assert.equal(ideaHolds({ solution: [12, 11, 30, 10], clock: { i: 30 } }, freshDonors(dir).donors[0].part, [10, 11, 12, 13]), null);
});

test('a trap file can name a tile in the row above another; without it the part has no rows', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-parts-'));
  fs.writeFileSync(path.join(dir, 'rows.part.json'), JSON.stringify({ ...recipe, name: 'rows', row: [['S', 'F']] }));
  assert.deepEqual(freshDonors(dir).donors[0].part.row, [[2, 0]]);
  fs.writeFileSync(path.join(dir, 'rows.part.json'), JSON.stringify({ ...recipe, name: 'rows' }));
  assert.equal(freshDonors(dir).donors[0].part.row, undefined);
});
