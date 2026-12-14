// Every position Dennis faced before the clock (all tries, up to the fatal move or the clock): which moves were on offer,
// which kept the level winnable, which one he chose. Gives a catch rate per kind of losing move.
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
const closure = (B, alive, t) => { const seen = new Set(), todo = [t]; while (todo.length) for (const j of B.nb.above[todo.pop()]) if (alive[j] && !seen.has(j)) { seen.add(j); todo.push(j); } return seen; };
function tags(B, S, alive, tray, i) {
  const r = [], R = B.rules;
  if (tray.some(t => B.faces[t] === B.faces[i])) r.push('match');
  else if (S.moves(alive, tray).some(o => o.i !== i && B.faces[o.i] === B.faces[i])) r.push('freePair'); else r.push('single');
  if (i === B.ck.i) r.push('clock');
  if (R && R.keys.includes(i)) r.push('key');
  if (R) for (const k in R.ice) if (alive[+k] && R.iceNb[k].includes(i)) r.push(+k === B.ck.i ? 'meltsClock' : 'melts');
  if (closure(B, alive, B.ck.i).has(i)) r.push('digsClock');
  if (R) for (const k of R.keys) if (alive[k] && closure(B, alive, k).has(i)) { r.push('digsKey'); break; }
  if (!r.some(t => ['clock', 'key', 'meltsClock', 'melts', 'digsClock', 'digsKey'].includes(t))) r.push('noPurpose');
  return r;
}
const cache = new Map(), rows = [];
for (const x of fatal) {
  const p = parse(x.aid), sig = x.lv + p.init.state.f.join(',');
  if (!cache.has(sig)) { const B = board(p.init); cache.set(sig, { B, S: solver(B, { limit: 400000 }) }); }
  const { B, S } = cache.get(sig);
  let alive = B.alive0.slice(), tray = (p.init.state.tr || []).slice(), k = 0;
  for (const e of p.events) {
    if (e[1] !== 'state' || !e[2].a) continue;
    if (e[2].a.some(([, v]) => v === 1)) { for (const [i, v] of e[2].a) alive[i] = v; if (e[2].tr) tray = e[2].tr.slice(); continue; }
    k++;
    const chose = e[2].a.filter(([, v]) => v === 0).map(([i]) => i)[0];
    const offer = S.moves(alive, tray).map(m => { const [a, t] = S.apply(alive, tray, m); return { i: m.i, ok: S.verdict(a, t), tags: tags(B, S, alive, tray, m.i) }; });
    const anyBad = offer.some(o => o.ok === false), stillOk = S.verdict(alive, tray) === true;
    if (stillOk && anyBad) rows.push({ lv: x.lv, at: x.at, move: k, chose, offer: offer.map(o => ({ ok: o.ok, tags: o.tags, chosen: o.i === chose })) });
    for (const [i, v] of e[2].a) alive[i] = v;
    if (e[2].tr) tray = e[2].tr.slice();
    if (!alive[B.ck.i] || !stillOk) break;
    if (offer.find(o => o.i === chose && o.ok === false)) break;   // fatal: stop
  }
  process.stderr.write(x.lv + '/' + x.at + ' ');
}
console.log(JSON.stringify(rows));
