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

// The 59 levels from 110 that hid the clock's corner or had more than 3 tiles on it as released in 1.0 (2.02). Their
// clocks moved on 2026-12-18 (owner: "fix the 59 buried clocks"); nothing is excused any more, in any level.
const EASIER = [];   // none: picture swaps (A) or, where those were not enough, an added pair (B) brought every level back to how hard it was
const ADDED = [122, 160, 201, 213, 222, 224, 280];   // picture swaps alone left these easier than in 1.0
const BESIDE = [128,136,152,178,202,220,222,231,248,280];   // the pile above the clock had no tile that shows a corner with at most 3 on it
const MOVED = [110, 114, 120, 121, 122, 127, 128, 133, 135, 136, 140, 149, 151, 152, 156, 157, 158, 160, 164, 167, 169, 170, 178, 179, 182, 186, 190, 195, 198, 200,
  201, 202, 207, 208, 209, 212, 213, 215, 220, 222, 224, 228, 230, 231, 232, 240, 242, 246, 247, 248, 255, 257, 264, 269, 272, 273, 280, 283, 289];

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
  { name: 'clock rule: from 110 every clock shows a corner with at most 3 tiles on it, also in the repeated levels past the table (no level is excused)', cpu: true, async run(t) {
    const T = load(), last = T.from + T.levels.length - 1;
    withTable(T, () => {
      for (let lv = R.FULL_UNTIL + 1; lv <= last + 250; lv++) {
        const d = lv <= last ? H.unpack(lv, T.levels[lv - T.from]) : H.get(lv);
        if (!d.clock) continue;
        // (300 and its repeats is the boss board: the original 272, clock and all; owner 2026-12-18 "Keep the origional 272 as 300")
        const boss = (lv <= last ? lv : T.cycleFrom + (lv - T.cycleFrom) % (last - T.cycleFrom + 1)) === 300;
        t.eq(R.check(lv, d).join('+'), boss ? 'few' : '', 'level ' + lv + ': the clock shows a corner and has at most ' + R.cap(lv) + ' tiles on it' + (boss ? ' (boss board: only the corner)' : ''));
        if (lv <= last) t.ok(C.validSolution({ ...game(d), clock: d.clock }, d.solution), 'the stored solution catches the clock in time: ' + lv);
      }
    });
    // the same check on the levels as they were released in 1.0: it must name exactly the 59 buried clocks
    const old = Ladder.released(T), bad = [];
    withTable(old, () => { for (let lv = R.FULL_UNTIL + 1; lv <= last; lv++) { const d = H.unpack(lv, old.levels[lv - old.from]); if (R.check(lv, d).length) bad.push(lv); } });
    t.eq(bad, MOVED, 'the rule finds the 59 buried clocks of 1.0');
  } },
  { name: 'clock rule: the 59 clocks moved from 110 are the measured ones on the same boards (272 now at 300), start saved games afresh, and the released rows can be given back', cpu: true, async run(t) {
    const T = load(), rep = JSON.parse(fs.readFileSync(Ladder.REPORT_LATER, 'utf8')), old = Ladder.released(T), last = T.from + T.levels.length - 1;
    // owner 2026-12-18: "lets keep 272 as level 300" (the coming boss level): the two boards changed places
    const src = Object.fromEntries(Ladder.SWAPS.flatMap(([a, b]) => [[a, b], [b, a]])), from = lv => src[lv] || lv;
    t.eq(Ladder.SWAPS, [[272, 300]], 'one swap: 272 and 300');
    t.eq(rep.rows.filter(r => r.after).map(r => r.level), MOVED.filter(l => l !== 272), 'the moved levels are the 59 that broke the rule, but for 272 (now the boss board at 300, as it was)');
    t.eq(rep.rows.filter(r => r.boss).map(r => r.level), [300], 'the boss board is kept');
    t.ok(rep.rows.every(r => r.after || r.boss || (r.kept && !r.broke.length)), 'every other clock level from 110 kept its clock because it already met the rule');
    withTable(T, () => {
      for (const [a, b] of Ladder.SWAPS) {
        t.eq(JSON.stringify(T.levels[a - T.from]), JSON.stringify(old.levels[b - T.from]), 'level ' + a + ' is the board of ' + b + ' as released');
        t.eq(JSON.stringify(T.levels[b - T.from]), JSON.stringify(old.levels[a - T.from]), 'level ' + b + ' is the board of ' + a + ' as released, clock and all');
        t.eq([H.designVersion(a), H.designVersion(b)], [Ladder.REVISION, Ladder.REVISION], 'saved games on both start afresh');
      }
      for (const r of rep.rows) {
        const row = T.levels[r.level - T.from], was = old.levels[from(r.level) - T.from];
        if (!r.after) { t.eq(Ladder.hash(row), r.before.hash, 'an untouched row: ' + r.level); t.eq(Ladder.hash(was), r.before.hash, 'untouched in the released table too: ' + r.level); continue; }
        t.eq(Ladder.hash(row), r.hash, 'the row in the table is the measured one: ' + r.level);
        t.eq(Ladder.hash(was), r.before.hash, 'the released row comes back: ' + r.level);
        t.eq([2, 3, 4, 5, 6].map(k => JSON.stringify(row[k])), [2, 3, 4, 5, 6].map(k => JSON.stringify(was[k])), 'the same face-down tiles, ice, locks and keys: ' + r.level);
        // owner 2026-12-18: a longer route to the clock instead of a shorter clock ("Do A and B if A doesnt work"):
        // A = pictures swap places on the route, B = one new pair, one of it on the clock's pile (only where A was not enough)
        const dNow = H.unpack(r.level, row), dWas = H.unpack(r.level, was), n0 = dWas.tiles.length;
        t.eq(dNow.tiles.length, n0 + (r.added ? 2 : 0), (r.added ? 'two tiles added' : 'no tile added') + ': ' + r.level);
        t.eq(JSON.stringify(dNow.tiles.slice(0, n0)), JSON.stringify(dWas.tiles), 'every old tile lies where it lay: ' + r.level);
        if (r.added) {
          t.eq(JSON.stringify(dNow.tiles.slice(n0)), JSON.stringify(r.added), 'the added tiles are the reported ones: ' + r.level);
          for (let k = n0; k < n0 + 2; k++) t.ok(Ladder.rests(dNow.tiles.filter((_, j) => j !== k), ...dNow.tiles[k]), 'an added tile rests wholly on two or more tiles below and nothing hangs over it (a real pile): ' + r.level);
          t.ok(R.facts(dNow).tiles.includes(n0), 'one added tile lies on the clock\'s pile: ' + r.level);
        }
        const fWas = dNow.faces.slice();
        for (const [j, k] of (r.swaps || []).slice().reverse()) [fWas[j], fWas[k]] = [fWas[k], fWas[j]];
        t.eq(fWas.slice(0, n0), dWas.faces, 'the pictures are the old ones' + (r.swaps ? ' with ' + r.swaps.length + ' swap(s) on the route' : '') + ': ' + r.level);
        if (r.added) t.eq(fWas[n0], fWas[n0 + 1], 'the added pair has one picture: ' + r.level);
        t.eq(row[7], r.after.clock, 'clock as measured: ' + r.level);
        const d = H.unpack(r.level, row);
        t.ok(r.after.facts.vis >= 1 && r.after.facts.on <= 3, 'a corner shows and at most 3 lie on it: ' + r.level);
        t.ok(!d.down.includes(d.clock.i), 'the clock tile lies face-up ("We do not want face down alarms"): ' + r.level);
        t.eq(H.designVersion(r.level), Ladder.REVISION, 'a saved game on the old clock starts afresh: ' + r.level);
        if (r.level >= T.designedFrom) t.eq([row[8], row[9]], [was[8], was[9]], 'a hand-designed board keeps its (unmeasured) chances: ' + r.level);
        // owner 2026-12-18: "minimum 15 moves", "max 25"; the clock stays on its designed spot or moves up its own pile
        // ("why you do this so illogical?"): its own tile, a tile lying on it, or (only when none fits) the nearest beside it
        t.eq(r.after.clock[1], Math.max(15, Math.min(r.before.clock[1], 25)), 'its own moves, at least 15 and at most 25: ' + r.level);
        const pile = R.facts(H.unpack(r.level, was)).tiles;
        t.eq(r.where === 'pile', pile.includes(r.after.clock[0]), 'the clock lies on its own pile where the report says so: ' + r.level);
        t.eq(r.after.sim.sensible + r.after.sim.strong > r.before.sim.sensible + r.before.sim.strong + 0.03, !!r.easier, 'easier for the test players where the report says so: ' + r.level);
      }
      t.eq(rep.rows.filter(r => r.easier).map(r => r.level), EASIER, 'only the listed levels are easier than in 1.0 (picture swaps and an added pair could not make up for it)');
      t.eq(rep.rows.filter(r => r.added).map(r => r.level), ADDED, 'only these levels got an added pair of tiles (picture swaps alone were not enough)');
      t.eq(rep.rows.filter(r => r.where === 'beside').map(r => r.level), BESIDE, 'only these clocks left their pile (no tile of it shows a corner with at most 3 on it)');
      t.eq([H.designVersion(last + 1), old.repeatVersion, rep.repeat], [Ladder.REVISION, 13, { before: 13, after: Ladder.REVISION }], 'the repeated levels past the table start afresh too; the released table keeps its repeat revision');
    });
  } },
];
