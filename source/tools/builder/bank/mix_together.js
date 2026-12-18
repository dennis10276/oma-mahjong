#!/usr/bin/env node
'use strict';
// Mix three or four timed trap parts of 250-349 on one host board so that together they stand for more than five
// minutes for each player (Dennis 2026-12-16: "All the trapp pieces together should be more time then the original.
// The 5 minutes at least right?"). place_together.js chooses where the parts go.
//   fiveMinuteMixes(donors, players)      -> every triple and quad of small parts whose source minutes reach the floor
//   screen(host, mix, players, options)   -> a winnable deal where the parts that bite still reach the floor, or a reason
//   qualify(host, mix, players, screened) -> that deal through the builder's own gates (parts_build.js build)
// Source minutes are measured on the donor levels. A new board's minutes come from playing that exact board.
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const E = require('../engine.js');
const F = require('../footprint');
const P = require('./parts.js');
const { build, dress } = require('./parts_build.js');
const { catalogue } = require('./parts_range');
const { denseEvidence } = require('./build_stacked_parts');
const { openingSpecials } = require('./harden.js');
const { closeTwins, separate, tradeAfterClock } = require('./separate');
const FAIR = require('./fairness.js');
const { placeTogether } = require('./place_together');
const { rng } = require('./remix');

const FLOOR_MINUTES = 5, MIN_CLOCK = 15, MAX_CLOCK = 30, MAX_OPEN = 1, MAX_EASY = 0.4;   // parts-design.md, Dennis OK 2026-12-14
const targets = { ordinaryTileFloor: true, bigTileFloor: true, requireSupportedLayout: true };
const idOf = donor => donor.level + '/' + donor.decision;
const keyOf = mix => mix.parts.map(idOf).join('+');
const clone = value => JSON.parse(JSON.stringify(value));

function fiveMinuteMixes(donors, players, { floor = FLOOR_MINUTES, maxTiles = 24 } = {}) {
  const small = donors.filter(d => d.part.source.length >= 3 && d.part.source.length <= 11 &&
    players.some(player => (d.measuredMs?.[player] ?? 0) >= 30000));
  const minutes = small.map(d => players.map(player => (d.measuredMs?.[player] ?? 0) / 60000));
  const clocks = small.map(d => Number(d.part.clock.some(Boolean))), keys = small.map(d => d.part.key.filter(Boolean).length);
  const reaches = chosen => players.every((_, p) => chosen.reduce((sum, i) => sum + minutes[i][p], 0) >= floor);
  const mixes = [];
  (function extend(chosen, from) {
    if (chosen.length >= 3) {
      const totals = players.map((_, p) => chosen.reduce((sum, i) => sum + minutes[i][p], 0));
      // a fourth part joins only when no three of the four reach the floor
      const needed = chosen.length === 3 || chosen.every(left => !reaches(chosen.filter(i => i !== left)));
      if (totals.every(total => total >= floor) && needed) {
        mixes.push({ parts: chosen.map(i => small[i]),
          sourceMinutes: Object.fromEntries(players.map((player, p) => [player, Math.round(totals[p] * 100) / 100])) });
      }
    }
    if (chosen.length === 4 || (chosen.length === 3 && reaches(chosen))) return;
    for (let i = from; i < small.length; i++) {
      if (chosen.some(j => small[j].level === small[i].level)) continue;
      if (chosen.reduce((n, j) => n + clocks[j], clocks[i]) > 1 || chosen.reduce((n, j) => n + keys[j], keys[i]) > 2) continue;
      if (chosen.reduce((n, j) => n + small[j].part.source.length, small[i].part.source.length) > maxTiles) continue;
      extend([...chosen, i], i + 1);
    }
  })([], 0);
  return mixes;
}

