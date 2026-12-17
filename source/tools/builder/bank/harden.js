'use strict';
// Make a proven trap harder by adding ice, one tile at a time (Dennis 2026-12-14: "if you make those [the free key
// and clock] also cost something to get to the level already gets harder"). Live data, 94 levels: the clock's depth
// (fewest moves to take it) and ice follow trap minutes most (Spearman 0.44 and 0.29); a free clock is rarer on
// hard levels. Each step keeps the ice that buries the clock deepest, or else makes a free clock or key cost
// something. The geometry and pictures stay; at least half the recorded losing choices must still lose; the board must stay
// winnable and fair (fairness.js); clock at most `cap` moves. No sun check: Dennis takes the sun out of the game.
const E = require('../engine.js'), FAIR = require('./fairness.js');
const { stillLoses } = require('./remix.js'), { MAX_CLOCK } = require('../clock_limit.js');
const { thawSets } = require('./ice_choices');

const clone = x => JSON.parse(JSON.stringify(x));
const BUDGET = { nodes: 200000, ms: 5000 };
const MAX_ICE = 3;

// One edit: { i, more } adds ice, { i, lock } locks a tile, { key, to } moves key number `key` to tile `to`.
function edited(design, e, n) {
  const d = clone(design);
  if (e.key !== undefined) { const keys = d.obst.keys.slice(); keys[e.key] = e.to; d.obst = { ...d.obst, keys }; }
  else if (e.lock) d.obst = { ...(d.obst || {}), locks: [...(d.obst?.locks || []), e.i] };
  else d.obst = { ...(d.obst || {}), ice: { ...(d.obst?.ice || {}), [e.i]: (d.obst?.ice?.[e.i] || 0) + e.more } };
  d.clock = { ...d.clock, n };
  delete d.solution;
  return d;
}

function openingSpecials(d, g = E.game(d, { reserveCuts: false })) {
  const free = new Set(E.legal(g, E.start(g)).filter(Number.isInteger));
  return { clockFree: free.has(d.clock.i), freeKeys: [...g.keys, ...g.keys2].filter(k => free.has(k)) };
}

function freeAtStart(d) {
  const { clockFree, freeKeys } = openingSpecials(d);
  return { clock: Number(clockFree), keys: freeKeys.length };
}

// Every tile can take one or two more ice (a clock check costs ~15 ms), up to MAX_ICE; with a gold key pair on the
// board, any tile that is not a key or lock yet can take a lock (locks follow trap minutes too, Spearman 0.26).
// With moveKeys, a key may move to any tile that is not free at the start (for a free key that ice cannot hold, or
// keys that lie together).
function candidates(d, moveKeys = false) {
  const out = [], keys = d.obst?.keys || [], taken = new Set([...keys, ...(d.obst?.locks || [])]);
  const g = E.game(clone(d)), free = new Set(E.legal(g, E.start(g)).filter(a => typeof a !== 'object'));
  d.tiles.forEach((_, i) => {
    const has = d.obst?.ice?.[i] || 0;
    if (d.faces[i] === 101) return;
    // no ice on face-down tiles (Dennis 2026-12-14: "Face down ice tiles seem pointless?")
    if (!(d.down || []).includes(i)) for (let more = 1; more <= 2 && has + more <= MAX_ICE; more++) out.push({ i, more });
    if (keys.length === 2 && !taken.has(i)) out.push({ i, more: 1, lock: true });
    if (moveKeys && keys.length === 2 && !taken.has(i) && !free.has(i) && i !== d.clock.i) for (const key of [0, 1]) out.push({ key, to: i, more: 0 });
  });
  return out;
}

// noFree (Dennis 2026-12-14, on 375: "still has a free key"): no key and no clock may be free at the start.
function harden(design, { fatal = [], spare = 0, cap = MAX_CLOCK, steps = 6, noFree = false, keep = null, wallMs = 600000 } = {}) {
  const start = Date.now(), failures = {}, fail = why => { failures[why] = (failures[why] || 0) + 1; };
  const need = Math.ceil(fatal.length / 2);   // as in mix.js: a deeper clock brings new losing choices; half the old ones must stay
  const first = E.clockShortest(E.game(clone(design)), BUDGET);
  if (!first || first.unsure) return { fail: 'clockUnproven', failures };
  let cur = clone(design), k = first.k, free = freeAtStart(cur), solution = null;
  const added = [];
  for (let step = 0; step < steps; step++) {
    const scored = [], apart = FAIR.keysApart(cur).ok;
    for (const e of candidates(cur, noFree || !apart)) {
      if (Date.now() - start > wallMs) break;
      const d = edited(cur, e, cur.clock.n), game = E.game(d);
      if (e.key === undefined && !e.lock && thawSets(game, e.i).length < 2) { fail('forcedThaw'); continue; }
      const c = E.clockShortest(game, BUDGET);
      if (!c) { fail('dead'); continue; }
      if (c.unsure) { fail('clockUnproven'); continue; }
      if (c.k + spare > cap) { fail('overCap'); continue; }
      const f = freeAtStart(d), w = noFree ? 100 : 1, nowApart = FAIR.keysApart(d).ok;
      if (apart && !nowApart) { fail('keysTogether'); continue; }
      const gain = (c.k - k) * 10 + (free.clock - f.clock) * 5 * w + (free.keys - f.keys) * 3 * w + (nowApart && !apart ? 1000 : 0) - e.more;
      if (gain > 0 && c.k >= k) scored.push({ e, k: c.k, f, gain });
    }
    let took = null;
    for (const s of scored.sort((a, b) => b.gain - a.gain)) {
      const d = edited(cur, s.e, s.k + spare);
      if (fatal.filter(x => stillLoses(d, x)).length < need) { fail('trapLost'); continue; }
      if (keep && !keep(d)) { fail('kept'); continue; }
      const g = E.game(clone(d)), w = E.winnable(g, E.start(g), { nodes: 400000, ms: 10000 });
      if (w.result !== 'win') { fail('notWinnable'); continue; }
      if (FAIR.guessFree(d, { ms: 30000 }).result !== 'yes') { fail('guess'); continue; }
      took = { ...s, d, solution: E.flatten(w.path) };
      break;
    }
    if (!took) break;
    cur = took.d; k = took.k; free = took.f; solution = took.solution;
    const e = took.e;
    added.push(e.key !== undefined ? { key: e.key, to: e.to, clock: k } : e.lock ? { tile: e.i, lock: true, clock: k } : { tile: e.i, ice: cur.obst.ice[e.i], clock: k });
  }
  if (noFree && (free.clock || free.keys)) return { fail: 'freeAtStart', failures };
  if (!FAIR.keysApart(cur).ok) return { fail: 'keysTogether', failures };
  if (!added.length) return { fail: 'noGain', failures };
  return { design: { ...cur, solution }, clock: { min: k, n: k + spare }, added, failures };
}

module.exports = { harden, candidates, openingSpecials };
