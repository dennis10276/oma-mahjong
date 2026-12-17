# The Familiepas: how it is built, and what the accounts need

Built 14 December 2026 on branch `claude/project-thread-ip0yzz` (main + the Gradle/Play branch + circles + the
website, merged). Nothing of it is live: it stays on the branch until the one combined release.

Plan it follows: the money model ("Making money with Omajong", 7 Dec) and its Play Store check (14 Dec).
EUR 19.99 for one year, paid once, stops by itself. It belongs to a circle: one person pays, all 8 have it, on
Android, iPhone and the computer. Only "extra" circles need it (not the legacy family circle, not a founder's free
circle), after their free week.

## How it works

```
Android app                          Cloud Functions (europe-west1)              Realtime Database
 PassBilling.java ── Google Play ──>  passApi /play  ── checks with Google ──>   circles/<cid>/pass = { until, ... }
   (Billing 8)        payment sheet     (signed-in player)  acknowledges          passOrders/<key> (ledger)
                                       playNotice  <── Play real-time notices (purchases, refunds)
                                       passSweep   (hourly: missed purchases, Play's voided list, old orders)
Browser (iPhone, computer)
 game ── opens ──> omajong.nl/familiepas/?c=<invite code>
                    form: code, e-mail, consent ──> passApi /checkout ──> Mollie payment page
                    Mollie ──> passApi /mollie (webhook) ──> reads the payment back from Mollie ──> ledger
                    back on familiepas/klaar/?ref=... ──> passApi /status
```

- **The phone never writes the pass.** Only the server (as admin) writes `circles/<cid>/pass`; the rules already
  refused phones that (circles thread), and `passOrders`, `passPending`, `passCheckout` are server-only too
  (the dashboard may read them for support).
- **One payment = one year, exactly once.** `functions/lib/ledger.js` binds each payment (Play order id or Mollie
  payment id, hashed) to one circle, then adds the year in a transaction that remembers the payment. The app and
  Google's notice both arriving, a retried webhook, a crash halfway: still one year. A second year adds on to the
  end of the first. A refund or chargeback takes the year back (and the order can never be counted again).
- **Buying again**: possible once the pass has 60 days or less to go (or none). Before that the game and the
  website say from which date.
- **Play product**: a subscription `familiepas` with one prepaid base plan `jaar` (1 year, never renews). Prepaid
  means a second purchase on the same Google account is a "top-up" with its own order id, so one grandparent can pay
  for two circles; each order goes to the circle chosen when paying. Prepaid subscriptions pay the subscription fee
  (10% + 5% billing fee in the EEA for the first USD 1M, Play service fees page, 14 Dec 2026); a one-time product
  would pay 20% + 5%. Play's own free trial stays off: the game has its own free week.
- **The circle travels inside the purchase** (Play's obfuscated profile id), so if the app is closed before it
  can hand the purchase over, the hourly sweep still gives the right circle its year. If no circle can be found,
  the purchase is left unacknowledged and Google refunds it by itself after 3 days.
- **Policy**: the Android app never mentions the website or another way to pay (Play payments policy). An app from
  before the pass ("Werk de app bij") gets no website link either. The website may mention Google Play.
  Grandma mode never shows the pass.
- **Price on Android** is Play's own text (follows the buyer's country). The website says EUR 19.99 incl. btw.
- **Website buyers** name the circle by its invite code (anyone in the circle can see it: Ranglijst, Kringen,
  Uitnodigen); the game opens the page with the code filled in. They tick the consent box (the 14-day withdrawal
  right ends when the pass starts) and give an e-mail address for the confirmation, which EU law asks for on a
  durable medium. The address is deleted once the confirmation is sent, and after 7 days at the latest.
