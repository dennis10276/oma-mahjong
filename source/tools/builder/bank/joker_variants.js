'use strict';

const E = require('../engine');
const F = require('../footprint');
const P = require('./parts');
const L = require('../../../www/layouts');
const { jokerSpend, jokerSites } = require('./joker_trial');
const { makeLowerBound } = require('../../lab/exact');

const JOKER = 101;
const kinds = new Set(['direct', 'melter', 'late']);
const gameOf = design => E.game(design, { reserveCuts: false });
const targets = { targets: { ordinaryTileFloor: true, requireSupportedLayout: true } };

function frozenCycle(game, tile) {
  const under = game.iceNb[tile].filter(i => game.below[tile].includes(i));
  return game.iceH[tile] - (game.iceNb[tile].length - under.length) >= 2 ? under : [];
}

function reliefOrder(game) {
  const { alive } = E.start(game);
  const order = [];
  for (;;) {
    const tile = alive.findIndex((a, i) => a && !game.iceH[i] && !game.lockT[i] && L.isFree(i, alive, game.nb));
    if (tile < 0) return order;
    alive[tile] = 0;
    order.push(tile);
  }
}

function verifyVariant(design, { kind, target, joker, hiddenKey }) {
  const game = gameOf(design);
  if (!kinds.has(kind) || !game.clock || !game.tiles[target]) return null;
  const cycle = frozenCycle(game, target);
  if (!cycle.length || game.faceTiles.get(JOKER)?.length !== 1 || game.faces[joker] !== JOKER) return null;
  const alarm = game.clock.i;
  if (!P.seen(design.tiles, alarm)) return null;
  if (kind === 'late') {
    const keyPair = game.faceTiles.get(game.faces[hiddenKey]);
    const targetPair = game.faceTiles.get(game.faces[target]);
    const mate = targetPair.find(i => i !== target);
    if (!game.keys.includes(hiddenKey) || !game.below[target].includes(hiddenKey) || keyPair.length !== 2 ||
        !keyPair.some(i => i !== hiddenKey && game.lockT[i]&1)) return null;
    if (targetPair.length !== 2 || (!game.nb.above[mate].includes(alarm) &&
        !(game.iceH[mate] === game.iceNb[mate].length && game.iceNb[mate].includes(alarm)))) return null;
    const spare = reliefOrder(game).filter(i => i !== joker &&
      game.faceTiles.get(game.faces[i]).every(j => j === i || (game.lockT[j]&1)) && game.faceTiles.get(game.faces[i]).length === 2);
    // At most one decoy can be matched by the joker. With five distinct
    // pairs, one remains takeable even with three decoys already in the tray.
    return spare.length >= 5 ? { cycle, decoys: spare } : null;
  }
  const clockPair = game.faceTiles.get(game.faces[alarm]);
  if (kind === 'direct' && alarm !== target) return null;
  if (kind === 'melter' && (clockPair.length !== 2 || !clockPair.every(i => game.below[target].includes(i)))) return null;
  const pool = reliefOrder(game).length;
  return pool > game.clock.n ? { cycle, reliefPool: pool } : null;
}

// Rule out early clock takes even if the Joker could be parked for free and
// took no tray space. Budget exhaustion is not a proof.
function auditDirectClock(design, gate, through, { nodes = 180000, ms = 1600 } = {}) {
  if (gate.kind !== 'direct' || !verifyVariant(design, gate)) return { status: 'unsupported' };
  const game = gameOf(design);
  const match = game.faceTiles.get(game.faces[gate.target]);
  if (match.length !== 2) return { status: 'unsupported' };
  const mate = match.find(i => i !== gate.target);
  const bound = makeLowerBound(game, mate);
  const start = { ...E.start(game), clockTaken: true };
  start.alive[gate.joker] = 0;
  const seen = new Set(), path = [];
  const deadline = Date.now() + ms;
  let exhausted = false;

  function visit(state) {
    if (!state.alive[mate]) return true;
    if (state.moves + bound(state.alive) + 2 > through) return false;
    const key = Buffer.from(state.alive).toString('base64') + ':' + state.tray.slice().sort((a,b) => a-b).join(',');
    if (seen.has(key)) return false;
    if (seen.size >= nodes || Date.now() >= deadline) { exhausted = true; return false; }
    seen.add(key);
    const options = E.legal(game, state).flatMap(action => {
      const after = E.step(game, state, action);
      return after ? [{ action, after, lower: after.moves + bound(after.alive) }] : [];
    });
    options.sort((a,b) => Number(a.after.alive[mate])-Number(b.after.alive[mate]) || a.lower-b.lower || a.after.tray.length-b.after.tray.length);
    for (const { action, after } of options) {
      path.push(action);
      if (visit(after)) return true;
      path.pop();
      if (exhausted) break;
    }
    return false;
  }

  if (visit(start)) return { status: 'possible', path, positions: seen.size };
  return { status: exhausted ? 'unknown' : 'ruledOut', positions: seen.size };
}

