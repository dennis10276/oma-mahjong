// For every lost try that reached the clock: rebuild the position right after the clock was taken
// and ask the game's own exact solver (Layouts.solve) whether the board could still be cleared.
// Usage: node trap_check.js <www dir> <replays.json> <jobs.json> > out.json
const path = require('path'), fs = require('fs');
const [www, repFile, jobsFile] = process.argv.slice(2);
const L = require(path.resolve(www, 'layouts.js'));
const rep = require('./replay_store.js').loadReplays(repFile);
const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8'));
const LIMIT = +(process.env.LIMIT || 400000);

function rebuild(aid) {
  const chunks = Object.entries(rep[aid] || {}).filter(([k, c]) => k !== 'createdAt' && c && c.data)
    .map(([, c]) => ({ seq: c.seq || 0, d: JSON.parse(c.data) })).sort((a, b) => a.seq - b.seq);
  const initC = chunks.find(c => c.d.init);
  if (!initC) return { err: 'no init' };
  const init = initC.d.init;
  if (init.partial) return { err: 'partial' };
  const tiles = init.tiles.map(([x, y, z]) => ({ x, y, z }));
  const n = tiles.length, faces = init.state.f.slice();
  const alive = Uint8Array.from(init.state.a), down = Uint8Array.from(init.state.d || new Array(n).fill(0));
  let tray = (init.state.tr || []).slice(), ob = JSON.parse(JSON.stringify(init.state.ob || null));
  const ck = init.state.ck;
  if (!ck) return { err: 'no clock' };
  const events = chunks.flatMap(c => c.d.events || []);
  for (const e of events) {
    if (e[1] !== 'state') continue;
    const s = e[2];
    for (const [i, v] of s.a || []) alive[i] = v;
    for (const [i, v] of s.d || []) down[i] = v;
    if (s.tr) tray = s.tr.slice();
    if (s.ob) ob = s.ob;
    if (!alive[ck.i]) {
      const nb = L.neighbors(tiles);
      const rules = ob && ((Object.keys(ob.left || {}).length) || (ob.keys || []).length)
        ? { iceNb: L.iceNeighbors(tiles), ice: ob.left || {}, locks: ob.unlocked || !(ob.keys || []).length ? null : new Set(ob.locks), keys: ob.keys || [] } : null;
      const left = alive.reduce((a, b) => a + b, 0);
      // the tray as the game keeps it: tile indices waiting
      const t0 = Date.now();
      const sol = L.solve(tiles, nb, faces, Uint8Array.from(alive), tray.slice(), LIMIT, rules, down);
      // a 'false' from a solver that ran out of nodes is not proof: rerun counting nodes is not exposed,
      // so measure by time and by a second run with a larger limit
      let verdict = sol ? 'winnable' : 'lost';
      if (!sol) { const sol2 = L.solve(tiles, nb, faces, Uint8Array.from(alive), tray.slice(), LIMIT * 5, rules, down); if (sol2) verdict = 'winnable'; else verdict = 'lostOrUnknown'; }
      return { verdict, left, tray: tray.length, moves: s.m, ms: Date.now() - t0 };
    }
  }
  return { err: 'clock never taken in replay' };
}
const out = [];
for (const j of jobs) {
  if (!(j.clock && j.r !== 'win')) continue;
  try { out.push({ ...j, ...rebuild(j.aid) }); } catch (e) { out.push({ ...j, err: String(e).slice(0, 200) }); }
}
console.log(JSON.stringify(out, null, 1));
