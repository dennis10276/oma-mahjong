'use strict';
// Build a board from hard parts of different live levels on another layout (hub updates/level-builder/parts-design.md).
// Each part goes on a place where its relations hold; its pictures are new; the tray it had is made by extra tiles of
// those pictures elsewhere; the rest is filled with pairs, for parts with given places along a winning order
// (route_deal.js). Then a hill-climb (swap pictures of filler tiles, flip a
// filler face-down, move the clock or a key) keeps the board with the most minutes of parts that still bite, the
// clock 15-30 moves away. Last, harden.js (noFree, keep: the same parts still bite) and the fairness checks.
const { otherMelters } = require('./place_together'), { dealApart, sameTogether } = require('./separate');
const { routeDeal } = require('./route_deal');
const E = require('../engine.js'), P = require('./parts.js'), FAIR = require('./fairness.js'), { harden, openingSpecials } = require('./harden.js');
const clone = x => JSON.parse(JSON.stringify(x));
const PICTURES = 36, MIN_CLOCK = 15, CAP = 30, MAX_OPEN = 1, MAX_EASY = 0.4;
const DEAL_MS = 150000, DEAD_AFTER = 10;

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); }
const pick = (xs, r) => xs[Math.floor(r() * xs.length)];
// tiles with the most tiles on top of them (any depth): where a clock 15-30 moves away can sit
function deep(tiles, n = 0.25) {
  const g = P.geometry(tiles), size = tiles.map((_, i) => { const seen = new Set(), st = [i]; while (st.length) for (const j of g.nb.above[st.pop()]) if (!seen.has(j)) { seen.add(j); st.push(j); } return seen.size; });
  // a corner must show (Dennis 2026-12-14 on 376: "I want to see a little corner"; 28 of the 30 hardest live levels)
  return [...tiles.keys()].filter(i => P.seen(tiles, i) >= 1).sort((a, b) => size[b] - size[a]).slice(0, Math.max(4, Math.ceil(tiles.length * n)));
}

function lay(tiles, parts, r, multipleDecisions) {
  if (!multipleDecisions) {
    const used=new Set(), placed=[];
    for (const part of parts) {
      const slots=pick(P.places(tiles,part,60,Math.floor(r()*1e9),used),r);
      if (!slots) return null;
      slots.forEach(i=>used.add(i));
      placed.push({part,slots});
    }
    return placed;
  }
  // Start with the hardest geometry to fit. Spare the deal search if any
  // individual part has no compatible location on this layout.
  const order=parts.map((part,index)=>({part,index})).sort((a,b)=>b.part.source.length-a.part.source.length);
  const fit=order.map(({part,index})=>({part,index,slots:P.places(tiles,part,24,Math.floor(r()*1e9))}));
  if (fit.some(entry=>!entry.slots.length)) return null;
  const placed=[];
  function place(depth,used) {
    if (depth===fit.length) return true;
    const {part,index,slots}=fit[depth];
    const available=depth===0 ? slots : P.places(tiles,part,6,Math.floor(r()*1e9),used);
    for(const map of available) {
      placed[index]={part,slots:map};
      if(place(depth+1,new Set([...used,...map]))) return true;
    }
    return false;
  }
  return place(0,new Set()) ? placed : null;
}

function fillerPairs(faces, incumbent, next, r, route) {
  const groups=new Map();
  faces.forEach((face,i)=>{
    if (face!==-1) return;
    const picture=incumbent[i];
    if (!groups.has(picture)) groups.set(picture,[]);
    groups.get(picture).push(i);
  });
  const leftovers=[], pairs=[];
  for(const slots of groups.values()) {
    if(slots.length%2) leftovers.push(slots.pop());
    for(let i=0;i<slots.length;i+=2) pairs.push([slots[i],slots[i+1]]);
  }
  if (route) {
    const position = new Map(route.map((tile, index) => [tile, index]));
    leftovers.sort((a, b) => position.get(a) - position.get(b));
  } else {
    for(let i=leftovers.length-1;i>0;i--) {
      const j=Math.floor(r()*(i+1));
      [leftovers[i],leftovers[j]]=[leftovers[j],leftovers[i]];
    }
  }
  for(let i=0;i+1<leftovers.length;i+=2) pairs.push([leftovers[i],leftovers[i+1]]);
  const available = PICTURES - next;
  const offset = Math.floor(r() * available);
  pairs.forEach(([a,b],i)=>{ faces[a]=faces[b]=next+(offset+i)%available; });
}

