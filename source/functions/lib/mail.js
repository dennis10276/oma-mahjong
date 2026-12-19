/* The confirmation e-mail after a website purchase. EU law (consumer rights directive, art. 8(7)) asks the
   seller to confirm the contract on a durable medium, including the buyer's consent to start right away and
   that the 14-day withdrawal right ends with it. Play sends its own receipt for Android purchases.

   Sent from support@omajong.nl through Brevo's free SMTP relay (chosen 15 Dec 2026: free, no subscription,
   a French company with EU data; Zoho's free plan has no SMTP). Settings SMTP_HOST / SMTP_PORT / SMTP_USER
   (the Brevo SMTP login) / SMTP_FROM, the SMTP key in the secret SMTP_PASSWORD. Without a user or key nothing
   is sent and the purchase still works (the website then shows the confirmation only). */
'use strict';

/* life: '' (one year), 'big' (for life, room for 24) or 'more' (for life, plus 2 more families to start in the game) */
const LIFE = {
  en: { big: 'For life. Room for 24, and nobody in the family sees ads.', more: 'For life. Nobody in the family sees ads, and you can start 2 more families in the game that get the same (Family, New family).' },
  nl: { big: 'Voor altijd. Plek voor 24, en niemand in de familie krijgt reclame.', more: 'Voor altijd. Niemand in de familie krijgt reclame, en je kunt in het spel 2 families erbij maken die hetzelfde krijgen (Familie, Nieuwe familie).' },
};
// Oma's Mahjong uses the small business scheme (KOR, the owner 16 Dec 2026): no VAT is charged, so the mail must not say
// "incl. VAT". Same switch as the website's config kor; set KOR false the day Oma's Mahjong leaves the scheme.
const KOR = true;
const VAT = KOR ? { en: 'no VAT charged, small business scheme', nl: 'geen btw berekend, kleineondernemersregeling' }
  : { en: 'incl. VAT', nl: 'incl. btw' };
// the website's thank-you page for this order: it shows the pass and opens the game on it ("Naar het spel")
const SITE = 'https://omajong.nl';
function doneUrl(lang, ref) {
  return ref ? `${SITE}${lang === 'en' ? '/en/family-pass/done/' : '/familiepas/klaar/'}?ref=${encodeURIComponent(ref)}` : '';
}
const GAME_LINE = { en: url => `Open it in the game: ${url}`, nl: url => `Openen in het spel: ${url}` };
// bought without a family: the pass code and where it goes in the game
const CODE_LINE = {
  en: code => `Your pass code: ${code}\nIn the game: Family > Enter code. Put it on a new family or on one of your own.`,
  nl: code => `Je pascode: ${code}\nIn het spel: Familie > Code invullen. Zet hem op een nieuwe familie of op een eigen familie.`,
};
function text({ lang, kind, life, code, ref, circleName, playerName, until, paymentId, priceText, support }) {
  const m = textBody({ lang, kind, life, circleName, playerName, until, paymentId, priceText, support });
  const en = lang === 'en';
  let body = code ? m.body.replace(/^(Family|Familie): .*$/m, CODE_LINE[en ? 'en' : 'nl'](code)) : m.body;
  const url = kind === 'solo' ? '' : doneUrl(lang, ref);
  if (url) body = body.replace(/\n\nOma's Mahjong$/, `\n\n${GAME_LINE[en ? 'en' : 'nl'](url)}\n\nOma's Mahjong`);
  return { subject: m.subject, body };
}
function textBody({ lang, kind, life, circleName, playerName, until, paymentId, priceText, support }) {
  const d = new Date(until);
  if (kind === 'solo') return soloText({ lang, playerName, d, paymentId, priceText, support });
  if (life) {
    const en = lang === 'en';
    return en ? {
      subject: 'Your Oma\'s Mahjong Family Pass+, for life',
      body: `Thank you for buying the Oma's Mahjong Family Pass. You bought it before player 250, so it is yours for life.

Family: ${circleName}
${LIFE.en[life] || LIFE.en.big}
Price: ${priceText} (${VAT.en}), paid once. This is not a subscription; you are never charged again.
Payment: ${paymentId}

You agreed that the pass starts right away, and that you therefore lose the 14-day right of withdrawal.
If something does not work as promised, reply to this e-mail or write to ${support}.

Oma's Mahjong`,
    } : {
      subject: 'Je Oma\'s Mahjong Familiepas+, voor altijd',
      body: `Bedankt voor het kopen van de Oma's Mahjong Familiepas. Je kocht hem voor speler 250, dus hij is voor altijd.

Familie: ${circleName}
${LIFE.nl[life] || LIFE.nl.big}
Prijs: ${priceText} (${VAT.nl}), eenmalig. Dit is geen abonnement; er wordt nooit opnieuw afgeschreven.
Betaling: ${paymentId}

Je gaf toestemming om de pas meteen te laten beginnen, en je weet dat je daarmee het herroepingsrecht van 14 dagen verliest.
Werkt er iets niet zoals beloofd? Beantwoord deze e-mail of schrijf naar ${support}.

Oma's Mahjong`,
    };
  }
  if (lang === 'en') {
    return {
      subject: 'Your Oma\'s Mahjong Family Pass',
      body: `Thank you for buying the Oma's Mahjong Family Pass.

Family: ${circleName}
Valid until: ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })}
Price: ${priceText} (${VAT.en}), paid once. The pass is not a subscription and ends by itself.
Payment: ${paymentId}

You agreed that the pass starts right away, and that you therefore lose the 14-day right of withdrawal.
If something does not work as promised, reply to this e-mail or write to ${support}.

Oma's Mahjong`,
    };
  }
  return {
    subject: 'Je Oma\'s Mahjong Familiepas',
    body: `Bedankt voor het kopen van de Oma's Mahjong Familiepas.

Familie: ${circleName}
Geldig tot: ${d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })}
Prijs: ${priceText} (${VAT.nl}), eenmalig. De pas is geen abonnement en stopt vanzelf.
Betaling: ${paymentId}

Je gaf toestemming om de pas meteen te laten beginnen, en je weet dat je daarmee het herroepingsrecht van 14 dagen verliest.
Werkt er iets niet zoals beloofd? Beantwoord deze e-mail of schrijf naar ${support}.

Oma's Mahjong`,
  };
}

