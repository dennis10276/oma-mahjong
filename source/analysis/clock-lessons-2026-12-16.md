# The clock, taught in the game: findings and proposal (2026-12-16)

Status: findings and a design proposal with mockups. Nothing is built. The owner decides. This branch is
`preview/2.01-family-integration` plus this note.

## Why

A player (PUK, steep route, tablet) stopped playing at level 82. The owner asked for a full revamp of the
explanations (taught in the game, in context), a better introduction of the clock, a way to prevent this in
future, and a look at a route between the sunny route (no clock) and the steep route.

## Findings (private replay archive, hub branch `archive`; 162 recorded tries of this player)

| Levels | What | Tries | Result |
| --- | --- | --- | --- |
| 59-79 | 21 levels, ice, locks, 30+ face-down tiles, no clock | 27 in total | all won, 16 first try |
| 80 | first clock: 96 tiles, clock tile under 4 tiles, 10 moves | 27 over 9 days | 19 clock losses, won on try 25 |
| 81 | clock under 2 tiles, 8 moves | 1 | won |
| 82 | clock under 3 tiles and closed in on both sides, 8 moves | 27 over 13 days | 21 clock losses, never won |

- On level 80 she did not dig for the clock tile for 18 tries: 10 ordinary taps, the clock rang within a minute,
  usually still 4 moves from the clock tile.
