'use strict';
/* "Someone passed you" seintjes (lib/passed.js; owner 2026-12-19: "we want them to be send when someone passes them in
   any way", limits "Quiet at night, max 3 a day"). */
const test = require('node:test');
const assert = require('node:assert');
const P = require('../lib/passed');

const AMS = -60;   // getTimezoneOffset() of a phone in Amsterdam in winter
const at = (h, m = 0, d = 19) => Date.UTC(2026, 11, d, h - 1, m);   // h:m on the Amsterdam clock, December 2026
const WK = '2026-12-14';   // the week of Saturday 19 December (Monday 14)
const card = (level, stars, wkPts, wk = WK) => ({ name: 'x', level, stars, wk, wkV: 2, wkPts });

test('the week is counted from Monday on the player\'s own clock', () => {
  assert.strictEqual(P.weekOf(at(12), AMS), WK);
  assert.strictEqual(P.weekOf(at(0, 30, 21), AMS), '2026-12-21', 'Monday 00:30 in Amsterdam is the new week (still Sunday in UTC)');
});

test('the week ranking: someone who was above or level and is below now was passed', () => {
  const others = { riet: card(40, 100, 50), kees: card(40, 100, 80), ans: card(40, 100, 0), old: card(40, 100, 60, '2026-12-07') };
  const got = P.passedBy(card(30, 10, 45), card(30, 10, 65), others, WK);
  assert.deepStrictEqual(got, [{ pid: 'riet', mode: 'week' }], 'Riet (50) passed; Kees (80) not; Ans with 0 this week is no news; last week\'s points count 0');
  assert.deepStrictEqual(P.passedBy(card(30, 10, 50), card(30, 10, 55), { riet: card(30, 10, 50) }, WK), [{ pid: 'riet', mode: 'week' }], 'level before, above now: passed');
  assert.deepStrictEqual(P.passedBy(card(30, 10, 55), card(30, 10, 70), { riet: card(30, 10, 50) }, WK), [], 'already above her: no news again');
  assert.deepStrictEqual(P.passedBy(card(30, 10, 80, '2026-12-07'), card(30, 10, 60), { riet: card(30, 10, 50) }, WK), [{ pid: 'riet', mode: 'week' }], 'a new week starts at 0 for the writer too');
});

test('the all-time ranking: level first, then stars', () => {
  const others = { riet: card(40, 100, 0), kees: card(41, 0, 0), wim: card(40, 120, 0) };
  assert.deepStrictEqual(P.passedBy(card(40, 99, 0), card(40, 101, 0), others, WK), [{ pid: 'riet', mode: 'all' }]);
  assert.deepStrictEqual(P.passedBy(card(40, 100, 0), card(41, 103, 0), others, WK).map(x => x.pid).sort(), ['kees', 'riet', 'wim'], 'a new level passes everyone on the levels below and level');
  assert.ok(!/📅/.test(P.message('nl', [{ n: 'A', m: 'week', f: 'F' }, { n: 'B', m: 'both', f: 'G' }]).omaText + P.message('en', [{ n: 'A', m: 'week', f: 'F' }]).omaText), 'no calendar for the week: that is the daily puzzle\'s (owner)');
  assert.deepStrictEqual(P.passedBy(card(40, 99, 10), card(41, 0, 30), { riet: card(40, 100, 20) }, WK), [{ pid: 'riet', mode: 'both' }], 'week and all-time in one win: both');
  assert.deepStrictEqual(P.passedBy(null, card(99, 0, 0), others, WK), [], 'joining a family passes nobody');
});

