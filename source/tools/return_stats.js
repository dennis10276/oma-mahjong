/* Do players come back? The numbers behind the live dashboard's "Terugkomen" panel (2.02 part A, the owner 2026-12-17).

   Run every night by the PRIVATE hub (oma-mahjong-hub, .github/workflows/replay-archive.yml), with the database secret:
     node source/tools/return_stats.js --cache <hub archive checkout>/stats [--write] [--rules source/www/js/rules.js]

   1. Reads only what is new in plays/<pid> since last night (ordered by key, from the last key it has). The events it needs,
      cut down to a few fields (digest()), are kept in the hub: <cache>/plays/<pid>/<YYYY-MM>.jsonl, plus <cache>/cursor.json
      (the last key per player). So Firebase sends each event once, never all of plays/ again. A player whose plays/ is gone
      (removed by the admin, or "Mijn gegevens wissen") is removed from the digest too.
   2. Works out the numbers from the whole digest (summarize(): pure, tests/t_a_return.js).
   3. --write: puts them in ops/back = { t, ok, run, data: "<JSON text>" }. ops/ is admin-read, server-write in the rules,
      so no rule change: only the secret can write it and only the admin's dashboard can read it. One JSON text, so
      Firebase cannot drop empty lists or turn lists into objects. A failed night writes { t, ok: false, err } and keeps the
      last good data.

   Privacy: names and player ids only go to the admin-only ops/back and the private hub; nothing is written to this public
   repository, and the job prints counts only. It collects nothing new: it counts what the game already sends.
   Days are days in Amsterdam (the players are Dutch; the job runs at 04:41 there). */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const BASE = 'https://oma-mahjong-default-rtdb.europe-west1.firebasedatabase.app';
const DAY = 864e5, MIN = 60e3, EPOCH = Date.UTC(2025, 0, 1);
// the numbers the owner may want to change
const BACK_RULES = Object.freeze({
  gapMin: 30,         // a visit ends after 30 minutes without play
  dryTries: 3,        // a day "without a win" needs at least this many tries
  cohortWeeks: 26,    // start weeks shown
  helperWeeks: 8,     // weeks in the helper table
  listMax: 40,        // longest per-player list (keeps ops/back small with many players)
  catchUp: 2,         // a daily puzzle counts for the streak when won on its day or up to 2 days later (2.02 part C)
});

