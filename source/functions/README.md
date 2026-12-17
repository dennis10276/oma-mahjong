# Omajong Cloud Functions (the Familiepas purchase check)

Design, accounts and switch-on order: `source/analysis/familiepas.md`.

- `npm ci && npm test`: the tests (no Google access needed). The GitHub workflow "Functions" runs them on every push.
- Deploy (needs Firebase Blaze): Actions > Functions > Run workflow > deploy = yes (keyless, service account
  `github-functions@oma-mahjong.iam.gserviceaccount.com`), or from a computer signed in with `firebase login`:
  `npx firebase-tools deploy --only functions --project oma-mahjong` in this folder.
- Secrets (Secret Manager; never in git, never in a chat): `firebase functions:secrets:set MOLLIE_API_KEY`,
  `firebase functions:secrets:set SMTP_PASSWORD`. Settings with defaults: `SITE`, `API_URL`, `SMTP_HOST`
  (empty = no confirmation e-mail). `SMTP_USER` defaults to the Brevo login; override it in a `.env.oma-mahjong` file here if it changes.
- `siteHit` is the website's visit counter (`lib/site.js`): no secrets, at most 2 instances, writes only `ops/site/`.
- Runs as `omajong-pass@oma-mahjong.iam.gserviceaccount.com` in europe-west1, at most 3 instances per function.
- Logs: Google Cloud console > Logging, or `firebase functions:log`. Test purchases say `test: true`.
