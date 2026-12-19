# Where things are in `www/js/`

No build step: the game loads classic scripts one after another, in the order of `FILES` in `www/index.html`.
All files share one global scope. Each moved file starts with a `// uses:` line naming the files it calls.
Files in the first group are read by Node tools or the dashboard by path, so they stay put.

## Stay in place
- `../tiles.js` tile pictures and themes (also loaded by the dashboard)
- `../layouts.js`, `../hard.js`, `../levels-hard.js`, `../levels-early.js` engine, hard levels, level data (Node tools read them)
- `rules.js` every tunable number (the dashboard loads it)
- `lang.js` every text, Dutch and English
- `board.js` playing a level: pile, tray, tapping, matching, the helpers Spieken and Steen terugleggen
- `specials.js` gold pair, joker, ice, lock and key
- `main.js` buttons, touch, start-up; always the last file

## core/
- `audio.js` sounds and music (loaded early, before the level data)
- `util.js` the `$` lookup, dates, small helpers, game messages, floating score, flash, bee
- `save.js` saved progress `S`, `save()`, `APP_VERSION`, stars, bonus, counters
- `auth.js` invisible sign-in (anonymous Firebase account per phone, claims `owners/<pid>`); keeps `DB_AUTH` fresh
- `fx.js` confetti, sparkles, flying emoji
- `update.js` self-update from the website
- `screens.js` home, levels, calendar, pop-ups, language, intro
- `telemetry.js` play log for the dashboard

## features/ (one folder per part; a part's screen is in its `screen.js`)
- `shop/catalog.js` coin prices, legacy unlock IDs and economy rules
- `shop/shop.js` wallet, one-time save migration, shop actions, and helper guardrails (both scripts load before `core/save.js`)
- `intro.js` the intro films that explain a mechanic (ice, lock, the pair in the tray)
- `lessons.js` played lessons: tiny levels the player plays herself with a pointing hand (`LESSONS`, `playLesson`); the first lesson of a new player (`start`, 2.02) and the alarm clock's three lessons
- `clock/clock.js` help with the alarm clock on the level: the start card, the sheet after a tap on the clock tile, the ring message with "show me where to begin" (`clockGuide`), the calm clock (`S.calm`)
- `win.js` the win screen and the rewards after it
- `loss/loss.js` a lost try gives something back (2.02): best try on a level (`S.best`, the mark on the bar), the kind loss pop-up, a way out to a sunny level or the daily puzzle after 3 losses (`S.exit`), the helper at the 5th loss (`S.lossGift`), wins in a row chip, praise with the name, the win sound step, the best time; rules in `LOSS_RULES`
- `tips/tips.js` the "Wist je dat?" tips on the home screen
- `looks/looks.js` backgrounds, themes, applying them; the emoji style of Settings (`applyEmoji`, `emoFont`)
- `shop/screen.js` the Winkel screen: header, four swipeable tabs, `shopPage(tab)` builds one tab page
- `looks/screen.js` Zonnebloem goal on home, the themes screen, the sunflower unlock pop-up
- `trophies/trophies.js` the trophies and when they are earned
- `trophies/screen.js` the prize cabinet: statistics and the trophy grid
- `settings/settings.js` the settings pop-up and wiping all progress
- `rewards/tasks.js` the three daily tasks and their chip
- `rewards/chest.js` the chest that the three tasks open
- `rewards/lucky.js` the lucky moment in a level
- `rewards/gift.js` the daily gift (`claimDailyGift`; the amount follows the streak)
- `rewards/grit.js` Grit, Lucky lookahead, Momentum and board-helper logic
- `rewards/streak.js` days in a row of the daily puzzle (`StreakCalc`: 2-day catch-up, milestones, the gift by streak day; `streak()`); also loads in Node
- `grandma/grandma.js` Super-omamodus: `careMode`, `part`, `help`, settings from the dashboard; the two routes (⛰️ steep `S.level`, 🌻 sunny `S.sun`): `sunState`, `topLevel`, `sunFirst`, moving grandma's levels to her sunny route, the nudge to the steep route
- `redo/redo.js` "redo from level n", set on the dashboard
- `restore/restore.js` take over an existing player on a new phone with a code from the dashboard
- `account/account.js` Google login on top of the invisible sign-in (Android: Credential Manager via GoogleLogin.java; browsers: a redirect to Google and back); `ACCOUNT` in rules.js says how much it is needed
- `welcome/welcome.js` the welcome card on the first home visit of the day (gift, hearts, passed you, last week, streak), at most one other start-up pop-up per app open (`otherPopup`), the streak on the daily button, the "Morgen" line; holds part C's texts
- `start/grow.js` the home screen that grows (2.02): which home buttons a new player has reached, the "Nieuw" badge until tapped (`homeGrow`, `GROW_RULES`, `S.seen`)
- `remind/remind.js` reminders the player asks for (2.02, Android app only): `Remind.plan` (pure, Node tests) plans at most one a day at the time she usually starts playing (`usualMin`), registers the phone for "someone passed you" push seintjes (`pushSync`, `push/<pid>`, server functions/lib/passed.js), 21:00-9:00 only for night owls (`usualUp`), 3 daily + 3 weekly then silence, the family week on Sunday 18:00; the question after a daily win, the Seintjes section in Settings, a tap on a reminder, the Play review box after a PERFECT level. Android side: `MainActivity` bridge `remind*`, `Reminders.java`, `RemindWorker.java`
- `move/move.js` the move to omasmahjong.nl (from GitHub Pages and from omajong.nl, `RULES.move.prev`) (`RULES.move`): "Oma's Mahjong verhuist" with a handover code on the old web address, taking the progress in on the new one, website links after the move

