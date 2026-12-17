'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../lib/ledger');
const fakeDb = require('./fakedb');

const NOW = Date.UTC(2027, 4, 9), DAY = L.DAY, YEAR = L.PASS.days * DAY;
const circle = (extra = {}) => ({ name: 'Bridgeclub', owner: 'p1', kind: 'extra', cap: 8, n: 2, members: { p1: {}, p2: {} }, ...extra });

test('a payment gives the circle one year, once', async () => {
  const db = fakeDb({ circles: { c1: circle() } });
  const a = await L.grant(db, { src: 'play', order: 'GPA.1234-5678', cid: 'c1', by: 'p2', now: NOW });
  assert.strictEqual(a.state, 'granted');
  assert.strictEqual(a.until, NOW + YEAR);
  // the app and Google's notice both hand it over: still one year
  const b = await L.grant(db, { src: 'play', order: 'GPA.1234-5678', cid: 'c1', by: 'play', now: NOW + 1000 });
  assert.strictEqual(b.until, NOW + YEAR);
  const p = await db.get('circles/c1/pass');
  assert.strictEqual(Object.keys(p.orders).length, 1);
  assert.strictEqual(p.by, 'p2');
  assert.strictEqual(p.src, 'play');
});

test('an order stays with the first circle it was given to', async () => {
  const db = fakeDb({ circles: { c1: circle(), c2: circle() } });
  await L.grant(db, { src: 'mollie', order: 'tr_abc', cid: 'c1', now: NOW });
  const again = await L.grant(db, { src: 'mollie', order: 'tr_abc', cid: 'c2', now: NOW });
  assert.strictEqual(again.cid, 'c1');
  assert.strictEqual(await db.get('circles/c2/pass'), null);
});

test('a second year adds on to the end of the first', async () => {
  const db = fakeDb({ circles: { c1: circle() } });
  await L.grant(db, { src: 'play', order: 'A', cid: 'c1', now: NOW });
  const b = await L.grant(db, { src: 'mollie', order: 'tr_B', cid: 'c1', now: NOW + 300 * DAY });
  assert.strictEqual(b.until, NOW + 2 * YEAR);
});

test('a lapsed pass starts again from today', async () => {
  const db = fakeDb({ circles: { c1: circle({ pass: { until: NOW - 10 * DAY, by: 'x', src: 'play', orders: { old: 1 } } }) } });
  const b = await L.grant(db, { src: 'play', order: 'N', cid: 'c1', now: NOW });
  assert.strictEqual(b.until, NOW + YEAR);
});

test('a refund takes the year back, once; unknown orders are ignored', async () => {
  const db = fakeDb({ circles: { c1: circle() } });
  await L.grant(db, { src: 'play', order: 'A', cid: 'c1', now: NOW });
  await L.grant(db, { src: 'play', order: 'B', cid: 'c1', now: NOW });
  const r = await L.revoke(db, { src: 'play', order: 'A', now: NOW + DAY });
  assert.strictEqual(r.state, 'refunded');
  assert.strictEqual(r.until, NOW + YEAR);
  const r2 = await L.revoke(db, { src: 'play', order: 'A', now: NOW + DAY });
  assert.strictEqual(r2.state, 'refunded');
  assert.strictEqual((await db.get('circles/c1/pass')).until, NOW + YEAR);
  assert.strictEqual((await L.revoke(db, { src: 'play', order: 'nope', now: NOW })).state, 'unknown');
  // a refunded order is never granted again
  const g = await L.grant(db, { src: 'play', order: 'A', cid: 'c1', now: NOW + 2 * DAY });
  assert.strictEqual(g.state, 'refunded');
  assert.strictEqual((await db.get('circles/c1/pass')).until, NOW + YEAR);
});

test('a refund of the only year ends the pass now', async () => {
  const db = fakeDb({ circles: { c1: circle() } });
  await L.grant(db, { src: 'mollie', order: 'tr_1', cid: 'c1', now: NOW });
  const r = await L.revoke(db, { src: 'mollie', order: 'tr_1', now: NOW + 5 * DAY });
  assert.strictEqual(r.until, NOW + 5 * DAY);
});

