'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { fill, spareFor, jokerReservation } = require('../tools/builder/bank/range.js');

const src = (lv, score, tiles = 80) => ({ lv, score, design: { tiles: Array(tiles).fill([0, 0, 0]), clock: { i: 0, n: 9 } }, fatal: [] });
const fake = calls => (source, opts) => {
  calls.push({ level: source.level, ...opts });
  return { design: { tiles: source.design.tiles, clock: { i: 0, n: 9 + opts.spare } }, outline: 'o' + source.level, clock: { min: 9, n: 9 + opts.spare }, restacked: false };
};
const ranked = () => [...Array.from({ length: 30 }, (_, i) => src(250 + i * 2 + 1, 30 - i)), src(300, 5, 96), src(310, 4, 96)];

test('every third level from 350 gets one spare clock move', () => {
  assert.deepEqual([350, 351, 352, 353, 354, 356].map(spareFor), [1, 0, 0, 1, 0, 1]);
  const rows = fill({ from: 350, to: 353, ranked: ranked(), remix: fake([]) });
  assert.deepEqual(rows.map(r => r.spare), [1, 0, 0, 1]);
});

test('levels ending in 0 come only from 96-tile traps, the others never do', () => {
  const rows = fill({ from: 350, to: 361, ranked: ranked(), remix: fake([]) });
  for (const r of rows.filter(r => r.source)) assert.equal(r.level % 10 === 0, r.tiles === 96, 'level ' + r.level);
});

test('Joker prototypes are excluded from the ordinary donor rotation', () => {
  const joker = src(999, 100);
  joker.design.faces = [101];
  const [row] = fill({ from: 351, to: 351, ranked: [joker], remix: fake([]) });
  assert.equal(row.shortage, 'no trap left');
});

test('350 through 500 reserves each multiple of 25, including both endpoints', () => {
  const rows = Array.from({ length: 151 }, (_, index) => jokerReservation(index + 350)).filter(Boolean);
  assert.deepEqual(rows.map(row => row.level), [350, 375, 400, 425, 450, 475, 500]);
  assert.deepEqual(rows.map(row => row.jokerTiles), [96, 77, 96, 77, 85, 77, 77]);
  assert.equal(jokerReservation(549), null);
});

test('a trap is used at most twice, at least 40 levels apart', () => {
  const rows = fill({ from: 350, to: 500, ranked: ranked(), remix: fake([]) });
  const by = {};
  for (const r of rows.filter(r => r.source)) (by[r.source] ??= []).push(r.level);
  for (const levels of Object.values(by)) {
    assert.ok(levels.length <= 2);
    if (levels.length === 2) assert.ok(levels[1] - levels[0] >= 40);
  }
});

test('two of the ten highest-ranked traps never sit on neighbouring levels', () => {
  const rows = fill({ from: 350, to: 380, ranked: ranked(), remix: fake([]) });
  for (let i = 1; i < rows.length; i++) assert.ok(!(rows[i].top10 && rows[i - 1].top10), 'levels ' + rows[i].level);
});

test('the remix is told to avoid the outlines of the 8 levels before', () => {
  const calls = [];
  fill({ from: 350, to: 362, ranked: ranked(), remix: fake(calls) });
  const last = calls.at(-1);
  assert.equal(last.avoid.length, 8);
});

test('a slot without a usable trap is reported as a shortage, not thrown', () => {
  const rows = fill({ from: 350, to: 352, ranked: [src(251, 9)], remix: fake([]) });
  assert.equal(rows.filter(r => r.shortage).length, 2);
  assert.equal(rows[0].shortage, 'qualified Joker draft pending');
  const [reservation] = fill({ from: 450, to: 450, ranked: [], remix: fake([]) });
  assert.equal(reservation.shortage, 'qualified Joker draft pending');
  assert.equal(reservation.jokerRequired, true);
  assert.equal(reservation.jokerDraft, 1002);
  assert.equal(reservation.tenth, true);
});

test('with a hardener, every draft is hardened and a source that cannot be hardened is skipped', () => {
  const calls = [];
  const harden = (design, opts) => {
    calls.push(opts);
    return design.tiles.length === 96 || opts.fatal === 'skip' ? { fail: 'noGain' }
      : { design: { ...design, clock: { i: 0, n: 12 + opts.spare } }, clock: { min: 12, n: 12 + opts.spare }, added: [{ tile: 3, ice: 2, clock: 12 }] };
  };
  const rows = fill({ from: 351, to: 352, ranked: ranked(), remix: fake([]), harden });
  assert.deepEqual(rows.map(r => r.clock.min), [12, 12]);
  assert.deepEqual(rows[0].hardened, [{ tile: 3, ice: 2, clock: 12 }]);
  assert.equal(calls[0].spare, 0);
  const tens = fill({ from: 360, to: 360, ranked: ranked(), remix: fake([]), harden });
  assert.equal(tens[0].shortage, 'no 96-tile trap left');
});
