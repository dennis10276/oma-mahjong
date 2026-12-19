'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../lib/site');

const NOW = Date.UTC(2026, 11, 17, 9, 30);   // 10:30 in Amsterdam
const msg = (extra = {}) => ({ v: 'abcd1234ef', f: 1, a: 0, k: 'v', w: 'home', l: 'nl', d: 'android', ...extra });

test('a first page view counts the visit, where it came from, the device and the landing page', () => {
  const hit = S.read(msg({ r: 'l.facebook.com' }), NOW);
  assert.deepStrictEqual(S.counts(hit, true).sort(),
    ['dev/android', 'land/home', 'lang/nl', 'src/facebook', 'uv/home', 'v/home', 'views', 'visits'].sort());
});

test('a later click counts the click, and the funnel count only the first time this visit clicks it', () => {
  const hit = S.read(msg({ f: 0, k: 'c', w: 'family-new', x: 'Speel met je familie' }), NOW);
  assert.deepStrictEqual(S.counts(hit, true), ['c/family-new', 'uc/family-new']);
  assert.deepStrictEqual(S.counts(hit, false), ['c/family-new']);
  assert.deepStrictEqual(S.counts(hit, true, true), ['c/family-new', 'uc/family-new', 'ug/game']);
});

test('the funnel groups: a visit that clicks two different ways into the game counts once as "into the game"', () => {
  let t = S.stepInto(null, S.read(msg(), NOW), NOW).next;
  const a = S.stepInto(t, S.read(msg({ f: 0, k: 'c', w: 'play' }), NOW), NOW);
  assert.strictEqual(a.isNewGroup, true);
  const b = S.stepInto(a.next, S.read(msg({ f: 0, k: 'c', w: 'family-code' }), NOW), NOW);
  assert.strictEqual(b.isNew, true); assert.strictEqual(b.isNewGroup, false);
  const c = S.stepInto(b.next, S.read(msg({ f: 0, k: 'c', w: 'apk' }), NOW), NOW);
  assert.strictEqual(c.isNewGroup, true);   // the app download is its own group
  assert.strictEqual(S.group('c', 'mail'), '');
  assert.strictEqual(S.group('v', 'play'), '');
});

test('bad messages are ignored', () => {
  assert.strictEqual(S.read(null, NOW), null);
  assert.strictEqual(S.read(msg({ v: 'x' }), NOW), null);                  // visit number too short
  assert.strictEqual(S.read(msg({ v: 'ABCDEFGH12' }), NOW), null);         // only a-z0-9
  assert.strictEqual(S.read(msg({ k: 'z' }), NOW), null);
  assert.strictEqual(S.read(msg({ w: '../admins' }), NOW), null);          // never a path
  assert.strictEqual(S.read(msg({ w: 'a'.repeat(30) }), NOW), null);
  const odd = S.read(msg({ d: 'tv', l: 'fr' }), NOW);
  assert.strictEqual(odd.dev, 'desktop'); assert.strictEqual(odd.lang, 'nl');
});

