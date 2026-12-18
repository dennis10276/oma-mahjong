'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fiveMinuteMixes } = require('../tools/builder/bank/mix_together');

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
