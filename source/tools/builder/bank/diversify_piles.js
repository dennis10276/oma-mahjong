'use strict';

const E = require('../engine');
const F = require('../footprint');
const P = require('./parts');
const { closeTwins } = require('./separate');
const { outline, rng } = require('./remix');
const { RULES } = require('./ledger');
const { shelfLayouts, fitOutline } = require('./shelf_layouts');
const { openingSpecials } = require('./harden');

const brief = { targets: { ordinaryTileFloor: true, bigTileFloor: true, requireSupportedLayout: true } };
const gameOf = board => E.game(board, { reserveCuts: false });
const rendered = tiles => F.measure(tiles, { rendered: true }).tilePx;
const floorMinimum = tiles => tiles.length === 96 ? 53.5 : 58;
const actionKey = action => Array.isArray(action?.pair)
  ? action.pair.slice().sort((a, b) => a - b).join(',') : String(action);

function prepareBoard(board, witnesses) {
  const game = gameOf(board);
  const route = E.trace(game, board.solution);
  if (!route.ok || witnesses.length < 2) throw new Error('Expected a full winning route and at least two trap witnesses');
  const parts = witnesses.map(witness => {
    const index = route.states.findIndex(state => state.moves === witness.at && state.clockTaken === witness.afterClock);
    if (index < 0 || !witness.wrong.length || witness.runway < 1) throw new Error('Invalid trap checkpoint');
    const piece = P.cut(board, { before: route.states[index], tiles: witness.wrong });
    return { witness, index, piece, key: actionKey({ pair: witness.wrong }) };
  });
  if (new Set(parts.map(part => `${part.index}:${part.key}`)).size !== parts.length) throw new Error('Duplicate trap checkpoint and choice');
  const protectedTiles = new Set([board.clock.i, ...game.keys, ...game.keys2, ...parts.flatMap(({ piece }) => piece.source)]);
  const freeze = [...protectedTiles].filter(i => game.iceH[i]);
  return { board, game, route, parts, freeze, protectedTiles, twins: closeTwins(board), opening: openingSpecials(board, game),
    minimumPx: Math.min(floorMinimum(board.tiles), rendered(board.tiles)) };
}

function verifyShape(base, tiles) {
  const board = { ...base.board, tiles };
  if (tiles.length !== base.board.tiles.length || tiles.some(tile => tile[2] > 2)) return null;
  const footprint = F.measureForBuild(board, brief);
  const tilePx = rendered(tiles);
  if (!footprint.ok || tilePx + 0.00001 < base.minimumPx || F.layoutFailure(board, brief) || P.seen(tiles, board.clock.i) < 2) return null;
  const game = gameOf(board);
  const opening = openingSpecials(board, game);
  if ((!base.opening.clockFree && opening.clockFree) || opening.freeKeys.some(id => !base.opening.freeKeys.includes(id))) return null;
  if (game.nb.above[board.clock.i].join() !== base.game.nb.above[board.clock.i].join()) return null;
  if (base.freeze.some(id => game.iceNb[id].join() !== base.game.iceNb[id].join())) return null;
  if (base.parts.some(({ piece }) => !P.fits(tiles, piece, piece.source, game))) return null;
  const route = E.trace(game, board.solution);
  if (!route.ok || route.clockStart !== base.route.clockStart || route.clockEnd !== base.route.clockEnd
    || route.acts.length !== base.route.acts.length
    || route.acts.some((action, i) => actionKey(action) !== actionKey(base.route.acts[i]))) return null;

  const twins = closeTwins(board);
  if (twins.visible > base.twins.visible || twins.four > base.twins.four || twins.count > base.twins.count) return null;
  const proved = [];
  for (const { witness, index, key } of base.parts) {
    const state = route.states[index];
    if (actionKey(route.acts[index]) === key) return null;
    const wrong = E.legal(game, state).find(action => actionKey(action) === key);
    if (wrong === undefined) return null;
    const next = E.step(game, state, wrong);
    if (!next || E.winnable(game, next, { nodes: 140000, ms: 600 }).result !== 'lose') return null;
    const runway = E.longest(game, next, witness.runway, 5000).depth;
    if (runway < witness.runway) return null;
    proved.push({ ...witness, runway });
  }
  return { proved, clockStart: route.clockStart, clockEnd: route.clockEnd, tilePx };
}