test('one pass in the day: sent right away, counted', () => {
  const rec = { tok: 'T', lang: 'nl', min: 19 * 60, tz: AMS };
  const r = P.onPassed(rec, 'Henk', at(14), { m: 'week', f: 'De Jansens' });
  // (owner, 2026-12-19: "Passed you in weekly ranking or all time ranking for family x. You can have more familys")
  assert.deepStrictEqual(r.send, { omaTitle: 'Ingehaald! 🏃 · De Jansens', omaText: 'Henk ging je voorbij deze week.', omaGo: 'Pak je plek terug', omaKind: 'week', omaOpen: 'ranking', omaId: '6' });
  assert.deepStrictEqual(r.write, { day: '2026-12-19', n: 1, later: null, lastBy: 'Henk', lastAt: at(14) });
  assert.deepStrictEqual(P.onPassed({ ...rec, ...r.write }, 'Henk', at(14, 1)), { send: null, write: null }, 'the same pass seen in a second list a moment later: once');
  assert.ok(P.onPassed({ ...rec, ...r.write }, 'Riet', at(14, 1)).send, 'someone else: yes');
  assert.ok(P.onPassed({ ...rec, ...r.write }, 'Henk', at(14, 20)).send, 'Henk again later: yes');
  assert.strictEqual(P.onPassed({ ...rec, lang: 'en' }, 'Henk', at(14), { m: 'all', f: 'The Smiths' }).send.omaText, 'Henk passed you in 🏆 All-time.');
  assert.strictEqual(P.onPassed(rec, 'Henk', at(14), { m: 'both', f: 'De Jansens' }).send.omaText, 'Henk ging je voorbij deze week en in 🏆 All-time.', 'both rankings at once');
  assert.deepStrictEqual(['omaTitle', 'omaText'].map(k => P.onPassed(rec, 'Henk', at(14), { m: 'all', f: '' }).send[k]), ['Ingehaald! 🏃 · 🌐 Iedereen', 'Henk ging je voorbij in 🏆 All-time.'], 'the family (or 🌐 Iedereen) in the title: a folded seintje still shows it');
  assert.strictEqual(P.onPassed({ ...rec, lang: 'en' }, 'Henk', at(14), { m: 'all', f: 'The Smiths' }).send.omaTitle, 'Passed! 🏃 · The Smiths');
});

test('at most 3 a day; a new day starts again', () => {
  const rec = { tok: 'T', lang: 'nl', tz: AMS, day: '2026-12-19', n: 2 };
  assert.strictEqual(P.onPassed(rec, 'Henk', at(15)).write.n, 3, 'the third still comes');
  assert.deepStrictEqual(P.onPassed({ ...rec, n: 3 }, 'Henk', at(16)), { send: null, write: null }, 'the fourth does not');
  assert.strictEqual(P.onPassed({ ...rec, n: 3 }, 'Henk', at(10, 0, 20)).write.n, 1, 'the next day: again');
});

