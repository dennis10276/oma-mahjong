#!/usr/bin/env node
'use strict';
// A long run that builds five-minute mixes the way 379 was built (bare layout, new pictures everywhere, minutes of
// improving per board, hardening last), with the parts placed by place_together.js, and writes down every attempt so
// the patterns can be read afterwards (Dennis 2026-12-17: "use the CPUs ... build the same way and find patterns").
//   node mix_night.js --minutes trap-minutes-per-move.json --out folder [--bases bases.json] [--seed N] [--hours 8] [--job-minutes 8] [--iters 150] [--min-clock 20] [--max-clock 25] [--extra-parts 2]
// One process uses one core. Start several with different --seed into the same folder (run-mix-night.cmd does).
// folder/attempts-<seed>.jsonl: one line per attempt. folder/boards/: every board the builder returned, passed or not.
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const E = require('../engine.js');
const F = require('../footprint');
const P = require('./parts.js');
const { build } = require('./parts_build.js');
const { catalogue } = require('./parts_range');
const { denseEvidence } = require('./build_stacked_parts');
const { closeTwins } = require('./separate');
const { placeTogether } = require('./place_together');
const { fiveMinuteMixes, separateTwins } = require('./mix_together');
const { rng } = require('./remix');

const targets = { ordinaryTileFloor: true, bigTileFloor: true, requireSupportedLayout: true };
const idOf = donor => donor.level + '/' + donor.decision;

function attempt(mix, layout, players, { seed, wallMs, iters, twinsMs = 120000, minClock = 20, maxClock = 25 }) {
  const parts = mix.parts.map(donor => donor.part), started = Date.now();
  const record = { mix: mix.parts.map(idOf).join('+'), extraParts: mix.extras ?? 0, clockRange: [minClock, maxClock], sourceMinutes: mix.sourceMinutes, layout: layout.level, tiles: layout.tiles.length, seed,
    specials: mix.parts.map(donor => donor.part.key.filter(Boolean).length + Number(donor.part.clock.some(Boolean)) + donor.part.ice.filter(Boolean).length) };
  const bare = { tiles: layout.tiles, clock: { i: -1 }, obst: { keys: [] } };
  const [joint] = placeTogether(bare, parts, { limit: 1, seed });
  if (!joint) return { ...record, result: 'noPlace', ms: Date.now() - started };
  const minutesOf = (evidence, clockTake, floor) => denseEvidence(evidence, mix.parts, players, clockTake, floor);
  const built = build({ layout: { level: layout.level, tiles: layout.tiles }, parts, placements: joint.slots, seed, wallMs, iters,
    multipleDecisions: true, minClock, maxClock,
    scoreEvidence: (evidence, clockTake) => { const proof = minutesOf(evidence, clockTake, 0); return proof ? Math.min(...Object.values(proof.sourceMinutes)) : 0; } });
  Object.assign(record, { slots: joint.slots, twinScore: joint.score, result: built.fail || 'built', ms: Date.now() - started });
  if (!built.design) return record;
  let design = built.design;
  const touchingBefore = closeTwins(design).close.length;
  // The bare deal scatters pictures at random, so look-alikes touch. Move them apart while every part keeps biting.
  if (!built.fail && !closeTwins(design).meets) design = separateTwins(design, mix, players, joint.slots, { seed, wallMs: twinsMs }) ?? design;
  const route = E.trace(E.game(design), design.solution);
  const evidence = P.decisions(design, parts.map((part, i) => part.choice.map(tile => joint.slots[i][tile])));
  const proof = route.ok ? minutesOf(evidence, route.clockStart, 0) : null;
  const pairs = P.pairs(design, design.solution), waits = P.stays(design, design.solution);
  Object.assign(record, { design, clock: built.clock, clockTakenAt: route.clockStart,
    bites: parts.map((_, i) => evidence.filter(row => row.part === i && row.runway >= 3 && row.at < route.clockStart).map(row => row.at)),
    provedMinutes: proof?.sourceMinutes ?? null, fiveMinutes: Boolean(proof && Math.min(...Object.values(proof.sourceMinutes)) >= 5),
    easy: pairs?.easy ?? null, open: pairs?.open ?? null, secondWait: waits?.s2 ?? null, sameTwo: waits?.same ?? null, traySwitches: P.traySwitches(waits),
    twinsApart: closeTwins(design).meets, touching: closeTwins(design).close.length, touchingBefore,
    layoutOk: F.measureForBuild(design, { targets }).ok && !F.layoutFailure(design, { targets }), clockCorners: P.seen(design.tiles, design.clock.i) });
  if (mix.fresh != null) Object.assign(record, { fresh: idOf(mix.parts[mix.fresh]), freshName: mix.parts[mix.fresh].name, freshBites: record.bites[mix.fresh],
    ideaHolds: route.ok ? require('./new_traps').ideaHolds(design, parts[mix.fresh], joint.slots[mix.fresh]) : null });
  record.qualified = record.result === 'built' && record.fiveMinutes && record.twinsApart && record.layoutOk && record.clockCorners >= 1 && record.traySwitches && newTrapCounts(record);
  return record;
}

// Extra trap parts on top of a five-minute mix (Dennis 2026-12-17: "put extra trap parts on top and make it like 20-25"):
// small plain parts, which mix best, from levels the mix and the layout do not use.
// A new trap must bite, and an ice trap must still read as designed (new_traps.js ideaHolds); else the board does not count.
const newTrapCounts = record => record.fresh == null || (record.freshBites.length > 0 && record.ideaHolds !== false);

