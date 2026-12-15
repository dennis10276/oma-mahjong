/* The confirmation e-mail after a website purchase. EU law (consumer rights directive, art. 8(7)) asks the
   seller to confirm the contract on a durable medium, including the buyer's consent to start right away and
   that the 14-day withdrawal right ends with it. Play sends its own receipt for Android purchases.

   Sent over SMTP as support@omajong.nl. Zoho's free plan has no SMTP, so this needs either Zoho Mail Lite or
   another sender (settings SMTP_HOST / SMTP_USER, password in the secret SMTP_PASSWORD). Without a host
   set, nothing is sent and the purchase still works (the website then shows the confirmation only). */
'use strict';

function text({ lang, kind, circleName, playerName, until, paymentId, priceText, support }) {
  const d = new Date(until);
  if (kind === 'solo') return soloText({ lang, playerName, d, paymentId, priceText, support });
  if (lang === 'en') {
    return {
      subject: 'Your Omajong Family Pass',
      body: `Thank you for buying the Omajong Family Pass.

Circle: ${circleName}
Valid until: ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })}
Price: ${priceText} (incl. VAT), paid once. The pass is not a subscription and ends by itself.
Payment: ${paymentId}

You agreed that the pass starts right away, and that you therefore lose the 14-day right of withdrawal.
If something does not work as promised, reply to this e-mail or write to ${support}.

Omajong`,
    };
  }
  return {
    subject: 'Je Omajong Familiepas',
    body: `Bedankt voor het kopen van de Omajong Familiepas.

Kring: ${circleName}
Geldig tot: ${d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })}
Prijs: ${priceText} (incl. btw), eenmalig. De pas is geen abonnement en stopt vanzelf.
Betaling: ${paymentId}

Je gaf toestemming om de pas meteen te laten beginnen, en je weet dat je daarmee het herroepingsrecht van 14 dagen verliest.
Werkt er iets niet zoals beloofd? Beantwoord deze e-mail of schrijf naar ${support}.

Omajong`,
  };
}

// the solo ad-free pass: the same confirmation, for one player
function soloText({ lang, playerName, d, paymentId, priceText, support }) {
  if (lang === 'en') {
    return {
      subject: 'Omajong without ads',
      body: `Thank you for buying a year of Omajong without ads.

Player: ${playerName}
Valid until: ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })}
Price: ${priceText} (incl. VAT), paid once. This is not a subscription and ends by itself.
Payment: ${paymentId}

You agreed that it starts right away, and that you therefore lose the 14-day right of withdrawal.
If something does not work as promised, reply to this e-mail or write to ${support}.

Omajong`,
    };
  }
  return {
    subject: 'Omajong zonder reclame',
    body: `Bedankt voor het kopen van een jaar Omajong zonder reclame.

Speler: ${playerName}
Geldig tot: ${d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' })}
Prijs: ${priceText} (incl. btw), eenmalig. Dit is geen abonnement en stopt vanzelf.
Betaling: ${paymentId}

Je gaf toestemming om meteen te beginnen, en je weet dat je daarmee het herroepingsrecht van 14 dagen verliest.
Werkt er iets niet zoals beloofd? Beantwoord deze e-mail of schrijf naar ${support}.

Omajong`,
  };
}

async function send({ host, user, password, from, to, lang, kind, circleName, playerName, until, paymentId, priceText, support }) {
  if (!host || !user || !password || !to) return false;
  const nodemailer = require('nodemailer');
  const t = nodemailer.createTransport({ host, port: 465, secure: true, auth: { user, pass: password } });
  const m = text({ lang, kind, circleName, playerName, until, paymentId, priceText, support });
  await t.sendMail({ from, to, replyTo: support, subject: m.subject, text: m.body });
  return true;
}

module.exports = { text, send };
