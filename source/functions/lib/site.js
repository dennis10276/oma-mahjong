/* Website visit counting (the owner, 17 Dec 2026: "who did what on my site"; chose counts + anonymous visit trails).

   The website (assets/site.js) and the game at omajong.nl/play/ send one small message per step of a visit:
     { v: visit number, f: 1 on the visit's first message, a: ms since the visit started,
       k: 'v' page view | 'c' click | 'e' event, w: what (page key, click key or event name),
       l: 'nl'|'en', d: 'ios'|'android'|'desktop', r: referrer host (first message only),
       s: utm_source (first message only), x: the clicked button's text }
   The visit number is random, lives only in the tab (sessionStorage) and is gone when the tab closes: no cookie,
   no IP address, nothing that recognises a visitor on another day. The privacy page says so.

   What is kept (ops/: admin read, server write):
     ops/site/day/<date>        counts per Amsterdam day, kept: visits, views, v/<page>, c/<click>, e/<event>,
                                src/<where from>, dev/<device>, lang/<lang>, land/<first page>, and per visit
                                once: uv/<page>, uc/<click>, ue/<event> (the funnel counts), and ug/game, ug/install:
                                visits that clicked any way into the game, or any app download (group())
     ops/site/trail/<date>/<v>  one visit's steps, kept 30 days: { t, d, l, src, s: "min k what label\n..." }
   record() does one message against a small database interface (index.js siteDb; a fake in the tests); everything
   else here is pure. Tests: test/site.test.js, and the whole road from a click to the dashboard in tests/t_site_visits.js. */
'use strict';

const KEEP_DAYS = 30;
const MAX_STEPS = 80;
const DEVS = ['ios', 'android', 'desktop'];
const WHAT = /^[a-z][a-zA-Z0-9-]{0,23}$/;
const VISIT = /^[a-z0-9]{8,16}$/;
const DAY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' });

const dayKey = t => DAY_FMT.format(new Date(t));   // '2026-12-17' (Amsterdam)

