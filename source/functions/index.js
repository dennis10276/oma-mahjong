/* Oma's Mahjong Cloud Functions: the Familiepas and solo ad-free pass purchase check (plans: source/analysis/familiepas.md, ads.md).

   passApi      HTTPS: https://europe-west1-oma-mahjong.cloudfunctions.net/passApi/... (called by the game and the
                website directly, so the website can deploy whether or not the functions are live)
                  POST /play       the Android app hands over a Google Play purchase (signed-in player)
                  GET  /circle     the website shows which circle an invite code belongs to
                  GET  /player     the website shows which player a solo ad-free pass is for (?p=<pid>, from the game)
                  POST /checkout   the website starts a Mollie payment (a circle's code, or pid for the solo pass);
                                   until player 250 every Familiepas is for life: life 'big' | 'more' (lib/ledger.js)
                  POST /life       the game puts one of its owner's "2 more families" on a family (signed-in player)
                  POST /mollie     Mollie's webhook (payment paid, refunded, charged back)
                  GET  /status     the website's thank-you page asks how the payment went
   playNotice   Google Play's real-time developer notices (Pub/Sub topic play-billing): purchases the app
                could not hand over, refunds
   passSweep    every hour: purchases that only Google told us about, refunds from Play's voided list,
                old unpaid website orders
   siteHit      HTTPS: https://europe-west1-oma-mahjong.cloudfunctions.net/siteHit, the website's visit counter (counts and
                visit trails under ops/site, no cookie; the address and player link as lib/site.js IP_MODE says). The site sends with
                navigator.sendBeacon (text/plain), so there is no CORS preflight; it always answers 204.
   passedFamily / passedWorld / passedTest   a card changed (circles/<cid>/members/<pid>, scores/<pid> of a 🌐 Iedereen
                player, the test app's circles): a push seintje to everyone it passed (lib/passed.js)
   passedLater  every 15 minutes: the night's passed seintjes, at each player's usual time
   billingCap   the hard spending stop: when the Cloud Billing budget (topic budget-alerts) reports costs
                over the budget, it takes the billing account off the project, which stops everything that
                costs money (Google's documented way; a budget alone only sends an e-mail)

   The database is written as admin (the rules let only the server write circles/<cid>/pass and passOrders).
   Needs the Blaze plan. Deploy: source/functions/README.md. */