test('a circle that is gone gets nothing and is not brought back', async () => {
  const db = fakeDb({ circles: {} });
  const g = await L.grant(db, { src: 'play', order: 'A', cid: 'c9', now: NOW });
  assert.strictEqual(g.state, 'orphan');
  assert.strictEqual(await db.get('circles/c9'), null);
  assert.strictEqual((await db.get(`passOrders/${L.orderKey('play', 'A')}`)).state, 'orphan');
});

test('order keys are safe database keys and differ per source', () => {
  const k = L.orderKey('play', 'GPA.3333-4444-5555-66666..1');
  assert.match(k, /^[A-Za-z0-9_-]{20}$/);
  assert.notStrictEqual(L.orderKey('play', 'x'), L.orderKey('mollie', 'x'));
});

test('who can buy: extra and free (founder) families, and only when the pass ends within 60 days', () => {
  assert.deepStrictEqual(L.buyable(null, NOW), { ok: false, why: 'gone' });
  assert.strictEqual(L.buyable(circle({ kind: 'founder' }), NOW).ok, true);
  assert.strictEqual(L.buyable(circle({ kind: 'legacy' }), NOW).why, 'free');
  assert.strictEqual(L.buyable(circle(), NOW).ok, true);
  assert.strictEqual(L.buyable(circle({ pass: { until: NOW + 59 * DAY } }), NOW).ok, true);
  assert.strictEqual(L.buyable(circle({ pass: { until: NOW + 61 * DAY } }), NOW).why, 'ahead');
});

test('the solo ad-free pass: a year for one player, once, and taken back after a refund', async () => {
  const db = fakeDb({ owners: { p7: { uid: 'u7', t: 1 } } });
  const a = await L.grant(db, { src: 'play', order: 'GPA.solo-1', pid: 'p7', by: 'p7', now: NOW });
  assert.strictEqual(a.state, 'granted');
  assert.strictEqual(a.pid, 'p7');
  assert.strictEqual(a.until, NOW + YEAR);
  const again = await L.grant(db, { src: 'play', order: 'GPA.solo-1', pid: 'p7', by: 'play', now: NOW + 5 });
  assert.strictEqual(again.until, NOW + YEAR);
  assert.strictEqual((await db.get('adFree/p7')).until, NOW + YEAR);
  assert.strictEqual((await db.get('passOrders/' + L.orderKey('play', 'GPA.solo-1'))).pid, 'p7');
  const r = await L.revoke(db, { src: 'play', order: 'GPA.solo-1', now: NOW + DAY });
  assert.strictEqual(r.state, 'refunded');
  assert.strictEqual((await db.get('adFree/p7')).until, NOW + DAY);
});

test('a solo pass for a player who is gone is not given', async () => {
  const db = fakeDb({});
  const a = await L.grant(db, { src: 'play', order: 'GPA.solo-2', pid: 'gone', now: NOW });
  assert.strictEqual(a.state, 'orphan');
  assert.strictEqual(await db.get('adFree/gone'), null);
});

// ---------- lifetime passes (sold while fewer than 500 players have their seat; the owner, 16 Dec 2026) ----------
test('lifetime is on sale only before player 250 (owner, 17 Dec 2026; was 500)', () => {
  assert.strictEqual(L.lifeOnSale(0), true);
  assert.strictEqual(L.lifeOnSale(249), true);
  assert.strictEqual(L.lifeOnSale(250), false);
});

test('a free (founder) family can take the pass; the legacy family cannot', () => {
  assert.strictEqual(L.buyable(circle({ kind: 'founder' }), NOW).ok, true);
  assert.strictEqual(L.buyable(circle({ kind: 'legacy' }), NOW).why, 'free');
});

