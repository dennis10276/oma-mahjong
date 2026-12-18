# Avatars and "poppetjes" to show off: design (15 Dec 2026)

A player asked for things to buy, such as avatars or little figures, to show how cool you are. This is a design only. Nothing is built yet.

Mockups: `overzicht.png` (all six), `1.png` to `6.png`, source `mock.html`. The figure in the mockups is a quick sketch to show the idea. The real drawings would be redone properly.

## What the game already has

Checked in `oma-mahjong` main (1.99):

- **Avatar**: 12 free emoji (👵 👴 😊 🌻 🐱 🐶 🌷 ⭐ 🦋 🍀 🎩 🚀), picked in the profile (`features/family/profile.js`). Nothing to earn or buy. This is the gap the player feels: everyone can have the same face.
- **Frames** around the avatar: 7 earned with prizes (bronze, silver, gold, sunflower, hearts, rainbow, crown) and 4 bought with coins (75 to 110). Earned ones can also be bought at 5x (300 to 500). The crown is earn-only (win a week).
- **Nicknames** ("titles", 55 to 85 coins), shown under your name in the ranking.
- **Gifts**: the shop already has a 🎁 button to give an item to a family member, paid with your own coins.
- **Where your face shows**: ranking rows (38 px circle), the circle member card, the week podium pop-up, the family box on the win screen, the "who solved the daily" faces, and the profile.
- **Coins** come only from playing. An active player earns roughly 250 to 400 a week (wins, daily, week cups, daily gift). Undo costs 600.

So the base for "show off" is there (frames, crown, titles). What's missing is a face that is yours, rare, and big enough to be seen.

## Two routes for the "what"

### Route A: avatar collection (mockups 1 and 2)
More avatars in a new shop tab, in three kinds: bought with coins, earned only, and Familiepas only.

- Good: small build (about a day with tests). Uses the existing `avatar` field (max 8 characters, emoji fit), so no database rule change and old app versions show it fine. Same shop, same gift button.
- Weak: emoji look the same as everywhere else and differ per phone (Samsung vs iPhone). A unicorn is not really "yours". Status comes mostly from the tags and frames, not the face.

### Route B: Oma's wardrobe, a dressable figure (mockups 3 to 6)
Your own figure (oma, opa or grandchild) that you dress: hat, glasses, something in hand, clothes, a pet. Each piece is bought with coins or earned.

- Good: a real brand asset nobody else has. Hundreds of combinations from 25 to 30 pieces, so everyone looks different. The full figure makes the member card, the Sunday podium and the gift moment funny and worth showing. The grandma joke works best here: oma in sunglasses holding the trophy, the grandchild in a party hat oma put on him. It also fits grandma mode, which already uses big, clear visuals.
- Weak: bigger build (about 4 to 6 days, mostly drawing and polishing the art). Needs a new field `fig` in the scores and circle cards, so a rules update that you paste, like before. Old app versions keep showing the emoji, which stays as the fallback. In the 38 px ranking circle only the head shows, so the "wow" is on the card and podium, not in the list.

### Recommendation: A first, then B
Build A for the next combined release: quick, no rule change, and it answers the player right away. Then build B as the follow-up once you have approved the drawings. A's emoji don't go to waste: they stay the fallback for old versions and the choice for people who don't want a figure.

If you only want one, pick B. It is the one that makes Omajong different.

## How you get them: earning vs buying

| Kind | How | Examples | Why |
|---|---|---|---|
| Everyday | Coins, 60 to 150 | Dino, Unicorn, Wool hat, Baker's hat | A few days of playing. Gives coins something fun to spend on. |
| Rare | Coins, 300 to 450 | Dragon, Golden glasses | One to two weeks of saving. Visible effort. |
| Earned only | Never for sale | Level 300 glasses, Silent champion (3 week wins), Sweetheart (100 hearts given), Crown (week winner) | This is the real show-off. In this game the flex is "oma beat you", and only earned items prove that. |
| Familiepas | Included with the pass | Family jumper (the whole circle gets it), Peacock, seasonal hat in December | Adds value to the pass without a new product. The family jumper is shared, so the payer makes the whole circle look good. |

Prices are shown plainly. **No surprise boxes or random packs**, not even for coins. The EU is working on rules for loot boxes and in-game currencies (the Digital Fairness Act proposal), and PEGI now rates games with loot boxes 16+ or higher. Staying with plain prices keeps us out of that completely.

### Should avatars be sold for real money?
Possible, but I recommend **not now**:

- It breaks the spirit of your model. Coins are never sold, so status in the game is never bought. Selling avatars for euros brings that back through a side door.
- It would be a new Play product (Play Billing one-time purchase, higher Play fee than the pass subscription), plus a website payment for iPhone, plus more bookkeeping. That's a lot for small amounts before 500 players.
- The Familiepas perks already give payers something to show without making it pay-to-flex.

Revisit after 500 players, for example a one-off "Supporter" figure for people who want to tip. That would fit Play rules as a one-time product.