function screen(host, mix, players, { seed = 1, joints = 3, deals = 6, minClock = MIN_CLOCK, maxClock = MAX_CLOCK } = {}) {
  const parts = mix.parts.map(donor => donor.part), random = rng(seed), reasons = {};
  const miss = why => { reasons[why] = (reasons[why] || 0) + 1; };
  const placed = placeTogether(host, parts, { limit: joints, seed });
  if (!placed.length) return { reason: 'noPlace' };
  for (const { slots } of placed) for (let deal = 0; deal < deals; deal++) {
    const design = dress(host.tiles, parts.map((part, i) => ({ part, slots: slots[i] })), random, 0, host.faces, host);
    if (!design) { miss('noDeal'); continue; }
    const shortest = E.clockShortest(E.game(clone(design)), { nodes: 120000, ms: 2500 });
    if (!shortest || shortest.unsure) { miss('noClockRoute'); continue; }
    if (shortest.k < minClock || shortest.k > maxClock) { miss('clock'); continue; }
    design.clock.n = shortest.k;
    const game = E.game(clone(design)), win = E.winnable(game, E.start(game), { nodes: 200000, ms: 4000 });
    if (win.result !== 'win') { miss('noWin'); continue; }
    design.solution = E.flatten(win.path);
    const route = E.trace(game, design.solution);
    const evidence = P.decisions(design, parts.map((part, i) => part.choice.map(tile => slots[i][tile])),
      { budget: { nodes: 20000, ms: 1500 }, until: Date.now() + 8000 });
    const proof = denseEvidence(evidence, mix.parts, players, route.clockStart, FLOOR_MINUTES);
    if (!proof) { miss('underFiveMinutes'); continue; }
    const pairs = P.pairs(design, design.solution);
    if (!pairs || pairs.open > MAX_OPEN || pairs.easyPicks > pairs.picks * MAX_EASY) { miss('easyPairs'); continue; }
    // harden.js could not gate a free clock or key afterwards without losing the parts, so ask for it here
    const opening = openingSpecials(design);
    if (opening.clockFree || opening.freeKeys.length || !FAIR.keysApart(design).ok) { miss('freeAtStart'); continue; }
    return { design, slots, clock: shortest.k, proof, pairs, reasons };
  }
  return { reason: Object.entries(reasons).sort((a, b) => b[1] - a[1])[0][0], reasons };
}

// Move look-alike pictures apart (separate.js) while every proved part keeps biting and the clock stays where it is.
// Dennis 2026-12-18: "for 350+ we want 1 spare clock move max": the shown number is the shortest way or one move more.
const MAX_SPARE = 1;
const clockTight = (design, shortest, spare = MAX_SPARE) => Boolean(shortest) && !shortest.unsure && shortest.k <= design.clock.n && design.clock.n - shortest.k <= spare;

function separateTwins(design, mix, players, slots, { seed, wallMs }) {
  const minimum = E.clockShortest(E.game(clone(design)), { nodes: 180000, ms: 4000 })?.k;
  const choices = mix.parts.map((donor, i) => donor.part.choice.map(tile => slots[i][tile]));
  const validateWith = spare => candidate => {
    const route = E.trace(E.game(candidate), candidate.solution);
    if (!route.ok) return { ok: false, why: 'route' };
    const shortest = E.clockShortest(E.game(clone(candidate)), { nodes: 180000, ms: 850 });
    if (!clockTight(candidate, shortest, spare)) return { ok: false, why: 'clock' };
    const evidence = P.decisions(candidate, choices, { budget: { nodes: 20000, ms: 1500 }, until: Date.now() + 8000 });
    if (!denseEvidence(evidence, mix.parts, players, route.clockStart, FLOOR_MINUTES)) return { ok: false, why: 'parts' };
    const pairs = P.pairs(candidate, candidate.solution), waits = P.stays(candidate, candidate.solution);
    if (!pairs || pairs.open > MAX_OPEN || pairs.easyPicks > pairs.picks * MAX_EASY || !waits || waits.s2 >= 0.6) return { ok: false, why: 'tray' };
    return FAIR.guessFree(candidate, { ms: 950 }).result === 'yes' ? { ok: true } : { ok: false, why: 'guess' };
  };
  // Dennis 2026-12-18: first trade touching tiles with tiles taken after the clock (part tiles keep their picture), then the general pass.
  // The shown clock number stays. First only trades that keep it the shortest way; if that fails, once more with one spare move
  // (a loose trade taken early can end in a dead end, so the tight pass goes first).
  for (let spare = 0; spare <= MAX_SPARE; spare++) {
    const validate = validateWith(spare), started = Date.now();
    const traded = tradeAfterClock(design, { validate, protect: slots.flat(), wallMs: wallMs / 3 }).design;
    if (closeTwins(traded).meets) return traded;
    const repair = separate(traded, { seed, peek: true, k: minimum, validate, wallMs: Math.max(1500, wallMs - (Date.now() - started)) });
    if (repair.validated && repair.after.meets) return repair.design;
  }
  return null;
}

