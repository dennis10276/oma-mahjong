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

test('who can buy: only extra circles, and only when the pass ends within 60 days', () => {
  assert.deepStrictEqual(L.buyable(null, NOW), { ok: false, why: 'gone' });
  assert.strictEqual(L.buyable(circle({ kind: 'founder' }), NOW).why, 'free');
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