// Some carried-over boards have two witnesses in the same phase. Look for an
// independently losing decision in the other phase on the packed winning path.
function otherPhaseWitness(board, witnesses) {
  if (new Set(witnesses.map(witness => witness.afterClock)).size !== 1) return null;
  const afterClock = !witnesses[0].afterClock;
  const used = new Set(witnesses.map(witness => actionKey({ pair: witness.wrong })));
  const game = gameOf(board);
  const route = E.trace(game, board.solution);
  const until = Date.now() + 180;
  for (const [index, right] of route.acts.entries()) {
    const state = route.states[index];
    if (state.clockTaken !== afterClock) continue;
    for (const action of E.legal(game, state)) {
      if (Date.now() >= until) return null;
      const key = actionKey(action);
      if (used.has(key) || key === actionKey(right)) continue;
      const next = E.step(game, state, action);
      const runway = 5;
      if (!next || next.clockTaken !== afterClock || E.longest(game, next, runway, 200).depth < runway) continue;
      if (E.winnable(game, next, { nodes: 10000, ms: 20 }).result === 'lose') {
        return { at: state.moves, wrong: E.flatten([action]), runway, afterClock };
      }
    }
  }
  return null;
}

function provedClock(board) {
  const result = E.clockShortest(gameOf(board), {
    nodes: 100000, totalNodes: 200000, ms: 500, finishNodes: 30000, finishMs: 180,
  });
  if (!result || result.k > board.clock.n) return null;
  // Only a winning witness on the original is needed. A loss at an even
  // shorter deadline on the reshaped pile then rules out a newly faster clock.
  const game = gameOf({ ...board, clock: { ...board.clock, n: result.k } });
  return E.trace(game, E.flatten(result.path)).ok ? result.k : null;
}

function canWinBefore(board, tiles, clock) {
  if (clock <= 1) return 'lose';
  const game = gameOf({ ...board, tiles, clock: { ...board.clock, n: clock - 1 } });
  return E.winnable(game, E.start(game), { nodes: 140000, ms: 600 }).result;
}

// Measure the occupied half-tile area. Reflections, translations and slight offsets
// should still register as similar, even if they make different outline keys.
function floorRasters(tiles) {
  const floor = tiles.filter(tile => tile[2] === 0);
  return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sy]) => {
    const minX = Math.min(...floor.map(([x]) => x * sx));
    const minY = Math.min(...floor.map(([, y]) => y * sy));
    return new Set(floor.flatMap(([x, y]) => [0, 1].flatMap(dx => [0, 1].map(dy => (x * sx - minX + dx) * 64 + y * sy - minY + dy))));
  });
}

function compareRasters(a, others) {
  let best = 0;
  for (const b of others) for (const dx of [-64, 0, 64]) for (const dy of [-1, 0, 1]) {
    let shared = 0;
    for (const cell of a) shared += Number(b.has(cell + dx + dy));
    best = Math.max(best, shared / (a.size + b.size - shared));
  }
  return best;
}

const floorResemblance = (a, b) => compareRasters(floorRasters(a)[0], floorRasters(b));

function normalize(tiles) {
  const x = Math.min(...tiles.map(tile => tile[0]));
  const y = Math.min(...tiles.map(tile => tile[1]));
  return tiles.map(tile => [tile[0] - x, tile[1] - y, tile[2]]);
}

function floorComponents(tiles) {
  const pending = new Set(tiles.filter(tile => !tile[2]));
  const sizes = [];
  while (pending.size) {
    const stack = [pending.values().next().value];
    pending.delete(stack[0]);
    let size = 0;
    while (stack.length) {
      size++;
      const [x, y] = stack.pop();
      for (const tile of pending) {
        const dx = Math.abs(x - tile[0]), dy = Math.abs(y - tile[1]);
        if (dx <= 2 && dy <= 2 && dx + dy < 4) {
          stack.push(tile);
          pending.delete(tile);
        }
      }
    }
    sizes.push(size);
  }
  return sizes;
}

