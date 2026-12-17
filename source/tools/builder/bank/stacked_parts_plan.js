'use strict';

// Draft recipes only. Source minutes are measured on the donor levels.
const fs = require('node:fs');
const P = require('./parts');
const { catalogue } = require('./parts_range');
const { jokerReservation, spareFor } = require('./range');
const { outline, rng } = require('./remix');
const { overlap, RULES } = require('./ledger');

const bands = [[350, 387], [388, 424], [425, 462], [463, 500]];
const idOf = part => part.level + '/' + part.decision;
const roundMinutes = value => Math.round(value * 100) / 100;
const sorted = values => values.slice().sort((a, b) => a - b);
const percentile = (values, fraction) => values[Math.floor((values.length - 1) * fraction)];

function sourceTotals(parts, players) {
  const distinct = new Map(parts.map(part => [idOf(part), part]));
  return Object.fromEntries(players.map(player => [
    player,
    roundMinutes([...distinct.values()].reduce((sum, part) => sum + (part.minutes[player] ?? 0), 0)),
  ]));
}

function compositionRate(parts, players) {
  const distinct = [...new Map(parts.map(part => [idOf(part), part])).values()];
  return Object.fromEntries(players.map(player => {
    const observed = distinct.filter(part => part.removals?.[player] > 0 && Number.isFinite(part.measuredMs?.[player]));
    const removals = observed.reduce((n, part) => n + part.removals[player], 0);
    const minutes = observed.reduce((n, part) => n + part.measuredMs[player] / 60000, 0);
    return [player, removals ? +(minutes / removals).toFixed(4) : null];
  }));
}

function measuredTotals(parts, players) {
  return sourceTotals(parts.map(part => ({ ...part, minutes: Object.fromEntries(players.map(player => [
    player, (part.measuredMs?.[player] ?? 0) / 60000,
  ])) })), players);
}

function collectCombinations(donors, players, minSourceMinutes, dense) {
  const tiny = donors.filter(donor => donor.part.source.length >= 3 && donor.part.source.length <= 11);
  const random = rng(1216350);
  const pick = rows => rows[Math.floor(random() * rows.length)];
  const all = new Map();
  function add(parts) {
    if (new Set(parts.map(part => part.level)).size !== parts.length) return;
    if (dense && (parts.filter(donor => donor.part.clock?.some(Boolean)).length > 1 ||
      parts.reduce((keys, donor) => keys + (donor.part.key?.filter(Boolean).length ?? 0), 0) > 2)) return;
    const key = parts.map(idOf).sort().join('|');
    if (all.has(key)) return;
    const totals = (dense ? measuredTotals : sourceTotals)(parts, players);
    if (players.every(player => totals[player] > 0 && totals[player] >= minSourceMinutes)) {
      const rates = dense ? compositionRate(parts, players) : null;
      if (!dense || Object.values(rates).every(Number.isFinite)) all.set(key, { key, parts, totals, rates });
    }
  }
  for (const [i, a] of tiny.entries()) {
    for (const b of tiny.slice(i + 1)) add([a, b]);
  }
  if (minSourceMinutes > 0) {
    // Strong choices for the two players may come from different donors. Those
    // rare triples can be missed by a random sample even in the current archive.
    const minutes = tiny.map(part => players.map(player => dense ? (part.measuredMs?.[player] ?? 0) / 60000 : part.minutes[player] ?? 0));
    for (let a = 0; a < tiny.length - 2; a++) for (let b = a + 1; b < tiny.length - 1; b++) {
      if (tiny[a].level === tiny[b].level) continue;
      for (let c = b + 1; c < tiny.length; c++) {
        if (players.every((_, i) => roundMinutes(minutes[a][i] + minutes[b][i] + minutes[c][i]) >= minSourceMinutes)) {
          add([tiny[a], tiny[b], tiny[c]]);
        }
      }
    }
  } else if (tiny.length >= 3) {
    for (let i = 0; i < 36000; i++) add([pick(tiny), pick(tiny), pick(tiny)]);
  }
  if (dense) {
    const strongest = (player, read, count) => tiny.filter(part => part.removals?.[player] > 0)
      .sort((a, b) => read(b, player) - read(a, player)).slice(0, count);
    const compact = [...new Set(players.flatMap(player => [
      ...strongest(player, (part, p) => part.minutesPerMove?.[p] ?? 0, 12),
      ...strongest(player, (part, p) => part.minutes[p] ?? 0, 8),
    ]))];
    for (let a = 0; a < compact.length - 3; a++) for (let b = a + 1; b < compact.length - 2; b++) {
      for (let c = b + 1; c < compact.length - 1; c++) for (let d = c + 1; d < compact.length; d++) {
        const parts = [compact[a], compact[b], compact[c], compact[d]];
        if (players.every(player => roundMinutes(parts.reduce((sum, part) => sum + (part.measuredMs?.[player] ?? 0) / 60000, 0)) >= minSourceMinutes)) add(parts);
      }
    }
  }
  return [...all.values()];
}

