'use strict';

const Layouts = require('../../../www/layouts');
const { parentPort, workerData } = require('node:worker_threads');

const JOKER = 101;
const maxWaiting = Layouts.SLOTS - 1;

function readBoard(design, input) {
  const coordinates = input.tiles ?? design.tiles;
  const n = design.tiles.length;
  if (!Array.isArray(coordinates) || coordinates.length !== n ||
      !coordinates.every(t => Array.isArray(t) && t.length === 3 && t.every(Number.isFinite))) throw new Error('Invalid live layout');
  const tiles = coordinates.map(([x, y, z]) => ({ x, y, z }));
  const isTile = i => Number.isInteger(i) && i >= 0 && i < n;
  const bits = a => Array.isArray(a) && a.length === n && a.every(x => x === 0 || x === 1);
  const ids = a => Array.isArray(a) && a.every(isTile) && new Set(a).size === a.length;
  const faces = input.faces ?? design.faces;
  const down = input.down ?? tiles.map((_, i) => Number((design.down || []).includes(i)));
  const clock = input.clock === undefined ? design.clock : input.clock;
  const { alive, tray, moves, peek = -1, parked = [] } = input;
  const obstacles = design.obst || {};
  const ice = input.ice ?? obstacles.ice ?? {};
  const iceNeedByTile = input.iceNeed ?? obstacles.ice ?? {};
  const locks = input.locks ?? obstacles.locks ?? [];
  const keys = input.keys ?? obstacles.keys ?? [];
  const validIce = data => Object.entries(data).every(([i, h]) => isTile(+i) && Number.isInteger(h) && h >= 0);
  if (!bits(alive) || !bits(down) || !ids(parked) || !ids(tray) || tray.some(i => alive[i]) || tray.length > Layouts.SLOTS ||
      !Array.isArray(faces) || faces.length !== n || !faces.every(f => Number.isInteger(f) && f >= 0 && f <= JOKER) ||
      !Number.isSafeInteger(moves) || moves < 0 || (peek !== -1 && (!isTile(peek) || !alive[peek] || !down[peek])) ||
      (clock && (!isTile(clock.i) || !Number.isSafeInteger(clock.n) || clock.n < 0)) ||
      !ids(locks) || !ids(keys) || !validIce(ice) || !validIce(iceNeedByTile)) throw new Error('Invalid live board');

  const nb = Layouts.neighbors(tiles);
  if (parked.length) {
    const detached = new Set(parked);
    for (const list of Object.values(nb)) for (let i = 0; i < n; i++) {
      list[i] = detached.has(i) ? [] : list[i].filter(j => !detached.has(j));
    }
  }
  const iceNb = Layouts.iceNeighbors(tiles);
  const iceNeed = Object.entries(ice).flatMap(([key, left]) => {
    if (!left) return [];
    const i = Number(key);
    // A tile returned by Undo does not restore ice. Positive ice still thaws
    // at its original threshold, even if a past tap had shrunk the badge.
    const initialGone = iceNb[i].filter(j => !alive[j]).length;
    return [[i, iceNeedByTile[i] ?? (left + initialGone)]];
  });
  const world = { tiles, faces, down, nb, iceNb, iceNeed, keys, locks: new Set(locks), clock };
  const state = { alive: Uint8Array.from(alive), tray: tray.slice(), moves, peek,
    unlocked: !!input.unlocked || !keys.some(i => alive[i]), melted: false };
  return { world, state };
}

function frozen(world, state, i) {
  const entry = !state.melted && world.iceNeed.find(([tile]) => tile === i);
  return !!entry && world.iceNb[i].filter(j => !state.alive[j]).length < entry[1];
}

const free = (world, state, i) => Layouts.isFree(i, state.alive, world.nb);
const takeable = (world, state, i) => free(world, state, i) && !frozen(world, state, i) &&
  (state.unlocked || !world.locks.has(i));
const clockOn = (world, state) => !!world.clock && !!state.alive[world.clock.i];
const lost = (world, state) => state.tray.length > maxWaiting || (clockOn(world, state) && state.moves >= world.clock.n);
const won = state => !state.tray.length && !state.alive.includes(1);

function jokerTarget(world, state) {
  const waiting = state.tray.filter(i => world.faces[i] !== JOKER);
  return waiting.find(i => !world.faces.some((face, mate) => face === world.faces[i] && takeable(world, state, mate))) ?? waiting[0];
}

function remoteMate(world, state, face) {
  let best = -1;
  let score = -1;
  for (let i = 0; i < world.tiles.length; i++) {
    if (!state.alive[i] || world.faces[i] !== face) continue;
    const priority = Number(free(world, state, i)) * 1000 + world.tiles[i].z;
    if (priority > score) { best = i; score = priority; }
  }
  return best;
}