'use strict';
const crypto = require('crypto');
const { onRequest } = require('firebase-functions/v2/https');
const { onMessagePublished } = require('firebase-functions/v2/pubsub');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onValueWritten } = require('firebase-functions/v2/database');
const { setGlobalOptions } = require('firebase-functions/v2/options');
const { defineSecret, defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
// firebase-admin 13+ has only the modular entry points (the old admin.database() / admin.auth() are gone)
const { initializeApp } = require('firebase-admin/app');
const { getDatabase, ServerValue } = require('firebase-admin/database');
const { getAuth } = require('firebase-admin/auth');

const ledger = require('./lib/ledger');
const play = require('./lib/play');
const mollie = require('./lib/mollie');
const mail = require('./lib/mail');
const site = require('./lib/site');
const passed = require('./lib/passed');

// a small cap (a flood can never run up the bill) and an own service account with only what these functions need
// (README.md: Realtime Database Admin; invited in Play Console for orders; Project Billing Manager for billingCap)
setGlobalOptions({ region: 'europe-west1', maxInstances: 3, serviceAccount: 'omajong-pass@oma-mahjong.iam.gserviceaccount.com' });

const MOLLIE_API_KEY = defineSecret('MOLLIE_API_KEY');
const SMTP_PASSWORD = defineSecret('SMTP_PASSWORD');
const SITE = defineString('SITE', { default: 'https://omajong.nl' });
const API_URL = defineString('API_URL', { default: 'https://europe-west1-oma-mahjong.cloudfunctions.net/passApi' });
const SMTP_HOST = defineString('SMTP_HOST', { default: 'smtp-relay.brevo.com' });   // Brevo's free relay (chosen 15 Dec 2026)
const SMTP_PORT = defineString('SMTP_PORT', { default: '587' });
const SMTP_USER = defineString('SMTP_USER', { default: 'c8a49d001@smtp-brevo.com' }); // the Brevo SMTP login (not secret; the key is SMTP_PASSWORD)
const SMTP_FROM = defineString('SMTP_FROM', { default: "Oma's Mahjong <support@omajong.nl>" });
const SUPPORT = 'support@omajong.nl';
const PRICE_TEXT = { nl: '€ 19,99', en: '€19.99' };
const SOLO_PRICE_TEXT = { nl: '€ 4,99', en: '€4.99' };
const DAY = ledger.DAY;

initializeApp({ databaseURL: 'https://oma-mahjong-default-rtdb.europe-west1.firebasedatabase.app' });
const rtdb = () => getDatabase();

// the small database interface ledger.js uses
const db = {
  get: async p => (await rtdb().ref(p).get()).val(),
  set: (p, v) => rtdb().ref(p).set(v),
  remove: p => rtdb().ref(p).remove(),
  transaction: async (p, fn) => {
    // firebase-admin calls fn with null first when it has no cached value; returning a value is a write
    const r = await rtdb().ref(p).transaction(cur => { const n = fn(cur); return n === undefined ? cur : n; });
    return { committed: r.committed, value: r.snapshot.val() };
  },
};
const hash = s => crypto.createHash('sha256').update(String(s)).digest('base64url').slice(0, 20);
const clean = (s, n) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, n);
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;   // invite codes (circles.js codeChars)

async function circleByCode(code) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!CODE.test(code)) return null;
  const inv = await db.get(`invites/${code}`);
  if (!inv || !inv.cid) return null;
  const c = await db.get(`circles/${clean(inv.cid, 40)}`);
  return c ? { cid: clean(inv.cid, 40), c } : null;
}
// a player for the solo pass: claimed (owners/), with a name; buyable like a circle (none running, or ending within 60 days)
async function playerById(pid) {
  pid = clean(pid, 40);
  if (!pid || !(await db.get(`owners/${pid}/uid`))) return null;
  const name = String((await db.get(`scores/${pid}/name`)) || '');
  const until = Number(await db.get(`adFree/${pid}/until`)) || 0;
  const ahead = until - Date.now() > ledger.PASS.buyWithinDays * DAY;
  return { pid, name, until, buyable: !ahead, why: ahead ? 'ahead' : '' };
}
const foundersCount = async () => Number(await db.get('founders/count')) || 0;
const circleInfo = async (cid, c) => {
  const b = ledger.buyable(c);
  return { name: String(c.name || ''), members: Number(c.n) || Object.keys(c.members || {}).length,
    until: Number(c.pass && c.pass.until) || 0, buyable: b.ok, why: b.why || '', kind: c.kind === 'founder' || c.kind === 'launch' ? 'free' : 'extra',
    life: ledger.lifeOnSale(await foundersCount()) };
};

// ---------- Google Play ----------
async function playerOf(req) {
  const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
  if (!m) return '';
  try {
    const t = await getAuth().verifyIdToken(m[1]);
    return (await db.get(`pidOf/${t.uid}`)) || '';
  } catch (e) { return ''; }
}

/* A Play purchase: check it with Google, give the circle its year, then acknowledge (else Google refunds).
   cid: the circle the buyer chose in the app (or, from a notice, the one the app put in the purchase).
   The solo ad-free pass goes to the player in the purchase instead (takeSolo). */
