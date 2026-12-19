/* Mollie (omajong.nl, for iPhone, iPad and computer): start a payment and read it back.
   The API key lives in Secret Manager (MOLLIE_API_KEY); a test key (test_...) makes test payments only.
   Mollie calls our webhook with only a payment id; we always read the payment back from Mollie, so a
   forged webhook call cannot give a pass. */
'use strict';

const API = 'https://api.mollie.com/v2';
const PRICE = { currency: 'EUR', value: '19.99' };   // incl. 21% btw; the website shows the same (config.json)
const SOLO_PRICE = { currency: 'EUR', value: '4.99' };   // the solo ad-free pass, a year (decided 15 Dec 2026)

async function call(key, method, path, body, fetchImpl = fetch) {
  const r = await fetchImpl(API + path, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Mollie ${method} ${path}: HTTP ${r.status} ${data && data.detail ? data.detail : ''}`.trim());
  return data;
}

/* { id, url } of a new payment for one year of pass on circle cid (or a lifetime pass: life 'big' | 'more', the same
   price, sold until player 250), or (pid) of the solo ad-free pass for one player. */
async function create(key, { ref, cid, pid, life, voucher, circleName, playerName, lang, site, webhook }, fetchImpl) {
  const en = lang === 'en';
  const back = `${site}${pid ? (en ? '/en/ad-free/done/' : '/reclamevrij/klaar/') : (en ? '/en/family-pass/done/' : '/familiepas/klaar/')}?ref=${encodeURIComponent(ref)}`;
  const p = await call(key, 'POST', '/payments', {
    amount: pid ? SOLO_PRICE : PRICE,
    description: pid ? (en ? 'Oma\'s Mahjong without ads, 1 year: ' : 'Oma\'s Mahjong zonder reclame, 1 jaar: ') + String(playerName || '').slice(0, 24)
      : voucher ? (life ? (en ? 'Oma\'s Mahjong Family Pass for life' : 'Oma\'s Mahjong Familiepas voor altijd') : (en ? 'Oma\'s Mahjong Family Pass, 1 year' : 'Oma\'s Mahjong Familiepas, 1 jaar'))
      : life ? (en ? 'Oma\'s Mahjong Family Pass for life: ' : 'Oma\'s Mahjong Familiepas voor altijd: ') + String(circleName || '').slice(0, 24)
      : (en ? 'Oma\'s Mahjong Family Pass, 1 year: ' : 'Oma\'s Mahjong Familiepas, 1 jaar: ') + String(circleName || '').slice(0, 24),
    redirectUrl: back,
    cancelUrl: back,
    webhookUrl: webhook,
    locale: en ? 'en_US' : 'nl_NL',
    metadata: pid ? { ref, pid } : voucher ? { ref, voucher: '1', ...(life ? { life } : {}) } : life ? { ref, cid, life } : { ref, cid },
  }, fetchImpl);
  return { id: p.id, url: p._links && p._links.checkout && p._links.checkout.href };
}

/* { id, state: 'paid'|'open'|'failed', refunded, cid, pid, ref, test } */
async function read(key, id, fetchImpl) {
  const p = await call(key, 'GET', `/payments/${encodeURIComponent(id)}`, null, fetchImpl);
  const cents = a => Math.round(Number(a && a.value || 0) * 100);
  const state = p.status === 'paid' ? 'paid' : ['open', 'pending', 'authorized'].includes(p.status) ? 'open' : 'failed';
  return {
    id: p.id, state,
    refunded: cents(p.amountRefunded) > 0 || cents(p.amountChargedBack) > 0,
    cid: (p.metadata && p.metadata.cid) || '', pid: (p.metadata && p.metadata.pid) || '', ref: (p.metadata && p.metadata.ref) || '',
    life: ['big', 'more'].includes(p.metadata && p.metadata.life) ? p.metadata.life : '',
    voucher: !!(p.metadata && p.metadata.voucher),
    test: p.mode === 'test',
  };
}

module.exports = { PRICE, SOLO_PRICE, create, read };