// On a host other tiles can melt a hand-written trap's frozen tile too (the roof, the rows above and below); each makes the
// ice one thicker, so the part's own melters still decide (Dennis 2026-12-18: "the ice can add 1 maybe if the stuff on top
// makes it thaw too quickly").
function dress(tiles, placed, r, fillerDown = 0, hostFaces = null, host = null) {
  const n = tiles.length, faces = new Array(n).fill(-1), down = new Array(n).fill(0), ice = {}, keys = [], locks = [];
  let clock = -1, next = 0;
  const g = P.geometry(tiles), free = new Set(E.legal(g, E.start(g)).filter(a => typeof a !== 'object'));
  const reserved = new Set(placed.flatMap(p => p.slots));
  const hostObstacles = host?.obst;
  const hostKeys = (hostObstacles?.keys ?? []).filter(i => !reserved.has(i));
  const protectedKeys = new Set(hostKeys);
  const outside = () => [...Array(n).keys()].filter(i => faces[i] < 0 && !reserved.has(i));
  const routeIndex = host?.solution ? new Map(host.solution.map((tile, index) => [tile, index])) : null;
  for (const { part: p, slots } of placed) {
    const labels = new Set([...p.labels,...p.tray]);
    if (next + labels.size > PICTURES) return null;
    const pic = new Map([...labels].map(label => [label, next++]));
    p.labels.forEach((label, k) => { faces[slots[k]] = pic.get(label); });
    slots.forEach((s, k) => { if (p.down[k] && !p.ice[k]) down[s] = 1; if (p.ice[k]) ice[s] = p.ice[k] + (p.ownMelters ? otherMelters(g, s, slots) : 0); if (p.key[k]) keys.push(s); if (p.lock[k]) locks.push(s); if (p.clock[k] && clock < 0) clock = s; });
    // the tray the part had: one tile of each tray picture elsewhere, then one more if a picture is still odd
    const needed = p.tray.map(l => pic.get(l));
    for (const f of pic.values()) {
      if ((faces.filter(x => x === f).length + needed.filter(x => x === f).length) % 2) needed.push(f);
    }
    for (const [index, f] of needed.entries()) {
      const open = outside().filter(slot => !protectedKeys.has(slot));
      let tile;
      if (routeIndex && hostFaces) {
        const oldFaces = new Set(slots.filter(slot => faces[slot] === f).map(slot => hostFaces[slot]));
        const fork = routeIndex.get(slots[p.choice?.[0]]) ?? 0;
        const inTray = index < p.tray.length;
        const distance = slot => {
          const at = routeIndex.get(slot) ?? n;
          return Math.abs(at - fork) + (oldFaces.has(hostFaces[slot]) ? 0 : n) + (inTray && at >= fork ? 2 * n : 0);
        };
        tile = open.sort((a, b) => distance(a) - distance(b))[0];
      } else tile = pick(open, r);
      if (tile === undefined) return null;
      faces[tile] = f;
    }
  }
  if (next >= PICTURES && outside().length) return null;
  if (hostFaces) fillerPairs(faces,hostFaces,next,r,host?.solution);
  const rest = outside().sort(() => r() - 0.5);
  for (let i = 0; i + 1 < rest.length; i += 2) {
    const face = next + Math.floor(r() * (PICTURES - next));
    faces[rest[i]] = faces[rest[i + 1]] = face;
  }
  // The mapped pieces own their positions. Keep the existing obstacles on
  // other tiles so the base route can still explain where the trap leads.
  for (const [tile, hits] of Object.entries(hostObstacles?.ice ?? {})) {
    if (!reserved.has(+tile)) ice[tile] = hits;
  }
  for (const tile of host?.down ?? []) {
    if (!reserved.has(tile) && !ice[tile]) down[tile] = 1;
  }
  if (!keys.length && hostKeys.length === 2) keys.push(...hostKeys);
  if (!locks.length && keys.length === 2 && keys.every(tile => hostKeys.includes(tile)) &&
      (hostObstacles.locks ?? []).every(tile => !reserved.has(tile))) {
    locks.push(...hostObstacles.locks ?? []);
  }
  const silver = hostObstacles?.keys2?.length &&
    [...hostObstacles.keys2, ...hostObstacles.locks2 ?? []].every(tile => !reserved.has(tile))
    ? { keys2: hostObstacles.keys2, locks2: hostObstacles.locks2 ?? [] } : {};
  const covered = [...Array(n).keys()].filter(i => !free.has(i));
  for (const i of covered) if (faces[i] >= 0 && !placed.some(q => q.slots.includes(i)) && r() < fillerDown) down[i] = 1;
  const hostClock = host?.clock?.i;
  if (clock < 0 && tiles[hostClock] && !reserved.has(hostClock) && !free.has(hostClock) && P.seen(tiles, hostClock)) {
    clock = hostClock;
  }
  if (clock < 0) clock = pick(deep(tiles).filter(i => !placed.some(q => q.slots.includes(i))), r);
  const notFree = covered.filter(i => i !== clock && !keys.includes(i) && !locks.includes(i));
  if (clock == null || keys.length > 2 || notFree.length < 2 - keys.length) return null;
  while (keys.length < 2) keys.push(pick(notFree.filter(i => !keys.includes(i)), r));
  if (!locks.length) locks.push(clock);
  // design.down is the list of face-down tile indices (engine.js game())
  // Dennis 2026-12-18: "make sure the builder places the same tiles not together". Part tiles keep their pictures.
  dealApart(tiles, faces, reserved, r).forEach((face, tile) => { faces[tile] = face; });
  return { tiles, faces, down: [...down.keys()].filter(i => down[i] && !ice[i]), clock: { i: clock, n: CAP },
    obst: { ice, keys: keys.slice(0, 2), locks: locks.filter(l => !keys.slice(0, 2).includes(l)), ...silver },
    ...(host?.solution ? { solution: host.solution } : {}) };
}