async function takePlayPurchase(token, cid, by) {
  const p = await play.lookup(token);
  if (!p.ok) return { state: 'unknown' };
  if (p.product === play.SOLO) return takeSolo(token, p, by);
  if (p.product !== play.PRODUCT) return { state: 'wrong-product' };
  if (p.state === 'pending') return { state: 'pending' };         // paid later (e.g. cash at a shop): Google sends a notice
  if (!p.order) return { state: 'unknown' };
  const known = await ledger.findOrder(db, 'play', p.order);
  if (p.state !== 'active' && !known) return { state: 'over' };
  const target = known ? known.cid : clean(cid || p.cid, 40);
  if (!target || !(await db.get(`circles/${target}/owner`))) {
    logger.warn('Play purchase without a circle', { order: p.order, cid: target });
    return { state: 'no-circle' };                                // not acknowledged: Google refunds it after 3 days
  }
  // until player 250 every pass is for life (the owner, 16 Dec 2026); in the app it is always the big family (room for 20).
  // Play itself shows a prepaid year that is not renewed; our ledger gives more than that, never less.
  const life = !known && ledger.lifeOnSale(await foundersCount()) ? 'big' : '';
  const g = await ledger.grant(db, { src: 'play', order: p.order, cid: target, life, by: by || 'play' });
  if (!p.acknowledged) await play.acknowledge(token);
  await db.remove(`passPending/${hash(token)}`);
  logger.info('Familiepas from Play', { cid: g.cid, state: g.state, test: p.test });
  return { state: g.state, cid: g.cid, until: g.until };
}

/* The solo pass: a year without ads for one player. The app puts the player id in the purchase; a phone handing it
   over must be signed in as that player (by), a notice from Google (by 'play') uses the id in the purchase. */
async function takeSolo(token, p, by) {
  if (p.state === 'pending') return { state: 'pending' };
  if (!p.order) return { state: 'unknown' };
  const known = await ledger.findOrder(db, 'play', p.order);
  if (p.state !== 'active' && !known) return { state: 'over' };
  const pid = known ? known.pid : clean(p.cid, 40);
  if (!pid || (by !== 'play' && by !== pid)) { logger.warn('Solo pass for another player', { order: p.order }); return { state: 'no-player' }; }
  const g = await ledger.grant(db, { src: 'play', order: p.order, pid, by: by || 'play' });
  if (g.state === 'orphan') return { state: 'no-player' };      // not acknowledged: Google refunds it after 3 days
  if (!p.acknowledged) await play.acknowledge(token, undefined, play.SOLO);
  await db.remove(`passPending/${hash(token)}`);
  logger.info('Solo pass from Play', { state: g.state, test: p.test });
  return { state: g.state, pid: g.pid, until: g.until };
}

// ---------- Mollie ----------
async function takeMolliePayment(id) {
  const key = MOLLIE_API_KEY.value();
  const p = await mollie.read(key, id);
  if (p.refunded) { const r = await ledger.revoke(db, { src: 'mollie', order: p.id }); logger.info('Familiepas refunded (Mollie)', r); return r; }
  if (p.state !== 'paid') return { state: p.state };
  const order = p.ref ? await db.get(`passCheckout/${clean(p.ref, 24)}`) : null;
  if ((order && order.voucher) || p.voucher) return takeVoucherPayment(p, order);
  const pid = (order && order.pid) || clean(p.pid, 40);
  const cid = pid ? '' : (order && order.cid) || clean(p.cid, 40);
  const life = pid ? '' : (order && order.life) || p.life || '';   // what the buyer was shown at checkout counts
  const g = await ledger.grant(db, pid ? { src: 'mollie', order: p.id, pid, by: 'web' } : { src: 'mollie', order: p.id, cid, life, by: 'web' });
  logger.info(pid ? 'Solo pass from the website' : 'Familiepas from the website', { state: g.state, test: p.test });
  if (order && order.email && !order.mailed && g.state === 'granted') {
    try {
      const c = pid ? '' : await db.get(`circles/${g.cid}/name`);
      const who = pid ? await db.get(`scores/${pid}/name`) : '';
      const prices = pid ? SOLO_PRICE_TEXT : PRICE_TEXT;
      const sent = await mail.send({ host: SMTP_HOST.value(), port: SMTP_PORT.value(), user: SMTP_USER.value(), password: SMTP_PASSWORD.value(),
        from: SMTP_FROM.value(), to: order.email, lang: order.lang, kind: pid ? 'solo' : 'pass', life, ref: clean(p.ref, 24),
        circleName: c || '', playerName: who || '',
        until: g.until, paymentId: p.id, priceText: prices[order.lang] || prices.nl, support: SUPPORT });
      // the address is only kept until the confirmation is out (privacy policy)
      if (sent) { await db.set(`passCheckout/${clean(p.ref, 24)}/mailed`, Date.now()); await db.remove(`passCheckout/${clean(p.ref, 24)}/email`); }
    } catch (e) { logger.error('Confirmation e-mail failed', { err: String(e && e.message || e) }); }
  }
  return g;
}

