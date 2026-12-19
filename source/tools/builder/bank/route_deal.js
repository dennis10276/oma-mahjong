'use strict';
// Deal the filler pictures along a winning order, so the board is winnable by construction.
//
// Why (night of 19 Dec 2026): pictures dealt at random put the twins of the tiles above the clock anywhere in the
// pile. Of the attempts with a place, 72% then found no winnable deal in 200 tries, and those took 63% of the
// computing time. Here the order comes first: with the parts and the specials in place, find an order that clears
// the board while the filler pictures are still open, going for the clock first; then give each two filler tiles
// that leave together the same picture.
//
//   routeDeal(deal, fixed, { target, hold, nodes, r }) -> { deal, clockAt } | { why: 'never' | 'budget' }
//     deal    a board from parts_build.js dress(): its filler pictures are dealt again, everything else stays
//     fixed   Set of the part tiles; they keep their pictures
//     target  the move the clock should be taken at: a pile that needs fewer tiles before the clock gets that many
//             needed tiles paired with tiles it does not need, which makes the shortest way longer
//     hold    how many filler tiles may wait in the tray for a twin that comes free later (0: twins leave together)
//     deal.solution is the order found; clockAt is the move that takes the clock on it (the shortest way is never longer)
const E = require('../engine.js');

const PATIENCE = 4;