test('lifetime "big": the family has the pass for life with room for 20, and can not buy again', async () => {
  const db = fakeDb({ circles: { c1: circle({ kind: 'founder' }) } });
  const g = await L.grant(db, { src: 'mollie', order: 'tr_life', cid: 'c1', life: 'big', by: 'web', now: NOW });
  assert.strictEqual(g.until, L.PASS.life);
  const p = await db.get('circles/c1/pass');
  assert.strictEqual(p.life, 'big');
  assert.strictEqual(p.room, undefined);
  assert.strictEqual(L.buyable(await db.get('circles/c1'), NOW).why, 'life');
  assert.strictEqual(await db.get('lifeCredits/p1'), null);
});

test('lifetime "more": the family stays at 8, its owner gets 2 families to start later, once per order', async () => {
  const db = fakeDb({ circles: { c1: circle({ kind: 'founder' }), c2: circle(), c3: circle(), c4: circle(), c9: circle({ owner: 'p2' }) } });
  await L.grant(db, { src: 'mollie', order: 'tr_more', cid: 'c1', life: 'more', now: NOW });
  await L.grant(db, { src: 'mollie', order: 'tr_more', cid: 'c1', life: 'more', now: NOW + 5 });   // webhook twice
  const p = await db.get('circles/c1/pass');
  assert.strictEqual(p.life, 'more');
  assert.strictEqual(p.room, 8);
  assert.strictEqual((await db.get('lifeCredits/p1')).left, 2);
  assert.strictEqual((await L.useCredit(db, { pid: 'p1', cid: 'c9', now: NOW })).state, 'not-yours');
  assert.strictEqual((await L.useCredit(db, { pid: 'p1', cid: 'c2', now: NOW })).state, 'granted');
  assert.strictEqual((await L.useCredit(db, { pid: 'p1', cid: 'c2', now: NOW })).state, 'has-life');
  assert.strictEqual((await L.useCredit(db, { pid: 'p1', cid: 'c3', now: NOW })).state, 'granted');
  assert.strictEqual((await L.useCredit(db, { pid: 'p1', cid: 'c4', now: NOW })).state, 'none');
  const p2 = await db.get('circles/c2/pass');
  assert.strictEqual(p2.until, L.PASS.life);
  assert.strictEqual(p2.room, 8);
});

test('a refunded lifetime pass ends at once and takes back unused credits', async () => {
  const db = fakeDb({ circles: { c1: circle({ kind: 'founder' }), c2: circle() } });
  await L.grant(db, { src: 'mollie', order: 'tr_more', cid: 'c1', life: 'more', now: NOW });
  await L.useCredit(db, { pid: 'p1', cid: 'c2', now: NOW });
  const r = await L.revoke(db, { src: 'mollie', order: 'tr_more', now: NOW + DAY });
  assert.strictEqual(r.state, 'refunded');
  const p = await db.get('circles/c1/pass');
  assert.strictEqual(p.until, NOW + DAY);
  assert.strictEqual(p.life, undefined);
  assert.strictEqual((await db.get('lifeCredits/p1')).left, 0);
  assert.strictEqual((await db.get('circles/c2/pass')).until, L.PASS.life);   // a family already given one keeps it
});

test('a lifetime pass on a family with a running year covers it', async () => {
  const db = fakeDb({ circles: { c1: circle() } });
  await L.grant(db, { src: 'mollie', order: 'tr_year', cid: 'c1', now: NOW });
  const g = await L.grant(db, { src: 'mollie', order: 'tr_life', cid: 'c1', life: 'big', now: NOW + DAY });
  assert.strictEqual(g.until, L.PASS.life);
});

