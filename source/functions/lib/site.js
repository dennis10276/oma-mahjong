/* Website visit counting (the owner, 17 Dec 2026: "who did what on my site"; chose counts + anonymous visit trails).

   The website (assets/site.js) and the game at omajong.nl/play/ send one small message per step of a visit:
     { v: visit number, f: 1 on the visit's first message, a: ms since the visit started,
       k: 'v' page view | 'c' click | 'e' event, w: what (page key, click key or event name),
       l: 'nl'|'en', d: 'ios'|'android'|'desktop', r: referrer host (first message only),
       s: utm_source (first message only), x: the clicked button's text }
   The visit number is random, lives only in the tab (sessionStorage) and is gone when the tab closes: no cookie.
   Optional: pid (the player id from the game save in this browser), known (1 = a save without an id).

   What is kept (ops/: admin read, server write):
     ops/site/day/<date>        counts per Amsterdam day, kept: visits, views, v/<page>, c/<click>, e/<event>,
                                src/<where from>, dev/<device>, lang/<lang>, land/<first page>, and per visit
                                once: uv/<page>, uc/<click>, ue/<event> (the funnel counts), and ug/game, ug/install:
                                visits that clicked any way into the game, or any app download (group())
     ops/site/trail/<date>/<v>  one visit's steps, kept 30 days: { t, d, l, src, s: "min k what label\n...",
                                ip?, pid?, known?, g?, own? }
     ops/site/playerIp/<pid>    the last network a known player visited from: { ip, ips: [up to 5], t }, gone after
                                30 days without a visit and when the player is removed (site/dash/remove-player.js)

   Visitor linking (the owner, 17 Dec 2026: "see visitor IPs and whether a visitor is already a player"):
     pid    the player id from the game save in the same browser (omajong.nl and /play/ share it), sent by the site and
            by the game's "newplayer"; known = 1 when a save is there without a usable id
     ip     the visitor's address as Google's front end saw it, kept as IP_MODE says: 'short' (the last part blanked:
            84.104.12.0, or the first 3 groups of an IPv6 address), 'full', or 'off' (none)
     g      1 = that player has linked a Google account (the game's sign-in in this browser); no address is sent
     own    the owner's own visits (owner, 17 Dec 2026: "dont count my visits in the totals"): a browser marked once
            with omajong.nl/?ik=beheer, or a player id of an admin (admins/<uid> -> pidOf/<uid>). The trail is kept
            and marked own (the dashboard shows "Jij"); the day counts skip it, also its later steps.
     LINK_PLAYERS false keeps pid/known/playerIp out entirely. The privacy page states what is kept.

   The game itself (owner, 18 Dec 2026: "I want to know who of the app players visit the site", without a new app
   install): the game, also inside the Android app, sends { k: 'a', pid, d, g } at most once an hour while it is played
   (www/js/main.js appSeen). That is no visit: no trail, no count. It only adds the network the player plays from to
   ops/site/playerIp/<pid> (marked app: 1), so a later website visit from that same network (the same home wifi) shows
   that player on the dashboard ("via IP").
   record() does one message against a small database interface (index.js siteDb; a fake in the tests); everything
   else here is pure. Tests: test/site.test.js, and the whole road from a click to the dashboard in tests/t_site_visits.js. */
'use strict';

const KEEP_DAYS = 30;
const IP_MODE = 'full';         // 'short' | 'full' | 'off' (the owner chose full, 17 Dec 2026; privacy page to match)
const LINK_PLAYERS = true;      // store the player id of a visit (and the player's last networks)
const MAX_IPS = 5;
const PID = /^[a-zA-Z0-9_-]{4,40}$/;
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
  if (!h || /(^|\.)(omasmahjong|omajong)\.nl$/.test(h)) return 'direct';   // (omasmahjong.nl since 19 Dec 2026; omajong.nl forwards there)
  for (const [re, name] of KNOWN) if (re.test(h)) return name;
  return h.replace(/\./g, '_').slice(0, 40);   // database keys may not hold dots
}

/* The visitor's address: the first hop of x-forwarded-for (Google's front end puts the client first), else req.ip.
   A visitor could put a made-up address in front; that only muddles their own line, it opens nothing.
   Only a well-formed IPv4 or IPv6 address passes; then shortened or dropped as IP_MODE says. '' = none. */
function cleanIp(raw, mode = IP_MODE) {
  if (mode === 'off') return '';
  let ip = String(raw || '').split(',')[0].trim().toLowerCase().slice(0, 64);
  ip = ip.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, '');   // IPv4 written as IPv6
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (v4) {
    if (v4.slice(1).some(n => Number(n) > 255)) return '';
    const parts = v4.slice(1).map(Number);
    return mode === 'short' ? `${parts[0]}.${parts[1]}.${parts[2]}.0` : parts.join('.');
  }
  if (!/^[0-9a-f:]{2,39}$/.test(ip) || !ip.includes(':') || (ip.match(/::/g) || []).length > 1) return '';
  if (mode !== 'short') return ip;
  // the first 3 groups (a /48: the home or office network, not the device)
  const [head, tail] = ip.split('::'), h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  const groups = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  if (groups.length !== 8 || groups.some(g => !/^[0-9a-f]{1,4}$/.test(g))) return '';
  return groups.slice(0, 3).map(g => g.replace(/^0+(?=.)/, '')).join(':') + '::';
}

