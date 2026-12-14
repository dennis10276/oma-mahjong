// A "looks-useful" player: match > purposeful (dig to clock/key, melt ice, key, clock) > free pair > single, ties at random.
// From the start of every level: how often does it fall into the trap before the clock?
const fs = require('fs');
const [www, repFile, fatalFile] = process.argv.slice(2);
const { board, solver, L } = require('./clockfeas.js')(www);
const rep = require('../replay_store.js').loadReplays(repFile);
const fatal = JSON.parse(fs.readFileSync(fatalFile, 'utf8')).filter(x => x.lv !== 299);
function parse(aid) {
  const chunks = Object.entries(rep[aid] || {}).filter(([k, c]) => k !== 'createdAt' && c && c.data)
    .map(([, c]) => ({ seq: c.seq || 0, d: JSON.parse(c.data) })).sort((a, b) => a.seq - b.seq);
  return { init: chunks.find(c => c.d.init).d.init };
}
const closure = (B, alive, t) => { const seen = new Set(), todo = [t]; while (todo.length) for (const j of B.nb.above[todo.pop()]) if (alive[j] && !seen.has(j)) { seen.add(j); todo.push(j); } return seen; };
function score(B, S, alive, tray, i) {
  const R = B.rules;
  if (tray.some(t => B.faces[t] === B.faces[i])) return 0;
  let purposeful = i === B.ck.i || closure(B, alive, B.ck.i).has(i);
  if (R) { if (R.keys.includes(i)) purposeful = true;
    for (const k in R.ice) if (alive[+k] && R.iceNb[k].includes(i)) purposeful = true;
    for (const k of R.keys) if (alive[k] && closure(B, alive, k).has(i)) purposeful = true; }
  const pair = S.moves(alive, tray).some(o => o.i !== i && B.faces[o.i] === B.faces[i]);
  return purposeful ? (pair ? 1 : 2) : (pair ? 3 : 4);
}
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const out = [];
for (const w of fatal.filter(x => x.r === 'win')) {
  const p = parse(w.aid), B = board(p.init), S = solver(B, { limit: 400000 });
  let fell = 0, runs = Number(process.env.RUNS || 40), fellAt = [];
  for (let k = 0; k < runs; k++) {
    let alive = B.alive0.slice(), tray = (p.init.state.tr || []).slice(), mv = 0, dead = false;
    while (alive[B.ck.i]) {
      const ms = S.moves(alive, tray); if (!ms.length) { dead = true; break; }
      const sc = ms.map(m => score(B, S, alive, tray, m.i)); const best = Math.min(...sc);
      const pick = ms.filter((m, q) => sc[q] === best); const m = pick[Math.floor(rnd() * pick.length)];
      [alive, tray] = S.apply(alive, tray, m); mv++;
      if (S.verdict(alive, tray) === false) { dead = true; break; }
    }
    if (dead) { fell++; fellAt.push(mv); }
  }
  out.push({ lv: w.lv, fell, runs, medianFellAt: fellAt.sort((a, b) => a - b)[Math.floor(fellAt.length / 2)] || null });
  process.stderr.write(w.lv + ' ');
}
console.log(JSON.stringify(out));
