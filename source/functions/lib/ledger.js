/* The Familiepas ledger: the one place that gives a circle a year of pass, or takes it back after a refund.
   Google Play and Mollie both end up here, so the rules are the same whatever the buyer paid with.

   The solo ad-free pass (product "reclamevrij", features/ads in the game) uses the same ledger for one player:
   adFree/<pid> instead of circles/<cid>/pass, and pid instead of cid in passOrders.

   Data (Realtime Database; phones can neither read nor write passOrders, see firebase/rules_circles.js):
     circles/<cid>/pass = { until, by, src, orders: { <okey>: <t granted, negative once refunded> } }
     adFree/<pid>       = the same shape, for the solo pass
     passOrders/<okey>  = { cid | pid, src, order, by, t, state: 'granted' | 'refunded', until }
   <okey> is a short hash of the payment's own id (a Play order id has dots, which a key may not have).

   Every step is idempotent: the order is bound to its circle first (a transaction on passOrders/<okey>),
   then the circle's pass is extended inside a transaction that checks orders/<okey>. A retry after a crash
   between the two steps, a second webhook, or the app and Google's notice arriving together all give the
   circle exactly one year per payment. */
'use strict';
const crypto = require('crypto');

const PASS = {
  days: 365,            // one pass = one year (the plan: EUR 19.99 a year, stops by itself)
  buyWithinDays: 60,    // a circle can buy the next year once its pass ends within 60 days (or it has none)
  kinds: ['extra'],     // legacy and founder circles are free: nobody can pay for them by mistake
};
const DAY = 864e5;

const orderKey = (src, order) => crypto.createHash('sha256').update(`${src}:${order}`).digest('base64url').slice(0, 20);

/* Can this circle get a pass now? { ok, why } where why is one of:
   'gone' (no such circle), 'free' (legacy or founder circle), 'ahead' (pass runs longer than buyWithinDays) */
function buyable(c, now = Date.now()) {
  if (!c || !c.owner) return { ok: false, why: 'gone' };
  if (!PASS.kinds.includes(c.kind)) return { ok: false, why: 'free' };
  const until = Number(c.pass && c.pass.until) || 0;
  if (until - now > PASS.buyWithinDays * DAY) return { ok: false, why: 'ahead', until };
  return { ok: true, until };
}

/* db: { get(path) -> value|null, set(path, value), transaction(path, fn(current) -> next|undefined) -> { committed, value } }
   (firebase-admin in index.js, a plain object in the tests). */
// where an order's year goes, and how to tell that place still exists (a circle with an owner, a claimed player)
const place = rec => rec.pid ? { path: `adFree/${rec.pid}`, alive: `owners/${rec.pid}/uid`, who: { pid: rec.pid } }
  : { path: `circles/${rec.cid}/pass`, alive: `circles/${rec.cid}/owner`, who: { cid: rec.cid } };

async function grant(db, { src, order, cid, pid, by, now = Date.now() }) {
  if (!src || !order || !(cid || pid)) throw new Error('grant: src, order and cid (or pid) are needed');
  const okey = orderKey(src, order);
  // 1. bind the order to its circle or player (the first caller wins; a later caller with another target gets the first)
  const bound = await db.transaction(`passOrders/${okey}`, cur => cur || { ...(pid ? { pid } : { cid }), src, order: String(order), by: String(by || ''), t: now, state: 'granting' });
  const rec = bound.value, pl = place(rec);
  if (rec.state === 'refunded') return { okey, ...pl.who, state: 'refunded', until: rec.until || 0 };
  // the whole circle may be gone (everyone left): the order stays bound, there is nothing to extend
  // (checked first: a write under a deleted circle would bring back an empty circle)
  if (!(await db.get(pl.alive))) {
    if (rec.state !== 'orphan') await db.set(`passOrders/${okey}/state`, 'orphan');
    return { okey, ...pl.who, state: 'orphan', until: 0 };
  }
  // 2. a year on the circle (or the player), once per order
  const res = await db.transaction(pl.path, cur => {
    const p = cur || {};
    if (p.orders && p.orders[okey]) return p;          // already counted (keeps the same value: no change)
    const base = Math.max(now, Number(p.until) || 0);
    return { ...p, until: base + PASS.days * DAY, by: String(rec.by || '').slice(0, 40), src: rec.src, orders: { ...(p.orders || {}), [okey]: now } };
  });
  const until = Number(res.value && res.value.until) || 0;
  if (rec.state !== 'granted') { await db.set(`passOrders/${okey}/state`, 'granted'); await db.set(`passOrders/${okey}/until`, until); }
  return { okey, ...pl.who, state: 'granted', until };
}

/* A refund or chargeback: take the year back. Unknown orders (never granted) are ignored. */
async function revoke(db, { src, order, now = Date.now() }) {
  const okey = orderKey(src, order);
  const rec = await db.get(`passOrders/${okey}`);
  if (!rec) return { okey, state: 'unknown' };
  const pl = place(rec);
  if (rec.state === 'refunded') return { okey, ...pl.who, state: 'refunded' };
  if (!(await db.get(pl.alive))) { await db.set(`passOrders/${okey}/state`, 'refunded'); return { okey, ...pl.who, state: 'refunded', until: 0 }; }
  const res = await db.transaction(pl.path, cur => {
    if (!cur || !cur.orders || !(cur.orders[okey] > 0)) return cur;   // not counted (or already taken back)
    const until = Math.max(now, (Number(cur.until) || 0) - PASS.days * DAY);
    return { ...cur, until: until <= now ? now : until, orders: { ...cur.orders, [okey]: -now } };
  });
  await db.set(`passOrders/${okey}/state`, 'refunded');
  await db.set(`passOrders/${okey}/refundedAt`, now);
  return { okey, ...pl.who, state: 'refunded', until: Number(res.value && res.value.until) || 0 };
}

const findOrder = (db, src, order) => db.get(`passOrders/${orderKey(src, order)}`);

module.exports = { PASS, DAY, orderKey, buyable, grant, revoke, findOrder };
