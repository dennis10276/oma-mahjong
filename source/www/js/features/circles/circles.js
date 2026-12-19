/* Oma's Mahjong — circles: private rankings of up to 8 players (plan: the money plan of 2026-12-07).
   Plain logic only, no page and no database calls, so Node tests and the dashboard can load it too.

   Data (firebase/rules_circles.js checks every write):
     circles/<cid>  = { name, owner, kind, cap, n, t, from?, trial?: { start }, pass?: { until },
                       bonus?: { <pid>: <cid they started> }, lastBonus?, members: { <pid>: card } }
       kind  'legacy'  today's family ranking, made once from the dashboard (no cap, closed while 8+)
             'founder' the own circle of one of the first 250 players: a normal Familiepas for one year from its start
                       (t), so free, 8 places, no ads (owner, 17 Dec 2026; it was free forever in 2.01). After that year it
                       sleeps like an extra circle until someone takes the pass.
             'launch'  started while every new family was free (2.01, 17 Dec 2026 morning): free for good. No new ones.
             'extra'   any other circle: open until its free week starts, then it needs the Familiepas.
                       A player's own extra circle becomes 'founder' when they take a seat (freeOnSeat).
       pass  a running Familiepas (any circle but legacy): no ads for anyone in it, the family avatars.
             Bought before player 250 it is for life (until 9999): life 'big' (room for 24), 'more' or 'credit'
             (room: 8, and a 'more' gives its owner 2 more families: lifeCredits/<pid>/left, passApi /life).
             A yearly pass (after player 250) keeps the family at its own places (owner, 16 Dec 2026: "stay at 8").
       card  = the player's score line ({ name, avatar, level, points, ... } as in scores/) plus
               j (the level when they joined), t (joined at), via (the invite code they used)
     myCircles/<pid>/<cid> = joined at
     invites/<code>  = { cid, by, t }
     founders        = { count, seats: { <n>: pid }, of: { <pid>: n }, free: { <pid>: cid } }
   A write that touches several places is one multi-path PATCH at the root, so it is all or nothing. */
'use strict';

