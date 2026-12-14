'use strict';
// Build a board from hard parts of different live levels on another layout (hub updates/level-builder/parts-design.md).
// Each part goes on a place where its relations hold; its pictures are new; the tray it had is made by extra tiles of
// those pictures elsewhere; the rest is filled with pairs. Then a hill-climb (swap pictures of filler tiles, flip a
// filler face-down, move the clock or a key) keeps the board with the most minutes of parts that still bite, the
// clock 15-30 moves away. Last, harden.js (noFree, keep: the same parts still bite) and the fairness checks.
const E = require('../engine.js'), P = require('./parts.js'), FAIR = require('./fairness.js'), { harden } = require('./harden.js');
const clone = x => JSON.parse(JSON.stringify(x));
const PICTURES = 36, MIN_CLOCK = 15, CAP = 30, MAX_SECOND_WAIT = 0.6, MAX_OPEN = 1, MAX_EASY = 0.4;   // 17 hardest live levels: never 0.6; 381 was 0.7

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); }
const pick = (xs, r) => xs[Math.floor(r() * xs.length)];
// tiles with the most tiles on top of them (any depth): where a clock 15-30 moves away can sit
function deep(tiles, n = 0.25) {
  const g = P.geometry(tiles), size = tiles.map((_, i) => { const seen = new Set(), st = [i]; while (st.length) for (const j of g.nb.above[st.pop()]) if (!seen.has(j)) { seen.add(j); st.push(j); } return seen.size; });
  // a corner must show (Dennis 2026-12-14 on 376: "I want to see a little corner"; 28 of the 30 hardest live levels)
  return [...tiles.keys()].filter(i => P.seen(tiles, i) >= 1).sort((a, b) => size[b] - size[a]).slice(0, Math.max(4, Math.ceil(tiles.length * n)));
}

function lay(tiles, parts, r) {
  const used = new Set(), placed = [];
  for (const p of parts) {
    const ok = P.places(tiles, p, 60, Math.floor(r() * 1e9)).filter(m => m.every(s => !used.has(s)));
    if (!ok.length) return null;
    const m = pick(ok, r);
    m.forEach(s => used.add(s));
    placed.push({ part: p, slots: m });
  }
  return placed;
}

function dress(tiles, placed, r, fillerDown = 0) {
  const n = tiles.length, faces = new Array(n).fill(-1), down = new Array(n).fill(0), ice = {}, keys = [], locks = [];
  let clock = -1, next = 0;
  const g = P.geometry(tiles), free = new Set(E.legal(g, E.start(g)).filter(a => typeof a !== 'object'));
  const outside = () => [...Array(n).keys()].filter(i => faces[i] < 0);
  for (const { part: p, slots } of placed) {
    const pic = new Map();
    p.labels.forEach((l, k) => { if (!pic.has(l)) pic.set(l, next++ % PICTURES); faces[slots[k]] = pic.get(l); });
    p.tray.forEach(l => { if (!pic.has(l)) pic.set(l, next++ % PICTURES); });
    slots.forEach((s, k) => { if (p.down[k] && !p.ice[k]) down[s] = 1; if (p.ice[k]) ice[s] = p.ice[k]; if (p.key[k]) keys.push(s); if (p.lock[k]) locks.push(s); if (p.clock[k] && clock < 0) clock = s; });
    // the tray the part had: one tile of each tray picture elsewhere, then one more if a picture is still odd
    for (const l of p.tray) { const s = pick(outside(), r); faces[s] = pic.get(l); }
    for (const f of new Set(pic.values())) if (faces.filter(x => x === f).length % 2) { const s = pick(outside(), r); faces[s] = f; }
  }
  const rest = outside().sort(() => r() - 0.5);
  for (let i = 0; i + 1 < rest.length; i += 2) { const f = (next + Math.floor(r() * (PICTURES - Math.min(next, PICTURES - 6)))) % PICTURES; faces[rest[i]] = f; faces[rest[i + 1]] = f; }
  const covered = [...Array(n).keys()].filter(i => !free.has(i));
  for (const i of covered) if (faces[i] >= 0 && !placed.some(q => q.slots.includes(i)) && r() < fillerDown) down[i] = 1;
  if (clock < 0) clock = pick(deep(tiles).filter(i => !placed.some(q => q.slots.includes(i))), r);
  const notFree = covered.filter(i => i !== clock && !keys.includes(i) && !locks.includes(i));
  while (keys.length < 2) keys.push(pick(notFree.filter(i => !keys.includes(i)), r));
  if (!locks.length) locks.push(clock);
  // design.down is the list of face-down tile indices (engine.js game())
  return { tiles, faces, down: [...down.keys()].filter(i => down[i] && !ice[i]), clock: { i: clock, n: CAP }, obst: { ice, keys: keys.slice(0, 2), locks: locks.filter(l => !keys.slice(0, 2).includes(l)) } };
}

