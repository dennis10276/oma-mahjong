// Walk every try of levels 299-346 (Dennisisdebeste) up to the clock and find the fatal move:
// the first move after which the clock + full clear became impossible.
// Usage: node fatal.js <www> <replays.json> <jobs.json> > fatal.json
const fs = require('fs');
const [www, repFile, jobsFile] = process.argv.slice(2);
const { board, solver } = require('./clockfeas.js')(www);
const rep = require('../replay_store.js').loadReplays(repFile);
const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8'));
const only = process.env.LV ? new Set(process.env.LV.split(',').map(Number)) : null;

function parse(aid) {
  const chunks = Object.entries(rep[aid] || {}).filter(([k, c]) => k !== 'createdAt' && c && c.data)
    .map(([, c]) => ({ seq: c.seq || 0, d: JSON.parse(c.data) })).sort((a, b) => a.seq - b.seq);
  const ic = chunks.find(c => c.d.init);
  if (!ic || ic.d.init.partial) return null;
  return { init: ic.d.init, events: chunks.flatMap(c => c.d.events || []) };
}
const boards = new Map();   // level -> { B, S } shared across tries (same board)
const out = [];
for (const j of jobs) {
  if (only && !only.has(j.lv)) continue;
  const p = parse(j.aid); if (!p) { out.push({ ...j, err: 'no replay' }); continue; }
  const sig = j.lv + ':' + JSON.stringify(p.init.tiles).length + ':' + p.init.state.f.join(',');
  // keep only the current level's solver: its memo can grow to hundreds of MB, and jobs come level by level
  if (!boards.has(sig)) { for (const k of boards.keys()) if (!k.startsWith(j.lv + ':')) boards.delete(k); const B = board(p.init); boards.set(sig, { B, S: solver(B, { limit: 400000 }) }); }
  const { B, S } = boards.get(sig);
  let alive = B.alive0.slice(), tray = (p.init.state.tr || []).slice();
  const steps = [];   // position before each move, and the move
  let prevV = S.verdict(alive, tray);
  const startV = prevV;
  let fatal = null, idx = 0, clockAt = null;
  for (const e of p.events) {
    if (e[1] !== 'state' || !e[2].a) continue;
    const s = e[2];
    const before = { alive: alive.slice(), tray: tray.slice() };
    const removed = s.a.filter(([, v]) => v === 0).map(([i]) => i);
    const restored = s.a.filter(([, v]) => v === 1).map(([i]) => i);
    for (const [i, v] of s.a) alive[i] = v;
    if (s.tr) tray = s.tr.slice();
    if (restored.length) { prevV = S.verdict(alive, tray); continue; }   // undo
    idx++;
    const atClock = !alive[B.ck.i];
    const v = S.verdict(alive, tray);
    if (fatal === null && prevV === true && v === false) {
      // describe the choice at that moment
      const legal = S.moves(before.alive, before.tray);
      const good = legal.filter(m => { const [a, t] = S.apply(before.alive, before.tray, m); return S.verdict(a, t) === true; }).map(m => m.i);
      fatal = { move: idx, tiles: removed, legal: legal.map(m => m.i), good, trayBefore: before.tray.map(t => B.faces[t]), face: removed.map(i => B.faces[i]) };
    }
    prevV = v;
    if (atClock) { clockAt = idx; break; }
  }
  out.push({ lv: j.lv, at: j.at, r: j.r, aid: j.aid, startV, clockAt, moves: idx, fatal });
  process.stderr.write(`${j.lv}/${j.at} ${j.r} start=${startV} fatal=${fatal ? fatal.move : '-'}\n`);
}
console.log(JSON.stringify(out));
