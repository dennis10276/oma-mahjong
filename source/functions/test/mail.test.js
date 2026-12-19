// The confirmation mail: KOR wording (no "incl. VAT") and the link back to the order's thank-you page.
const test = require('node:test');
const assert = require('node:assert');
const mail = require('../lib/mail.js');

const base = { until: Date.UTC(9999, 0, 1), paymentId: 'tr_test', priceText: '€ 19,99', support: 'support@omajong.nl' };

test('the mail never says the price includes VAT (small business scheme)', () => {
  for (const lang of ['nl', 'en']) for (const life of ['', 'big', 'more']) {
    const t = mail.text({ ...base, lang, kind: 'pass', life, circleName: 'Fam', ref: 'r1' });
    const h = mail.html({ ...base, lang, life, circleName: 'Fam', ref: 'r1' });
    assert.doesNotMatch(t.body + h, /incl\. (VAT|btw)/);
    assert.match(t.body, lang === 'en' ? /no VAT charged/ : /geen btw berekend/);
  }
  assert.doesNotMatch(mail.text({ ...base, lang: 'nl', kind: 'solo', playerName: 'P' }).body, /incl\. btw/);
});

test('a pass mail links to its own thank-you page, which opens the game on it', () => {
  const nl = mail.text({ ...base, lang: 'nl', kind: 'pass', life: 'more', code: 'ABCD2345', ref: 'r 1' });
  assert.match(nl.body, /Openen in het spel: https:\/\/omajong\.nl\/familiepas\/klaar\/\?ref=r%201\n\nOma's Mahjong$/);
  assert.match(nl.body, /Je pascode: ABCD2345/);
  const en = mail.html({ ...base, lang: 'en', life: 'big', code: 'ABCD2345', ref: 'r1' });
  assert.match(en, /href="https:\/\/omajong\.nl\/en\/family-pass\/done\/\?ref=r1"/);
  // without an order reference there is no link, and the solo pass mail has none
  assert.doesNotMatch(mail.text({ ...base, lang: 'nl', kind: 'pass', circleName: 'Fam' }).body, /klaar/);
  assert.doesNotMatch(mail.text({ ...base, lang: 'nl', kind: 'solo', playerName: 'P', ref: 'r1' }).body, /klaar/);
});