function slide(tiles, axis, seam, side, across, along) {
  return normalize(tiles.map(tile => {
    if (side * (tile[axis] - seam) < 0) return tile;
    const shifted = tile.slice();
    shifted[axis] += across * side;
    shifted[1 - axis] += along;
    return shifted;
  }));
}

function* sections(tiles) {
  for (const axis of [0, 1]) {
    const floorBands = [...new Set(tiles.filter(tile => !tile[2]).map(tile => tile[axis]))].sort((a, b) => a - b);
    for (const side of [-1, 1]) for (const seam of floorBands.slice(1, -1)) {
      for (const along of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) for (const across of [-2, -1, 0, 1, 2]) {
        if (along || across) yield slide(tiles, axis, seam, side, across, along);
      }
    }
  }
}

// Reattach a self-supporting outer shelf on another side of the main pile.
function* turnedSections(tiles) {
  for (const axis of [0, 1]) for (const side of [-1, 1]) {
    const bands = [...new Set(tiles.map(tile => tile[axis]))].sort((a, b) => side * (b - a));
    for (const seam of bands.slice(0, 4)) {
      const moved = tiles.map(tile => side * (tile[axis] - seam) >= 0);
      const piece = tiles.filter((_, i) => moved[i]);
      const keep = tiles.filter((_, i) => !moved[i]);
      if (piece.length < 4 || keep.length < 12 || !keep.some(tile => !tile[2])) continue;
      const stem = [Math.min(...keep.map(t => t[0])), Math.max(...keep.map(t => t[0])),
        Math.min(...keep.map(t => t[1])), Math.max(...keep.map(t => t[1]))];
      for (const direction of [-1, 1]) {
        const turned = normalize(piece.map(([x, y, z]) => [y * direction, -x * direction, z]));
        const extent = [Math.max(...turned.map(t => t[0])), Math.max(...turned.map(t => t[1]))];
        const face = 1 - axis;
        for (const end of [0, 1]) for (const lap of [0, 1, 2]) {
          const across = end ? stem[face * 2 + 1] + 2 - lap : stem[face * 2] - extent[face] - 2 + lap;
          const min = stem[axis * 2] - 2, max = stem[axis * 2 + 1] + 2 - extent[axis];
          for (let along = min; along <= max; along++) {
            let i = 0;
            yield normalize(tiles.map((tile, index) => {
              if (!moved[index]) return tile;
              const next = turned[i++].slice();
              next[axis] += along;
              next[face] += across;
              return next;
            }));
          }
        }
      }
    }
  }
}

function moveShelf(tiles, order, random, count) {
  const next = tiles.map(tile => tile.slice());
  const bounds = [Math.max(...tiles.map(tile => tile[0])), Math.max(...tiles.map(tile => tile[1]))];
  for (let move = 0; move < count; move++) {
    const edge = Math.floor(random() * 4);
    const axis = edge % 2, boundary = edge < 2 ? 0 : bounds[axis];
    const outside = Math.floor(random() * 4);
    const anchorAxis = outside % 2, anchorBoundary = outside < 2 ? 0 : bounds[anchorAxis];
    const candidates = next.filter(tile => !tile[2] && Math.abs(tile[anchorAxis] - anchorBoundary) <= 2);
    const anchor = candidates[Math.floor(random() * candidates.length)];
    const loose = next.map((_, i) => i).filter(i => Math.abs(next[i][axis] - boundary) <= 3 && !next.some(([x, y, z], j) =>
      j !== i && z > next[i][2] && Math.abs(x - next[i][0]) < 2 && Math.abs(y - next[i][1]) < 2));
    if (!anchor || !loose.length) return null;
    const index = loose[Math.floor(random() * loose.length)];
    const up = random() < 0.4;
    const target = anchor.slice();
    if (up) {
      target[0] += random() < 0.5 ? -1 : 1;
      target[1] += Math.floor(random() * 3) - 1;
      target[2] = 1;
    } else {
      target[anchorAxis] += outside < 2 ? -2 : 2;
      target[1 - anchorAxis] += Math.floor(random() * 5) - 2;
    }
    if (next.some(([x, y, z], i) => {
      if (i === index || Math.abs(x - target[0]) >= 2 || Math.abs(y - target[1]) >= 2) return false;
      return z === target[2] || (order[i] < order[index]) === (z < target[2]);
    })) return null;
    next[index] = target;
  }
  return normalize(next);
}

