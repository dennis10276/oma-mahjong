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

const { worthAnotherRound } = require('../tools/builder/bank/mix_night');
const lost = (result, more = {}) => ({ result, fiveMinutes: true, fresh: '30513/0', freshBites: [12], ideaHolds: true, ...more });

test('a board lost on easy pairs, the clock range or a free key gets another round when its trap is strong', () => {
  for (const result of ['easyPairs', 'clock', 'harden:freeAtStart']) assert.equal(worthAnotherRound(lost(result)), true, result);
  assert.equal(worthAnotherRound(lost('easyPairs', { ideaHolds: null })), true);   // a trap with no order to check
});

test('a finished board, a board with no deal or a weak trap gets no other round', () => {
  assert.equal(worthAnotherRound(lost('built')), false);
  assert.equal(worthAnotherRound({ result: 'noWinnableDeal' }), false);
  assert.equal(worthAnotherRound(lost('easyPairs', { freshBites: [] })), false);
  assert.equal(worthAnotherRound(lost('easyPairs', { ideaHolds: false })), false);
  assert.equal(worthAnotherRound(lost('clock', { fiveMinutes: false })), false);
});

const { behind, stock } = require('../tools/builder/bank/mix_night');
const trap = name => ({ ...donor(20000 + name.charCodeAt(0), 5, { fresh: true }), name });

test('three times in four the trap with the fewest counting boards is picked', () => {
  const traps = [trap('a'), trap('b'), trap('c')], have = { a: 5, c: 1 };
  assert.equal(behind(traps, have, () => 0).name, 'b');
  assert.equal(behind(traps, have, () => 0.74).name, 'b');
});

test('one time in four any trap is picked, so a trap that gives no boards cannot take the whole night', () => {
  const draws = [0.9, 0];
  assert.equal(behind([trap('a'), trap('b'), trap('c')], { a: 5, c: 1 }, () => draws.shift()).name, 'a');
});

test('with no boards yet every trap is as far behind as the others', () => {
  const draws = [0, 0.99];
  assert.equal(behind([trap('a'), trap('b'), trap('c')], {}, () => draws.shift()).name, 'c');
});

test('the stock counts the counting boards per trap over the night folders, and skips a folder that is not there', () => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const one = fs.mkdtempSync(path.join(os.tmpdir(), 'stock-')), two = fs.mkdtempSync(path.join(os.tmpdir(), 'stock-'));
  const lines = rows => rows.map(row => JSON.stringify(row)).join('\n') + '\n';
  fs.writeFileSync(path.join(one, 'attempts-1.jsonl'), lines([{ qualified: true, freshName: 'a' }, { qualified: false, freshName: 'a' }, { result: 'noPlace' }]));
  fs.writeFileSync(path.join(one, 'attempts-2.jsonl'), lines([{ qualified: true, freshName: 'b' }]) + '{"qualified":true,"freshNa');   // a line still being written
  fs.writeFileSync(path.join(two, 'attempts-7.jsonl'), lines([{ qualified: true, freshName: 'b' }]));
  assert.deepEqual(stock([one, two, path.join(one, 'missing')]), { a: 1, b: 2 });
});

const { hostFits } = require('../tools/builder/bank/mix_night');
const grid = (wide, high) => Array.from({ length: wide * high }, (_, i) => [(i % wide) * 2, Math.floor(i / wide) * 2, 0]);

test('a layout whose tiles come out too small on the phone is no host', () => {
  assert.equal(hostFits({ level: 1, tiles: grid(6, 8) }), true);
  assert.equal(hostFits({ level: 2, tiles: grid(12, 8) }), false);
});

test('a built board whose same pictures still touch gets another round, not one on a layout that does not fit', () => {
  assert.equal(worthAnotherRound(lost('built', { twinsApart: false, layoutOk: true })), true);
  assert.equal(worthAnotherRound(lost('built', { twinsApart: true, layoutOk: true })), false);
  assert.equal(worthAnotherRound(lost('built', { twinsApart: false, layoutOk: false })), false);
});
