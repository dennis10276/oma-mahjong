'use strict';
// Mix hard parts of several live levels into one board (Dennis 2026-12-14: "mix all those hard things into new more
// challenging ideas. Not based on 1 idea but on several hard small parts"). Live traps spread over the whole board,
// so a board cannot be cut into pieces; what carries over is a level's ice pattern and its lock pattern. Thaw choices
// cost players the most minutes, and the hardest levels (272 273 280 255) have 3-6 locks where most have 1.
// One level gives the layout, pictures and keys; another its ice, another its locks, laid on the same spots
// (nearest spot up to one tile away, nearest layer). Parts go on one at a time and stay only while the board stays winnable with the clock
// at most `cap` moves, at least half the layout level's recorded losing choices still lose, and the keys stay apart.
// Last, the way to the clock must need no guess; parts come off again from the last one until it does.
const E = require('../engine.js'), FAIR = require('./fairness.js');
const { stillLoses, permutePictures, rng } = require('./remix.js'), { MAX_CLOCK } = require('../clock_limit.js');

const clone = x => JSON.parse(JSON.stringify(x));
const BUDGET = { nodes: 200000, ms: 5000 }, WIN = { nodes: 400000, ms: 10000 };

function spotOf(design, [x, y, z]) {   // nearest tile up to one tile away (layouts sit on different grids), then nearest layer
  let best = -1, gap = Infinity;
  design.tiles.forEach(([a, b, c], i) => {
    const flat = (a - x) ** 2 + (b - y) ** 2, g = flat * 100 + Math.abs(c - z);
    if (flat <= 4 && g < gap) { gap = g; best = i; }
  });
  return best;
}

function parts(base, { ice, locks }) {
  const d = base.design, keys = new Set(d.obst?.keys || []), out = [], seen = new Set();
  if (ice) for (const [j, h] of Object.entries(ice.design.obst?.ice || {})) {
    const i = spotOf(d, ice.design.tiles[j]);
    if (i >= 0 && !seen.has('i' + i) && !(i in (d.obst?.ice || {}))) { seen.add('i' + i); out.push({ kind: 'ice', i, h: Math.min(3, h) }); }
  }
  if (locks && keys.size === 2) for (const j of locks.design.obst?.locks || []) {
    const i = spotOf(d, locks.design.tiles[j]);
    if (i >= 0 && !seen.has('l' + i) && !keys.has(i) && !(d.obst?.locks || []).includes(i)) { seen.add('l' + i); out.push({ kind: 'lock', i }); }
  }
  const g = E.game(clone(d));
  return out.sort((a, b) => (g.toClock[b.i] || b.i === d.clock.i) - (g.toClock[a.i] || a.i === d.clock.i));
}

function withPart(d, p) {
  const o = clone(d);
  if (p.kind === 'ice') o.obst = { ...o.obst, ice: { ...(o.obst?.ice || {}), [p.i]: p.h } };
  else o.obst = { ...o.obst, locks: [...(o.obst?.locks || []), p.i] };
  delete o.solution;
  return o;
}

function mix(base, donors, { spare = 0, cap = MAX_CLOCK, seed = 1, wallMs = 900000 } = {}) {
  const start = Date.now(), failures = {}, fail = w => { failures[w] = (failures[w] || 0) + 1; };
  const fatal = (base.fatal || []).filter(f => f.before), need = Math.ceil(fatal.length / 2);
  const first = E.clockShortest(E.game(clone(base.design)), BUDGET);
  if (!first || first.unsure) return { fail: 'clockUnproven', failures };
  let cur = clone(base.design);
  const kept = [];
  for (const p of parts(base, donors)) {
    if (Date.now() - start > wallMs) break;
    const d = withPart(cur, p), c = E.clockShortest(E.game(clone(d)), BUDGET);
    if (!c || c.unsure) { fail('clockUnproven'); continue; }
    if (c.k + spare > cap) { fail('overCap'); continue; }
    d.clock = { ...d.clock, n: c.k + spare };
    if (!FAIR.keysApart(d).ok) { fail('keysTogether'); continue; }
    const g = E.game(clone(d));
    if (E.winnable(g, E.start(g), WIN).result !== 'win') { fail('notWinnable'); continue; }
    if (fatal.filter(f => stillLoses(d, f)).length < need) { fail('trapLost'); continue; }
    cur = d; kept.push(p);
  }
  for (let tries = 0; kept.length && tries < 6; tries++) {
    if (FAIR.guessFree(cur, { ms: 30000 }).result === 'yes') break;
    fail('guess');
    kept.pop();
    cur = kept.reduce(withPart, clone(base.design));
    const c = E.clockShortest(E.game(clone(cur)), BUDGET);
    cur.clock = { ...cur.clock, n: c.k + spare };
  }
  if (!kept.length || FAIR.guessFree(cur, { ms: 30000 }).result !== 'yes') return { fail: 'noParts', failures };
  const g = E.game(clone(cur)), w = E.winnable(g, E.start(g), WIN);
  const k = cur.clock.n - spare;
  // new pictures (a pure swap of picture names) so the layout level is not recognised
  return { design: permutePictures({ ...cur, solution: E.flatten(w.path) }, rng(seed)), clock: { min: k, n: cur.clock.n },
    from: { layout: base.lv, ice: donors.ice?.lv ?? null, locks: donors.locks?.lv ?? null },
    added: { ice: kept.filter(p => p.kind === 'ice').length, locks: kept.filter(p => p.kind === 'lock').length }, failures };
}

module.exports = { mix, parts };
