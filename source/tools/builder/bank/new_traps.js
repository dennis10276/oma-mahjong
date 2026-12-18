'use strict';
// New trap ideas as parts (Dennis 2026-12-18: "make a few good new traps ... easily split in parts and mixable to other
// layouts"). A proven idea board (hand.js: design + the designed wrong moves in spec.baits) becomes donors in the form
// parts_range.catalogue() makes, with no measured minutes: only Dennis's and Blind's play on a board gives those.
// Design: hub updates/level-builder/new-traps-design.md.
//   node new_traps.js <folder of *.board.json>   -> counts and one line per donor
const fs = require('node:fs'), path = require('node:path');
const E = require('../engine.js'), P = require('./parts.js');
const clone = value => JSON.parse(JSON.stringify(value));

// For each wrong move (a list of one or two tiles): the moment on the stored route, before the clock, where it is open,
// loses, and leaves the longest play. Nothing for a move that never loses.
function wrongMoves(design, takes, { budget = { nodes: 60000, ms: 3000 } } = {}) {
  const rows = P.decisions(design, takes, { budget }), game = E.game(clone(design)), moves = [];
  for (const [index, tiles] of takes.entries()) {
    const best = rows.filter(row => row.part === index).sort((a, b) => b.runway - a.runway || a.at - b.at)[0];
    if (!best) continue;
    for (const { state } of P.routeSteps(game, design.solution)) {
      if (state.moves !== best.at) continue;
      moves.push({ tiles, runway: best.runway,
        before: { alive: [...state.alive], tray: [...state.tray], moves: state.moves, clockTaken: state.clockTaken } });
      break;
    }
  }
  return moves;
}

function freshDonors(dir, { firstLevel = 20000, maxTiles = 11 } = {}) {
  const donors = [], skipped = { noWrongMoves: 0, neverLoses: 0, tooBig: 0 };
  const files = fs.readdirSync(dir).filter(file => file.endsWith('.board.json')).sort();
  for (const [index, file] of files.entries()) {
    const { spec, design } = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), level = firstLevel + index;
    const takes = [...new Map((spec?.baits || []).filter(bait => Array.isArray(bait.take)).map(bait => [bait.take.join(), bait.take])).values()];
    if (!takes.length || !design?.solution) { skipped.noWrongMoves++; continue; }
    const moves = wrongMoves(design, takes);
    if (!moves.length) { skipped.neverLoses++; continue; }
    for (const move of moves) {
      const part = P.cut(design, { tiles: move.tiles, minutes: 0, before: move.before }, { level });
      if (part.source.length < 3 || part.source.length > maxTiles) { skipped.tooBig++; continue; }
      donors.push({ level, decision: takes.indexOf(move.tiles), name: file.replace('.board.json', ''), title: spec.title || null,
        tiles: move.tiles, minutes: {}, runway: move.runway, part, fresh: true });
    }
  }
  return { donors, skipped };
}

module.exports = { wrongMoves, freshDonors };

if (require.main === module) {
  const { donors, skipped } = freshDonors(process.argv[2]);
  for (const donor of donors) {
    const count = list => list.filter(Boolean).length;
    console.log(JSON.stringify({ id: donor.level + '/' + donor.decision, name: donor.name, title: donor.title, tiles: donor.part.source.length, runway: donor.runway,
      ice: count(donor.part.ice), keys: count(donor.part.key), locks: count(donor.part.lock), clock: donor.part.clock.some(Boolean), faceDown: count(donor.part.down) }));
  }
  console.log(JSON.stringify({ donors: donors.length, boards: new Set(donors.map(donor => donor.name)).size, skipped }));
}
