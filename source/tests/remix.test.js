'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../tools/builder/engine.js');
const { remix, outline, stillLoses } = require('../tools/builder/bank/remix.js');
const source = require('./fixtures/remix-307.json');   // live level 307 and the choices that caught players

const counts = faces => faces.reduce((m, f) => (m[f] = (m[f] || 0) + 1, m), {});
const budget = { nodes: 400000, ms: 20000 };

test('a remix keeps every recorded losing choice losing, with a fresh exact clock', () => {
  const r = remix(source, { seed: 1, spare: 0 });
  assert.ok(r.design, JSON.stringify(r.failures));
  assert.equal(r.design.clock.n, r.clock.min);
  assert.ok(r.design.clock.n <= 25);
  const g = E.game(JSON.parse(JSON.stringify(r.design)));
  assert.equal(E.winnable(g, E.start(g), budget).result, 'win');
  for (const f of source.fatal) assert.equal(stillLoses({ ...r.design, clock: source.design.clock }, f), true, 'tiles ' + f.tiles);
});

test('a remix changes the pictures but keeps how many of each there are', () => {
  const r = remix(source, { seed: 2, spare: 1 });
  assert.equal(r.design.clock.n, r.clock.min + 1);
  assert.notDeepEqual(r.design.faces, source.design.faces);
  assert.deepEqual(Object.values(counts(r.design.faces)).sort(), Object.values(counts(source.design.faces)).sort());
  const map = new Map();
  source.design.faces.forEach((f, i) => {
    if (map.has(f)) assert.equal(map.get(f), r.design.faces[i]); else map.set(f, r.design.faces[i]);
  });
});

test('a remix never uses an outline it is told to avoid, and fails cleanly when none is left', () => {
  const first = remix(source, { seed: 1, spare: 0 });
  const second = remix(source, { seed: 1, spare: 0, avoid: [first.outline] });
  if (second.design) assert.notEqual(second.outline, first.outline);
  else assert.ok(second.fail);
  assert.equal(outline(first.design), first.outline);
});

test('a choice that no longer loses is detected', () => {
  const f = source.fatal[0];
  assert.equal(stillLoses(source.design, f), true);
  assert.equal(stillLoses(source.design, { ...f, tiles: [] }), false);
});

const { keysApart, guessFree } = require('../tools/builder/bank/fairness.js');

test('a remix has keys apart and a route to the clock without a guess', () => {
  const r = remix(source, { seed: 1, spare: 0 });
  assert.equal(keysApart(r.design).ok, true);
  assert.equal(guessFree(r.design).result, 'yes');
});

test('live 273 (key on key, a hidden partner on the way) gives no remix', () => {
  const r = remix(require('./fixtures/remix-273.json'), { seed: 1, spare: 0, wallMs: 120000 });
  assert.equal(r.design, undefined);
  assert.ok((r.failures.keysTogether || 0) + (r.failures.guess || 0) > 0, JSON.stringify(r.failures));
});
