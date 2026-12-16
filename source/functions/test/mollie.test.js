'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../lib/mollie');
const mail = require('../lib/mail');

test('a payment for one circle, with the way back to the website', async () => {
  let sent = null;
  const f = async (url, o) => { sent = { url, o, body: JSON.parse(o.body) }; return { ok: true, json: async () => ({ id: 'tr_1', _links: { checkout: { href: 'https://www.mollie.com/checkout/x' } } }) }; };
  const r = await M.create('test_k', { ref: 'R1', cid: 'c1', circleName: 'Bridgeclub', lang: 'nl', site: 'https://omajong.nl', webhook: 'https://omajong.nl/api/pass/mollie' }, f);
  assert.deepStrictEqual(r, { id: 'tr_1', url: 'https://www.mollie.com/checkout/x' });
  assert.strictEqual(sent.url, 'https://api.mollie.com/v2/payments');
  assert.strictEqual(sent.o.headers.Authorization, 'Bearer test_k');
  assert.deepStrictEqual(sent.body.amount, { currency: 'EUR', value: '19.99' });
  assert.strictEqual(sent.body.redirectUrl, 'https://omajong.nl/familiepas/klaar/?ref=R1');
  assert.deepStrictEqual(sent.body.metadata, { ref: 'R1', cid: 'c1' });
  assert.match(sent.body.description, /Familiepas.*Bridgeclub/);
  const en = await M.create('k', { ref: 'R2', cid: 'c1', circleName: 'X', lang: 'en', site: 'https://omajong.nl', webhook: 'w' }, f);
  assert.ok(en && sent.body.redirectUrl.startsWith('https://omajong.nl/en/family-pass/done/'));
});
test('reading a payment back: paid, open, failed, refunded', async () => {
  const pay = o => async () => ({ ok: true, json: async () => ({ id: 'tr_1', mode: 'test', status: 'paid', metadata: { cid: 'c1', ref: 'R' }, ...o }) });
  assert.strictEqual((await M.read('k', 'tr_1', pay())).state, 'paid');
  assert.strictEqual((await M.read('k', 'tr_1', pay({ status: 'open' }))).state, 'open');
  assert.strictEqual((await M.read('k', 'tr_1', pay({ status: 'expired' }))).state, 'failed');
  assert.strictEqual((await M.read('k', 'tr_1', pay({ amountRefunded: { value: '19.99', currency: 'EUR' } }))).refunded, true);
  assert.strictEqual((await M.read('k', 'tr_1', pay({ amountChargedBack: { value: '19.99', currency: 'EUR' } }))).refunded, true);
  assert.strictEqual((await M.read('k', 'tr_1', pay({ amountRefunded: { value: '0.00', currency: 'EUR' } }))).refunded, false);
  await assert.rejects(M.read('k', 'x', async () => ({ ok: false, status: 401, json: async () => ({ detail: 'bad key' }) })), /401/);
});
test('the confirmation e-mail names the consent and the lost withdrawal right', () => {
  const m = mail.text({ lang: 'nl', circleName: 'Bridgeclub', until: Date.UTC(2028, 4, 9), paymentId: 'tr_1', priceText: '€ 19,99', support: 'support@omajong.nl' });
  assert.match(m.body, /herroepingsrecht/);
  assert.match(m.body, /9 mei 2028/);
  assert.match(m.body, /geen abonnement/);
  const e = mail.text({ lang: 'en', circleName: 'B', until: Date.UTC(2028, 4, 9), paymentId: 'tr_1', priceText: '€19.99', support: 's' });
  assert.match(e.body, /right of withdrawal/);
});
test('no mail server set: nothing is sent', async () => {
  assert.strictEqual(await mail.send({ host: '', user: 'u', password: 'p', to: 'a@b.nl' }), false);
});
test('the solo ad-free pass on the website: EUR 4.99, for one player, its own way back', async () => {
  let sent = null;
  const f = async (url, o) => { sent = { url, o, body: JSON.parse(o.body) }; return { ok: true, json: async () => ({ id: 'tr_2', _links: { checkout: { href: 'https://www.mollie.com/checkout/y' } } }) }; };
  await M.create('k', { ref: 'R3', pid: 'p1', playerName: 'Ann', lang: 'nl', site: 'https://omajong.nl', webhook: 'w' }, f);
  assert.deepStrictEqual(sent.body.amount, { currency: 'EUR', value: '4.99' });
  assert.deepStrictEqual(sent.body.metadata, { ref: 'R3', pid: 'p1' });
  assert.strictEqual(sent.body.redirectUrl, 'https://omajong.nl/reclamevrij/klaar/?ref=R3');
  assert.match(sent.body.description, /zonder reclame.*Ann/);
  await M.create('k', { ref: 'R4', pid: 'p1', playerName: 'Ann', lang: 'en', site: 'https://omajong.nl', webhook: 'w' }, f);
  assert.ok(sent.body.redirectUrl.startsWith('https://omajong.nl/en/ad-free/done/'));
  const r = await M.read('k', 'tr_2', async () => ({ ok: true, json: async () => ({ id: 'tr_2', status: 'paid', metadata: { pid: 'p1', ref: 'R3' } }) }));
  assert.strictEqual(r.pid, 'p1');
  const m = mail.text({ lang: 'nl', kind: 'solo', playerName: 'Ann', until: Date.UTC(2028, 4, 9), paymentId: 'tr_2', priceText: '€ 4,99', support: 's' });
  assert.match(m.subject, /zonder reclame/);
  assert.match(m.body, /Speler: Ann/);
  assert.match(m.body, /herroepingsrecht/);
});
test('the designed mail: the details, escaped, in both languages', () => {
  const h = mail.html({ lang: 'nl', circleName: 'Oma & <Co>', until: Date.UTC(2028, 4, 9), paymentId: 'tr_1', priceText: '€ 19,99', support: 'support@omajong.nl' });
  assert.match(h, /Oma &amp; &lt;Co&gt;/);
  assert.doesNotMatch(h, /<Co>/);
  assert.match(h, /9 mei 2028/);
  assert.match(h, /herroepingsrecht/);
  assert.match(h, /https:\/\/omajong\.nl\/img\/icon\.png/);
  assert.match(mail.html({ lang: 'en', circleName: 'B', until: 0, paymentId: 'x', priceText: '€19.99', support: 's' }), /Thank you!/);
});
test('a lifetime pass (before player 500): the same price, its use in the metadata, and a mail that says so', async () => {
  let sent = null;
  const f = async (url, o) => { sent = { body: JSON.parse(o.body) }; return { ok: true, json: async () => ({ id: 'tr_9', _links: { checkout: { href: 'x' } } }) }; };
  await M.create('k', { ref: 'R9', cid: 'c1', life: 'more', circleName: 'Oma', lang: 'nl', site: 'https://omajong.nl', webhook: 'w' }, f);
  assert.deepStrictEqual(sent.body.amount, { currency: 'EUR', value: '19.99' });
  assert.deepStrictEqual(sent.body.metadata, { ref: 'R9', cid: 'c1', life: 'more' });
  assert.match(sent.body.description, /voor altijd/);
  const back = await M.read('k', 'tr_9', async () => ({ ok: true, json: async () => ({ id: 'tr_9', status: 'paid', metadata: { cid: 'c1', ref: 'R9', life: 'more' } }) }));
  assert.strictEqual(back.life, 'more');
  const m = mail.text({ lang: 'nl', life: 'more', circleName: 'Oma', until: Date.UTC(9999, 0, 1), paymentId: 'tr_9', priceText: '€ 19,99', support: 's' });
  assert.match(m.body, /voor altijd/);
  assert.match(m.body, /2 families erbij/);
  assert.match(m.body, /herroepingsrecht/);
  assert.doesNotMatch(mail.html({ lang: 'en', life: 'big', circleName: 'Oma', until: Date.UTC(9999, 0, 1), paymentId: 'tr_9', priceText: '€19.99', support: 's' }), /9999/);
});
