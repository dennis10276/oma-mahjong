'use strict';
// Dennis 2026-12-14: "mix all those hard things into new more challenging ideas. Not based on 1 idea but on several
// hard small parts". Live traps spread over the whole board, so a part is a level's ice or lock pattern: one level
// gives the layout and pictures, others give ice and locks, laid on the same spots.
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../tools/builder/engine.js');
const { mix } = require('../tools/builder/bank/mix.js');
const { stillLoses } = require('../tools/builder/bank/remix.js');
const { keysApart, guessFree } = require('../tools/builder/bank/fairness.js');
const base = require('./fixtures/remix-307.json'), donor = require('./fixtures/remix-273.json');
const clone = x => JSON.parse(JSON.stringify(x));
const near = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 <= 4;   // up to one tile away, any layer

test('a mix takes ice and locks from another level onto the same spots and says where each part came from', () => {
  const r = mix({ lv: 307, ...base }, { ice: { lv: 273, design: donor.design }, keys: { lv: 273, design: donor.design } });
  assert.ok(r.design, JSON.stringify(r.failures));
  assert.deepEqual(r.from, { layout: 307, ice: 273, keys: 273 });
  const iceSpots = Object.keys(donor.design.obst.ice).map(i => donor.design.tiles[i]);
  const lockSpots = donor.design.obst.locks.map(i => donor.design.tiles[i]);
  assert.ok(r.added.ice > 0 && r.added.locks > 0, JSON.stringify(r.added));
  for (const i of Object.keys(r.design.obst.ice)) if (!(i in base.design.obst.ice)) assert.ok(iceSpots.some(t => near(t, r.design.tiles[i])));
  for (const i of r.design.obst.locks) if (!base.design.obst.locks.includes(i)) assert.ok(lockSpots.some(t => near(t, r.design.tiles[i])));
  // new pictures so the layout level is not recognised, but the same tiles still pair up
  assert.notDeepEqual(r.design.faces, base.design.faces);
  const same = (f, i, j) => f[i] === f[j];
  for (let i = 0; i < 40; i++) for (let j = i + 1; j < 84; j++) assert.equal(same(r.design.faces, i, j), same(base.design.faces, i, j));
  assert.ok(r.design.clock.n <= 25);
  const g = E.game(clone(r.design));
  assert.equal(E.winnable(g, E.start(g), { nodes: 400000, ms: 20000 }).result, 'win');
  assert.ok(base.fatal.filter(f => stillLoses(r.design, f)).length * 2 >= base.fatal.length);
  assert.equal(keysApart(r.design).ok, true);
  assert.equal(guessFree(r.design).result, 'yes');
});

test('a keys part moves both keys near the key spots of the keys level and brings its locks', () => {
  const r = mix({ lv: 307, ...base }, { keys: { lv: 273, design: donor.design } });
  assert.ok(r.design, JSON.stringify(r.failures));
  assert.deepEqual(r.from, { layout: 307, ice: null, keys: 273 });
  const spots = donor.design.obst.keys.map(i => donor.design.tiles[i]);
  if (r.added.keys) for (const k of r.design.obst.keys) assert.ok(spots.some(t => near(t, r.design.tiles[k])));
});
