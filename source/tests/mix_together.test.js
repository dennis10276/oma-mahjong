'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fiveMinuteMixes, clockTight } = require('../tools/builder/bank/mix_together');

const players = ['Dennis', 'Blind'];
const donor = (level, dennis, blind, extra = {}) => ({ level, decision: 0, measuredMs: { Dennis: dennis * 60000, Blind: blind * 60000 },
  part: { source: [0, 1, 2], clock: [false, false, Boolean(extra.clock)], key: [Boolean(extra.key), Boolean(extra.key), false] } });

test('three parts are enough when each player reaches five minutes; a fourth joins only when needed', () => {
  const donors = [donor(260, 3, 0), donor(261, 2.5, 0), donor(262, 0, 3), donor(263, 0, 2.5), donor(264, 6, 0)];
  const keys = fiveMinuteMixes(donors, players).map(mix => mix.parts.map(d => d.level).join('+'));
  assert.deepEqual(keys.sort(), ['260+261+262+263', '262+263+264']);
});

test('a mix never takes two parts of one level, two clocks or more than two keys', () => {
  const sameLevel = [donor(260, 3, 3), { ...donor(260, 3, 3), decision: 1 }, donor(261, 0.6, 0.6)];
  assert.deepEqual(fiveMinuteMixes(sameLevel, players), []);
  const clocks = [donor(260, 3, 3, { clock: true }), donor(261, 3, 3, { clock: true }), donor(262, 1, 1)];
  assert.deepEqual(fiveMinuteMixes(clocks, players), []);
  const keys = [donor(260, 3, 3, { key: true }), donor(261, 3, 3, { key: true }), donor(262, 1, 1)];
  assert.deepEqual(fiveMinuteMixes(keys, players), []);
});

test('the reported source minutes are the sum per player', () => {
  const [mix] = fiveMinuteMixes([donor(260, 2, 1), donor(261, 2, 2), donor(262, 1.5, 2.25)], players);
  assert.deepEqual(mix.sourceMinutes, { Dennis: 5.5, Blind: 5.25 });
});

// Dennis 2026-12-18: "for 350+ we want 1 spare clock move max"
test('a clock number that is the shortest way, or one move more, is kept', () => {
  assert.equal(clockTight({ clock: { n: 23 } }, { k: 23 }), true);
  assert.equal(clockTight({ clock: { n: 23 } }, { k: 22 }), true);
});

test('two spare clock moves, an unsure search or no search result are refused', () => {
  assert.equal(clockTight({ clock: { n: 23 } }, { k: 21 }), false);
  assert.equal(clockTight({ clock: { n: 23 } }, { k: 22, unsure: true }), false);
  assert.equal(clockTight({ clock: { n: 23 } }, null), false);
  assert.equal(clockTight({ clock: { n: 23 } }, { k: 24 }), false);
});

test('the tight pass keeps only a clock number that is the shortest way', () => {
  assert.equal(clockTight({ clock: { n: 23 } }, { k: 23 }, 0), true);
  assert.equal(clockTight({ clock: { n: 23 } }, { k: 22 }, 0), false);
});
