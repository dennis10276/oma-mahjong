'use strict';

const Layouts = require('../../../www/layouts');

// Test physical access with the target still in place. Every allowed removal
// can only make another tile easier to reach, so removing all available tiles
// is sufficient. The caller still has to prove tray play and the clock route.
function thawSets(game, target) {
  const hits = game.iceH[target];
  if (!hits) return [];
  const neighbours = new Set(game.iceNb[target]);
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
    if (other) return [first, other];
  }
  return [first];
}

module.exports = { thawSets };