const calm = d => { const pr = P.pairs(d, d.solution); return !!pr && pr.open <= MAX_OPEN && pr.easyPicks <= pr.picks * MAX_EASY; };

function judge(d, placed, minClock, maxClock, spare, multipleDecisions, keepGuide = false, scoreEvidence = null, ms = 5000) {
  if (!d || P.seen(d.tiles, d.clock.i) < 1) return null;   // the clock shows a corner
  const c = E.clockShortest(E.game(clone(d)), { nodes: 200000, ms });
  if (!c || c.unsure) return null;
  const board = { ...clone(d), clock: { ...d.clock, n: Math.min(Math.max(c.k + spare, minClock), CAP) } };
  const g = E.game(clone(board));
  if (!keepGuide || !board.solution || !E.trace(g, board.solution).ok) {
    const w = E.winnable(g, E.start(g), { nodes: 300000, ms: 8000 });
    if (w.result !== 'win') return null;
    board.solution = E.flatten(w.path);
  }
  const st = P.stays(board, board.solution);
  if (!P.traySwitches(st)) return null;   // the tray must keep switching (Dennis on 381; at most 7 moves the same two)
  const choices=placed.map(q=>q.part.choice.map(k=>q.slots[k]));
  const evidence=multipleDecisions ? P.decisions(board,choices) : [];
  const res=placed.map((q,i)=>multipleDecisions ?
    {bites:evidence.some(w=>w.part===i),long:evidence.some(w=>w.part===i && w.runway>=4)}
    : P.bites(board,q.slots,choices[i],{route:board.solution}));
  const inRange=c.k>=minClock && c.k+spare<=maxClock, pr=P.pairs(board,board.solution);
  if (!pr) return null;
  const separate=multipleDecisions ? evidence.some(a=>evidence.some(b=>a.part!==b.part && a.at!==b.at))
    : res.filter(q=>q.bites).length>=2;
  const fraction=pr.picks ? pr.easyPicks/pr.picks : 0;
  const pairCost=Math.max(0,pr.open-MAX_OPEN)*3+Math.max(0,fraction-MAX_EASY)*20;
  const clockCost=Math.max(0,minClock-c.k,c.k+spare-maxClock)*2;
  const jointScore = scoreEvidence?.(evidence, E.trace(g, board.solution).clockStart);
  const ready=inRange && separate && pr.open<=MAX_OPEN && fraction<=MAX_EASY && (jointScore === undefined || jointScore >= 5);
  const donorScore=jointScore ?? res.reduce((sum,w,i)=>sum+(w.bites?placed[i].part.minutes*(w.long?1.5:1):0),0);
  const score=(ready?100:0) + donorScore - pairCost - clockCost;
  return { board, k: c.k, res, score, inRange, pr };
}

