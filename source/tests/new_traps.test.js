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