// bought without a family: a pass code (sent by e-mail and shown on the done page)
async function takeVoucherPayment(p, order) {
  const life = (order && order.life) || p.life || '';
  const v = await ledger.issueVoucher(db, { src: 'mollie', order: p.id, life, by: 'web' });
  logger.info('Familiepas code from the website', { state: v.state, test: p.test });
  if (order && order.email && !order.mailed && v.state === 'voucher') {
    try {
      const sent = await mail.send({ host: SMTP_HOST.value(), port: SMTP_PORT.value(), user: SMTP_USER.value(), password: SMTP_PASSWORD.value(),
        from: SMTP_FROM.value(), to: order.email, lang: order.lang, kind: 'pass', life, code: v.code, ref: clean(p.ref, 24), circleName: '',
        until: Date.now() + ledger.PASS.days * ledger.DAY, paymentId: p.id, priceText: PRICE_TEXT[order.lang] || PRICE_TEXT.nl, support: SUPPORT });
      if (sent) { await db.set(`passCheckout/${clean(p.ref, 24)}/mailed`, Date.now()); await db.remove(`passCheckout/${clean(p.ref, 24)}/email`); }
    } catch (e) { logger.error('Confirmation e-mail failed', { err: String(e && e.message || e) }); }
  }
  return v;
}

// ---------- the HTTPS entry ----------
function cors(res) {
  // the app's page has no web origin (file://) and the web game runs on another host: allow any origin,
  // no cookies are used (the app sends its sign-in token in the Authorization header)
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Cache-Control', 'no-store');
}

