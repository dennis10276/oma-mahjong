# The family door: from the website into the game (2.01)

Owner, 17 Dec 2026: "if i click family pass now and then play with your family it should be smarter then to just
open in the game. In the game the button should be more prominently on the top to make a own family and send the
circle to other people. Also the apk and web app on the home page should be done."

## What a link can say

| Link | Where it comes from | What the game does |
|---|---|---|
| `/play/?familie=nieuw` | "Speel met je familie" on the home page, the pass pages | No family of your own yet: the name of the new family, then the invite. Already an owner: that family, with Uitnodigen. |
| `/play/?familie=code` | "Code invullen" on the home page | The code box (invite code or pass code). |
| `/play/?familie=open` | "Naar het spel" after a pass was paid for a family | My families. |
| `/play/?kring=CODE` | the invite page, and "Naar het spel" after a pass was paid without a family | An invite code: join. A pass code: "Je Familiepas" (new family or one of yours). |

Android app: `omajong://family?do=nieuw|code|open`, `omajong://join?kring=CODE` and `omajong://play`
(MainActivity, AndroidManifest). A cold start loads the game with the same `?familie=` / `?kring=`; an open app gets
`window.familyDoor(what)` / `window.joinInvite(code)`.

Unknown words are dropped (`Circles.DOORS`, `MainActivity.familyDoor`). With families off the links do nothing.

## Order in the game (features/circles/screen.js)

`maybeOfferInvite()` is the one pump for a code or a door. It waits while something else is on screen (a level being
won, a pop-up, the "did you already play?" question of the move, `Move.freshDue()`), then:
Google sign-in when the switch asks for it, the player's name when there is none, then the door. A level in progress
is put away the way the back button does.

## Per device (website/assets/site.js, `gameLink`)

- **Android, Chrome family**: every game button is an `intent://` link with `package=nl.oma.mahjong` and
  `S.browser_fallback_url=<the same link on the web>`. The app opens when it is installed; otherwise the browser
  plays. Nobody is pushed to install first. Not inside another app's built-in browser (Facebook, Instagram, any
  WebView) and not in browsers we don't know: there the plain link is used.
  An APK from before 2.01 has no such filter: the browser plays, as before.
- **iPhone**: a home-screen app does not share anything with Safari. So in Safari the game keeps the link in the
  address and takes away the manifest, so "Zet op beginscherm" saves the address with the link, and a new player
  (level 5 or lower) coming for a family sees the home-screen steps first. The home-screen app acts on its link once
  (`S.linkSeen`), Safari once per tab. **This has not been seen on a real iPhone yet.** If iOS does not keep the
  address, the player ends where they did before: the code on screen and the steps to type it.
- **Computer**: plain links.
- Omajong.nl itself put on a home screen: its icon goes on to the game.

## The home screen button (renderHomeFamily)

Right under the coins, above the logo. Three states: no own family ("Speel met je familie" + places left, opens
Familie), alone in your family ("Nodig je familie uit", opens the invite), a family with others (its name and how many
play, opens the ranking; next to it Uitnodigen). Hidden in grandma mode and while families are off. On short screens
the greeting gives way.

## Installing, on the home page

`#install`: only the steps of this phone (`data-show`), a computer gets both and a QR code to omajong.nl. The buttons
at the top of the page lead there. With `playStoreUrl` filled in, Android shows Google Play instead of the download.

The Android app is at `omajong.nl/Omajong.apk`: build.js copies the repository's `OmasMahjong.apk` (config
`apkOnSite`). apk.yml builds that file after a release and then starts the Website workflow, so the site carries the
new one.

## Tests

- `tests/t_family_door.js`: the links in the game, waiting behind pop-ups, the Android bridge, iPhone, the home button.
- `tests/t_site_family.js`: builds the real website; links per device, website button to "Nieuwe familie", payment
  page to "Je Familiepas", the install block.
- `tools/phone_check.sh`: `omajong://family` and `omajong://play` on the emulators (CI).
