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
  const since = {}, done = [], together = {};
  let same = 0;
  for (const {state,next} of routeSteps(g,route)) {
    const before = state.tray.map(i => g.faces[i]);
    s = next;
    const now = s.tray.map(i => g.faces[i]);
    for (const f of now) if (!(f in since)) since[f] = s.moves;
    for (const f of before) if (!now.includes(f)) { done.push(s.moves - since[f]); delete since[f]; }
    // every two pictures that wait together: for how many moves the same two stay
    const pairs = new Set([...new Set(now)].flatMap((a, i, list) => list.slice(i + 1).map(b => Math.min(a, b) + ':' + Math.max(a, b))));
    for (const key of Object.keys(together)) if (!pairs.has(key)) { same = Math.max(same, s.moves - together[key]); delete together[key]; }
    for (const key of pairs) if (!(key in together)) together[key] = s.moves;
  }
  for (const key in together) same = Math.max(same, s.moves - together[key]);
  if (!s.clockTaken) return null;
  for (const f in since) done.push(s.moves - since[f]);
  done.sort((a, b) => b - a);
  const share = x => +((x || 0) / Math.max(1, s.moves)).toFixed(2);
  return { k: s.moves, s1: share(done[0]), s2: share(done[1]), same };
}

// The tray must keep switching on the way to the clock. Dennis on 381 (2026-12-14): no second picture waits 60% of the way
// (the 17 hardest live levels never do). Dennis 2026-12-18: "no more then 7 moves of the same 2 tiles in the tray".
const MAX_SECOND_WAIT = 0.6, MAX_SAME_TWO = 7;
const traySwitches = waits => Boolean(waits) && waits.s2 < MAX_SECOND_WAIT && waits.same <= MAX_SAME_TWO;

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

function places(tiles, part, limit = 100, seed = 1, occupied = new Set(), maxVisits = 200000, allowed = null) {
  const g = geometry(tiles), w = want(part), n = part.source.length, out = [];
  let s = seed >>> 0 || 1;
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const slots = [...Array(tiles.length).keys()].filter(i=>!occupied.has(i)), map = new Array(n).fill(-1), used = new Set();
  const choices = part.source.map((_, i) => allowed ? slots.filter(slot => allowed(i, slot)) : slots);
  const degree = w.map(row => row.reduce((sum, relation) => sum + Number(Boolean(relation)), 0));
  const order = [...Array(n).keys()].sort((a, b) => choices[a].length - choices[b].length || degree[b] - degree[a]);
  let steps = 0;
  (function go(d) {
    if (out.length >= limit || ++steps > maxVisits) return;
    if (d === n) { out.push(map.slice()); return; }
    const k = order[d], cand = choices[k].slice().sort(() => r() - 0.5);
    for (const x of cand) {
      if (used.has(x)) continue;
      let ok = true;
      for (let e = 0; e < d && ok; e++) { const j = order[e]; ok = rel(g, x, map[j]) === w[k][j] && rel(g, map[j], x) === w[j][k]; }
      if (!ok) continue;
      map[k] = x; used.add(x); go(d + 1); used.delete(x); map[k] = -1;
      if (out.length >= limit || steps >= maxVisits) return;
    }
  })(0);
  return out;
}

function bites(design, partSlots, choiceSlots, { route = null } = {}) {
  const g = E.game(clone(design));
  let s = E.start(g);
  const path = route || design.solution || E.flatten(E.winnable(g, s, { nodes: 400000, ms: 10000 }).path || []);
  const want = choiceSlots.slice().sort((a, b) => a - b).join(',');
  for (const {state} of routeSteps(g,path)) {
    s = state;
    const open = E.legal(g, s).find(a => (typeof a === 'object' ? a.pair.slice().sort((x, y) => x - y).join(',') : String(a)) === want);
    if (open !== undefined) {
      const next = E.step(g, s, open);
      if (!next) return { bites: true, at: s.moves, long: false };
      if ((next.clockTaken || next.moves<g.clock.n) && E.winnable(g, next, { nodes: 20000, ms: 2000 }).result === 'lose')
        return { bites: true, at: s.moves, long: E.longest(g, next, 4, 300).depth >= 4 };
    }
  }
  return { bites: false };
}

// Replay a stored solution with the game's atomic peek at a full tray or deadline.
function* routeSteps(game, flat) {
  let state = E.start(game);
  for (let k = 0; k < flat.length && !state.clockTaken; k++) {
    const i = flat[k], j = flat[k+1];
    let action = i;
    const boundary = j === game.clock.i && state.moves + 1 >= game.clock.n;
    if ((state.tray.length >= E.SLOTS-1 || boundary) && !state.tray.some(t => game.faces[t] === game.faces[i])) {
      const pair = E.legal(game,state).find(a => a.pair?.includes(i) && a.pair.includes(j));
      if (pair) { action = pair; k++; }
    }
    const next = E.step(game,state,action);
    if (!next) return;
    yield {state,action,next};
    state = next;
  }
}

// An exact losing choice with play left afterwards. Keep its actual decision
// point for comparing parts on one winning route, including early-clock traps.
function decisions(design, choices, { budget = { nodes: 20000, ms: 2000 }, until = Infinity } = {}) {
  if (!E.replay(design,design.solution).ok) return [];
  const g=E.game(clone(design)), findings=[];
  for (const {state,action} of routeSteps(g,design.solution)) {
    if (Date.now() >= until) break;
    const legal=E.legal(g,state);
    for (const [part,tiles] of choices.entries()) {
      if (!tiles.length) continue;
      const take=legal.find(a => typeof a==='number' ? tiles.length===1 && a===tiles[0]
        : tiles.length===2 && tiles.every(t=>a.pair.includes(t)));
      if (take===undefined) continue;
      const next=E.step(g,state,take);
      if (!next || (!next.clockTaken && next.moves>=g.clock.n)) continue;
      if (E.winnable(g,next,budget).result!=='lose') continue;
      const runway=E.longest(g,next,4,300).depth;
      if (runway>0) findings.push({part,at:state.moves,wrong:tiles,right:action,runway,
        waiting:state.tray.length,tookClock:next.clockTaken});
    }
  }
  return findings;
}

// Candidate face swaps for an already accessible partner on the way to the
// clock. Moving it onto a blocked tile keeps the pair count in the deal intact.
function partnerSwaps(design, fixed) {
  const g=E.game(design), swaps=[];
  for (const {state,action} of routeSteps(g,design.solution || [])) {
    if (!Number.isInteger(action) || state.tray.some(t=>g.faces[t]===g.faces[action])) continue;
    const free=new Set(E.legal(g,state).filter(Number.isInteger));
    for (const twin of free) {
      if (twin===action || fixed.has(twin) || g.faces[twin]!==g.faces[action]) continue;
      for(let j=0;j<g.n;j++) if (state.alive[j] && !free.has(j) && !fixed.has(j) && g.faces[j]!==g.faces[twin]) swaps.push([twin,j]);
    }
  }
  return swaps;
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
  for (const {state,action:a,next} of routeSteps(g,route)) {
    s = state;
    if (typeof a === 'number' && !s.tray.some(i => g.faces[i] === g.faces[a])) {
      picks++;
      if (free(s).some(j => j !== a && g.faces[j] === g.faces[a])) easy++;
    }
    s = next;
  }
  if (!s.clockTaken) return null;
  return { open, picks, easyPicks:easy, easy: picks ? +(easy / picks).toFixed(2) : 0 };
}

module.exports = { partnerSwaps, decisions, routeSteps, cut, places, fits, bites, geometry, seen, stays, traySwitches, pairs };
