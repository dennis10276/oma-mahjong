/* Moves the alarm clock to a tile that keeps the clock rule (tools/sim/clock_rule.js). Only the clock, its number of
   moves, the stored solution and the two stored chances of a level change: tiles, pictures, face-down tiles, ice,
   locks and keys stay exactly as they are.

     node source/tools/sim/clock_ladder.js              report only (prints; nothing is written)
     node source/tools/sim/clock_ladder.js --write      rewrites www/levels-hard.js (levels 80-109), their save
                                                        revisions, and analysis/clock-ladder-2026-12-16.json
     node source/tools/sim/clock_ladder.js --from 110 --to 349 --write
                                                        the same for the levels from 110 (1.0.1), with their own report
                                                        analysis/clock-ladder-2026-12-18.json

   Levels 80-109 (the full rule):  80 loses its clock; 81-83 a clock that lies free; 84-89 one tile on it; 90-109 one or
   two. Where no tile of the board can carry such a clock with a tile on it, the clock lies free. A tile only fits
   when the way of the lessons works on it: each tile on the clock with its twin, then the clock tile and its twin, and
   the level can still be finished after that (a free clock that loses the level when taken at once is a trap). The
   number is that way plus `slack` moves, so the first clocks leave room (about 8 moves, as before).
   Levels 110 and up (owner, 2026-12-18: "fix the 59 buried clocks"; then "They should keep their current clock or go to
   max 25. levels can get harder but not easier"): only a corner and at most 3 tiles on the clock are required there, so a
   level that keeps that rule keeps its clock. A level that breaks it keeps its number of moves (at most MAX_LATER) and gets
   the tile on which the test players do NOT better than on the buried clock (within the noise of the measurement, TOL),
   the one closest to how hard it was. Where no tile is that hard with the same moves, one move fewer, and so on (harder is
   allowed). The stored chances of the hand-designed boards (250 and up) stay 0: they were never
   measured. The levels past 349 repeat 150-349 with these clocks, so the table's repeatVersion goes up too.

   The run is deterministic: the same table gives the same result, so it can be run again on a newer table. A level
   that already has its ladder clock is left alone. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const H = require('../../www/hard'), L = require('../../www/layouts'), C = require('./clock_routes'), R = require('./clock_rule');
const { game } = require('./tighten_clocks');

const FILE = path.join(__dirname, '../../www/levels-hard.js'), REPORT = path.join(__dirname, '../../analysis/clock-ladder-2026-12-16.json');
const REPORT_LATER = path.join(__dirname, '../../analysis/clock-ladder-2026-12-18.json'), LATER = 110;      // the levels from 110 have their own report
// boards that change places in the run from 110 (owner 2026-12-18: "lets keep 272 as level 300", the coming boss level)
const SWAPS = [[272, 300]];
const REVISION = 14;                                  // save revision of a board whose clock moved (the table's highest was 13)
// moves to spare after the way of the lessons (each tile on the clock with its twin, then the clock tile); null: the level's own spare
const slack = lv => lv < 84 ? 7 : lv < 90 ? 5 : lv < 100 ? 4 : lv < 110 ? 3 : null;
const RUNS = 200, MIN_LATER = 15, MAX_LATER = 25, TOL = 0.03;   // from 110: most moves on a clock; how much better the test players may do (noise of 200 runs)
const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const arg = (name, dflt) => { const k = process.argv.indexOf(name); return k < 0 ? dflt : +process.argv[k + 1]; };

function load() {
  const src = fs.readFileSync(FILE, 'utf8'), at = src.indexOf('const HARD_LEVELS = ');
  return { head: src.slice(0, at), table: vm.runInNewContext(src + ';HARD_LEVELS') };
}
const rates = (g, clock, lv) => ({
  sensible: +H.rate({ ...g, clock }, RUNS, 9100 + lv, H.persona('sensible')).rate.toFixed(3),
  strong: +H.rate({ ...g, clock }, RUNS, 9100 + lv, H.persona('strong')).rate.toFixed(3),
  focused: +H.rate({ ...g, clock }, RUNS, 9100 + lv, H.persona('focused')).rate.toFixed(3),
});

// The way a player who learned the lessons goes: each tile on the clock with its twin, then the clock tile and its twin.
// Returns the whole solution starting that way, or null when that start cannot be finished (then the tile is a trap:
// taking the clock as soon as it is free would lose the level).
function natural(d, g, f) {
  const n = d.tiles.length, initial = new Uint8Array(n).fill(1), alive = initial.slice(), tray = [], path = [];
  const can = i => alive[i] && (g.rules ? L.takeable(i, alive, g.nb, g.rules, initial) : L.isFree(i, alive, g.nb));
  const take = i => { if (!can(i)) return false; alive[i] = 0; path.push(i); const q = tray.findIndex(j => d.faces[j] === d.faces[i]); if (q >= 0) tray.splice(q, 1); else tray.push(i); return tray.length < L.SLOTS; };
  const twinOf = i => d.faces.findIndex((x, j) => j !== i && x === d.faces[i] && can(j));
  const rest = new Set(f.tiles);
  while (rest.size) {
    const c = [...rest].find(can); if (c === undefined) return null;
    rest.delete(c); if (!take(c)) return null;
    const tw = twinOf(c); if (tw >= 0 && !rest.has(tw) && tw !== f.i && !take(tw)) return null;
  }
  if (!take(f.i)) return null;
  const way = path.length, tw = twinOf(f.i);
  if (tw >= 0 && !take(tw)) return null;
  let rules = null;
  if (g.rules) { const ice = {}; for (const k in g.rules.ice) { const gone = g.rules.iceNb[k].filter(i => !alive[i]).length; if (g.rules.ice[k] > gone) ice[k] = g.rules.ice[k] - gone; } rules = { ...g.rules, ice }; }
  const end = L.solve(g.tiles, g.nb, g.faces, alive, tray.slice(), 300000, rules);
  return end ? { route: path.concat(end), way } : null;
}

// from 110: the same number of moves (at most MAX_LATER), a tile that shows a corner with at most 3 on it, and the level
// not easier for the test players (sensible + strong) than it was; the closest to how hard it was. Where no tile is that
// hard, the hardest one (marked `easier`, the test lists those levels).
function pickLater(lv, d, g, base) {
  // a board that moved to its own place (300: the boss level) gets the most moves, on the hardest face-up tile
  if (SWAPS.some(([, b]) => b === lv)) { const p = pickWith(lv, d, g, -1, MAX_LATER); if (p) { p.sim = rates(g, { i: p.i, n: p.n }, lv); p.boss = true; } return p; }
  const top = Math.max(MIN_LATER, Math.min(d.clock.n, MAX_LATER));
  // where no tile is as hard with these moves, fewer moves (harder is allowed, easier is not), never fewer than MIN_LATER
  let hardest = null;
  for (let n = top; n >= MIN_LATER; n--) {
    const p = pickWith(lv, d, g, base, n, n === top ? null : 'fewer');
    if (!p) break;                                     // (with fewer moves no tile can be reached in time either)
    if (!p.easier) return p;
    if (!hardest || p.sim.sensible + p.sim.strong < hardest.sim.sensible + hardest.sim.strong) hardest = p;
  }
  // no tile is as hard with 15 moves or more (the buried clock itself was the difficulty): the hardest, marked easier
  if (hardest) hardest.sim = rates(g, { i: hardest.i, n: hardest.n }, lv);
  return hardest;
}
function pickWith(lv, d, g, base, n, why) {
  const ob = d.obst || {}, special = new Set([...(ob.keys || []), ...(d.gold || [])]), found = [];
  for (let i = 0; i < d.tiles.length; i++) {
    if (special.has(i) || d.down.includes(i)) continue;        // (owner 2026-12-18: "We do not want face down alarms")
    const f = R.facts(d, i);
    if (f.vis < 1 || f.on > R.cap(lv)) continue;
    const nat = natural(d, g, f); if (!nat || nat.way > n) continue;
    if (!C.validSolution({ ...g, clock: { i, n } }, nat.route)) continue;
    const sim = { sensible: +H.rate({ ...g, clock: { i, n } }, RUNS, 9100 + lv, H.persona('sensible')).rate.toFixed(3), strong: +H.rate({ ...g, clock: { i, n } }, RUNS, 9100 + lv, H.persona('strong')).rate.toFixed(3) };
    found.push({ i, n, route: nat.route, way: nat.way, facts: f, sim, relaxed: [] });
  }
  if (!found.length) return null;
  const sum = c => c.sim.sensible + c.sim.strong, ok = found.filter(c => sum(c) <= base + TOL);
  const best = ok.length ? ok.sort((a, b) => Math.abs(sum(a) - base) - Math.abs(sum(b) - base) || a.i - b.i)[0] : { ...found.sort((a, b) => sum(a) - sum(b) || a.i - b.i)[0], easier: true };
  if (!best.easier) best.sim = rates(g, { i: best.i, n }, lv);
  if (why) best.fewer = true;
  return best;
}

// the best tile of this board for the clock: { i, n, route, facts, relaxed, sim } or null
function pick(lv, d, g, base) {
  if (lv > R.FULL_UNTIL) return pickLater(lv, d, g, base);
  const ob = d.obst || {}, special = new Set([...(ob.keys || []), ...(d.gold || [])]);
  const full = lv <= R.FULL_UNTIL, cap = R.cap(lv);
  const now = R.facts(d), stored = d.solution.indexOf(d.clock.i) + 1;
  const all = [];
  for (let i = 0; i < d.tiles.length; i++) {
    if (special.has(i)) continue;
    const f = R.facts(d, i);
    if (f.vis < 1 || f.on > cap || (full && f.closed)) continue;        // a corner shows, few tiles on it, all of them open (from 110: open ones first)
    all.push(f);
  }
  // most wanted first: the full rule with as many tiles on it as the level allows (from 110: as many as it had, at most 3),
  // then fewer; a clock without an open twin or with a lone tile on it only when nothing else fits. Among equals: the
  // tile on which the test players do best.
  const want = full ? cap : Math.min(cap, now.on);
  const group = f => (full && (f.lone || !f.twin) ? 100 : 0) + (f.closed ? 50 : 0) + Math.abs(want - f.on) * 2 + (f.on > want ? 1 : 0);
  const groups = [...new Set(all.map(group))].sort((a, b) => a - b), spare = [];
  for (const k of groups) {
    const found = [];
    for (const f of all.filter(f => group(f) === k).sort((a, b) => b.vis - a.vis || a.i - b.i).slice(0, full ? 10 : 16)) {
      const nat = natural(d, g, f); if (!nat) continue;
      const n = nat.way + (slack(lv) ?? Math.max(1, d.clock.n - stored));
      if (!C.validSolution({ ...g, clock: { i: f.i, n } }, nat.route)) continue;
      const sim = rates(g, { i: f.i, n }, lv);
      found.push({ i: f.i, n, route: nat.route, way: nat.way, facts: f, sim, relaxed: full && (f.lone || !f.twin) ? [f.lone ? 'pairs' : '', f.twin ? '' : 'twin'].filter(Boolean) : [] });
    }
    // never a clock on which the test players do clearly worse than on the old one (then: fewer tiles on it)
    const ok = found.filter(c => c.sim.sensible + c.sim.strong >= base - 0.06);
    const sum = c => c.sim.sensible + c.sim.strong;
    if (ok.length) return ok.sort(full ? (a, b) => sum(b) - sum(a) || a.i - b.i : (a, b) => Math.abs(sum(a) - base) - Math.abs(sum(b) - base) || a.i - b.i)[0];   // from 110: as hard as it was
    spare.push(...found);
  }
  // from 110 the corner comes first: when every tile that fits is harder for the test players, the least hard one
  if (!full && spare.length) return { ...spare.sort((a, b) => (b.sim.sensible + b.sim.strong) - (a.sim.sensible + a.sim.strong) || a.i - b.i)[0], harder: true };
  return null;
}

function run() {
  const { head, table } = load(), write = process.argv.includes('--write');
  const from = arg('--from', 80), to = arg('--to', write ? 109 : 109);
  const later = from >= LATER, report = later ? REPORT_LATER : REPORT;
  if (write && !later && to > 109) throw Error('Levels 80-109 and the levels from 110 are written in two runs (see the note at the top).');
  if (to > table.from + table.levels.length - 1) throw Error('The table ends at ' + (table.from + table.levels.length - 1));
  const prev = fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, 'utf8')) : { rows: [] };
  const done = new Map(prev.rows.map(r => [r.level, r])), rows = [];
  let swaps = prev.swaps;
  if (later && !swaps) {                               // on the table as released: swap the boards (with their save revisions)
    swaps = SWAPS.map(([a, b]) => ({ a, b, rev: [table.boardVersions[a] ?? null, table.boardVersions[b] ?? null], hash: [hash(table.levels[a - table.from]), hash(table.levels[b - table.from])] }));
    for (const { a, b } of swaps) { const ia = a - table.from, ib = b - table.from; [table.levels[ia], table.levels[ib]] = [table.levels[ib], table.levels[ia]]; delete table.boardVersions[a]; delete table.boardVersions[b]; }
  }
  for (let lv = from; lv <= to; lv++) {
    const row = table.levels[lv - table.from], was = done.get(lv);
    if (was && hash(row) === was.hash) { rows.push(was); continue; }       // already on the ladder
    const d = H.unpack(lv, row);
    if (!d.clock) continue;
    const g = game(d), broke = R.check(lv, d), before = { clock: [d.clock.i, d.clock.n], rate: row[8], strong: row[9], proof: row[10], revision: table.boardVersions[lv] ?? null, facts: R.facts(d), sim: rates(g, d.clock, lv), hash: hash(row) };
    const out = { level: lv, tiles: d.tiles.length, broke, before };
    if (!broke.length) { out.kept = true; rows.push(out); console.log(lv, 'keeps its clock'); continue; }
    let clock = null, route = d.solution, p0 = null;
    if (lv >= R.FIRST) {
      const p = p0 = pick(lv, d, g, before.sim.sensible + before.sim.strong);
      if (!p) { out.kept = true; out.note = 'no tile of this board fits the rule'; rows.push(out); console.log(lv, 'NO FIT, kept'); continue; }
      clock = { i: p.i, n: p.n }; route = p.route; out.relaxed = p.relaxed; if (p.easier) out.easier = true; if (p.fewer) out.fewer = true; if (p.boss) out.boss = true;
    }
    if (!C.validSolution({ ...g, clock }, route)) throw Error('Invalid solution at ' + lv);
    const sim = p0 ? p0.sim : rates(g, clock, lv), model = H.ratingModel(lv);
    const next = row.slice(); next[7] = clock ? [clock.i, clock.n] : 0; if (!(table.designedFrom && lv >= table.designedFrom)) { next[8] = +sim.sensible.toFixed(2); next[9] = +sim[model].toFixed(2); } next[10] = H.pack({ ...d, clock, solution: route })[10];
    const d2 = H.unpack(lv, next);
    if (JSON.stringify([d2.tiles, d2.faces, d2.down, d2.gold, d2.obst]) !== JSON.stringify([d.tiles, d.faces, d.down, d.gold, d.obst])) throw Error('Board changed at ' + lv);
    const left = R.check(lv, d2).filter(x => !(out.relaxed || []).includes(x));
    if (left.length) throw Error('Still breaks ' + left + ' at ' + lv);
    out.after = { clock: next[7], rate: next[8], strong: next[9], facts: clock ? R.facts(d2) : null, way: p0 ? p0.way : null, sim };
    out.hash = hash(next); out.row = next;
    rows.push(out);
    console.log(lv, 'was', JSON.stringify(before.clock), `on ${before.facts.on} vis ${before.facts.vis}`, '->', JSON.stringify(next[7]), clock ? `on ${out.after.facts.on} vis ${out.after.facts.vis}` : 'no clock',
      (out.relaxed || []).length ? 'RELAXED ' + out.relaxed : '', out.easier ? 'EASIER' : '', out.fewer ? 'FEWER MOVES' : '', clock && out.after.facts.closed ? 'CLOSED ' + out.after.facts.closed : '', '| sensible', before.sim.sensible, '->', sim.sensible, '| strong', before.sim.strong, '->', sim.strong, '| focused', before.sim.focused, '->', sim.focused);
  }
  if (!write) return;
  const changed = rows.filter(r => r.row);
  for (const r of changed) { table.levels[r.level - table.from] = r.row; table.boardVersions[r.level] = REVISION; }
  for (const { a, b } of swaps || []) table.boardVersions[a] = table.boardVersions[b] = REVISION;     // a game saved on the other board starts afresh
  const repeat = later && changed.some(r => r.level >= table.cycleFrom) && table.repeatVersion < REVISION ? { before: table.repeatVersion, after: REVISION } : prev.repeat;
  if (repeat) table.repeatVersion = repeat.after;        // the levels past the table repeat cycleFrom and up: their saved games start afresh too
  fs.writeFileSync(FILE, head + 'const HARD_LEVELS = ' + JSON.stringify(table) + ';\n');
  const keep = prev.rows.filter(r => r.level < from || r.level > to);
  fs.writeFileSync(report, JSON.stringify({ made: 'tools/sim/clock_ladder.js', revision: REVISION, runs: RUNS, ...(repeat ? { repeat } : {}), ...(swaps ? { swaps } : {}),
    note: 'before.clock/rate/strong/proof are fields 7-10 of the packed row as released in 2.0; row is the packed row now', rows: keep.concat(rows.map(({ row, ...r }) => r)).sort((a, b) => a.level - b.level) }, null, 1) + '\n');
  console.log('written:', changed.length, 'levels');
}
// The table as it was released before the ladder (2.0): the older release gates (t_gate2_versions, t_refit_versions,
// t_reorder_honest) keep judging those rows; the ladder's own rows are pinned by tests/t_clock_rule.js.
function released(table) {
  const T = JSON.parse(JSON.stringify(table));
  for (const file of [REPORT, REPORT_LATER]) {
    if (!fs.existsSync(file)) continue;
    const rep = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (rep.repeat && T.repeatVersion === rep.repeat.after) T.repeatVersion = rep.repeat.before;
    for (const r of rep.rows) {
    const row = T.levels[r.level - T.from];
    if (!r.after || hash(row) !== r.hash) continue;
    row[7] = r.before.clock; row[8] = r.before.rate; row[9] = r.before.strong; row[10] = r.before.proof;
    if (hash(row) !== r.before.hash) throw Error('The ladder report does not give back level ' + r.level);
    if (r.before.revision === null) delete T.boardVersions[r.level]; else T.boardVersions[r.level] = r.before.revision;
    }
    for (const { a, b, rev, hash: h } of rep.swaps || []) {
      const ia = a - T.from, ib = b - T.from; [T.levels[ia], T.levels[ib]] = [T.levels[ib], T.levels[ia]];
      if (hash(T.levels[ia]) !== h[0] || hash(T.levels[ib]) !== h[1]) throw Error('The ladder report does not give back the swap ' + a + '/' + b);
      [[a, rev[0]], [b, rev[1]]].forEach(([n, v]) => { if (v === null) delete T.boardVersions[n]; else T.boardVersions[n] = v; });
    }
  }
  return T;
}
if (require.main === module) run();
module.exports = { REVISION, REPORT, REPORT_LATER, SWAPS, hash, released };
