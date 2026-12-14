// The list of tries to analyse, made from the replays alone (no play history download needed):
// every try of a player on levels <from>..<to> of the normal track, in order, up to the first win of each level.
// Usage: node make_jobs.js <replays.json | archiveDir:pid> <from> <to> > jobs.json
const { loadReplays } = require('../replay_store.js');
const [src, from, to] = process.argv.slice(2);
const rep = loadReplays(src);
const tries = [];
for (const [aid, rec] of Object.entries(rep)) {
  const chunks = Object.entries(rec || {}).filter(([k, c]) => k !== 'createdAt' && c && c.data)
    .map(([, c]) => ({ seq: c.seq || 0, t: c.t || 0, d: JSON.parse(c.data) })).sort((a, b) => a.seq - b.seq);
  const ic = chunks.find(c => c.d.init);
  if (!ic || ic.d.init.partial) continue;
  const init = ic.d.init, m = /^L(\d+)$/.exec(init.key || '');
  if (!m || init.track) continue;                       // normal track only (grandma's own track differs)
  const lv = +m[1];
  if (lv < +from || lv > +to) continue;
  const alive = Uint8Array.from(init.state.a), ck = init.state.ck;
  let clock = false;
  for (const c of chunks) for (const e of c.d.events || []) if (e[1] === 'state' && e[2].a) {
    for (const [i, v] of e[2].a) alive[i] = v;
    if (ck && !alive[ck.i]) clock = true;
  }
  const win = alive.every(v => !v);
  tries.push({ lv, aid, at: +init.at, t: rec.createdAt || chunks[0].t, r: win ? 'win' : 'lost', clock });
}
tries.sort((a, b) => a.lv - b.lv || a.t - b.t);
const out = [], won = new Set();
for (const t of tries) { if (won.has(t.lv)) continue; out.push(t); if (t.r === 'win') won.add(t.lv); }
console.log(JSON.stringify(out));
