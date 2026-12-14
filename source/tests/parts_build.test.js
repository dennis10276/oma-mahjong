'use strict';
// Parts from different live levels on one new layout (hub updates/level-builder/parts-design.md).
const test = require('node:test'), assert = require('node:assert/strict');
const { cut, fits } = require('../tools/builder/bank/parts.js');
const { build } = require('../tools/builder/bank/parts_build.js');
const src = require('./fixtures/part-272.json'), layout = require('./fixtures/remix-307.json');

test('a built board keeps every placed part, pairs every picture and names each part', () => {
  const p = cut(src.design, src.fatal[0], { level: 272 });
  const r = build({ layout: { level: 307, tiles: layout.design.tiles }, parts: [p], seed: 3, iters: 2, accept: false });
  assert.ok(r.design, r.fail);
  assert.deepEqual(r.design.tiles, layout.design.tiles);
  const count = {};
  for (const f of r.design.faces) count[f] = (count[f] || 0) + 1;
  for (const [f, c] of Object.entries(count)) assert.equal(c % 2, 0, 'picture ' + f);
  const [placed] = r.parts;
  assert.equal(placed.level, 272);
  assert.equal(placed.minutes, 3.73);
  assert.equal(fits(r.design.tiles, p, placed.slots), true);
  for (let a = 0; a < p.labels.length; a++) for (let b = 0; b < p.labels.length; b++)
    assert.equal(r.design.faces[placed.slots[a]] === r.design.faces[placed.slots[b]], p.labels[a] === p.labels[b]);
  assert.equal(typeof placed.bites, 'boolean');
  assert.equal(r.layout, 307);
});

test('the clock always shows a corner and no face-down tile has ice', () => {
  const { seen } = require('../tools/builder/bank/parts.js');
  const p = cut(src.design, src.fatal[0], { level: 272 });
  const r = build({ layout: { level: 307, tiles: layout.design.tiles }, parts: [p], seed: 5, iters: 30, accept: false });
  assert.ok(r.design, r.fail);
  assert.ok(seen(r.design.tiles, r.design.clock.i) >= 1);
  const { stays } = require('../tools/builder/bank/parts.js');
  assert.ok(stays(r.design, r.design.solution).s2 < 0.6, 'a second picture waits most of the way');
  const pr = require('../tools/builder/bank/parts.js').pairs(r.design, r.design.solution);
  assert.ok(pr.open <= 1 && pr.easy <= 0.4, 'easy pairs ' + JSON.stringify(pr));
  const n = r.design.tiles.length;
  assert.ok(r.design.down.every(i => Number.isInteger(i) && i >= 0 && i < n), 'down is a list of tile indices');
  assert.equal(new Set(r.design.down).size, r.design.down.length);
  p.down.forEach((d, k) => { if (d && !p.ice[k]) assert.ok(r.design.down.includes(r.parts[0].slots[k]), 'part face-down kept'); });
  for (const i of Object.keys(r.design.obst.ice)) assert.ok(!r.design.down.includes(+i), 'ice on face-down ' + i);
});