/* Where a visit came from, in a few readable names. Apps hand Chrome an android-app://<package> referrer. */
const KNOWN = [
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$|^com\.facebook\./, 'facebook'],
  [/(^|\.)instagram\.com$|^com\.instagram\./, 'instagram'],
  [/^com\.whatsapp|(^|\.)whatsapp\.(com|net)$|^wa\.me$/, 'whatsapp'],
  [/^com\.google\.android\.gm$|(^|\.)mail\.google\.com$/, 'gmail'],
  [/(^|\.)google\.[a-z.]+$|^com\.google\.android\.(googlequicksearchbox|apps\.searchlite)$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/^(t\.co|x\.com|twitter\.com)$/, 'x'],
  [/(^|\.)tiktok\.com$|^com\.zhiliaoapp\./, 'tiktok'],
  [/(^|\.)pinterest\.[a-z.]+$/, 'pinterest'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'linkedin'],
  [/(^|\.)github\.(io|com)$/, 'github'],
  [/(^|\.)play\.google\.com$/, 'play'],
];
function source(ref, utm) {
  const s = String(utm || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  if (s) return s;
  let h = String(ref || '').toLowerCase().trim().replace(/[^a-z0-9.-]/g, '').slice(0, 80);
  h = h.replace(/^(www|m|l|lm|mobile|web)\./, '');
  if (!h || h === 'omajong.nl' || h.endsWith('.omajong.nl')) return 'direct';
  for (const [re, name] of KNOWN) if (re.test(h)) return name;
  return h.replace(/\./g, '_').slice(0, 40);   // database keys may not hold dots
}

const label = x => String(x || '').replace(/[\u0000-\u001f|\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

/* The message, checked and cut to size; null = ignore it. */
function read(body, now) {
  if (!body || typeof body !== 'object') return null;
  const v = String(body.v || ''), k = body.k, w = String(body.w || '');
  if (!VISIT.test(v) || !['v', 'c', 'e'].includes(k) || !WHAT.test(w)) return null;
  const age = Math.max(0, Math.min(6 * 3600000, Math.round(Number(body.a) || 0)));
  return {
    v, k, w, age,
    first: body.f === 1 || body.f === true,
    lang: body.l === 'en' ? 'en' : 'nl',
    dev: DEVS.includes(body.d) ? body.d : 'desktop',
    src: source(body.r, body.s),
    x: k === 'c' ? label(body.x) : '',
    start: now - age,
  };
}

/* Clicks that belong together in the funnel: any way into the game, any app download. */
function group(k, w) {
  if (k !== 'c') return '';
  if (/^(play|family-|route-|pass-to-game$|android-app$)/.test(w)) return 'game';
  if (w === 'apk' || w === 'store') return 'install';
  return '';
}

/* The counters one message adds to (paths under ops/site/day/<date>/). 'unique' ones only when the trail says this
   visit had not done this (or anything of its group) before: stepInto returns that. */
function counts(hit, isNewForVisit, isNewGroup) {
  const c = [];
  if (hit.first) c.push('visits', `src/${hit.src}`, `dev/${hit.dev}`, `lang/${hit.lang}`);
  if (hit.first && hit.k === 'v') c.push(`land/${hit.w}`);
  if (hit.k === 'v') c.push('views');
  c.push(`${hit.k}/${hit.w}`);
  if (isNewForVisit) c.push(`u${hit.k}/${hit.w}`);
  if (isNewGroup && group(hit.k, hit.w)) c.push(`ug/${group(hit.k, hit.w)}`);
  return c;
}

/* The trail transaction: cur = the visit's trail now (or null). Returns { next, isNew } where next is undefined when
   nothing should be written (no trail yet and not a first message, or the trail is full); isNewGroup = first click
   of its group (group()) in this visit. */
function stepInto(cur, hit, now) {
  if (!cur) {
    if (!hit.first) return { next: undefined, isNew: false, isNewGroup: false };
    cur = { t: hit.start, d: hit.dev, l: hit.lang, src: hit.src, s: '' };
  }
  const steps = cur.s ? String(cur.s).split('\n') : [];
  if (steps.length >= MAX_STEPS) return { next: undefined, isNew: false, isNewGroup: false };
  const done = steps.map(line => line.split(' '));
  const isNew = !done.some(p => p[1] === hit.k && p[2] === hit.w);
  const g = group(hit.k, hit.w), isNewGroup = !!g && !done.some(p => group(p[1], p[2]) === g);
  const min = Math.max(0, Math.round((now - (cur.t || now)) / 60000));
  steps.push([min, hit.k, hit.w, hit.x].filter((p, i) => i < 3 || p).join(' '));
  return { next: { ...cur, s: steps.join('\n') }, isNew, isNewGroup };
}

/* Trail days older than KEEP_DAYS: the last date to delete. */
const pruneUpTo = now => dayKey(now - (KEEP_DAYS + 1) * 86400000);

const isBot = ua => /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp\/|curl|wget|python|node-fetch/i.test(String(ua || ''));

/* One message, start to end. db: { transaction(path, fn) (fn gets the value now, returns the new one or undefined for
   "leave it"; it may be called more than once), increment(path, [names]), dropTrailsUpTo(date) }. */
async function record(db, body, now) {
  const hit = read(body, now);
  if (!hit) return null;
  const day = dayKey(hit.start);
  let step = { next: undefined, isNew: false, isNewGroup: false };
  await db.transaction(`ops/site/trail/${day}/${hit.v}`, cur => { step = stepInto(cur, hit, now); return step.next; });
  const wrote = step.next !== undefined;
  if (!wrote && !hit.first) return null;   // a visit without a trail (made up, or full) is not counted
  const names = counts(hit, wrote && step.isNew, wrote && step.isNewGroup);
  await db.increment(`ops/site/day/${day}`, names);
  // once a day: forget trails older than KEEP_DAYS (the day counts stay)
  const today = dayKey(now);
  let prune = false;
  await db.transaction('ops/site/pruned', cur => { prune = cur !== today; return today; });
  if (prune) await db.dropTrailsUpTo(pruneUpTo(now));
  return { day, names };
}

module.exports = { record, read, counts, group, stepInto, source, dayKey, pruneUpTo, isBot, KEEP_DAYS, MAX_STEPS };
