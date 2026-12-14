'use strict';
// Dennis 2026-12-14: copies of live traps are too easy; "if you make those [the free key and clock] also cost
// something to get to, the level already gets harder". Live data (94 levels): the clock's depth (fewest moves to
// take it) and ice track trap minutes most (Spearman 0.44 and 0.29); a free clock is rarer on hard levels.
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../tools/builder/engine.js');
const { harden } = require('../tools/builder/bank/harden.js');
const { stillLoses } = require('../tools/builder/bank/remix.js');
const { keysApart, guessFree } = require('../tools/builder/bank/fairness.js');
const source = require('./fixtures/remix-307.json');
const clone = x => JSON.parse(JSON.stringify(x));
const B = { nodes: 400000, ms: 20000 };
const iceOf = d => Object.values(d.obst?.ice || {}).reduce((a, b) => a + b, 0);

test('a hardened trap lies deeper, has more ice, keeps its geometry and at least half its recorded losing choices', () => {
  const k0 = E.clockShortest(E.game(clone(source.design)), B).k;
  const r = harden(source.design, { fatal: source.fatal, spare: 0 });
  assert.ok(r.design, JSON.stringify(r.failures));
  assert.ok(r.clock.min > k0, `clock depth ${r.clock.min} not above ${k0}`);
  assert.equal(r.design.clock.n, r.clock.min);
  assert.ok(r.design.clock.n <= 25);
  assert.ok(iceOf(r.design) > iceOf(source.design));
  assert.deepEqual(r.design.tiles, source.design.tiles);
  assert.deepEqual(r.design.faces, source.design.faces);
  const g = E.game(clone(r.design));
  assert.equal(E.winnable(g, E.start(g), B).result, 'win');
  assert.ok(source.fatal.filter(f => stillLoses(r.design, f)).length * 2 >= source.fatal.length);
  assert.equal(keysApart(r.design).ok, true);
  assert.equal(guessFree(r.design).result, 'yes');
});

test('hardening never takes the clock past the cap', () => {
  const k0 = E.clockShortest(E.game(clone(source.design)), B).k;
  const r = harden(source.design, { fatal: source.fatal, spare: 1, cap: k0 + 1 });
  assert.equal(r.design, undefined);
  assert.equal(r.fail, 'noGain');
});

test('with gold keys on the board, a lock on any other unlocked tile is a candidate too', () => {
  const { candidates } = require('../tools/builder/bank/harden.js');
  const d = source.design, locks = new Set([...(d.obst.locks || []), ...(d.obst.keys || [])]);
  const lockC = candidates(d).filter(c => c.lock).map(c => c.i);
  assert.ok(lockC.includes(d.clock.i) || locks.has(d.clock.i));
  assert.ok(lockC.every(i => !locks.has(i)));
  assert.equal(candidates({ ...d, obst: { ...d.obst, keys: [] } }).some(c => c.lock), false);
});

test('with noFree, a free key that ice cannot hold is moved: nothing free at the start, keys apart', () => {
  const r = harden(source.design, { fatal: source.fatal, spare: 0, noFree: true, cap: 40 });
  assert.ok(r.design, r.fail + ' ' + JSON.stringify(r.failures));
  const g = E.game(clone(r.design)), free = new Set(E.legal(g, E.start(g)).filter(a => typeof a !== 'object'));
  assert.equal(free.has(r.design.clock.i), false);
  for (const k of r.design.obst.keys) assert.equal(free.has(k), false, 'key ' + k);
  assert.equal(keysApart(r.design).ok, true);
  assert.ok(r.added.some(a => a.key !== undefined));
});

test('a keep check the caller gives must hold for every edit', () => {
  const r = harden(source.design, { fatal: source.fatal, spare: 0, keep: () => false });
  assert.equal(r.design, undefined);
  assert.ok(r.failures.kept > 0);
});

// Dennis 2026-12-14 on parts trial 377: "Face down ice tiles seem pointless?"
test('hardening never puts ice on a face-down tile', () => {
  const { candidates } = require('../tools/builder/bank/harden.js');
  const d = { ...source.design, down: source.design.tiles.map((_, i) => i).filter(i => i % 2) };
  const c = candidates(d).filter(c => c.more > 0 && !c.lock);
  assert.ok(c.length > 0 && c.every(x => !d.down.includes(x.i)));
});