exports.passApi = onRequest({ secrets: [MOLLIE_API_KEY, SMTP_PASSWORD], cors: false }, async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  const route = req.path.replace(/^\/api\/pass/, '').replace(/\/+$/, '') || '/';
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  try {
    if (route === '/play' && req.method === 'POST') {
      const pid = await playerOf(req);
      if (!pid) { res.status(401).json({ state: 'signed-out' }); return; }
      const token = String(body.token || '').slice(0, 1000), cid = clean(body.cid, 40);
      if (!token) { res.status(400).json({ state: 'bad' }); return; }
      res.json(await takePlayPurchase(token, cid, pid));
      return;
    }
    if (route === '/circle' && req.method === 'GET') {
      const f = await circleByCode(req.query.code);
      if (!f) { res.status(404).json({ found: false }); return; }
      res.json({ found: true, ...(await circleInfo(f.cid, f.c)) });
      return;
    }
    if (route === '/player' && req.method === 'GET') {
      const f = await playerById(req.query.p);
      if (!f) { res.status(404).json({ found: false }); return; }
      res.json({ found: true, name: f.name, until: f.until, buyable: f.buyable, why: f.why });
      return;
    }
    if (route === '/checkout' && req.method === 'POST') {
      const lang = body.lang === 'en' ? 'en' : 'nl';
      const email = String(body.email || '').trim().slice(0, 120);
      if (body.consent !== true) { res.status(400).json({ error: 'consent' }); return; }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { res.status(400).json({ error: 'email' }); return; }
      if (body.pid) {
        // the solo ad-free pass for one player (the game opens the page with ?p=<pid>)
        const f = await playerById(body.pid);
        if (!f) { res.status(404).json({ error: 'player' }); return; }
        if (!f.buyable) { res.status(409).json({ error: 'ahead', until: f.until }); return; }
        const ref = crypto.randomBytes(12).toString('base64url');
        const p = await mollie.create(MOLLIE_API_KEY.value(), { ref, pid: f.pid, playerName: f.name, lang, site: SITE.value(), webhook: `${API_URL.value()}/mollie` });
        await db.set(`passCheckout/${ref}`, { pid: f.pid, pay: p.id, t: Date.now(), lang, consent: Date.now(), ...(email ? { email } : {}) });
        res.json({ url: p.url });
        return;
      }
      // no family yet (the code field left empty): the payment gives a pass code to use in the game (ledger.issueVoucher)
      if (!String(body.code || '').trim()) {
        const life = ledger.lifeOnSale(await foundersCount()) ? (body.life === 'more' ? 'more' : 'big') : '';
        const ref = crypto.randomBytes(12).toString('base64url');
        const p = await mollie.create(MOLLIE_API_KEY.value(), { ref, voucher: true, life, lang, site: SITE.value(), webhook: `${API_URL.value()}/mollie` });
        await db.set(`passCheckout/${ref}`, { voucher: true, pay: p.id, t: Date.now(), lang, consent: Date.now(), ...(life ? { life } : {}), ...(email ? { email } : {}) });
        res.json({ url: p.url });
        return;
      }
      const f = await circleByCode(body.code);
      if (!f) { res.status(404).json({ error: 'code' }); return; }
      const b = ledger.buyable(f.c);
      if (!b.ok) { res.status(409).json({ error: b.why, until: b.until || 0 }); return; }
      // until player 250 the pass is for life; the buyer chose how to use it (the page shows the choice then)
      const life = ledger.lifeOnSale(await foundersCount()) ? (body.life === 'more' ? 'more' : 'big') : '';
      const ref = crypto.randomBytes(12).toString('base64url');
      const site = SITE.value();
      const p = await mollie.create(MOLLIE_API_KEY.value(), { ref, cid: f.cid, life, circleName: f.c.name, lang, site, webhook: `${API_URL.value()}/mollie` });
      await db.set(`passCheckout/${ref}`, { cid: f.cid, pay: p.id, t: Date.now(), lang, consent: Date.now(), ...(life ? { life } : {}), ...(email ? { email } : {}) });
      res.json({ url: p.url });
      return;
    }
    if (route === '/life' && req.method === 'POST') {
      const pid = await playerOf(req);
      if (!pid) { res.status(401).json({ state: 'signed-out' }); return; }
      const cid = clean(body.cid, 40);
      if (!cid) { res.status(400).json({ state: 'bad' }); return; }
      const r = await ledger.useCredit(db, { pid, cid });
      logger.info('Lifetime family credit', { state: r.state });
      res.json(r);
      return;
    }
    if (route === '/voucher' && req.method === 'GET') {
      // the game checks a typed code that is not an invite: is it an unused pass code? (says nothing else about it)
      const code = String(req.query.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const v = code.length === 8 ? await db.get(`passVouchers/${code}`) : null;
      if (!v) { res.status(404).json({ found: false }); return; }
      res.json({ found: true, used: !!v.cid, void: !!v.void, life: v.life || '' });
      return;
    }
    if (route === '/redeem' && req.method === 'POST') {
      const pid = await playerOf(req);
      if (!pid) { res.status(401).json({ state: 'signed-out' }); return; }
      const cid = clean(body.cid, 40);
      if (!cid) { res.status(400).json({ state: 'bad' }); return; }
      const r = await ledger.redeemVoucher(db, { code: body.code, pid, cid });
      logger.info('Familiepas code used', { state: r.state });
      res.json({ state: r.state, until: r.until || 0, life: r.life || '' });
      return;
    }
    if (route === '/mollie' && req.method === 'POST') {
      const id = String(body.id || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
      if (id) await takeMolliePayment(id);
      res.status(200).send('ok');       // also for unknown ids: Mollie only needs a 200
      return;
    }
    if (route === '/status' && req.method === 'GET') {
      const ref = clean(req.query.ref, 24);
      const order = ref ? await db.get(`passCheckout/${ref}`) : null;
      if (!order) { res.status(404).json({ state: 'unknown' }); return; }
      // the webhook may come a moment after the buyer is back: look once ourselves
      let rec = await ledger.findOrder(db, 'mollie', order.pay);
      if (!rec) { await takeMolliePayment(order.pay).catch(() => null); rec = await ledger.findOrder(db, 'mollie', order.pay); }
      const p = rec ? null : await mollie.read(MOLLIE_API_KEY.value(), order.pay).catch(() => null);
      const state = rec ? (rec.state === 'refunded' ? 'refunded' : 'paid') : p ? p.state : 'open';
      if (order.pid) {
        res.json({ state, kind: 'solo', name: String((await db.get(`scores/${order.pid}/name`)) || ''), until: Number(await db.get(`adFree/${order.pid}/until`)) || 0 });
        return;
      }
      if (order.voucher) {
        const okey = ledger.orderKey('mollie', order.pay), r = rec || await db.get(`passOrders/${okey}`);
        res.json({ state, voucher: (r && r.voucher) || '', used: !!(r && r.cid), life: order.life || '' });
        return;
      }
      const c = await db.get(`circles/${order.cid}`);
      res.json({ state, name: c ? String(c.name || '') : '', until: Number(c && c.pass && c.pass.until) || 0, life: order.life || '' });
      return;
    }
    res.status(404).json({ error: 'not found' });
  } catch (e) {
    logger.error('passApi failed', { route, err: String(e && e.message || e) });
    res.status(500).json({ error: 'server' });
  }
});

// ---------- the website's visit counter (lib/site.js) ----------
exports.siteHit = onRequest({ cors: false, memory: '256MiB', maxInstances: 2, concurrency: 40 }, async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cache-Control', 'no-store');
  // the work is done before answering (Cloud Run may stop the CPU after the answer); the visitor's beacon never waits
  try {
    if (req.method === 'POST' && !site.isBot(req.get('user-agent'))) await siteRecord(req.body, Date.now(), req.get('x-forwarded-for') || req.ip);
  } catch (e) { logger.error('siteHit failed', { err: String(e && e.message || e) }); }
  res.status(204).end();
});