test('quiet between 21:00 and 9:00 (hours she does not play): a night pass waits for the time she usually plays', () => {
  const rec = { tok: 'T', lang: 'nl', min: 10 * 60 + 30, tz: AMS };
  for (const h of [21, 23, 0, 3, 8]) assert.strictEqual(P.onPassed(rec, 'Henk', at(h, 30)).send, null, `${h}:30 nothing`);
  const jans = { m: 'week', f: 'De Jansens' };
  let r = P.onPassed(rec, 'Henk', at(23), jans);
  assert.deepStrictEqual(r.write, { later: [{ n: 'Henk', ...jans }], lastBy: 'Henk', lastAt: at(23) });
  r = P.onPassed({ ...rec, ...r.write }, 'Riet', at(2), jans);
  assert.deepStrictEqual(r.write.later.map(x => x.n), ['Henk', 'Riet'], 'two passes in one night: one message with both names');
  const night = { ...rec, ...r.write };
  assert.strictEqual(P.laterDue(night, at(9, 15, 20)).send, null, '9:15: not yet her time (10:30)');
  const due = P.laterDue(night, at(10, 30, 20));
  assert.strictEqual(due.send.omaText, 'Henk en Riet gingen je voorbij deze week.', 'at 10:30 the next morning, the ranking once');
  assert.deepStrictEqual(due.write, { day: '2026-12-20', n: 1, later: null });
  assert.ok(P.laterDue({ ...night, min: 7 * 60 }, at(9, 0, 20)).send, 'an early player: at 9:00, never earlier');
  assert.strictEqual(P.laterDue({ ...night, min: 7 * 60 }, at(8, 45, 20)).send, null);
  assert.strictEqual(P.laterDue({ ...rec, later: ['A', 'B', 'C'], lang: 'en' }, at(11, 0, 20)).send.omaText, 'A, B and C passed you.', 'a list from before (bare names): still readable');
  const mixed = { ...rec, later: [{ n: 'Mama', m: 'week', f: 'De Jansens' }, { n: 'Ans', m: 'all', f: '' }] };
  assert.strictEqual(P.laterDue(mixed, at(11, 0, 20)).send.omaText, 'Mama (deze week, De Jansens) en Ans (🏆 All-time, 🌐 Iedereen) gingen je voorbij.', 'different rankings: each after the name');
  assert.strictEqual(P.laterDue(mixed, at(11, 0, 20)).send.omaTitle, 'Ingehaald! 🏃', 'two families: none in the title');
  const fam2 = { ...rec, later: [{ n: 'Mama', m: 'week', f: 'De Jansens' }, { n: 'Gerda', m: 'all', f: 'De Jansens' }] };
  assert.deepStrictEqual(['omaTitle', 'omaText'].map(k => P.laterDue(fam2, at(11, 0, 20)).send[k]), ['Ingehaald! 🏃 · De Jansens', 'Mama (deze week) en Gerda (🏆 All-time) gingen je voorbij.']);
  assert.deepStrictEqual(P.laterDue({ ...rec, tok: 'T' }, at(11)), { send: null, write: null }, 'nothing waiting');
});

test('a night owl: in the night hours she often plays herself, a pass comes at once (owner: "it should remind them still")', () => {
  const up = (1 << 22) | (1 << 23) | (1 << 0);
  const rec = { tok: 'T', lang: 'nl', min: 22 * 60 + 15, up, tz: AMS };
  for (const h of [22, 23, 0]) assert.ok(P.onPassed(rec, 'Henk', at(h, 30)).send, `${h}:30 she is up: sent`);
  assert.strictEqual(P.onPassed(rec, 'Henk', at(3, 30)).send, null, '3:30 she sleeps: waits');
  const night = { ...rec, ...P.onPassed(rec, 'Henk', at(3, 30)).write };
  assert.strictEqual(P.laterDue(night, at(12, 0)).send, null, 'the next day at noon: not yet her time (22:15)');
  assert.ok(P.laterDue(night, at(22, 15)).send, 'at her own time, 22:15, in the night');
  assert.strictEqual(P.onPassed({ ...rec, up: 0 }, 'Henk', at(22, 30)).send, null, 'without her hours: the night stays quiet');
});

test('no phone registered: nothing', () => {
  assert.deepStrictEqual(P.onPassed(null, 'Henk', at(12)), { send: null, write: null });
  assert.deepStrictEqual(P.onPassed({ lang: 'nl' }, 'Henk', at(12)), { send: null, write: null });
});