const calm = d => { const pr = P.pairs(d, d.solution); return !!pr && pr.open <= MAX_OPEN && pr.easy <= MAX_EASY; };

function judge(d, placed) {
  if (P.seen(d.tiles, d.clock.i) < 1) return null;   // the clock shows a corner
  const c = E.clockShortest(E.game(clone(d)), { nodes: 200000, ms: 5000 });
  if (!c || c.unsure) return null;
  const board = { ...clone(d), clock: { ...d.clock, n: Math.min(Math.max(c.k, MIN_CLOCK), CAP) } };
  const g = E.game(clone(board)), w = E.winnable(g, E.start(g), { nodes: 300000, ms: 8000 });
  if (w.result !== 'win') return null;
  board.solution = E.flatten(w.path);
  const st = P.stays(board, board.solution);
  if (!st || st.s2 >= MAX_SECOND_WAIT) return null;   // the tray must keep switching (Dennis on 381)
  const res = placed.map(q => P.bites(board, q.slots, q.part.choice.map(k => q.slots[k]), { route: board.solution }));
  const inRange = c.k >= MIN_CLOCK && c.k <= CAP, pr = P.pairs(board, board.solution);
  if (!pr) return null;
  // easy pairs cost score (Dennis on 383/384); 379, rated right: 1 open, 31% easy; hardest live: median 1 and 38%
  const easyCost = Math.max(0, pr.open - MAX_OPEN) * 3 + Math.max(0, pr.easy - MAX_EASY) * 20;
  const score = -easyCost + res.reduce((s, x, i) => s + (x.bites ? placed[i].part.minutes * (x.long ? 1.5 : 1) : 0), 0) - (inRange ? 0 : Math.abs(c.k - (c.k < MIN_CLOCK ? MIN_CLOCK : CAP)) * 2);
  return { board, k: c.k, res, score, inRange, pr };
}

function mutate(d, placed, r, fillerDown = 0) {
  const o = clone(d), fixed = new Set(placed.flatMap(q => q.slots)), filler = [...Array(o.tiles.length).keys()].filter(i => !fixed.has(i));
  const kind = r();
  if (kind < 0.3) {   // break a pair that is free at the start: one of its tiles trades pictures with a covered tile
    const g = E.game(clone(o)), free = new Set(E.legal(g, E.start(g)).filter(a => typeof a === 'number'));
    const open = filler.filter(i => free.has(i) && [...free].some(j => j !== i && o.faces[j] === o.faces[i]));
    const a = pick(open.length ? open : filler, r), b = pick(filler.filter(i => !free.has(i)), r);
    if (b !== undefined) [o.faces[a], o.faces[b]] = [o.faces[b], o.faces[a]];
  }
  else if (kind < 0.6) { const a = pick(filler, r), b = pick(filler, r); [o.faces[a], o.faces[b]] = [o.faces[b], o.faces[a]]; }
  else if (kind < 0.75) { if (!fillerDown) return o; const a = pick(filler, r); if (!o.obst.ice[a]) o.down = o.down.includes(a) ? o.down.filter(x => x !== a) : o.down.concat(a).sort((x, y) => x - y); }   // no ice on face-down tiles
  else if (kind < 0.88 && !fixed.has(o.clock.i)) { const a = pick(deep(o.tiles, 0.4).filter(i => !fixed.has(i) && !o.obst.keys.includes(i)), r); if (a === undefined) return o; o.obst.locks = o.obst.locks.map(l => l === o.clock.i ? a : l); o.clock.i = a; }
  else { const k = Math.floor(r() * 2); if (!fixed.has(o.obst.keys[k])) o.obst.keys[k] = pick(filler.filter(i => i !== o.clock.i && !o.obst.locks.includes(i) && !o.obst.keys.includes(i)), r); }
  return o;
}

