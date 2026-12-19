'use strict';
// Where several trap parts go on one host board so that they still bite together.
// Measured on 17 Dec 2026 (hub results/place-together-dec17.md), one part on a host board, 1,579 deals:
//   - the wrong tile free at the start: the part bites in 30% of deals, against 4% when a host tile covers it;
//   - a plain part tile on the host's clock or a host key: no way to the clock in 60% of deals, against 34%;
//   - the wrong tile's twins under 3 or more tiles: 79% of winnable deals bite, against 49% under 1-2.
// 19 Dec 2026: a part's clock only goes where it shows a corner; a clock under two or three roof tiles was always covered whole.
// 19 Dec 2026: a part's key or clock does not go on a tile that is free at the start, unless frozen or the wrong tile.
// A random exact place has the wrong tile free about one time in five, so three or four parts almost never
// bit on one board. placeTogether keeps only places that follow the first two rules and ranks by the third.
//   places(tiles, part, options)         -> exact places of one part, complete up to a cap (parts.js places() samples)
//   placeTogether(host, parts, options)  -> [{ slots: one slot list per part, score }], best first
//   shortage(host, parts)                -> per part how many places each rule leaves, for reports
const E = require('../engine.js');
const P = require('./parts.js');
const { rng } = require('./remix');

const TWIN_DEPTH_CAP = 3;
// A part with loose tiles has millions of exact places. Rules are applied while searching and the search stops here.
const PLACE_CAP = 4000, RESTARTS = 16;

function relations(tiles) {
  const game = P.geometry(tiles), count = tiles.length, table = new Uint8Array(count * count);
  for (let below = 0; below < count; below++) {
    for (const above of game.nb.above[below]) table[above * count + below] |= 1;
    for (const left of game.nb.left[below] || []) table[left * count + below] |= 2;
  }
  // 4: a lies in the row above b (same layer, the next row on the screen, overlapping in x). Only hand-written traps name it.
  for (let a = 0; a < count; a++) for (let b = 0; b < count; b++) {
    if (tiles[a][2] === tiles[b][2] && tiles[a][1] + 2 === tiles[b][1] && Math.abs(tiles[a][0] - tiles[b][0]) < 2) table[a * count + b] |= 4;
  }
  return { game, count, table };
}

function wanted(part) {
  const size = part.source.length, want = new Uint8Array(size * size);
  for (const [a, b] of part.on) want[a * size + b] |= 1;
  for (const [a, b] of part.side) want[a * size + b] |= 2;
  for (const [a, b] of part.row || []) want[a * size + b] |= 4;
  return want;
}

// Part tiles in an order where each next tile touches the ones already placed, so a wrong slot fails early.
function linkedOrder(size, want) {
  const linked = (a, b) => want[a * size + b] || want[b * size + a];
  const order = [];
  while (order.length < size) {
    let best = -1, bestLinks = -1;
    for (let tile = 0; tile < size; tile++) {
      if (order.includes(tile)) continue;
      const links = order.filter(other => linked(tile, other)).length * size +
        [...Array(size).keys()].filter(other => linked(tile, other)).length;
      if (links > bestLinks) { best = tile; bestLinks = links; }
    }
    order.push(best);
  }
  return order;
}

// allowed(tile, slot): a rule checked while searching. slotOrder: which slots to try first (a capped search
// would otherwise only ever see the first corner of the board).
function places(tiles, part, { limit = PLACE_CAP, geometry = relations(tiles), allowed = null, slotOrder = null } = {}) {
  const { count, table } = geometry, size = part.source.length, want = wanted(part), order = linkedOrder(size, want);
  const map = new Array(size).fill(-1), taken = new Uint8Array(count), found = [];
  const seen = part.row ? 7 : 3;   // measured parts were cut without rows, so rows are not held against them
  const slots = slotOrder ?? [...Array(count).keys()];
  (function extend(depth) {
    if (found.length >= limit) return;
    if (depth === size) { found.push(map.slice()); return; }
    const tile = order[depth];
    for (const slot of slots) {
      if (found.length >= limit) return;
      if (taken[slot] || (allowed && !allowed(tile, slot))) continue;
      let fits = true;
      for (let earlier = 0; earlier < depth && fits; earlier++) {
        const other = order[earlier], otherSlot = map[other];
        fits = (table[slot * count + otherSlot] & seen) === want[tile * size + other] &&
          (table[otherSlot * count + slot] & seen) === want[other * size + tile];
      }
      if (!fits) continue;
      map[tile] = slot; taken[slot] = 1;
      extend(depth + 1);
      taken[slot] = 0; map[tile] = -1;
    }
  })(0);
  return found;
}

function tilesAbove(game, slot) {
  const seen = new Set(), todo = [slot];
  while (todo.length) for (const above of game.nb.above[todo.pop()]) if (!seen.has(above)) { seen.add(above); todo.push(above); }
  return seen.size;
}

