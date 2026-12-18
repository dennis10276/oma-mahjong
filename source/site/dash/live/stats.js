/* Live dashboard (dash/live/): the numbers, worked out from what the database holds. No fetching and no HTML
   here, so the tests can feed it data directly (tests/t_dash_live.js); live.js fetches and draws.

   summarize(d, now) takes
     d.liveV      the version on the website (play/version.json): what every phone should be on
     d.scores     scores/<pid>  { name, t, online, level }          (t: last score upload, online: heartbeat)
     d.owners     owners/<pid>  { uid, t }                          (phones signed in since the database lock)
     d.last       { <pid>: newest plays/<pid> event }               (only players seen in the last 7 days)
     d.recent     { <pid>: { <key>: event } } of the last 24 hours (only players seen today)
     d.invites    invites/<code> = { cid, by, t }
     d.look       { <pid>: newest event that carries what they have on (th, bg, mu ...) }
     d.ends       { <pid>: [{ lv, z, at, r, ck, t }] } how their last level tries ended, oldest first (players seen in
                  the last 7 days, and the newest players who went quiet 1-6 weeks ago)
     d.founders   { count, seats }
     d.circles, d.reports, d.blocks, d.deletions, d.passOrders, d.passPending, d.passCheckout, d.ops
     d.ops.back   { t, ok, run, err, data: "<JSON text>" } the return numbers from the hub's nightly job (tools/return_stats.js)
     d.passApi    { up: true|false|null, ms }                       (null: not asked)
     d.site       { day: { <date>: counts }, trail: { <date>: { <visit>: { t, d, l, src, s } } } } the website's visit
                  counter (Cloud Function siteHit, functions/lib/site.js): ops/site/day of the last 31 days and the trails
                  of the days asked for
   and gives back one object with a part per panel and a list of things to look at ("todo"). */
'use strict';