// the solo ad-free pass: the same confirmation, for one player
function soloText({ lang, playerName, d, paymentId, priceText, support }) {
  if (lang === 'en') {
    return {
      subject: 'Oma\'s Mahjong without ads',
      body: `Thank you for buying a year of Oma's Mahjong without ads.

Player: ${playerName}
Valid until: ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })}
Price: ${priceText} (${VAT.en}), paid once. This is not a subscription and ends by itself.
Payment: ${paymentId}

You agreed that it starts right away, and that you therefore lose the 14-day right of withdrawal.
If something does not work as promised, reply to this e-mail or write to ${support}.

Oma's Mahjong`,
    };
  }
  return {
    subject: 'Oma\'s Mahjong zonder reclame',
    body: `Bedankt voor het kopen van een jaar Oma's Mahjong zonder reclame.

Speler: ${playerName}
Geldig tot: ${d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })}
Prijs: ${priceText} (${VAT.nl}), eenmalig. Dit is geen abonnement en stopt vanzelf.
Betaling: ${paymentId}

Je gaf toestemming om meteen te beginnen, en je weet dat je daarmee het herroepingsrecht van 14 dagen verliest.
Werkt er iets niet zoals beloofd? Beantwoord deze e-mail of schrijf naar ${support}.

Oma's Mahjong`,
  };
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* The same confirmation as a designed mail in the website's colours (felt green, cream, gold). Plain tables and
   inline styles only: that is what every mail program shows the same way. The plain text stays in the mail too. */
function html({ lang, life, code, ref, circleName, until, paymentId, priceText, support, site = SITE }) {
  const en = lang === 'en';
  if (code) circleName = '';
  const d = life ? (en ? 'For life' : 'Voor altijd')
    : new Date(until).toLocaleDateString(en ? 'en-GB' : 'nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' });
  const T = en ? {
    pre: !circleName ? 'Your Family Pass code is ready.' : life ? `Your Family Pass for ${circleName} is yours for life.` : `Your Family Pass for ${circleName} runs until ${d}.`, title: 'Thank you!',
    intro: life ? (LIFE.en[life] || LIFE.en.big) : 'Your Family Pass is active. Everyone in the family sees their own ranking again.',
    circle: 'Family', valid: life ? 'Valid' : 'Valid until', price: 'Price', paid: `paid once, ${VAT.en}`, pay: 'Payment',
    once: life ? 'Bought before player 250, so it never ends. You are never charged again.' : 'Not a subscription: the pass stops by itself after a year. You are never charged again automatically.',
    consent: 'You agreed that the pass starts right away, and that you therefore lose the 14-day right of withdrawal.',
    help: 'Something not right? Just reply to this e-mail or write to', terms: 'Terms', privacy: 'Privacy', tp: '/en/terms/', pp: '/en/privacy/',
  } : {
    pre: !circleName ? 'Je Familiepas-code staat klaar.' : life ? `Je Familiepas voor ${circleName} is voor altijd.` : `Je Familiepas voor ${circleName} loopt tot ${d}.`, title: 'Bedankt!',
    intro: life ? (LIFE.nl[life] || LIFE.nl.big) : 'Je Familiepas staat aan. Iedereen in de familie ziet zijn eigen ranglijst weer.',
    circle: 'Familie', valid: life ? 'Geldig' : 'Geldig tot', price: 'Prijs', paid: `eenmalig, ${VAT.nl}`, pay: 'Betaling',
    once: life ? 'Gekocht voor speler 250, dus hij stopt nooit. Er wordt nooit opnieuw afgeschreven.' : 'Geen abonnement: de pas stopt na een jaar vanzelf. Er wordt nooit vanzelf opnieuw afgeschreven.',
    consent: 'Je gaf toestemming om de pas meteen te laten beginnen, en je weet dat je daarmee het herroepingsrecht van 14 dagen verliest.',
    help: 'Klopt er iets niet? Beantwoord gewoon deze e-mail of schrijf naar', terms: 'Voorwaarden', privacy: 'Privacy', tp: '/voorwaarden/', pp: '/privacy/',
  };
  const font = "font-family:Nunito,'Segoe UI',Roboto,Arial,sans-serif;";
  const row = (k, v) => `<tr><td style="${font}padding:10px 0;color:#6b5432;font-size:15px;border-bottom:1px solid #eadcb6;">${k}</td><td style="${font}padding:10px 0;color:#3b2a14;font-size:16px;font-weight:800;text-align:right;border-bottom:1px solid #eadcb6;">${v}</td></tr>`;
  return `<!DOCTYPE html><html lang="${en ? 'en' : 'nl'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(T.title)}</title></head>
<body style="margin:0;padding:0;background:#fff8e8;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(T.pre)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff8e8;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fffdf6;border-radius:20px;overflow:hidden;border:2px solid #eadcb6;">
  <tr><td align="center" style="background:#14795d;padding:26px 20px 22px;">
    <img src="${site}/img/icon.png" width="64" height="64" alt="Oma's Mahjong" style="display:block;border:0;border-radius:16px;">
    <div style="${font}color:#ffffff;font-size:22px;font-weight:900;margin-top:10px;letter-spacing:.3px;">Oma's Mahjong</div>
  </td></tr>
  <tr><td style="padding:28px 28px 8px;">
    <div style="${font}color:#3b2a14;font-size:26px;font-weight:900;">${esc(T.title)}</div>
    <p style="${font}color:#3b2a14;font-size:17px;line-height:1.5;margin:10px 0 18px;">${esc(T.intro)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${code ? row(en ? 'Pass code' : 'Pascode', `<span style="font-size:20px;letter-spacing:2px;">${esc(code)}</span>`) : row(esc(T.circle), esc(circleName))}${row(esc(T.valid), esc(d))}${row(esc(T.price), `${esc(priceText)} <span style="font-weight:700;color:#6b5432;font-size:14px;">${esc(T.paid)}</span>`)}${row(esc(T.pay), `<span style="font-weight:700;font-size:14px;">${esc(paymentId)}</span>`)}
    </table>
    ${code ? `<p style="${font}color:#3b2a14;font-size:16px;line-height:1.5;margin:16px 0 0;">${esc(en ? 'In the game: Family > Enter code. Put it on a new family or on one of your own.' : 'In het spel: Familie > Code invullen. Zet hem op een nieuwe familie of op een eigen familie.')}</p>` : ''}
    ${ref ? `<p style="margin:18px 0 0;"><a href="${esc(doneUrl(lang, ref))}" style="${font}display:inline-block;background:#f2c94c;color:#3b2a14;font-size:17px;font-weight:900;text-decoration:none;padding:12px 22px;border-radius:999px;">${esc(en ? 'Open in the game' : 'Openen in het spel')}</a></p>` : ''}
    <p style="${font}background:#fff1c7;border-radius:12px;color:#5a3a00;font-size:15px;line-height:1.5;margin:20px 0 0;padding:12px 14px;">${esc(T.once)}</p>
    <p style="${font}color:#6b5432;font-size:14px;line-height:1.5;margin:16px 0 0;">${esc(T.consent)}</p>
    <p style="${font}color:#3b2a14;font-size:15px;line-height:1.5;margin:16px 0 22px;">${esc(T.help)} <a href="mailto:${esc(support)}" style="color:#0f6b50;">${esc(support)}</a>.</p>
  </td></tr>
  <tr><td align="center" style="background:#f6eed8;padding:14px 20px;${font}color:#6b5432;font-size:13px;">
    Oma's Mahjong &middot; <a href="${site}${T.tp}" style="color:#6b5432;">${esc(T.terms)}</a> &middot; <a href="${site}${T.pp}" style="color:#6b5432;">${esc(T.privacy)}</a>
  </td></tr>
</table></td></tr></table></body></html>`;
}

async function send({ host, port = 587, user, password, from, to, lang, kind, life = '', code = '', ref = '', circleName, playerName, until, paymentId, priceText, support }) {
  if (!host || !user || !password || !to) return false;
  const nodemailer = require('nodemailer');
  port = Number(port) || 587;
  const t = nodemailer.createTransport({ host, port, secure: port === 465, requireTLS: port !== 465, auth: { user, pass: password } });
  const m = text({ lang, kind, life, code, ref, circleName, playerName, until, paymentId, priceText, support });
  // the designed mail is the Familiepas one; the solo pass goes as plain text
  const extra = kind === 'solo' ? {} : { html: html({ lang, life, code, ref, circleName, until, paymentId, priceText, support }) };
  await t.sendMail({ from, to, replyTo: support, subject: m.subject, text: m.body, ...extra });
  return true;
}

module.exports = { text, html, send };
