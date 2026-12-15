'use strict';
// Dennis 2026-12-14: thinking minutes, not guessing minutes; and keys that are not easy together.
const E = require('../engine.js');
const clone = x => JSON.parse(JSON.stringify(x));

// A face-down tile is unknown while something still lies on it (a free one can be turned over for free).
const hidden = (g, alive, j) => !!alive[j] && !!g.down[j] && g.nb.above[j].some(k => alive[k]);
const tallies = (g, s) => Array.from(s.alive).join('') + '|' + s.tray.map(t => g.faces[t]).sort((a, b) => a - b).join(',');

// Can the clock still be taken in time from here (nothing asked about after it)? 'yes', 'no' (proved) or 'unknown'
// (out of steps). g.lb is the engine's lower bound on the moves the clock still needs.
function reachesClock(g, s, budget) {
  const seen = new Set();
  let out = false;
  const dfs = st => {
    if (st.clockTaken) return true;
    if (st.moves + g.lb(st.alive) > g.clock.n) return false;
    const key = tallies(g, st);
    if (seen.has(key)) return false;
    if (--budget.n < 0) { out = true; return false; }
    seen.add(key);
    for (const a of E.legal(g, st)) { const nx = E.step(g, st, a); if (nx && dfs(nx)) return true; }
    return false;
  };
  return dfs(s) ? 'yes' : out ? 'unknown' : 'no';
}

// The route bets on a hidden tile when, the moment digging uncovers it, the clock can no longer be reached if
// that tile had been any other still-hidden picture. Dennis 2026-12-14 on 351 (the whale under the lollipop):
// a guess; on 320 (a parked tile whose partner lies hidden, but nothing depends on it): not a guess.
function hiddenBet(g, before, after, design, until=Infinity) {
  const shown = [], still = [];
  for (let j = 0; j < g.n; j++) {
    if (!hidden(g, before.alive, j)) continue;
    (hidden(g, after.alive, j) ? still : shown).push(j);
  }
  for (const t of shown) for (const u of still) {
    if(Date.now()>=until) return null;
    if (g.faces[t] === g.faces[u]) continue;
    const faces = g.faces.slice(); [faces[t], faces[u]] = [faces[u], faces[t]];
    const h = E.game({ ...clone(design), faces });
    // Only a proof counts: running out of steps is not a guess (Dennis 2026-12-14 on 341).
    if (reachesClock(h, after, { n: 20000 }) === 'no') return {revealed:t,alternative:u,at:before.moves};
  }
  return null;
}

function firstHiddenBet(design,{until=Infinity}={}) {
  const game=E.game(design),trace=E.trace(game,design.solution);
  if(!trace.ok) return null;
  for(const [i,state] of trace.states.entries()) {
    if(state.clockTaken||Date.now()>=until) break;
    const bet=hiddenBet(game,state,trace.states[i+1],design,until);
    if(bet) return bet;
  }
  return null;
}

// Is there a route to the clock that never bets on a hidden tile, after which the board can still be won?
function guessFree(design, { nodes = 300000, ms = 60000, rest = { nodes: 400000, ms: 10000 } } = {}) {
  const g = E.game(clone(design)), seen = new Set(), route = [], until = Date.now() + ms;
  let count = 0, gaveUp = false;
  function dfs(s) {
    if (s.clockTaken) {
      const r = E.winnable(g, s, rest).result;
      if (r === 'unknown') gaveUp = true;
      return r === 'win';
    }
    const key = tallies(g, s);
    if (seen.has(key)) return false;
    seen.add(key);
    if (++count > nodes || Date.now() > until) { gaveUp = true; return false; }
    for (const a of E.legal(g, s)) {
      const next = E.step(g, s, a);
      if (!next || E.winnable(g, next, rest).result === 'lose' || hiddenBet(g, s, next, design)) continue;
      route.push(a);
      if (dfs(next)) return true;
      route.pop();
      if (gaveUp) return false;
    }
    return false;
  }
  const ok = dfs(E.start(g));
  return ok ? { result: 'yes', route: route.slice() } : { result: gaveUp ? 'unknown' : 'no' };
}

function keysApart(design) {
  const g = E.game(clone(design)), s = E.start(g), ob = design.obst || {};
  const cover = k => { const out = new Set(), todo = [k]; while (todo.length) for (const j of g.nb.above[todo.pop()]) if (!out.has(j)) { out.add(j); todo.push(j); } return out; };
  const free = i => E.legal(g, s).includes(i);
  for (const keys of [ob.keys, ob.keys2]) {
    if (!keys || keys.length < 2) continue;
    const [a, b] = keys, ca = cover(a), cb = cover(b);
    if (ca.has(b) || cb.has(a)) return { ok: false, why: 'one key lies on the other' };
    if (free(a) && free(b)) return { ok: false, why: 'both keys free at the start' };
    if ([...ca].some(j => cb.has(j))) return { ok: false, why: 'one dig frees both keys' };
  }
  return { ok: true };
}

module.exports = { guessFree, firstHiddenBet, keysApart };
