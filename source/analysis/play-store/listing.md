# Google Play store listing: draft (2026-12-14)

Draft texts for the Play Console, Dutch (main language, nl-NL) and English (en-US). Facts come from the
game as it is in 1.97 and the download page. The title and short descriptions are also on omajong.nl's home page
(source/website/config.json appName, shortDescEn/Nl): change both together. **[GUESS]** marks wording or claims the owner should check.
Limits: title 30, short description 80, full description 4,000 characters. Play bans "free", "best",
"#1", emoji, ALL CAPS and calls to action ("download now") in the title and short description.

## Nederlands (nl-NL)

**Titel** (29 chars): `Omajong: Oma's Mahjong Puzzle` (as in Play Console, owner 18 Dec; was plain `Omajong`)

**Korte beschrijving** (70 chars, as in Play Console, owner 18 Dec):
`Rustige & slimme Mahjong puzzels met sleutels, ijs en verborgen stenen`

**Volledige beschrijving** (1343 chars):

```
Omajong is een rustig Mahjong-puzzelspel voor iedereen die graag even ontspant met stenen. Tik op een vrije steen en hij schuift naar een van de 4 vakjes bovenaan. Twee dezelfde verdwijnen. Komt er een vierde steen zonder paar bij, dan is het level voorbij. Makkelijk te leren, en steeds leuker om goed te doen.

WAT ZIT ERIN
• Honderden levels in mooie, symmetrische vormen: harten, vlinders, kronen, bomen en meer
• In het begin lekker makkelijk, daarna rustig steeds meer puzzelen
• Omgedraaide stenen: kijk, onthoud en pak op het goede moment
• Nieuwe uitdagingen in de hogere levels: ijs, slotjes met sleutels, gouden stenen, jokers en de wekker
• Elke dag een dagpuzzel, met een kalender vol kroontjes en een reeks voor elke dag op rij
• Elke dag 3 taken en een schatkist
• Verdien munten en kies in de winkel je eigen stenen, achtergronden, muziek en geluiden
• Hulp als je vastzit: even spieken bij omgedraaide stenen, of een steen terugleggen
• Weekstrijd met de familie: na elk level zie je jezelf omhoog klimmen, en stuur elkaar hartjes
• Prijzenkast met medailles en lijstjes om je plaatje
• Makkelijk voor de ogen: grote stenen en extra duidelijke kleuren
• Speelt ook zonder internet
• In het Nederlands en het Engels

Omajong is in de familie gemaakt, voor oma en iedereen die met haar meespeelt.
```

## English (en-US)

**Title** (29 chars): `Omajong: Oma's Mahjong Puzzle` (as in Play Console, owner 18 Dec; was plain `Omajong`)

**Short description** (66 chars, as in Play Console, owner 18 Dec):
`Cozy & clever mahjong tile puzzles with keys, ice and hidden tiles`

**Full description** (1249 chars):

```
Omajong is a calm mahjong tile puzzle for anyone who likes to unwind with a good board. Tap a free tile and it moves into one of the 4 slots at the top. Two of the same disappear. Add a fourth tile without a match and the level is over. Easy to learn, and more fun the better you get.

WHAT'S INSIDE
• Hundreds of levels in lovely symmetric shapes: hearts, butterflies, crowns, trees and more
• Gentle at the start, then the puzzles slowly get deeper
• Face-down tiles: look, remember and take them at the right moment
• New twists in later levels: ice, locks and keys, gold tiles, jokers and the alarm clock
• A daily puzzle, with a calendar of crowns and a streak for every day in a row
• 3 daily tasks and a treasure chest
• Earn coins and pick your own tiles, backgrounds, music and sounds in the shop
• Help when you are stuck: peek at face-down tiles, or put a tile back
• Weekly contest with your family: watch yourself climb after every level, and send each other hearts
• A trophy cabinet with medals and frames for your picture
• Easy on the eyes: big tiles and an extra-clear colour option
• Plays offline
• In English and Dutch

Omajong was made in the family, for Oma and everyone who plays along with her.
```

Checks for the owner **[GUESS]**: "extra duidelijke kleuren" / "extra-clear colour option" is taken from the
download page, check it is still in Instellingen. The last line ("made in the family") is a guess at the
story you want to tell. "No ads" is gone for good (the owner, 16 Dec 2026): ads come after the first 500 players. The
current listing texts are in the project files (play-store/listing.md). The
family lines depend on README section 3, blocker 1.

## Other listing fields

| Field | Draft |
| --- | --- |
| App or game | Game |
| Category | Puzzle **[GUESS: "Board" also fits; Puzzle is where tile-match games sit]** |
| Tags (up to 5) | Mahjong, Tile matching, Puzzle, Relaxing, Offline **[GUESS: pick from Play's list]** |
| Contact e-mail | support@omajong.nl (shown publicly on the listing) |
| Website | https://omajong.nl (after the move in January) |
| Privacy policy | https://omajong.nl/privacy (until the move: the GitHub Pages copy that release.py publishes) |
| Contains ads | No (until the monetization thread decides) |
| In-app purchases | No real-money purchases today; coins are earned only **[update when billing lands]** |
| Developer name | Omajong (the KvK trade name, once registered) |

## Graphics and assets needed

| Asset | Spec | Status |
| --- | --- | --- |
| App icon | 512 x 512 PNG, 32-bit, max 1 MB, full square (Play rounds it) | Have the launcher art (`android/make_icon.py`, `res/mipmap-*`); export a 512 px version |
| Feature graphic | exactly 1024 x 500, JPEG or 24-bit PNG, no alpha | To make: green felt, a few tiles, the name. No "free", no call to action |
| Phone screenshots | 2-8 (aim for 6), 9:16 portrait, e.g. 1080 x 1920, JPEG or 24-bit PNG | To make from the real game with a demo player, never a real family member's name |
| 7" and 10" tablet screenshots | 4-8 each, at least 1080 px short side | Optional; only needed to appear as "designed for tablets" |
| Promo video | YouTube link | Optional, skip for launch |
| Dutch + English versions of screenshots | captions in each language | The game already switches language |

Suggested screenshot order (one benefit each, caption in quotes):

1. A level in play with the 4-slot tray half full: "Tik twee dezelfde stenen" / "Match two of the same"
2. A big symmetric board (heart or butterfly shape): "Honderden levels in mooie vormen" / "Hundreds of levels in lovely shapes"
3. Ice, lock and key or the alarm clock in a level: "Nieuwe puzzels met ijs, slotjes en de wekker" / "New twists: ice, locks and the alarm clock"
4. The family ranking with demo names: "Speel samen met de familie" / "Play together with your family"
5. Daily puzzle calendar: "Elke dag een nieuwe puzzel" / "A new puzzle every day"
6. Themes / sunflower theme: "Kies je eigen stenen en muziek" / "Choose your own tiles and music"

Keep screenshots 4 and the "family" lines in the description only if the family features stay in the
Play build (see README section 3, blocker 1).
