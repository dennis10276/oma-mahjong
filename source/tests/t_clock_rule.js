'use strict';
/* The clock rule (AGENTS.md "The alarm clock, taught in the game"): a clock tile always shows a corner and is never
   buried deep, and the first clock levels look like level 81 did. tools/sim/clock_rule.js measures a level,
   tools/sim/clock_ladder.js moved the clocks of 80-109 in 2.01. These tests pin that work and keep a new level
   (350+, a re-made board, a new mechanic) from burying a clock again. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const H = require('../www/hard'), R = require('../tools/sim/clock_rule'), Ladder = require('../tools/sim/clock_ladder');
const C = require('../tools/sim/clock_routes'), { game } = require('../tools/sim/tighten_clocks');
const load = () => vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../www/levels-hard.js'), 'utf8') + ';HARD_LEVELS');
const withTable = (T, f) => { const live = global.HARD_LEVELS; global.HARD_LEVELS = T; try { return f(); } finally { global.HARD_LEVELS = live; } };

// The parts of the rule a board of 81-109 could not meet with any of its own tiles (the ladder report says so too).
// This list may only shrink: a board that is re-made must meet the whole rule.
const RELAXED = { 97: ['pairs'], 98: ['twin'], 103: ['twin'], 104: ['pairs', 'twin'] };

// Levels from 110 that still break "a corner shows" or "at most 3 tiles on the clock" (survey of 2026-12-16, the
// boards as released in 2.0). They are NOT approved: the list is here so it can only get shorter. A level that is not
// on it (every level from 350, and every board that is re-made) must pass.
const KNOWN = {
  corner: [110, 120, 128, 149, 152, 202, 215, 248, 264],
  few: [114, 121, 122, 127, 135, 136, 140, 151, 156, 157, 158, 160, 164, 167, 169, 170, 178, 179, 182, 186, 190, 195, 198, 200, 207, 208, 209, 212, 220, 222, 231, 240, 242, 246, 247, 255, 272, 283, 289],
  'corner+few': [133, 201, 213, 224, 228, 230, 232, 257, 269, 273, 280],
};

module.exports = [
  { name: 'clock rule: level 80 has no clock, 81-109 look like level 81 did (free, then lightly covered, face-up, twins in reach)', cpu: true, async run(t) {
    const T = load();
    withTable(T, () => {
      for (let lv = T.from; lv < R.FIRST; lv++) t.eq(H.unpack(lv, T.levels[lv - T.from]).clock || null, null, 'no clock before level ' + R.FIRST + ': ' + lv);
      t.eq([R.cap(81), R.cap(83), R.cap(84), R.cap(89), R.cap(90), R.cap(109), R.cap(110)], [0, 0, 1, 1, 2, 2, 3], 'tiles allowed on the clock');
      for (let lv = R.FIRST; lv <= R.FULL_UNTIL; lv++) {
        const d = H.unpack(lv, T.levels[lv - T.from]);
        t.ok(d.clock, 'clock level ' + lv);
        t.eq(R.check(lv, d), RELAXED[lv] || [], 'the rule on level ' + lv);
        const f = R.facts(d);
        t.ok(f.vis >= 1 && f.on <= R.cap(lv), 'corner shows and at most ' + R.cap(lv) + ' on it: ' + lv);
        t.ok(C.validSolution({ ...game(d), clock: d.clock }, d.solution), 'the stored solution catches the clock in time: ' + lv);   // ("Show me where to start" plays it)
      }
    });
  } },
  { name: 'clock rule: the 30 moved clocks are the measured ones, start saved games afresh, and the released rows can be given back', cpu: true, async run(t) {
    const T = load(), rep = JSON.parse(fs.readFileSync(Ladder.REPORT, 'utf8')), old = Ladder.released(T);
    t.eq(rep.revision, Ladder.REVISION, 'report and tool agree on the saved-game generation');
    t.eq(rep.rows.map(r => r.level), Array.from({ length: 30 }, (_, i) => 80 + i), 'every level 80-109 measured once');
    withTable(T, () => {
      for (const r of rep.rows) {
        const row = T.levels[r.level - T.from], was = old.levels[r.level - T.from];
        t.eq(Ladder.hash(row), r.hash, 'the row in the table is the measured one: ' + r.level);
        t.eq(Ladder.hash(was), r.before.hash, 'the released row comes back: ' + r.level);
        t.eq([0, 1, 2, 3, 4, 5, 6].map(k => JSON.stringify(row[k])), [0, 1, 2, 3, 4, 5, 6].map(k => JSON.stringify(was[k])), 'only the clock moved, the board is the same: ' + r.level);
        t.eq(row[7], r.after.clock, 'clock as measured: ' + r.level);
        t.eq(H.designVersion(r.level), Ladder.REVISION, 'a saved game on the old clock starts afresh: ' + r.level);
        t.eq(r.relaxed || [], RELAXED[r.level] || [], 'relaxed parts are the listed ones: ' + r.level);
        // never worse for the test players than the buried clock was (the two honest players together)
        if (r.after.sim) t.ok(r.after.sim.sensible + r.after.sim.strong >= r.before.sim.sensible + r.before.sim.strong - 0.06, 'not harder than before: ' + r.level);
      }
    });
    t.eq(old.boardVersions[80] === Ladder.REVISION, false, 'the released table does not carry the ladder generation');
  } },
  { name: 'clock rule: from 110 a clock shows a corner with at most 3 tiles on it; the known breakers are a list that only shrinks', cpu: true, async run(t) {
    const T = load(), last = T.from + T.levels.length - 1, known = new Map();
    for (const [what, list] of Object.entries(KNOWN)) for (const lv of list) known.set(lv, what);
    withTable(T, () => {
      for (let lv = R.FULL_UNTIL + 1; lv <= last; lv++) {
        const d = H.unpack(lv, T.levels[lv - T.from]), bad = R.check(lv, d).join('+');
        if (!known.has(lv)) t.eq(bad, '', 'level ' + lv + ': the clock shows a corner and has at most ' + R.cap(lv) + ' tiles on it');
        else {
          t.ok(bad, 'level ' + lv + ' now meets the rule: take it off the KNOWN list in tests/t_clock_rule.js');
          t.ok(bad.split('+').every(x => known.get(lv).split('+').includes(x)), 'level ' + lv + ' breaks nothing new (was ' + known.get(lv) + ', is ' + bad + ')');
        }
      }
    });
    t.ok(known.size <= 59, 'the list of known breakers only gets shorter');
  } },
];
