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
  kinds: ['extra', 'founder', 'launch'],   // a free family (founder, or started in the free launch) can take the pass too (no ads; room for 24 only for life 'big'); the legacy family can't
  founders: 500,        // until this many players have their seat, every pass sold is for life (the owner, 16 Dec 2026)
  life: Date.UTC(9999, 0, 1),   // "until" of a lifetime pass
  lifeMore: 2,          // a lifetime pass used as "2 more families" gives two families the buyer starts later
  lifeRoom: 8,          // ... of 8 places each (the owner, 16 Dec: "one big family OR 2 more")
  freeDays: 365,        // a founder family has a normal Familiepas for its first year (owner, 17 Dec 2026; www circles.js freeEnd)
};
const DAY = 864e5;

const orderKey = (src, order) => crypto.createHash('sha256').update(`${src}:${order}`).digest('base64url').slice(0, 20);

/* Lifetime passes (sold while fewer than 500 players have their seat):
     big   the family itself: until = PASS.life, room for 24, no ads for anyone in it
     more  the family keeps its own size but gets no ads for life, and its owner may start 2 more families that get
           the same (lifeCredits/<owner>: { left, orders: { <okey>: 2 } }; passApi /life puts one on a family)
   circles/<cid>/pass then also holds life: 'big' | 'more' | 'credit' and, when the room stays small, room: 8. */
const isLife = c => Number(c && c.pass && c.pass.until) >= PASS.life;
const lifeOnSale = foundersCount => (Number(foundersCount) || 0) < PASS.founders;

/* Can this circle get a pass now? { ok, why } where why is one of:
   'gone' (no such circle), 'free' (the legacy family), 'ahead' (pass runs longer than buyWithinDays), 'life' (has one for life) */
function buyable(c, now = Date.now()) {
  if (!c || !c.owner) return { ok: false, why: 'gone' };
  if (!PASS.kinds.includes(c.kind)) return { ok: false, why: 'free' };
  if (isLife(c)) return { ok: false, why: 'life', until: PASS.life };
  const until = Number(c.pass && c.pass.until) || 0;
  if (until - now > PASS.buyWithinDays * DAY) return { ok: false, why: 'ahead', until };
  return { ok: true, until };
}

/* db: { get(path) -> value|null, set(path, value), transaction(path, fn(current) -> next|undefined) -> { committed, value } }
   (firebase-admin in index.js, a plain object in the tests). */
// where an order's year goes, and how to tell that place still exists (a circle with an owner, a claimed player)
const place = rec => rec.pid ? { path: `adFree/${rec.pid}`, alive: `owners/${rec.pid}/uid`, who: { pid: rec.pid } }
  : { path: `circles/${rec.cid}/pass`, alive: `circles/${rec.cid}/owner`, who: { cid: rec.cid } };

async function grant(db, { src, order, cid, pid, by, life, now = Date.now() }) {
  if (!src || !order || !(cid || pid)) throw new Error('grant: src, order and cid (or pid) are needed');
  const okey = orderKey(src, order);
  // 1. bind the order to its circle or player (the first caller wins; a later caller with another target gets the first)
  const bound = await db.transaction(`passOrders/${okey}`, cur => cur || { ...(pid ? { pid } : { cid }), ...(life && !pid ? { life } : {}),
    src, order: String(order), by: String(by || ''), t: now, state: 'granting' });
  const rec = bound.value, pl = place(rec);
  if (rec.state === 'refunded') return { okey, ...pl.who, state: 'refunded', until: rec.until || 0 };
  // the whole circle may be gone (everyone left): the order stays bound, there is nothing to extend
  // (checked first: a write under a deleted circle would bring back an empty circle)
  if (!(await db.get(pl.alive))) {
    if (rec.state !== 'orphan') await db.set(`passOrders/${okey}/state`, 'orphan');
    return { okey, ...pl.who, state: 'orphan', until: 0 };
  }
  // a founder family's free year: a bought year starts after it (the year is the circle's, from its start t)
  const freeEnd = rec.cid && (await db.get(`circles/${rec.cid}/kind`)) === 'founder'
    ? (Number(await db.get(`circles/${rec.cid}/t`)) || 0) + PASS.freeDays * DAY : 0;
  // 2. a year (or a life) on the circle (or the player), once per order
  const res = await db.transaction(pl.path, cur => {
    const p = cur || {};
    if (p.orders && p.orders[okey]) return p;          // already counted (keeps the same value: no change)
    const by = String(rec.by || '').slice(0, 40), orders = { ...(p.orders || {}), [okey]: now };
    if (rec.life === 'big' || rec.life === 'more') {
      // a lifetime pass; 'big' wins over 'more' (room for 24), and a running year is simply covered
      const life = rec.life === 'big' || p.life === 'big' ? 'big' : 'more';
      const { room, ...rest } = p;
      return { ...rest, until: PASS.life, life, by, src: rec.src, orders, ...(life === 'more' ? { room: PASS.lifeRoom } : {}) };
    }
    const base = Math.max(now, Number(p.until) || 0, freeEnd);
    return { ...p, until: base + PASS.days * DAY, by, src: rec.src, orders };
  });
  const until = Number(res.value && res.value.until) || 0;
  // 3. "2 more families": the owner's credits, once per order
  if (rec.life === 'more') {
    const owner = await db.get(`circles/${rec.cid}/owner`);
    if (owner) await db.transaction(`lifeCredits/${owner}`, cur => {
      const c = cur || { left: 0, orders: {} };
      if (c.orders && c.orders[okey] !== undefined) return c;
      return { ...c, left: (Number(c.left) || 0) + PASS.lifeMore, orders: { ...(c.orders || {}), [okey]: PASS.lifeMore } };
    });
  }
  if (rec.state !== 'granted') { await db.set(`passOrders/${okey}/state`, 'granted'); await db.set(`passOrders/${okey}/until`, until); }
  return { okey, ...pl.who, state: 'granted', until };
}

