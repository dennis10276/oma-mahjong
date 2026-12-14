'use strict';
// Remix a live trap for a new level: mirrored (and where possible restacked) geometry, new pictures and a
// fresh exact clock. Accepted only when the clock count is unchanged and every choice that caught a real
// player (its recorded position and tiles) still turns a winnable position into a lost one, the two keys are not
// easy together, and the clock can be reached without guessing where a hidden partner lies (fairness.js).
const E = require('../engine.js'), G = require('./compact_geometry.js'), F = require('../footprint.js');
const DT = require('./detower.js'), FAIR = require('./fairness.js'), { MAX_CLOCK } = require('../clock_limit.js');

const clone = x => JSON.parse(JSON.stringify(x));
const BUDGET = { nodes: 400000, ms: 10000 };
const SHAPES = [[7, 6], [6, 7], [6, 6], [7, 7], [5, 8], [8, 5]];
const JOKER = 101;

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), s ^= s >>> 16) >>> 0) / 4294967296;
}
const shuffle = (xs, r) => { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// The floor outline, the same for a board and its mirror images.
function outline(design) {
  const floor = design.tiles.filter(t => t[2] === 0);
  const keys = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => {
    const pts = floor.map(([x, y]) => [x * sx, y * sy]);
    const mx = Math.min(...pts.map(p => p[0])), my = Math.min(...pts.map(p => p[1]));
    return pts.map(([x, y]) => (x - mx) + ',' + (y - my)).sort().join(';');
  });
  return keys.sort()[0];
}

function mirror(design) {
  const xs = design.tiles.map(t => t[0]), lo = Math.min(...xs), hi = Math.max(...xs);
  return { ...clone(design), tiles: design.tiles.map(([x, y, z]) => [lo + hi - x, y, z]) };
}

// Does the recorded choice still lose from the position it was made in?
function stillLoses(design, { tiles, before }) {
  if (!tiles?.length || !before) return false;
  const g = E.game(clone(design));
  const s = { alive: Uint8Array.from(before.alive), tray: before.tray.slice(), moves: before.moves, clockTaken: !!before.clockTaken };
  if (E.winnable(g, s, BUDGET).result !== 'win') return false;
  let next;
  try { next = E.step(g, s, tiles.length === 2 ? { pair: tiles } : tiles[0]); } catch { return false; }
  if (!next) return true;   // the choice ends the try at once (tray full or clock gone)
  return E.winnable(g, next, BUDGET).result === 'lose';
}

function permutePictures(design, r) {
  const ids = [...new Set(design.faces)].filter(f => f !== JOKER).sort((a, b) => a - b);
  let to = shuffle(ids, r);
  if (to.every((f, i) => f === ids[i])) to = ids.slice(1).concat(ids[0]);
  const map = new Map(ids.map((f, i) => [f, to[i]]));
  return { ...design, faces: design.faces.map(f => map.get(f) ?? f) };
}

function candidates(design, level, seed) {
  const out = [], base = mirror(design);
  for (const [rows, cols] of SHAPES) for (const win of G.enumerateWindows(base, rows, cols).slice(0, 4)) {
    const tiles = G.buildRestackedTiles(base, level, win, { seed, extraCount: 0, useStripShift: false });
    if (tiles) out.push({ design: tiles, restacked: true });
  }
  out.push({ design: base, restacked: false });
  return out;
}

function remix(source, { seed = 1, spare = 0, avoid = [], wallMs = 60000 } = {}) {
  const start = Date.now(), failures = {}, fail = why => { failures[why] = (failures[why] || 0) + 1; };
  const min = E.clockShortest(E.game(clone(source.design)), BUDGET);
  if (!min || min.unsure || !Number.isInteger(min.k)) return { fail: 'sourceClockUnproven', failures };
  if (min.k + spare > MAX_CLOCK) return { fail: 'clockOver' + MAX_CLOCK, failures, clock: { min: min.k } };
  const r = rng(seed * 7919 + source.level);
  for (const c of shuffle(candidates(source.design, source.level, seed), r).sort((a, b) => b.restacked - a.restacked)) {
    if (Date.now() - start > wallMs) return { fail: 'remixBudget', failures };
    const d = { ...source.design, ...c.design, tiles: c.design.tiles };
    const key = outline(d);
    if (avoid.includes(key)) { fail('avoidedOutline'); continue; }
    if (!F.measureForBuild(d, { targets: { ordinaryTileFloor: true, bigTileFloor: true } }).ok) { fail('phoneSize'); continue; }
    if (d.tiles.some((t, i) => !DT.supportedAt(d.tiles, t, i))) { fail('unsupported'); continue; }
    if (!FAIR.keysApart(d).ok) { fail('keysTogether'); continue; }      // Dennis 2026-12-14: keys not easy together
    const k = E.clockShortest(E.game(clone(d)), BUDGET);
    if (!k || k.unsure || k.k !== min.k) { fail('clockCountChanged'); continue; }
    if (!(source.fatal || []).every(f => stillLoses(d, f))) { fail('trapLost'); continue; }
    const out = permutePictures({ ...d, clock: { ...d.clock, n: min.k + spare } }, r);
    const g = E.game(clone(out)), w = E.winnable(g, E.start(g), BUDGET);
    if (w.result !== 'win') { fail('notWinnable'); continue; }
    const gf = FAIR.guessFree(out).result;                              // Dennis 2026-12-14: thinking, not guessing
    if (gf !== 'yes') { fail(gf === 'no' ? 'guess' : 'guessUnproven'); continue; }
    return { design: { ...out, solution: E.flatten(w.path) }, outline: key, clock: { min: min.k, n: min.k + spare },
      restacked: c.restacked, failures };
  }
  return { fail: 'noRemix', failures, clock: { min: min.k } };
}

module.exports = { remix, outline, stillLoses, mirror, permutePictures, rng };
