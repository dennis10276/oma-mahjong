'use strict';
// Dennis 2026-12-14: "build something that takes the parts out of certain traps that are hard" and "use the parts in
// different layouts". A part is cut out by its relations (what lies on what, what sits beside what, which pictures
// match, the tray at that moment), not by its spots. Design: hub updates/level-builder/parts-design.md.
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../tools/builder/engine.js');
const { cut, places, fits, bites } = require('../tools/builder/bank/parts.js');
const src = require('./fixtures/part-272.json'), other = require('./fixtures/remix-307.json');
const clone = x => JSON.parse(JSON.stringify(x));
const f = src.fatal[0];

test('a part holds the wrong move, its partners, what covers them and the tray with its partners', () => {
  const p = cut(src.design, f, { level: 272 });
  const g = E.game(clone(src.design)), at = new Map(p.source.map((s, k) => [s, k]));
  assert.equal(p.level, 272);
  assert.equal(p.minutes, 3.73);
  assert.deepEqual(p.choice.map(k => p.source[k]), [66]);
  for (const j of g.nb.above[66]) if (f.before.alive[j]) assert.ok(at.has(j), 'cover ' + j);
  for (let j = 0; j < g.n; j++) if (f.before.alive[j] && g.faces[j] === g.faces[66]) assert.ok(at.has(j), 'partner ' + j);
  assert.deepEqual(p.tray.length, 2);
  for (const t of f.before.tray) for (let j = 0; j < g.n; j++) if (f.before.alive[j] && g.faces[j] === g.faces[t]) assert.ok(at.has(j), 'tray partner ' + j);
  // relations are the source board's, between part tiles only
  for (const [a, b] of p.on) assert.ok(g.nb.above[p.source[b]].includes(p.source[a]));
  assert.ok(p.source.length >= 3 && p.source.length <= 14, 'size ' + p.source.length);
});

test('a part fits back on its own spots, and every place in another layout keeps its relations', () => {
  const p = cut(src.design, f, { level: 272 });
  assert.equal(fits(src.design.tiles, p, p.source), true);
  const there = places(other.design.tiles, p, 200), g = E.game({ ...clone(other.design) });
  assert.ok(there.length > 0, 'no place in 307');
  for (const m of there.slice(0, 20)) {
    for (let a = 0; a < m.length; a++) for (let b = 0; b < m.length; b++) {
      const on = p.on.some(([x, y]) => x === a && y === b);
      assert.equal(g.nb.above[m[b]].includes(m[a]), on, `on ${a} ${b}`);
    }
  }
});

test('the hardest 272 choice bites on 272: open on the way, it loses while the board can still be won', () => {
  const p = cut(src.design, f, { level: 272 });
  const r = bites(src.design, p.source, p.choice);
  assert.equal(r.bites, true);
});

// Dennis 2026-12-14 on parts trial 376: "WE want a part of the clock to be visible with buried clocks ... I want to see
// a little corner." In 28 of the 30 hardest live levels part of the clock shows.
test('seen counts the quarters of a tile no higher tile covers', () => {
  const { seen } = require('../tools/builder/bank/parts.js');
  const tiles = [[0, 0, 0], [1, 1, 1], [0, 0, 1], [4, 0, 0]];
  assert.equal(seen(tiles, 0), 0);
  assert.equal(seen(tiles, 1), 4);
  assert.equal(seen(tiles.slice(0, 2), 0), 3);
  assert.equal(seen(tiles, 3), 4);
});

// Dennis 2026-12-14 on parts trial 381: "Having the same 2 tiles in the tray the whole way to the trap is not very hard.
// Switching those a lot is what makes it hard". On the solver route 381 kept a second picture waiting 70% of the way;
// the 17 hardest live levels never reach 60%.
test('stays gives the longest and second-longest tray waits as shares of the route to the clock', () => {
  const { stays } = require('../tools/builder/bank/parts.js');
  const d = require('./fixtures/remix-307.json').design;
  const r = stays(d);
  assert.ok(r.k > 0);
  assert.ok(r.s1 >= r.s2 && r.s2 >= 0 && r.s1 <= 1);
});

// Dennis 2026-12-14 on 383/384: "the pairs at the start seem too easy and close to eachother... Make them harder to get
// to or to see." On the solver route ~55% of their picks found the partner already free (379, rated right: 31%; hardest
// live levels: median 38%), and 2-3 pairs were free at the start (live median 1).
test('pairs counts the pairs free at the start and the share of route picks whose partner is already free', () => {
  const { pairs } = require('../tools/builder/bank/parts.js');
  const d = require('./fixtures/remix-307.json').design;
  const r = pairs(d, d.solution);
  assert.ok(Number.isInteger(r.open) && r.open >= 0);
  assert.ok(r.easy >= 0 && r.easy <= 1);
  assert.deepEqual(pairs(d, d.solution), r);
});

// design.down is a list of face-down tile indices (engine.js game(): for (const i of d.down) down[i] = 1)
test('a part carries the face-down tiles of its source level', () => {
  const p = cut(src.design, src.fatal[0], { level: 272 });
  p.source.forEach((s, k) => assert.equal(p.down[k], src.design.down.includes(s), 'tile ' + s));
});

// Dennis 2026-12-18: "We want no more then 7 moves of the same 2 tiles in the tray. More switching is better." Only on the
// way to the clock. 381 ("the same 2 tiles in the tray the whole way") holds one pair for 20 of 30 moves, 379 (4 stars) for 4.
test('stays gives the longest stretch the same two pictures wait together on the way to the clock', () => {
  const { stays } = require('../tools/builder/bank/parts.js');
  const d379 = require('./fixtures/parts-trial-379.json').design, d381 = require('./fixtures/parts-trial-381.json').design;
  assert.equal(stays(d379, d379.solution).same, 4);
  assert.equal(stays(d381, d381.solution).same, 20);
});

test('the tray switches enough when the same two tiles wait at most 7 moves and no second picture waits 60% of the way', () => {
  const { traySwitches, stays } = require('../tools/builder/bank/parts.js');
  assert.equal(traySwitches({ s2: 0.3, same: 7 }), true);
  assert.equal(traySwitches({ s2: 0.3, same: 8 }), false);
  assert.equal(traySwitches({ s2: 0.6, same: 3 }), false);
  assert.equal(traySwitches(null), false);
  const d381 = require('./fixtures/parts-trial-381.json').design;
  assert.equal(traySwitches(stays(d381, d381.solution)), false);
});
