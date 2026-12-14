'use strict';
// Hard parts of live traps, cut out by their relations and fitted into other layouts (Dennis 2026-12-14: "build
// something that takes the parts out of certain traps that are hard", "use the parts in different layouts").
// Design: hub updates/level-builder/parts-design.md.
//   cut(design, fatal, {level})  -> part: source tiles, the wrong move, relations, picture labels, tray, minutes
//   places(tiles, part, limit, seed) -> slot maps where the part's "lies on" and "side by side" hold exactly
//   fits(tiles, part, map)        -> whether one map keeps the part's relations
//   bites(design, partSlots, choiceSlots) -> whether the wrong move, open on the winning route, loses there
const E = require('../engine.js');
const clone = x => JSON.parse(JSON.stringify(x));
const mean2 = m => typeof m === 'number' ? m : ((m?.Dennis || 0) + (m?.Blind || 0)) / 2;

function cut(design, f, { level = null } = {}) {
  const g = E.game(clone(design)), alive = f.before.alive, S = new Set(f.tiles);
  const sameFace = face => { for (let j = 0; j < g.n; j++) if (alive[j] && g.faces[j] === face) S.add(j); };
  for (const t of f.tiles) sameFace(g.faces[t]);
  for (const t of f.before.tray) sameFace(g.faces[t]);
  const ice = design.obst?.ice || {};
  for (const i of [...S]) if (ice[i]) for (const j of g.iceNb[i] || []) if (alive[j]) S.add(j);
  const st = [...S];
  while (st.length) for (const j of g.nb.above[st.pop()]) if (alive[j] && !S.has(j)) { S.add(j); st.push(j); }
  const source = [...S].sort((a, b) => a - b), at = new Map(source.map((s, k) => [s, k]));
  const on = [], side = [];
  for (const b of source) {
    for (const a of g.nb.above[b]) if (at.has(a)) on.push([at.get(a), at.get(b)]);
    for (const a of g.nb.left[b] || []) if (at.has(a)) side.push([at.get(a), at.get(b)]);
  }
  const labelOf = new Map(), label = face => { if (!labelOf.has(face)) labelOf.set(face, labelOf.size); return labelOf.get(face); };
  const keys = new Set(design.obst?.keys || []), locks = new Set(design.obst?.locks || []);
  return {
    level, minutes: Math.round(mean2(f.minutes) * 100) / 100, source, on, side,
    choice: f.tiles.map(t => at.get(t)),
    labels: source.map(s => label(g.faces[s])), tray: f.before.tray.map(t => label(g.faces[t])),
    down: source.map(s => (design.down || []).includes(s)), ice: source.map(s => ice[s] || 0),
    key: source.map(s => keys.has(s)), lock: source.map(s => locks.has(s)), clock: source.map(s => s === design.clock.i),
  };
}

// Quarters of tile i that no higher tile covers (a tile is 2x2; Dennis wants a corner of a buried clock to show).
function seen(tiles, i) {
  const [x, y, z] = tiles[i];
  return [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].filter(([cx, cy]) =>
    !tiles.some((u, j) => j !== i && u[2] > z && cx >= u[0] && cx < u[0] + 2 && cy >= u[1] && cy < u[1] + 2)).length;
}

// Tray waits on a winnable route to the clock (the design's solution, else the solver's): the longest and second-longest
// time a picture waits in the tray, as shares of the moves to the clock. Dennis 2026-12-14 on 381: the same 2 tiles in the
// tray the whole way is not hard; switching them a lot is.
function stays(design, route) {
  const g = E.game(JSON.parse(JSON.stringify(design)));
  let s = E.start(g);
  if (!route) { const w = E.winnable(g, s, { nodes: 300000, ms: 8000 }); if (w.result !== 'win') return null; route = E.flatten(w.path); }
  const since = {}, done = [];
  for (const a of route) {
    if (s.clockTaken) break;
    const before = s.tray.map(i => g.faces[i]);
    s = E.step(g, s, a);
    if (!s) return null;
    const now = s.tray.map(i => g.faces[i]);
    for (const f of now) if (!(f in since)) since[f] = s.moves;
    for (const f of before) if (!now.includes(f)) { done.push(s.moves - since[f]); delete since[f]; }
  }
  for (const f in since) done.push(s.moves - since[f]);
  done.sort((a, b) => b - a);
  const share = x => +((x || 0) / Math.max(1, s.moves)).toFixed(2);
  return { k: s.moves, s1: share(done[0]), s2: share(done[1]) };
}

