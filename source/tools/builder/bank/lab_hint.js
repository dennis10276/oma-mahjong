'use strict';

const E = require('../engine');

function readPosition(design, input) {
  const { alive, tray, moves, peek = -1, faces = design.faces } = input;
  const n = design.tiles.length;
  const isTile = i => Number.isInteger(i) && i >= 0 && i < n;
  if (!Array.isArray(alive) || alive.length !== n || alive.some(x => x !== 0 && x !== 1))
    throw new Error('Invalid live tiles');
  if (!Array.isArray(faces) || faces.length !== n || faces.some(f => !Number.isInteger(f) || f < 0 || f > 101))
    throw new Error('Invalid pictures');
  if (moves !== alive.filter(x => x === 0).length) throw new Error('Invalid moves');
  if (!Array.isArray(tray) || tray.length >= E.SLOTS || tray.some(i => !isTile(i) || alive[i]) ||
      new Set(tray.map(i => faces[i])).size !== tray.length) throw new Error('Invalid tray');
  if (peek !== -1 && (!isTile(peek) || !alive[peek] || !(design.down || []).includes(peek)))
    throw new Error('Invalid open tile');
  return { faces, peek, state: { alive: Uint8Array.from(alive), tray, moves,
    clockTaken: !design.clock || !alive[design.clock.i] } };
}

function tapsForAction(game, state, peek, action) {
  const pair = action.pair;
  if (!pair) {
    if (peek >= 0 && peek !== action && game.faces[peek] === game.faces[action] &&
        !state.tray.some(t => game.faces[t] === game.faces[action])) return null;
    return [action];
  }
  if (pair.includes(peek)) return pair.filter(i => i !== peek);
  if (peek >= 0 && game.faces[peek] === game.faces[pair[0]]) return null;
  return game.down[pair[0]] ? pair : [pair[1], pair[0]];
}

function hintForPosition(design, input, { nodes = 220000, ms = 1000 } = {}) {
  const { faces, peek, state } = readPosition(design, input);
  if (input.shuffled || faces.some((f, i) => f === 101 && (state.alive[i] || state.tray.includes(i))))
    return { status: 'unsupported' };
  const deadline = Date.now() + ms;
  const game = E.game({ ...design, faces });
  const result = E.winnable(game, state, { nodes, ms: Math.max(0, deadline - Date.now()) });
  if (result.result !== 'win') return { status: result.result };
  if (!result.path.length) return { status: 'win', taps: [] };

  const first = tapsForAction(game, state, peek, result.path[0]);
  if (first) return { status: 'win', taps: first };

  // An open face-down tile can change what a tap does. Check other actionable
  // moves within the same search budget before highlighting one.
  let remaining = nodes - result.nodes;
  for (const action of E.legal(game, state)) {
    if (remaining <= 0 || Date.now() >= deadline) break;
    const taps = tapsForAction(game, state, peek, action);
    if (!taps) continue;
    const next = E.step(game, state, action);
    if (!next) continue;
    const alternative = E.winnable(game, next, { nodes: remaining, ms: deadline - Date.now() });
    if (alternative.result === 'win') return { status: 'win', taps };
    remaining -= alternative.nodes;
  }
  return { status: 'unknown' };
}

module.exports = { hintForPosition };
