'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { isMainThread, Worker, workerData } = require('node:worker_threads');
const E = require('../engine');
const F = require('../footprint');
const P = require('./parts');
const { catalogue, selectEvidence } = require('./parts_range');
const { build } = require('./parts_build');
const { closeTwins } = require('./separate');
const { sourceTotals, measuredTotals, compositionRate } = require('./stacked_parts_plan');
const { jokerReservation } = require('./range');
const { thawSets } = require('./ice_choices');
const { canWinBefore } = require('./diversify_piles');

const targets = { ordinaryTileFloor: true, bigTileFloor: true, requireSupportedLayout: true };
// Approved trials 385 and 386 reached a winning clock in 23 and 21 moves.
const APPROVED_CLOCK_FLOOR = 21;
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));

function creditComposition(evidence, donors, players, clockTake) {
  const delayed = evidence.filter(row => row.at < clockTake && row.runway >= 3);
  const first = selectEvidence(delayed, donors, players);
  if (!first) return null;
  const third = delayed.find(row => first.every(w => w.part !== row.part && w.at !== row.at &&
    w.wrong.every(tile => !row.wrong.includes(tile))));
  const matched = third ? [...first, third] : first;
  const parts = matched.map(row => ({ ...row, level: donors[row.part].level, decision: donors[row.part].decision,
    minutes: donors[row.part].minutes }));
  return { parts, sourceMinutes: sourceTotals(parts, players) };
}

function denseEvidence(evidence, donors, players, clockTake, minimum = 5) {
  const choices = donors.map((donor, part) => evidence.filter(row => row.part === part && row.at < clockTake && row.runway >= 3)
    .map(row => ({ ...row, level: donor.level, decision: donor.decision, minutes: donor.minutes,
      removals: donor.removals, measuredMs: donor.measuredMs })));
  let best = null, bestScore = 0;
  function visit(index, proof) {
    if (index === choices.length) {
      if (proof.length < 2) return;
      const sourceMinutes = measuredTotals(proof, players);
      const score = Math.min(...Object.values(sourceMinutes));
      if (score >= minimum && score > bestScore) {
        bestScore = score;
        best = { parts: proof, sourceMinutes, sourceMinutesPerMove: compositionRate(proof, players) };
      }
      return;
    }
    visit(index + 1, proof);
    for (const offer of choices[index]) {
      if (proof.some(old => old.at === offer.at || old.wrong.some(tile => offer.wrong.includes(tile)))) continue;
      visit(index + 1, [...proof, offer]);
    }
  }
  visit(0, []);
  return best;
}

function competingThaw(design, candidates, game = E.game(design)) {
  return candidates.some(tile => thawSets(game, tile, { withinPile: true }).length >= 2);
}

function attempt(recipe, base, donors, players, { seed, wallMs }) {
  if (jokerReservation(recipe.level) || recipe.status !== 'geometryFit') return { reason: 'unavailableRecipe' };
  const layout = { ...base, level: recipe.base };
  const dense = Boolean(recipe.sourceMinutesPerMove);
  const scoreEvidence = dense ? (evidence, clockTake) => {
    const proof = denseEvidence(evidence, donors, players, clockTake, 0);
    return proof ? Math.min(...Object.values(proof.sourceMinutes)) : 0;
  } : null;
  const built = build({ layout, parts: donors.map(row => row.part), placements: recipe.placements,
    minClock: APPROVED_CLOCK_FLOOR, maxClock: 25, spare: recipe.spare, seed, wallMs, iters: 24,
    multipleDecisions: true, scoreEvidence });
  if (built.fail) return { reason: built.fail };
  const design = built.design;
  const route = E.trace(E.game(design), design.solution);
  const timed = route.ok && (dense ? denseEvidence : creditComposition)(built.evidence, donors, players, route.clockStart);
  if (!timed) return { reason: 'unprovedTimedChoices' };
  if (dense && !competingThaw(design, [design.clock.i, ...design.obst.keys,
    ...timed.parts.flatMap(row => built.parts[row.part].slots)])) return { reason: 'noCompetingThawInPile' };
  if (dense && canWinBefore(design, design.tiles, APPROVED_CLOCK_FLOOR) !== 'lose') return { reason: 'shortClockUnproved' };
  if (!F.measureForBuild(design, { targets }).ok || F.layoutFailure(design, { targets }) ||
      P.seen(design.tiles, design.clock.i) < 2) return { reason: 'geometry' };
  const proof = timed.parts.map(row => ({ ...row, slots: built.parts[row.part].slots }));
  const output = { design, minimum: built.clock.min, proof, sourceMinutes: timed.sourceMinutes,
    ...(dense ? { sourceMinutesPerMove: timed.sourceMinutesPerMove } : {}) };
  return closeTwins(design).meets ? { ...output, accepted: true } : { ...output, reason: 'closeTwins' };
}

function run({ jobs, evidenceFile, baseFile, output, seed, wallMs }) {
  const { donors, players } = catalogue(read(evidenceFile));
  const { bases } = read(baseFile);
  for (const recipe of jobs) {
    const base = bases.find(row => row.trial === recipe.base)?.design;
    const parts = recipe.parts.map(part => donors.find(row => row.level === part.level && row.decision === part.decision));
    if (!base || parts.some(part => !part)) throw Error('Missing source or base for level ' + recipe.level);
    const file = path.join(output, recipe.level + '.json');
    const found = attempt(recipe, base, parts, players, { seed: seed + recipe.level, wallMs });
    const record = { level: recipe.level, base: recipe.base, recipe, accepted: false, ...found };
    const temporary = file + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify(record) + '\n');
    fs.renameSync(temporary, file);
    console.log(JSON.stringify({ level: record.level, accepted: record.accepted, reason: record.reason }));
  }
}

module.exports = { creditComposition, denseEvidence, competingThaw, APPROVED_CLOCK_FLOOR };
if (require.main === module && !isMainThread) run(workerData);
else if (require.main === module) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    workers: { type: 'string', default: '1' },
    'wall-ms': { type: 'string', default: '2700' },
    seed: { type: 'string', default: '1217' },
  } });
  const [planFile, evidenceFile, baseFile, output] = positionals;
  const [workers, wallMs, seed] = [values.workers, values['wall-ms'], values.seed].map(Number);
  if (!output || ![workers, wallMs, seed].every(Number.isSafeInteger) || workers < 1 || workers > 12 || wallMs < 1) {
    throw Error('Usage: build_stacked_parts.js PLAN ARCHIVE TEN_BASES OUT [--workers N] [--wall-ms N] [--seed N]');
  }
  const jobs = read(planFile).rows.filter(row => row.status === 'geometryFit');
  fs.mkdirSync(output, { recursive: false });
  for (let worker = 0; worker < workers; worker++) {
    const assigned = jobs.filter((_, index) => index % workers === worker);
    if (!assigned.length) continue;
    new Worker(__filename, { workerData: { jobs: assigned, evidenceFile, baseFile, output, seed, wallMs } })
      .on('error', error => { console.error(error); process.exitCode = 1; });
  }
}