## Where they show (all existing places, plus two upgrades)

1. **Ranking row**: avatar or the figure's head in the frame you chose, with a small tag for earned or Familiepas items (mockup 1).
2. **Member card**: tap someone in the circle and see their full figure plus a **showcase** of 3 things they're proud of (week wins, rare item, best cup). This is the main show-off spot (mockup 4).
3. **Week podium on Sunday**: the top 3 figures on a podium. The winner gets the crown and a dry one-liner (mockup 5).
4. **Win screen family box**, the daily faces and the profile: same face, nothing new.
5. **Gift**: the existing 🎁 button also works for wardrobe pieces. Oma dresses up the grandchild with her own coins (mockup 6).

## Tone with a grain of salt

Short dry lines, grandma always slightly ahead:

- "Oma wins. Again. The rest of the Sunday club does the dishes."
- Button after losing: "Next week I'll get her."
- Gift note: "Grandma dressed you up. You can take it off, but grandma will see."
- Member card quote: "I only play for the fun of it." Grandma Joke, 4x week winner.
- Item names: Curlers, Sun hat with sunflower, Baker's hat, Coffee break cup, Knitting, the Level 300 sunglasses.

I left out jokes about age or walkers: it's the family who struggles, not grandma.

## Technical notes (for when you say go)

- **A**: add an `avatar` list to the shop catalog with price / earnOnly / pass flags, an owned list like frames, and a new shop tab. The profile picker shows locked ones with how to get them. Field and rules stay as they are.
- **B**: figure drawn as SVG layers in the app (no image downloads, works offline). Saved as a short code such as `o2.h5.g1.p3.c4.d2` in a new `fig` field (max 24) next to `avatar` in `scores/`, the circle cards and the `test/` copies. That needs a rules update you paste. Old versions ignore it and show the emoji.
- Earned items are checked on the phone, like frames today. Someone who tampers could fake one. That's acceptable in a family game; level-based items can be cross-checked against the level that's already public in the score.
- Goes into the next combined release, on a branch, no PR. You decide when.

## Decisions for you

1. **Route**: A then B (my pick), only B, or only A.
2. **Money**: coins + earned + Familiepas perks, no euro sales for now (my pick). Or also sell figures for euros.
3. **Names and jokes**: anything in the tone list you don't like, or want added.

## Built (route A, 15 Dec 2026)

Signed off by the owner ("All the rest is great design and signed off"; money: coins, earned rewards and Familiepas perks only).
Changes from the mockups after the owner's review ("make it like the rest of the app ... not too busy"): no purple anywhere.
Earned and Familiepas avatars use the app's existing gold "Alleen via" pill in the shop. In the ranking an earned avatar shows
its name as `🏆 <name>` in the normal quiet sub line, only when the player has no nickname (one label per row at most);
bought, free and Familiepas avatars show nothing extra. The buy popup's Cadeau button gives an avatar (no 🎁 on the small cards).

## Built (route B, the dressable figure, 16 Dec 2026)

The owner approved the figure art (v2: 12 bases, skin and hair as separate choices) with three changes: shoes, a fur coat
("pimpjas"), and the crown later than the trophy (trophy at 1 week won, crown at 3). "Rest is okay and this can go in 2.01".