// fillerDown: chance a covered filler tile is face-down. Off: the parts keep their own face-down tiles (Dennis rated 379
// right with only those; fewer face-down tiles, less guessing).
function build({ layout, parts, seed = 1, iters = 120, accept = true, fillerDown = 0, wallMs = 1200000 }) {
  const r = rng(seed), start = Date.now();
  let placed = null, best = null;
  for (let t = 0; t < 20 && !best; t++) {
    placed = lay(layout.tiles, parts, r);
    if (!placed) continue;
    for (let u = 0; u < 10 && !best; u++) best = judge(dress(layout.tiles, placed, r, fillerDown), placed);
  }
  if (!best) return { fail: placed ? 'noWinnableDeal' : 'noPlace' };
  for (let it = 0; it < iters && Date.now() - start < wallMs; it++) {
    const j = judge(mutate(best.board, placed, r, fillerDown), placed);
    if (j && j.score >= best.score) best = j;
  }
  const out = () => ({ design: best.board, layout: layout.level, clock: { min: best.k, n: best.board.clock.n },
    parts: placed.map((q, i) => ({ level: q.part.level, minutes: q.part.minutes, slots: q.slots, bites: !!best.res[i].bites, long: !!best.res[i].long })) });
  if (best.pr.open > MAX_OPEN || best.pr.easy > MAX_EASY) return { fail: 'easyPairs', pairs: best.pr, ...out() };
  if (!accept) return out();
  if (!best.inRange) return { fail: 'clock', ...out() };
  const biting = q => P.bites(q.d, q.slots, q.choice).bites;
  const keepers = placed.filter((q, i) => best.res[i].bites).map(q => ({ slots: q.slots, choice: q.part.choice.map(k => q.slots[k]) }));
  if (keepers.length < 2) return { fail: 'fewBite', ...out() };
  const h = harden(best.board, { fatal: [], spare: 0, cap: CAP, noFree: true, keep: d => keepers.every(q => biting({ d, ...q })) && (P.stays(d)?.s2 ?? 1) < MAX_SECOND_WAIT && calm(d) });
  // noGain = harden changed nothing; the board stands if nothing is free at the start already
  const free = new Set(E.legal(E.game(clone(best.board)), E.start(E.game(clone(best.board)))).filter(a => typeof a !== 'object'));
  const clean = !free.has(best.board.clock.i) && !best.board.obst.keys.some(k => free.has(k));
  if (h.fail === 'noGain' && clean) Object.assign(h, { design: best.board, clock: { min: best.k }, added: [] });
  if (!h.design) return { fail: 'harden:' + h.fail, ...out() };
  best = { ...best, board: h.design, k: h.clock.min, res: placed.map(q => P.bites(h.design, q.slots, q.part.choice.map(k => q.slots[k]))) };
  if (!FAIR.keysApart(h.design).ok) return { fail: 'keysTogether', ...out() };
  if (FAIR.guessFree(h.design, { ms: 60000 }).result !== 'yes') return { fail: 'guess', ...out() };
  return { ...out(), hardened: h.added };
}

module.exports = { build };
