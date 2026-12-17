'use strict';

// Check thaw modules on an existing fully specified deal before replacing
// the incumbent slot. The donor's observed minutes stay on the donor.
const E = require('../engine');
const P = require('./parts');
const { thawSets, inPile } = require('./ice_choices');
const { prepareBoard, verifyShape, otherPhaseWitness, canWinBefore, provedClock } = require('./diversify_piles');
const { rng } = require('./remix');

const budget = { nodes: 10000, ms: 35 };
const members = action => E.flatten([action]).sort((a, b) => a - b);
const keyOf = action => members(action).join(',');
const gameOf = board => E.game(board, { reserveCuts: false });

function offeredMelt(game, target, donor) {
  const sets = thawSets(game, target, { withinPile: true });
  if (sets.length < 2) return null;
  return { target, reference: donor.level, referenceDecision: donor.decision, hits: donor.hits, sets };
}

function addedTrap(original, revised, guide, module, witnesses, until) {
  const neighbours = [module.target, ...revised.iceNb[module.target]];
  const reach = new Set(neighbours.flatMap(tile => revised.faceTiles.get(revised.faces[tile])));
  const directlyRelated = action => members(action).some(tile => reach.has(tile));
  const targetIndex = guide.acts.findIndex(action => members(action).includes(module.target));
  const used = new Set(witnesses.flatMap(w => w.wrong));
  for (let index = 0; index <= targetIndex && Date.now() < until; index++) {
    const state = guide.states[index];
    if (witnesses.some(w => w.at === state.moves)) continue;
    const current = new Map(E.legal(revised, state).map(action => [keyOf(action), action]));
    for (const move of E.legal(original, state)) {
      if (!directlyRelated(move) || keyOf(move) === keyOf(guide.acts[index]) || members(move).some(id => used.has(id))) continue;
      const alternative = current.get(keyOf(move));
      if (alternative === undefined) continue;
      const before = E.step(original, state, move), after = E.step(revised, state, alternative);
      if (!before || !after || E.longest(revised, after, 4, 250).depth < 4) continue;
      if (E.winnable(revised, after, budget).result !== 'lose' || E.winnable(original, before, budget).result !== 'win') continue;
      return { at: state.moves, wrong: members(move), runway: 4, afterClock: state.clockTaken };
    }
  }
  return null;
}

function mix(board, witnesses, donors, { seed = board.level, wallMs = 1800, avoid = [], preserveAll = false } = {}) {
  const until = Date.now() + wallMs;
  const original = gameOf(board);
  const guide = E.trace(original, board.solution);
  if (!guide.ok) return { reason: 'hostRoute' };
  const random = rng(seed);
  const order = new Map(board.solution.map((id, i) => [id, i]));
  const openings = E.legal(original, E.start(original)).filter(Number.isInteger);
  const free = new Set(openings);
  const keyOrClock = new Set([board.clock.i, ...original.keys, ...original.keys2]);
  // Focus the graft on places reached during the trap, or the substantial
  // early finish. A late isolated appendage cannot create a qualifying mix.
  const sites = board.tiles.map((_, target) => {
    const step = order.get(target);
    if (step < 4 || step > .72 * board.tiles.length || original.down[target] || avoid.includes(target)) return null;
    const supports = original.iceNb[target].filter(id => order.get(id) < step);
    if (supports.length < 2 || !supports.some(id => inPile(original, id))) return null;
    const score = (keyOrClock.has(target) && free.has(target) ? 5 : 0) + (step < guide.clockEnd + 14 ? 1 : 0) + random() * 2;
    return { target, supports: supports.length, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  let alternatives = 0, choiceRejected = 0;
  for (const { target, supports } of sites) {
    for (const hits of [3, 2, 1]) {
      if (Date.now() >= until) return { reason: 'searchBudget', alternatives, choiceRejected };
      if (hits > supports || hits <= original.iceH[target]) continue;
      const donor = donors.find(row => row.hits === hits);
      if (!donor) continue;
      const design = { ...board, obst: { ...board.obst, ice: { ...board.obst.ice, [target]: hits } } };
      const game = gameOf(design);
      const module = offeredMelt(game, target, donor);
      if (!module) continue;
      alternatives++;
      const route = E.trace(game, design.solution);
      if (!route.ok || route.clockStart !== guide.clockStart || route.clockEnd !== guide.clockEnd) continue;
      const extra = addedTrap(original, game, route, module, witnesses, until);
      if (!extra) { choiceRejected++; continue; }
      const kept = witnesses.filter(witness => verifyShape(prepareBoard(design, [witness, extra]), design.tiles));
      if (!kept.length || (preserveAll && kept.length !== witnesses.length)) continue;
      const proved = [...kept, extra];
      const other = otherPhaseWitness(design, proved);
      if (other) proved.push(other);
      if (!proved.some(w => w.afterClock) || !proved.some(w => !w.afterClock)) continue;
      const clock = provedClock(board);
      if (clock === null || canWinBefore(design, design.tiles, clock) !== 'lose') continue;
      const initialKeys = [...game.keys, ...game.keys2];
      const available = new Set(E.legal(game, E.start(game)).filter(Number.isInteger));
      const openingGates = !available.has(board.clock.i) && initialKeys.every(id => !available.has(id));
      return { design, module, proof: proved, originalClock: clock, openingGates,
        alternatives, choiceRejected, sourceTiming: 'unmeasured' };
    }
  }
  return { reason: 'noProvedMix', alternatives, choiceRejected };
}

module.exports = { mix };

if (require.main === module) {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const Hard = require('../../../www/hard');
  const { catalogue } = require('./parts_range');
  const [tableFile, proofFile, sourceFile, outputFile, ...levels] = process.argv.slice(2);
  if (!outputFile || levels.some(level => !/^\d+$/.test(level))) {
    throw Error('Usage: warm_thaw_mix.js TABLE PROOF REPLAY_SOURCE OUTPUT [level ...]');
  }
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const table = vm.runInNewContext(fs.readFileSync(tableFile, 'utf8') + ';HARD_LEVELS');
  const { donors } = catalogue(read(sourceFile));
  const patterns = donors.flatMap(donor => donor.part.ice.filter(Boolean).map(hits => ({ ...donor, hits })));
  const proofs = read(proofFile).slots;
  const rows = [];
  for (const { level, proved: proof } of proofs) {
    if (!proof || (levels.length && !levels.includes(String(level)))) continue;
    let design = Hard.unpack(level, table.levels[level - table.from]);
    let witnesses = proof;
    const modules = [];
    const failures = [];
    let trial;
    for (let layer = 0; layer < 3; layer++) {
      trial = mix(design, witnesses, patterns, { seed: level * 37 + layer, wallMs: 2000,
        avoid: modules.map(module => module.target), preserveAll: layer > 0 });
      if (!trial.design) {
        failures.push(trial.reason);
        break;
      }
      design = trial.design;
      witnesses = trial.proof;
      modules.push(trial.module);
      rows.push({ level, ...trial, modules: modules.slice() });
    }
    console.log(JSON.stringify({ level, layers: modules.length, failures }));
  }
  fs.writeFileSync(outputFile, JSON.stringify({ rows }, null, 2) + '\n');
}