// A change that puts more of the same picture together is not taken (Dennis 2026-12-18).
function mutate(d, placed, r, fillerDown = 0) {
  const o = change(d, placed, r, fillerDown);
  return sameTogether(o.tiles, o.faces) > sameTogether(d.tiles, d.faces) ? clone(d) : o;
}

function change(d, placed, r, fillerDown = 0) {
  const o = clone(d), fixed = new Set(placed.flatMap(q => q.slots)), filler = [...Array(o.tiles.length).keys()].filter(i => !fixed.has(i));
  const kind = r();
  if (kind < 0.28 && d.solution) {
    const swap=pick(P.partnerSwaps(d,fixed),r);
    if (swap) { const [a,b]=swap; [o.faces[a],o.faces[b]]=[o.faces[b],o.faces[a]]; return o; }
  }
  if (kind < 0.48) {   // break a pair that is free at the start: one of its tiles trades pictures with a covered tile
    const g = E.game(clone(o)), free = new Set(E.legal(g, E.start(g)).filter(a => typeof a === 'number'));
    const open = filler.filter(i => free.has(i) && [...free].some(j => j !== i && o.faces[j] === o.faces[i]));
    const a = pick(open.length ? open : filler, r), b = pick(filler.filter(i => !free.has(i)), r);
    if (b !== undefined) [o.faces[a], o.faces[b]] = [o.faces[b], o.faces[a]];
  }
  else if (kind < 0.6) { const a = pick(filler, r), b = pick(filler, r); [o.faces[a], o.faces[b]] = [o.faces[b], o.faces[a]]; }
  else if (kind < 0.7 && o.obst.locks.length) {
    // An added lock can guard another cover. This changes which route needs
    // the key while retaining every lock that belongs to a donor part.
    const authored=new Set(placed.flatMap(q=>q.slots.filter((_,i)=>q.part.lock[i])));
    const from=pick(o.obst.locks.filter(i=>!authored.has(i)),r);
    const to=pick(filler.filter(i=>!o.obst.keys.includes(i) && !o.obst.locks.includes(i)),r);
    if (from!==undefined && to!==undefined) o.obst.locks=o.obst.locks.map(i=>i===from?to:i);
  }
  else if (kind < 0.75) { if (!fillerDown) return o; const a = pick(filler, r); if (!o.obst.ice[a]) o.down = o.down.includes(a) ? o.down.filter(x => x !== a) : o.down.concat(a).sort((x, y) => x - y); }   // no ice on face-down tiles
  else if (kind < 0.88 && !fixed.has(o.clock.i)) { const a = pick(deep(o.tiles, 0.4).filter(i => !fixed.has(i) && !o.obst.keys.includes(i)), r); if (a === undefined) return o; o.obst.locks = o.obst.locks.map(l => l === o.clock.i ? a : l); o.clock.i = a; }
  else { const k = Math.floor(r() * 2); if (!fixed.has(o.obst.keys[k])) o.obst.keys[k] = pick(filler.filter(i => i !== o.clock.i && !o.obst.locks.includes(i) && !o.obst.keys.includes(i)), r); }
  return o;
}

