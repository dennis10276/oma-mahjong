// Describe each fatal move, and profile each level's route to the clock (from the winning try).
// Usage: node features.js <www> <replays.json> <fatal.json> > features.json
const fs = require('fs');
const [www, repFile, fatalFile] = process.argv.slice(2);
const { board, solver } = require('./clockfeas.js')(www);
const rep = require('../replay_store.js').loadReplays(repFile);
const fatal = JSON.parse(fs.readFileSync(fatalFile, 'utf8')).filter(x => x.lv !== 299);

function parse(aid) {
  const chunks = Object.entries(rep[aid] || {}).filter(([k, c]) => k !== 'createdAt' && c && c.data)
    .map(([, c]) => ({ seq: c.seq || 0, d: JSON.parse(c.data) })).sort((a, b) => a.seq - b.seq);
  const ic = chunks.find(c => c.d.init);
  return { init: ic.d.init, events: chunks.flatMap(c => c.d.events || []) };
}
const cache = new Map();
function get(lv, aid) {
  const p = parse(aid);
  const sig = lv + ':' + p.init.state.f.join(',');
  if (!cache.has(sig)) { const B = board(p.init); cache.set(sig, { B, S: solver(B, { limit: 400000 }) }); }
  return { ...cache.get(sig), p };
}
// positions before each move of a try (stops after the clock)
function positions(B, p) {
  let alive = B.alive0.slice(), tray = (p.init.state.tr || []).slice();
  const list = [];
  for (const e of p.events) {
    if (e[1] !== 'state' || !e[2].a) continue;
    const s = e[2];
    const removed = s.a.filter(([, v]) => v === 0).map(([i]) => i);
    const undo = s.a.some(([, v]) => v === 1);
    if (!undo) list.push({ alive: alive.slice(), tray: tray.slice(), took: removed });
    for (const [i, v] of s.a) alive[i] = v;
    if (s.tr) tray = s.tr.slice();
    if (!alive[B.ck.i]) break;
  }
  return list;
}
function aboveSet(B, alive) { const seen = new Set(), todo = [B.ck.i]; while (todo.length) for (const j of B.nb.above[todo.pop()]) if (alive[j] && !seen.has(j)) { seen.add(j); todo.push(j); } return seen; }
// what a move is, as the player sees it
function kind(B, S, pos, i) {
  const faceIn = pos.tray.some(t => B.faces[t] === B.faces[i]);
  if (faceIn) return 'match';
  const twinFree = S.moves(pos.alive, pos.tray).some(m => m.i !== i && B.faces[m.i] === B.faces[i]);
  return twinFree ? 'freePair' : 'single';
}
const RANK = { match: 0, freePair: 1, single: 2 };
function roles(B, i, alive) {
  const r = [];
  const R = B.rules;
  if (R && R.keys.includes(i)) r.push('key');
  if (R && R.locks && R.locks.has(i)) r.push('lock');
  if (i === B.ck.i) r.push('clock');
  if (R) for (const k in R.ice) if (R.iceNb[k].includes(i)) r.push(+k === B.ck.i ? 'meltsClock' : 'melts');
  if (aboveSet(B, alive).has(i)) r.push('coversClock');
  return r;
}
const fatalRows = [], levelRows = new Map();
for (const x of fatal) {
  const { B, S, p } = get(x.lv, x.aid);
  if (x.fatal) {
    const pos = positions(B, p)[x.fatal.move - 1];
    const i = x.fatal.tiles[0];
    const k = kind(B, S, pos, i);
    const goodKinds = x.fatal.good.map(g => kind(B, S, pos, g));
    const bestGood = Math.min(...goodKinds.map(q => RANK[q]));
    fatalRows.push({ lv: x.lv, at: x.at, r: x.r, move: x.fatal.move, kind: k, roles: roles(B, i, pos.alive), legal: x.fatal.legal.length, good: x.fatal.good.length,
      goodKinds, naturalBeatsGood: RANK[k] < bestGood, trayBefore: pos.tray.length, delay: x.moves - x.fatal.move, reachedClock: x.clockAt != null, clockN: B.ck.n });
  }
  if (x.r === 'win' && !levelRows.has(x.lv)) {
    // the route to the clock on the winning try: at every position, how many moves keep the level winnable,
    // and is the most natural move (match > free pair > single) a losing one?
    const list = positions(B, p);
    const prof = [];
    for (const pos of list) {
      if (!pos.alive[B.ck.i]) break;
      const ms = S.moves(pos.alive, pos.tray);
      const rows = ms.map(m => { const [a, t] = S.apply(pos.alive, pos.tray, m); return { i: m.i, kind: kind(B, S, pos, m.i), ok: S.verdict(a, t) }; });
      const good = rows.filter(r => r.ok === true), bad = rows.filter(r => r.ok === false);
      const bestNatural = Math.min(...rows.map(r => RANK[r.kind]));
      const naturalRows = rows.filter(r => RANK[r.kind] === bestNatural);
      prof.push({ legal: rows.length, good: good.length, bad: bad.length,
        naturalLoses: naturalRows.filter(r => r.ok === false).length, naturalAll: naturalRows.length,
        tempting: bad.filter(r => r.kind !== 'single').length, took: pos.took, tookKind: kind(B, S, pos, pos.took[0]), tray: pos.tray.length,
        roleBad: bad.map(r => roles(B, r.i, pos.alive)).flat() });
    }
    const ice = B.rules ? Object.keys(B.rules.ice).length : 0;
    levelRows.set(x.lv, { lv: x.lv, clockN: B.ck.n, tiles: B.n, ice, keys: B.rules ? B.rules.keys.length : 0, route: prof });
  }
}
console.log(JSON.stringify({ fatalRows, levels: [...levelRows.values()] }));