function routeDeal(deal, fixed, { target = 22, hold = 2, nodes = 20000, r = Math.random } = {}) {
  const game = E.game(JSON.parse(JSON.stringify(deal))), count = deal.tiles.length, clock = deal.clock.i;
  const ice = deal.obst.ice || {}, locks = new Set(deal.obst.locks || []), keys = deal.obst.keys || [];
  const { above, left, right } = game.nb;
  // X: a part tile whose twin is a part tile too. P: a part tile whose twin lies outside the parts. F: filler.
  const inParts = new Map();
  for (const tile of fixed) inParts.set(deal.faces[tile], (inParts.get(deal.faces[tile]) || 0) + 1);
  const kind = deal.faces.map((face, tile) => !fixed.has(tile) ? 'F' : inParts.get(face) % 2 ? 'P' : 'X');
  const fits = (a, b) => kind[a] === 'X' || kind[b] === 'X' ? kind[a] === kind[b] && deal.faces[a] === deal.faces[b] : kind[a] === 'F' || kind[b] === 'F';

  // What has to go before a tile: its covers, the cheaper open side, both keys of its lock, its cheapest melters.
  const known = new Map(), open = new Set();
  const add = (into, more) => { for (const tile of more) into.add(tile); return into; };
  const need = tile => {
    if (known.has(tile)) return known.get(tile);
    if (open.has(tile)) return new Set();
    open.add(tile);
    const out = new Set(), withNeeds = list => { const all = new Set(); for (const t of list) { all.add(t); add(all, need(t)); } return all; };
    const extra = set => [...set].filter(t => !out.has(t)).length;
    add(out, withNeeds(above[tile]));
    if (locks.has(tile)) add(out, withNeeds(keys.filter(key => key !== tile)));
    const l = left[tile] || [], rt = right[tile] || [];
    if (l.length && rt.length) { const a = withNeeds(l), b = withNeeds(rt); add(out, extra(a) <= extra(b) ? a : b); }
    if (ice[tile]) {
      const melters = game.iceNb[tile].filter(t => !above[t].includes(tile)).map(t => withNeeds([t]));
      for (let hits = ice[tile]; hits > 0 && melters.length; hits--) { melters.sort((a, b) => extra(a) - extra(b)); add(out, melters.shift()); }
    }
    out.delete(tile); open.delete(tile); known.set(tile, out);
    return out;
  };
  const wanted = new Set(need(clock));
  for (let grew = true; grew;) {   // a part tile on the way brings its part twin with it
    grew = false;
    for (const tile of [...wanted]) {
      if (kind[tile] !== 'X') continue;
      const twins = [...fixed].filter(t => t !== tile && deal.faces[t] === deal.faces[tile]);
      if (twins.some(t => wanted.has(t) || t === clock)) continue;
      const twin = twins.sort((a, b) => need(a).size - need(b).size)[0];
      wanted.add(twin); add(wanted, need(twin)); grew = true;
    }
  }
  wanted.delete(clock);

  const gone = new Uint8Array(count), tray = [], order = [], pairs = [], tried = new Set();
  const heldAt = new Map(), freeSince = new Array(count);   // when a waiting tile was taken; when a tile was first seen free
  let left_ = count, visited = 0, loose = Math.max(0, target - (wanted.size + 1));
  const free = () => {
    const out = [];
    for (let t = 0; t < count; t++) {
      if (!gone[t] && above[t].every(x => gone[x]) && ((left[t] || []).every(x => gone[x]) || (right[t] || []).every(x => gone[x])) &&
          (!ice[t] || game.iceNb[t].filter(x => gone[x]).length >= ice[t]) && (!locks.has(t) || keys.every(key => gone[key]))) {
        out.push(t);
        if (freeSince[t] === undefined) freeSince[t] = order.length;
      }
    }
    return out;
  };
  // A waiting filler tile is matched with a tile that came free after it was taken (or after PATIENCE moves, or when
  // nothing else can go): two twins that lie free together are the easy pairs a hard level has few of.
  const later = (waiting, tile, forced) => !hold || forced || kind[waiting] === 'X' || freeSince[tile] >= heldAt.get(waiting) || order.length - heldAt.get(waiting) >= PATIENCE;
  const take = (tile, forced = false) => {
    gone[tile] = 1; left_--; order.push(tile);
    const at = tray.findIndex(waiting => fits(waiting, tile) && later(waiting, tile, forced));
    if (at < 0) { tray.push(tile); heldAt.set(tile, order.length); return { tile }; }
    const [matched] = tray.splice(at, 1), since = heldAt.get(matched);
    heldAt.delete(matched);
    if (kind[tile] !== 'X') pairs.push([matched, tile]);
    return { tile, matched, at, since };
  };
  const undo = step => {
    gone[step.tile] = 0; left_++; order.pop();
    for (let t = 0; t < count; t++) if (freeSince[t] > order.length) freeSince[t] = undefined;
    if (step.matched === undefined) { tray.pop(); heldAt.delete(step.tile); return; }
    tray.splice(step.at, 0, step.matched); heldAt.set(step.matched, step.since);
    if (kind[step.tile] !== 'X') pairs.pop();
  };
  // Everything that costs no choice: a twin for a waiting tile, the clock, part twins that are both free, then one
  // tile to wait in the tray (up to `hold`), and only when nothing else goes two free tiles that fit.
  // Before the clock only tiles on the way to it are taken, unless `any` says the way is blocked without others.
  function sweep(steps, any) {
    for (;;) {
      const now = free(), before = !gone[clock], onWay = t => !before || any || wanted.has(t);
      const twinFor = forced => {
        let best = null;
        for (const t of now) for (const waiting of tray) {
          if (!fits(waiting, t) || !later(waiting, t, forced) || !(onWay(t) || wanted.has(waiting))) continue;
          const score = (before && kind[t] !== 'X' && (loose > 0) === (wanted.has(t) !== wanted.has(waiting)) ? 2 : 0) + r();
          if (!best || score > best.score) best = { t, score, mixed: wanted.has(t) !== wanted.has(waiting) };
        }
        return best;
      };
      const twin = twinFor(false);
      if (twin) { if (before && twin.mixed && kind[twin.t] !== 'X') loose--; steps.push(take(twin.t)); continue; }
      if (tray.length > 2) return;
      if (before && now.includes(clock)) { steps.push(take(clock)); continue; }
      const partTwin = now.find(t => kind[t] === 'X' && now.some(u => u !== t && fits(t, u)));
      if (partTwin !== undefined) { steps.push(take(partTwin)); continue; }
      if (hold && tray.length < hold) {
        const waiters = now.filter(t => kind[t] !== 'X' && onWay(t));
        if (waiters.length) { steps.push(take(waiters[Math.floor(r() * waiters.length)])); continue; }
      }
      const forced = twinFor(true);
      if (forced) { if (before && forced.mixed && kind[forced.t] !== 'X') loose--; steps.push(take(forced.t, true)); continue; }
      let best = null;
      for (const a of now) for (const b of now) {
        if (a >= b || !fits(a, b) || !(onWay(a) || onWay(b))) continue;
        const mixed = wanted.has(a) !== wanted.has(b);
        const score = (kind[a] !== kind[b] ? 4 : 0) + (before && kind[a] !== 'X' && (loose > 0) === mixed ? 2 : 0) + r();
        if (!best || score > best.score) best = { a, b, score, mixed };
      }
      if (!best) return;
      if (before && best.mixed && kind[best.a] !== 'X') loose--;
      steps.push(take(best.a)); steps.push(take(best.b, true));
    }
  }
  // Then the choices: a tile that waits in the tray for its twin.
  function solve(any) {
    if (++visited > nodes) return false;
    const steps = [], looseBefore = loose;
    sweep(steps, any);
    if (!left_ && !tray.length) return true;
    const state = gone.join('') + '|' + tray.slice().sort((a, b) => a - b).join(',') + (any ? '+' : '');
    if (!tried.has(state)) {
      tried.add(state);
      const before = !gone[clock];
      if (tray.length < 3) {
        const waiters = free().filter(t => !before || any || wanted.has(t)).map(t => [(wanted.has(t) ? 0 : 1) + r() * 0.5, t]).sort((a, b) => a[0] - b[0]);
        for (const [, tile] of waiters) { const step = take(tile); if (solve(any)) return true; undo(step); }
      }
      if (before && !any && solve(true)) return true;
    }
    while (steps.length) undo(steps.pop());
    loose = looseBefore;
    return false;
  }
  if (!solve(false)) {   // holding tiles back can block the way: try again holding one fewer
    return hold ? routeDeal(deal, fixed, { target, hold: hold - 1, nodes, r }) : { why: visited > nodes ? 'budget' : 'never' };
  }

  // Pictures: a part tile gives its picture to the filler tile it left with; two filler tiles share one of the
  // pictures the deal had outside the parts.
  const partPictures = new Set([...fixed].map(t => deal.faces[t]));
  const spare = deal.faces.filter((face, t) => !fixed.has(t) && !partPictures.has(face)).sort((a, b) => a - b).filter((_, i) => i % 2 === 0);
  const faces = deal.faces.slice();
  for (const [a, b] of pairs) {
    if (kind[a] === 'P') faces[b] = deal.faces[a];
    else if (kind[b] === 'P') faces[a] = deal.faces[b];
    else faces[a] = faces[b] = spare.length ? spare.splice(Math.floor(r() * spare.length), 1)[0] : deal.faces[a];
  }
  return { deal: { ...JSON.parse(JSON.stringify(deal)), faces, solution: order.slice() }, clockAt: order.indexOf(clock) + 1 };
}

module.exports = { routeDeal };
