// For each level's start and route (winning try): classify every losing legal move by HOW it loses:
//  count  - a player counting moves to the clock can see it (clock no longer reachable in time, tray ignored)
//  tray   - the clock is reachable in time, but only by overfilling the tray (4th tile) on the way
//  after  - the clock can be taken in time, but the board can no longer be cleared after it
const fs = require('fs');
const [www, repFile, fatalFile] = process.argv.slice(2);
const { board, solver, L } = require('./clockfeas.js')(www);
const rep = require('../replay_store.js').loadReplays(repFile);
const fatal = JSON.parse(fs.readFileSync(fatalFile, 'utf8')).filter(x => x.lv !== 299);
function parse(aid) {
  const chunks = Object.entries(rep[aid] || {}).filter(([k, c]) => k !== 'createdAt' && c && c.data)
    .map(([, c]) => ({ seq: c.seq || 0, d: JSON.parse(c.data) })).sort((a, b) => a.seq - b.seq);
  const ic = chunks.find(c => c.d.init);
  return { init: ic.d.init, events: chunks.flatMap(c => c.d.events || []) };
}
// can the clock be taken in time if the tray did not matter? (DFS, memo on the board, admissible bound)
function makeCount(B) {
  const memo = new Map();
  const can = (i, a) => B.rules ? L.takeable(i, a, B.nb, B.rules, B.alive0) : L.isFree(i, a, B.nb);
  const above = a => { const seen = new Set(), todo = [B.ck.i]; while (todo.length) for (const j of B.nb.above[todo.pop()]) if (a[j] && !seen.has(j)) { seen.add(j); todo.push(j); } return seen.size; };
  return function ok(a, used) {
    if (!a[B.ck.i]) return true;
    if (used + above(a) + 1 > B.ck.n) return false;
    const k = a.join('');
    if (memo.has(k)) return memo.get(k);
    let r = false;
    for (let i = 0; i < B.n && !r; i++) { if (!a[i] || !can(i, a)) continue; const b = a.slice(); b[i] = 0; if (ok(b, used + 1)) r = true; }
    memo.set(k, r); return r;
  };
}
// reach the clock in time with the tray rule, ignoring what happens after
function makeReach(B) {
  const S2 = solver(B, { limit: 300000 });
  const memo = new Map();
  const can = (i, a) => B.rules ? L.takeable(i, a, B.nb, B.rules, B.alive0) : L.isFree(i, a, B.nb);
  function reach(alive, tray, used) {
    if (!alive[B.ck.i]) return true;
    if (used >= B.ck.n) return false;
    { const seen = new Set(), todo = [B.ck.i]; while (todo.length) for (const j of B.nb.above[todo.pop()]) if (alive[j] && !seen.has(j)) { seen.add(j); todo.push(j); } if (used + seen.size + 1 > B.ck.n) return false; }
    const k = alive.join('') + '|' + tray.map(t => B.faces[t]).sort().join(',');
    if (memo.has(k)) return memo.get(k);
    let ok = false;
    for (const m of S2.moves(alive, tray)) { const [a, t] = S2.apply(alive, tray, m); if (reach(a, t, used + 1)) { ok = true; break; } }
    memo.set(k, ok); return ok;
  }
  return reach;
}
const out = {};
const only = process.env.LV ? new Set(process.env.LV.split(',').map(Number)) : null;
const wins = fatal.filter(x => x.r === 'win' && (!only || only.has(x.lv)));
for (const w of wins) {
  const p = parse(w.aid), B = board(p.init), S = solver(B, { limit: 400000 }), reach = makeReach(B), countOk = makeCount(B);
  let alive = B.alive0.slice(), tray = (p.init.state.tr || []).slice();
  const steps = [];
  for (const e of p.events) {
    if (e[1] !== 'state' || !e[2].a) continue;
    if (!alive[B.ck.i]) break;
    if (!e[2].a.some(([, v]) => v === 1)) {
      const used = B.N0 - alive.reduce((a, b) => a + b, 0);
      const c = { count: 0, tray: 0, after: 0, legal: 0, good: 0 };
      for (const m of S.moves(alive, tray)) {
        c.legal++;
        const [a, t] = S.apply(alive, tray, m);
        const v = S.verdict(a, t);
        if (v === true) { c.good++; continue; }
        if (v === null) continue;
        if (!countOk(a, used + 1)) c.count++;
        else if (!reach(a, t, used + 1)) c.tray++; else c.after++;
      }
      steps.push(c);
    }
    for (const [i, v] of e[2].a) alive[i] = v;
    if (e[2].tr) tray = e[2].tr.slice();
  }
  out[w.lv] = steps; if (process.env.INC) fs.appendFileSync(process.env.INC, JSON.stringify({ lv: w.lv, steps }) + "\n");
  process.stderr.write(w.lv + ' ');
}
console.log(JSON.stringify(out));