const label = x => String(x || '').replace(/[\u0000-\u001f|\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

/* The message, checked and cut to size; null = ignore it. */
function read(body, now, ip) {
  if (!body || typeof body !== 'object') return null;
  if (body.k === 'a') {   // the game is played on this network (no visit)
    const pid = String(body.pid || '');
    return LINK_PLAYERS && PID.test(pid) ? { k: 'a', pid, ip: cleanIp(ip), g: body.g === 1 } : null;
  }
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
    ip: cleanIp(ip),
    pid: LINK_PLAYERS && PID.test(String(body.pid || '')) ? String(body.pid) : '',
    known: LINK_PLAYERS && (body.known === 1 || body.known === true),
    g: LINK_PLAYERS && body.g === 1,
    own: body.own === 1,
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
  // who: the first address and the first player id this visit shows are kept (a visit that becomes a player
  // in the game gets its id on the "newplayer" step)
  const who = {};
  if (hit.ip && !cur.ip) who.ip = hit.ip;
  if (hit.pid && !cur.pid) who.pid = hit.pid;
  if ((hit.known || hit.pid) && !cur.known) who.known = 1;
  if (hit.g && !cur.g) who.g = 1;
  if (hit.own && !cur.own) who.own = 1;
  const steps = cur.s ? String(cur.s).split('\n') : [];
  if (steps.length >= MAX_STEPS) return { next: undefined, isNew: false, isNewGroup: false };
  const done = steps.map(line => line.split(' '));
  const isNew = !done.some(p => p[1] === hit.k && p[2] === hit.w);
  const g = group(hit.k, hit.w), isNewGroup = !!g && !done.some(p => group(p[1], p[2]) === g);
  const min = Math.max(0, Math.round((now - (cur.t || now)) / 60000));
  steps.push([min, hit.k, hit.w, hit.x].filter((p, i) => i < 3 || p).join(' '));
  return { next: { ...cur, ...who, s: steps.join('\n') }, isNew, isNewGroup };
}

/* Trail days older than KEEP_DAYS: the last date to delete. */
const pruneUpTo = now => dayKey(now - (KEEP_DAYS + 1) * 86400000);

const isBot = ua => /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp\/|curl|wget|python|node-fetch/i.test(String(ua || ''));

/* One message, start to end. db: { transaction(path, fn) (fn gets the value now, returns the new one or undefined for
   "leave it"; it may be called more than once), increment(path, [names]), dropTrailsUpTo(date),
   dropPlayerIpsBefore(ms), ownPids() -> [the admins' player ids] }. ip = the request's address (index.js: x-forwarded-for or req.ip). */
async function record(db, body, now, ip) {
  const hit = read(body, now, ip);
  if (!hit) return null;
  if (hit.k === 'a') {
    if (hit.ip) await db.transaction(`ops/site/playerIp/${hit.pid}`, cur => playerIpInto(cur, hit.ip, now, hit.g, true));
    return { app: true };
  }
  if (hit.pid && !hit.own) hit.own = (await db.ownPids()).includes(hit.pid);
  const day = dayKey(hit.start);
  let step = { next: undefined, isNew: false, isNewGroup: false };
  await db.transaction(`ops/site/trail/${day}/${hit.v}`, cur => { step = stepInto(cur, hit, now); return step.next; });
  const wrote = step.next !== undefined;
  if (!wrote && !hit.first) return null;   // a visit without a trail (made up, or full) is not counted
  const own = hit.own || !!(step.next && step.next.own);
  const names = own ? [] : counts(hit, wrote && step.isNew, wrote && step.isNewGroup);
  if (names.length) await db.increment(`ops/site/day/${day}`, names);
  if (wrote && hit.pid && hit.ip) await db.transaction(`ops/site/playerIp/${hit.pid}`, cur => playerIpInto(cur, hit.ip, now, hit.g));
  // once a day: forget trails older than KEEP_DAYS (the day counts stay)
  const today = dayKey(now);
  let prune = false;
  await db.transaction('ops/site/pruned', cur => { prune = cur !== today; return today; });
  if (prune) { await db.dropTrailsUpTo(pruneUpTo(now)); await db.dropPlayerIpsBefore(now - KEEP_DAYS * 86400000); }
  return { day, names, own };
}

/* A player's last networks: the newest first, at most MAX_IPS, with the time of the last visit or game play.
   app: this network came from the game (k 'a'); the mark stays once set. */
function playerIpInto(cur, ip, now, g, app) {
  const old = cur && Array.isArray(cur.ips) ? cur.ips.filter(x => typeof x === 'string' && x !== ip) : [];
  return { ip, ips: [ip, ...old].slice(0, MAX_IPS), t: now, ...(g || (cur && cur.g) ? { g: 1 } : {}), ...(app || (cur && cur.app) ? { app: 1 } : {}) };
}

module.exports = { record, read, counts, group, stepInto, source, dayKey, pruneUpTo, isBot, cleanIp, playerIpInto,
  KEEP_DAYS, MAX_STEPS, MAX_IPS, IP_MODE, LINK_PLAYERS };