function qualify(host, mix, players, screened, { seed = 1, wallMs = 150000, iters = 16 } = {}) {
  const started = Date.now();
  const parts = mix.parts.map(donor => donor.part);
  const keepMinutes = (evidence, clockTake) => {
    const proof = denseEvidence(evidence, mix.parts, players, clockTake, 0);
    return proof ? Math.min(...Object.values(proof.sourceMinutes)) : 0;
  };
  // half the time for the builder's own gates, the rest for moving look-alike pictures apart
  const built = build({ layout: host, parts, seed, wallMs: wallMs / 2, iters, multipleDecisions: true, minClock: MIN_CLOCK, maxClock: MAX_CLOCK,
    scoreEvidence: keepMinutes, initial: { design: screened.design, parts: mix.parts.map((donor, i) => ({ level: donor.level, slots: screened.slots[i] })) } });
  if (built.fail) return { reason: built.fail };
  let design = built.design;
  if (!closeTwins(design).meets) {
    design = separateTwins(design, mix, players, screened.slots, { seed, wallMs: Math.max(3500, wallMs - (Date.now() - started)) });
    if (!design) return { reason: 'closeTwins', design: built.design };
  }
  const route = E.trace(E.game(design), design.solution);
  const evidence = P.decisions(design, mix.parts.map((donor, i) => donor.part.choice.map(tile => screened.slots[i][tile])));
  const proof = route.ok && denseEvidence(evidence, mix.parts, players, route.clockStart, FLOOR_MINUTES);
  if (!proof) return { reason: 'underFiveMinutesAfterGates', design };
  if (!F.measureForBuild(design, { targets }).ok || F.layoutFailure(design, { targets })) return { reason: 'layout', design };
  if (P.seen(design.tiles, design.clock.i) < 1) return { reason: 'hiddenClock', design };
  return { accepted: true, design, clock: design.clock.n, proof, slots: screened.slots, pairs: P.pairs(design, design.solution) };
}

module.exports = { fiveMinuteMixes, screen, qualify, separateTwins, clockTight };

if (require.main === module) {
  const { values } = parseArgs({ options: { minutes: { type: 'string' }, bases: { type: 'string' }, out: { type: 'string' },
    seed: { type: 'string', default: '1' }, 'wall-ms': { type: 'string', default: '120000' }, qualify: { type: 'boolean' } } });
  if (!values.minutes || !values.bases || !values.out) {
    throw Error('Use --minutes trap-minutes-per-move.json --bases bases.json --out folder [--seed N] [--wall-ms N] [--qualify]');
  }
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const { donors, players } = catalogue(read(values.minutes));
  const hosts = read(values.bases).bases.filter(base => base.design.solution);
  const mixes = fiveMinuteMixes(donors, players);
  const seed = Number(values.seed), until = Date.now() + Number(values['wall-ms']);
  fs.mkdirSync(values.out, { recursive: true });
  const save = (name, record) => fs.writeFileSync(path.join(values.out, name), JSON.stringify(record) + '\n');
  const tally = {};
  if (values.qualify) {
    for (const name of fs.readdirSync(values.out).filter(file => /^screened-/.test(file)).sort()) {
      const target = name.replace('screened-', 'qualified-');
      if (Date.now() >= until) break;
      // several runs may share the folder: the first to create the file owns that board
      try { fs.writeFileSync(path.join(values.out, target), '{"claimed":true}\n', { flag: 'wx' }); } catch { continue; }
      const record = read(path.join(values.out, name));
      const mix = mixes.find(row => keyOf(row) === record.mix), host = hosts.find(base => base.trial === record.host);
      const result = qualify({ ...host.design, level: host.trial }, mix, players, record, { seed, wallMs: Math.min(150000, until - Date.now()) });
      save(target, { mix: record.mix, host: record.host, sourceMinutes: mix.sourceMinutes, ...result });
      console.log(JSON.stringify({ mix: record.mix, host: record.host, accepted: !!result.accepted, reason: result.reason, clock: result.clock }));
    }
  } else {
    const random = rng(seed);
    while (Date.now() < until) {
      const mix = mixes[Math.floor(random() * mixes.length)], host = hosts[Math.floor(random() * hosts.length)];
      const name = 'screened-' + keyOf(mix).replaceAll('/', '_') + '-on-' + host.trial + '.json';
      if (fs.existsSync(path.join(values.out, name))) continue;
      const found = screen(host.design, mix, players, { seed: Math.floor(random() * 1e9) });
      tally[found.reason || 'screened'] = (tally[found.reason || 'screened'] || 0) + 1;
      if (found.design) save(name, { mix: keyOf(mix), host: host.trial, sourceMinutes: mix.sourceMinutes, ...found });
    }
    console.log(JSON.stringify({ mixes: mixes.length, hosts: hosts.length, tally }));
  }
}
