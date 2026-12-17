'use strict';
// Make a playable offline range from checked prototypes. This is separate
// from launch qualification and never writes to the live level table.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine');
const P = require('./parts');
const F = require('../footprint');
const L = require('../../../www/layouts');
const Hard = require('../../../www/hard');
const { canonicalBody } = require('./launch_audit');
const { legacyJokerReservation: jokerReservation, spareFor } = require('./range');
const { outline, rng } = require('./remix');
const { overlap, RULES } = require('./ledger');
const { solvePosition } = require('./lab_solver');

const phone = { targets: { ordinaryTileFloor: true, bigTileFloor: true, requireSupportedLayout: true } };
const hasJoker = d => d.faces.some(f => f === 101 || f === 63);
const isTenth = d => d.tiles.length === 96;
const activeKeys = d => [...(d.obst?.keys ?? []), ...(d.obst?.keys2 ?? [])];

function ordinaryFacts(d) {
  if (hasJoker(d) || !d.clock || d.clock.n < 1 || d.clock.n > 30 || !P.seen(d.tiles, d.clock.i)) return null;
  if (d.tiles.some(t => t[2] > 2) || d.down.some(i => d.obst?.ice?.[i]) ||
      !F.measureForBuild(d, phone).ok || F.layoutFailure(d, phone)) return null;
  if (!isTenth(d) && (d.tiles.length < 72 || d.tiles.length > 88 || d.tiles.length % 2)) return null;
  const game = E.game(d, { reserveCuts: false });
  const trace = E.trace(game, d.solution);
  if (!trace.ok || !trace.clockStart) return null;
  const pairs = P.pairs(d, d.solution);
  const waits = P.stays(d, d.solution);
  return { game, trace, open: pairs.open, easy: pairs.easyPicks / Math.max(pairs.picks, 1), wait: waits.s2 };
}

function iceOptions(d, facts) {
  const { game, trace } = facts;
  const neighbors = L.iceNeighbors(game.tiles);
  const exclude = new Set([d.clock.i, ...d.down, ...activeKeys(d)]);
  const firstFree = new Map();
  const early = [], late = [];
  for (const [at, action] of trace.acts.entries()) {
    const state = trace.states[at];
    for (const i of state.alive.keys()) {
      if (state.alive[i] && !firstFree.has(i) && L.isFree(i, state.alive, game.nb)) firstFree.set(i, state);
    }
    for (const tile of E.flatten([action])) {
      if (exclude.has(tile)) continue;
      const already = firstFree.get(tile);
      if (!already || already === state) continue;
      const initial = d.obst?.ice?.[tile] ?? 0;
      const earlier = neighbors[tile].filter(i => !already.alive[i]).length;
      const before = neighbors[tile].filter(i => !state.alive[i]).length;
      // Give a tile an actual new dependency while retaining the witnessed route.
      for (let hits = Math.max(initial, earlier) + 1; hits <= Math.min(3, before); hits++) {
        (state.clockTaken ? late : early).push({ tile, hits });
      }
    }
  }
  return { early, late };
}

function alterDeal(d, facts, seed, max) {
  const { early, late } = iceOptions(d, facts);
  const earlySet = new Set(facts.trace.acts.slice(0, facts.trace.states.findIndex(s => s.clockTaken)).flatMap(a => E.flatten([a])));
  const sets = new Map();
  d.faces.forEach((face, i) => {
    if (!sets.has(face)) sets.set(face, []);
    sets.get(face).push(i);
  });
  const special = new Set([d.clock.i, ...activeKeys(d)]);
  const rewires = [...sets.values()].filter(ids => ids.length === 2 && ids.some(i => earlySet.has(i)) && !ids.some(i => special.has(i)));
  const latePairs = [...sets.values()].filter(ids => ids.length === 2 && ids.every(i => !earlySet.has(i) && !special.has(i)));
  const variants = [], seen = new Set();
  const random = rng(seed);
  const sample = values => values[Math.floor(random() * values.length)];
  for (let i = 0; i < max * 9 && variants.length < max; i++) {
    const earlyIce = sample(early);
    const lateIce = sample(late);
    const faces = d.faces.slice();
    const ice = { ...d.obst?.ice };
    const changes = [];
    if (earlyIce) {
      ice[earlyIce.tile] = earlyIce.hits;
      changes.push(earlyIce.tile);
    }
    if (lateIce) {
      ice[lateIce.tile] = lateIce.hits;
      changes.push(lateIce.tile);
    }
    const a = sample(earlyIce && i % 2 ? latePairs : rewires), b = sample(latePairs);
    if (a && b && a !== b) {
      const t = a.find(x => !earlySet.has(x)) ?? a[1], u = sample(b);
      [faces[t], faces[u]] = [faces[u], faces[t]];
      changes.push(t, u);
    }
    if (!changes.length) continue;
    const variant = { ...d, faces, obst: { ...d.obst, ice } };
    const key = JSON.stringify([ice, faces]);
    if (seen.has(key)) continue;
    seen.add(key);
    const game = E.game(variant, { reserveCuts: false });
    if (E.trace(game, d.solution).ok) {
      variants.push(variant);
      continue;
    }
    // A changed pair can require a different finish. Keep the known opening
    // and only accept when the engine finds and replays the new finish.
    const steps = facts.trace.states.findIndex(s => s.clockTaken);
    const opening = E.flatten(facts.trace.acts.slice(0, steps));
    const prefix = E.trace(game, opening, { complete: false });
    if (!prefix.ok || !prefix.clockStart) continue;
    const tail = E.winnable(game, prefix.states.at(-1), { nodes: 3500, ms: 45 });
    if (tail.result !== 'win') continue;
    const solution = opening.concat(E.flatten(tail.path));
    if (E.trace(game, solution).ok) variants.push({ ...variant, solution });
  }
  return variants;
}

