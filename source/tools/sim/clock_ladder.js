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
   Levels 110 and up (owner, 2026-12-18): see pickLater. The clock stays on its designed spot or moves up its own pile
   to the nearest tile that shows a corner with at most 3 on it, never face-down, with 15 to 25 moves. Boards 272 and 300
   change places (SWAPS); 300 is then the original 272, clock and all (the boss level). The stored chances of the
   designed boards (250 and up) stay 0. The levels past 349 repeat 150-349, so the table's repeatVersion goes up too.
   The test players' chances are measured and reported (easier: they do better than on the buried clock), not chosen on.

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
const RUNS = 200, MIN_LATER = 15, MAX_LATER = 25, TOL = 0.03;   // from 110: fewest and most moves on a moved clock; noise of 200 runs (what counts as easier)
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
// From 110 (owner 2026-12-18, after a first try that put clocks anywhere on the board: "And a question why you do this
// so illogical?"): the clock stays where the designer put it. Its own tile when that shows a corner with at most 3 on it;
// otherwise the nearest tile of its own pile (the tiles lying on it) that does; only when none of those fits, the
// nearest tile beside it. Never a face-down tile ("We do not want face down alarms"), keys and gold stay what they are.
// Moves: its own count, at least MIN_LATER and at most MAX_LATER ("minimum 15 moves would be nice"; "max 25").
// In the pile the deepest tile that fits (most tiles on it, at most 3) comes first, then the nearest: the clock moves up
// as little as it can, which keeps the most of the dig the level was made with.
function pickLater(lv, d, g, base) {
  const ob = d.obst || {}, special = new Set([...(ob.keys || []), ...(d.gold || [])]);
  const ci = d.clock.i, c = d.tiles[ci], pile = new Set(R.facts(d, ci).tiles), n = Math.max(MIN_LATER, Math.min(d.clock.n, MAX_LATER));
  const dist = i => Math.abs(d.tiles[i][0] - c[0]) + Math.abs(d.tiles[i][1] - c[1]);
  const fits = [];
  for (let i = 0; i < d.tiles.length; i++) {
    if (special.has(i) || d.down.includes(i)) continue;
    const f = R.facts(d, i);
    if (f.vis < 1 || f.on > R.cap(lv)) continue;
    fits.push({ f, where: i === ci ? 0 : pile.has(i) ? 1 : 2 });
  }
  fits.sort((a, b) => a.where - b.where || (a.where === 2 ? dist(a.f.i) - dist(b.f.i) || b.f.on - a.f.on : b.f.on - a.f.on || dist(a.f.i) - dist(b.f.i)) || a.f.i - b.f.i);   // in the pile: as little up as the rule allows; beside it: the nearest   // as little up the pile as the rule allows
  for (const { f, where } of fits) {
    const nat = natural(d, g, f); if (!nat || nat.way > n) continue;
    if (!C.validSolution({ ...g, clock: { i: f.i, n } }, nat.route)) continue;
    const sim = rates(g, { i: f.i, n }, lv);
    const p = { i: f.i, n, route: nat.route, way: nat.way, facts: f, sim, relaxed: [], where: ['own', 'pile', 'beside'][where], easier: sim.sensible + sim.strong > base + TOL };
    if (!p.easier) return p;
    const q = deepen(lv, d, base, p);
    return q.easier ? addRoute(lv, d, base, q) : q;
  }
  return null;
}

// A longer route to the clock without moving it (owner 2026-12-18: "If the clock can be reached to quicly we dont make the
// clock lower but put on tiles on the route to the clock"; first try: pictures, "A"). The route is the tiles on the clock
// and the clock itself: their partners (the other tile with the same picture) are given the picture of a tile that lies
// deeper, so freeing the clock costs moves elsewhere first. Only pictures swap places: every tile, pile, face-down tile,
// ice, lock and key stays where it is (keys and gold keep their pictures). Greedy, a swap at a time: the one that lands
// nearest to how hard it was without being easier, else the one that comes closest; until it is as hard as it was (or no swap helps any more, at most SWAPS_MAX): `p.faces` and `p.swaps`.
const SWAPS_MAX = 6, SCREEN = 100;

