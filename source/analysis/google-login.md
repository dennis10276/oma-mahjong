# Google login (December 2026)

Request (14 Dec 2026): at launch players log in with Google; the iPhone version stays a web app where the player's
name is the account. Built on top of the database lock's invisible sign-in (`analysis/database-lock.md`).

## What it does

- Google is **linked** to the anonymous Firebase account the phone already has (`Auth.google` in `www/js/core/auth.js`,
  REST `accounts:signInWithIdp` with the anonymous `idToken`). The uid stays the same, so `owners/<pid>`, `pidOf/<uid>`
  and every record keep working. **No database rule changes.**
- On another phone (or after the app was removed) the same Google account signs in to that same uid; `pidOf/<uid>` says
  which player it is, and after a "Ja, terugzetten" the save is rebuilt from `scores/` and `plays/` exactly like a restore
  code (`buildRestoredSave`). "Nee" keeps the phone's own player and links nothing.
- A Google account that has a Firebase account but no player (for example the dashboard's admin account) is refused
  with "kies een ander account", so the game never runs with admin rights.
- The e-mail address stays in Firebase Authentication only. It is never written to the database or the play log.
- "Mijn gegevens wissen" also deletes the Firebase account itself (`Auth.deleteAccount`, REST `accounts:delete`), and
  with it the Google link and the e-mail address.

## Where the Google token comes from

- **Android app**: Google blocks its login page inside a WebView, so `GoogleLogin.java` asks Android's Credential
  Manager (androidx.credentials 1.6.0, googleid 1.2.1) for a Google ID token and passes it to the game
  (`window.Android.googleSignIn(clientId, mode)` -> `window.googleEvent(json)`). Mode `offer` = the one-tap bottom sheet,
  `button` = the full "Sign in with Google" screen.
- **Browser (iPhone, web)**: a full-page trip to Google and back (OpenID Connect `response_type=id_token`, with `state`
  and `nonce` checked in the game), no popup and no Firebase SDK. The token is taken out of the address at once.
  To test on a real iPhone home-screen app: Google's page opens inside the app window and returns to the game.

## How much it is needed (`ACCOUNT` in `www/js/rules.js`)

- `need: 'optional'` (default): the Android app offers Google once on the home screen from level 3 (also to today's
  players after the update); Settings has "Voortgang bewaren met Google"; a new player's name screen has
  "Doorgaan met Google".
- `need: 'circles'`: in the Android app, the circles screen and joining with an invite code ask for Google first.
- `need: 'play'`: in the Android app no level before Google; after a failed try "Spelen zonder Google" appears, so a
  phone without Google services never gets stuck.
- The iPhone/web version never requires Google (`web: true` only offers it).
- Recommendation: optional. iPhone stays name-only, so a gate only binds Android; free circles already cost a level-10
  win per player; and a sign-in problem must never lock an older player out.
- Everything is off while `GOOGLE_CLIENT_ID` is `''`.

## Setup in the Google consoles (the owner)

1. **Google Cloud console, project oma-mahjong -> Google Auth Platform -> Branding.** App name `Omajong`. The "user
   support e-mail" is shown to players who tap the app name on Google's sign-in screen, and Google only offers addresses
   of Google accounts or groups you manage. So do NOT pick a personal Gmail: make a Google account on
   `support@omajong.nl` ("use my current e-mail address" when creating it), add it to the project, and choose it.
   App home page `https://omajong.nl/`, privacy policy `https://omajong.nl/privacy/`, terms
   `https://omajong.nl/voorwaarden/`; authorized domain `omajong.nl`. No logo (a logo starts Google's brand review).
2. **Audience**: set the publishing status to **In production**. In "Testing" only listed test users can log in. The
   scopes are only `openid` and `email` (non-sensitive), so Google needs no app review for them.
3. **Firebase console -> Authentication -> Sign-in method -> Google -> Web SDK configuration**: copy the "Web client ID"
   (`....apps.googleusercontent.com`). It is public, like the Web API key, and goes into `GOOGLE_CLIENT_ID`.
4. **Google Cloud console -> Clients -> that Web client -> Authorized redirect URIs**: add
   `https://dennis10276.github.io/oma-mahjong/play/` now, and the game's omajong.nl address before the move.
5. **Firebase console -> Project settings -> the Android app `nl.oma.mahjong`** (add it if it is not there): add the
   SHA-1 fingerprints. Website APK key: `71:AD:7F:DE:11:CE:B1:F7:69:FB:F9:58:F4:E7:CD:EE:F5:C2:8A:C5`. Play app signing key:
   from Play Console -> Test and release -> App integrity, once the app exists there. Firebase makes the Android OAuth
   clients from these. (The CI phone-test APK, `nl.oma.mahjong.test`, is signed with a throwaway debug key: Google login
   does not work in it.)
6. Privacy page and Play Data safety: "Email address" (account management, not shared, deletable in the app).

## Tests

`tests/t_account.js` (fake Google tokens in the fake Firebase Auth of `tests/lib.js`): linking keeps uid and player,
the same Google account on a new phone switches only after a yes, "nee" changes nothing, cancel, the circles gate,
the browser return (wrong `state` never reaches Firebase), deleting the account, and fully off without a client id.
The Android part compiles in the "AAB" workflow on push; it has not run on a phone yet.