/* Bought on the website WITHOUT a family code (the owner, 16 Dec 2026: "you can also not be in a family yet"): the
   payment gives a pass code instead. passVouchers/<CODE> = { okey, life, t, cid? (once used) }, server-only.
   In the game the buyer types it under Family > Enter code and puts it on a family of their own (redeemVoucher). */
const VCHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', VLEN = 8;
const newVoucher = () => Array.from(crypto.randomBytes(VLEN), b => VCHARS[b % VCHARS.length]).join('');
async function issueVoucher(db, { src, order, life, by, now = Date.now() }) {
  const okey = orderKey(src, order);
  let code = '';
  for (let i = 0; i < 5 && !code; i++) {
    const c = newVoucher();
    if (await db.get(`invites/${c}`) || await db.get(`passVouchers/${c}`)) continue;
    code = c;
  }
  if (!code) throw new Error('issueVoucher: no free code');
  const bound = await db.transaction(`passOrders/${okey}`, cur => cur || { voucher: code, ...(life ? { life } : {}),
    src, order: String(order), by: String(by || ''), t: now, state: 'voucher' });
  const rec = bound.value;
  if (rec.state === 'refunded') return { okey, state: 'refunded' };
  if (!rec.voucher) return { okey, state: rec.state, cid: rec.cid };     // (this order was already bound to a family)
  if (!(await db.get(`passVouchers/${rec.voucher}`))) await db.set(`passVouchers/${rec.voucher}`, { okey, t: now, ...(rec.life ? { life: rec.life } : {}) });
  return { okey, state: 'voucher', code: rec.voucher, life: rec.life || '' };
}
/* { state: 'granted' | 'none' (no such code) | 'used' | 'void' (refunded) | 'not-yours' | 'gone' | <buyable why> } */
async function redeemVoucher(db, { code, pid, cid, now = Date.now() }) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, VLEN);
  const v = code.length === VLEN ? await db.get(`passVouchers/${code}`) : null;
  if (!v || !v.okey) return { state: 'none' };
  if (v.void) return { state: 'void' };
  if (v.cid && v.cid !== cid) return { state: 'used' };
  const c = await db.get(`circles/${cid}`);
  if (!c || !c.owner) return { state: 'gone' };
  if (c.owner !== pid) return { state: 'not-yours' };
  if (!v.cid) { const b = buyable(c, now); if (!b.ok) return { state: b.why }; }
  const took = await db.transaction(`passVouchers/${code}/cid`, cur => cur || cid);
  if (took.value !== cid) return { state: 'used' };
  const rec = await db.get(`passOrders/${v.okey}`);
  if (!rec) return { state: 'none' };
  if (!rec.cid) await db.transaction(`passOrders/${v.okey}`, cur => cur && !cur.cid ? { ...cur, cid, state: 'granting' } : cur);
  const g = await grant(db, { src: rec.src, order: rec.order, cid, life: rec.life, by: rec.by, now });
  return { ...g, life: rec.life || '' };
}