- **Spending**: every function has at most 3 instances, and `billingCap` switches billing off when the budget
  is passed (Google's documented hard stop; a budget alone only e-mails).

## Files

| Part | Where |
| --- | --- |
| Server | `source/functions/` (`index.js`, `lib/ledger.js`, `lib/play.js`, `lib/mollie.js`, `lib/mail.js`), tests `npm test` there (19) |
| Android | `source/android/.../PassBilling.java`, bridge in `MainActivity.java`, `billing:8.3.0` in `build.gradle.kts` |
| Game | `source/www/js/features/circles/pass.js`, texts `pass*` in `lang.js`, `RULES.circles.pass/passApi/passUrl`; tests `tests/t_pass.js`, popup in `t_popups.js` |
| Rules | `source/firebase/rules_circles.js` -> `rules.json` (pass fields, server-only ledger nodes) |
| Website | `source/website/pages/*/pass.html` (form), `passDone.html` (thank-you page), `assets/site.js`, `config.json` `passApi`, `passOnSale` |
| Workflow | `source/tools/functions.yml` (tests on every push; deploy by hand) |

## What the owner does (in this order), and what Claude does after each

**Status 15 Dec 2026:** steps 1, 2 (service account by hand in Cloud Shell, deploy from Cloud Shell) and 5 are done. The functions are live but nothing is on sale; `MOLLIE_API_KEY` holds the placeholder `not-yet`. Billing: the account with the Google Cloud credit, budget "Omajong" EUR 25/month on oma-mahjong, credits not counted, topic `budget-alerts`. Left: 3 (Play), 4 (Mollie), 6.

Nothing here costs money until step 1; nothing is sold until step 6.

1. **Firebase Blaze with a hard stop** (Firebase console, Usage and billing). Pick Blaze, then in Google Cloud
   Billing make a budget of e.g. EUR 25 a month for project oma-mahjong with "Connect a Pub/Sub topic" =
   `budget-alerts`. Claude then deploys `billingCap` (below), which turns billing off past the budget.
   Firebase's own free amounts still apply on Blaze; at today's size the functions should cost nothing.
2. **One service account for the functions** (Google Cloud console, IAM, or Claude does it through the keyless
   GitHub deploy once it has the roles): `omajong-pass@oma-mahjong.iam.gserviceaccount.com` with
   *Firebase Realtime Database Admin* and *Project Billing Manager* (for billingCap). For deploying from GitHub
   without a key: a second account `github-functions@...` with *Cloud Functions Admin*, *Service Account User* on
   `omajong-pass`, *Secret Manager Admin*, *Cloud Scheduler Admin*, *Pub/Sub Admin*, *Artifact Registry
   Administrator*, *Cloud Build Editor*, *Firebase Admin*, allowed to be used by the `github` pool like
   `github-website`. (Or the owner runs `firebase deploy --only functions` once from the own PC.)
3. **Google Play Console** (after KvK, D-U-N-S and the organization account):
   - Monetization setup: a payments profile (Omajong, KvK, bank account). Without it nothing can be sold.
   - Products, Subscriptions, Create: product id `familiepas`, name "Familiepas". Base plan id `jaar`, type
     **Prepaid**, duration **1 year**, price **EUR 19.99** (let Play fill in other countries; the US stays out
     of the app's countries). No offers, no free trial. Activate it.
   - Settings, Developer account, API access: link project **oma-mahjong**, then Users and permissions: invite
     `omajong-pass@oma-mahjong.iam.gserviceaccount.com` with *View financial data* and *Manage orders and
     subscriptions*. In Google Cloud, enable the *Google Play Android Developer API*.
   - Monetization setup, Real-time developer notifications: topic `projects/oma-mahjong/topics/play-billing`
     (it exists once the functions are deployed; give `google-play-developer-notifications@system.gserviceaccount.com`
     the *Pub/Sub Publisher* role on it), notification content "Subscriptions, voided purchases and all one-time
     products". Press "Send test notification": the function log shows "Play test notice received".
   - Setup, License testing: add the testers' Google accounts. They can buy the pass without being charged
     (test purchases also show "test" in the function log). Do this before the closed test.
   - Note: Billing only works in a build that Play knows (uploaded to a test track) installed on a phone with
     the tester's account. The website APK cannot buy the pass until the app is on Play.
4. **Mollie** (after KvK): an account for Omajong (eenmanszaak), with KvK number, bank account, ID check and the
   website. Mollie checks that the site shows terms, contact details, prices and the refund/withdrawal rules
   (the website thread has these pages). Switch on iDEAL, Bancontact and cards. Give Claude nothing: put the key in
   yourself with `firebase functions:secrets:set MOLLIE_API_KEY` (first the `test_...` key; the `live_...` key once
   Mollie approves). No webhook setting is needed: each payment carries its own webhook address.
5. **Confirmation e-mail** (decided 15 Dec 2026: Brevo's free plan, no subscription; replaces the Zoho Mail Lite
   choice of the night before): a free Brevo account for Omajong (no card), add the sender support@omajong.nl and
   authenticate the domain omajong.nl (Brevo shows a few DNS records: a Brevo code, DKIM and DMARC; Claude can
   prepare them for TransIP). Brevo, SMTP & API: copy the SMTP login, make an SMTP key and put it in yourself with
   `firebase functions:secrets:set SMTP_PASSWORD`; Claude sets `SMTP_USER` to the login. Host
   smtp-relay.brevo.com:587 and sender "Omajong <support@omajong.nl>" are already set. Free: 300 mails a day.
6. **Switch on** (Claude, with the owner's OK, in the combined release): deploy the functions; `RULES.circles.pass =
   true` (with `RULES.circles.on`); website `passOnSale: true`; publish the new rules.json (with the circles rules);
   then the app on Play with Billing.

Claude can test steps 1-4 end to end with Play license testers and Mollie's test key before anything is sold.

## Open choices

- **Confirmation e-mail sender**: decided 15 Dec 2026, Brevo free (Zoho's free plan has no SMTP; the owner wanted no subscription).
- **Ad-free in the pass?** The website's pass page promises "no ads for everyone in that circle". Ads are not built
  yet; when they are, the ad code must honour that promise (or the page changes before launch).

## Known limits

- A buyer whose Google account already has a pass running for another circle can only add a year near its end
  (Play's top-up rule for prepaid plans; the exact window is `allowExtendAfterTime`). The game then says so and
  suggests that someone else in the circle buys it. To be checked with license testers.
- Play's own page for the buyer shows the end date of the whole prepaid subscription on their account (e.g. two
  years after buying for two circles), not per circle.
- Whether Play objects to an Android player seeing a pass that someone bought on the website is not covered by the
  policy text; the Play check advised asking Play support before launch.

## 2.01: selling on omajong.nl, lifetime before player 500 (the owner, 16 Dec 2026)

Decisions (project thread "Sell Familiepasses on the site"):
- Joining families stays free and unlimited. The first own family is free for life for players 1-500 (seat at level 10).
  A family started before level 10 becomes that free family when the seat comes (`Circles.freeOnSeat`, rule: the owner
  may turn their own `extra` into `founder` with a seat and no free family yet).
- One Familiepas, same price (EUR 19.99), on ANY family but the legacy one, including a free (founder) family:
  no ads for anyone in it (unchanged: ads.js `pass`), the family avatars. Room for 20 ONLY with a lifetime `big`
  (`CIRCLES.passCap`; rules allow joins up to 20 only while `pass/life === 'big'`). A yearly pass (after player 500)
  keeps the family at its own places (owner, 16 Dec 2026: "stay at 8"). When a pass ends nobody is removed.
- Until 500 players have their seat, every pass sold is FOR LIFE (`pass.until` = 1 Jan 9999, `ledger.PASS.life`).
  The website buyer chooses: `big` (room for 20) or `more` (the family keeps its room, `pass.room = 8`, and its owner
  gets 2 families to start later: `lifeCredits/<pid> = { left, orders, used }`; the game calls passApi `/life` when the
  owner starts a family, or from the family screen). A Play purchase before 500 is granted as `big` (Play shows a
  prepaid year; the ledger gives more, never less). Refund of a lifetime pass: the family's pass ends now and unused
  credits go; a family that already got a credit keeps it.
- One live switch for the sale: `sale/pass` (public read, admin write). The game (`passSale()` in circles/screen.js) and
  the website (site.js, when config `passOnSale` is true) both follow it. While it is off and the family launch runs,
  extra families stay free (`launch`); once it is on they follow the free week, then the pass.
- Android: `Android.installer()` (MainActivity) tells a Play install from the APK. Only a Play install sells through
  Play and never mentions the website; the APK (and an app without `installer()`, none was on Play) pays on the website.
- The "no ads" promise is gone (site home, help, old download page and privacy page, web app manifest, store listing
  draft). `adsOn: true` in the website config, so the privacy page describes the ads (off until 500 players).

Switch-on order: rules.json published -> functions deployed -> real MOLLIE_API_KEY in Secret Manager -> website live
with passOnSale true -> set `sale/pass` = true in the Firebase console (Realtime Database). Off again: delete it.