test('tell: a win in a family sends to the passed players with a phone, once; a dead address is forgotten', async () => {
  const fakeDb = require('./fakedb');
  const db = fakeDb({ push: { riet: { tok: 'R', lang: 'nl', tz: AMS, min: 600 }, kees: { tok: 'K', lang: 'en', tz: AMS }, wim: { tok: 'W', lang: 'nl', tz: AMS } } });
  const sent = [];
  const send = async (tok, data) => { sent.push([tok, data.omaText]); titles.push(data.omaTitle); return tok === 'W' ? 'gone' : 'ok'; };
  const titles = [];
  const others = { riet: card(40, 100, 50), kees: card(40, 100, 55), wim: card(40, 100, 52), ans: card(40, 100, 51), 'test-x': card(1, 0, 1) };
  const henk = { ...card(30, 10, 45), name: 'Henk' };
  const n = await P.tell(db, send, { pid: 'henk', before: henk, after: { ...henk, wkPts: 60 }, others, now: at(14), fam: 'De Jansens' });
  assert.strictEqual(n, 2);
  assert.deepStrictEqual(sent.sort(), [['K', 'Henk passed you this week.'], ['R', 'Henk ging je voorbij deze week.'], ['W', 'Henk ging je voorbij deze week.']], 'the ranking named');
  assert.deepStrictEqual([...new Set(titles)].sort(), ['Ingehaald! 🏃 · De Jansens', 'Passed! 🏃 · De Jansens'], 'and the family');
  assert.strictEqual(db.root.push.riet.n, 1, 'counted');
  assert.ok(!db.root.push.wim, 'a phone whose address is gone is forgotten');
  assert.strictEqual(await P.tell(db, send, { pid: 'henk', before: { ...henk, wkPts: 60 }, after: { ...henk, wkPts: 60, online: 5 }, others, now: at(14, 5) }), 0, 'the online beat: nothing');
  sent.length = 0;
  await P.tell(db, send, { pid: 'henk', before: henk, after: { ...henk, wkPts: 60 }, others, now: at(14, 2) });
  assert.deepStrictEqual(sent, [], 'the same pass seen again in 🌐 Iedereen: not told twice');
});

test('🌐 Iedereen: someone in my family is judged on the family cards only (bug 19 Dec: "blind passed me but he didn\'t. He was already ahead of me")', async () => {
  // Opa Blind's family card carries his lift (family/lift.js): 120 there, so in the game he stood above Dennis (115) on
  // both lists (🌐 Iedereen shows family members with their family card's points). scores/ keeps his real points: 50 -> 130.
  const fakeDb = require('./fakedb');
  const fam = { ...card(30, 10, 115), name: 'Dennis' };
  const db = fakeDb({
    push: { dennis: { tok: 'D', lang: 'nl', tz: AMS, min: 600 }, stranger: { tok: 'S', lang: 'nl', tz: AMS, min: 600 } },
    myCircles: { blind: { FAM1: 1 }, dennis: { FAM1: 1 } },
    circles: { FAM1: { members: { blind: { ...card(30, 10, 120), gp: 'opa' }, dennis: fam } } },
  });
  const sent = [];
  const send = async (tok, data) => { sent.push([tok, data.omaText]); return 'ok'; };
  const blind = { ...card(30, 10, 50), name: 'Blind', world: true };
  const world = { dennis: { ...fam, world: true }, stranger: { ...card(30, 10, 100), name: 'Ans', world: true } };
  const skip = await P.familyOf(db, 'blind');
  assert.deepStrictEqual([...skip], ['dennis'], 'his family, without himself');
  await P.tell(db, send, { pid: 'blind', before: blind, after: { ...blind, wkPts: 130 }, others: world, now: at(14), skip });
  assert.deepStrictEqual(sent, [['S', 'Blind ging je voorbij deze week.']], 'a stranger he really passed hears it; Dennis, already behind him in the family, does not');
  assert.deepStrictEqual([...(await P.familyOf(db, 'nobody'))], [], 'no family: nobody to skip');
});

test('sweep: the night\'s passes go out at the usual time', async () => {
  const fakeDb = require('./fakedb');
  const db = fakeDb({ test: { push: { 'test-a': { tok: 'A', lang: 'nl', tz: AMS, min: 600, later: [{ n: 'Henk', m: 'all', f: 'De Jansens' }] } } } });
  const sent = [];
  const send = async (tok, data) => { sent.push([tok, data.omaText]); return 'ok'; };
  assert.strictEqual(await P.sweep(db, send, { root: 'test/', now: at(9, 45, 20) }), 0);
  assert.strictEqual(await P.sweep(db, send, { root: 'test/', now: at(10, 0, 20) }), 1);
  assert.deepStrictEqual(sent, [['A', 'Henk ging je voorbij in 🏆 All-time.']]);
  assert.ok(!db.root.test.push['test-a'].later, 'sent once');
});