function withExtras(mix, plain, layout, random, most) {
  const extras = [], count = most > 0 ? 1 + Math.floor(random() * most) : 0;
  for (let tries = 0; tries < 40 && extras.length < count; tries++) {
    const donor = plain[Math.floor(random() * plain.length)];
    if (donor.level !== layout.level && ![...mix.parts, ...extras].some(other => other.level === donor.level)) extras.push(donor);
  }
  return extras.length ? { parts: [...mix.parts, ...extras], sourceMinutes: mix.sourceMinutes, extras: extras.length } : mix;
}

// One new trap idea on top (Dennis 2026-12-18: new traps that are "easily split in parts and mixable to other layouts").
// It adds no proved minutes: the five minutes stay with the measured parts. Mix rules hold: one clock, two keys, 30 part tiles.
const MOST_PART_TILES = 30;
function roomFor(mix, donor, layout) {
  const count = (donors, of) => donors.reduce((n, other) => n + of(other.part), 0);
  const clocks = part => Number(part.clock.some(Boolean)), keys = part => part.key.filter(Boolean).length, size = part => part.source.length;
  return donor.level !== layout.level && !mix.parts.some(other => other.level === donor.level) &&
    count([...mix.parts, donor], clocks) <= 1 && count([...mix.parts, donor], keys) <= 2 && count([...mix.parts, donor], size) <= MOST_PART_TILES;
}
// A run for new traps builds around the trap: the trap first, then a five-minute mix it fits in. (Mix first left about
// half the attempts of the night of 2026-12-19 without a new trap.)
function mixAround(mixes, fresh, layout, random) {
  const trap = fresh[Math.floor(random() * fresh.length)], fits = mixes.filter(mix => roomFor(mix, trap, layout));
  return fits.length ? { five: fits[Math.floor(random() * fits.length)], trap } : null;
}
function withFresh(mix, fresh, layout, random) {
  const fits = fresh.filter(donor => roomFor(mix, donor, layout));
  if (!fits.length) return mix;
  return { ...mix, parts: [...mix.parts, fits[Math.floor(random() * fits.length)]], fresh: mix.parts.length };
}

module.exports = { attempt, withExtras, withFresh, mixAround, newTrapCounts };

if (require.main === module) {
  const { values } = parseArgs({ options: { minutes: { type: 'string' }, bases: { type: 'string' }, out: { type: 'string' }, seed: { type: 'string', default: '1' },
    hours: { type: 'string', default: '8' }, 'job-minutes': { type: 'string', default: '8' }, iters: { type: 'string', default: '150' },
    'min-clock': { type: 'string', default: '20' }, 'max-clock': { type: 'string', default: '25' }, 'extra-parts': { type: 'string', default: '2' }, fresh: { type: 'string' }, 'twins-minutes': { type: 'string', default: '2' } } });
  if (!values.minutes || !values.out) throw Error('Use --minutes trap-minutes-per-move.json --out folder [--bases bases.json] [--seed N] [--hours 8] [--job-minutes 8] [--iters 150] [--fresh folder of idea boards] [--twins-minutes 2]');
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const { donors, players, layouts } = catalogue(read(values.minutes));
  const mixes = fiveMinuteMixes(donors, players);
  const plain = donors.filter(donor => donor.part.source.length >= 3 && donor.part.source.length <= 6 &&
    ![...donor.part.key, ...donor.part.lock, ...donor.part.clock, ...donor.part.ice].some(Boolean) &&
    players.some(player => (donor.measuredMs?.[player] ?? 0) >= 30000));
  // --fresh: one new trap part (new_traps.js) takes the place of one extra plain part
  const fresh = values.fresh ? require('./new_traps').freshDonors(values.fresh).donors : [];
  const hosts = layouts.map(layout => ({ level: layout.level, tiles: layout.tiles }))
    .concat(values.bases ? read(values.bases).bases.map(base => ({ level: base.trial, tiles: base.design.tiles })) : []);
  const seed = Number(values.seed), until = Date.now() + Number(values.hours) * 3600000, random = rng(seed * 7919 + 13);
  fs.mkdirSync(path.join(values.out, 'boards'), { recursive: true });
  const log = path.join(values.out, 'attempts-' + seed + '.jsonl');
  for (let job = 0; Date.now() < until; job++) {
    const layout = hosts[Math.floor(random() * hosts.length)], around = fresh.length ? mixAround(mixes, fresh, layout, random) : null;
    const five = around ? around.five : mixes[Math.floor(random() * mixes.length)];
    const extended = withExtras(five, plain, layout, random, Math.max(0, Number(values['extra-parts']) - Number(fresh.length > 0)));
    let mix = around ? withFresh(extended, [around.trap], layout, random) : extended;
    if (around && mix.fresh == null) mix = withFresh(five, [around.trap], layout, random);   // the extra part left no room: the trap goes before it
    if (mix.parts.some(donor => donor.level === layout.level)) continue;   // never a part on its own level's layout
    const jobSeed = Math.floor(random() * 1e9);
    const wallMs = Math.min(Number(values['job-minutes']) * 60000, until - Date.now());
    const { design, ...line } = attempt(mix, layout, players, { seed: jobSeed, wallMs, iters: Number(values.iters), twinsMs: Number(values['twins-minutes']) * 60000,
      minClock: Number(values['min-clock']), maxClock: Number(values['max-clock']) });
    if (design) {
      line.board = 'boards/' + seed + '-' + job + '.json';
      fs.writeFileSync(path.join(values.out, line.board), JSON.stringify({ ...line, design }) + '\n');
    }
    fs.appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), ...line }) + '\n');
    console.log(JSON.stringify({ job, mix: line.mix, layout: line.layout, result: line.result, clock: line.clock?.n, five: line.fiveMinutes, qualified: line.qualified, minutes: Math.round(line.ms / 6000) / 10 }));
  }
}