/* A refund or chargeback: take the year back. Unknown orders (never granted) are ignored. */
async function revoke(db, { src, order, now = Date.now() }) {
  const okey = orderKey(src, order);
  const rec = await db.get(`passOrders/${okey}`);
  if (!rec) return { okey, state: 'unknown' };
  if (rec.voucher && !rec.cid) {
    // a pass code nobody used yet: it stops working
    if (rec.state !== 'refunded') { await db.set(`passVouchers/${rec.voucher}/void`, now); await db.set(`passOrders/${okey}/state`, 'refunded'); await db.set(`passOrders/${okey}/refundedAt`, now); }
    return { okey, state: 'refunded', voucher: rec.voucher };
  }
  const pl = place(rec);
  if (rec.state === 'refunded') return { okey, ...pl.who, state: 'refunded' };
  if (!(await db.get(pl.alive))) { await db.set(`passOrders/${okey}/state`, 'refunded'); return { okey, ...pl.who, state: 'refunded', until: 0 }; }
  const res = await db.transaction(pl.path, cur => {
    if (!cur || !cur.orders || !(cur.orders[okey] > 0)) return cur;   // not counted (or already taken back)
    if (rec.life) {
      // a lifetime pass refunded: the family is back to what it was (yearly passes it had are not counted back)
      const { life, room, ...rest } = cur;
      return { ...rest, until: now, orders: { ...cur.orders, [okey]: -now } };
    }
    const until = Math.max(now, (Number(cur.until) || 0) - PASS.days * DAY);
    return { ...cur, until: until <= now ? now : until, orders: { ...cur.orders, [okey]: -now } };
  });
  // the unused "more families" credits of that order go too (a family already given one keeps it)
  if (rec.life === 'more') {
    const owner = await db.get(`circles/${rec.cid}/owner`);
    if (owner) await db.transaction(`lifeCredits/${owner}`, cur => {
      if (!cur || !cur.orders || !(cur.orders[okey] > 0)) return cur;
      return { ...cur, left: Math.max(0, (Number(cur.left) || 0) - cur.orders[okey]), orders: { ...cur.orders, [okey]: -now } };
    });
  }
  await db.set(`passOrders/${okey}/state`, 'refunded');
  await db.set(`passOrders/${okey}/refundedAt`, now);
  return { okey, ...pl.who, state: 'refunded', until: Number(res.value && res.value.until) || 0 };
}

const findOrder = (db, src, order) => db.get(`passOrders/${orderKey(src, order)}`);

/* "2 more families": the owner puts one of their credits on a family of their own (kind extra or launch, no lifetime pass yet).
   { state: 'granted' | 'none' (no credit left) | 'not-yours' | 'has-life' | 'gone' } */
async function useCredit(db, { pid, cid, now = Date.now() }) {
  const c = await db.get(`circles/${cid}`);
  if (!c || !c.owner) return { state: 'gone' };
  if (c.owner !== pid || !PASS.kinds.includes(c.kind)) return { state: 'not-yours' };   // (a founder family too: a tester's lifetime pass)
  if (isLife(c)) return { state: 'has-life' };
  // big: of the credits left, how many are a whole Familiepas+ "one big family" (room for 24): a tester's (owner,
  // 17 Dec 2026: "tesplayers should fill a spot but get a lifetime familypass+"; functions/tools/tester-life.js)
  let took = false, big = false;
  await db.transaction(`lifeCredits/${pid}`, cur => {
    if (!cur || !(Number(cur.left) > 0)) { took = false; return cur; }
    took = true; big = Number(cur.big) > 0;
    return { ...cur, left: Number(cur.left) - 1, ...(big ? { big: Number(cur.big) - 1 } : {}), used: { ...(cur.used || {}), [cid]: now } };
  });
  if (!took) return { state: 'none' };
  await db.transaction(`circles/${cid}/pass`, cur => {
    const { room, ...rest } = cur || {};
    return big ? { ...rest, until: PASS.life, life: 'big', by: String(pid).slice(0, 40), src: 'credit' }
      : { ...rest, until: PASS.life, life: 'credit', room: PASS.lifeRoom, by: String(pid).slice(0, 40), src: 'credit' };
  });
  return { state: 'granted', cid, until: PASS.life, ...(big ? { life: 'big' } : {}) };
}

module.exports = { PASS, DAY, orderKey, isLife, lifeOnSale, buyable, grant, revoke, findOrder, useCredit, issueVoucher, redeemVoucher };
