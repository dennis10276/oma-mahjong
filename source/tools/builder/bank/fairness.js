'use strict';
// Dennis 2026-12-14: thinking minutes, not guessing minutes; and keys that are not easy together.
const E = require('../engine.js');
const clone = x => JSON.parse(JSON.stringify(x));

// A face-down tile is unknown while something still lies on it (a free one can be flipped for free).
const known = (g, alive, j) => !g.down[j] || !g.nb.above[j].some(k => alive[k]);

// Parking a tile is a guess when every other copy of its picture is still hidden.
function blindPark(g, s, i) {
  if (s.tray.some(t => g.faces[t] === g.faces[i])) return false;
  const partners = [];
  for (let j = 0; j < g.n; j++) if (j !== i && s.alive[j] && g.faces[j] === g.faces[i]) partners.push(j);
  return !partners.some(j => known(g, s.alive, j));
}

// Is there a route to the clock without a guess, after which the board can still be won?
function guessFree(design, { nodes = 300000, rest = { nodes: 400000, ms: 10000 } } = {}) {
  const g = E.game(clone(design)), seen = new Set(), route = [];
  let count = 0, gaveUp = false;
  function dfs(s) {
    if (s.clockTaken) {
      const r = E.winnable(g, s, rest).result;
      if (r === 'unknown') gaveUp = true;
      return r === 'win';
    }
    const key = Array.from(s.alive).join('') + '|' + s.tray.map(t => g.faces[t]).sort((a, b) => a - b).join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    if (++count > nodes) { gaveUp = true; return false; }
    const rank = a => typeof a === 'object' ? 1 : s.tray.some(t => g.faces[t] === g.faces[a]) ? 0 : 2;
    for (const a of E.legal(g, s).sort((x, y) => rank(x) - rank(y))) {
      if (typeof a !== 'object' && blindPark(g, s, a)) continue;
      const next = E.step(g, s, a);
      if (!next) continue;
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

module.exports = { guessFree, keysApart, blindPark };
