'use strict';
// Dennis 2026-12-14: "you measure my minutes on the lab right?" - read them from the lab's findings file.
const test = require('node:test'), assert = require('node:assert/strict');
const { labMinutes } = require('../tools/lab/lab_minutes.js');

test('lab minutes add up the seconds of every try per board, with verdict and note', () => {
  const findings = { ratings: {
    980351: { stars: 5, verdict: 'right', note: 'Very good one.', tries: 2, wins: 1, results: [{ r: 'stuck', s: 90 }, { r: 'win', s: 150 }] },
    980352: { stars: 0, verdict: null, note: '', tries: 0, wins: 0, starts: 0, results: [] },
  } };
  const rows = labMinutes(findings, 980000);
  assert.deepEqual(rows, [{ level: 351, minutes: 4, tries: 2, wins: 1, stars: 5, verdict: 'right', note: 'Very good one.' }]);
});