(function (globalScope) {
  const CIRCLES = {
    cap: 8,               // places in a new circle
    bonus: 2,             // extra places when someone invited from this circle starts their own
    maxCap: 20,           // [guess, the plan names no limit] a ranking must still fit a phone
    passCap: 24,          // places with a lifetime pass 'big' (Familiepas+: one family of 24, or 3 of 8; owner 17 Dec 2026, was 20)
    founders: 250,        // the first 250 players get one circle of their own with a free year of the Familiepas
    freeDays: 365,        // ... that year (owner, 17 Dec 2026: "een normale familypass. 1 jaar en max 8 mensen")
    seatLevel: 10,        // a place among the 250 counts once level 10 is won (level 11 open)
    trialDays: 7,         // the free week of a circle that needs the pass
    trialOne: 50,         // ... starts when one new player reaches this level
    trialAll: 20,         // ... or every new player reaches this one
    newPlayerUpTo: 5,     // [guess] "new to the game" = joined the circle at level 5 or lower
    nameMax: 24,
    codeLen: 8,
    codeChars: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',   // no 0/O or 1/I: codes may be typed over
  };
  const DAY = 864e5;

  function rnd(n, chars, random = Math.random) {
    let s = '';
    const c = typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues;
    if (c && random === Math.random) {
      const b = new Uint8Array(n); globalThis.crypto.getRandomValues(b);
      for (const x of b) s += chars[x % chars.length];
    } else for (let i = 0; i < n; i++) s += chars[Math.floor(random() * chars.length)];
    return s;
  }
  const newCode = random => rnd(CIRCLES.codeLen, CIRCLES.codeChars, random);
  const newCid = (now = Date.now(), random) => 'c' + now.toString(36) + rnd(5, 'abcdefghijklmnopqrstuvwxyz0123456789', random);
  const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CIRCLES.codeLen);
  const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, CIRCLES.nameMax);
  // the invite code in a link such as https://.../play/?kring=ABCD2345 (also #kring=...)
  function codeFromUrl(href) {
    try {
      const u = new URL(href);
      const v = u.searchParams.get('kring') || new URLSearchParams(u.hash.replace(/^#/, '')).get('kring');
      const code = cleanCode(v);
      return code.length === CIRCLES.codeLen ? code : '';
    } catch (e) { return ''; }
  }
  const inviteLink = (base, code) => `${String(base).replace(/[?#].*$/, '')}?kring=${code}`;
  // what a family link of the website asks for: ?familie=nieuw (make a family), code (type a code) or open (my families)
  const DOORS = ['nieuw', 'code', 'open'];
  function doorFromUrl(href) {
    try {
      const u = new URL(href);
      const v = String(u.searchParams.get('familie') || new URLSearchParams(u.hash.replace(/^#/, '')).get('familie') || '').toLowerCase();
      return DOORS.includes(v) ? v : '';
    } catch (e) { return ''; }
  }

  const members = c => Object.entries((c && c.members) || {}).map(([pid, m]) => ({ pid, ...m }));
  const count = c => (c && typeof c.n === 'number') ? c.n : members(c).length;
  const passRuns = (c, now = Date.now()) => !!c && c.kind !== 'legacy' && Number(c.pass && c.pass.until) > now;
  // the places: the stored cap (8, plus the invite bonus), or 24 while a Familiepas runs. When the pass ends nobody is
  // removed: the circle is just full until someone leaves or the next year is taken.
  const capOf = (c, now = Date.now()) => !c ? CIRCLES.cap : c.kind === 'legacy' ? Infinity
    : Math.max(Math.min(CIRCLES.maxCap, Number(c.cap) || CIRCLES.cap), passRuns(c, now) && c.pass.life === 'big' ? CIRCLES.passCap : 0);
  // the free year of a founder circle ends here (0: not a founder circle)
  const freeEnd = c => c && c.kind === 'founder' ? (Number(c.t) || 0) + CIRCLES.freeDays * DAY : 0;
  // the Familiepas runs until here: a bought one, or a founder circle's free year
  const passUntil = c => Math.max(Number(c && c.pass && c.pass.until) || 0, freeEnd(c));
  // a Familiepas for life (bought before player 250): until is 1 Jan 9999
  const isLife = c => Number(c && c.pass && c.pass.until) >= Date.UTC(9999, 0, 1);
  // the legacy family circle (today's players) has no cap; only the admin puts players in or out (dashboard)
  const isFull = c => c.kind === 'legacy' || count(c) >= capOf(c);
  const isMember = (c, pid) => !!(c && c.members && c.members[pid]);

  /* The state of a circle at a moment:
     free     legacy or launch circle, or one with a pass (a founder circle's free year counts as one)
     open     an extra circle before its free week starts (it works as normal)
     trial    in its free week (trialEnds says until when)
     sleeping the free week is over and nobody bought the pass: members stay, the ranking pauses */
  function state(c, now = Date.now()) {
    if (!c) return { id: 'none' };
    if (c.kind === 'legacy') return { id: 'free' };
    const until = passUntil(c);
    if (c.kind === 'launch') return until > now ? { id: 'free', pass: true, until } : { id: 'free' };
    if (until > now) return { id: 'free', pass: true, until, ...(c.kind === 'founder' && !(Number(c.pass && c.pass.until) > now) ? { freeYear: true } : {}) };
    if (c.kind === 'founder') return { id: 'sleeping', ended: until, lapsed: true };   // the free year is over
    const start = Number(c.trial && c.trial.start) || 0;
    if (!start) return { id: 'open', lapsed: until > 0 };
    const ends = start + CIRCLES.trialDays * DAY;
    return ends > now ? { id: 'trial', ends } : { id: 'sleeping', ended: ends, lapsed: until > 0 };
  }
  // Should the free week start now? Only players new to the game count (the starter is often far ahead).
  function trialDue(c) {
    if (!c || c.kind !== 'extra' || (c.trial && c.trial.start)) return false;
    const fresh = members(c).filter(m => (Number(m.j) || 1) <= CIRCLES.newPlayerUpTo);
    if (!fresh.length) return false;
    return fresh.some(m => (Number(m.level) || 1) >= CIRCLES.trialOne) || fresh.every(m => (Number(m.level) || 1) >= CIRCLES.trialAll);
  }

  /* What starting a circle means for this player. founders: { count, of: my seat or 0, free: my free cid or '' } */
  function startOption(me, f) {
    const seat = giftSeat(f);
    if (seat && !(f && f.free)) return { kind: 'founder', seat };
    return { kind: 'extra', seat };   // needs the Familiepas once its free week is over
  }
  /* I just took my seat among the first 250 and have no free circle yet: the first circle I started myself (before
     level 10, while the launch made it free) becomes my free one. Returns its cid, or ''. */
  function freeOnSeat(list, pid, f) {
    if (!giftSeat(f) || (f && f.free)) return '';
    const mine = Object.entries(list || {}).filter(([, c]) => c && c.kind === 'extra' && c.owner === pid)
      .sort((a, b) => (Number(a[1].t) || 0) - (Number(b[1].t) || 0));
    return mine.length ? mine[0][0] : '';
  }
  const freeWrite = (cid, pid) => ({ [`circles/${cid}/kind`]: 'founder', [`founders/free/${pid}`]: cid });
  const placesLeft = f => Math.max(0, CIRCLES.founders - (Number(f && f.count) || 0));
  // a player can take a seat after winning level 10, while seats are left, once
  // every player takes a numbered seat at level 10 (the count drives the ads at 500); only seats 1..founders get the gifts
  // (owner, 17 Dec 2026: "the spots should decline to 250"; "Ads stay at 500")
  const canTakeSeat = (level, f) => !(Number(f && f.of) > 0) && Number(level) > CIRCLES.seatLevel;
  const giftSeat = f => { const n = Number(f && f.of) || 0; return n > 0 && n <= CIRCLES.founders ? n : 0; };

  // ---------- the writes (each one a multi-path PATCH at the root) ----------
  const card = (score, extra = {}) => ({ ...score, ...extra });

  /* Every time a write stores is the database's own clock ({'.sv': 'timestamp'}), never the phone's: the rules take a
     family's t and an invite's t only when it is not in the future (t <= now), so a phone whose clock ran a few
     seconds ahead could not start a family at all ("Dat lukte niet. Heb je internet?", the owner's phone, 19 Dec 2026;
     test t_server_time.js). */
  const SERVER_NOW = { '.sv': 'timestamp' };
  function createWrite({ cid, name, pid, score, kind, from, code }) {   // (the invite carries my name: bn)
    const now = SERVER_NOW;
    const w = {
      [`circles/${cid}/name`]: cleanName(name), [`circles/${cid}/owner`]: pid, [`circles/${cid}/kind`]: kind,
      [`circles/${cid}/cap`]: CIRCLES.cap, [`circles/${cid}/n`]: 1, [`circles/${cid}/t`]: now,
      [`circles/${cid}/members/${pid}`]: card(score, { j: score.level, t: now }),
      [`myCircles/${pid}/${cid}`]: now,
      [`invites/${code}`]: { cid, by: pid, bn: String(score.name || '').slice(0, 24), t: now },
    };
    if (kind === 'founder') w[`founders/free/${pid}`] = cid;
    if (from) w[`circles/${cid}/from`] = from;
    return w;
  }
  /* The family createWrite just made, as the phone keeps it until the next read: the database's clock is "now" here. */
  function madeCircle(w, cid, pid, now = Date.now()) {
    const at = v => (v && typeof v === 'object' && v['.sv']) ? now : v;
    const me = w[`circles/${cid}/members/${pid}`] || {};
    const c = { name: w[`circles/${cid}/name`], owner: pid, kind: w[`circles/${cid}/kind`], cap: w[`circles/${cid}/cap`], n: 1, t: now,
      members: { [pid]: { ...me, t: at(me.t) } } };
    if (w[`circles/${cid}/from`]) c.from = w[`circles/${cid}/from`];
    return c;
  }
  /* The inviter's bonus: the circle I was invited from gets 2 places, once per player.
     from = that circle as I last read it. Returns {} when there is nothing to give. */
  function bonusWrite({ from, fromCid, pid, cid }) {
    if (!from || from.kind === 'legacy' || (from.bonus && from.bonus[pid]) || !isMember(from, pid)) return {};
    if (from.owner === pid || !from.members[pid].via) return {};
    const cap = Number(from.cap) || CIRCLES.cap;
    const w = { [`circles/${fromCid}/bonus/${pid}`]: cid, [`circles/${fromCid}/lastBonus`]: pid };
    if (cap + CIRCLES.bonus <= CIRCLES.maxCap) w[`circles/${fromCid}/cap`] = cap + CIRCLES.bonus;   // a full-grown circle still records the bonus
    return w;
  }
  function joinWrite({ cid, c, pid, score, code }) {
    const now = SERVER_NOW;
    return {
      [`circles/${cid}/members/${pid}`]: card(score, { j: score.level, t: now, via: code }),
      [`circles/${cid}/n`]: count(c) + 1,
      [`myCircles/${pid}/${cid}`]: now,
    };
  }
  // leaving (or being removed by the owner: by = the owner). An owner who leaves hands the circle to the
  // member who joined first; the last one out closes the circle.
  function leaveWrite({ cid, c, pid, by = pid }) {
    const rest = members(c).filter(m => m.pid !== pid).sort((a, b) => (a.t || 0) - (b.t || 0));
    const w = {};
    if (!rest.length) {
      w[`circles/${cid}`] = null;   // (a founder's founders/free entry is cleared by that founder's phone: freeGone)
    } else {
      w[`circles/${cid}/members/${pid}`] = null;
      w[`circles/${cid}/n`] = count(c) - 1;
      w[`circles/${cid}/gone`] = pid;
      if (c.owner === pid) w[`circles/${cid}/owner`] = rest[0].pid;
    }
    if (by === pid) w[`myCircles/${pid}/${cid}`] = null;
    return w;
  }
  // my score line in every circle I am in (only the fields that change)
  function cardWrite(cids, pid, score) {
    const w = {};
    for (const cid of cids) for (const [k, v] of Object.entries(score)) w[`circles/${cid}/members/${pid}/${k}`] = v;
    return w;
  }
  function seatWrite(f, pid) {
    const n = (Number(f && f.count) || 0) + 1;
    return { 'founders/count': n, [`founders/seats/${n}`]: pid, [`founders/of/${pid}`]: n };
  }

  /* A circle as ranking entries (the same shape fetchOnline makes from scores/). */
  function entries(c) {
    return members(c).map(m => ({
      id: m.pid, name: String(m.name || '?').slice(0, 24), avatar: String(m.avatar || '🙂').slice(0, 8),
      frame: String(m.frame || 'none').slice(0, 16), points: Number(m.points) || 0, level: Number(m.level) || 1,
      // t: the last visit, NOT the card's t (that is when they joined, kept fixed by the rules): the phone fills it in from
      // scores/<pid>/t (circles/screen.js circleLastSeen). The join time read as "gisteren" for a whole family (19 Dec 2026).
      wk: m.wk || '', wkPts: Number(m.wkPts) || 0, wkV: Number(m.wkV) || 0, online: Number(m.online) || 0, t: 0,
      stars: Number(m.stars) || 0, daily: m.daily || '', prevWk: m.prevWk || '', prevWkPts: Number(m.prevWkPts) || 0,
      ...(m.title ? { title: String(m.title).slice(0, 16) } : {}), ...(m.perfect === true ? { perfect: true } : {}),
      ...(m.sun === true ? { sun: true } : {}),
      ...(typeof m.fig === 'string' && m.fig ? { fig: m.fig.slice(0, 24) } : {}),
      ...(typeof m.dPts === 'string' && m.dPts ? { dPts: m.dPts.slice(0, 16) } : {}),
      ...(m.gp === 'oma' || m.gp === 'opa' ? { gp: m.gp } : {}),
      ...(Number(m.stLv) >= 1 && Number(m.zLv) >= 1 ? { stLv: Math.floor(Number(m.stLv)), zLv: Math.floor(Number(m.zLv)) } : {}),
    }));
  }

  const api = { CIRCLES, SERVER_NOW, newCode, newCid, cleanCode, cleanName, codeFromUrl, doorFromUrl, DOORS, inviteLink, members, count, passRuns, isLife, freeEnd, passUntil, capOf, isFull, isMember,
    state, trialDue, startOption, freeOnSeat, freeWrite, placesLeft, canTakeSeat, giftSeat, createWrite, madeCircle, bonusWrite, joinWrite, leaveWrite, cardWrite, seatWrite, entries };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalScope.Circles = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
