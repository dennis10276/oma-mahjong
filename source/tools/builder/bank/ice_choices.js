'use strict';

const Layouts = require('../../../www/layouts');
const E = require('../engine');

function inPile(game, tile) {
  return game.nb.above[tile].length > 0 || game.tiles[tile].z > 0 ||
    (game.nb.left[tile].length > 0 && game.nb.right[tile].length > 0);
}

// Test physical access with the target still in place. Every allowed removal
// can only make another tile easier to reach, so removing all available tiles
// is sufficient. The caller still has to prove tray play and the clock route.
function thawSets(game, target, { withinPile = false } = {}) {
  const hits = game.iceH[target];
  if (!hits) return [];
  const neighbours = new Set(game.iceNb[target]);
  if (withinPile && E.legal(game, E.start(game)).filter(tile => neighbours.has(tile)).length >= hits) return [];
  const original = new Uint8Array(game.n).fill(1);

  function meltWithout(excluded) {
    const alive = original.slice(), melting = [];
    let progressed;
    do {
      progressed = false;
      for (let tile = 0; tile < game.n; tile++) {
        if (tile === target || tile === excluded || !Layouts.takeable(tile, alive, game.nb, game.rules, original)) continue;
        alive[tile] = 0;
        progressed = true;
        if (neighbours.has(tile) && melting.push(tile) === hits) return melting.sort((a, b) => a - b);
      }
    } while (progressed);
    return null;
  }

  const first = meltWithout();
  if (!first) return [];
  // Every genuinely different set leaves out at least one tile in this set.
  for (const tile of first) {
    const other = meltWithout(tile);
    if (other && (!withinPile || (inPile(game, tile) && other.some(id => !first.includes(id) && inPile(game, id))))) {
      return [first, other];
    }
  }
  return [first];
}

module.exports = { thawSets, inPile };