## features/family/
- `week.js` the week, my points, result of last week
- `ranking.js` ranking list and screen, rows, the family at a glance, the climb animation
- `race.js` (2.02) the week page as a race: the nearest goal with Speel and "Eén winst is genoeg", the zoomed track with the family, "+20 vandaag" (`dPts`), "▲ 1 plek", the Stijger (and its Monday prize), the family news line; `RaceCalc` is plain logic (also loads in Node)
- `lift.js` a grandma's (👵/👴) few extra family week points right after her wins, so she often ends just above the others (`GpLift` plain logic, also loads in Node; numbers in `LIFT_RULES`); only her family cards carry it, scores/ keeps her real points
- `card.js` (2.02 H) the card behind a tap on a ranking row or a track figure: pills, PERFECT with its reason, between you and them (Speel), this week / today / last week, "Alles van", heart, block/report/remove; my own card with goal, streak, dress-up
- `presence.js` who is online, uploading my score, my id
- `passed.js` "someone passed you"
- `profile.js` avatar frames, avatars (owned, earned `AVATAR_EARN`, Familiepas), asking for the name
- `hearts.js` hearts with a message between family members

## features/figure/
- `figure.js` the dressable figure as SVG (16 bases, skin, hair, clothes, hat, glasses, in-hand, shoes, pet, back), `encodeFig`/`decodeFig` for `scores/<pid>/fig` (also loads in Node)
- `news.js` earning a piece is a moment: the pop-up "Nieuw voor je poppetje!" after a win or on home (`showFigNews`, one catch-up pop-up for a player from before it, `S.figSeen`), the close piece on the win screen (`figNearHTML`), "Volgende voor jou" in the wardrobe (`figNext`); numbers in `FIG_NEWS`
- `wardrobe.js` the wardrobe on the shop's Avatars tab, earning pieces (steep/sunny levels, week wins, Familiepas), `figCode`, a player's figure card, the figures on the week podium

## features/circles/
- `circles.js` circles: private rankings of up to 8, invites, the first-500 counter, the free week (plain logic and every database write; also loaded by the dashboard and Node tests)
- `screen.js` circles on screen: circle buttons on the ranking, start/join/leave, invite links, a player's card (block, report), the terms, "delete my data" (off until `RULES.circles.on`)
- `pass.js` the Familiepas: Play Billing in the Android app (window.Android, PassBilling.java), the website (Mollie) in a browser; the server (source/functions) checks every payment and writes circles/<cid>/pass

## features/ads/
- `ads.js` who sees an ad and when: after 500 players, past level 85, one per 3 wins, never grandma, a Familiepas circle or a solo pass, a friend's month without ads (plain logic; Node tests load it)
- `web.js` Google's game ads in the browser (AdSense H5 games, Ad Placement API), answering like the app's bridge (off until `RULES.ads.web`)
- `screen.js` the choice at level 85 (ads, Familiepas, solo pass: Play in the app, the website elsewhere), the app's ad bridge (AdsBridge.java) or web.js, consent, the ad on the win screen's "next level" tap, the settings buttons (off until `RULES.ads.on`; the test app has them on)