function routeWithJoker(design, route, { kind, target, joker }, waitUntil) {
  const game = gameOf(design);
  const prefix = E.trace(game, route.slice(0, waitUntil + 1), { complete: false });
  if (!prefix.ok) return null;
  const original = prefix.states.at(-1);
  let before = original;
  const extra = [];
  // Show the late rescue with a full tray when a few available pictures can
  // be parked without changing which picture the joker will choose.
  if (kind === 'late') {
    while (before.tray.length < E.SLOTS-1) {
      const parked = E.legal(game, before).filter(Number.isInteger).filter(i => i !== joker).map(i => ({ i, state: E.step(game, before, i) }))
        .find(({ state }) => state?.tray.length === before.tray.length+1 && jokerSpend(game, state, joker)?.mate === target);
      if (!parked) break;
      extra.push(parked.i);
      before = parked.state;
    }
  }
  let spend = jokerSpend(game, before, joker);
  if (spend?.mate !== target) return null;
  const budget = { nodes: 100000, ms: 350 };
  let done = E.winnable(game, spend.state, budget);
  if (done.result !== 'win' && extra.length) {
    before = original;
    extra.length = 0;
    spend = jokerSpend(game, before, joker);
    if (spend?.mate !== target) return null;
    done = E.winnable(game, spend.state, budget);
  }
  if (done.result !== 'win') return null;

  const movesToClock = before.clockTaken ? prefix.clockEnd : spend.state.clockTaken ? spend.state.moves : null;
  let after = spend.state;
  let clock = movesToClock;
  for (const action of done.path) {
    const previous = after;
    after = E.step(game, after, action);
    if (clock === null && !previous.clockTaken && after.clockTaken) clock = after.moves;
  }
  if (!clock || !E.won(game, after)) return null;
  return { route: [...prefix.acts, ...extra, joker, ...done.path], useAt: before.moves, waiting: before.tray.length, clock };
}

