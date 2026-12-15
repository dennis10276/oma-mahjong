/* The confirmation e-mail after a website purchase. EU law (consumer rights directive, art. 8(7)) asks the
   seller to confirm the contract on a durable medium, including the buyer's consent to start right away and
   that the 14-day withdrawal right ends with it. Play sends its own receipt for Android purchases.

   Sent from support@omajong.nl through Brevo's free SMTP relay (chosen 15 Dec 2026: free, no subscription,
   a French company with EU data; Zoho's free plan has no SMTP). Settings SMTP_HOST / SMTP_PORT / SMTP_USER
   (the Brevo SMTP login) / SMTP_FROM, the SMTP key in the secret SMTP_PASSWORD. Without a user or key nothing
   is sent and the purchase still works (the website then shows the confirmation only). */
'use strict';

function text({ lang, circleName, until, paymentId, priceText, support }) {
  const d = new Date(until);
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

async function send({ host, port = 587, user, password, from, to, lang, circleName, until, paymentId, priceText, support }) {
  if (!host || !user || !password || !to) return false;
  const nodemailer = require('nodemailer');
  port = Number(port) || 587;
  const t = nodemailer.createTransport({ host, port, secure: port === 465, requireTLS: port !== 465, auth: { user, pass: password } });
  const m = text({ lang, circleName, until, paymentId, priceText, support });
  await t.sendMail({ from, to, replyTo: support, subject: m.subject, text: m.body });
  return true;
}

module.exports = { text, send };