// Taper an edge or corner by seating its uncovered tiles inside the pile.
// The new roof can cover only tiles taken later on the original winning route.
function taper(tiles, order, protectedTiles, random, count, corner) {
  const next = tiles.map(tile => tile.slice());
  const east = corner & 1, south = corner & 2;
  const distance = ([x, y]) => (east ? -x : x) + (south ? -y : y);
  for (let move = 0; move < count; move++) {
    const surface = [new Map(), new Map(), new Map()];
    for (const [id, [x, y, z]] of next.entries()) {
      for (const dx of [0, 1]) for (const dy of [0, 1]) surface[z].set(`${x + dx},${y + dy}`, id);
    }
    const loose = next.map((_, i) => i).filter(i => !next[i][2] && !protectedTiles.has(i) &&
      [0, 1].every(dx => [0, 1].every(dy => !surface[1].has(`${next[i][0] + dx},${next[i][1] + dy}`))));
    loose.sort((a, b) => distance(next[a]) - distance(next[b]));
    if (!loose.length) return null;
    const id = loose[Math.floor(random() * Math.min(7, loose.length))];
    const places = [];
    for (const z of [1, 2]) for (const cell of surface[z - 1].keys()) {
      const [x, y] = cell.split(',').map(Number);
      const squares = [cell, `${x},${y + 1}`, `${x + 1},${y}`, `${x + 1},${y + 1}`];
      if (squares.some(square => surface[z].has(square))) continue;
      const supports = squares.map(square => surface[z - 1].get(square));
      if (new Set(supports).size < 2 || supports.some(i => i === undefined || i === id || order[i] < order[id])) continue;
      if (z === 1 && squares.some(square => surface[2].has(square) && order[surface[2].get(square)] > order[id])) continue;
      places.push([x, y, z]);
    }
    if (!places.length) return null;
    next[id] = places[Math.floor(random() * places.length)];
  }
  return normalize(next);
}