const LiveStats = (() => {
  const MIN = 60e3, HOUR = 36e5, DAY = 864e5;
  const PRICE = 19.99;            // the Familiepas, incl. btw (website config.json passPriceNl; Play shows its own price per country)
  const ONLINE_MS = 90e3;         // the game's own "online" (features/family/presence.js)
  const FOUNDERS = 250;   // the first 250 get the gifts (owner, 17 Dec 2026); seats count on past it
  const ARCHIVE_LATE = 36 * HOUR; // the archive runs every night at 03:41 UTC
  const PENDING_LATE = DAY;       // a Play purchase not given to a circle within a day needs a look (Google refunds it after 3)

  const verParts = v => String(v || '').split('.').map(x => +x || 0);
  const verCmp = (a, b) => { a = verParts(a); b = verParts(b); for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x - y; } return 0; };
  const startOfDay = now => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const hidden = (pid, name) => pid.startsWith('test-') || (typeof hiddenFromRanking === 'function' && hiddenFromRanking(pid, name));
  const lastSeen = s => Math.max(Number(s && s.t) || 0, Number(s && s.online) || 0);
  const vals = o => Object.values(o || {}).filter(x => x && typeof x === 'object');

  function players(d, now) {
    const list = Object.entries(d.scores || {}).filter(([pid, s]) => s && s.name && !hidden(pid, s.name));
    const today = startOfDay(now), seen = list.map(([pid, s]) => ({ pid, name: String(s.name), level: Number(s.level) || 1, at: lastSeen(s) }));
    const within = ms => seen.filter(p => now - p.at < ms);
    const activeWeek = within(7 * DAY);
    const owners = d.owners || {};
    const signedWeek = activeWeek.filter(p => owners[p.pid] && owners[p.pid].uid).length;
    const count = Number(d.founders && d.founders.count) || 0;
    return {
      total: seen.length,
      online: within(ONLINE_MS).length,
      today: seen.filter(p => p.at >= today).length,
      week: activeWeek.length,
      month: within(30 * DAY).length,
      // the database lock: strict rules can go live once every active phone is signed in
      signedWeek, unsignedWeek: activeWeek.filter(p => !(owners[p.pid] && owners[p.pid].uid)).map(p => p.name).sort(),
      founders: { count, of: FOUNDERS, left: Math.max(0, FOUNDERS - count) },
      recent: [...seen].sort((a, b) => b.at - a.at).slice(0, 12),
    };
  }

  /* Who is stuck (owner, 2026-12-16: a family player quit after 27 tries on level 82, 21 of them lost to the clock, and
     nobody saw it): the last level try was not a win and it was try 8 or later. gone: not seen for a week or more. */
  const STUCK_TRIES = 8;
  function stuck(d, now) {
    const rows = [];
    for (const [pid, list] of Object.entries(d.ends || {})) {
      const s = d.scores && d.scores[pid], e = list && list[list.length - 1];
      if (!s || !s.name || hidden(pid, s.name) || !e || e.r === 'win' || !((Number(e.at) || 0) >= STUCK_TRIES)) continue;
      const lost = list.filter(x => x.lv === e.lv && !x.z === !e.z && x.r === 'stuck'), quiet = Math.floor((now - lastSeen(s)) / DAY);
      rows.push({ pid, name: String(s.name), level: Number(e.lv) || 0, sun: !!e.z, tries: Number(e.at), clock: lost.filter(x => x.ck).length, of: lost.length, quiet, gone: quiet >= 7 });
    }
    return rows.sort((a, b) => (b.gone - a.gone) || (b.tries - a.tries));
  }

  // which version the players run, and whether the phones follow the website's version
  function app(d, now) {
    const live = String(d.liveV || '');
    const names = Object.fromEntries(Object.entries(d.scores || {}).map(([pid, s]) => [pid, s && s.name]));
    const byV = {}, byDev = {}, behind = [];
    for (const [pid, e] of Object.entries(d.last || {})) {
      if (!e || !e.v || hidden(pid, names[pid]) || now - (Number(e.t) || 0) > 7 * DAY) continue;
      byV[e.v] = (byV[e.v] || 0) + 1;
      const dev = e.dev || '?', g = byDev[dev] || (byDev[dev] = { n: 0, current: 0 });
      g.n++;
      if (live && verCmp(e.v, live) >= 0) g.current++;
      else if (live) behind.push({ pid, name: names[pid] || pid, v: e.v, dev, t: Number(e.t) || 0 });
    }
    const n = Object.values(byV).reduce((a, b) => a + b, 0);
    const current = Object.values(byDev).reduce((a, g) => a + g.current, 0);
    // the last 24 hours: errors and starts per version (a new version that throws errors shows here first)
    const day = { opens: 0, ends: 0, errors: 0, passErrors: 0, byV: {} };
    const errs = [];
    for (const [pid, evs] of Object.entries(d.recent || {})) {
      if (hidden(pid, names[pid])) continue;
      for (const e of vals(evs)) {
        if (now - (Number(e.t) || 0) > DAY) continue;
        const v = e.v || '?', row = day.byV[v] || (day.byV[v] = { opens: 0, errors: 0 });
        if (e.k === 'open') { day.opens++; row.opens++; }
        else if (e.k === 'end') day.ends++;
        else if (e.k === 'err') { day.errors++; row.errors++; errs.push({ name: names[pid] || pid, v, dev: e.dev || '?', t: Number(e.t) || 0, msg: String(e.msg || e.m || e.e || '') }); }
        else if (e.k === 'pass_error') day.passErrors++;
      }
    }
    errs.sort((a, b) => b.t - a.t);
    return {
      live, n, current, share: n ? current / n : null,
      versions: Object.entries(byV).sort(([a], [b]) => verCmp(b, a)).map(([v, k]) => ({ v, n: k, live: v === live })),
      devices: Object.entries(byDev).sort(([, a], [, b]) => b.n - a.n).map(([dev, g]) => ({ dev, ...g })),
      behind: behind.sort((a, b) => b.t - a.t),
      day, errors: errs.slice(0, 8),
    };
  }

  // what each player of this week has on: d.look = { <pid>: newest event with th/bg } (telemetry.js lookInfo)
  function looks(d, now) {
    const names = Object.fromEntries(Object.entries(d.scores || {}).map(([pid, s]) => [pid, s && s.name]));
    const counts = { bg: {}, th: {}, mu: {} }, players = [];
    let week = 0;
    for (const [pid, s] of Object.entries(d.scores || {})) {
      if (!s || !s.name || hidden(pid, s.name) || now - lastSeen(s) >= 7 * DAY) continue;
      week++;
      const e = d.look && d.look[pid];
      if (!e) continue;
      const p = { pid, name: String(s.name), bg: e.bg || '', th: e.th || '', mu: e.mu || '', mx: !!e.mx, sx: e.sx || '', t: Number(e.t) || 0 };
      players.push(p);
      for (const k of ['bg', 'th', 'mu']) if (p[k]) counts[k][p[k]] = (counts[k][p[k]] || 0) + 1;
    }
    const sorted = o => Object.entries(o).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
    return { n: players.length, unknown: week - players.length, players: players.sort((a, b) => a.name.localeCompare(b.name)),
      counts: { bg: sorted(counts.bg), th: sorted(counts.th), mu: sorted(counts.mu) } };
  }

  /* Who brought whom (the owner, 2026-12-16: "how many new players are using their own circles and if that player will
     invite someone and who is in whos circle and how that all is connected"). From circles/ and invites/:
     a member who joined with an invite code (members/<pid>.via) was invited by invites/<code>.by (or, when the code
     is gone, by the circle's owner). The family circle (kind legacy) is left out: nobody joins it by invite.
     New player = in a circle, but not in the family circle (they came after circles started). */
  function network(d, now) {
    const cardName = {};
    for (const c of Object.values(d.circles || {})) for (const [pid, m] of Object.entries((c && c.members) || {})) if (m && m.name && !cardName[pid]) cardName[pid] = String(m.name);
    const names = pid => (d.scores && d.scores[pid] && d.scores[pid].name) || cardName[pid] || pid;
    const level = pid => Number(d.scores && d.scores[pid] && d.scores[pid].level) || 0;
    const all = Object.entries(d.circles || {}).filter(([, c]) => c && c.owner);
    const family = new Set(), inCircle = new Set(), owns = {}, joined = {};
    for (const [cid, c] of all) {
      const mem = Object.entries(c.members || {});
      if (c.kind === 'legacy') { mem.forEach(([pid]) => family.add(pid)); continue; }
      (owns[c.owner] = owns[c.owner] || []).push({ cid, name: String(c.name || cid), n: mem.length, kind: c.kind });
      for (const [pid, m] of mem) {
        inCircle.add(pid);
        if (pid === c.owner || !m || !m.via) continue;
        const by = (d.invites && d.invites[m.via] && d.invites[m.via].by) || c.owner;
        if (by === pid) continue;
        // the first circle someone joined by invite tells who brought them in
        const t = Number(m.t) || 0;
        if (!joined[pid] || t < joined[pid].t) joined[pid] = { by, cid, t, name: String(c.name || cid) };
      }
    }
    for (const pid of Object.keys(owns)) inCircle.add(pid);
    const invitedBy = pid => joined[pid] && joined[pid].by;
    const kids = {};
    for (const [pid, j] of Object.entries(joined)) (kids[j.by] = kids[j.by] || []).push(pid);
    const isNew = pid => !family.has(pid) && !hidden(pid, names(pid));
    const fresh = [...inCircle].filter(isNew);
    const invitedFresh = fresh.filter(pid => invitedBy(pid));
    const ownCircle = fresh.filter(pid => owns[pid]), inviter = fresh.filter(pid => (kids[pid] || []).length);
    // generations: 1 = brought in by someone who was not invited (the family, a founder), 2 = by a generation-1 player, ...
    const depth = {}, gen = pid => { if (depth[pid] !== undefined) return depth[pid]; depth[pid] = 0; const by = invitedBy(pid); return depth[pid] = by ? gen(by) + 1 : 0; };
    const gens = {};
    for (const pid of Object.keys(joined)) { const g = gen(pid); gens[g] = (gens[g] || 0) + 1; }
    // the tree: everyone who brought someone in, from the players nobody invited
    const node = (pid, seen = new Set()) => {
      seen.add(pid);
      return { pid, name: String(names(pid)), level: level(pid), family: family.has(pid), owns: owns[pid] || [],
        via: joined[pid] ? joined[pid].name : '', kids: (kids[pid] || []).filter(k => !seen.has(k)).sort((a, b) => (joined[a].t || 0) - (joined[b].t || 0)).map(k => node(k, seen)) };
    };
    const roots = Object.keys(kids).filter(pid => !invitedBy(pid)).sort((a, b) => (kids[b] || []).length - (kids[a] || []).length);
    const size = n => 1 + n.kids.reduce((a, k) => a + size(k), 0);
    const tree = roots.map(pid => node(pid)).sort((a, b) => size(b) - size(a));
    const top = Object.entries(kids).map(([pid, list]) => ({ pid, name: String(names(pid)), n: list.length, family: family.has(pid),
      further: list.filter(k => (kids[k] || []).length).length })).sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1));
    // whose circle is whose: every circle with its members and who brought each member in
    const circles = all.filter(([, c]) => c.kind !== 'legacy').map(([cid, c]) => ({ cid, name: String(c.name || cid), kind: c.kind, owner: c.owner, ownerName: String(names(c.owner)),
      from: c.from && d.circles[c.from] ? String(d.circles[c.from].name || c.from) : '',
      members: Object.entries(c.members || {}).sort(([, a], [, b]) => (a.t || 0) - (b.t || 0)).map(([pid, m]) => ({ pid, name: String((m && m.name) || names(pid)), owner: pid === c.owner,
        by: pid === c.owner ? '' : String(m && m.via ? names((d.invites && d.invites[m.via] && d.invites[m.via].by) || c.owner) : ''), j: Number(m && m.j) || 0 })) }))
      .sort((a, b) => b.members.length - a.members.length || (a.name < b.name ? -1 : 1));
    const nf = fresh.length;
    return {
      fresh: nf, invited: invitedFresh.length, ownCircle: ownCircle.length, inviter: inviter.length,
      ownShare: nf ? ownCircle.length / nf : null, inviteShare: nf ? inviter.length / nf : null,
      // how many new players one invited player brings in on average (above 1, it grows by itself)
      k: invitedFresh.length ? invitedFresh.reduce((a, pid) => a + (kids[pid] || []).length, 0) / invitedFresh.length : null,
      gens: Object.entries(gens).map(([g, n]) => ({ g: Number(g), n })).sort((a, b) => a.g - b.g),
      top: top.slice(0, 10), tree, circles,
    };
  }

  function circles(d, now) {
    const kinds = { legacy: 0, founder: 0, extra: 0 }, states = { free: 0, pass: 0, trial: 0, open: 0, sleeping: 0 };
    let members = 0, full = 0, biggest = 0;
    const expiring = [], list = [];
    for (const [cid, c] of Object.entries(d.circles || {})) {
      if (!c || !c.owner) continue;
      const n = Object.keys(c.members || {}).length, cap = Number(c.cap) || 8;
      kinds[c.kind] = (kinds[c.kind] || 0) + 1;
      if (c.kind !== 'legacy') { members += n; biggest = Math.max(biggest, n); if (n >= cap) full++; }
      const st = stateOf(c, now);
      states[st] = (states[st] || 0) + 1;
      const until = Number(c.pass && c.pass.until) || 0;
      if (until > now && until - now < 30 * DAY) expiring.push({ cid, name: String(c.name || cid), until });
      list.push({ cid, name: String(c.name || cid), kind: c.kind, n, cap, state: st, until, t: Number(c.t) || 0 });
    }
    const counted = kinds.founder + kinds.extra;
    return {
      total: list.length, kinds, states, members, full, biggest,
      avg: counted ? members / counted : 0,
      expiring: expiring.sort((a, b) => a.until - b.until),
      newest: list.filter(c => c.kind !== 'legacy').sort((a, b) => b.t - a.t).slice(0, 8),
    };
  }
  // the same states as the game (features/circles/circles.js state()), named for the dashboard
  function stateOf(c, now) {
    if (c.kind === 'legacy' || c.kind === 'founder' || c.kind === 'launch') return 'free';
    if ((Number(c.pass && c.pass.until) || 0) > now) return 'pass';
    const start = Number(c.trial && c.trial.start) || 0;
    if (!start) return 'open';
    return start + 7 * DAY > now ? 'trial' : 'sleeping';
  }

  function payments(d, now) {
    const orders = vals(d.passOrders);
    const src = { play: { paid: 0, refunded: 0 }, mollie: { paid: 0, refunded: 0 } };
    let week = 0, month = 0, stuck = 0, orphan = 0;
    for (const o of orders) {
      const s = src[o.src] || (src[o.src] = { paid: 0, refunded: 0 });
      if (o.state === 'refunded') s.refunded++;
      else if (o.state === 'granted' || o.state === 'orphan') {
        s.paid++;
        if (now - (Number(o.t) || 0) < 7 * DAY) week++;
        if (now - (Number(o.t) || 0) < 30 * DAY) month++;
        if (o.state === 'orphan') orphan++;
      } else if (now - (Number(o.t) || 0) > HOUR) stuck++;   // 'granting' for an hour: the server stopped halfway
    }
    const paid = Object.values(src).reduce((a, s) => a + s.paid, 0), refunded = Object.values(src).reduce((a, s) => a + s.refunded, 0);
    const pending = vals(d.passPending), late = pending.filter(p => now - (Number(p.t) || 0) > PENDING_LATE).length;
    // the website's checkouts: paid ones turn up in passOrders; the confirmation e-mail is legally needed
    const checkouts = vals(d.passCheckout);
    const molliePays = new Set(orders.filter(o => o.src === 'mollie' && o.state !== 'refunded').map(o => String(o.order)));
    const paidCo = checkouts.filter(c => molliePays.has(String(c.pay)));
    const unmailed = paidCo.filter(c => !c.mailed && now - (Number(c.t) || 0) > HOUR).length;
    const open = checkouts.filter(c => !molliePays.has(String(c.pay))).length;
    return {
      paid, refunded, week, month, stuck, orphan, src,
      gross: Math.round(paid * PRICE * 100) / 100, price: PRICE,
      pending: pending.length, pendingLate: late,
      checkouts: checkouts.length, open, unmailed,
      api: d.passApi || { up: null },
    };
  }

  function care(d, now) {
    const reports = Object.entries(d.reports || {}).filter(([, r]) => r && !r.done).map(([id, r]) => ({ id, ...r })).sort((a, b) => (b.t || 0) - (a.t || 0));
    let blockPairs = 0, blockers = 0;
    for (const list of Object.values(d.blocks || {})) { const n = Object.keys(list || {}).length; if (n) { blockers++; blockPairs += n; } }
    // only requests that wait for the admin's click (a number); approved ones are { t, ok[, done] } (dash/circles-admin.js)
    const del = Object.entries(d.deletions || {}).filter(([, t]) => typeof t === 'number').map(([pid, t]) => ({ pid, t })).sort((a, b) => a.t - b.t);
    return { reports, blockPairs, blockers, deletions: del, oldestDeletion: del.length ? now - del[0].t : 0 };
  }

  function archive(d, now) {
    const a = d.ops && d.ops.archive;
    if (!a || !a.t) return { known: false };
    const age = now - Number(a.t);
    return { known: true, t: Number(a.t), age, ok: a.ok === true, late: age > ARCHIVE_LATE, n: Number(a.n) || 0, run: String(a.run || ''), total: Number(a.total) || 0 };
  }

  /* Do players come back? (2.02 part A) The private hub's nightly job (tools/return_stats.js) works the numbers out from
     all of plays/ and writes ops/back = { t, ok, run, err, data: "<JSON text>" }; this only unpacks it. A failed night
     keeps the last good data. Missing or unreadable data: known false. */
  const BACK_LATE = 36 * HOUR;    // the job runs every night at 03:41 UTC, with the archive
  function back(d, now) {
    const b = d.ops && d.ops.back;
    let data = null;
    try { data = b && typeof b.data === 'string' ? JSON.parse(b.data) : null; } catch (e) { data = null; }
    const t = Number(b && b.t) || 0, ok = !(b && b.ok === false), err = String((b && b.err) || '');
    if (!data || typeof data !== 'object' || !data.head) return { known: false, failed: !!b && !ok, err, t };
    return { ...data, known: true, t, ok, failed: !ok, err, run: String(b.run || ''), late: now - t > BACK_LATE };
  }

  /* The website (the owner, 17 Dec 2026: "who did what on my site"): counts per Amsterdam day and visit trails
     from ops/site (functions/lib/site.js has the format). uv/uc/ue/ug = per visit once, so they make the funnels.
     Visitor matching: direct pid on the trail -> IP match (ops/site/playerIp or linked trails) -> known flag ->
     soft time+device guess against recent game opens (last 24h) when the visit went into the game. */
  const AMS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' });
  const amsDay = t => AMS.format(new Date(t));
  const GUESS_MS = 3 * MIN;
  function site(d, now) {
    const days = (d.site && d.site.day) || {}, trails = (d.site && d.site.trail) || {}, playerIp = (d.site && d.site.playerIp) || {};
    const scores = d.scores || {};
    const today = amsDay(now);
    const back = n => amsDay(now - n * DAY);
    const num = x => Number(x) || 0;
    const add = (into, o) => { for (const [k, v] of Object.entries(o || {})) into[k] = (into[k] || 0) + num(v); };
    const span = n => {   // the last n days, today included
      const from = back(n - 1), out = { visits: 0, views: 0, v: {}, c: {}, e: {}, src: {}, dev: {}, lang: {}, land: {}, uv: {}, uc: {}, ue: {}, ug: {} };
      for (const [k, c] of Object.entries(days)) {
        if (k < from || k > today || !c || typeof c !== 'object') continue;
        out.visits += num(c.visits); out.views += num(c.views);
        for (const g of ['v', 'c', 'e', 'src', 'dev', 'lang', 'land', 'uv', 'uc', 'ue', 'ug']) add(out[g], c[g]);
      }
      out.game = num(out.ug.game); out.install = num(out.ug.install); out.newp = num(out.ue.newplayer);
      out.pass = { page: num(out.uv.pass), code: num(out.ue['pass-code']), checkout: num(out.ue['pass-checkout']), mollie: num(out.ue['pass-mollie']), paid: num(out.ue.paid) };
      return out;
    };
    const sorted = o => Object.entries(o).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const d30 = span(30);
    const perDay = [];
    for (let i = 13; i >= 0; i--) {
      const k = back(i), c = days[k] || {};
      perDay.push({ day: k, visits: num(c.visits), views: num(c.views), game: num(c.ug && c.ug.game), install: num(c.ug && c.ug.install), newp: num(c.ue && c.ue.newplayer) });
    }
    const pInfo = (pid, fallbackName) => {
      if (!pid) return null;
      const s = scores[pid];
      const name = (s && s.name) ? String(s.name) : String(fallbackName || '');
      if (hidden(pid, name)) return null;
      return { pid, name: name || pid, level: Number(s && s.level) || 0 };
    };
    // build IP -> known players from ops/site/playerIp and any trails that already carry both ip and pid
    const ipToPlayers = {}, ipCounts = {};
    const linkIp = (ip, info) => {
      if (!ip || !info) return;
      const m = ipToPlayers[ip] || (ipToPlayers[ip] = new Map());
      if (!m.has(info.pid)) m.set(info.pid, info);
    };
    for (const [pid, entry] of Object.entries(playerIp)) {
      const base = pInfo(pid, entry && entry.name);
      if (!base) continue;
      const info = { ...base, app: !!(entry && entry.app) };   // app: the game was played on this network
      const ips = typeof entry === 'string' ? [entry] : entry && typeof entry === 'object'
        ? [entry.ip, ...(Array.isArray(entry.ips) ? entry.ips : Object.values(entry.ips || {}))] : [];
      for (const raw of ips) { const ip = String(raw || '').trim(); if (ip) linkIp(ip, info); }
    }
    for (const list of Object.values(trails)) for (const tr of Object.values(list || {})) {
      if (!tr || typeof tr !== 'object') continue;
      const ip = String(tr.ip || '').trim();
      if (ip) ipCounts[ip] = (ipCounts[ip] || 0) + 1;
      const pid = String(tr.pid || tr.p || '').trim();
      if (ip && pid) linkIp(ip, pInfo(pid, tr.name));
    }
    // recent game opens/starts for soft time+device matching (works immediately, before siteHit logs IPs or pids)
    const opens = [];
    for (const [pid, evs] of Object.entries(d.recent || {})) {
      const info = pInfo(pid);
      if (!info) continue;
      for (const e of vals(evs)) {
        if ((e.k === 'open' || e.k === 'start') && num(e.t)) {
          opens.push({ ...info, t: num(e.t), dev: e.dev === 'web' ? 'desktop' : String(e.dev || '') });
        }
      }
    }
    const guessPlayer = (t0, steps, dev) => {
      if (!opens.length || !t0) return null;
      const hit = steps.find(s => s.k === 'e' && s.w === 'newplayer') || steps.find(s => s.k === 'c' && /^(play|family-|route-|pass-to-game$|android-app$)/.test(s.w));
      const target = t0 + (hit ? hit.min * MIN : 0);
      let best = null, bestDt = GUESS_MS + 1;
      for (const o of opens) {
        if (o.dev && dev && o.dev !== dev) continue;
        const dt = Math.abs(o.t - target);
        if (dt <= GUESS_MS && dt < bestDt) { best = o; bestDt = dt; }
      }
      return best ? { pid: best.pid, name: best.name, level: best.level } : null;
    };
    const visits = [];
    for (const [day, list] of Object.entries(trails)) for (const [v, tr] of Object.entries(list || {})) {
      if (!tr || typeof tr !== 'object') continue;
      const steps = String(tr.s || '').split('\n').filter(Boolean).map(line => {
        const p = line.split(' ');
        return { min: num(p[0]), k: p[1], w: p[2] || '', x: p.slice(3).join(' ') };
      });
      const t = num(tr.t), dev = tr.d || '', ip = String(tr.ip || '').trim();
      const newp = steps.some(s => s.k === 'e' && s.w === 'newplayer');
      const paid = steps.some(s => s.k === 'e' && s.w === 'paid');
      const game = steps.some(s => s.k === 'c' && /^(play|family-|route-|pass-to-game$|android-app$)/.test(s.w));
      const rawPid = String(tr.pid || tr.p || '').trim();
      let pid = '', playerName = '', playerLevel = 0, matchBy = '', players = [];
      if (rawPid) {
        const info = pInfo(rawPid, tr.name);
        if (info) { pid = info.pid; playerName = info.name; playerLevel = info.level; players = [info]; matchBy = 'site'; }
      }
      if (!matchBy && ip && ipToPlayers[ip]) {
        players = [...ipToPlayers[ip].values()].sort((a, b) => a.name.localeCompare(b.name));
        if (players.length) {
          pid = players[0].pid;
          playerName = players.map(p => p.name).join(', ');
          playerLevel = players.length === 1 ? players[0].level : 0;
          matchBy = 'ip';
        }
      }
      if (!matchBy && (tr.known || tr.ret)) matchBy = 'known';
      const own = !!tr.own, g = !!(tr.g || (pid && playerIp[pid] && playerIp[pid].g));
      if (!matchBy && (game || newp)) {
        const g = guessPlayer(t, steps, dev);
        if (g) { pid = g.pid; playerName = g.name; playerLevel = g.level; players = [g]; matchBy = 'guess'; }
      }
      visits.push({ v, day, t, dev, lang: tr.l || '', src: String(tr.src || 'direct'), steps, newp, paid, game,
        ip, ipCount: ip ? (ipCounts[ip] || 1) : 0, pid, playerName, playerLevel, players, matchBy, own, g });
    }
    visits.sort((a, b) => b.t - a.t);
    const hasIp = visits.some(v => v.ip);
    const knownVisits = visits.filter(v => !v.own && (v.matchBy === 'site' || v.matchBy === 'ip' || v.matchBy === 'known')).length;
    const guessVisits = visits.filter(v => v.matchBy === 'guess').length;
    const repeatIpVisits = visits.filter(v => v.ipCount > 1).length;
    return {
      known: Object.keys(days).length > 0, today: span(1), d7: span(7), d30, perDay,
      pages: sorted(d30.v), land: sorted(d30.land), src: sorted(d30.src), dev: sorted(d30.dev), lang: sorted(d30.lang), clicks: sorted(d30.c),
      visits, trailDays: Object.keys(trails).sort(),
      hasIp, knownVisits, guessVisits, repeatIpVisits, uniqueIps: Object.keys(ipCounts).length,
    };
  }

  function summarize(d, now = Date.now()) {
    const out = { now, back: back(d, now), players: players(d, now), app: app(d, now), stuck: stuck(d, now), looks: looks(d, now), network: network(d, now), circles: circles(d, now), payments: payments(d, now), care: care(d, now), archive: archive(d, now), site: site(d, now) };
    // what needs a look, most urgent first: [level, text]  level: 'bad' | 'warn'
    const todo = [], P = out.payments, C = out.care, A = out.archive, X = out.app;
    if (P.api.up === false) todo.push(['bad', 'De betaalserver (passApi) antwoordt niet.']);
    if (P.stuck) todo.push(['bad', `${P.stuck} betaling(en) half verwerkt (staat "granting" langer dan een uur).`]);
    if (P.pendingLate) todo.push(['bad', `${P.pendingLate} Play-aankoop(en) na een dag nog niet bij een kring (Google betaalt na 3 dagen terug).`]);
    if (P.unmailed) todo.push(['warn', `${P.unmailed} websitebetaling(en) zonder bevestigingsmail.`]);
    if (P.orphan) todo.push(['warn', `${P.orphan} betaalde pas(sen) bij een kring die niet meer bestaat.`]);
    if (C.reports.length) todo.push(['warn', `${C.reports.length} open melding(en) van spelers.`]);
    // nothing is deleted without the owner's click; the site promises it within 30 days
    if (C.deletions.length) todo.push([C.oldestDeletion > 20 * DAY ? 'bad' : 'warn', `${C.deletions.length} verzoek(en) om gegevens te wissen wacht(en) op jouw klik (gewone dashboard, Gegevens wissen)${C.oldestDeletion > DAY ? `, de oudste ${Math.floor(C.oldestDeletion / DAY)} dagen oud (beloofd: binnen 30 dagen)` : ''}.`]);
    if (A.known && (!A.ok || A.late)) todo.push(['bad', A.ok ? 'Het replay-archief heeft al meer dan een dag niet gedraaid.' : 'De laatste run van het replay-archief is mislukt.']);
    const B = out.back;
    if (B.failed) todo.push(['bad', `Terugkomen: de nachtelijke telling is mislukt${B.err ? ` (${B.err})` : ''}${B.known ? '; je ziet de cijfers van de nacht ervoor' : ''}.`]);
    else if (B.known && B.late) todo.push(['warn', 'Terugkomen: de cijfers zijn ouder dan 36 uur (de telling draait elke nacht met het replay-archief).']);
    const gone = out.stuck.filter(r => r.gone);
    if (gone.length) todo.push(['warn', `${gone.length} speler(s) gestopt na veel pogingen op één level: ${gone.slice(0, 3).map(r => `${r.name} (level ${r.level}, ${r.tries} pogingen${r.clock ? ', wekker' : ''})`).join(', ')}.`]);
    if (X.day.errors) todo.push(['warn', `${X.day.errors} foutmelding(en) uit de app in de laatste 24 uur.`]);
    if (X.share !== null && X.share < 0.8 && X.n >= 3) todo.push(['warn', `Pas ${Math.round(X.share * 100)}% van de spelers van deze week draait ${X.live}.`]);
    out.todo = todo.sort((a, b) => (a[0] === 'bad' ? 0 : 1) - (b[0] === 'bad' ? 0 : 1));
    return out;
  }

  return { summarize, verCmp, stateOf, startOfDay, amsDay, PRICE, FOUNDERS, STUCK_TRIES };
})();
if (typeof module !== 'undefined') module.exports = LiveStats;
