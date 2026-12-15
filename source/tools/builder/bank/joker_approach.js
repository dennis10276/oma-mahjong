'use strict';

const E = require('../engine');
const { proveGate } = require('./joker_trial');

// Count distinct sets of tiles removed at the clock, independent of the order
// of ordinary matches. Check all clock arrivals, including those that could
// still fail later. A winning witness needs a separate full-board check.
function auditJokerApproach(design, gate, { nodes = 300000 } = {}) {
  const certificate = proveGate(design, gate);
  if (!certificate.ok) return { status: 'unsupported', clockSets: [] };

  const game = E.game(design, { reserveCuts: false });
  const { key, joker } = gate;
  const mate = certificate.mate;
  const bits = game.tiles.map((_, i) => 1n << BigInt(i));
  const selected = mask => bits.flatMap((bit, i) => mask & bit ? [i] : []);
  const required = new Set([game.clock.i, joker, mate, ...game.keys]);
  for (const tile of required) {
    // The joker removes the hidden key without touching its covers.
    if (tile === key) continue;
    for (const cover of game.nb.above[tile]) required.add(cover);
    if (game.iceH[tile] && game.iceH[tile] === game.iceNb[tile].length) {
      for (const neighbor of game.iceNb[tile]) required.add(neighbor);
    }
  }
  const clockPair = game.faceTiles.get(game.faces[game.clock.i]);
  const lastMove = game.clock.n + Number(clockPair.some(i => game.down[i]));
  const seen = new Set();
  const clockSets = new Set();
  let visited = 0;
  let exhausted = false;

  function visit(state, removed) {
    if (state.clockTaken) {
      clockSets.add(removed);
      return;
    }
    if (exhausted || state.moves >= game.clock.n) return;
    let remaining = 0;
    for (const tile of required) remaining += state.alive[tile];
    if (state.moves + remaining > lastMove) return;

    const position = `${removed}:${state.tray.join(',')}`;
    if (seen.has(position)) return;
    if (visited >= nodes) {
      exhausted = true;
      return;
    }
    visited++;
    seen.add(position);

    const actions = E.legal(game, state);
    const free = new Set(actions.filter(Number.isInteger));
    const waiting = state.tray.includes(joker);
    const firstHard = state.tray.find(tile => !game.faceTiles.get(game.faces[tile]).some(i => free.has(i)));
    for (const action of actions) {
      const pullsKey = (action === joker && firstHard === mate) || (action === mate && waiting);
      if (pullsKey) {
        const alive = state.alive.slice();
        alive[action] = alive[key] = 0;
        const tray = state.tray.filter(i => i !== (waiting ? joker : mate));
        visit({ alive, tray, moves: state.moves + 2, clockTaken: false }, removed | bits[action] | bits[key]);
      }

      // An arriving tile may not be eligible for a joker match yet. Allow any
      // ordinary action through in that case, even with no feasible timing.
      // A settled mate of the hidden key cannot outrun an earlier settled
      // hard target because ordinary tray flights land in insertion order.
      const next = E.step(game, state, action);
      if (next) {
        const pair = action.pair;
        const taken = pair ? bits[pair[0]] | bits[pair[1]] : bits[action];
        visit(next, removed | taken);
      }
      if (exhausted) break;
    }
  }

  visit(E.start(game), 0n);
  return { status: exhausted ? 'unknown' : 'complete', clockSets: [...clockSets].map(selected), visited };
}

module.exports = { auditJokerApproach };
