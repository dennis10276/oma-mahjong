/* The first levels as a new player meets them (2.02 part D): the three test players of hard.js play levels 1-6 as the game
   deals them on a few screen shapes, many games each, with the 2.02 sizes (24, 36, 48 tiles on 1-3) and with the sizes
   before 2.02 (56, 58, 60), so the step from level to level can be compared.
     node tools/sim/first_levels.js [runs=200]     (prints a table; writes analysis/first-levels-2.02.json) */
'use strict';
const path = require('path'), fs = require('fs');
global.Layouts = require('../../www/layouts.js');
const H = require('../../www/hard.js'), L = global.Layouts;
const runs = +(process.argv[2] || 200);
const ASPECTS = [1.2, 1.6, 1.9, 2.2];
const WHO = ['average', 'sensible', 'strong'];
const OLD = { 1: 56, 2: 58, 3: 60 };

// one level as the game deals it (layouts.js forLevel + makeDeal, the screen-made levels 1-50); old: the size before 2.02
function deal(level, aspect, old) {
  let spec = L.forLevel(level, aspect);
  if (old && OLD[level]) {   // the same code with the old size (as layouts.js forLevel did it before 2.02)
    const e = level, res = L.buildPiles(level * 7919 + 13, OLD[level], L.layersFor(e), aspect, level), diff = L.difficultyFor(e);
    spec = { ...res, kinds: L.kindsFor(res.tiles.length / 2, e, diff), seed: level * 104729 + 1, diff };
  }
  const d = L.makeDeal(spec), tiles = spec.tiles, nb = L.neighbors(tiles), down = new Uint8Array(tiles.length);
  (d.down || []).forEach(i => down[i] = 1);
  return { g: { tiles, nb, faces: d.faces, down, rules: null, clock: null }, n: tiles.length };
}
const rows = [];
for (const old of [true, false]) for (let level = 1; level <= 6; level++) {
  if (old && !OLD[level]) continue;
  const row = { level, sizes: old ? 'before 2.02' : '2.02', tiles: [], ...Object.fromEntries(WHO.map(w => [w, 0])) };
  for (const a of ASPECTS) {
    const { g, n } = deal(level, a, old);
    row.tiles.push(n);
    for (const w of WHO) row[w] += H.rate(g, runs, 424242 + level * 13 + Math.round(a * 10), H.persona(w)).rate / ASPECTS.length;
  }
  for (const w of WHO) row[w] = +row[w].toFixed(3);
  rows.push(row);
  console.log(`${row.sizes.padEnd(12)} level ${level}: tiles ${row.tiles.join('/')}  ` + WHO.map(w => `${w} ${(row[w] * 100).toFixed(0)}%`).join('  '));
}
fs.writeFileSync(path.join(__dirname, '..', '..', 'analysis', 'first-levels-2.02.json'), JSON.stringify({ runs, aspects: ASPECTS, rows }, null, 1) + '\n');