// the database side of lib/site.js record(): firebase-admin calls a transaction first with a guess (often null) and
// again with the real value when the guess was wrong; returning cur unchanged is a harmless no-op write
const ownCache = { t: 0, pids: [] };
const siteDb = {
  transaction: (p, fn) => rtdb().ref(p).transaction(cur => { const n = fn(cur); return n === undefined ? cur : n; }),
  increment: (p, names) => rtdb().ref(p).update(Object.fromEntries(names.map(n => [n, ServerValue.increment(1)]))),
  dropTrailsUpTo: async upTo => {
    const old = await rtdb().ref('ops/site/trail').orderByKey().endAt(upTo).limitToFirst(20).get();
    const gone = {};
    old.forEach(d => { gone[d.key] = null; });
    if (Object.keys(gone).length) await rtdb().ref('ops/site/trail').update(gone);
  },
  // the admins' player ids (their own site visits are not counted), looked up at most every 10 minutes per instance
  ownPids: async () => {
    if (ownCache.t > Date.now() - 600000) return ownCache.pids;
    const admins = (await rtdb().ref('admins').get()).val() || {};
    const pids = await Promise.all(Object.keys(admins).filter(u => admins[u] === true).map(u => rtdb().ref('pidOf/' + u).get().then(d => d.val())));
    ownCache.t = Date.now(); ownCache.pids = pids.filter(p => typeof p === 'string' && p);
    return ownCache.pids;
  },
  // a player's last networks go 30 days after their last visit (one small read a day: one line per linked player)
  dropPlayerIpsBefore: async before => {
    const all = (await rtdb().ref('ops/site/playerIp').get()).val() || {};
    const gone = {};
    for (const [pid, e] of Object.entries(all)) if (!e || !(Number(e.t) >= before)) gone[pid] = null;
    if (Object.keys(gone).length) await rtdb().ref('ops/site/playerIp').update(gone);
  },
};
async function siteRecord(body, now, ip) {
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') { try { body = JSON.parse(body.slice(0, 2000)); } catch (e) { return; } }
  await site.record(siteDb, body, now, ip);
}

