'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const tool = '../tools/builder/bank/measure_draft_range';

test('spreads floor repeats while keeping fixed slots and swap groups intact', () => {
  const { layoutStats, spreadLayouts } = require(tool);
  const rows = Array.from({ length: 48 }, (_, index) => {
    const level = index + 350;
    return {
      level,
      floor: Array.from({ length: 14 }, (_, cell) => `${Math.floor(index / 4) * 20},${cell}`).join(';'),
      group: `${Math.floor(index / 24)}/${level % 10 === 0}`,
      fixed: index === 23,
    };
  });
  const candidate = spreadLayouts(rows, { proposals: 10000 });
  assert.ok(layoutStats(candidate).nearby < layoutStats(rows).nearby);
  assert.equal(candidate[23], rows[23]);
  assert.deepEqual(candidate.map(row => row.group), rows.map(row => row.group));
  assert.deepEqual(new Set(candidate), new Set(rows));
  assert.deepEqual(spreadLayouts(rows, { proposals: 10000 }), candidate);
});

test('uses the existing 75 percent overlap rule and remembers the prior twelve slots', () => {
  const { layoutStats } = require(tool);
  const a = '0,0;1,0;2,0;3,0';
  const b = '0,0;1,0;2,0;4,0';
  const c = '0,0;1,0;2,0';
  const rows = [a, b, c, ...Array(11).fill('9,0'), a].map((floor, index) => ({
    level: 330 + index,
    floor,
  }));
  assert.equal(layoutStats(rows.slice(0, 2)).nearby, 0);
  assert.equal(layoutStats(rows.slice(0, 3)).nearby, 1);
  assert.equal(layoutStats(rows, 14).nearby, 1);
  assert.equal(layoutStats(rows.concat({ level: 345, floor: b }), 15).nearby, 0);
});

test('replays the losing choices beyond the original four-move audit cap', () => {
  const { branchRunways } = require(tool);
  const Hard = require('../www/hard');
  const packed = path.join(__dirname, '../analysis/builder/bank/range-350-1000/levels-hard.draft.js');
  const table = vm.runInNewContext(fs.readFileSync(packed, 'utf8') + ';HARD_LEVELS');
  const board = Hard.unpack(351, table.levels[351 - table.from]);
  const branches = [{ at: 12, wrong: [11], runway: 4 }, { at: 10, wrong: [35], runway: 4 }];
  assert.deepEqual(branchRunways(board, branches), [{ depth: 6, exact: true }, { depth: 8, exact: true }]);
});