function variants(board, witnesses, { seed = 1217, templates = [], history = [] } = {}) {
  const base = prepareBoard(board, witnesses);
  const original = outline(board);
  const sizePenalty = tiles => Math.max(0, floorMinimum(tiles) - rendered(tiles));
  const options = [{ floor: original, resemblance: 1, sizePenalty: sizePenalty(board.tiles) }];
  const seen = new Set([JSON.stringify(board.tiles)]);
  const rasters = floorRasters(board.tiles);
  const proposals = [];
  const components = floorComponents(board.tiles);
  const smallComponents = components.filter(size => size < 4).length;

  function offer(tiles, method) {
    const key = JSON.stringify(tiles);
    if (seen.has(key)) return;
    seen.add(key);
    if (!F.measureForBuild(tiles, brief).ok || rendered(tiles) + 0.00001 < base.minimumPx || F.layoutFailure({ tiles }, brief)) return;
    const groups = floorComponents(tiles);
    if (groups.length > components.length + 1 || groups.filter(size => size < 4).length > smallComponents) return;
    const floor = outline({ tiles });
    if (floor === original) return;
    const resemblance = compareRasters(floorRasters(tiles)[0], rasters);
    if (resemblance <= 0.94) proposals.push({ tiles, floor, resemblance, sizePenalty: sizePenalty(tiles), method });
  }

  for (const tiles of [board.tiles, normalize(board.tiles.map(([x, y, z]) => [y, x, z]))]) {
    offer(tiles);
    for (const candidate of sections(tiles)) offer(candidate);
  }
  const accepted = new Set([original]);
  function prove(cap) {
    proposals.sort((a, b) => a.resemblance - b.resemblance);
    for (const option of proposals.splice(0, 200)) {
      if (accepted.has(option.floor)) continue;
      const proof = verifyShape(base, option.tiles);
      if (!proof) continue;
      options.push({ ...option, proof });
      accepted.add(option.floor);
      if (options.length >= cap) break;
    }
    proposals.length = 0;
  }

  prove(16);
  // Earlier versions offer different starting shelves for a crowded part of
  // the range. They still have to pass the current deal's proof and size gates.
  for (const tiles of history) {
    offer(tiles);
    for (const candidate of sections(tiles)) offer(candidate);
  }
  prove(32);
  // A second seam lets the builder keep a useful first move while shaping a
  // different edge around it. Nothing is selected without replaying both traps.
  for (const option of options.slice(1, 4)) for (const candidate of sections(option.tiles)) offer(candidate);
  prove(42);

  for (const candidate of turnedSections(board.tiles)) offer(candidate);
  prove(54);

  for (const foundation of [board, ...options.slice(1, 4)]) {
    for (const candidate of shelfLayouts(foundation.tiles)) offer(candidate, 'recomposed shelves');
  }
  prove(70);

  const order = [];
  board.solution.forEach((id, i) => { order[id] = i; });
  const random = rng(seed);
  for (const template of templates) {
    if (template.tiles.length !== board.tiles.length) continue;
    const reflected = normalize(template.tiles.map(([x, y, z]) => [-x, y, z]));
    for (const tiles of [template.tiles, reflected]) {
      for (const candidate of fitOutline(base, { tiles }, rng(board.level ?? seed))) offer(candidate, template.name);
    }
  }
  prove(80);

  const foundations = [board, ...options.slice(1, 5), ...options.slice(13, 16)];
  for (const foundation of foundations) for (let i = 0; i < 240; i++) {
    const tiles = moveShelf(foundation.tiles, order, random, 1 + (i % 3));
    if (tiles) offer(tiles);
  }
  prove(90);

  for (const foundation of foundations.slice(0, 4)) for (let i = 0; i < 160; i++) {
    const tiles = taper(foundation.tiles, order, base.protectedTiles, random, 2 + i % 5, i % 4);
    if (tiles) offer(tiles);
  }
  prove(106);
  return options;
}

function masks(tiles, sx, sy) {
  const left = Math.min(...tiles.map(([x]) => x * sx));
  const top = Math.min(...tiles.map(([, y]) => y * sy));
  const rows = [];
  for (const [x, y] of tiles) {
    const row = y * sy - top;
    const bits = 3 << (x * sx - left + 1);
    rows[row] = (rows[row] ?? 0) | bits;
    rows[row + 1] = (rows[row + 1] ?? 0) | bits;
  }
  return rows;
}