function buildJokerVariant(base, kind, { wallMs = 16000, cap = 28, minClock = 1 } = {}) {
  if (!kinds.has(kind) || !base.solution || !base.clock || base.faces.includes(JOKER) ||
      !Number.isInteger(minClock) || minClock < 1 || minClock > cap) return null;
  const original = gameOf(base);
  const positions = new Map(base.solution.map((i, at) => [i, at]));
  const joker = base.tiles.length;
  const sites = jokerSites(base).flatMap(site => {
    const tiles = [...base.tiles, site];
    const faces = [...base.faces, JOKER];
    const geometry = { ...base, tiles, faces };
    if (!F.measureForBuild(geometry, targets).ok || F.layoutFailure(geometry, targets)) return [];
    const board = gameOf(geometry);
    if (!E.legal(board, E.start(board)).includes(joker)) return [];
    return [{ tiles, faces }];
  }).slice(0, 5);
  const expires = Date.now() + wallMs;
  const frost = i => original.iceNb[i].filter(j => original.below[i].includes(j)).length >= 2;
  const ordinaryPair = i => original.faceTiles.get(base.faces[i]).length === 2;
  const mateOf = i => original.faceTiles.get(base.faces[i]).find(j => j !== i);
  for (const target of base.solution.filter(i => frost(i) && ordinaryPair(i))) {
    if (Date.now() >= expires) return null;
    const oldMate = mateOf(target);
    const mates = kind === 'melter' ? [...new Set([oldMate, ...base.solution.slice(9, cap-5).filter(ordinaryPair)])] : [oldMate];
    for (const mate of mates) {
      const at = positions.get(mate);
      if (at < 8 || at >= positions.get(target) || (kind !== 'late' && at + 3 > cap)) continue;
      if (mate !== oldMate && positions.get(oldMate) <= at) continue;
      const taken = new Set(base.solution.slice(0, at + 1));
      const under = original.below[target];
      const placements = [];
      if (kind === 'direct') placements.push({ alarm: target });
      if (kind === 'melter') {
        for (const alarm of under.filter(i => ordinaryPair(i) && !taken.has(i) && ![target, oldMate].includes(i))) {
          const twin = mateOf(alarm);
          if (taken.has(twin) || [target, oldMate].includes(twin)) continue;
          for (const sameCover of under.filter(i => i !== alarm && ordinaryPair(i) && !taken.has(i) && ![target, oldMate].includes(i))) {
            placements.push({ alarm, swap: [twin, sameCover] });
          }
        }
      }
      if (kind === 'late') {
        for (const alarm of new Set([base.clock.i, ...original.iceNb[mate], ...original.nb.above[mate]])) {
          if (!taken.has(alarm) || alarm === mate || positions.get(alarm) > cap-1 || positions.get(alarm) < minClock-1) continue;
          if (original.nb.above[mate].includes(alarm)) placements.push({ alarm });
          else if (original.iceNb[mate].every(i => taken.has(i))) placements.push({ alarm, frozenMate: original.iceNb[mate].length });
        }
      }
      for (const { alarm, swap, frozenMate } of placements.filter(x => P.seen(base.tiles, x.alarm))) {
        for (const site of sites) {
          const placed = gameOf({ ...base, ...site });
          const ice = { ...base.obst?.ice, [target]: placed.iceNb[target].length };
          if (frozenMate) ice[mate] = frozenMate;
          const faces = site.faces.slice();
          [faces[mate], faces[oldMate]] = [faces[oldMate], faces[mate]];
          if (swap) [faces[swap[0]], faces[swap[1]]] = [faces[swap[1]], faces[swap[0]]];
          const plain = { ...base, ...site, faces, obst: { ice }, clock: { i: alarm, n: cap } };
          const choices = kind === 'late' ? lateLocks(plain, under, taken, original, mateOf, ordinaryPair) : [{ design: plain }];
          for (const { design, hiddenKey } of choices) {
            if (Date.now() >= expires) return null;
            const gate = { kind, target, joker, hiddenKey };
            const proof = verifyVariant(design, gate);
            if (!proof) continue;
            const win = routeWithJoker(design, base.solution, gate, at);
            if (!win || win.clock < minClock || win.clock > cap || (kind === 'late' && win.useAt < win.clock)) continue;
            const final = { ...design, clock: { ...design.clock, n: win.clock } };
            delete final.solution;
            const replay = routeWithJoker(final, base.solution, gate, at);
            if (replay) return { design: final, gate, proof: verifyVariant(final, gate), ...replay };
          }
        }
      }
    }
  }
  return null;
}

function lateLocks(design, under, taken, original, mateOf, ordinaryPair) {
  const game = gameOf(design);
  const possible = reliefOrder(game).filter(i => i < original.n && ordinaryPair(i) && !taken.has(i) && !taken.has(mateOf(i)));
  const choices = [];
  for (const hiddenKey of under.filter(i => ordinaryPair(i) && !taken.has(mateOf(i)))) {
    const lockedMate = mateOf(hiddenKey);
    const keys = [hiddenKey, design.clock.i];
    const safe = possible.filter(i => !keys.includes(i) && !keys.includes(mateOf(i)) && i !== lockedMate && i !== hiddenKey &&
      !game.nb.above[i].includes(mateOf(i)));
    for (const order of [safe, safe.slice().reverse()]) {
      const decoys = [];
      for (const tile of order) {
        if (decoys.includes(mateOf(tile))) continue;
        decoys.push(tile);
        if (decoys.length === 5) break;
      }
      const locks = [lockedMate, ...decoys.map(mateOf)];
      if (decoys.length < 5 || [hiddenKey, design.clock.i, ...decoys].some(i => locks.includes(i))) continue;
      choices.push({ design: { ...design, obst: { ...design.obst, keys, locks } }, hiddenKey });
    }
  }
  return choices;
}

module.exports = { auditDirectClock, buildJokerVariant, frozenCycle, verifyVariant };