test('bought without a family: a pass code, once per order, put on an own family later', async () => {
  const db = fakeDb({ circles: { c1: circle(), c9: circle({ owner: 'p2' }), c8: circle({ kind: 'legacy' }) } });
  const a = await L.issueVoucher(db, { src: 'mollie', order: 'tr_v1', life: 'big', now: NOW });
  const b = await L.issueVoucher(db, { src: 'mollie', order: 'tr_v1', life: 'big', now: NOW + 5 });   // webhook twice
  assert.strictEqual(a.state, 'voucher');
  assert.match(a.code, /^[A-Z2-9]{8}$/);
  assert.strictEqual(b.code, a.code);
  assert.strictEqual((await L.redeemVoucher(db, { code: 'NOPE2345', pid: 'p1', cid: 'c1', now: NOW })).state, 'none');
  assert.strictEqual((await L.redeemVoucher(db, { code: a.code, pid: 'p1', cid: 'c9', now: NOW })).state, 'not-yours');
  assert.strictEqual((await L.redeemVoucher(db, { code: a.code, pid: 'p1', cid: 'c8', now: NOW })).state, 'free');
  const r = await L.redeemVoucher(db, { code: a.code.toLowerCase(), pid: 'p1', cid: 'c1', now: NOW });
  assert.strictEqual(r.state, 'granted');
  assert.strictEqual((await db.get('circles/c1/pass')).until, L.PASS.life);
  assert.strictEqual((await db.get('circles/c1/pass')).life, 'big');
  assert.strictEqual((await L.redeemVoucher(db, { code: a.code, pid: 'p2', cid: 'c9', now: NOW })).state, 'used');
  // a refund afterwards takes it back from that family
  assert.strictEqual((await L.revoke(db, { src: 'mollie', order: 'tr_v1', now: NOW + 9 })).state, 'refunded');
  assert.ok(!((await db.get('circles/c1/pass')).until > NOW + 9));
});

test('a pass code that is refunded before use stops working; "more" gives the 2 families on use', async () => {
  const db = fakeDb({ circles: { c1: circle() } });
  const a = await L.issueVoucher(db, { src: 'mollie', order: 'tr_v2', life: 'big', now: NOW });
  assert.strictEqual((await L.revoke(db, { src: 'mollie', order: 'tr_v2', now: NOW })).state, 'refunded');
  assert.strictEqual((await L.redeemVoucher(db, { code: a.code, pid: 'p1', cid: 'c1', now: NOW })).state, 'void');
  const m = await L.issueVoucher(db, { src: 'mollie', order: 'tr_v3', life: 'more', now: NOW });
  assert.strictEqual((await L.redeemVoucher(db, { code: m.code, pid: 'p1', cid: 'c1', now: NOW })).state, 'granted');
  assert.strictEqual((await db.get('circles/c1/pass')).room, 8);
  assert.strictEqual((await db.get('lifeCredits/p1')).left, 2);
});

test('a founder family: a bought year starts after its free year; a tester credit makes it a pass for life', async () => {
  const t = NOW - 100 * DAY;
  const db = fakeDb({ circles: { f1: circle({ kind: 'founder', t }) }, lifeCredits: { p1: { left: 1, tester: NOW } } });
  const a = await L.grant(db, { src: 'mollie', order: 'tr_year', cid: 'f1', now: NOW });
  assert.strictEqual(a.until, t + L.PASS.freeDays * DAY + YEAR, 'the free year is not lost');
  const db2 = fakeDb({ circles: { f1: circle({ kind: 'founder', t }) }, lifeCredits: { p1: { left: 1, tester: NOW } } });
  const c = await L.useCredit(db2, { pid: 'p1', cid: 'f1', now: NOW });
  assert.strictEqual(c.state, 'granted');
  assert.deepStrictEqual([await db2.get('circles/f1/pass/until'), await db2.get('circles/f1/pass/room'), await db2.get('lifeCredits/p1/left')], [L.PASS.life, 8, 0]);
});

test("a tester's credit is a whole Familiepas+: room for 24 on the first family they make", async () => {
  const db = fakeDb({ circles: { f1: circle({ kind: 'founder', t: NOW }) }, lifeCredits: { p1: { left: 1, big: 1, tester: NOW } } });
  const c = await L.useCredit(db, { pid: 'p1', cid: 'f1', now: NOW });
  assert.strictEqual(c.life, 'big');
  const p = await db.get('circles/f1/pass');
  assert.deepStrictEqual([p.until, p.life, p.room], [L.PASS.life, 'big', undefined]);
  assert.deepStrictEqual([await db.get('lifeCredits/p1/left'), await db.get('lifeCredits/p1/big')], [0, 0]);
});