function bitCount(bits) {
  bits -= (bits >>> 1) & 0x55555555;
  bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333);
  return Math.imul((bits + (bits >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

function maskedResemblance(a, b) {
  if (!a.masks || !b.masks) return floorResemblance(a.tiles, b.tiles);
  const total = (a.tiles.length + b.tiles.length) * 4;
  const first = a.masks[0];
  let best = 0;
  for (const second of b.masks) for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
    let shared = 0;
    for (let y = 0; y < first.length; y++) {
      const bits = second[y + dy] ?? 0;
      shared += bitCount(first[y] & (dx < 0 ? bits >>> 1 : bits << dx));
    }
    best = Math.max(best, shared);
  }
  return best / (total - best);
}

function pickShapes(rows, { rounds = 220000, seed = 1217 } = {}) {
  const cells = new Map();
  for (const row of rows) for (const { floor } of row.options) {
    if (cells.has(floor)) continue;
    const points = floor.split(';');
    const tiles = points.map(cell => [...cell.split(',').map(Number), 0]);
    const fitsMask = tiles.every(([x]) => x < 28);
    cells.set(floor, { id: cells.size, points: new Set(points), tiles,
      masks: fitsMask ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sy]) => masks(tiles, sx, sy)) : null });
  }
  const comparisons = new Map();
  const selected = rows.map(row => row.options[0]);
  const variable = selected.map((_, i) => i).filter(i => rows[i].options.length > 1);
  const random = rng(seed);
  const total = new Map();
  for (const { floor } of selected) total.set(floor, (total.get(floor) ?? 0) + 1);

  function nearby(a, b) {
    if (a === b) return { byTile: true, area: 1 };
    const first = cells.get(a), second = cells.get(b);
    const key = Math.min(first.id, second.id) * cells.size + Math.max(first.id, second.id);
    if (!comparisons.has(key)) {
      let shared = 0;
      for (const cell of first.points) shared += Number(second.points.has(cell));
      comparisons.set(key, {
        byTile: shared / Math.min(first.points.size, second.points.size) > RULES.overlap,
        area: maskedResemblance(first, second),
      });
    }
    return comparisons.get(key);
  }

  function cost(index, shape) {
    const { floor, resemblance, sizePenalty = 0 } = shape;
    let score = resemblance * 10 + 350 * sizePenalty + 2 * ((total.get(floor) ?? 0) - Number(selected[index].floor === floor));
    for (let j = Math.max(0, index - 30); j <= Math.min(rows.length - 1, index + 30); j++) {
      if (j === index) continue;
      const distance = Math.abs(j - index);
      const other = selected[j].floor;
      if (floor === other) score += distance <= RULES.layoutWindow ? 15 : 7;
      if (distance <= RULES.layoutWindow) {
        const match = nearby(floor, other);
        if (match.byTile) score += distance <= 2 ? 10 : 4;
        if (match.area > 0.9) score += 2400;
        if (match.area > 0.8) score += distance === 1 ? 220 : distance === 2 ? 42 : 10;
      }
    }
    return score;
  }

  const areaCounts = selected.map((shape, i) => selected.slice(Math.max(0, i - RULES.layoutWindow), i)
    .filter(other => nearby(shape.floor, other.floor).area > 0.8).length);
  function areaUpdate(index, candidate) {
    let earlier = 0, penalty = 0;
    const later = [];
    for (let j = Math.max(0, index - RULES.layoutWindow); j <= Math.min(rows.length - 1, index + RULES.layoutWindow); j++) {
      if (j === index) continue;
      const next = Number(nearby(candidate.floor, selected[j].floor).area > 0.8);
      if (j < index) earlier += next;
      else {
        const now = Number(nearby(selected[index].floor, selected[j].floor).area > 0.8);
        if (now === next) continue;
        const count = areaCounts[j] + next - now;
        later.push([j, count]);
        penalty += Number(count > 0) - Number(areaCounts[j] > 0);
      }
    }
    penalty += Number(earlier > 0) - Number(areaCounts[index] > 0);
    return { penalty, earlier, later };
  }

  let change = 0, bestChange = 0, best = selected.slice();
  for (let step = 0; step < rounds && variable.length; step++) {
    const index = variable[Math.floor(random() * variable.length)];
    const options = rows[index].options;
    const candidate = options[Math.floor(random() * options.length)];
    const previous = selected[index];
    if (candidate === previous) continue;
    const area = areaUpdate(index, candidate);
    const delta = cost(index, candidate) - cost(index, previous) + 230 * area.penalty;
    const temperature = 150 * (1 - step / rounds);
    if (delta > 0 && random() >= Math.exp(-delta / temperature)) continue;
    selected[index] = candidate;
    areaCounts[index] = area.earlier;
    for (const [j, count] of area.later) areaCounts[j] = count;
    total.set(previous.floor, total.get(previous.floor) - 1);
    total.set(candidate.floor, (total.get(candidate.floor) ?? 0) + 1);
    change += delta;
    if (change < bestChange) {
      bestChange = change;
      best = selected.slice();
    }
  }
  return best;
}

module.exports = { prepareBoard, verifyShape, otherPhaseWitness, provedClock, canWinBefore, floorResemblance, variants, pickShapes };