const geometry = tiles => E.game({ tiles, faces: tiles.map((_, i) => i >> 1), down: tiles.map(() => 0), clock: { i: 0, n: 99 }, obst: {} });
const rel = (g, a, b) => (g.nb.above[b].includes(a) ? 1 : 0) | ((g.nb.left[b] || []).includes(a) ? 2 : 0);

function want(part) {
  const n = part.source.length, w = Array.from({ length: n }, () => new Uint8Array(n));
  for (const [a, b] of part.on) w[a][b] |= 1;
  for (const [a, b] of part.side) w[a][b] |= 2;
  return w;
}

function fits(tiles, part, map, g = geometry(tiles), w = want(part)) {
  for (let a = 0; a < map.length; a++) for (let b = 0; b < map.length; b++)
    if (a !== b && rel(g, map[a], map[b]) !== w[a][b]) return false;
  return true;
}

function places(tiles, part, limit = 100, seed = 1) {
  const g = geometry(tiles), w = want(part), n = part.source.length, out = [];
  let s = seed >>> 0 || 1;
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const order = [...Array(n).keys()].sort((a, b) => w[b].reduce((x, y) => x + (y ? 1 : 0), 0) - w[a].reduce((x, y) => x + (y ? 1 : 0), 0));
  const slots = [...Array(tiles.length).keys()], map = new Array(n).fill(-1), used = new Set();
  let steps = 0;
  (function go(d) {
    if (out.length >= limit || ++steps > 200000) return;
    if (d === n) { out.push(map.slice()); return; }
    const k = order[d], cand = slots.slice().sort(() => r() - 0.5);
    for (const x of cand) {
      if (used.has(x)) continue;
      let ok = true;
      for (let e = 0; e < d && ok; e++) { const j = order[e]; ok = rel(g, x, map[j]) === w[k][j] && rel(g, map[j], x) === w[j][k]; }
      if (!ok) continue;
      map[k] = x; used.add(x); go(d + 1); used.delete(x); map[k] = -1;
      if (out.length >= limit) return;
    }
  })(0);
  return out;
}

function bites(design, partSlots, choiceSlots, { route = null } = {}) {
  const g = E.game(clone(design));
  let s = E.start(g);
  const path = route || design.solution || E.flatten(E.winnable(g, s, { nodes: 400000, ms: 10000 }).path || []);
  const want = choiceSlots.slice().sort((a, b) => a - b).join(',');
  for (const mv of path) {
    if (!s || s.clockTaken) break;
    const open = E.legal(g, s).find(a => (typeof a === 'object' ? a.pair.slice().sort((x, y) => x - y).join(',') : String(a)) === want);
    if (open !== undefined) {
      const next = E.step(g, s, open);
      if (!next) return { bites: true, at: s.moves, long: false };
      if (!next.clockTaken && E.winnable(g, next, { nodes: 20000, ms: 2000 }).result === 'lose')
        return { bites: true, at: s.moves, long: E.longest(g, next, 4, 300).depth >= 4 };
    }
    s = E.step(g, s, mv);
  }
  return { bites: false };
}

// pairs: how easy the pairs are on the solver route to the clock. open = pictures with both tiles free at the start;
// easy = share of route picks (a picture not yet in the tray) whose partner is already free (Dennis on 383/384).
function pairs(design, route) {
  const g = E.game(JSON.parse(JSON.stringify(design)));
  let s = E.start(g);
  if (!route) { const w = E.winnable(g, s, { nodes: 300000, ms: 8000 }); if (w.result !== 'win') return null; route = E.flatten(w.path); }
  const free = st => E.legal(g, st).filter(a => typeof a === 'number');
  const count = {};
  for (const i of free(s)) count[g.faces[i]] = (count[g.faces[i]] || 0) + 1;
  const open = Object.values(count).filter(c => c >= 2).length;
  let picks = 0, easy = 0;
  for (const a of route) {
    if (s.clockTaken) break;
    if (typeof a === 'number' && !s.tray.some(i => g.faces[i] === g.faces[a])) {
      picks++;
      if (free(s).some(j => j !== a && g.faces[j] === g.faces[a])) easy++;
    }
    s = E.step(g, s, a);
    if (!s) return null;
  }
  return { open, easy: picks ? +(easy / picks).toFixed(2) : 0 };
}

module.exports = { cut, places, fits, bites, geometry, seen, stays, pairs };