function assemble(library, fixed, installed) {
  const bodyKeys = new Set(installed.map(canonicalBody));
  const rows = new Map();
  const addFixed = record => {
    const { level, design } = record;
    assert.ok(!rows.has(level) && level >= 350 && level <= 1000, 'Invalid fixed level ' + level);
    const joker = jokerReservation(level);
    assert.equal(hasJoker(design), Boolean(joker), 'Wrong type at ' + level);
    assert.ok(design.clock?.n <= 30 && P.seen(design.tiles, design.clock.i) > 0, 'Unreadable clock at ' + level);
    if (joker) {
      assert.equal(record.jokerDraft, joker.jokerDraft, 'Wrong Joker prototype at ' + level);
      assert.equal(design.tiles.length, joker.jokerTiles, 'Wrong Joker prototype size at ' + level);
      assert.equal(design.faces.filter(f => f === 101).length, 1, 'Expected one Joker at ' + level);
      const result = solvePosition(design, { alive: design.tiles.map(() => 1), tray: [], moves: 0 });
      assert.equal(result.status, 'win', 'Unproved Joker draft ' + level);
      record = { ...record, route: result.route };
    } else assert.ok(ordinaryFacts(design), 'Invalid fixed draft ' + level);
    const body = canonicalBody(design);
    assert.ok(!bodyKeys.has(body), 'Duplicate fixed draft ' + level);
    bodyKeys.add(body);
    rows.set(level, { ...record, body, family: outline(design), mode: joker ? 'joker' : 'retained' });
  };
  for (const record of fixed) addFixed(record);

  const pools = { ordinary: [], tenth: [] };
  for (const [index, record] of library.entries()) {
    const { design } = record, facts = ordinaryFacts(design);
    if (!facts) continue;
    const pool = pools[isTenth(design) ? 'tenth' : 'ordinary'];
    const host = canonicalBody(design);
    const choiceCount = record.evidence?.length ?? 0;
    const diversity = record.card?.trap?.type ?? record.recipe?.method ?? record.source;
    const append = (d, mode) => {
      const body = canonicalBody(d);
      if (bodyKeys.has(body)) return;
      const actual = mode === 'prototype' ? facts : ordinaryFacts(d);
      if (!actual) return;
      bodyKeys.add(body);
      const quality = 4 - Math.min(actual.open, 5) * .65 - actual.wait + Math.min(choiceCount, 3) * .25;
      // This is a relative drafting signal. Report it separately from timing.
      const clockWork = actual.trace.clockStart;
      pool.push({ design: d, body, family: outline(d), host, mode, evidence: record.evidence ?? [],
        ...(record.novel ? { novel: record.novel } : {}),
        ...(record.recipe ? { recipe: record.recipe } : {}),
        diversity, clockWork, easyPairShare: actual.easy, quality, source: record.source });
    };
    append(design, 'prototype');
    for (const variant of alterDeal(design, facts, 1009 + index * 7919, isTenth(design) ? 12 : 16)) append(variant, 'variant');
  }

  const used = new Set();
  const uses = new Map();
  const similar = new Map();
  function similarOutline(a, b) {
    if (a === b) return true;
    const key = a < b ? a + '|' + b : b + '|' + a;
    if (!similar.has(key)) {
      similar.set(key, overlap({ cells: a.split(';') }, { cells: b.split(';') }) > RULES.overlap);
    }
    return similar.get(key);
  }
  function pick(level) {
    const pool = pools[level % 10 === 0 ? 'tenth' : 'ordinary'];
    const nearby = [...rows.values()].filter(r => Math.abs(r.level - level) <= RULES.layoutWindow);
    const previousTenth = rows.get(level - 10);
    const fraction = (level - 350) / 650;
    const targetEasyPairs = .38 - .18 * fraction;
    const targetClockWork = 11 + 12 * fraction;
    let best = null, bestScore = -Infinity;
    for (const candidate of pool) {
      if (used.has(candidate.body)) continue;
      const count = uses.get(candidate.host) || 0;
      let repeats = 0;
      let news = 0;
      for (const other of nearby) {
        const distance = Math.abs(level - other.level);
        if (similarOutline(candidate.family, other.family)) repeats += 2 / distance;
        if (other.host === candidate.host || (distance <= 2 && other.diversity && other.diversity === candidate.diversity)) news += 1 / distance;
      }
      if (level % 10 === 0 && previousTenth?.family === candidate.family) repeats += 8;
      const clockFit = Math.abs(candidate.clockWork - targetClockWork) / 5;
      const pairFit = Math.abs(candidate.easyPairShare - targetEasyPairs) * 11;
      const jitter = parseInt(candidate.body.slice(level % 32, level % 32 + 3), 16) / 4096;
      const score = candidate.quality - 18 * repeats - 10 * news - clockFit - pairFit - count * .31 + jitter * .1 +
        (candidate.mode === 'prototype' ? 1.4 : 0);
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    const candidate = best;
    if (!candidate) return null;
    used.add(candidate.body);
    uses.set(candidate.host, (uses.get(candidate.host) || 0) + 1);
    const proposed = candidate.clockWork + spareFor(level);
    const d = candidate.design;
    const tightened = proposed > d.clock.n ? d : { ...d, clock: { ...d.clock, n: proposed } };
    const design = E.trace(E.game(tightened), tightened.solution).ok ? tightened : d;
    return { ...candidate, level, layout: candidate.family, design };
  }
  for (let level = 350; level <= 1000; level++) {
    if (rows.has(level)) continue;
    assert.ok(!jokerReservation(level), 'Missing assigned Joker at ' + level);
    const row = pick(level);
    assert.ok(row, 'Playable draft pool exhausted at ' + level);
    rows.set(level, row);
  }
  return [...rows.values()].sort((a, b) => a.level - b.level);
}

function packedRange(table, rows) {
  const levels = table.levels.slice(0, 350 - table.from);
  const ratingModels = table.ratingModels?.slice(0, levels.length);
  for (const { level, design } of rows) {
    assert.equal(level, table.from + levels.length);
    const packed = Hard.pack({ ...design, solution: hasJoker(design) ? null : design.solution, info: { rate: 0, strong: 0 } });
    const decoded = Hard.unpack(level, packed);
    for (const field of ['tiles', 'faces', 'down', 'clock']) assert.deepEqual(decoded[field], design[field], field + ' at ' + level);
    const blockers = design.obst ?? {};
    for (const field of ['keys', 'locks', 'keys2', 'locks2']) assert.deepEqual(decoded.obst?.[field] ?? [], blockers[field] ?? [], field + ' at ' + level);
    assert.deepEqual(decoded.obst?.ice ?? {}, blockers.ice ?? {}, 'Ice at ' + level);
    assert.deepEqual(decoded.gold, design.gold || [], 'Gold at ' + level);
    if (!hasJoker(design)) assert.ok(E.replay(decoded, decoded.solution).ok, 'Packed route ' + level);
    levels.push(packed);
    if (ratingModels) ratingModels.push('strong');
  }
  return { ...table, levels, ...(ratingModels ? { ratingModels } : {}) };
}

function main([baseFile, libraryFile, fixedFile, out]) {
  if (!out) throw Error('Use: assemble_range_drafts.js CURRENT_TABLE LIBRARY_JSON FIXED_JSON OUTPUT_DIRECTORY');
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const table = vm.runInNewContext(fs.readFileSync(baseFile, 'utf8') + ';HARD_LEVELS');
  const installed = table.levels.slice(0, 350 - table.from).map((row, i) => Hard.unpack(i + table.from, row));
  const rows = assemble(read(libraryFile), read(fixedFile), installed);
  const pack = packedRange(table, rows);
  fs.mkdirSync(out, { recursive: true });
  const draftFile = path.join(out, 'levels-hard.draft.js');
  const draftWarning = '/* Offline draft for 350–1000. Solve routes verified. Release qualification is pending. */';
  fs.writeFileSync(draftFile, draftWarning + '\nconst HARD_LEVELS = ' + JSON.stringify(pack) + ';\n');
  fs.writeFileSync(path.join(out, 'drafts.json'), JSON.stringify(rows));
  console.log(JSON.stringify({ boards: rows.length, joker: rows.filter(r => r.mode === 'joker').map(r => r.level),
    changedDeals: rows.filter(r => r.mode === 'variant').length, shapes: new Set(rows.map(r => r.family)).size }));
}

module.exports = { assemble, packedRange };
if (require.main === module) main(process.argv.slice(2));