function disjointPlacements(options) {
  const chosen = [];
  function match(index, occupied) {
    if (index === options.length) return true;
    for (const slots of options[index]) {
      if (slots.some(slot => occupied.has(slot))) continue;
      chosen[index] = slots;
      if (match(index + 1, new Set([...occupied, ...slots]))) return true;
    }
    return false;
  }
  return match(0, new Set()) ? chosen : null;
}

const combinationId = parts => parts.map(idOf).sort().join('|');

function placeRecipes(rows, bases, donors, bandAlternatives = [], dense = false) {
  const source = new Map(donors.map(donor => [idOf(donor), donor.part]));
  const cache = new Map();
  const used = new Set(dense ? [] : rows.filter(row => row.parts).map(row => combinationId(row.parts)));
  function places(base, donor, anchored = false) {
    const key = base.trial + ':' + idOf(donor) + ':' + anchored;
    const part = source.get(idOf(donor));
    const allowed = anchored ? (index, slot) => {
      if (part.clock[index]) return slot === base.design.clock.i;
      if (slot === base.design.clock.i) return false;
      if (part.key[index]) return base.design.obst?.keys?.includes(slot);
      return !base.design.obst?.keys?.includes(slot);
    } : null;
    if (!cache.has(key)) cache.set(key, P.places(base.design.tiles, part, 12, 31, new Set(), 18000, allowed));
    return cache.get(key);
  }
  let lastBig = null;
  return rows.map(row => {
    if (row.jokerDraft) {
      if (row.level % 10 === 0) lastBig = null;
      return row;
    }
    const big = row.level % 10 === 0;
    const eligible = bases.filter(base => (base.design.tiles.length === 96) === big);
    const order = eligible.slice().sort((a, b) => Number(a.trial !== row.base) - Number(b.trial !== row.base));
    const band = bands.findIndex(([from, to]) => row.level >= from && row.level <= to);
    const alternates = bandAlternatives[band] ?? [];
    const planned = row.parts ? [{ parts: row.parts, totals: row.sourceMinutes, rates: row.sourceMinutesPerMove }] : [];
    if (!planned.length && (!dense || !alternates.length)) return row;
    for (const candidate of [...planned, ...alternates]) {
      const key = candidate.key ?? (dense ? combinationId(candidate.parts) : null);
      if (used.has(key)) continue;
      for (const anchor of candidate.rates ? [true, false] : [false]) for (const base of order) {
        if (big && base.trial === lastBig) continue;
        const placements = disjointPlacements(candidate.parts.map(donor => places(base, donor, anchor)));
        if (!placements) continue;
        if (big) lastBig = base.trial;
        if (key) used.add(key);
        const parts = candidate.parts.map(({ level, decision }) => ({ level, decision }));
        return { level: row.level, spare: row.spare ?? spareFor(row.level), parts, sourceMinutes: candidate.totals,
          base: base.trial, placements, status: 'geometryFit',
          ...(candidate.rates ? { sourceMinutesPerMove: candidate.rates, anchored: anchor } : {}) };
      }
    }
    if (big) lastBig = null;
    return { ...row, status: 'placementShortage' };
  });
}

function alternativesFor(combinations, medians, players) {
  const distance = recipe => players.reduce((sum, player) => sum +
    ((recipe.totals[player] - medians[player]) / Math.max(1, medians[player])) ** 2, 0) - density(recipe);
  return combinations.map(recipe => ({ recipe, distance: distance(recipe) }))
    .sort((a, b) => a.distance - b.distance).slice(0, 900).map(row => row.recipe);
}

function bandMedians(selected, players, read) {
  return Object.fromEntries(players.map(player => {
    const xs = sorted(selected.map(recipe => read(recipe)[player]));
    return [player, xs.length ? (xs[Math.floor(xs.length / 2)] + xs[Math.floor((xs.length - 1) / 2)]) / 2 : null];
  }));
}

const density = recipe => recipe.rates ? Object.values(recipe.rates).reduce((sum, rate) => sum + rate, 0) : 0;

