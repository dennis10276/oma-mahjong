// Minutes needed to clear the trap the first time (Dennis, 2026-12-14: the measure for a trap, not tries).
// Trap cleared = the first try that takes the clock in a position that can still be won (fatal.js: clock taken, no fatal move).
// Minutes = the full time of every earlier try + the time up to the clock in the clearing try.
// Time comes from the replay's own event clock; a gap between two events counts at most GAP_S seconds (app put away).
// Usage: node trap_time.js <replays.json | archiveDir:pid> <fatal.json> > trap_time.json
const { loadReplays } = require('../replay_store.js');
const fs = require('fs');
const [src, fatalFile] = process.argv.slice(2);
const GAP_S = +(process.env.GAP_S || 60);
const rep = loadReplays(src);
const tries = JSON.parse(fs.readFileSync(fatalFile, 'utf8'));

function timeline(aid) {
  const chunks = Object.entries(rep[aid] || {}).filter(([k, c]) => k !== 'createdAt' && c && c.data)
    .map(([, c]) => ({ seq: c.seq || 0, d: JSON.parse(c.data) })).sort((a, b) => a.seq - b.seq);
  const ic = chunks.find(c => c.d.init);
  const ck = ic && ic.d.init.state.ck, alive = ic ? Uint8Array.from(ic.d.init.state.a) : null;
  let prev = 0, active = 0, toClock = null;
  for (const c of chunks) for (const e of c.d.events || []) {
    const t = +e[0] || 0;
    active += Math.min(Math.max(t - prev, 0), GAP_S * 1000); prev = Math.max(prev, t);
    if (e[1] === 'state' && e[2].a && alive) { for (const [i, v] of e[2].a) alive[i] = v; if (ck && toClock === null && !alive[ck.i]) toClock = active; }
  }
  return { active, toClock };
}
const byLevel = new Map();
for (const x of tries) { if (!byLevel.has(x.lv)) byLevel.set(x.lv, []); byLevel.get(x.lv).push(x); }
const out = [];
for (const [lv, list] of [...byLevel].sort((a, b) => a[0] - b[0])) {
  if (list.some(x => x.startV !== true)) continue;           // board the solver cannot read
  let ms = 0, cleared = null, trapLosses = 0;
  for (const x of list) {
    const tl = timeline(x.aid);
    if (x.clockAt != null && !x.fatal) { ms += tl.toClock || 0; cleared = x.at; break; }
    ms += tl.active; if (x.fatal) trapLosses++;
  }
  out.push({ lv, minutes: +(ms / 60000).toFixed(1), clearedOnTry: cleared, trapLosses, tries: list.length });
}
console.log(JSON.stringify(out));
