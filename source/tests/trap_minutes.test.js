'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { rank } = require('../tools/trap-analysis/trap_minutes.js');

const design = (n = 4) => ({ tiles: Array.from({ length: n }, (_, i) => [i * 4, 0, 0]), faces: [0, 0, 1, 1].slice(0, n),
  down: [], obst: {}, clock: { i: 0, n: 3 } });
const row = (lv, minutes, losses = [], d = design(), status = 'cleared') =>
  ({ lv, status, minutes: status === 'cleared' ? minutes : null, design: d, losses });
const loss = (tiles, ms) => ({ tiles, ms, before: null });

test('levels are ordered by the geometric mean of both players\' minutes on the trap', () => {
  const out = rank({ players: { A: [row(300, 4), row(301, 9), row(302, 1)], B: [row(300, 4), row(301, 1), row(302, 16)] } });
  assert.deepEqual(out.map(r => r.lv), [300, 302, 301]);
  assert.equal(out[0].score, 4);
  assert.deepEqual(out[0].minutes, { A: 4, B: 4 });
});

test('a level only one player cleared ranks by that player and is flagged', () => {
  const out = rank({ players: { A: [row(300, 5)], B: [row(300, null, [], design(), 'incomplete')] } });
  assert.equal(out[0].score, 5);
  assert.equal(out[0].flag, 'one player');
  assert.deepEqual(out[0].minutes, { A: 5, B: null });
});

test('a level nobody cleared has no score and sorts last; zero minutes still rank', () => {
  const out = rank({ players: { A: [row(300, null, [], design(), 'uncleared'), row(301, 0)], B: [row(300, null, [], design(), 'incomplete'), row(301, 0)] } });
  assert.deepEqual(out.map(r => [r.lv, r.score]), [[301, 0], [300, null]]);
});

test('different boards for the same level are flagged and not scored', () => {
  const out = rank({ players: { A: [row(300, 5)], B: [row(300, 5, [], design(2))] } });
  assert.equal(out[0].score, null);
  assert.equal(out[0].flag, 'boards differ');
});

test('fatal tile sets are the distinct losing choices of all players, with minutes per player', () => {
  const out = rank({ players: {
    A: [row(300, 5, [loss([1], 60000), loss([1], 30000)])],
    B: [row(300, 5, [loss([3, 2], 120000)])],
  } });
  assert.deepEqual(out[0].fatal, [{ tiles: [1], minutes: { A: 1.5 } }, { tiles: [2, 3], minutes: { B: 2 } }]);
  assert.ok(out[0].design.tiles.length === 4);
});

test('each fatal tile set keeps the first position it was chosen from', () => {
  const before = { alive: [1, 1, 1, 1], tray: [], moves: 0, clockTaken: false };
  const out = rank({ players: { A: [row(300, 5, [{ tiles: [1], ms: 60000, before: null }, { tiles: [1], ms: 1000, before }])] } });
  assert.deepEqual(out[0].fatal[0].before, before);
});
test('the same tile in different tray states has separate measured decision times',()=>{
  const a={alive:[1,1,1,1],tray:[],moves:0,clockTaken:false};
  const b={alive:[1,1,1,0],tray:[3],moves:1,clockTaken:false};
  const left=row(300,4,[{tiles:[1],ms:60000,before:a}]);
  const right=row(300,4,[{tiles:[1],ms:120000,before:b}]);
  const result=rank({players:{A:[left],B:[right]}})[0];
  assert.deepEqual(result.decisions.map(d=>d.minutes),[{A:1},{B:2}]);
  right.design={...right.design,faces:[5,5,6,6]};
  assert.deepEqual(rank({players:{A:[left],B:[right]}})[0].decisions,[]);
});

test('minutes per removal excludes time without a recorded removal count', () => {
  const before = { alive: [1, 1, 1, 1], tray: [], moves: 0, clockTaken: false };
  const ranked = rank({ players: { A: [row(300, 6, [
    { tiles: [1], ms: 120000, removals: 8, before }, { tiles: [1], ms: 60000, before },
  ])] } });
  const [decision] = ranked[0].decisions;
  assert.deepEqual(decision.minutes, { A: 3 });
  assert.deepEqual(decision.measuredMs, { A: 120000 });
  assert.deepEqual(decision.minutesPerMove, { A: 0.25 });
});