test('where a visit came from: known sites and apps by name, others by host, our own site and nothing = direct', () => {
  assert.strictEqual(S.source('www.google.nl'), 'google');
  assert.strictEqual(S.source('com.google.android.googlequicksearchbox'), 'google');
  assert.strictEqual(S.source('lm.facebook.com'), 'facebook');
  assert.strictEqual(S.source('com.whatsapp'), 'whatsapp');
  assert.strictEqual(S.source('com.google.android.gm'), 'gmail');
  assert.strictEqual(S.source('dennis10276.github.io'), 'github');
  assert.strictEqual(S.source('www.seniorweb.nl'), 'seniorweb_nl');
  assert.strictEqual(S.source('omajong.nl'), 'direct');
  assert.strictEqual(S.source('omasmahjong.nl'), 'direct');      // the new address (19 Dec 2026) is our own site too
  assert.strictEqual(S.source('www.omasmahjong.nl'), 'direct');
  assert.strictEqual(S.source(''), 'direct');
  assert.strictEqual(S.source('google.com', 'Nieuwsbrief'), 'nieuwsbrief');   // utm_source wins
  assert.ok(!/[.$#[\]/]/.test(S.source('a.b$c#d[e]f/g.example.org')));         // always a valid database key
});

test('the trail: starts only with a first message, one line per step, minutes since the start, button text kept', () => {
  const first = S.read(msg(), NOW);
  const later = S.read(msg({ f: 0, a: 3 * 60000, k: 'c', w: 'family-new', x: 'Speel met je familie' }), NOW + 3 * 60000);
  assert.strictEqual(S.stepInto(null, later, NOW).next, undefined);   // no trail and not a first message: nothing
  const a = S.stepInto(null, first, NOW);
  assert.strictEqual(a.isNew, true);
  assert.deepStrictEqual(a.next, { t: NOW, d: 'android', l: 'nl', src: 'direct', s: '0 v home' });
  const b = S.stepInto(a.next, later, NOW + 3 * 60000);
  assert.strictEqual(b.next.s, '0 v home\n3 c family-new Speel met je familie');
  const again = S.stepInto(b.next, later, NOW + 4 * 60000);
  assert.strictEqual(again.isNew, false);   // the same button a second time: a step, not a new funnel count
});

test('a trail stops growing at MAX_STEPS, and labels cannot break the line format', () => {
  let t = S.stepInto(null, S.read(msg(), NOW), NOW).next;
  const click = S.read(msg({ f: 0, k: 'c', w: 'play', x: 'a\nb|c\\d' }), NOW);
  for (let i = 0; i < 200; i++) { const s = S.stepInto(t, click, NOW); if (s.next) t = s.next; }
  const lines = t.s.split('\n');
  assert.strictEqual(lines.length, S.MAX_STEPS);
  assert.strictEqual(lines[1], '0 c play a b c d');
});

test('days are Amsterdam days, and a visit that runs past midnight stays on its start day', () => {
  const late = Date.UTC(2026, 11, 17, 22, 59);   // 23:59 in Amsterdam
  assert.strictEqual(S.dayKey(late), '2026-12-17');
  assert.strictEqual(S.dayKey(late + 2 * 60000), '2026-12-18');
  const hit = S.read(msg({ f: 0, a: 10 * 60000 }), late + 5 * 60000);
  assert.strictEqual(S.dayKey(hit.start), '2026-12-17');
  assert.strictEqual(S.pruneUpTo(NOW), '2026-11-16');   // trails of 31+ days ago go
});

test('robots and link previews are not counted', () => {
  assert.ok(S.isBot('Mozilla/5.0 (compatible; Googlebot/2.1)'));
  assert.ok(S.isBot('facebookexternalhit/1.1'));
  assert.ok(S.isBot('WhatsApp/2.23.20.0'));
  assert.ok(!S.isBot('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'));
});

test('record: one visit from the home page to a new player, as the database sees it, and old trails go', async () => {
  const store = {};
  const at = p => p.split('/').reduce((o, k) => (o[k] = o[k] || {}), store);
  const db = {
    transaction: async (p, fn) => { const ks = p.split('/'), last = ks.pop(), o = ks.reduce((o, k) => (o[k] = o[k] || {}), store); const n = fn(o[last] === undefined ? null : o[last]); if (n !== undefined) o[last] = n; },
    increment: async (p, names) => { const o = at(p); for (const n of names) { const ks = n.split('/'), last = ks.pop(), q = ks.reduce((q, k) => (q[k] = q[k] || {}), o); q[last] = (q[last] || 0) + 1; } },
    dropTrailsUpTo: async upTo => { for (const k of Object.keys(store.ops.site.trail)) if (k <= upTo) delete store.ops.site.trail[k]; },
    dropPlayerIpsBefore: async () => {}, ownPids: async () => [],
  };
  at('ops/site/trail/2026-11-01').old = { t: 1, s: '0 v home' };
  await S.record(db, msg({ r: 'www.google.com' }), NOW);
  await S.record(db, msg({ f: 0, a: 60000, k: 'c', w: 'family-new', x: 'Speel met je familie' }), NOW + 60000);
  await S.record(db, msg({ f: 0, a: 90000, k: 'e', w: 'newplayer' }), NOW + 90000);
  await S.record(db, msg({ v: 'zzzz9999zz', f: 0, k: 'c', w: 'play' }), NOW);   // a visit that never started: nothing
  const day = store.ops.site.day['2026-12-17'];
  assert.deepStrictEqual([day.visits, day.views, day.src.google, day.ug.game, day.ue.newplayer, day.c['family-new']], [1, 1, 1, 1, 1, 1]);
  assert.strictEqual(day.c.play, undefined);
  assert.strictEqual(store.ops.site.trail['2026-12-17'].abcd1234ef.s, '0 v home\n1 c family-new Speel met je familie\n2 e newplayer');
  assert.strictEqual(store.ops.site.trail['2026-11-01'], undefined, 'trails older than 30 days are gone');
  assert.strictEqual(store.ops.site.pruned, '2026-12-17');
});

test('the visitor address: first hop, IPv4 or IPv6, kept full / short / not at all', () => {
  assert.strictEqual(S.IP_MODE, 'full');   // the owner's choice (17 Dec 2026); the privacy page says so
  assert.strictEqual(S.cleanIp('84.104.12.77, 35.191.0.1'), '84.104.12.77');
  assert.strictEqual(S.cleanIp('::ffff:84.104.12.77'), '84.104.12.77');
  assert.strictEqual(S.cleanIp('84.104.12.77', 'short'), '84.104.12.0');
  assert.strictEqual(S.cleanIp('2a02:a46:1234:5678::1', 'short'), '2a02:a46:1234::');
  assert.strictEqual(S.cleanIp('2a02:a46:1234:5678::1', 'full'), '2a02:a46:1234:5678::1');
  assert.strictEqual(S.cleanIp('84.104.12.77', 'off'), '');
  for (const bad of ['', 'abc', '999.1.1.1', '1.2.3', '../x', '1::2::3', 'g::1']) assert.strictEqual(S.cleanIp(bad), '', bad);
});

test('the player link: a valid player id and the address go on the trail; a later step can add the id', () => {
  const a = S.stepInto(null, S.read(msg(), NOW, '84.104.12.77'), NOW);
  assert.deepStrictEqual([a.next.ip, a.next.pid, a.next.known], ['84.104.12.77', undefined, undefined]);
  const b = S.stepInto(a.next, S.read(msg({ f: 0, k: 'e', w: 'newplayer', pid: 'pmj3k2x9abc1' }), NOW, '10.0.0.1'), NOW);
  assert.deepStrictEqual([b.next.ip, b.next.pid, b.next.known], ['84.104.12.77', 'pmj3k2x9abc1', 1]);   // first address stays
  const c = S.stepInto(null, S.read(msg({ known: 1 }), NOW), NOW);
  assert.deepStrictEqual([c.next.ip, c.next.pid, c.next.known], [undefined, undefined, 1]);
  for (const bad of ['../admins', 'a.b', 'x', 'a'.repeat(41), 'p$1234']) assert.strictEqual(S.read(msg({ pid: bad }), NOW).pid, '', bad);
});

test('a player\'s last networks: newest first, no doubles, at most 5', () => {
  let e = null;
  for (const ip of ['1.1.1.1', '2.2.2.2', '1.1.1.1', '3.3.3.3', '4.4.4.4', '5.5.5.5', '6.6.6.6']) e = S.playerIpInto(e, ip, NOW);
  assert.deepStrictEqual(e, { ip: '6.6.6.6', ips: ['6.6.6.6', '5.5.5.5', '4.4.4.4', '3.3.3.3', '1.1.1.1'], t: NOW });
});

test('record: a known player\'s visit writes ops/site/playerIp, and old player lines go with the daily clean-up', async () => {
  const store = {}, dropped = [];
  const db = {
    transaction: async (p, fn) => { const ks = p.split('/'), last = ks.pop(), o = ks.reduce((o, k) => (o[k] = o[k] || {}), store); const n = fn(o[last] === undefined ? null : o[last]); if (n !== undefined) o[last] = n; },
    increment: async () => {}, dropTrailsUpTo: async () => {}, dropPlayerIpsBefore: async t => dropped.push(t), ownPids: async () => [],
  };
  await S.record(db, msg({ pid: 'pmj3k2x9abc1' }), NOW, '84.104.12.77');
  await S.record(db, msg({ v: 'qqqq1111qq', pid: 'pnoaddress1' }), NOW, '');   // no address: no player line
  assert.deepStrictEqual(store.ops.site.playerIp, { pmj3k2x9abc1: { ip: '84.104.12.77', ips: ['84.104.12.77'], t: NOW } });
  assert.strictEqual(store.ops.site.trail['2026-12-17'].abcd1234ef.pid, 'pmj3k2x9abc1');
  assert.deepStrictEqual(dropped, [NOW - 30 * 86400000]);
});

test('the owner\'s own visits: kept and marked, never in the day counts (a marked browser, or an admin\'s player id)', async () => {
  const store = {}, inc = [];
  const db = {
    transaction: async (p, fn) => { const ks = p.split('/'), last = ks.pop(), o = ks.reduce((o, k) => (o[k] = o[k] || {}), store); const n = fn(o[last] === undefined ? null : o[last]); if (n !== undefined) o[last] = n; },
    increment: async (p, names) => inc.push(...names), dropTrailsUpTo: async () => {}, dropPlayerIpsBefore: async () => {},
    ownPids: async () => ['pdennis0001'],
  };
  await S.record(db, msg({ own: 1 }), NOW, '1.2.3.4');
  await S.record(db, msg({ f: 0, a: 60000, k: 'c', w: 'play' }), NOW + 60000, '1.2.3.4');   // later step, no flag: still own
  await S.record(db, msg({ v: 'adminpid01', pid: 'pdennis0001', g: 1 }), NOW, '1.2.3.4');
  assert.deepStrictEqual(inc, [], 'nothing counted');
  const t = store.ops.site.trail['2026-12-17'];
  assert.deepStrictEqual([t.abcd1234ef.own, t.abcd1234ef.s, t.adminpid01.own, t.adminpid01.g], [1, '0 v home\n1 c play', 1, 1]);
  assert.strictEqual(store.ops.site.playerIp.pdennis0001.g, 1, 'a Google-linked player is marked G');
  await S.record(db, msg({ v: 'someone012' }), NOW, '5.6.7.8');
  assert.ok(inc.includes('visits'), 'other visitors still count');
});

test('the game says "played on this network" (k a): only the player\'s networks, marked app, no trail and no count', async () => {
  const store = {}, inc = [];
  const db = {
    transaction: async (p, fn) => { const ks = p.split('/'), last = ks.pop(), o = ks.reduce((o, k) => (o[k] = o[k] || {}), store); const n = fn(o[last] === undefined ? null : o[last]); if (n !== undefined) o[last] = n; },
    increment: async (p, names) => inc.push(...names), dropTrailsUpTo: async () => {}, dropPlayerIpsBefore: async () => {}, ownPids: async () => [],
  };
  assert.deepStrictEqual(await S.record(db, { k: 'a', pid: 'papp0001', d: 'android', g: 1 }, NOW, '77.161.5.9, 35.191.0.1'), { app: true });
  assert.deepStrictEqual(store.ops.site.playerIp.papp0001, { ip: '77.161.5.9', ips: ['77.161.5.9'], t: NOW, g: 1, app: 1 });
  assert.strictEqual(store.ops.site.trail, undefined, 'no trail');
  assert.deepStrictEqual(inc, [], 'no count');
  assert.strictEqual(S.read({ k: 'a', pid: 'x' }, NOW, '1.2.3.4'), null, 'a bad player id is ignored');
  await S.record(db, { k: 'a', pid: 'papp0002' }, NOW, '');
  assert.strictEqual(store.ops.site.playerIp.papp0002, undefined, 'no address: nothing kept');
  // a later website visit keeps the app mark
  await S.record(db, msg({ pid: 'papp0001' }), NOW + 1000, '84.1.2.3');
  assert.deepStrictEqual(store.ops.site.playerIp.papp0001.ips, ['84.1.2.3', '77.161.5.9']);
  assert.strictEqual(store.ops.site.playerIp.papp0001.app, 1);
});
