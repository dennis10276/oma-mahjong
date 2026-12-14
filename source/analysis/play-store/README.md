# Google Play launch: build, policy and open decisions (draft, 2026-12-14)

First version, made by Claude in the project thread "Make a Play-ready Android build". Nothing here is
released. Monetization (billing, ads) is decided elsewhere and is not in this draft. **[GUESS]** marks
anything not checked against a source or still Dennis's call.

## 1. What Play needs, and where we are

| Play requirement | Now (1.97) | This branch |
| --- | --- | --- |
| Android App Bundle (.aab) for new apps | APK only (hand-made build) | Gradle `bundleRelease` + workflow "AAB" (`tools/aab.yml`) |
| targetSdk 36 (new apps and updates since 31 Aug 2026) | 34 | 36 for both the bundle and the website APK |
| Privacy policy URL | none | `site/privacy.html` (draft, TODOs), published as `/oma-mahjong/privacy.html` by `release.py` |
| Store listing, graphics | none | `listing.md` (texts + asset list) |
| Data safety form | none | section 4 below |
| Upload key + Play App Signing | only the APK key | decision 2a below |

Sources: [target API requirement](https://support.google.com/googleplay/android-developer/answer/11926878),
[Android 16 behaviour changes](https://developer.android.com/about/versions/16/behavior-changes-16),
[testing requirement for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465).

## 2. The build (Gradle since 14 December)

`source/android/` is a Gradle project (AGP 9.5.3, Gradle 9.6.1 wrapper, compileSdk/targetSdk 36,
minSdk 24, package `nl.oma.mahjong`). The game (`source/www/`) is copied in as `assets/www` at build
time; the version still comes from `src/main/AndroidManifest.xml`, which `release.py` raises.
The old hand-made scripts (`build.sh`, `build_aab.sh`, `tools/build_apk.py`, `tools/android_sdk.sh`) are
gone. `release.py` builds and signs the website APK on Dennis's PC when the key is in
`android/keystore/` and Android Studio is installed (it finds Android Studio's JDK and SDK in their
default places, or uses JAVA_HOME / ANDROID_HOME), and checks the certificate. Otherwise, or when the
local build fails, GitHub builds it after the push as before.

- Workflow "APK" (main, after each release): `./gradlew assembleRelease`, signed with the existing app
  key from `OMA_KEYSTORE` / `OMA_KEYSTORE_PASSWORD` (alias `oma`), refused unless the certificate is the
  same as always, then put on the download page. Same as before, only built by Gradle.
- Workflow "AAB" (any branch touching `source/android/` or `source/www/`, or on demand): an unsigned APK
  as a check, then `./gradlew bundleRelease` signed with the Play upload key from
  `OMA_UPLOAD_KEYSTORE` / `OMA_UPLOAD_KEYSTORE_PASSWORD` (alias `upload`), or unsigned without them.
  The .aab is a run artifact for 30 days. It publishes nothing.
- Signing in Gradle comes only from environment variables (`OMA_SIGN_STORE`, `OMA_SIGN_ALIAS`,
  `OMA_SIGN_PASSWORD`), never from a file in git.
- Play Billing: one line in `build.gradle.kts` (`com.android.billingclient:billing`, version 8 or later)
  when the Familiepas is built. Not added yet: an unused billing library would add the BILLING
  permission and Play would ask about products.

Java changes needed for targetSdk 36 (in `MainActivity.java`, used by both APK and bundle; the website
APK now also targets 36):

- **Edge to edge**: from Android 15 the app draws under the status and navigation bars, and at
  targetSdk 36 that can no longer be switched off. The WebView now sits in a green frame padded by
  the system bars, camera cutout and keyboard (Android 15+ only; older phones unchanged).
- **Back gesture**: at targetSdk 36, Android 16 no longer calls `onBackPressed()`. Back now goes
  through `OnBackInvokedCallback` (Android 13+, `enableOnBackInvokedCallback="true"` in the manifest)
  and still asks the game first (`window.handleBack`). When the game has nothing to close, the app
  goes to the background (`moveTaskToBack`) instead of `super.onBackPressed()`. On Android 12+ that is
  what happened anyway; on Android 7-11 the app used to close and now stays in the background
  **[GUESS: nicer, the game keeps its state; check on a phone]**.
- **Tablets**: Android 16 ignores portrait-only on tablets at targetSdk 36, except for games.
  `android:appCategory="game"` is already in the manifest, so nothing changes.

Needs a check on a real phone before release: status bar and gesture bar look, the keyboard in the
heart message box, back on Android 13, 14, 15 and 16.

### 2a. Decision: which signing key Play uses **(Dennis)**

Play re-signs every app with an "app signing key". For a new app you choose it once:

- **Use the existing APK key (recommended)**: upload it with Google's PEPK tool in the Play Console
  ("Use existing app signing key from Java keystore"). Then the family's sideloaded installs can
  update straight from Play, keeping their progress. Make a separate upload key for the workflow.
- Let Google make a new key: simpler, but phones with the sideloaded app must uninstall it first
  (local progress is lost; the restore code from the dashboard brings it back).

The package name stays `nl.oma.mahjong` **[GUESS: still free on Play; the console says so on creating the app]**.

## 3. Blockers outside the build (Dennis's calls; none fixed here)

1. **Strangers in the family.** Today every player with a name is in one shared ranking, and hearts
   can carry free-text messages to any player. On Play, strangers join that list. Google's
   user-generated-content policy then asks for content rules, in-app reporting and blocking, and
   moderation **[GUESS on exactly what review will ask]**. Ways out: private family groups with a code
   (the "Family Circle" idea in hub `docs/monetization-prep.md`), or a Play build with only the preset
   messages and no shared ranking until then.
2. **Open database.** `scores/`, `plays/` (including messages) and `replays/` are readable by anyone with
   the address, and `scores/` can be overwritten by anyone. `replay-access.md` already says to move to
   a login "if people outside the family start playing". Also: the free Firebase plan turns the database
   off past 10 GB downloaded a month, which would stop the family's game too.
3. **Recordings in a public repo.** The nightly job archives every recorded try to the public `archive`
   branch of this repository. With public players that needs to be in the privacy policy (it is, as a
   TODO) or moved to the private hub (already planned in AGENTS.md).
4. **Deleting data.** Play asks apps where users "create an account" to offer deletion in the app and
   on the web. A player name plus player number probably counts **[GUESS]**. The privacy page offers
   deletion by e-mail; an in-app "delete my data" button would close it.
5. **Testers.** A personal developer account created after Nov 2023 must run a closed test with at least
   12 testers for 14 days in a row before it can publish to production. The family is a natural tester
   group. An organisation account skips this but needs a D-U-N-S number.
6. **Self-update.** The app downloads newer game files (JavaScript) from GitHub Pages. Google's policy
   allows code that runs in a WebView, so this should pass **[GUESS: reviewer judgement]**; but the Play
   version number will lag behind the game until each release also uploads a bundle.

## 4. Data safety form (draft answers)

| Question | Draft answer |
| --- | --- |
| Collects or shares user data? | Collects: yes. Shares with third parties: no (Firebase and GitHub are service providers) |
| Encrypted in transit? | Yes (HTTPS) |
| Users can ask for deletion? | Yes, by e-mail (privacy page) |
| Personal info: Name | Collected (player nickname), required for ranking, app functionality |
| Personal info: User IDs | Collected (random player number) **[GUESS: Google counts it here]** |
| App activity: App interactions | Collected (play log, recordings), app functionality + analytics |
| App activity: Other user-generated content / Messages: Other in-app messages | Collected (hearts with messages), app functionality |
| Device or other IDs | Not collected (no Android ID, no advertising ID) |
| Location, contacts, photos, financial info, health | Not collected |
| Ads | None (until the monetization thread decides) |
| Target audience | 18+ **[GUESS: keeps the app out of the Families policy; adults and families play it]** |
| Content rating (IARC questionnaire) | No violence etc.; "users can interact" = yes (messages) |