// ---------- days in Amsterdam ----------
const FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' });
function dayKey(t) {
  const p = Object.fromEntries(FMT.formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
const dayNum = key => { const [y, m, d] = String(key).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
const keyOf = n => new Date(n * DAY).toISOString().slice(0, 10);
const weekOf = key => { const n = dayNum(key); return keyOf(n - (new Date(n * DAY).getUTCDay() + 6) % 7); };   // the Monday

// ---------- what is kept of each event ----------
/* open/start/end tell when someone played; the rest are the helpers and the 2.02 counters (names fixed in the 2.02 ground
   rules). remind's kind is rk: logEvt keeps the event name in k. */
const KEEP = {
  open: ['name'], start: [], end: ['r', 'z', 'm', 'd', 'dur'],
  peek_use: [], undo_use: [], peek_free: [], undo_free: [], shop_buy: ['id'],
  best: [], loss_exit: ['to'], loss_gift: ['tool', 'own'], petal: [], streak: ['n'], welcome: ['tap'], heart_back: [],
  intro: ['skip'], home_new: [], remind: ['a', 'rk'],
  // families that grow (19 Dec 2026): inviting, joining, own families after an invite, challenges
  invite: [], invite_send: ['how', 'w'], seats_invite: ['at'], circle_join: [], circle_new: ['from'], passon_ask: [], full_own: [],
  invite_joined_seen: [], famgoal_chest: [], chal_send: ['back'], chal_share: ['how'], chal_open: ['own'], chal_end: ['r', 'own'], chal_join: [], chal_news: [],
};
function digest(e) {
  if (!e || typeof e !== 'object' || !Number.isFinite(e.t) || !KEEP[e.k]) return null;
  if (e.k === 'shop_buy' && e.cat !== 'helper') return null;
  const o = { k: e.k, t: e.t };
  for (const f of KEEP[e.k]) if (e[f] !== undefined && e[f] !== null && e[f] !== '') o[f] = e[f];
  return o;
}

// ---------- the numbers ----------
const VISIT = new Set(['open', 'start', 'end']);
const routeOf = e => e.m === 'd' ? 'daily' : e.z ? 'sun' : 'steep';
const endOf = r => r === 'win' ? 'win' : r === 'restart' ? 'restart' : 'loss';
const sortBy = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
// 2.02 counters: which field splits them (null: just a count)
const COUNT = {
  best: null, loss_exit: e => e.to, loss_gift: e => e.own ? 'point' : 'gift', petal: null, streak: e => e.n,
  welcome: e => e.tap, heart_back: null, intro: e => e.skip ? 'skip' : 'done', home_new: null, remind: e => e.a,
  invite: null, invite_send: e => e.w || 'friends', seats_invite: e => e.at, circle_join: null, circle_new: e => e.from ? 'invited' : 'own',
  passon_ask: null, full_own: null, invite_joined_seen: null, famgoal_chest: null,
  chal_send: e => e.back ? 'back' : 'new', chal_share: e => e.how, chal_open: e => e.own ? 'own' : 'other', chal_end: e => e.own ? 'own' : e.r === 'win' ? 'win' : 'loss', chal_join: null, chal_news: null,
};

/* The current daily streak by the 2.02 rule (part C): a day counts when its puzzle was won that day or within the next
   2 days. Today, yesterday and the day before may still be open without ending it. T: today's dayNum. */
function streak(ev, T) {
  const won = new Set();
  for (const e of ev) {
    if (e.k !== 'end' || e.m !== 'd' || e.r !== 'win' || !e.d) continue;
    const D = dayNum(e.d), P = dayNum(dayKey(e.t));
    if (P >= D && P <= D + BACK_RULES.catchUp) won.add(D);
  }
  let n = 0;
  for (let i = T; i > T - 5000; i--) {
    if (won.has(i)) n++;
    else if (i < T - BACK_RULES.catchUp) break;
  }
  return n;
}

/* players: { <pid>: { name, ev: [digest events] } }; opts.hidden(pid, name): the game's hiddenFromRanking. */
function summarize(players, now = Date.now(), opts = {}) {
  const hidden = opts.hidden || (() => false);
  const today = dayKey(now), T = dayNum(today), GAP = BACK_RULES.gapMin * MIN;
  const in7 = t => t >= now - 7 * DAY, in30 = t => t >= now - 30 * DAY;
  const cell = () => ({ n: 0, back: 0, open: 0 });
  const ends = () => ({ n: 0, win: 0, loss: 0, restart: 0 });
  const routes = () => ({ steep: 0, sun: 0, daily: 0 });
  const counters = () => Object.fromEntries(Object.entries(COUNT).map(([k, f]) => [k, f ? { n: 0, by: {} } : { n: 0 }]));
  const helperRow = wk => ({ wk, peek: { use: 0, buy: 0, free: 0, gift: 0, point: 0 }, undo: { use: 0, buy: 0, free: 0, gift: 0, point: 0 } });

  const out = {
    v: 1, today, players: 0,
    head: { d1: { n: 0, back: 0 }, wk: { n: 0, back: 0 }, win: { n: 0, win: 0 } },
    cohorts: [], ends: { d7: ends(), d30: ends(), per: [] }, dry: { d7: 0, d30: 0, list: [] },
    routes: { d7: routes(), d30: routes() }, daily: [], streaks: [], helpers: [], c202: { d7: counters(), d30: counters() },
  };
  const thisWeek = dayNum(weekOf(today));
  const helpers = Array.from({ length: BACK_RULES.helperWeeks }, (_, i) => helperRow(keyOf(thisWeek - 7 * i)));
  const helperAt = Object.fromEntries(helpers.map(h => [h.wk, h]));
  const cohorts = {}, daily = {};

  for (const [pid, p] of Object.entries(players || {})) {
    const name = String((p && p.name) || pid);
    if (!p || pid.startsWith('test-') || hidden(pid, p.name)) continue;
    const ev = (p.ev || []).filter(e => e && Number.isFinite(e.t) && e.t > EPOCH && e.t <= now).sort((a, b) => a.t - b.t);   // (a phone with a wrong clock)
    const visits = new Set(ev.filter(e => VISIT.has(e.k)).map(e => dayNum(dayKey(e.t))));
    if (!visits.size) continue;
    out.players++;

    // came back? (a window counts only once it is over)
    const F = Math.min(...visits);
    const within = (a, b, c) => { if (F + b >= T) c.open++; else { c.n++; if ([...visits].some(d => d >= F + a && d <= F + b)) c.back++; } };
    const wk = weekOf(keyOf(F)), C = cohorts[wk] || (cohorts[wk] = { wk, n: 0, d1: cell(), d7: cell(), d30: cell() });
    C.n++; within(1, 1, C.d1); within(2, 7, C.d7); within(8, 30, C.d30);
    const h1 = cell(), hw = cell(); within(1, 1, h1); within(1, 7, hw);
    out.head.d1.n += h1.n; out.head.d1.back += h1.back; out.head.wk.n += hw.n; out.head.wk.back += hw.back;

    // visits (tries less than 30 minutes apart) and how they end
    const tries = ev.filter(e => e.k === 'end'), visitsEnd = [];
    let cur = null;
    for (const e of tries) {
      const start = e.t - (Number(e.dur) || 0) * 1000;
      if (!cur || start - cur.t >= GAP) visitsEnd.push(cur = { t: e.t, r: e.r }); else { cur.t = e.t; cur.r = e.r; }
    }
    const mine = { d7: ends(), d30: ends() };
    for (const s of visitsEnd) for (const [w, ok] of [['d7', in7], ['d30', in30]]) if (ok(s.t)) {
      for (const o of [mine[w], out.ends[w]]) { o.n++; o[endOf(s.r)]++; }
    }
    if (mine.d30.n) out.ends.per.push({ name, d7: mine.d7, d30: mine.d30 });

    // days with 3 or more tries and no win; what they play; daily puzzle wins
    const days = {};
    for (const e of tries) {
      const k = dayKey(e.t), d = days[k] || (days[k] = { tries: 0, wins: 0 });
      d.tries++; if (e.r === 'win') d.wins++;
      if (in7(e.t)) out.routes.d7[routeOf(e)]++;
      if (in30(e.t)) out.routes.d30[routeOf(e)]++;
      if (e.m === 'd' && e.r === 'win' && dayNum(k) > T - 30) { const x = daily[k] || (daily[k] = { day: k, wins: 0, who: new Set() }); x.wins++; x.who.add(pid); }
    }
    for (const [k, d] of Object.entries(days)) {
      if (d.wins || d.tries < BACK_RULES.dryTries || dayNum(k) <= T - 30) continue;
      out.dry.d30++; if (dayNum(k) > T - 7) out.dry.d7++;
      out.dry.list.push({ name, day: k, tries: d.tries });
    }
    const n = streak(ev, T);
    if (n) out.streaks.push({ name, n });

    // helpers per week, and the 2.02 counters
    for (const e of ev) {
      const h = helperAt[weekOf(dayKey(e.t))];
      if (h) {
        if (e.k === 'peek_use' || e.k === 'undo_use') h[e.k.slice(0, 4)].use++;
        else if (e.k === 'peek_free' || e.k === 'undo_free') h[e.k.slice(0, 4)].free++;
        else if (e.k === 'shop_buy' && h[e.id]) h[e.id].buy++;
        else if (e.k === 'loss_gift' && h[e.tool]) h[e.tool][e.own ? 'point' : 'gift']++;
      }
      if (COUNT[e.k] !== undefined) for (const [w, ok] of [['d7', in7], ['d30', in30]]) if (ok(e.t)) {
        const c = out.c202[w][e.k]; c.n++;
        if (COUNT[e.k]) { const b = String(COUNT[e.k](e)); c.by[b] = (c.by[b] || 0) + 1; }
      }
    }
  }

  for (const w of ['d7', 'd30']) for (const c of Object.values(out.c202[w])) if (c.by) c.by = sortBy(c.by);
  out.head.win = { n: out.ends.d30.n, win: out.ends.d30.win };
  out.cohorts = Object.values(cohorts).sort((a, b) => a.wk < b.wk ? 1 : -1).slice(0, BACK_RULES.cohortWeeks);
  out.ends.per = out.ends.per.sort((a, b) => b.d30.n - a.d30.n || (a.name < b.name ? -1 : 1)).slice(0, BACK_RULES.listMax);
  out.dry.list = out.dry.list.sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : b.tries - a.tries).slice(0, BACK_RULES.listMax);
  out.daily = Object.values(daily).sort((a, b) => a.day < b.day ? 1 : -1).map(x => ({ day: x.day, wins: x.wins, players: x.who.size }));
  out.streaks = out.streaks.sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1)).slice(0, BACK_RULES.listMax);
  out.helpers = helpers;
  return out;
}

