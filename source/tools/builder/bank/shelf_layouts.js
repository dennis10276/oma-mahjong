'use strict';

const { supported } = require('./narrow_methods');
const Layouts = require('../../../www/layouts');

function shelves(tiles, axis) {
  const coordinates = [...new Set(tiles.map(tile => tile[axis]))].sort((a, b) => a - b);
  const floor = tiles.map((_, id) => id);
  const cuts = coordinates.slice(1).filter(seam => {
    const near = tiles.filter(tile => tile[axis] < seam);
    const far = tiles.filter(tile => tile[axis] >= seam);
    return near.length >= 5 && far.length >= 5 && supported(near) && supported(far);
  });
  return cuts.flatMap((first, i) => cuts.slice(i + 1).map(second => [
    floor.filter(id => tiles[id][axis] < first),
    floor.filter(id => tiles[id][axis] >= first && tiles[id][axis] < second),
    floor.filter(id => tiles[id][axis] >= second),
  ]).filter(parts => parts[1].length >= 5 && supported(parts[1].map(id => tiles[id]))));
}

function join(tiles, parts, axis, shifts) {
  const out = [];
  let end = 0;
  const cross = 1 - axis;
  for (const [index, part] of parts.entries()) {
    const lo = Math.min(...part.map(id => tiles[id][axis]));
    const hi = Math.max(...part.map(id => tiles[id][axis]));
    for (const id of part) {
      const tile = tiles[id].slice();
      tile[axis] += end - lo;
      tile[cross] += shifts[index];
      out[id] = tile;
    }
    end += hi - lo + 2;
  }
  const left = Math.min(...out.map(([x]) => x));
  const top = Math.min(...out.map(([, y]) => y));
  return out.map(([x, y, z]) => [x - left, y - top, z]);
}

// Recompose the pile from independent stacks on the same board. Swapping the
// middle and an end makes new profiles while all support inside each shelf holds.
function* shelfLayouts(tiles) {
  for (const axis of [0, 1]) for (const [first, middle, last] of shelves(tiles, axis)) {
    for (const order of [[first, middle, last], [middle, first, last], [first, last, middle]]) {
      for (const left of [-2, 0, 2]) for (const right of [-2, 0, 2]) {
        yield join(tiles, order, axis, [left, 0, right]);
      }
    }
  }
}

// Seat a proved problem on an existing silhouette. Sensitive tiles must map as
// one piece. Fill other cells in the original play order, so the geometry must
// release both halves of any peek pair before that action takes place.
function* fitOutline(base, template, random) {
  const { board, game, route, freeze, protectedTiles } = base;
  const tiles = template.tiles;
  if (tiles.length !== board.tiles.length) return;
  const clock = board.clock.i;
  const [cx, cy, cz] = board.tiles[clock];
  const footprint = new Map(tiles.map((tile, id) => [tile.join(), id]));
  const fixed = new Set([...protectedTiles, ...game.nb.above[clock], ...freeze.flatMap(i => game.iceNb[i])]);
  const nb = Layouts.neighbors(tiles.map(([x, y, z]) => ({ x, y, z })));
  const at = [];
  route.acts.forEach((action, index) => {
    for (const id of action.pair ?? [action]) at[id] = index;
  });
  for (const [ox, oy, z] of tiles) {
    if (z !== cz) continue;
    const dx = ox - cx, dy = oy - cy;
    const translate = ([x, y, h]) => [x + dx, y + dy, h];
    const pinned = new Map([...fixed].map(id => [id, footprint.get(translate(board.tiles[id]).join())]));
    if ([...pinned.values()].some(slot => slot === undefined)) continue;
    const reserved = new Set(pinned.values());
    const priority = tiles.map(() => []);
    for (const [id, slot] of pinned) {
      for (const blocker of nb.above[slot]) priority[blocker].push([at[id], 8]);
      for (const blocker of [...nb.left[slot], ...nb.right[slot]]) priority[blocker].push([at[id], 3]);
    }
    for (let attempt = 0; attempt < 24; attempt++) {
      const resultById = Array(tiles.length);
      const alive = new Uint8Array(tiles.length).fill(1);
      let blocked = false;
      for (const [index, action] of route.acts.entries()) {
        const ids = action.pair ?? [action];
        const picked = [];
        for (const id of ids) {
          let slot = pinned.get(id);
          if (slot === undefined) {
            let best = -Infinity;
            const [x, y, h] = translate(board.tiles[id]);
            for (const [position, [a, b, layer]] of tiles.entries()) {
              if (!alive[position] || reserved.has(position) || picked.includes(position) || !Layouts.isFree(position, alive, nb)) continue;
              const upcoming = priority[position].reduce((score, [when, value]) => score + value / Math.max(1, when - index), 0);
              const cost = Math.abs(x - a) + Math.abs(y - b) + Math.abs(h - layer) * 2;
              const close = game.faceTiles.get(board.faces[id]).some(other => {
                const oldSlot = pinned.get(other) ?? resultById[other];
                const mate = tiles[oldSlot];
                return other !== id && mate && Math.abs(a - mate[0]) <= 2 && Math.abs(b - mate[1]) <= 2;
              });
              const score = upcoming * (3 + attempt % 4) - cost * 0.6 - Number(close) * (8 + attempt % 5)
                + random() * (attempt % 8 + 1);
              if (score > best) { best = score; slot = position; }
            }
          }
          if (slot === undefined || !alive[slot] || !Layouts.isFree(slot, alive, nb)) { blocked = true; break; }
          resultById[id] = slot;
          picked.push(slot);
        }
        if (blocked) break;
        picked.forEach(slot => { alive[slot] = 0; });
      }
      if (!blocked) yield resultById.map(slot => tiles[slot]);
    }
  }
}

module.exports = { shelfLayouts, fitOutline };
