'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const subject = '../tools/builder/bank/stacked_parts_plan';

test('credits attributed minutes once and keeps two player totals', () => {
  const { sourceTotals } = require(subject);
  const a = { level: 260, decision: 2, minutes: { first: 3.85, second: 0.68 } };
  const b = { level: 267, decision: 1, minutes: { second: 3.13 } };
  assert.deepEqual(sourceTotals([a, a, b], ['first', 'second']), { first: 3.85, second: 3.81 });
});

test('ranks a mix using recorded removals for each player', () => {
  const { compositionRate, measuredTotals } = require(subject);
  const a = { level: 272, decision: 0, minutes: { first: 9, second: 2 }, removals: { first: 2, second: 4 },
    measuredMs: { first: 180000, second: 120000 } };
  const b = { level: 296, decision: 1, minutes: { first: 2, second: 3 }, removals: { first: 8, second: 1 },
    measuredMs: { first: 120000, second: 180000 } };
  assert.deepEqual(compositionRate([a, a, b], ['first', 'second']), { first: 0.5, second: 1 });
  assert.deepEqual(measuredTotals([a, a, b], ['first', 'second']), { first: 5, second: 5 });
});

test('the geometry pass chooses disjoint placements and rejects an occupied fit', () => {
  const { disjointPlacements } = require(subject);
  assert.deepEqual(disjointPlacements([[[1, 2], [4, 5]], [[2, 3]], [[5, 6], [7, 8]]]),
    [[4, 5], [2, 3], [7, 8]]);
  assert.equal(disjointPlacements([[[1, 2]], [[2, 3]]]), null);
});

test('creates reproducible recipes with higher source totals per player and preserves the reserved slots', () => {
  const { plan } = require(subject);
  const archive = Array.from({ length: 60 }, (_, i) => ({
    level: 250 + i, decision: 0, minutes: { first: i / 7 + 0.1, second: (i * 19 % 61) / 8 + 0.1 },
    part: { source: [1, 2, 3] },
  }));
  const bases = Array.from({ length: 10 }, (_, i) => ({
    trial: i + 350, design: { tiles: Array.from({ length: i < 2 ? 96 : 76 }, (_, j) => [j * (i + 2), 0, 0]) },
  }));
  const result = plan(archive, bases, ['first', 'second']);
  assert.equal(result.rows.length, 151);
  assert.deepEqual(result.rows.filter(row => row.jokerDraft).map(row => row.level), [350, 375, 400, 425, 450, 475, 500]);
  const planned = result.rows.filter(row => row.parts);
  assert.equal(planned.length, 144);
  assert.equal(new Set(planned.map(row => row.parts.map(p => p.level + '/' + p.decision).sort().join(','))).size, 144);
  assert.ok(planned.every(row => new Set(row.parts.map(p => p.level)).size === row.parts.length));
  assert.ok(planned.every(row => (row.level % 10 === 0) === (row.base === 350 || row.base === 351)));
  assert.ok(['first', 'second'].every(player => result.bands.slice(1).every((band, i) =>
    band.medians[player] > result.bands[i].medians[player])));
});

test('a five-minute source filter applies to each player and leaves shortages visible', () => {
  const { plan } = require(subject);
  const donors = [[4, 1], [1, 4], [0.2, 0.3], [0.4, 0.2]].map(([first, second], i) => ({
    level: 250 + i, decision: 0, minutes: { first, second }, part: { source: [1, 2, 3] },
  }));
  const tiles = Array.from({ length: 76 }, (_, i) => [i * 2, 0, 0]);
  const result = plan(donors, [{ trial: 379, design: { tiles } }], ['first', 'second'], { minSourceMinutes: 5 });
  const planned = result.rows.filter(row => row.parts);
  assert.ok(planned.length > 0);
  assert.ok(planned.every(row => Object.values(row.sourceMinutes).every(minutes => minutes >= 5)));
  assert.ok(result.rows.some(row => row.status === 'shortage'));
});