// ---------- Google's real-time notices ----------
exports.playNotice = onMessagePublished({ topic: 'play-billing' }, async event => {
  let json = null;
  try { json = event.data.message.json; } catch (e) { json = null; }
  const n = play.readNotice(json);
  if (n.kind === 'refund') { logger.info('Play refund', await ledger.revoke(db, { src: 'play', order: n.order })); return; }
  if (n.kind === 'revoked') { await sweepVoided(); return; }
  if (n.kind === 'buy') {
    // the app normally hands the purchase over itself within seconds; the sweep picks it up if it does not
    await db.set(`passPending/${hash(n.token)}`, { token: n.token, t: Date.now() });
    return;
  }
  if (n.kind === 'test') logger.info('Play test notice received');
});

async function sweepVoided() {
  const list = await play.voided(Date.now() - 3 * DAY);
  for (const v of list) await ledger.revoke(db, { src: 'play', order: v.order });
  return list.length;
}

exports.passSweep = onSchedule({ schedule: 'every 60 minutes', timeZone: 'Europe/Amsterdam', secrets: [MOLLIE_API_KEY, SMTP_PASSWORD] }, async () => {
  const now = Date.now();
  // 1. purchases Google told us about that no app handed over (after 20 minutes; Google refunds after 3 days)
  const pending = (await db.get('passPending')) || {};
  for (const [k, v] of Object.entries(pending)) {
    if (!v || !v.token) { await db.remove(`passPending/${k}`); continue; }
    if (now - (v.t || 0) < 20 * 60000) continue;
    try {
      const r = await takePlayPurchase(v.token, '', 'play');
      if (r.state !== 'pending' && r.state !== 'no-circle' && r.state !== 'no-player') await db.remove(`passPending/${k}`);
      if (now - (v.t || 0) > 3 * DAY) await db.remove(`passPending/${k}`);
    } catch (e) { logger.error('sweep: Play purchase failed', { err: String(e && e.message || e) }); }
  }
  // 2. refunds and chargebacks on Play (a safety net next to the notices)
  try { await sweepVoided(); } catch (e) { logger.error('sweep: voided list failed', { err: String(e && e.message || e) }); }
  // 3. website orders: look again at recent unpaid ones (a webhook may have been missed), forget old ones
  const orders = (await db.get('passCheckout')) || {};
  for (const [ref, o] of Object.entries(orders)) {
    const age = now - (o.t || 0);
    if (age > 30 * DAY) { await db.remove(`passCheckout/${ref}`); continue; }
    if (age > 15 * 60000 && age < 2 * DAY && !(await ledger.findOrder(db, 'mollie', o.pay))) {
      try { await takeMolliePayment(o.pay); } catch (e) { logger.error('sweep: Mollie read failed', { err: String(e && e.message || e) }); }
    }
    if (o.email && age > 7 * DAY) await db.remove(`passCheckout/${ref}/email`);   // never keep an address longer than a week
  }
});

