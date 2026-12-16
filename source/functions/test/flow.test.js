// End to end through passApi (index.js) with a fake database, a fake Mollie and a fake sign-in: the website
// checkout, Mollie's webhook, the done page's status, the game's pass code and "2 more families", and refunds.
// Only the outside services are stand-ins; every route and the ledger run as deployed.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');
const fakeDb = require('./fakedb');

const LIFE = Date.UTC(9999, 0, 1);

function load(init) {
  const db = fakeDb(init);
  const ref = p => ({
    get: async () => { const v = await db.get(p); return { val: () => v }; },
    set: v => db.set(p, v),
    remove: () => db.remove(p),
    transaction: async fn => { const r = await db.transaction(p, fn); return { committed: true, snapshot: { val: () => r.value } }; },
  });
  const stubs = {
    'firebase-functions/v2/https': { onRequest: (o, h) => h },
    'firebase-functions/v2/pubsub': { onMessagePublished: (o, h) => h },
    'firebase-functions/v2/scheduler': { onSchedule: (o, h) => h },
    'firebase-functions/v2/options': { setGlobalOptions: () => { } },
    'firebase-functions/params': { defineSecret: () => ({ value: () => 'test_key' }), defineString: (n, o) => ({ value: () => (o && o.default) || '' }) },
    'firebase-functions/logger': { info: () => { }, error: () => { }, warn: () => { } },
    // only the modular entry points: the old namespaced admin.database() is gone in firebase-admin 13+ (it broke
    // the first deploy, 16 Dec 2026), so 'firebase-admin' itself stays the real package here
    'firebase-admin/app': { initializeApp: () => { } },
    'firebase-admin/database': { getDatabase: () => ({ ref }) },
    'firebase-admin/auth': { getAuth: () => ({ verifyIdToken: async t => { if (!/^tok-/.test(t)) throw new Error('bad'); return { uid: t.slice(4) }; } }) },
  };
  const orig = Module._load;
  Module._load = function (req, ...rest) { return stubs[req] || orig.call(this, req, ...rest); };
  delete require.cache[require.resolve('../index.js')];
  let api;
  try { api = require('../index.js'); } finally { Module._load = orig; }

  // Mollie: payments are created open; pay() and refund() change them like the dashboard would
  const pays = {};
  let n = 0;
  global.fetch = async (url, opt = {}) => {
    const u = new URL(url);
    if (!/api\.mollie\.com$/.test(u.host)) throw new Error('unexpected fetch ' + url);
    assert.strictEqual(opt.headers.Authorization, 'Bearer test_key');
    if (opt.method === 'POST' && u.pathname === '/v2/payments') {
      const b = JSON.parse(opt.body), id = 'tr_' + (++n);
      pays[id] = { id, status: 'open', mode: 'test', metadata: b.metadata, amount: b.amount, description: b.description, redirectUrl: b.redirectUrl, webhookUrl: b.webhookUrl,
        _links: { checkout: { href: 'https://www.mollie.com/checkout/' + id } } };
      return { ok: true, status: 201, json: async () => pays[id] };
    }
    const m = /^\/v2\/payments\/(.+)$/.exec(u.pathname);
    if (m && pays[m[1]]) return { ok: true, status: 200, json: async () => pays[m[1]] };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const call = async (method, path, { body, query, token } = {}) => {
    let code = 200, out;
    const res = { set() { return res; }, status(c) { code = c; return res; }, json(o) { out = o; return res; }, send(o) { out = o; return res; }, end() { return res; } };
    await api.passApi({ method, path, body: body || {}, query: query || {}, get: h => (h === 'Authorization' && token ? `Bearer ${token}` : '') }, res);
    return { code, ...((out && typeof out === 'object') ? out : { text: out }) };
  };
  const pay = id => { pays[id].status = 'paid'; };
  const refund = id => { pays[id].amountRefunded = { value: '19.99', currency: 'EUR' }; };
  return { db, call, pays, pay, refund };
}

const base = () => ({
  founders: { count: 120 },
  pidOf: { u1: 'p1', u2: 'p2' },
  owners: { p1: { uid: 'u1' }, p2: { uid: 'u2' } },
  invites: { ABCD2345: { cid: 'c1', by: 'p1' } },
  circles: {
    c1: { name: 'Oma en de kids', owner: 'p1', kind: 'founder', cap: 8, n: 3, members: { p1: {}, p2: {}, p3: {} } },
    c2: { name: 'Bridgeclub', owner: 'p1', kind: 'launch', cap: 8, n: 1, members: { p1: {} } },
    c3: { name: 'Buren', owner: 'p1', kind: 'extra', cap: 8, n: 1, members: { p1: {} } },
    c9: { name: 'Van een ander', owner: 'p2', kind: 'extra', cap: 8, n: 1, members: { p2: {} } },
  },
  sale: { pass: true },
});
const refOf = url => new URL(url).searchParams.get('ref');

test('with a family code: checkout, Mollie pays, the family has the pass for life with room for 20; a refund takes it back', async () => {
  const s = load(base());
  const look = await s.call('GET', '/circle', { query: { code: 'abcd-2345' } });
  assert.deepStrictEqual([look.found, look.name, look.buyable, look.life], [true, 'Oma en de kids', true, true]);
  const co = await s.call('POST', '/checkout', { body: { code: 'ABCD2345', email: 'a@b.nl', consent: true, lang: 'nl', life: 'big' } });
  assert.match(co.url, /mollie\.com\/checkout\/tr_1/);
  const p = s.pays.tr_1;
  assert.deepStrictEqual(p.amount, { currency: 'EUR', value: '19.99' });
  assert.match(p.description, /Familiepas voor altijd: Oma en de kids/);
  assert.match(p.webhookUrl, /passApi\/mollie$/);
  const ref = refOf(p.redirectUrl);
  assert.ok(/^https:\/\/omajong\.nl\/familiepas\/klaar\/\?ref=/.test(p.redirectUrl));
  // the buyer is back before paying finished: the done page keeps waiting
  assert.strictEqual((await s.call('GET', '/status', { query: { ref } })).state, 'open');
  s.pay('tr_1');
  await s.call('POST', '/mollie', { body: { id: 'tr_1' } });
  await s.call('POST', '/mollie', { body: { id: 'tr_1' } });   // Mollie retries: still once
  const st = await s.call('GET', '/status', { query: { ref } });
  assert.deepStrictEqual([st.state, st.name, st.until, st.life], ['paid', 'Oma en de kids', LIFE, 'big']);
  const pass = await s.db.get('circles/c1/pass');
  assert.deepStrictEqual([pass.until, pass.life, pass.room, Object.keys(pass.orders).length], [LIFE, 'big', undefined, 1]);
  assert.strictEqual((await s.call('GET', '/circle', { query: { code: 'ABCD2345' } })).why, 'life');   // can't buy twice
  assert.strictEqual((await s.call('POST', '/checkout', { body: { code: 'ABCD2345', email: 'a@b.nl', consent: true, life: 'big' } })).code, 409);
  // refunded in the Mollie dashboard: Mollie calls the webhook again
  s.refund('tr_1');
  await s.call('POST', '/mollie', { body: { id: 'tr_1' } });
  const after = await s.db.get('circles/c1/pass');
  assert.ok(after.until < LIFE && !after.life, 'the lifetime pass is gone');
  assert.strictEqual((await s.call('GET', '/status', { query: { ref } })).state, 'refunded');
});

test('no family yet: the payment gives a pass code; the game puts it on a new family; "three families" gives 2 more', async () => {
  const s = load(base());
  const co = await s.call('POST', '/checkout', { body: { code: '', email: 'a@b.nl', consent: true, lang: 'en', life: 'more' } });
  const p = s.pays.tr_1, ref = refOf(p.redirectUrl);
  assert.match(co.url, /checkout\/tr_1/);
  assert.match(p.description, /Family Pass for life$/);
  assert.deepStrictEqual(p.metadata, { ref, voucher: '1', life: 'more' });
  assert.ok(/\/en\/family-pass\/done\//.test(p.redirectUrl));
  s.pay('tr_1');
  // the done page asks before the webhook came: it looks itself and shows the code
  const st = await s.call('GET', '/status', { query: { ref } });
  assert.strictEqual(st.state, 'paid');
  assert.match(st.voucher, /^[A-Z2-9]{8}$/);
  await s.call('POST', '/mollie', { body: { id: 'tr_1' } });   // the webhook after that: the same code
  assert.strictEqual((await s.call('GET', '/status', { query: { ref } })).voucher, st.voucher);
  // the game: Family > Enter code
  assert.deepStrictEqual(await s.call('GET', '/voucher', { query: { code: st.voucher.toLowerCase() } }), { code: 200, found: true, used: false, void: false, life: 'more' });
  assert.strictEqual((await s.call('GET', '/voucher', { query: { code: 'ZZZZ2345' } })).code, 404);
  assert.strictEqual((await s.call('POST', '/redeem', { body: { code: st.voucher, cid: 'c3' } })).code, 401);           // signed out
  assert.strictEqual((await s.call('POST', '/redeem', { body: { code: st.voucher, cid: 'c9' }, token: 'tok-u1' })).state, 'not-yours');
  const r = await s.call('POST', '/redeem', { body: { code: st.voucher, cid: 'c3' }, token: 'tok-u1' });
  assert.deepStrictEqual([r.state, r.until, r.life], ['granted', LIFE, 'more']);
  assert.deepStrictEqual([(await s.db.get('circles/c3/pass')).room, (await s.db.get('lifeCredits/p1')).left], [8, 2]);
  assert.strictEqual((await s.call('POST', '/redeem', { body: { code: st.voucher, cid: 'c9' }, token: 'tok-u2' })).state, 'used');
  assert.strictEqual((await s.call('GET', '/voucher', { query: { code: st.voucher } })).used, true);
  // the 2 more families (a launch family counts too)
  assert.strictEqual((await s.call('POST', '/life', { body: { cid: 'c2' }, token: 'tok-u1' })).state, 'granted');
  assert.strictEqual((await s.db.get('circles/c2/pass')).until, LIFE);
  assert.strictEqual((await s.db.get('lifeCredits/p1')).left, 1);
  // refund: the family it went on loses it, and the unused credit goes
  s.refund('tr_1');
  await s.call('POST', '/mollie', { body: { id: 'tr_1' } });
  assert.ok((await s.db.get('circles/c3/pass')).until < LIFE);
  assert.strictEqual((await s.db.get('lifeCredits/p1')).left, 0);
});

test('a pass code refunded before anyone used it stops working', async () => {
  const s = load(base());
  await s.call('POST', '/checkout', { body: { code: '', email: 'a@b.nl', consent: true, lang: 'nl', life: 'big' } });
  s.pay('tr_1');
  await s.call('POST', '/mollie', { body: { id: 'tr_1' } });
  const ref = refOf(s.pays.tr_1.redirectUrl), code = (await s.call('GET', '/status', { query: { ref } })).voucher;
  s.refund('tr_1');
  await s.call('POST', '/mollie', { body: { id: 'tr_1' } });
  assert.strictEqual((await s.call('GET', '/voucher', { query: { code } })).void, true);
  assert.strictEqual((await s.call('POST', '/redeem', { body: { code, cid: 'c3' }, token: 'tok-u1' })).state, 'void');
  assert.strictEqual((await s.db.get('circles/c3/pass')), null);
});

test('after player 500 the same checkout sells a year (no lifetime, no choice)', async () => {
  const init = base(); init.founders.count = 500;
  const s = load(init);
  assert.strictEqual((await s.call('GET', '/circle', { query: { code: 'ABCD2345' } })).life, false);
  await s.call('POST', '/checkout', { body: { code: 'ABCD2345', email: 'a@b.nl', consent: true, lang: 'nl', life: 'big' } });
  assert.match(s.pays.tr_1.description, /Familiepas, 1 jaar/);
  s.pay('tr_1');
  await s.call('POST', '/mollie', { body: { id: 'tr_1' } });
  const pass = await s.db.get('circles/c1/pass');
  assert.ok(pass.until > Date.now() + 360 * 864e5 && pass.until < LIFE && !pass.life);
});

test('the checkout refuses without consent, with a bad e-mail or an unknown code', async () => {
  const s = load(base());
  assert.strictEqual((await s.call('POST', '/checkout', { body: { code: '', email: 'a@b.nl' } })).error, 'consent');
  assert.strictEqual((await s.call('POST', '/checkout', { body: { code: '', email: 'nope', consent: true } })).error, 'email');
  assert.strictEqual((await s.call('POST', '/checkout', { body: { code: 'QQQQ2345', email: 'a@b.nl', consent: true } })).error, 'code');
  assert.strictEqual(Object.keys(s.pays).length, 0, 'no payment was made');
});

test('the real firebase-admin has the entry points index.js uses', () => {
  assert.strictEqual(typeof require('firebase-admin/app').initializeApp, 'function');
  assert.strictEqual(typeof require('firebase-admin/database').getDatabase, 'function');
  assert.strictEqual(typeof require('firebase-admin/auth').getAuth, 'function');
  assert.ok(!/require\('firebase-admin'\)/.test(require('fs').readFileSync(require.resolve('../index.js'), 'utf8')), 'no namespaced import');
});