// The places of one part that follow the rules, each with its rank for the third rule.
function ruleset(host, part, game) {
  const free = new Set(E.legal(game, E.start(game)).filter(Number.isInteger));
  const hostKeys = new Set(host.obst?.keys || []), hostClock = host.clock?.i;
  const wrongFree = (tile, slot) => !part.choice.includes(tile) || free.has(slot);
  const offSpecials = (tile, slot) => (slot !== hostClock || part.clock[tile]) && (!hostKeys.has(slot) || part.key[tile]);
  // a clock must show a corner (parts_build.js judge drops every deal where it does not): never put a part's clock under a full cover
  const clockShows = (tile, slot) => !part.clock[tile] || P.seen(host.tiles, slot) >= 1;
  // a key or clock that can be taken at the start fails the builder (parts_build.js: harden:freeAtStart) or leaves the clock too near.
  // Night of 19 Dec 2026: 105 placed attempts had one (the wrong tile left aside), 1 board counted; 30 stopped on the clock range.
  const hidden = (tile, slot) => !(part.key[tile] || part.clock[tile]) || part.ice[tile] || part.choice.includes(tile) || !free.has(slot);
  return { wrongFree, offSpecials, clockShows, hidden };
}

// A hand-written trap names its own melters. Every other tile that can melt one of its frozen tiles on this host makes the
// ice one thicker (parts_build.js); tiles under the frozen tile can never go first and are not counted.
const otherMelters = (game, slot, slots) => game.iceNb[slot].filter(tile => !slots.includes(tile) && !game.nb.above[tile].includes(slot)).length;
// Thick ice hides the idea, so the place where a frozen tile gets the fewest other melters comes first.
const mostOtherMelters = (game, part, slots) => Math.max(0, ...slots.map((slot, tile) => part.ice[tile] ? otherMelters(game, slot, slots) : 0));

function candidates(host, part, geometry, random) {
  const { game, count } = geometry, rules = ruleset(host, part, game);
  const allowed = (tile, slot) => rules.wrongFree(tile, slot) && rules.offSpecials(tile, slot) && rules.clockShows(tile, slot) && rules.hidden(tile, slot);
  // Several short searches from different corners: one capped search would only vary the last tiles it places.
  const unique = new Map();
  for (let restart = 0; restart < RESTARTS; restart++) {
    const slotOrder = [...Array(count).keys()].map(slot => [random(), slot]).sort((a, b) => a[0] - b[0]).map(row => row[1]);
    for (const slots of places(host.tiles, part, { geometry, slotOrder, allowed, limit: PLACE_CAP / RESTARTS })) unique.set(slots.join(','), slots);
  }
  const found = [...unique.values()];
  const wrongPicture = part.labels[part.choice[0]];
  const twins = part.labels.map((label, tile) => tile).filter(tile => !part.choice.includes(tile) && part.labels[tile] === wrongPicture);
  return found.map(slots => ({ slots,
    score: (twins.length ? Math.min(TWIN_DEPTH_CAP, Math.min(...twins.map(tile => tilesAbove(game, slots[tile])))) : 0) -
      (part.ownMelters ? (TWIN_DEPTH_CAP + 1) * mostOtherMelters(game, part, slots) : 0) }));
}

// Counts stop at PLACE_CAP.
function shortage(host, parts) {
  const geometry = relations(host.tiles);
  return parts.map((part, index) => {
    const rules = ruleset(host, part, geometry.game);
    const count = allowed => places(host.tiles, part, { geometry, allowed }).length;
    return { part: index, exact: count(null), wrongFree: count(rules.wrongFree),
      offSpecials: count((tile, slot) => rules.wrongFree(tile, slot) && rules.offSpecials(tile, slot)) };
  });
}

function placeTogether(host, parts, { limit = 8, seed = 1 } = {}) {
  const geometry = relations(host.tiles), random = rng(seed);
  const lists = parts.map(part => candidates(host, part, geometry, random)
    .map(row => ({ ...row, tie: random() })).sort((a, b) => b.score - a.score || a.tie - b.tie));
  if (lists.some(list => !list.length)) return [];
  const order = parts.map((_, index) => index).sort((a, b) => lists[a].length - lists[b].length);
  const found = new Map();
  // The first round takes the best free place of every part; later rounds look further down each list.
  for (let round = 0; round < Math.max(64, limit * 8) && found.size < limit * 4; round++) {
    const taken = new Set(), slots = new Array(parts.length);
    let score = 0, complete = true;
    for (const index of order) {
      const open = lists[index].filter(row => row.slots.every(slot => !taken.has(slot))).slice(0, 1 + round % 8);
      if (!open.length) { complete = false; break; }
      const pick = open[Math.floor(random() * open.length)];
      pick.slots.forEach(slot => taken.add(slot));
      slots[index] = pick.slots;
      score += pick.score;
    }
    if (complete) found.set(slots.flat().join(','), { slots, score });
  }
  return [...found.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

module.exports = { places, placeTogether, shortage, otherMelters };