// ---------- "someone passed you" seintjes (lib/passed.js) ----------
// The service account needs the role "Firebase Cloud Messaging API Admin" to send (README.md).
const pushDb = {
  get: db.get,
  set: (p, v) => rtdb().ref(p).set(v === undefined ? null : v),
  remove: db.remove,
};
async function pushSend(token, data) {
  const { getMessaging } = require('firebase-admin/messaging');
  try {
    // data only (the app's PushService shows it in the game's own look); high, so a sleeping phone gets it now
    await getMessaging().send({ token, data, android: { priority: 'high', ttl: 6 * 3600 * 1000 } });
    return 'ok';
  } catch (e) {
    const code = String(e && (e.code || e.errorInfo && e.errorInfo.code) || '');
    if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) return 'gone';
    logger.warn('passed: send failed', { code, err: String(e && e.message || e) });
    return 'fail';
  }
}
const DB_INSTANCE = 'oma-mahjong-default-rtdb';
const onCard = (ref, root) => onValueWritten({ ref, instance: DB_INSTANCE, memory: '256MiB', maxInstances: 2, concurrency: 20 }, async event => {
  const before = event.data.before.val(), after = event.data.after.val();
  if (!before || !after || !passed.tell.moves(before, after)) return;
  const members = (await db.get(`${root}circles/${event.params.cid}/members`)) || {};
  // the family's name goes in the text (a player can be in several families)
  const fam = String((await db.get(`${root}circles/${event.params.cid}/name`)) || '');
  await passed.tell(pushDb, pushSend, { root, pid: event.params.pid, before, after, others: members, now: Date.now(), fam });
});
exports.passedFamily = onCard('circles/{cid}/members/{pid}', '');
exports.passedTest = onCard('test/circles/{cid}/members/{pid}', 'test/');
// 🌐 Iedereen: everyone whose score line says world: true (rules.json indexes scores on world)
exports.passedWorld = onValueWritten({ ref: 'scores/{pid}', instance: DB_INSTANCE, memory: '256MiB', maxInstances: 2, concurrency: 20 }, async event => {
  const before = event.data.before.val(), after = event.data.after.val();
  if (!before || !after || after.world !== true || !passed.tell.moves(before, after)) return;
  const list = (await rtdb().ref('scores').orderByChild('world').equalTo(true).get()).val() || {};
  // the passer's own family is judged on the family cards (passedFamily), as the game shows them there (lib/passed.js familyOf)
  const skip = await passed.familyOf(db, event.params.pid);
  await passed.tell(pushDb, pushSend, { pid: event.params.pid, before, after, others: list, now: Date.now(), skip });
});
exports.passedLater = onSchedule({ schedule: 'every 15 minutes', timeZone: 'Europe/Amsterdam', memory: '256MiB' }, async () => {
  const now = Date.now();
  for (const root of ['', 'test/']) await passed.sweep(pushDb, pushSend, { root, now });
});

// ---------- the hard spending stop ----------
exports.billingCap = onMessagePublished({ topic: 'budget-alerts' }, async event => {
  let b = null;
  try { b = event.data.message.json; } catch (e) { b = null; }
  if (!b || !(Number(b.costAmount) > Number(b.budgetAmount))) return;
  const { GoogleAuth } = require('google-auth-library');
  const client = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-billing'] }).getClient();
  const name = 'projects/' + (process.env.GCLOUD_PROJECT || 'oma-mahjong');
  const now = await client.request({ url: `https://cloudbilling.googleapis.com/v1/${name}/billingInfo` });
  if (!now.data || !now.data.billingEnabled) return;
  logger.warn('Budget passed: switching billing off', { cost: b.costAmount, budget: b.budgetAmount });
  await client.request({ method: 'PUT', url: `https://cloudbilling.googleapis.com/v1/${name}/billingInfo`, data: { billingAccountName: '' } });
});