- Around try 18 the owner played on her phone and showed her the way to the clock tile on her own board, then
  started the level again so she could try; she finished level 80 herself and said she understood (owner,
  2026-12-17, correcting an earlier reading that the game's film of her own board had taught her). On level 82 she
  was back at the same problem: being shown on one board did not carry over to the next. So the game must be able
  to show the way on every board, when she asks ("Laat zien waar ik begin": at the start of a clock level and
  after every ring), and the first clock levels must not ask for more than the lesson showed.
- On level 82 she dug for the clock and was usually 1-3 moves short (pairs are needed on the way).
- The same wall shows for every recorded player: level 80 cost 5, 13, 16 and 27 tries, level 82 cost 7, 7, 27
  (never won) and 102, where 76-79 cost 1-4 (one 9). Ice (35), thick ice (42), locks (45) and the tray pair
  trick (50) cost 1-3 tries on their first level. The clock is the one introduction that fails.
- In the 82 recorded clock losses on levels 80-89 the player was never more than 5 moves away from the clock
  tile when it rang (within 4 in 91%). This count ignores pairs needed for the tray.
- The fitted test players in `tools/sim/honest` do not model this: they plan for the clock. Do not use them to
  size clock room for beginners.

## What the game shows today (2.01 preview, level 80)

- Before the first clock level: a 16.5 s film on a 6-tile board that plays by itself (`features/intro.js`).
- Level 80 is the biggest board type with ice, locks, keys and 38 face-down tiles; the clock tile lies under 4.
- A buried clock shows as a small badge and a thin orange edge. A tap on it gives a small arrow.
- When the clock rings: "De wekker ging af! De wekkersteen lag er nog na N zetten" and retry (`board.js checkClock`).
- No help after repeated losses (automatic tips were removed in 1.68, the coach films in the refactor).

## Proposal

1. Three clock lessons the player plays herself, instead of the film: tiny real boards (the game's own board,
   tray and rules), a pointing hand, one short sentence at a time, the game waits for her tap. Lesson 1: the
   clock tile lies free. Lesson 2: one tile on the clock. Lesson 3: two on top, a pair needed, no hand unless
   she hesitates. Not numbered levels; replayable from the help menu.
2. On every real clock level: a start view ("De wekker ligt onder 4 stenen"), an orange rim on the tiles lying
   on the clock, the counter reads "10 zetten", a tap on the clock shows it again.
3. When the clock rings: the board stays visible, the message says how many tiles still lay on the clock, and a
   button "Laat zien waar ik begin" plays the first steps of the level's stored solution. Never automatic.
4. First clock moves from level 80 to 81; level 80 keeps its board without a clock.
5. The in-between route is a calm clock on the steep route, not a third route: same boards and level number,
   5 moves extra, offered after the 3rd clock loss on one level, switched back by tapping the clock, a mark in
   the ranking, PERFECT only with the normal clock. A third route's levels 1-79 would be the steep boards.
6. Prevention: a rule for every mechanic (a played lesson, a ladder of easy first levels and never a big board,
   "show me" on the player's own board, a loss message that names the cause, a way out after 3 losses), tests
   (one list of mechanics with these parts, a beginner robot that must finish every lesson by following only
   the hand, a first-meeting check on the level table) and a "stuck players" line on the live dashboard
   (8+ tries on one level, or 5+ losses in a row to the same cause).

Build order: lesson engine and clock lessons, clock help on the level, calm clock, the rule and its tests, then
ice, locks, the tray pair trick, face-down tiles and level 1 as played lessons, then the dashboard line. The
pointing hand for level 1 is also planned in the onboarding update (`wip/onboarding`): one engine for both.

Mockups (drawn in the real game with overlays) and the scripts that made them are in the owner's project
files, folder `puk-clock`.

## Addition, same day: where the clock lies (owner's request)

The owner asked that no clock lies deep or out of sight, early or perhaps at all, as already decided for
levels 350 and up (a visible corner, no big digging), and that mockups use the sunflower look players have.

Measured on the level table (270 clock levels, 80-349; levels 1-79 have no clock). "Hidden" = no quarter of the
clock tile is uncovered at the start; "on it" = tiles that must go before the clock is free (covers of covers
included).

| Levels  | Clock levels | Hidden | More than 3 on it | Most on it | Free |
| ------- | ------------ | ------ | ----------------- | ---------- | ---- |
| 80-89   | 10           | 1      | 5                 | 6          | 0    |
| 90-109  | 20           | 4      | 6                 | 6          | 0    |
| 110-149 | 40           | 5      | 8                 | 6          | 0    |
| 150-249 | 100          | 10     | 34                | 8          | 1    |
| 250-349 | 100          | 5      | 8                 | 13         | 39   |

74 levels are hidden or have more than 3 tiles on the clock (15 on 80-109, 59 above). Level 80: under 4 on a
96-tile board. Level 81: fully hidden under 2, closed on both sides. Level 82: under 3, closed. Hidden clocks:
81 98 101 104 106 110 120 128 133 149 152 201 202 213 215 224 228 230 232 248 257 264 269 273 280.

Proposed ladder (replaces point 4 above): level 80 no clock; 81-83 clock free and fully in view; 84-89 one tile
on it; 90-109 one or two; 110 and up at most 3 on it and at least a corner in view. A tile on the clock is never
locked or frozen. Only the clock moves, to another tile on the same board, with its countdown set as today
(moves on a proven route plus `clockSpare`). Checked with `tools/sim/clock_routes.js` (since removed; in git history) (`clockRoute` +
`validSolution`): each of the 74 levels has a tile that fits with a proven solution; on 46 the search also found
one with one or two tiles on it, on 28 only a free tile so far (among them 86, 95, 99, 105, 106, 108). A test on
the level table should then fail for a clock that is hidden, has more than 3 tiles on it, or lies under a locked
or frozen tile.

### Correction: sight is not what makes a clock level hard

The owner pointed out that level 81 was doable while 80 and 82 stopped PUK, although 81 is the level whose
clock cannot be seen at all. Checked on the boards and in the recordings:

| Level | Clock layer (0 = bottom) | On it | Face-down among them | Dig tiles without a twin in reach | Recorded tries | Lost to the clock | `info.rate` |
| ----- | ------------------------ | ----- | -------------------- | --------------------------------- | -------------- | ----------------- | ----------- |
| 80    | 0 of 4                   | 4     | 2                    | 3                                 | 56             | 34                | 0.20        |
| 81    | 3 of 4                   | 2     | 0                    | 0                                 | 6              | 0                 | 0.46        |
| 82    | 1 of 3                   | 3     | 1                    | 2                                 | 143            | 38                | 0.16        |
| 83    | 1 of 3                   | 2     | 1                    | 1                                 | 15             | 3                 | 0.09        |

On 81 the two tiles on the clock are top tiles that pair straight away and the clock's own twin can be taken,
so ordinary pair play frees the clock. On 80 and 82 the player has to take tiles that cannot be paired, some
face-down, from low in the pile. On 82 the other players caught the clock in 104 tries and then got stuck in
101: the clock tile and a face-down tile on it have buried twins and stay in the tray as singles.

The level table says the same. `info.rate` (the sensible test player) is 0.46-0.72 on levels 76-79 and the
target for 80-85 is 0.38-0.40, but levels 80 and 82-87 score 0.09-0.22; `info.strong` stays near 0.60. The
clock levels were tuned on the strong player only.

So the rule is "like level 81": every tile on the clock is face-up, not locked or frozen, and has a twin that
can be taken at the start; the clock tile's own twin can be taken at the start; at least a corner of the clock
shows and at most 3 tiles lie on it. Only 10 of the 270 clock levels pass today (81, 107, 108, 143, 197, 262,
315, 317, 326, 348). Add a no-cliff test: the sensible player's rate on the first ten levels of a new mechanic
may not fall below the average of the five levels before it, and no level may sit under half its target.

Feasibility on levels 80-109 by moving only the clock: a free clock that fits on 26 of 30 boards, a clock with
one pairable tile on it on 6 (82, 90, 91, 92, 94, 102). The other boards also need faces swapped between tiles
(board shape unchanged); not tested yet.

The calm clock's counter is green (the Play button's colour), not blue, and the offer shows the PERFECT badge
(`.pf`), both at the owner's request.

Nothing of this is built; it waits for the owner's decision.
