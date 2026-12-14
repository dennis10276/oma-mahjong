// For every fatal move: the tile, whether the winning try also took that tile before the clock (right tile, wrong time),
// and how the position looked to a counting player right after it (could the clock still be reached ignoring the tray?).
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
function seq(p, ck) { // tiles taken in order until the clock
  const out = []; const alive = Uint8Array.from(p.init.state.a);
  for (const e of p.events) { if (e[1] !== 'state' || !e[2].a) continue; if (e[2].a.some(([, v]) => v === 1)) { for (const [i, v] of e[2].a) alive[i] = v; continue; }
    for (const [i, v] of e[2].a) { alive[i] = v; if (v === 0) out.push(i); } if (!alive[ck]) break; }
  return out;
}
// clock reachable ignoring the tray? (minimal moves to the clock, tray ignored) - IDDFS on removal sets
function clockDist(B, alive, cap) {
  const can = (i, a) => B.rules ? L.takeable(i, a, B.nb, B.rules, B.alive0) : L.isFree(i, a, B.nb);
  let frontier = [alive], seen = new Set([alive.join('')]);
  for (let d = 1; d <= cap; d++) {
    const next = [];
    for (const a of frontier) for (let i = 0; i < B.n; i++) { if (!a[i] || !can(i, a)) continue; if (i === B.ck.i) return d;
      const b = a.slice(); b[i] = 0; const k = b.join(''); if (!seen.has(k)) { seen.add(k); next.push(b); } }
    if (seen.size > 400000) return null;
    frontier = next;
  }
  return Infinity;
}
const wins = {}; for (const x of fatal) if (x.r === 'win') wins[x.lv] = x.aid;
const rows = [];
for (const x of fatal) {
  if (!x.fatal) continue;
  const p = parse(x.aid), B = board(p.init);
  const wp = parse(wins[x.lv]); const wroute = seq(wp, B.ck.i);
  const mine = seq(p, B.ck.i);
  const i = x.fatal.tiles[0];
  const k = x.fatal.move - 1;
  const before = Uint8Array.from(B.alive0); for (let q = 0; q < k; q++) before[mine[q]] = 0;
  const after = before.slice(); for (const t of x.fatal.tiles) after[t] = 0;
  const used = B.N0 - after.reduce((a, b) => a + b, 0);
  const dBefore = clockDist(B, before, B.ck.n), dAfter = clockDist(B, after, B.ck.n);
  rows.push({ lv: x.lv, at: x.at, tile: i, move: x.fatal.move, inWinRoute: wroute.indexOf(i), winRouteLen: wroute.length,
    clockDistBefore: dBefore, clockDistAfter: dAfter, movesLeftAfter: B.ck.n - used, countingSeesIt: dAfter != null && used + dAfter > B.ck.n,
    progress: dAfter != null && dBefore != null && dAfter < dBefore });
}
console.log(JSON.stringify(rows));
