/* Google Play: read a Familiepas purchase from Google and acknowledge it.
   The Familiepas is a subscription with one prepaid base plan of one year: it never renews, and buying it
   again for another circle is a "top-up" on the same Google account that gets its own order id. Each order
   id gives one circle one year (ledger.js), so Google's own end date for the account does not matter here.

   No key file: the function runs as its own service account, which the owner invites in Play Console
   (Users and permissions) with "View financial data" and "Manage orders and subscriptions". */
'use strict';
const { GoogleAuth } = require('google-auth-library');

const PACKAGE = 'nl.oma.mahjong';
const PRODUCT = 'familiepas';          // the subscription's product id in Play Console
const SOLO = 'reclamevrij';            // the solo ad-free pass: the same kind of product, for one player (features/ads)
const PRODUCTS = [PRODUCT, SOLO];
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' + PACKAGE;

let auth = null;
async function call(method, url, body) {
  auth = auth || new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
  const client = await auth.getClient();
  const r = await client.request({ method, url, data: body, validateStatus: () => true });
  return { status: r.status, data: r.data };
}

/* The purchase behind a token, in the few fields we use:
   { ok, state: 'active'|'pending'|'over'|'unknown', order, product, cid, account, acknowledged, test, expiry } */
async function lookup(token, http = call) {
  const r = await http('GET', `${API}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`);
  if (r.status === 404 || r.status === 410) return { ok: false, state: 'unknown' };
  if (r.status >= 300) throw new Error(`Play lookup failed: HTTP ${r.status}`);
  return readSubscription(r.data);
}
function readSubscription(d) {
  const item = (d.lineItems || [])[0] || {};
  const s = String(d.subscriptionState || '');
  const state = s === 'SUBSCRIPTION_STATE_ACTIVE' || s === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' ? 'active'
    : s === 'SUBSCRIPTION_STATE_PENDING' ? 'pending' : s ? 'over' : 'unknown';
  const ids = d.externalAccountIdentifiers || {};
  return {
    ok: true, state,
    order: item.latestSuccessfulOrderId || d.latestOrderId || '',
    product: item.productId || '',
    prepaid: !!item.prepaidPlan,
    cid: ids.obfuscatedExternalProfileId || '',      // the circle, set by the app when it opened the payment sheet
    account: ids.obfuscatedExternalAccountId || '',
    acknowledged: d.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    test: !!d.testPurchase,
    expiry: Date.parse(item.expiryTime || '') || 0,
  };
}
// must happen within 3 days, or Google refunds the buyer by itself
async function acknowledge(token, http = call, product = PRODUCT) {
  const r = await http('POST', `${API}/purchases/subscriptions/${product}/tokens/${encodeURIComponent(token)}:acknowledge`, {});
  if (r.status >= 300 && r.status !== 400) throw new Error(`Play acknowledge failed: HTTP ${r.status}`);
  return r.status < 300;
}
// refunds and chargebacks of the last days (a safety net next to the real-time notices)
async function voided(sinceMs, http = call) {
  const out = [];
  let next = '';
  do {
    const q = `type=1&startTime=${Math.floor(sinceMs)}&maxResults=1000${next ? '&token=' + encodeURIComponent(next) : ''}`;
    const r = await http('GET', `${API}/purchases/voidedpurchases?${q}`);
    if (r.status >= 300) throw new Error(`Play voided purchases failed: HTTP ${r.status}`);
    for (const v of (r.data && r.data.voidedPurchases) || []) if (v.orderId) out.push({ order: v.orderId, token: v.purchaseToken || '' });
    next = (r.data && r.data.tokenPagination && r.data.tokenPagination.nextPageToken) || '';
  } while (next);
  return out;
}

/* A real-time developer notice (Pub/Sub). Returns what to do:
   { kind: 'buy', token } | { kind: 'refund', order, token } | { kind: 'test' } | { kind: 'skip' } */
function readNotice(json) {
  if (!json || json.packageName !== PACKAGE) return { kind: 'skip' };
  if (json.testNotification) return { kind: 'test' };
  const v = json.voidedPurchaseNotification;
  if (v && v.orderId) return { kind: 'refund', order: v.orderId, token: v.purchaseToken || '' };
  const s = json.subscriptionNotification;
  if (s && PRODUCTS.includes(s.subscriptionId) && s.purchaseToken) {
    // 4 PURCHASED, 2 RENEWED (a prepaid top-up), 1 RECOVERED, 7 RESTARTED: maybe a year nobody counted yet
    if ([1, 2, 4, 7].includes(Number(s.notificationType))) return { kind: 'buy', token: s.purchaseToken };
    // 12 REVOKED: refunded through Google; the voided notice says which order, but look it up too
    if (Number(s.notificationType) === 12) return { kind: 'revoked', token: s.purchaseToken };
  }
  return { kind: 'skip' };
}

module.exports = { PACKAGE, PRODUCT, SOLO, PRODUCTS, lookup, readSubscription, acknowledge, voided, readNotice };
