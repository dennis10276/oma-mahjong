'use strict';
/* Every board is a real pile (AGENTS.md board rule, the owner 2026-12-17: "a tile never floats"): a tile in a higher layer
   rests over its whole face on tiles of the layer below. Checked on every board a player can get: the steep route as built
   per screen shape (1-50, 52), ready-made (51, 53-69) and designed (70 and up, also the mirrored repeats past the table),
   the sunny route, and the daily puzzle. A player saw "a flying bike" on level 124 on 2026-12-18: the boards were fine,
   the helper Steen terugleggen put a tile back in the air (t_helpers.js); this keeps the boards from ever doing it. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const WWW = path.join(__dirname, '../www');
const read = (f, name) => vm.runInNewContext(fs.readFileSync(path.join(WWW, f), 'utf8') + ';' + name);

// "x,y,z" of every tile that is not carried over its whole face (a tile is 2 by 2 half-tiles)
function floating(tiles) {
  const ts = tiles.map(t => Array.isArray(t) ? { x: t[0], y: t[1], z: t[2] } : t), out = [];
  for (const u of ts) {
    if (!u.z) continue;
    const carried = [[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) =>
      ts.some(t => t.z === u.z - 1 && u.x + dx >= t.x && u.x + dx < t.x + 2 && u.y + dy >= t.y && u.y + dy < t.y + 2));
    if (!carried) out.push(`${u.x},${u.y},${u.z}`);
  }
  return out;
}

module.exports = [
  { name: 'piles: on every board (steep, ready-made, designed and repeated, sunny, daily) each upper tile rests wholly on tiles below', cpu: true, async run(t) {
    const liveHard = global.HARD_LEVELS, liveEarly = global.EARLY_LEVELS;
    global.HARD_LEVELS = read('levels-hard.js', 'HARD_LEVELS'); global.EARLY_LEVELS = read('levels-early.js', 'EARLY_LEVELS');
    try {
      const L = require(path.join(WWW, 'layouts.js')), H = require(path.join(WWW, 'hard.js'));
      t.ok(floating([[0, 0, 0], [2, 0, 0], [1, 0, 1], [3, 0, 1]]).length === 1, 'the check finds a tile that hangs over the edge');
      const bad = [], ASPECTS = [1.3, 1.6, 1.9, 2.2];
      let boards = 0;
      const check = (label, tiles) => { boards++; const f = floating(tiles); if (f.length) bad.push(label + ': ' + f.join(' ')); };
      for (let lv = 1; lv <= 700; lv++) {
        if (H.applies(lv, '')) check('steep ' + lv, H.spec(lv).tiles);
        else if (H.appliesEarly(lv, '')) check('steep ' + lv, H.earlySpec(lv).tiles);
        else for (const a of ASPECTS) check(`steep ${lv} @${a}`, L.forLevel(lv, a, 1, '').tiles);
        if (lv <= 500) for (const a of ASPECTS) check(`sunny ${lv} @${a}`, L.forLevel(lv, a, 1, 'care', 0).tiles);
      }
      for (let d = 0; d < 60; d++) {
        const ymd = +new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10).replace(/-/g, '');
        for (const a of ASPECTS) check(`daily ${ymd} @${a}`, L.forDate(ymd, a).tiles);
      }
      t.ok(boards > 3000, 'all boards checked', boards);
      t.eq(bad.slice(0, 5), [], 'no tile hangs in the air');
    } finally { global.HARD_LEVELS = liveHard; global.EARLY_LEVELS = liveEarly; }
  } },
];
