'use strict';

// Write a playable offline table. The previous table supplies coverage while
// the replay-backed replacements are being built. This CLI cannot deploy it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Hard = require('../../../www/hard');
const E = require('../engine');
const { seen } = require('./parts');
const { jokerReservation } = require('./range');
const { solvePosition } = require('./lab_solver');
const { canonicalBody } = require('./launch_audit');

const first = 350;
const last = 500;
const isJoker = face => face === 101 || face === 63;

function slotIssue(level, board) {
  const reservation = jokerReservation(level);
  const jokers = board.faces.filter(isJoker).length;
  if (reservation && jokers !== 1) return 'missingJoker';
  if (!reservation && jokers) return 'unscheduledJoker';
  const count = board.tiles.length;
  if (reservation) return count === reservation.jokerTiles ? null : 'tileCount';
  if (level % 10 === 0) return count === 96 ? null : 'tileCount';
  return count >= 72 && count <= 88 && count % 2 === 0 ? null : 'tileCount';
}

function packRange(baseline, jokers, replacements) {
  const rows = new Map();
  for (const row of [...jokers, ...replacements]) {
    assert.ok(row.level >= first && row.level <= last && !rows.has(row.level), 'Repeated or invalid slot ' + row.level);
    rows.set(row.level, row);
  }
  const levels = baseline.levels.slice(0, last + 1 - baseline.from);
  assert.equal(levels.length, last + 1 - baseline.from, 'Expected historical offline coverage through 500');
  // The retired slot 399 used to contain a Joker. Move the ordinary draft
  // displaced at 475 into that opening unless a new draft fills it.
  const fallback = new Map([[399, 475]]);
  const bodyKeys = new Set(levels.slice(0, first - baseline.from)
    .map((packed, i) => canonicalBody(Hard.unpack(baseline.from + i, packed))));
  const jokerRoutes = [];
  for (let level = first; level <= last; level++) {
    const index = level - baseline.from;
    const row = rows.get(level);
    const reservation = jokerReservation(level);
    assert.ok(!reservation || row?.route?.length, 'Missing Joker route at ' + level);
    if (row) levels[index] = Hard.pack({ ...row.design, solution: reservation ? null : row.design.solution,
      info: { rate: 0, strong: 0 } });
    else if (fallback.has(level)) levels[index] = baseline.levels[fallback.get(level) - baseline.from];
    const design = Hard.unpack(level, levels[index]);
    assert.equal(slotIssue(level, design), null, 'Invalid slot ' + level);
    assert.ok(design.clock?.n <= 30 && seen(design.tiles, design.clock.i) >= 2, 'Clock at ' + level);
    const body = canonicalBody(design);
    assert.ok(!bodyKeys.has(body), 'Repeated board at ' + level);
    bodyKeys.add(body);
    if (reservation) {
      const guide = row.route.map(step => step.tap);
      const proof = solvePosition({ ...design, solution: guide },
        { alive: design.tiles.map(() => 1), tray: [], moves: 0 }, { nodes: 1, ms: 500 });
      assert.equal(proof.status, 'win', 'Packed Joker route at ' + level);
      jokerRoutes.push({ level, jokerDraft: reservation.jokerDraft, source: row.id, gate: row.gate,
        proof: row.proof, route: proof.route });
    } else {
      assert.ok(E.trace(E.game(design, { reserveCuts: false }), design.solution).ok, 'Packed ordinary route at ' + level);
    }
  }
  const ratingModels = baseline.ratingModels?.slice(0, levels.length);
  return { table: { ...baseline, levels, ...(ratingModels ? { ratingModels } : {}) }, jokerRoutes };
}

module.exports = { packRange, slotIssue };
if (require.main === module) {
  const [baselineFile, jokerFile, ordinaryFile, output] = process.argv.slice(2);
  assert.ok(output, 'Usage: pack_stacked_range.js BASELINE JOKERS ORDINARY OUT_DIRECTORY');
  const baseline = vm.runInNewContext(fs.readFileSync(baselineFile, 'utf8') + ';HARD_LEVELS');
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const replacements = read(ordinaryFile);
  const { table, jokerRoutes } = packRange(baseline, read(jokerFile), replacements);
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'levels-hard.draft.js'),
    '/* Offline 350–500 build with verified win routes. Timing and final qualification are pending. */\n' +
    'const HARD_LEVELS = ' + JSON.stringify(table) + ';\n');
  fs.writeFileSync(path.join(output, 'joker-routes.json'), JSON.stringify(jokerRoutes, null, 2) + '\n');
  console.log(JSON.stringify({ range: [first, last], ordinaryReplacements: replacements.length,
    jokers: jokerRoutes.map(row => row.level) }));
}