// "B" (owner 2026-12-18: "Do A and B if A doesnt work"): where picture swaps are not enough, one new pair of tiles. One
// tile is laid on the clock's pile so that a corner of the clock still shows and at most 3 lie on it; it rests wholly on
// two or more tiles of the layer below (like every tile of a real pile, no tower). Its partner is laid where it rests the
// same way, as far from the clock as can be; then the picture swaps of "A" run again with the new tile on the route.
// The tiles are added at the end of the list (no other tile changes its number): `p.tiles`, `p.faces`, `p.added`.
function rests(tiles, x, y, z) {
  const on = (t, cx, cy) => cx >= t[0] && cx < t[0] + 2 && cy >= t[1] && cy < t[1] + 2;
  if (tiles.some(t => t[2] === z && Math.abs(t[0] - x) < 2 && Math.abs(t[1] - y) < 2)) return false;          // the place is taken
  if (tiles.some(t => t[2] > z && Math.abs(t[0] - x) < 2 && Math.abs(t[1] - y) < 2)) return false;           // (nothing may lie over it)
  if (z === 0) return false;
  const under = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => tiles.findIndex(t => t[2] === z - 1 && on(t, x + dx, y + dy)));
  return under.every(i => i >= 0) && new Set(under).size >= 2;
}
function addRoute(lv, d, base, p) {
  const c = d.tiles[p.i], top = Math.max(...d.tiles.map(t => t[2])) + 1, count = f => d.faces.filter(x => x === f).length;
  const face = [...new Set(d.faces)].sort((a, b) => count(a) - count(b) || a - b)[0];     // a picture that is least common
  const ob = d.obst || {}, special = new Set([...(ob.keys || []), ...(d.gold || [])]);
  const firsts = [];
  for (let z = c[2] + 1; z <= top; z++) for (let x = c[0] - 1; x <= c[0] + 1; x++) for (let y = c[1] - 1; y <= c[1] + 1; y++) {
    if (!rests(d.tiles, x, y, z)) continue;
    const tiles = d.tiles.concat([[x, y, z]]), f = R.facts({ ...d, tiles, faces: d.faces.concat([face]) }, p.i);
    if (f.vis >= 1 && f.on <= R.cap(lv)) firsts.push([x, y, z]);
  }
  let best = null;
  for (const t1 of firsts) {
    const tiles1 = d.tiles.concat([t1]), far = [];
    for (let z = 1; z <= top + 1; z++) for (const u of tiles1) for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const x = u[0] + dx, y = u[1] + dy;
      if (u[2] === z - 1 && rests(tiles1, x, y, z) && !far.some(v => v[0] === x && v[1] === y && v[2] === z)) far.push([x, y, z]);
    }
    far.sort((a, b) => (Math.abs(b[0] - c[0]) + Math.abs(b[1] - c[1])) - (Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1])));
    for (const t2 of far.slice(0, 3)) {
      const dd = { ...d, tiles: tiles1.concat([t2]), faces: d.faces.concat([face, face]) }, g = game(dd), f = R.facts(dd, p.i);
      if (f.vis < 1 || f.on > R.cap(lv)) continue;
      const nat = natural(dd, g, f); if (!nat || nat.way > p.n || !C.validSolution({ ...g, clock: { i: p.i, n: p.n } }, nat.route)) continue;
      const sim = rates(g, { i: p.i, n: p.n }, lv);
      let q = { ...p, route: nat.route, way: nat.way, facts: f, sim, faces: dd.faces, swaps: undefined, easier: sim.sensible + sim.strong > base + TOL };
      if (q.easier) q = deepen(lv, dd, base, q);
      const sum = q.sim.sensible + q.sim.strong, ok = !q.easier;
      if (!best || (ok && (!best.ok || Math.abs(sum - base) < Math.abs(best.sum - base))) || (!ok && !best.ok && sum < best.sum)) best = { q: { ...q, tiles: dd.tiles, faces: q.faces || dd.faces, added: [t1, t2] }, ok, sum };
    }
  }
  return best && best.sum < p.sim.sensible + p.sim.strong - 0.01 ? best.q : p;
}
function deepen(lv, d, base, p) {
  const ob = d.obst || {}, special = new Set([...(ob.keys || []), ...(d.gold || [])]);
  const score = (dd, n, runs) => { const g = game(dd); return H.rate({ ...g, clock: { i: p.i, n } }, runs, 9100 + lv, H.persona('sensible')).rate + H.rate({ ...g, clock: { i: p.i, n } }, runs, 9100 + lv, H.persona('strong')).rate; };
  const route = [p.i, ...R.facts(d, p.i).tiles];
  let cur = { ...d, faces: d.faces.slice() }, best = { faces: cur.faces, sum: p.sim.sensible + p.sim.strong, nat: { route: p.route, way: p.way } };
  const swaps = [];
  const depth = k => R.facts(cur, k).on;                     // how much lies on a tile
  for (let step = 0; step < SWAPS_MAX && best.sum > base + TOL; step++) {
    let pick = null;
    for (const t of route) {
      const partners = cur.faces.map((f, j) => j).filter(j => j !== t && cur.faces[j] === cur.faces[t] && !special.has(j));
      for (const j of partners) for (let k = 0; k < cur.faces.length; k++) {
        if (k === j || special.has(k) || route.includes(k) || cur.faces[k] === cur.faces[j] || depth(k) <= depth(j)) continue;
        const faces = cur.faces.slice(); [faces[j], faces[k]] = [faces[k], faces[j]];
        const dd = { ...cur, faces }, g = game(dd), f = R.facts(dd, p.i);
        const nat = natural(dd, g, f); if (!nat || nat.way > p.n || !C.validSolution({ ...g, clock: { i: p.i, n: p.n } }, nat.route)) continue;
        const sum = score(dd, p.n, SCREEN);
        // a swap that lands as hard as it was (not easier), the nearest to that; else the one that brings it most closer
        const ok = sum <= base + TOL, gap = Math.abs(sum - base);
        if (!pick || (ok && (!pick.ok || gap < pick.gap)) || (!ok && !pick.ok && sum < pick.sum)) pick = { faces, sum, nat, swap: [j, k], ok, gap };
      }
    }
    if (!pick) break;
    const sum = score({ ...cur, faces: pick.faces }, p.n, RUNS);     // the careful measurement
    if (sum >= best.sum - 0.01) break;                                // no swap helps any more
    cur = { ...cur, faces: pick.faces }; swaps.push(pick.swap); best = { faces: pick.faces, sum, nat: pick.nat };
  }
  if (!swaps.length) return p;
  const sim = rates(game(cur), { i: p.i, n: p.n }, lv);
  return { ...p, route: best.nat.route, way: best.nat.way, faces: best.faces, swaps, sim, easier: sim.sensible + sim.strong > base + TOL };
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
    let g = game(d); const broke = R.check(lv, d), before = { clock: [d.clock.i, d.clock.n], rate: row[8], strong: row[9], proof: row[10], revision: table.boardVersions[lv] ?? null, facts: R.facts(d), sim: rates(g, d.clock, lv), hash: hash(row) };
    const out = { level: lv, tiles: d.tiles.length, broke, before };
    if (!broke.length) { out.kept = true; rows.push(out); console.log(lv, 'keeps its clock'); continue; }
    // the boss board (owner 2026-12-18: "Keep the origional 272 as 300"): exactly as it was made, its clock included
    if (later && SWAPS.some(([, b]) => b === lv)) { out.kept = true; out.boss = true; rows.push(out); console.log(lv, 'boss board, kept as it was'); continue; }
    let clock = null, route = d.solution, p0 = null, faces = d.faces, tiles = d.tiles;
    if (lv >= R.FIRST) {
      const p = p0 = pick(lv, d, g, before.sim.sensible + before.sim.strong);
      if (!p) { out.kept = true; out.note = 'no tile of this board fits the rule'; rows.push(out); console.log(lv, 'NO FIT, kept'); continue; }
      clock = { i: p.i, n: p.n }; route = p.route; if (p.faces) { faces = p.faces; if (p.swaps && p.swaps.length) out.swaps = p.swaps; }
      if (p.added) { tiles = p.tiles; out.added = p.added; out.board = [row[0], row[1]]; } out.relaxed = p.relaxed; if (p.easier) out.easier = true; if (p.where) out.where = p.where;
    }
    if (faces !== d.faces || tiles !== d.tiles) g = game({ ...d, tiles, faces });
    if (!C.validSolution({ ...g, clock }, route)) throw Error('Invalid solution at ' + lv);
    const sim = p0 ? p0.sim : rates(g, clock, lv), model = H.ratingModel(lv);
    const next = row.slice(); next[7] = clock ? [clock.i, clock.n] : 0; if (!(table.designedFrom && lv >= table.designedFrom)) { next[8] = +sim.sensible.toFixed(2); next[9] = +sim[model].toFixed(2); } const packed = H.pack({ ...d, tiles, faces, clock, solution: route }); next[0] = packed[0]; next[1] = packed[1]; next[10] = packed[10];
    const d2 = H.unpack(lv, next);
    const n0 = d.tiles.length, more = d2.tiles.length - n0;
    if (JSON.stringify([d2.tiles.slice(0, n0), d2.down, d2.gold, d2.obst]) !== JSON.stringify([d.tiles, d.down, d.gold, d.obst])) throw Error('Board changed at ' + lv);
    if (more !== (out.added ? 2 : 0) || (more && d2.faces[n0] !== d2.faces[n0 + 1] && !out.swaps)) throw Error('Added tiles wrong at ' + lv);
    if (!more && JSON.stringify(d2.faces.slice().sort()) !== JSON.stringify(d.faces.slice().sort())) throw Error('Pictures changed, not only swapped, at ' + lv);
    const left = R.check(lv, d2).filter(x => !(out.relaxed || []).includes(x));
    if (left.length) throw Error('Still breaks ' + left + ' at ' + lv);
    out.after = { clock: next[7], rate: next[8], strong: next[9], facts: clock ? R.facts(d2) : null, way: p0 ? p0.way : null, sim };
    out.hash = hash(next); out.row = next;
    rows.push(out);
    console.log(lv, 'was', JSON.stringify(before.clock), `on ${before.facts.on} vis ${before.facts.vis}`, '->', JSON.stringify(next[7]), clock ? `on ${out.after.facts.on} vis ${out.after.facts.vis}` : 'no clock',
      (out.relaxed || []).length ? 'RELAXED ' + out.relaxed : '', out.easier ? 'EASIER' : '', out.where || '', out.swaps ? 'SWAPS ' + out.swaps.length : '', out.added ? 'ADDED ' + JSON.stringify(out.added) : '', clock && out.after.facts.closed ? 'CLOSED ' + out.after.facts.closed : '', '| sensible', before.sim.sensible, '->', sim.sensible, '| strong', before.sim.strong, '->', sim.strong, '| focused', before.sim.focused, '->', sim.focused);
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
    if (r.board) { row[0] = r.board[0]; row[1] = r.board[1]; }      // tiles were added: the released tiles and pictures
    else if (r.swaps) { const f = [...row[1]]; for (const [j, k] of r.swaps.slice().reverse()) [f[j], f[k]] = [f[k], f[j]]; row[1] = f.join(''); }   // (one character per picture)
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
module.exports = { REVISION, REPORT, REPORT_LATER, SWAPS, hash, released, rests };