// fillerDown: chance a covered filler tile is face-down. Off: the parts keep their own face-down tiles (Dennis rated 379
// right with only those; fewer face-down tiles, less guessing).
function build({ layout, parts, seed = 1, iters = 120, accept = true, fillerDown = 0, wallMs = 1200000,
  maxClock = CAP, spare = 0, initial = null, placements = null, multipleDecisions = false, minClock = MIN_CLOCK,
  scoreEvidence = null }) {
  if (!Number.isInteger(minClock)||minClock<1||!Number.isInteger(maxClock)||
      maxClock<minClock||maxClock>CAP||![0,1].includes(spare)) return {fail:'clockOptions'};
  const r = rng(seed), start = Date.now();
  let placed = null, best = null;
  let fixed = null;
  if (placements !== null) {
    if (initial || !Array.isArray(placements) || placements.length !== parts.length ||
        !placements.every((slots, i) => Array.isArray(slots) && slots.length === parts[i].source.length &&
          slots.every(slot => Number.isInteger(slot) && slot >= 0 && slot < layout.tiles.length))) {
      return { fail: 'placementMismatch' };
    }
    const allSlots = placements.flat();
    const geometry = P.geometry(layout.tiles);
    if (new Set(allSlots).size !== allSlots.length ||
        !parts.every((part, i) => P.fits(layout.tiles, part, placements[i], geometry))) {
      return { fail: 'placementMismatch' };
    }
    fixed = parts.map((part, i) => ({ part, slots: placements[i] }));
    placed = fixed;
  }
  if (initial) {
    if (JSON.stringify(initial.design?.tiles)!==JSON.stringify(layout.tiles) || initial.parts?.length!==parts.length ||
        !parts.every((part,i)=>part.level===initial.parts[i].level && part.source.length===initial.parts[i].slots?.length &&
          P.fits(layout.tiles,part,initial.parts[i].slots))) return {fail:'initialPartsMismatch'};
    placed = parts.map((part,i)=>({part,slots:initial.parts[i].slots}));
    // A board from an earlier round passed this before: on a busy machine the 5 s of a new deal can run out on it.
    best = judge(initial.design,placed,minClock,maxClock,spare,multipleDecisions,true,scoreEvidence,30000);
    if (!best) return {fail:'initialRoute'};
  }
  // Parts with given places on a bare layout (the night run): the filler pictures are dealt along a winning order
  // (route_deal.js), the random deal is the second try. A place where the first deals show no order at all is given up
  // at once, and the search for a first deal stops after DEAL_MS (night of 19 Dec: every counting board had its first
  // deal within 124 s, attempts without one ran for 400 s).
  const routed = fixed && !layout.faces, partTiles = routed ? new Set(placements.flat()) : null;
  const dealUntil = start + (routed ? Math.min(wallMs, DEAL_MS) : wallMs);
  let orders = 0, deals = 0;
  for (let t = 0; t < 20 && !best && Date.now() < dealUntil; t++) {
    placed = fixed ?? lay(layout.tiles, parts, r, multipleDecisions);
    if (!placed) continue;
    for (let u = 0; u < 10 && !best && Date.now() < dealUntil; u++) {
      const warm = multipleDecisions && u % 2 === 0;
      const deal = dress(layout.tiles, placed, r, fillerDown, warm ? layout.faces : null, warm ? layout : null);
      if (routed && deal) {
        const along = routeDeal(deal, partTiles, { target: Math.round((minClock + maxClock) / 2), r });
        deals++; orders += Number(along.why !== 'never');
        if (along.deal && along.clockAt <= CAP) best = judge(along.deal, placed, minClock, maxClock, spare, multipleDecisions, true, scoreEvidence);
        if (best || along.why === 'never') continue;
      }
      best = judge(deal, placed, minClock, maxClock, spare, multipleDecisions, warm && !!layout.solution, scoreEvidence);
    }
    if (routed && deals >= DEAD_AFTER && !orders) break;
  }
  if (!best) return { fail: placed ? 'noWinnableDeal' : 'noPlace' };
  const dealMs = Date.now() - start;   // how long the first winnable deal took: to learn when an attempt can be given up
  for (let it = 0; it < iters && Date.now() - start < wallMs; it++) {
    const j = judge(mutate(best.board, placed, r, fillerDown), placed, minClock, maxClock, spare, multipleDecisions, false, scoreEvidence);
    if (j && j.score >= best.score) best = j;
  }
  const out = () => ({ design: best.board, layout: layout.level, dealMs, clock: { min: best.k, n: best.board.clock.n },
    parts: placed.map((q, i) => ({ level: q.part.level, minutes: q.part.minutes, slots: q.slots, bites: !!best.res[i].bites, long: !!best.res[i].long })) });
  if (best.pr.open > MAX_OPEN || best.pr.easyPicks > best.pr.picks * MAX_EASY) return { fail: 'easyPairs', pairs: best.pr, ...out() };
  if (!accept) return out();
  if (!best.inRange) return { fail: 'clock', ...out() };
  const biting = q => P.bites(q.d, q.slots, q.choice).bites;
  const keepers = placed.filter((q, i) => best.res[i].bites).map(q => ({ slots: q.slots, choice: q.part.choice.map(k => q.slots[k]) }));
  if (keepers.length < 2) return { fail: 'fewBite', ...out() };
  const startGates = openingSpecials(best.board);
  const clean = !startGates.clockFree && !startGates.freeKeys.length && FAIR.keysApart(best.board).ok;
  // A verified, concealed key and clock need no extra digging to make the level harder.
  const unchanged={design:best.board,clock:{min:best.k},added:[]};
  const h=multipleDecisions && clean ? unchanged : harden(best.board, { fatal: [], spare, cap: maxClock, wallMs: Math.max(0, wallMs - (Date.now() - start)), noFree: true, keep: d => keepers.every(q => biting({ d, ...q })) && P.traySwitches(P.stays(d)) && calm(d) });
  if (h.fail==='noGain' && clean) Object.assign(h,unchanged);
  if (!h.design) return { fail: 'harden:' + h.fail, ...out() };
  const hardenedGates = openingSpecials(h.design);
  if (hardenedGates.clockFree || hardenedGates.freeKeys.length) return { fail: 'harden:freeAtStart', ...out() };
  best = { ...best, board: h.design, k: h.clock.min, res: placed.map(q => P.bites(h.design, q.slots, q.part.choice.map(k => q.slots[k]))) };
  if (!calm(h.design) || !P.traySwitches(P.stays(h.design,h.design.solution))) return {fail:'finalRoute', ...out()};
  const choices=placed.map(q=>q.part.choice.map(i=>q.slots[i]));
  const evidence=multipleDecisions ? P.decisions(h.design,choices) : [];
  if (multipleDecisions && !evidence.some(a=>evidence.some(b=>a.part!==b.part && a.at!==b.at))) {
    return {fail:'singleDecision', ...out()};
  }
  if (!FAIR.keysApart(h.design).ok) return { fail: 'keysTogether', ...out() };
  if (FAIR.guessFree(h.design, { ms: 60000 }).result !== 'yes') return { fail: 'guess', ...out() };
  return { ...out(), hardened: h.added, ...(multipleDecisions ? {evidence} : {}) };
}

module.exports = { build, fillerPairs, dress, mutate };
