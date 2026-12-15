# Ads after 500 players (built 14 December 2026, dormant)

Plan: the money plan of 7 December 2026 ("Making money with Oma's Mahjong"). Ads come only after the first 500
players have their place, only in the Android app, only past level 100, one for every three levels won, only after a
win and only when the player taps on. Never in grandma mode. A circle with a Familiepas plays without ads. A friend who
reaches level 85 gives both players a month without ads, starting at the first ad.

## Where the code is

| Part | File |
| --- | --- |
| Who sees an ad and when (plain logic, Node-testable) | `www/js/features/ads/ads.js` (`AdPlan`) |
| The phone side: consent, the win screen, gifts, settings button | `www/js/features/ads/screen.js` |
| The switch | `RULES.ads.on` in `www/js/rules.js` (false) |
| Android: AdMob (GMA Next-Gen SDK 1.7.0) + Google's consent question (UMP 4.0.0) | `android/src/main/java/nl/oma/mahjong/AdsBridge.java`, bridge methods in `MainActivity.java` |
| AdMob ids | `android/gradle.properties` (`omaAdmobAppId`, `omaAdmobInterstitial`); empty = Google's test ids |
| Database rule for the gift | `adGifts/<pid>/<other pid> = invite code`, in `firebase/rules_circles.js` (generated into `rules.json`) |
| Website: privacy text and app-ads.txt | `website/config.json` `adsOn`, `admobPublisherId`; `{{if:adsOn}}` blocks in `pages/*/privacy.html` |
| Tests | `tests/t_ads.js` (game), `tests/circles_rules_emulator.js` (the gift rule) |

## How it decides

`AdPlan.why()` gives the first reason there is no ad: `off` (switch), `web` (iPhone, browser, or an app without the
bridge), `grandma`, `counter` (founders/count < 500), `level` (level 100 not yet won), `pass` (a circle with a pass
whose `until` is in the future, any kind of circle), `free` (a gift month runs). Empty = ads apply.

- A win counts towards the next ad only while ads apply (`S.ads.wins`). The third such win makes an ad due.
- The win screen then says "First a short ad, then the next level", and the tap on "next level" shows it.
  Leaving through the menu or the ranking skips it; it stays due for the next "next level" tap. Nothing pops up.
- Never two ads within a minute (guess, not in the plan).
- An ad that isn't loaded in time is skipped, not waited for. It is loaded from the second win on.
- The first time ads apply, at the "next level" tap: a short note in the game's own words (how often, never during play,
  how to play without), then Google's consent question. Grandma mode never reaches this: the app is not even asked.
- Google's consent check runs again at each start for players who already had the note (Google asks for this; it
  only shows a question when one is due, e.g. after a year). Settings shows "Privacy choices for ads" where Google says
  it is required.
- Gift: a player who joined through an invite (`members/<me>/via`) and wins level 85 writes `adGifts/<inviter>/<me>`
  and `adGifts/<me>/<inviter>` in one PATCH. The rule checks the code is theirs, the invite is the other player's, and
  `scores/<me>/level > 85`. Each gift replaces one due ad with 30 days without ads (after any month still running).
  Several invited friends = several months, one after another.
- Ad content: `MAX_AD_CONTENT_RATING_PG` in the app; gambling, dating and the like blocked by category in AdMob.
- Telemetry: `ad_intro`, `ad_consent {can, st}`, `ad_shown {n}`, `ad_fail {at, code}`, `ad_gift`, `ad_gift_sent`.

## Choices made here (overrulable)

1. **Founders see ads too** once ads are on (the plan: "The promise is about circles, not ads. Otherwise the first 500
   never bring in anything"). The legacy family circle is no exception.
2. **Daily puzzles count as wins** towards the next ad, like levels.
3. **A pass on any circle you are in** makes you ad-free. Note: a founder circle cannot buy a pass today (`passOption`
   says "free"), so a founder who wants no ads needs an extra circle with a pass. Open question for the owner.
4. **Next-Gen SDK**, not the old `play-services-ads` (in maintenance mode since 2026; Google's preferred Android SDK).
5. **Interstitial only**, no rewarded or banner ads.
6. **iPhone and web: no ads** (the plan). A later option is Google's H5 games ads (AdSense), not built.

## Decided: in the launch release, switched off (15 December 2026)

The owner chose to ship the ad code in the launch release, switched off, so no app update is needed when the counter
reaches 500. Consequences:
- The Play forms at launch declare ads, the advertising ID and the ad SDK's data (project file `play-store/play-forms.md`).
- The privacy page describes the ads from launch (`adsOn: true`), saying they stay off until 500 players.
- The AdMob app id is built into the app (the consent SDK reads it from the manifest), so the AdMob app must exist
  before the launch build: AdMob lets you add an app before it is on Play and link it to the listing afterwards.
- The ad unit id can also come from the game (`RULES.ads.unit`), so a new or replaced unit needs no app update.

## Switching on (in this order)

1. Before the launch build, owner: AdMob account, the app (added as not yet on Play), the interstitial unit, the EU
   consent message, blocking controls (exact clicks in the AdMob steps doc kept in the project, outside this repository).
2. Ids into `android/gradle.properties` (and the unit into `RULES.ads.unit`); publisher id into `website/config.json`
   (`admobPublisherId`) -> app-ads.txt.
3. Launch release with this code; the Play forms declare ads from the start.
4. After the Play listing is public, owner: link the AdMob app to it; AdMob reviews it ("app readiness", 2-3 days).
5. Firebase rules published (the `adGifts` node), with the other launch rules.
6. `RULES.ads.on = true` in a game release (the game updates itself; no app update). From then the counter decides:
   no ads until founders/count reaches 500. Turning it off again stops ads the same way.

Until step 6 nothing changes for players: the app never starts the ad SDK or asks about consent.
