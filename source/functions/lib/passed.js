/* "Someone passed you" seintjes (owner, 2026-12-19: "we want them to be send when someone passes them in any way").

   When a player's card changes (a win writes circles/<cid>/members/<pid> and scores/<pid>), everyone who stood above or
   level with that player before and stands below now gets a push message on their phone: in the family week ranking,
   the family all-time ranking, and 🌐 Iedereen (the list of everyone who said yes to it). The phone shows it as one
   of the game's own reminders (android PushService -> Reminders.show), and a tap opens the ranking.

   Who gets one: a player whose phone registered for it (push/<pid>, written by the game once the phone allows
   notifications and "🏃 Ingehaald" is not switched off in the Seintjes pop-up).
   Limits (the owner's choice, 2026-12-19, "Quiet at night, max 3 a day"): quiet between 21:00 and 9:00 on the
   player's own clock, except in the hours she often plays herself (owner, 2026-12-19: "When someone playts a lot in
   this time it should remind them still"; the game hands those over as `up`, bit h = hour h, Remind.usualUp). A pass
   in a quiet hour waits (push/<pid>/later) and comes at the time the player usually starts playing (`min`), once that
   hour is not quiet; at most 3 a day.

   All of it is plain logic here (Node tests: test/passed.test.js); index.js only reads, sends and writes. */
'use strict';

const RULES = Object.freeze({
  perDay: 3,        // at most this many passed seintjes a day
  quietFrom: 21,    // nothing from 21:00 ...
  quietTo: 9,       // ... until 9:00 (the player's own clock), except the hours she is up herself (rec.up)
  laterNames: 3,    // a night's passes waiting for the morning: at most this many names in the message
  sameMin: 15,      // the same passer again within this many minutes: not told twice
  slot: 6,          // the reminder slot on the phone (Reminders.SLOTS): one passed seintje on screen at a time
});

/* Which ranking (owner, 2026-12-19: "Passed you in weekly ranking or all time ranking for family x. You can have more
   familys"): the family in the title, so a folded seintje (one line of text) still shows it; the ranking in the text.
   🏆 All-time as the game's chip; the week without the 📅 (owner: "No calendar logo ... for weekly ranking only for
   daypuzzle"). */
const T = {
  title: ['Ingehaald! 🏃', 'Passed! 🏃'],
  one: [(n, w) => `${n} ging je voorbij${w ? ' ' + w : ''}.`, (n, w) => `${n} passed you${w ? ' ' + w : ''}.`],
  many: [(a, b, w) => `${a} en ${b} gingen je voorbij${w ? ' ' + w : ''}.`, (a, b, w) => `${a} and ${b} passed you${w ? ' ' + w : ''}.`],
  // in the sentence ("Mama ging je voorbij deze week.") and in brackets after a name ("Mama (deze week)")
  mode: { week: ['deze week', 'this week'], all: ['in 🏆 All-time', 'in 🏆 All-time'], both: ['deze week en in 🏆 All-time', 'this week and in 🏆 All-time'] },
  short: { week: ['deze week', 'this week'], all: ['🏆 All-time', '🏆 All-time'], both: ['deze week en 🏆 All-time', 'this week and 🏆 All-time'] },
  world: ['🌐 Iedereen', '🌐 Everyone'],
  of: [(m, f) => `${m}, ${f}`, (m, f) => `${m}, ${f}`],
  go: ['Pak je plek terug', 'Take your place back'],
};
// where = { m: 'week' | 'all' | 'both', f: the family's name, or '' for 🌐 Iedereen }
const famText = (L, w) => w.f ? String(w.f).slice(0, 24) : T.world[L];
const modeText = (L, w) => (T.mode[w.m] || T.mode.all)[L];
const modeShort = (L, w) => (T.short[w.m] || T.short.all)[L];

// the week as the game counts it (www family/week.js weekInfo): Monday's day key, on the player's clock
const pad2 = n => String(n).padStart(2, '0');
const dayKeyOf = d => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
// a Date whose UTC fields read as the local time of a phone with this getTimezoneOffset() (minutes; Amsterdam winter: -60)
const localOf = (now, tz) => new Date(now - (Number.isFinite(tz) ? tz : -60) * 60000);
// a quiet hour for this player: the night, unless she often plays in that hour herself
const quiet = (rec, h) => (h >= RULES.quietFrom || h < RULES.quietTo) && !((Number(rec && rec.up) || 0) & (1 << h));
const weekOf = (now, tz) => { const d = localOf(now, tz); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return dayKeyOf(d); };