// ---------- the nightly job ----------
const validKey = k => typeof k === 'string' && k.length > 0 && k.length <= 128 && !/[.#$\[\]/\u0000-\u001f\u007f]/.test(k);
const isPlayer = k => validKey(k) && !/^(cfg|msg|gift|test)-/.test(k) && !k.startsWith('test-');
const readJSON = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return fallback; } };

function loadCache(cacheDir, pid) {
  const dir = path.join(cacheDir, 'plays', pid), ev = [];
  if (!fs.existsSync(dir)) return ev;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.jsonl')).sort())
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) if (line.trim()) { try { ev.push(JSON.parse(line)); } catch (e) { } }
  return ev;
}

async function runJob({ base = BASE, secret = process.env.FIREBASE_DB_SECRET || '', request = fetch, cacheDir, now = Date.now(),
  page = 1000, run = '', write = false, hidden } = {}) {
  if (!cacheDir) throw Error('No --cache folder');
  if (!Number.isInteger(page) || page < 1 || page > 5000) throw Error('Invalid page size');
  let bytes = 0;
  const url = (p, params = {}) => {
    const u = new URL(p + '.json', base.replace(/\/$/, '') + '/');
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    if (secret) u.searchParams.set('auth', secret);
    return u.href;
  };
  async function get(p, params) {
    const r = await request(url(p, params), { signal: AbortSignal.timeout(60000) });
    const raw = await r.text();
    if (!r.ok) throw Error(`Read ${p.split('/')[0]} failed: HTTP ${r.status}`);
    bytes += Buffer.byteLength(raw);
    if (Buffer.byteLength(raw) > 16 * 1024 * 1024) throw Error('Unexpectedly large response');
    return JSON.parse(raw);
  }

  // read everything new first; only then touch the files (a failed night leaves the digest as it was)
  const scores = await get('scores') || {};
  const pids = Object.keys(await get('plays', { shallow: 'true' }) || {}).filter(isPlayer).sort();
  const cursorFile = path.join(cacheDir, 'cursor.json'), cursor = readJSON(cursorFile, {});
  const fresh = {};
  let added = 0;
  for (const pid of pids) {
    let from = cursor[pid] || '';
    const keep = [];
    while (true) {
      const limit = from ? page + 1 : page;   // startAt includes the key we already have
      const params = { orderBy: '"$key"', limitToFirst: String(limit) };
      if (from) params.startAt = JSON.stringify(from);
      const rows = Object.entries(await get('plays/' + encodeURIComponent(pid), params) || {}).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
      if (rows.length > limit) throw Error('Read was not limited');
      for (const [k, e] of rows) if (k > from) { const d = digest(e); if (d) keep.push(d); }
      if (rows.length) from = rows[rows.length - 1][0];
      if (rows.length < limit) break;
    }
    fresh[pid] = { keep, last: from };
  }

  // write: new events by month, the cursor, and forget players whose plays/ is gone
  const playsDir = path.join(cacheDir, 'plays');
  fs.mkdirSync(playsDir, { recursive: true });
  for (const [pid, { keep, last }] of Object.entries(fresh)) {
    const byMonth = {};
    for (const d of keep) (byMonth[dayKey(d.t).slice(0, 7)] = byMonth[dayKey(d.t).slice(0, 7)] || []).push(JSON.stringify(d));
    for (const [m, lines] of Object.entries(byMonth)) {
      fs.mkdirSync(path.join(playsDir, pid), { recursive: true });
      fs.appendFileSync(path.join(playsDir, pid, m + '.jsonl'), lines.join('\n') + '\n');
    }
    added += keep.length;
    if (last) cursor[pid] = last;
  }
  const live = new Set(pids);
  for (const pid of fs.readdirSync(playsDir)) if (!live.has(pid)) fs.rmSync(path.join(playsDir, pid), { recursive: true, force: true });
  for (const pid of Object.keys(cursor)) if (!live.has(pid)) delete cursor[pid];
  fs.writeFileSync(cursorFile, JSON.stringify(sortBy(cursor), null, 1) + '\n');

  const players = {};
  for (const pid of pids) {
    const ev = loadCache(cacheDir, pid);
    const named = [...ev].reverse().find(e => e.k === 'open' && e.name);
    players[pid] = { name: (scores[pid] && scores[pid].name) || (named && named.name) || pid, ev };
  }
  const summary = summarize(players, now, { hidden });
  if (write) {
    const body = JSON.stringify({ t: { '.sv': 'timestamp' }, ok: true, run: String(run || ''), data: JSON.stringify(summary) });
    const r = await request(url('ops/back'), { method: 'PUT', body, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw Error('Write ops/back failed: HTTP ' + r.status);
  }
  return { players: pids.length, added, downloadBytes: bytes, summary };
}

// a failed night: say so on the dashboard, keep the last numbers
async function reportFailure({ base = BASE, secret = process.env.FIREBASE_DB_SECRET || '', request = fetch, run = '', err = '' } = {}) {
  if (!secret) return;
  const u = new URL('ops/back.json', base.replace(/\/$/, '') + '/'); u.searchParams.set('auth', secret);
  await request(u.href, { method: 'PATCH', body: JSON.stringify({ t: { '.sv': 'timestamp' }, ok: false, run: String(run || ''), err: String(err).slice(0, 200) }),
    headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000) }).catch(() => {});
}

function loadHidden(file) {
  try { return vm.runInNewContext(fs.readFileSync(file, 'utf8') + ';hiddenFromRanking', { window: {} }); } catch (e) { return undefined; }
}

module.exports = { BACK_RULES, dayKey, dayNum, weekOf, digest, streak, summarize, runJob, reportFailure };

if (require.main === module) {
  const args = process.argv.slice(2), opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const cacheDir = opt('--cache'), write = args.includes('--write'), run = process.env.GITHUB_RUN_ID || '';
  const hidden = loadHidden(opt('--rules') || path.join(__dirname, '..', 'www', 'js', 'rules.js'));
  if (!cacheDir) { console.error('Usage: node tools/return_stats.js --cache <dir> [--write] [--rules <rules.js>]'); process.exit(1); }
  runJob({ cacheDir, write, run, hidden }).then(r => {
    const s = r.summary;   // counts only: names stay out of the log
    console.log(JSON.stringify({ players: r.players, added: r.added, downloadBytes: r.downloadBytes, counted: s.players,
      nextDay: s.head.d1, withinWeek: s.head.wk, visitsWin30: s.head.win, written: write }));
  }).catch(async e => {
    console.error(e.message);
    if (write) await reportFailure({ run, err: e.message });
    process.exitCode = 1;
  });
}
