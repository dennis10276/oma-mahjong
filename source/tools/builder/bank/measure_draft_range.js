'use strict';

// Measure an offline range and propose a layout-spacing experiment as a slot map.
// Usage: node measure_draft_range.js PACKED_DRAFT AUDIT_JSON > MEASUREMENT_JSON
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Hard = require('../../../www/hard');
const E = require('../engine');
const { outline, rng } = require('./remix');
const { overlap, RULES } = require('./ledger');
const { legacyJokerReservation: jokerReservation, spareFor } = require('./range');

const bands = [[350, 500], [501, 650], [651, 800], [801, 1000]];
const anchors = new Set([351, 501, 751, 999]);
const window = RULES.layoutWindow;

function floorMatches(rows) {
  const floors = [...new Set(rows.map(row => row.floor))];
  const cells = floors.map(floor => ({ cells: floor.split(';') }));
  const ids = new Map(floors.map((floor, index) => [floor, index]));
  return {
    positions: rows.map(row => ids.get(row.floor)),
    similar: cells.map(a => cells.map(b => overlap(a, b) > RULES.overlap)),
  };
}

function layoutStats(rows, start = 0, end = rows.length) {
  const { positions, similar } = floorMatches(rows);
  const counts = new Map();
  let nearby = 0, exact = 0, adjacent = 0, pairs = 0;
  for (let i = start; i < end; i++) {
    const floor = positions[i];
    counts.set(floor, (counts.get(floor) ?? 0) + 1);
    const previous = positions.slice(Math.max(0, i - window), i);
    const matches = previous.filter(other => similar[floor][other]).length;
    nearby += Number(matches > 0);
    exact += Number(previous.includes(floor));
    adjacent += Number(i > 0 && similar[floor][positions[i - 1]]);
    pairs += matches;
  }
  const tenth = rows.slice(start, end).filter(row => row.level % 10 === 0);
  const repeatTenth = tenth.filter((row, i) => row.floor === tenth[i - 1]?.floor).length;
  return {
    boards: end - start, outlines: counts.size, nearby, exact, adjacent, pairs, repeatTenth,
    frequency: [...counts.values()].sort((a, b) => b - a),
  };
}