function tapTile(world, state, i) {
  if (!takeable(world, state, i) || lost(world, state)) return null;
  const face = world.faces[i];
  const waiting = state.tray.find(t => world.faces[t] === face);
  const openTwin = state.peek !== i && state.peek >= 0 && world.faces[state.peek] === face && free(world, state, state.peek);
  if (world.down[i] && state.peek !== i && !openTwin && waiting === undefined) {
    return { ...state, peek: i };
  }

  const next = { ...state, alive: state.alive.slice(), tray: state.tray.slice() };
  function remove(tile) {
    next.alive[tile] = 0;
    next.moves++;
    if (next.peek === tile) next.peek = -1;
  }
  function clearTray(tile) { next.tray.splice(next.tray.indexOf(tile), 1); }

  if (face === JOKER && !state.tray.length && state.alive.every((live, j) => !live || j === i)) {
    remove(i);
    next.moves--; // The live joker finale clears the last tile without counting a clock move.
  } else {
    remove(i);
    if (waiting !== undefined) clearTray(waiting);
    else if (openTwin) remove(state.peek);
    else {
      const target = face === JOKER ? jokerTarget(world, state) : state.tray.find(t => world.faces[t] === JOKER);
      if (target === undefined) next.tray.push(i);
      else {
        const mate = remoteMate(world, next, face === JOKER ? world.faces[target] : face);
        clearTray(target);
        if (mate >= 0) remove(mate);
      }
    }
  }

  if (lost(world, next)) return null;
  if (!next.alive.includes(1) && next.tray.every(t => world.faces[t] === JOKER)) next.tray.length = 0;
  if (!next.unlocked && world.keys.every(k => !next.alive[k])) next.unlocked = true;
  if (next.alive.includes(1) && !next.alive.some((live, j) => live && takeable(world, next, j)) &&
      next.alive.some((live, j) => live && free(world, next, j))) {
    if (world.iceNeed.some(([j]) => next.alive[j] && frozen(world, next, j))) next.melted = true;
    else next.unlocked = true;
  }
  return next;
}

function checkpoint(before, after, tap) {
  return { tap, moves: after.moves, peek: after.peek, tray: after.tray,
    removed: Array.from(before.alive.keys()).filter(i => before.alive[i] && !after.alive[i]) };
}

function replayGuide(world, start, order) {
  let state = start;
  const route = [];
  function play(tile) {
    const next = tapTile(world, state, tile);
    if (!next) return false;
    route.push(checkpoint(state, next, tile));
    state = next;
    return true;
  }
  for (let at = 0; at < order.length && !won(state); at++) {
    const tile = order[at], second = order[at + 1];
    if (!state.alive[tile]) continue;
    const pair = state.alive[second] && world.faces[tile] === world.faces[second] && (world.down[tile] || world.down[second]);
    if (pair && takeable(world, state, tile) && takeable(world, state, second) &&
        !state.tray.some(t => world.faces[t] === world.faces[tile])) {
      const first = state.peek === second ? second : state.peek === tile || world.down[tile] ? tile : second;
      if (state.peek !== first && !play(first)) return null;
      const other = first === tile ? second : tile;
      if (state.alive[other] && !play(other)) return null;
    } else if (!play(tile) || (state.peek === tile && !play(tile))) return null;
  }
  return won(state) ? route : null;
}

function solvePosition(design, input, { nodes = 120000, ms = 7500 } = {}) {
  const { world, state } = readBoard(design, input);
  if (lost(world, state) || input.over) return { status: 'lose' };
  if (won(state)) return { status: 'win', route: [] };
  if (nodes <= 0 || ms <= 0) return { status: 'unknown' };
  const deadline = Date.now() + ms;
  const order = design.solution || [];
  const guide = replayGuide(world, state, order);
  if (guide) return { status: 'win', route: guide };
  const rank = new Map(order.map((tile, i) => [tile, i]));
  const seen = new Set(), route = [];
  let budgetExceeded = false;

  function visit(position) {
    if (won(position)) return true;
    const key = Buffer.from(position.alive).toString('base64') + `:${position.tray}:${position.peek}:${position.melted}:${position.unlocked}`;
    if (seen.has(key)) return false;
    if (seen.size >= nodes || Date.now() >= deadline) { budgetExceeded = true; return false; }
    seen.add(key);
    const actions = [];
    for (let tap = 0; tap < world.tiles.length; tap++) {
      const next = tapTile(world, position, tap);
      if (!next) continue;
      const guideRank = rank.get(tap) ?? world.tiles.length;
      const weight = (position.tray.length - next.tray.length) * 12 + (next.moves - position.moves) * 3 - guideRank / 5;
      actions.push({ tap, next, weight: weight + Number(won(next) || (clockOn(world, position) && !clockOn(world, next))) * 100 });
    }
    actions.sort((a, b) => b.weight - a.weight);
    for (const { next, tap } of actions) {
      route.push(checkpoint(position, next, tap));
      if (visit(next)) return true;
      route.pop();
      if (budgetExceeded) break;
    }
    return false;
  }

  if (visit(state)) return { status: 'win', route };
  // Further taps during Joker flights can change which tray tiles qualify.
  // The solver can promise a win with settled taps, but cannot rule those out.
  const liveJoker = world.faces.some((f, i) => f === JOKER && (state.alive[i] || state.tray.includes(i)));
  return { status: budgetExceeded || liveJoker ? 'unknown' : 'lose' };
}

module.exports = { solvePosition };

if (workerData?.labSolve) {
  try { parentPort.postMessage(solvePosition(workerData.design, workerData.position)); }
  catch { parentPort.postMessage({ status: 'invalid' }); }
}