- Code: `www/js/features/figure/figure.js` (art + code), `figure/wardrobe.js` (wardrobe, earning, card, podium).
- Ladder: coins (plain outfits, beanie, chef's hat, cookie, tea, phone, cat, dog, slippers, sneakers, boots);
  steep route past 50 heart glasses, 100 sunglasses, 150 headphones, 175 gold shoes, 200 leather jacket, 250 microphone,
  300 gold suit, 325 fur coat; sunny route past 25 straw hat, 50 star glasses, 75 flower, 100 party hat, 125 clogs,
  150 knitting; week wins 1 trophy, 3 crown; Familiepas flower crown and chick.
- Shows: the shop's Avatars tab (wardrobe first, "Gebruik als mijn plaatje"), the head in every avatar ring, the figure card
  on a tap in the family ranking, the week podium.
- Needs the new rules.json published (field `fig` under `scores/` and circle cards).

## More variety and route themes (17 Dec 2026, branch claude/project-thread-xdb86a; waits for the owner's OK on the stills)

The owner: no ages in the figures' names, much more variety, unearned pieces greyed out, a stronger theme per route with
the steep pieces far bigger and more flamboyant than the sunny ones, and really cool rewards for hard goals (past 300).

- Bases are named after their look (Paardenstaart, Kuif, Baard ...), never an age; 4 new bases, 4 new hair colours.
- A new slot `back` (the code's 11th character; a 2.01 code without it still reads). No rules change: `fig` stays <= 24.
- Sunny route (small and sweet: garden, sun, little animals): 24 pieces from level 10 to 230.
- Steep route (big and bold: mountain, show, gold, fire): 31 pieces from 25 to 349. Past 300: gold suit + golden wings,
  310 diamond glasses, 320 rocket boots, 325 fur coat, 330 torch, then the dragon set: 335 flame suit, 340 dragon wings,
  345 flame crown, 349 the dragon.
- Week wins: 1 trophy, 3 crown, 5 royal mantle, 10 lion. Familiepas: flower crown, chick, angel wings.
- Wardrobe: a heading per route with a count, steep cards larger and gold; a piece not earned yet is a grey card with a
  lock and what it takes; each card shows the piece alone and close up.
- Big pieces stick out of the figure's box (the whole figure draws with overflow visible).

## Earning is a moment (18 Dec 2026, branch claude/project-thread-qbmo49; waits for the owner's OK on the stills)

Found after 1.0: winning the level that earns a piece showed nothing. A piece only appeared for whoever opened
Winkel > Avatars and the right tab, so "something to earn" was invisible.

- "Nieuw voor je poppetje!" after the win that earns a piece (or on home): the figure wearing it, how it was earned,
  the next piece of that route, one button "Aantrekken".
- Players from before this get one pop-up for everything they already earned (count + the best seven).
- The win screen names a piece that is at most 3 levels away; the wardrobe has "Volgende voor jou" per route.
- The wardrobe's stage offers both pictures, Poppetje and Emoji, instead of the button "Veranderen".
- Code `www/js/features/figure/news.js`, save field `S.figSeen`. No rules, no new app.

### The owner's comments on the stills (18 Dec 2026)

"yes this is good. The golden wings and golden suite should be from the latest current level on the steep rout which is
350 now. When new levels come out we need cooler things then that for 500 or so. Make sure the max isnt reached yet and
the new levels could still add stuff thats worth getting (in terms of looking cool). The headphones look basic and should
just be buyable."

- Gold suit + golden wings: 300 -> on reaching level 350 (349 won, the last open level). The owner then: "Make it 350
  and 500 for dragon" and "Spread them": the dragon set: 335-349 -> flame suit 400, dragon wings 450, flame crown 475,
  the dragon last at 500, shown as "Nieuwe levels · komen nog" while
  those levels are closed. Headphones: steep 150 -> 140 coins.
- 1.0.1 let a player who had passed the old level keep the piece. That was wrong: the owner, at level 350, saw the
  dragon wings with a tick and "level 450" ("How can I already have the 450 stuff?"). Hotfix the same day, the owner's
  choice "Take them back": nobody has a steep piece before its level; the figure wears the best earned piece in its
  place; only the headphones (a coin piece now) stay with whoever had passed level 150.
- Still to do when the 350+ levels come: draw more pieces for 350-500 so every stretch has something worth getting.

## One list, no design words, three top sets (18 Dec 2026, branch claude/project-thread-qbmo49; waits for the owner's OK on the stills)

The owner: "We should stop with saying in the app what I want outfits to do. Like groot en opvallend en lief en klein.
We want grandma to earn cool stuff as well on the sunny route, just less flamboyant. We have a vikinhelm which looks too
cool already for level 75 and we have a big hole for 75-225.. The familiepass things should be unlocked for poeple with
familypass and familypass+ Also we can just show in the card how to earn so we can stack it all under eachother".

- The wardrobe is one list per place. The route headings, their subtitles and "Nieuwe levels · komen nog" are gone; each
  card says how it is earned. An earned piece has a gold card. The theme words above ("small and sweet", "big and bold")
  were the brief for the drawings and are no longer text anywhere in the app.
- Hats: climbing helmet at steep 75, the Viking helmet at 150 (players between 75 and 150 hand it back and wear the
  climbing helmet), a boombox at 140. The microphone (level 250 before) is a coin piece of 120 coins ("microphone is
  buyable now. make it buyable and make the earned things for 140 something a bit cooler"); whoever earned it keeps it.
- Sunny route, cool but calm: pilot glasses 120, rainbow jumper 145, lantern 225, dragonfly wings 240, sun crown 250,
  fox 260, sun suit 270.
- Familiepas pieces and avatars: for every pass holder, also a Familiepas+ that is on no family yet.
- A developer suit with a code theme was drawn and taken out ("a code themed suite isnt cool for everyone ... not just a
  suite but a full outfit for future 999 as well"). Three looks were drawn; the owner: "Make C more themed in my mahjong
  game. I like B and A as well for 600-800 range but a but tuned down on the A one."
  On the stills of that: "The tiles of the grootmeester should be the real tiles. swap A and B on when earned."
  - Night sky: star boots 600, own planet 620, star staff 640, star halo 660, crescent moon 680, star suit 700.
  - Diamond (calm): crystal boots 720, white wolf 740, big diamond 760, crystal crown 775, crystal wings 790, suit 800.
  - The Grandmaster of Omajong, all six pieces at level 999: suit with the wooden tray as belt, tile crown, tile fan,
    golden tile, tile turtle, gold slippers. Its tiles are the board's real tiles (same face, rim, side and emoji; the
    golden tile is the board's golden tile).
- The developer has the 999 set now by the dashboard switch "Ontwikkelaar" (per player, off for everyone else).
