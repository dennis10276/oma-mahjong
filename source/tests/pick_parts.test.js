'use strict';
// Dennis 2026-12-14: "really base on facts on why you take a certain piece of a certain level". A part is taken from
// the level whose players lost the most minutes on that kind of losing choice (both players, mean, missing = 0).
const test = require('node:test'), assert = require('node:assert/strict');
const { partMinutes, pickParts } = require('../tools/builder/bank/pick_parts.js');
const row = (lv, cues) => ({ lv, cues, design: { tiles: [] } });

test('minutes per part come from the losing-choice kinds of that part', () => {
  const m = partMinutes(row(1, { single: { Dennis: 4, Blind: 2 }, 'visible pair': { Blind: 2 }, thaw: { Dennis: 1 }, key: { Dennis: 2, Blind: 2 } }));
  assert.deepEqual(m, { layout: 4, ice: 0.5, keys: 2 });
});

test('each trial takes every part from a different level, the best one first', () => {
  const rows = [row(10, { single: { Dennis: 9, Blind: 9 } }), row(11, { thaw: { Dennis: 5, Blind: 5 }, single: { Dennis: 8, Blind: 8 } }),
    row(12, { key: { Dennis: 3, Blind: 3 } }), row(13, { thaw: { Dennis: 2, Blind: 2 } }), row(14, { key: { Dennis: 1, Blind: 1 } }),
    row(15, { single: { Dennis: 1, Blind: 1 } })];
  const t = pickParts(rows, 2);
  assert.deepEqual(t.map(x => [x.layout.lv, x.ice.lv, x.keys.lv]), [[10, 11, 12], [15, 13, 14]]);
  assert.equal(t[0].ice.minutes, 5);
});
