'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../lib/play');

const sub = (o = {}) => ({
  subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', latestOrderId: 'GPA.1-2-3',
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
  externalAccountIdentifiers: { obfuscatedExternalProfileId: 'cabc123', obfuscatedExternalAccountId: 'h1' },
  lineItems: [{ productId: 'familiepas', expiryTime: '2028-05-09T10:00:00Z', prepaidPlan: { allowExtendAfterTime: '2028-01-01T00:00:00Z' } }],
  ...o,
});

test('reads a prepaid Familiepas purchase', () => {
  const r = P.readSubscription(sub());
  assert.strictEqual(r.state, 'active');
  assert.strictEqual(r.order, 'GPA.1-2-3');
  assert.strictEqual(r.product, 'familiepas');
  assert.strictEqual(r.prepaid, true);
  assert.strictEqual(r.cid, 'cabc123');
  assert.strictEqual(r.acknowledged, false);
  assert.strictEqual(r.expiry, Date.parse('2028-05-09T10:00:00Z'));
});
test('a top-up uses the order id of the newest payment', () => {
  const r = P.readSubscription(sub({ lineItems: [{ productId: 'familiepas', latestSuccessfulOrderId: 'GPA.1-2-3..0', prepaidPlan: {} }] }));
  assert.strictEqual(r.order, 'GPA.1-2-3..0');
});
test('pending and finished purchases', () => {
  assert.strictEqual(P.readSubscription(sub({ subscriptionState: 'SUBSCRIPTION_STATE_PENDING' })).state, 'pending');
  assert.strictEqual(P.readSubscription(sub({ subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED' })).state, 'over');
});
test('lookup asks Google with the token and copes with an unknown token', async () => {
  let asked = '';
  const http = async (m, url) => { asked = url; return { status: 200, data: sub() }; };
  const r = await P.lookup('tok/en', http);
  assert.ok(asked.endsWith('/applications/nl.oma.mahjong/purchases/subscriptionsv2/tokens/tok%2Fen'));
  assert.strictEqual(r.ok, true);
  assert.strictEqual((await P.lookup('x', async () => ({ status: 410, data: {} }))).ok, false);
  await assert.rejects(P.lookup('x', async () => ({ status: 500, data: {} })));
});
test('acknowledge and the voided list', async () => {
  let url = '';
  assert.strictEqual(await P.acknowledge('t1', async (m, u) => { url = u; return { status: 200, data: {} }; }), true);
  assert.ok(url.endsWith('/purchases/subscriptions/familiepas/tokens/t1:acknowledge'));
  let page = 0;
  const list = await P.voided(0, async () => (++page === 1
    ? { status: 200, data: { voidedPurchases: [{ orderId: 'A', purchaseToken: 'ta' }], tokenPagination: { nextPageToken: 'n' } } }
    : { status: 200, data: { voidedPurchases: [{ orderId: 'B' }] } }));
  assert.deepStrictEqual(list.map(v => v.order), ['A', 'B']);
});
test('real-time notices', () => {
  const pkg = 'nl.oma.mahjong';
  assert.deepStrictEqual(P.readNotice({ packageName: pkg, subscriptionNotification: { notificationType: 4, purchaseToken: 't', subscriptionId: 'familiepas' } }), { kind: 'buy', token: 't' });
  assert.deepStrictEqual(P.readNotice({ packageName: pkg, subscriptionNotification: { notificationType: 2, purchaseToken: 't', subscriptionId: 'familiepas' } }), { kind: 'buy', token: 't' });
  assert.strictEqual(P.readNotice({ packageName: pkg, subscriptionNotification: { notificationType: 12, purchaseToken: 't', subscriptionId: 'familiepas' } }).kind, 'revoked');
  assert.deepStrictEqual(P.readNotice({ packageName: pkg, subscriptionNotification: { notificationType: 4, purchaseToken: 's', subscriptionId: 'reclamevrij' } }), { kind: 'buy', token: 's' }, 'the solo pass too');
  assert.deepStrictEqual(P.readNotice({ packageName: pkg, voidedPurchaseNotification: { orderId: 'GPA.9', purchaseToken: 't', productType: 1 } }), { kind: 'refund', order: 'GPA.9', token: 't' });
  assert.strictEqual(P.readNotice({ packageName: pkg, testNotification: { version: '1.0' } }).kind, 'test');
  assert.strictEqual(P.readNotice({ packageName: 'other.app', testNotification: {} }).kind, 'skip');
  assert.strictEqual(P.readNotice({ packageName: pkg, subscriptionNotification: { notificationType: 4, purchaseToken: 't', subscriptionId: 'other' } }).kind, 'skip');
});
