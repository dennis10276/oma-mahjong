'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { withFresh } = require('../tools/builder/bank/mix_night');

const donor = (level, tiles, { keys = 0, clock = false, fresh = false } = {}) => ({ level, decision: 0, fresh,
  part: { source: Array.from({ length: tiles }, (_, i) => i), key: Array.from({ length: tiles }, (_, i) => i < keys),
    clock: Array.from({ length: tiles }, (_, i) => clock && i === 0), lock: [], ice: [] } });
const first = () => 0;
const layout = { level: 300 };

test('one new trap part joins the mix, marked by its place, and the proved minutes stay the same', () => {
  const mix = { parts: [donor(276, 7), donor(267, 4)], sourceMinutes: { Dennis: 6, Blind: 5 } };
  const out = withFresh(mix, [donor(20001, 5, { fresh: true })], layout, first);
  assert.equal(out.parts.length, 3);
  assert.equal(out.fresh, 2);
  assert.equal(out.parts[2].level, 20001);
  assert.deepEqual(out.sourceMinutes, mix.sourceMinutes);
  assert.equal(mix.parts.length, 2);
});

test('a new part never brings a second clock or a third key', () => {
  const withClock = { parts: [donor(271, 9, { clock: true }), donor(267, 4)], sourceMinutes: {} };
  assert.equal(withFresh(withClock, [donor(20001, 5, { clock: true, fresh: true })], layout, first), withClock);
  const twoKeys = { parts: [donor(305, 3, { keys: 1 }), donor(307, 4, { keys: 1 })], sourceMinutes: {} };
  assert.equal(withFresh(twoKeys, [donor(20002, 5, { keys: 1, fresh: true })], layout, first), twoKeys);
});

test('a new part is never one of the layout\'s own level or of a level the mix already holds', () => {
  const mix = { parts: [donor(276, 7), donor(20003, 4, { fresh: true })], sourceMinutes: {} };
  assert.equal(withFresh(mix, [donor(300, 5, { fresh: true }), donor(20003, 5, { fresh: true })], layout, first), mix);
});

test('a new part that would bring the mix over 30 part tiles is left out, a smaller one is taken', () => {
  const mix = { parts: [donor(276, 11), donor(296, 11)], sourceMinutes: {} };
  const out = withFresh(mix, [donor(20001, 9, { fresh: true }), donor(20002, 8, { fresh: true })], layout, first);
  assert.equal(out.parts[2].level, 20002);
});

test('with no new parts the mix comes back untouched', () => {
  const mix = { parts: [donor(276, 7)], sourceMinutes: {} };
  assert.equal(withFresh(mix, [], layout, first), mix);
});

// Trial of 2026-12-18: on 24 of 30 boards the hand-written ice part bit, but only as a buried twin.
const { newTrapCounts } = require('../tools/builder/bank/mix_night');

test('a board with a new trap counts only when the trap bites and its ice idea still holds', () => {
  assert.equal(newTrapCounts({ fresh: '30000/0', freshBites: [2, 5], ideaHolds: true }), true);
  assert.equal(newTrapCounts({ fresh: '30000/0', freshBites: [2, 5], ideaHolds: null }), true);    // a trap without ice
  assert.equal(newTrapCounts({ fresh: '30000/0', freshBites: [2, 5], ideaHolds: false }), false);
  assert.equal(newTrapCounts({ fresh: '30000/0', freshBites: [], ideaHolds: true }), false);
});

test('a board without a new trap is not held to it', () => {
  assert.equal(newTrapCounts({}), true);
});

// Night of 2026-12-19: about half the attempts of a new-trap run carried no new trap, because the mix was picked first and
// usually had its own clock and keys. A run for new traps builds around the trap.
const { mixAround } = require('../tools/builder/bank/mix_night');

test('a run for new traps picks the trap first and then a mix it fits in', () => {
  const withClock = { parts: [donor(271, 9, { clock: true })], sourceMinutes: {} }, plainMix = { parts: [donor(276, 7)], sourceMinutes: {} };
  const trap = donor(20001, 5, { clock: true, fresh: true });
  for (const pick of [0, 0.5, 0.99]) {
    const out = mixAround([withClock, plainMix], [trap], layout, () => pick);
    assert.equal(out.five, plainMix);
    assert.equal(out.trap, trap);
  }
});

test('a trap that fits no mix gives nothing', () => {
  const withClock = { parts: [donor(271, 9, { clock: true })], sourceMinutes: {} };
  assert.equal(mixAround([withClock], [donor(20001, 5, { clock: true, fresh: true })], layout, first), null);
});