function spreadLayouts(rows, { start = 0, proposals = 150000, seed = 12016 } = {}) {
  const { positions, similar } = floorMatches(rows);
  const groups = new Map();
  for (let i = start; i < rows.length; i++) {
    if (rows[i].fixed) continue;
    const group = rows[i].group;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(i);
  }
  const swappable = [...groups.values()].filter(group => group.length > 1);
  if (!swappable.length) return rows.slice();

  const random = rng(seed);
  const pick = values => values[Math.floor(random() * values.length)];
  const order = rows.map((_, i) => i);
  const swap = (values, a, b) => { [values[a], values[b]] = [values[b], values[a]]; };
  const last = rows.length - 1;
  const costs = rows.map((_, i) => i < start ? 0 : costAt(i));
  let score = costs.reduce((total, cost) => total + cost, 0);
  let bestScore = score, bestOrder = order.slice();

  function costAt(i) {
    let pairs = 0;
    for (let j = Math.max(0, i - window); j < i; j++) pairs += Number(similar[positions[i]][positions[j]]);
    return (pairs > 0 ? 16 : 0) + pairs + (similar[positions[i]][positions[i - 1]] ? 16 : 0);
  }

  const indexByLevel = new Map(rows.map((row, index) => [row.level, index]));
  function repeatsTenth(i) {
    const level = rows[i].level;
    if (level % 10 !== 0) return false;
    return [level - 10, level + 10].some(other => positions[indexByLevel.get(other)] === positions[i]);
  }

  for (let step = 0; step < proposals; step++) {
    const group = pick(swappable);
    const first = pick(group), second = pick(group);
    const a = Math.min(first, second), b = Math.max(first, second);
    if (positions[a] === positions[b]) continue;
    swap(positions, a, b);
    if (repeatsTenth(a) || repeatsTenth(b)) {
      swap(positions, a, b);
      continue;
    }

    // A swap only affects each slot and the twelve slots following it.
    const changed = [];
    for (let i = a; i <= Math.min(last, a + window); i++) changed.push(i);
    for (let i = Math.max(b, a + window + 1); i <= Math.min(last, b + window); i++) changed.push(i);
    const next = changed.map(costAt);
    const delta = next.reduce((sum, cost, index) => sum + cost - costs[changed[index]], 0);
    const temperature = 6 * (1 - step / proposals);
    if (delta > 0 && random() >= Math.exp(-delta / temperature)) {
      swap(positions, a, b);
      continue;
    }
    swap(order, a, b);
    changed.forEach((i, index) => { costs[i] = next[index]; });
    score += delta;
    if (score < bestScore) {
      bestScore = score;
      bestOrder = order.slice();
    }
  }
  return bestOrder.map(i => rows[i]);
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (!sorted.length) return null;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function medianOutlines(rows, span) {
  return median(rows.slice(span - 1).map((_, index) =>
    new Set(rows.slice(index, index + span).map(row => row.floor)).size));
}

function branchRunways(board, branches) {
  const game = E.game(board, { reserveCuts: false });
  const route = E.trace(game, board.solution);
  assert.ok(route.ok, 'Expected a winning route');
  return branches.map(({ at, wrong }) => {
    for (const state of route.states) {
      if (state.moves !== at) continue;
      const action = E.legal(game, state).find(move => typeof move === 'number'
        ? wrong.length === 1 && wrong[0] === move
        : wrong.length === 2 && wrong.every(tile => move.pair.includes(tile)));
      const next = action === undefined ? null : E.step(game, state, action);
      if (next) return E.longest(game, next, 8, 5000);
    }
    throw new Error('Cannot replay losing choice ' + wrong.join(',') + ' at move ' + at);
  });
}

function difficulty(rows) {
  return bands.map(([from, to]) => {
    const levels = rows.filter(row => row.level >= from && row.level <= to && Array.isArray(row.branches));
    return {
      from, to, boards: levels.length,
      clock: median(levels.map(row => row.clock)),
      clockTake: median(levels.map(row => row.take)),
      easyPairs: median(levels.map(row => row.easy)),
      trayWait: median(levels.map(row => row.wait)),
      provenMinimum: levels.filter(row => Number.isInteger(row.minimum)).length,
      oneFiveMoveBranch: levels.filter(row => row.runways.some(branch => branch.depth >= 5)).length,
      twoFiveMoveBranches: levels.filter(row => row.runways.every(branch => branch.depth >= 5)).length,
      fiveMoveBranchUnknown: levels.flatMap(row => row.runways).filter(branch => branch.depth < 5 && !branch.exact).length,
      beforeAndAfter: levels.filter(row => row.branches.some(branch => branch.afterClock) &&
        row.branches.some(branch => !branch.afterClock)).length,
    };
  });
}

function measure(table, evidence) {
  const from = bands[0][0], to = bands.at(-1)[1];
  const baseline = 250;
  const start = from - baseline;
  const rows = Array.from({ length: to - baseline + 1 }, (_, index) => {
    const level = baseline + index;
    const board = Hard.unpack(level, table.levels[level - table.from]);
    const joker = Boolean(jokerReservation(level));
    const band = bands.findIndex(([low, high]) => level >= low && level <= high);
    assert.equal(board.faces.includes(101), joker, 'Joker at ' + level);
    return { level, floor: outline(board), clock: board.clock?.n, tiles: board.tiles.length,
      group: `${band}/${level % 10 === 0}/${spareFor(level)}`,
      fixed: level < from || joker || anchors.has(level) };
  });
  assert.equal(evidence.details.length, to - from + 1);
  const audited = [];
  for (const [index, facts] of evidence.details.entries()) {
    const board = rows[start + index];
    assert.equal(board.level, facts.level);
    assert.equal(board.clock, facts.clock);
    if (jokerReservation(facts.level)) continue;
    assert.equal(board.tiles === 96, facts.level % 10 === 0);
    assert.equal(facts.branches.length, 2);
    const design = Hard.unpack(facts.level, table.levels[facts.level - table.from]);
    audited.push({ ...facts, runways: branchRunways(design, facts.branches) });
  }

  const candidate = spreadLayouts(rows, { start });
  assert.equal(new Set(candidate).size, rows.length);
  for (const [index, board] of rows.entries()) {
    assert.equal(board.group, candidate[index].group);
    if (board.fixed) assert.equal(board, candidate[index]);
  }
  const proposed = candidate.map((board, index) => ({ ...board, level: rows[index].level }));
  const originalStats = layoutStats(rows.slice(start));
  const proposedStats = layoutStats(proposed.slice(start));
  const windowSize = to - from + 1;
  const maxOccurrences = Math.ceil(windowSize / (window + 1));
  const candidateLayouts = new Map();
  for (const board of rows.slice(start)) candidateLayouts.set(board.floor, (candidateLayouts.get(board.floor) ?? 0) + 1);
  return {
    draftCommit: evidence.branchCommit,
    difficulty: difficulty(audited),
    reference250To349: layoutStats(rows.slice(0, start)),
    reference320To349: layoutStats(rows.slice(320 - baseline, start)),
    baseline350To380: layoutStats(rows.slice(start, start + 31)),
    original: originalStats,
    proposed: proposedStats,
    nearbyIncludingLevels338To349: [layoutStats(rows, start).nearby, layoutStats(proposed, start).nearby],
    medianOutlinesPer31Slots: {
      reference: medianOutlines(rows.slice(0, start), 31),
      original: medianOutlines(rows.slice(start), 31),
      proposed: medianOutlines(proposed.slice(start), 31),
    },
    minimumReplacementsForExactSpacing: [...candidateLayouts.values()].reduce((total, count) =>
      total + Math.max(0, count - maxOccurrences), 0),
    bands: bands.map(([low, high]) => ({
      from: low, to: high,
      nearby: [rows, proposed].map(all => layoutStats(all.slice(start), low - from, high - from + 1).nearby),
    })),
    order: candidate.slice(start).map(board => board.level),
  };
}

if (require.main === module) {
  const [tableFile, evidenceFile] = process.argv.slice(2);
  assert.ok(tableFile && evidenceFile, 'Expected PACKED_DRAFT and AUDIT_JSON');
  const table = vm.runInNewContext(fs.readFileSync(tableFile, 'utf8') + ';HARD_LEVELS');
  const evidence = JSON.parse(fs.readFileSync(evidenceFile, 'utf8'));
  console.log(JSON.stringify(measure(table, evidence), null, 2));
}

module.exports = { layoutStats, spreadLayouts, branchRunways, measure };