function plan(donors, bases, players, { checkGeometry = false, minSourceMinutes = 0, dense = false } = {}) {
  if (players.length !== 2) throw Error('Expected evidence for two players');
  if (!Number.isFinite(minSourceMinutes) || minSourceMinutes < 0) throw Error('Expected a nonnegative source-minute floor');
  const hosts = bases.map(base => ({ trial: base.trial, big: base.design.tiles.length === 96,
    cells: outline(base.design).split(';') }));
  const combinations = collectCombinations(donors, players, minSourceMinutes, dense);
  const values = players.map(player => sorted(combinations.map(recipe => recipe.totals[player])));
  const scale = values.map(xs => percentile(xs, .9) || 1);
  const used = new Set(), recent = [], slots = [], summaries = [], uses = new Map();
  const rank = recipe => players.reduce((sum, player, index) => sum + recipe.totals[player] / scale[index], 0);
  for (const [band, [from, to]] of bands.entries()) {
    const levels = Array.from({ length: to - from + 1 }, (_, index) => from + index);
    const target = values.map(xs => percentile(xs, [.68, .80, .90, .975][band]));
    const count = levels.filter(level => !jokerReservation(level)).length;
    const previous = summaries.at(-1)?.medians;
    const chosen = combinations.filter(recipe => !used.has(recipe.key) && (!dense || !previous ||
      players.every(player => recipe.totals[player] > (previous[player] ?? 0)))).map(recipe => {
      const gap = players.reduce((sum, player, index) =>
        sum + ((recipe.totals[player] - target[index]) / scale[index]) ** 2, 0);
      const below = players.reduce((sum, player, index) =>
        sum + Math.max(0, ((previous?.[player] ?? 0) - recipe.totals[player]) / scale[index]), 0);
      return { recipe, score: gap + below * 3 - density(recipe) + (recipe.parts.length === (band < 2 ? 2 : 3) ? 0 : .012) };
    }).sort((a, b) => a.score - b.score || a.recipe.key.localeCompare(b.recipe.key))
      .slice(0, count).map(row => row.recipe).sort((a, b) => rank(a) - rank(b));
    const selected = [];
    for (const level of levels) {
      const joker = jokerReservation(level);
      if (joker) {
        slots.push({ ...joker, status: 'retainedJoker' });
        continue;
      }
      const lastBig = recent.findLast(other => other.big);
      const eligible = hosts.filter(host => host.big === (level % 10 === 0)).map(host => {
        const penalty = recent.reduce((sum, other, index) =>
          sum + (overlap(host, other) > RULES.overlap ? 1 + index / 12 : 0), 0);
        return { host, score: penalty + .3 * (uses.get(host.trial) ?? 0) +
          (host.big && lastBig?.trial === host.trial ? 12 : 0) };
      }).sort((a, b) => a.score - b.score || a.host.trial - b.host.trial);
      const host = eligible[0]?.host;
      if (!host || !chosen.length) {
        slots.push({ level, status: 'shortage', reason: host ? 'no timed composition' : 'no base with correct size' });
        continue;
      }
      const recipe = chosen.shift();
      used.add(recipe.key);
      selected.push(recipe);
      uses.set(host.trial, (uses.get(host.trial) ?? 0) + 1);
      recent.push(host);
      if (recent.length > RULES.layoutWindow) recent.shift();
      slots.push({ level, status: 'recipe', base: host.trial, spare: spareFor(level),
        parts: recipe.parts.map(({ level, decision }) => ({ level, decision })), sourceMinutes: recipe.totals,
        ...(recipe.rates ? { sourceMinutesPerMove: recipe.rates } : {}) });
    }
    const medians = bandMedians(selected, players, recipe => recipe.totals);
    summaries.push({ from, to, recipes: selected.length, medians });
  }
  if (!checkGeometry) return { combinations: combinations.length, bands: summaries, rows: slots };
  const fallback = summaries.map((band, index) => {
    const previous = summaries[index - 1]?.medians;
    const eligible = dense && previous ? combinations.filter(recipe =>
      players.every(player => recipe.totals[player] > (previous[player] ?? 0))) : combinations;
    const target = Object.fromEntries(players.map(player => [player, band.medians[player] ?? previous?.[player] ?? minSourceMinutes]));
    return alternativesFor(eligible, target, players);
  });
  const rows = placeRecipes(slots, bases, donors, fallback, dense);
  for (const band of summaries) {
    const fits = rows.filter(row => row.level >= band.from && row.level <= band.to && row.status === 'geometryFit');
    band.geometryFits = fits.length;
    band.fitMedians = bandMedians(fits, players, row => row.sourceMinutes);
  }
  return { combinations: combinations.length, bands: summaries, rows };
}

module.exports = { disjointPlacements, placeRecipes, plan, sourceTotals, measuredTotals, compositionRate };
if (require.main === module) {
  const args = process.argv.slice(2);
  const dense = args.includes('--dense');
  const [evidenceFile, baseFile, output, minimum = '0'] = args.filter(arg => arg !== '--dense');
  if (!output) throw Error('Usage: stacked_parts_plan.js REPLAY_EVIDENCE TEN_BASES OUTPUT [MIN_SOURCE_MINUTES_PER_PLAYER] [--dense]');
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const { donors, players } = catalogue(read(evidenceFile));
  const bases = read(baseFile).bases;
  const result = plan(donors, bases, players, { checkGeometry: true, minSourceMinutes: Number(minimum), dense });
  fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ combinations: result.combinations, bands: result.bands }));
}