// a card's place values, as the game's ranking() sorts them (family/ranking.js)
const weekPts = (c, wk) => c && c.wk === wk && c.wkV === 2 ? Number(c.wkPts) || 0 : 0;
const allAbove = (a, b) => (Number(a.level) || 1) > (Number(b.level) || 1) ||
  ((Number(a.level) || 1) === (Number(b.level) || 1) && (Number(a.stars) || 0) > (Number(b.stars) || 0));

/* Who did this write pass? before/after: the writer's card; others: { pid: card }; wk: this week's id.
   A pass = the other stood above or level before and is strictly below now. Week: only someone who has points this
   week (passing a 0 on Monday morning is no news). A new card (joining) passes nobody. */
function passedBy(before, after, others, wk) {
  if (!before || !after) return [];
  const out = [];
  for (const [pid, c] of Object.entries(others || {})) {
    if (!c || typeof c !== 'object') continue;
    const mw = weekPts(c, wk);
    const week = mw > 0 && weekPts(before, wk) <= mw && weekPts(after, wk) > mw;
    const all = !allAbove(before, c) && allAbove(after, c);
    if (week || all) out.push({ pid, mode: week && all ? 'both' : week ? 'week' : 'all' });
  }
  return out;
}

/* What to do for one passed player now. rec = push/<pid> ({ tok, lang, min, tz, day, n, later }), by = the passer's
   name, where = which ranking ({ m, f }). Returns { send: message | null, write: fields to set on push/<pid> } */
function onPassed(rec, by, now, where) {
  if (!rec || typeof rec.tok !== 'string' || !rec.tok) return { send: null, write: null };
  const d = localOf(now, rec.tz), day = dayKeyOf(d), h = d.getUTCHours();
  const n = rec.day === day ? Number(rec.n) || 0 : 0;
  if (n >= RULES.perDay) return { send: null, write: null };
  const name = String(by || '?').slice(0, 24);
  // the same pass told twice (a win writes the family card and scores/, both lists may see it): once
  if (rec.lastBy === name && now - (Number(rec.lastAt) || 0) < RULES.sameMin * 60000) return { send: null, write: null };
  const seen = { lastBy: name, lastAt: now };
  if (quiet(rec, h)) {
    // the night's list: { n: name, m, f } (an older entry is a bare name)
    const item = { n: name, m: (where && where.m) || 'all', f: (where && where.f) || '' };
    const list = [...(Array.isArray(rec.later) ? rec.later : []).filter(x => (x && x.n || x) !== name), item].slice(-RULES.laterNames);
    return { send: null, write: { later: list, ...seen } };
  }
  return { send: message(rec.lang, [{ n: name, ...(where || {}) }]), write: { day, n: n + 1, later: null, ...seen } };
}

/* The waiting passes, at the player's usual time (the sweep runs every 15 minutes): due once the player's clock is
   past `min` in an hour that is not quiet for her, with today's count under the cap. */
function laterDue(rec, now) {
  if (!rec || typeof rec.tok !== 'string' || !Array.isArray(rec.later) || !rec.later.length) return { send: null, write: null };
  const d = localOf(now, rec.tz), day = dayKeyOf(d), h = d.getUTCHours(), m = h * 60 + d.getUTCMinutes();
  if (quiet(rec, h)) return { send: null, write: null };
  const at = Number.isFinite(rec.min) ? rec.min : RULES.quietTo * 60;
  if (m < at) return { send: null, write: null };
  const n = rec.day === day ? Number(rec.n) || 0 : 0;
  if (n >= RULES.perDay) return { send: null, write: { later: null } };
  return { send: message(rec.lang, rec.later), write: { day, n: n + 1, later: null } };
}

/* the push message's data (android PushService: omaText, omaTitle, omaGo, omaKind, omaOpen, omaId). who: [{ n, m, f }]
   (or bare names, from before 2026-12-19 afternoon). One family for all: in the title; one ranking for all: once at the
   end; otherwise after each name. */
