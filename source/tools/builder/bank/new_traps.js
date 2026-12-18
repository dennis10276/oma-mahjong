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

// A hand-written trap (*.part.json): tiles by name with a picture letter, what lies on what, what lies left of what, the
// wrong move. It names its own melters: on a host the builder makes the ice thicker for every other melter (parts_build.js).
// row: [['P', 'K']] = P lies in the row above K (same layer, next row on the screen); such a tile melts without having to go anyway.
// first: the tiles the route must take before the wrong tile and no later than the clock (default: every frozen tile; [] = no order).
// waiting: pictures that already wait in the tray when the trap is met (the builder puts one tile of each earlier on the route).
//   { name, title, tiles: { F: { picture: 'a', ice: 1 }, R: { picture: 'b' } }, on: [['R', 'F']], side: [['S', 'F']], wrong: ['S'] }
function partOf(recipe, level, file) {
  const names = Object.keys(recipe.tiles), specs = Object.values(recipe.tiles), pictures = [...new Set(specs.map(spec => spec.picture))];
  const at = name => { const index = names.indexOf(name); if (index < 0) throw Error(file + ': no tile named ' + name); return index; };
  const flag = key => specs.map(spec => Boolean(spec[key]));
  const waits = picture => { const index = pictures.indexOf(picture); if (index < 0) throw Error(file + ': no tile has the waiting picture ' + picture); return index; };
  return { level, minutes: 0, source: names.map((_, index) => index),
    on: (recipe.on || []).map(pair => pair.map(at)), side: (recipe.side || []).map(pair => pair.map(at)), choice: recipe.wrong.map(at),
    labels: specs.map(spec => pictures.indexOf(spec.picture)), tray: (recipe.waiting || []).map(waits), down: flag('down'), ice: specs.map(spec => spec.ice || 0),
    key: flag('key'), lock: flag('lock'), clock: flag('clock'), ownMelters: true, ...(recipe.row ? { row: recipe.row.map(pair => pair.map(at)) } : {}), ...(recipe.first ? { first: recipe.first.map(at) } : {}) };
}

function freshDonors(dir, { firstLevel = 20000, firstPartLevel = 30000, maxTiles = 11 } = {}) {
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
  // the number comes from the name, so it stays the same when files are added; saved boards name their parts by it
  const numberOf = name => firstPartLevel + [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.part.json')).sort()) {
    const recipe = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), level = numberOf(recipe.name);
    if (donors.some(donor => donor.level === level)) throw Error(file + ': the name gives a number another part already has, rename it');
    donors.push({ level, decision: 0, name: recipe.name, title: recipe.title || null, tiles: recipe.wrong, minutes: {}, part: partOf(recipe, level, file), fresh: true });
  }
  return { donors, skipped };
}

// Does the ice idea still hold on a built board? The winning route must open every frozen tile of the part no later than the
// clock, and without the wrong tile: that one is taken after them. Otherwise the part only bites like a plain buried twin.
function ideaHolds(design, part, slots) {
  const at = new Map(design.solution.map((tile, index) => [tile, index]));
  const frozen = part.first ? part.first.map(k => slots[k]) : slots.filter((_, k) => part.ice[k]), wrong = part.choice.map(k => slots[k]);
  if (!frozen.length) return null;
  return frozen.every(tile => at.get(tile) <= at.get(design.clock.i) && wrong.every(other => at.get(other) > at.get(tile)));
}

module.exports = { wrongMoves, freshDonors, ideaHolds };

if (require.main === module) {
  const { donors, skipped } = freshDonors(process.argv[2]);
  for (const donor of donors) {
    const count = list => list.filter(Boolean).length;
    console.log(JSON.stringify({ id: donor.level + '/' + donor.decision, name: donor.name, title: donor.title, tiles: donor.part.source.length, runway: donor.runway,
      ice: count(donor.part.ice), keys: count(donor.part.key), locks: count(donor.part.lock), clock: donor.part.clock.some(Boolean), faceDown: count(donor.part.down) }));
  }
  console.log(JSON.stringify({ donors: donors.length, boards: new Set(donors.map(donor => donor.name)).size, skipped }));
}
