# What made the traps of 299–346 hard (real play, Dennisisdebeste)

Written 7 Dec 2026 for the level builder. Companion to `factory-recommendations-2026-12-07.md`. Nothing in the game or the builder was changed.

## Method
- **Data:** every try Dennisisdebeste made on 300–346 up to his first win: 186 tries, 139 of them lost. The replays (`replays/<pid>`) hold the full board and every tap. Level 299's replays do not load correctly in the solver and are left out.
- **Clock-aware solver** (`source/tools/trap-analysis/clockfeas.js`, built on the game's own `Layouts` rules): a position counts as winnable when the clock can still be taken within its move limit AND the whole board can then be cleared. It rates every winning try as winnable at every step.
- **Fatal move:** the first move of a try after which the position was no longer winnable. 92 tries have one. The other 47 lost tries were lost from a position that could still be won, which is not trap difficulty (see the factory recommendations).
- **Trap losses per level:** the tries with a fatal move before or at the clock.
- **Caveat:** one player and 47 levels, so the counts per level are noisy. The findings at the level of single moves (1,122 decisions) are firmer than those comparing whole levels.

## The hard traps, one by one
| Level | Trap losses | What happened |
|---|---:|---|
| 315 | 11 | At the start every free pair is wrong (4 on offer). Only 2 single tiles with no visible purpose keep the level winnable. 9 of the 11 losses came from taking a free pair (8 of them as the very first move). The loss mostly showed only 9–10 moves later. He tried 5 different wrong first moves. |
| 339 | 11 | 21 possible first moves, 4 good. He tried 6 different wrong ones, including melting the ice with tile 52 three times. |
| 323 | 6 | Melting the ice with tile 77 (the wrong neighbour), 4 times. |
| 318 | 5 | The same pair (tile 75) taken 4 times. The loss showed 9–12 moves later, twice even after the clock (the trap cleared the wrong way). |
| 320 | 5 | Taking the clock too early (twice), and a late wrong pair (twice). |
| 330 | 5 | The same single (tile 90) 4 times. That loss showed fast (1–3 moves), and he still repeated it. |
| 314 | 4 | Melting the ice with tile 78 as the first move, 3 times. |
| 307, 327 | 4 each | Wrong first singles, including the key taken early. |
| 328 | 4 | The same pair (tile 66) 3 times. |

20 levels had no trap loss at all (302, 303, 304, 308, 309, 311, 313, 316, 317, 319, 321, 331, 332, 333, 334, 335, 337, 342, 343, 345).

## Findings

### 1. The trap is decided in the first moves
Of the 92 fatal moves, 41 were the very first move, 60 were within the first 3 and 75 within the first 5. A hard trap is a hard first decision.

### 2. Wrong moves never lose by the clock count; they lose by the tray
- **Fatal moves:** none of the 92 made the clock unreachable by counting. After every one of them the clock could still be taken in time if the tray did not matter.
- **All losing moves on the routes:** of 4,412 losing moves on offer, 106 lose by the clock count, 3,340 by the tray on the way to the clock, and 966 after the clock. At the very start it is 0, 280 and 165.

So the clock's real job is to make the tray tight. "Counting the clock" cannot warn the player, which is why the wrong move feels illogical.

### 3. Baits that look purposeful catch 4–10 times as often
These are catch rates over 1,122 real decisions where at least one losing move was on offer: how often a losing move of each kind was chosen when it was available.

| What the losing move looks like | Catch rate |
|---|---:|
| digs toward the clock | 5.5% |
| melts ice | 3.9% (clock's ice 3.7%) |
| matches a tile in the tray | 3.9% |
| takes a key | 2.1% |
| takes the clock early | 1.5% |
| free pair, no other purpose | 1.0% |
| any move with no visible purpose | 0.5% |

When the move was right, he picked purposeful moves 30–90% of the times they were on offer: a match 71%, digging toward a key 53%, melting ice 42%.

### 4. What does NOT separate hard from easy traps (stop relying on these)
None of these predicted his trap losses. Correlations were weak or none, and easy and hard levels have the same values:
- the number of losing moves, or how narrow the route is (313 has 3 good of 15 first moves and 0 trap losses);
- whether the obvious move (match or free pair) loses (it does at the start of 311, 331, 333, 335, 342 and 345, all with 0 trap losses);
- clock spare;
- how many moves later the loss shows (a trend of 2.8 → 4.0 trap losses from short to long, but a correlation of 0.03);
- a greedy "looks-useful" player: it falls into the trap on 45 of 47 levels, the easy ones included.

The builder already guarantees all of these. They are needed but not enough.

### 5. The one level a greedy player survives was the easy one
On 343 a looks-useful player (a match first, then a purposeful move, then a pair) survives the trap in about half its runs. On every other level except 320 it falls every time. On 343 every purposeful move on offer at the start is a winning one, including the free key. That is the "343 felt easy" case, made measurable.

### 6. The game does not teach why a move lost
After a trap loss, the next trap loss was the exact same tile about a third of the time (22 of 65), whether the loss showed quickly or late. The cause stays hidden, so the same bait keeps working on retries.

## Update 14 Dec: the measure is minutes to clear the trap the first time
Dennis, 14 Dec: judge a trap by how many minutes it takes to clear it the first time, not by tries. `trap_time.js`: trap cleared = the first try that takes the clock in a position that can still be won. Minutes = all earlier tries plus the time up to the clock in that try (gaps between taps count at most 60 s). Data: the replay archive, 250–350, both players.

The solver knows the peek pair (14 Dec, as the game does: with 3 tiles waiting, a free face-down tile and its free twin go together without a tray slot). With it, every winning try of both players tests as winnable. 299 is the only board it still cannot read.

- **Median:** about 1.6–1.9 minutes. Dennis cleared 19 of 96 traps within a minute, Blind 29 of 73.
- **Hardest for Dennis:** 272 (15.5 min), 259 (13.6), 276 (12.0), 273 (11.1), 315 (8.7), 296 (8.2), 339 (7.9), 298 (7.3), 292 (7.2), 280 (7.0).
- **Hardest for Blind:** 272 (28.7 min), 267 (12.0), 273 (10.5), 276 (8.5), 305 (6.7), 296 (5.5), 307 (5.4), 250, 266 and 274 (5.2).
- **Hard for both (4+ minutes each):** 255, 259, 267, 272, 273, 276, 288, 296, 298, 305, 307. 272 is the hardest trap for both.
- **The two players agree more than the 300+ data suggested:** rank agreement 0.65 over the 73 levels both cleared. Minutes follow trap losses closely (0.71 Dennis, 0.88 Blind), so the findings above still hold.
- **Most of the longest traps are the hand-designed 250–299 boards:** 9 of Dennis's 14 traps over 5 minutes, and 8 of Blind's 10. Study those first.

## What the builder should do

1. **Make the losing moves look purposeful, and the winning move look pointless.**
   - Losing first moves should be the ones that melt ice, dig toward the clock or a key, match the tray, or take a key.
   - The winning first move should be a single with no visible purpose, as on 315.
   - Reject a trap where every purposeful move wins (343).
2. **Decide the trap in the first 1–3 moves.**
3. **Make it lose through the tray, not the clock count.** The right route should reach the clock with the tray exactly full. The bait should reach it too, but with one tile too many waiting.
4. **Offer a field of plausible wrong starts, not one bait.** 315 and 339 had 5–6 different wrong first moves that each looked reasonable, and each needed a separate try to rule out.
5. **Use "the wrong melter" more.** A visible frozen tile with two free neighbours, where the obvious one is wrong, caught him 3–4 times on 314 and 323.
6. **New hard checks for every board:**
   - **Purpose-safe check (reject):** a looks-useful player (match, then purposeful, then pair, then single; ties random) survives the trap in more than about 25% of runs.
   - **Purposeful bait check:** at the decisive position, at least one losing move must look purposeful, and the winning moves should not be the only purposeful ones.
   - **Tray, not count:** the bait's loss must come from the tray (the clock still reachable by counting).
   - **Measure afterwards:** run `source/tools/trap_check.js` and `source/tools/trap-analysis/fatal.js` on real replays. Count only trap losses, and look at which tile was fatal and how often it repeats.
7. **Stop treating these as difficulty:** the number of losing moves, narrowness, "the obvious move loses", spare, and greedy-bot fall rates. Every 300+ level already has them, easy and hard alike.

## Tools (source/tools/trap-analysis/)
- `clockfeas.js`: clock-aware winnability of any position (the game's rules).
- `fatal.js`: the fatal move of every try.
- `features.js`, `fatal2.js`: what the fatal move was, and the route profile.
- `hidden.js`: how each losing move loses (count / tray / after the clock).
- `catch.js`: every real decision, with catch rates per kind of move.
- `greedy.js`: the looks-useful player.

Inputs (from 14 Dec): the replay archive, not Firebase. Check out the `archive` branch, bring it up to date with `node source/tools/replay_store.js sync <archive> <pid> --push` (downloads only the finished tries the archive lacks), then:

    node source/tools/trap-analysis/make_jobs.js <archive>:<pid> 250 350 > jobs.json
    node source/tools/trap-analysis/fatal.js source/www <archive>:<pid> jobs.json > fatal.json

Every tool takes `<archive>:<pid>` (or a replays.json file) where it reads replays. `make_jobs.js` gets level, try and result from the recordings themselves, so `plays/` is not downloaded.