function message(lang, who) {
  const L = lang === 'en' ? 1 : 0;
  const list = who.map(x => x && typeof x === 'object' ? { n: String(x.n || '?').slice(0, 24), w: x.m ? { m: x.m, f: x.f || '' } : null } : { n: String(x).slice(0, 24), w: null });
  const known = list.every(x => x.w), fams = new Set(list.map(x => x.w ? famText(L, x.w) : '')), modes = new Set(list.map(x => x.w ? x.w.m : ''));
  const oneFam = known && fams.size === 1, oneMode = known && modes.size === 1;
  const title = oneFam ? `${T.title[L]} · ${[...fams][0]}` : T.title[L];
  const names = list.map(x => !x.w || oneMode ? x.n : `${x.n} (${oneFam ? modeShort(L, x.w) : T.of[L](modeShort(L, x.w), famText(L, x.w))})`);
  const w = oneMode ? modeText(L, list[0].w) : '';
  const text = names.length === 1 ? T.one[L](names[0], w) : T.many[L](names.slice(0, -1).join(', '), names[names.length - 1], w);
  return { omaTitle: title, omaText: text, omaGo: T.go[L], omaKind: 'week', omaOpen: 'ranking', omaId: String(RULES.slot) };
}

// only a change in level, stars or week points can pass someone (most writes are the online beat)
const moved = (b, a) => !!b && !!a && ['level', 'stars', 'wk', 'wkPts', 'wkV'].some(k => b[k] !== a[k]);

/* A card changed: tell everyone it passed. db: { get, set, remove } on paths; send(token, data) -> 'ok' | 'gone' | 'fail'
   ('gone' = the phone's address is no longer valid: its record goes). root: '' or 'test/' (the test app's corner).
   others: { pid: card } of the same list (a family's members, or everyone on 🌐 Iedereen). A test- player is only ever
   compared with test- players. skip: pids not to judge on this list (familyOf, for 🌐 Iedereen). Returns how many were
   told. */
async function tell(db, send, { root = '', pid, before, after, others, now, skip, fam = '' }) {
  if (!moved(before, after)) return 0;
  const test = String(pid).startsWith('test-'), out = new Set(skip || []);
  const pool = Object.fromEntries(Object.entries(others || {}).filter(([id]) => id !== pid && !out.has(id) && String(id).startsWith('test-') === test));
  let told = 0;
  for (const { pid: who, mode } of passedBy(before, after, pool, String(after.wk || ''))) {
    const path = `${root}push/${who}`;
    const rec = await db.get(path);
    const r = onPassed(rec, after.name, now, { m: mode, f: fam });
    if (r.write) for (const [k, v] of Object.entries(r.write)) await db.set(`${path}/${k}`, v);
    if (!r.send) continue;
    const out = await send(rec.tok, r.send);
    if (out === 'gone') await db.remove(path);
    else if (out === 'ok') told++;
  }
  return told;
}

/* Everyone in a family with this player (myCircles/<pid> -> circles/<cid>/members). On 🌐 Iedereen the game shows these
   people with their FAMILY card's week points (family/ranking.js onlineEntries, src 'world'), and a grandma's family
   card carries her lift (family/lift.js) while scores/ keeps her real points. So a pass between family members is
   judged on the family cards only (passedFamily); judged on scores/ it told a pass by someone who stood above already
   (owner, 2026-12-19: "I got a message that blind passed me but he didn't. He was already ahead of me"). */
async function familyOf(db, pid, root = '') {
  const ids = new Set();
  for (const cid of Object.keys((await db.get(`${root}myCircles/${pid}`)) || {})) {
    for (const id of Object.keys((await db.get(`${root}circles/${cid}/members`)) || {})) ids.add(id);
  }
  ids.delete(pid);
  return ids;
}

// every 15 minutes: the night's passes, at each player's usual time
async function sweep(db, send, { root = '', now }) {
  const all = (await db.get(`${root}push`)) || {};
  let told = 0;
  for (const [who, rec] of Object.entries(all)) {
    const r = laterDue(rec, now);
    if (r.write) for (const [k, v] of Object.entries(r.write)) await db.set(`${root}push/${who}/${k}`, v);
    if (!r.send) continue;
    const out = await send(rec.tok, r.send);
    if (out === 'gone') await db.remove(`${root}push/${who}`);
    else if (out === 'ok') told++;
  }
  return told;
}

tell.moves = moved;
module.exports = { RULES, passedBy, onPassed, laterDue, message, weekOf, weekPts, tell, sweep, familyOf };
