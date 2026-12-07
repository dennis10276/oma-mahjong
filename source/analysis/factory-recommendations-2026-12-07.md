# Level factory: recommendations for 350+ (for the PC session, 14 Dec)

Written 7 Dec 2026 in a cloud chat with Dennis. Nothing in the game or the factory was changed. The evidence comes from Dennisisdebeste's real plays on 299–346 (Firebase `plays/`, tries counted until the first win) and the builder files on `wip/cc-builder-loop` (26 Nov). Full per-level tables: `source/analysis/levels-299-346-analysis-2026-12-07.md` (also in the claude.ai project as `claude/levels-299-346-analysis.md`).

## What Dennis decided or agreed in this chat
- **It is mostly about the trap.** A loss after the trap only counts as hard when the position at the clock was already lost (the trap was cleared the wrong way). Losses from a position that could still be won are not trap difficulty.
- **Blind is the player to watch now** for the family check (Blind is at level 243, so no data on 299+ yet).
- **Count the clock becomes the core trap for 350+, and gets expanded.**
- **Drop ideas that are easy right away or by their second appearance.**
- **Extreme ideas are wanted.** We are in the high levels now.
- **No clock spare in 350+.** The clock equals the exact shortest route.
- **About one in three levels lighter, so it stays fun.** Dennis: "We can do that." A lighter level is one where the clock gets one spare move (Dennis, 7 Dec).
- **What makes a level hard is the illogical part:** the move that looks right is the trap, and the right move feels wrong until you see why. A long but logical route is just work.

## The evidence in short (trap losses only)
Trap loss = a try lost or restarted before the clock, or lost after the clock when the position at the clock could no longer be won. The second check rebuilds each try from its replay and runs the game's own exact solver (`Layouts.solve`) on the position right after the clock; script `source/tools/trap_check.js`. It rated 47 of 48 winning tries as winnable at the clock (299 is the odd one out and is left out).
- **Count the clock is still the hardest trap:** 5.0 trap losses per level. 315 (11) and 339 (10) are the two hardest traps of all 48 levels. Exception: 343 (0 trap losses: paired with save the pair, 4 links, free key not part of the trap).
- **Save the pair:** 0.5 trap losses per level; 5 of its 8 levels had none.
- **Wait for the twin:** 1.5; 8 of 13 levels had none. 323 (7) is the exception.
- **Lookalike:** 1.6 (half the levels had none). Roof/thaw key: 2.8. Self-locked: 2.0.
- **Most losses after the clock were not the trap.** Of 65 tries lost after the clock, 48 still had a winnable position at the clock. 324 (18 tries) had only 2 trap losses; 320 had 5 and 328 had 3, the rest came after the trap. Only 300, 301, 305, 306, 312, 318, 320, 329 and 339 had tries where the trap was cleared the wrong way.
- **Clock spare made no difference to the trap:** spare 1 and spare 2 both average about 2 trap losses. (Counting all tries it looked like spare 1 was harder; that came from losses after the trap.) Spare 0 is still worth trying because it allows one-move baits, but it is not proven by this data.
- **Openings where the free tiles don't pair worked:** 330 lost 5 times before the clock, 4 of them after only 4 taps. 314, 307 and 327 lost 4 times each before the clock.
- **Ice and detours:** a frozen clock on its own made no difference. Long ice detours were not harder than short ones. What hurt was when the obvious way to the clock was the wrong one.
- **20 of 48 levels had no trap loss at all:** 302, 303, 304, 308, 309, 311, 313, 316, 317, 319, 321, 331, 332, 333, 334, 335, 337, 342, 343, 345.

## Recommendations

See also `source/analysis/trap-insights-2026-12-07.md` (what made each trap hard in real play, and new builder checks: purposeful baits, decide in the first 1–3 moves, lose by the tray, reject purpose-safe traps).

### 1. Build 350+ around count the clock, and widen it
The core: the obvious move works, but costs one extra move, so you miss the clock. Carry that beyond ice:
- a free key that opens the lock, but via one move too many;
- a pair that frees the clock's cover, but in the wrong order;
- two routes to the clock, where the shorter one looks longer;
- combinations with frozen keys and locks, and with covers on the way.

The right route should feel wrong until the AHA, then make sense when you look back. Avoid moves that are truly random or can only be found by trial.

### 2. Spare 0 from 350
Set the clock to the exact shortest route. Then re-price the wrong moves: a bait that costs only **one** extra move now loses. Prefer those one-move baits, because they are smaller and harder to see. Keep the existing proof that every level can be won and that every authored wrong move loses.

### 3. Retire the easy ideas as main traps
- Save the pair and wait for the twin: no longer the main trap in 350+. Allowed as the second idea next to count the clock, or in the lighter levels.
- New rule: track real trap losses per idea (recommendation 7). If an idea's first two appearances had at most 1 trap loss each, retire it as a main trap.
- His results are not the whole family's. Blind is the player to watch: once Blind reaches the designed levels (250+), check Blind's trap losses per idea before cutting an idea from the levels everyone plays.

### 4. Use the extreme boards
`lookalikeCoverThaw-L18-s4-p1` and `lookalikeCoverThaw-L36-s3-p1` are in `SKIP` in `source/tools/builder/bank/assemble_all.js` ("too extreme: far end"). On 14 Nov Dennis said "a little too extreme. I like it though!" and asked to keep them for very late levels. Candidates for 350+, with spare 0.

### 5. No free specials
A key or clock you reach on autopilot with 2 or fewer in the tray is decoration, which breaks "every special must matter". For every free key or reachable special at the start, require one of these:
- taking it early costs something;
- or it is not free at the start.

For repeated ideas, put tray pressure on the way to the keys and the clock too. The 1.72 change only raised it after the clock.

### 6. Use openings where the free tiles don't pair
As in 330, 314 and 307: the first few free tiles fill the tray unless you pick the right one. This makes a good hard start, combined with count the clock.

### 7. Judge difficulty by trap losses in real plays
Count only trap losses (see the evidence section), not all tries: a level can take many tries for reasons that have nothing to do with its trap (324). `source/tools/trap_check.js` does this from the replays (`replays/<pid>` keeps about 30 days). The old post-clock pressure-parks number did not match his results either. Use Dennisisdebeste now and Blind once Blind reaches these levels.

### 8. Pacing: one in three lighter
320 and 324 took 40+ minutes each (mostly after the trap, but long all the same). Make about one in three levels lighter. Dennis decided (7 Dec) that a lighter level is one where the clock gets **one spare move**; every other 350+ level stays at spare 0. Re-price that level's wrong moves for spare 1: a bait must then cost at least two extra moves to lose. Avoid two spare-0 levels that are both very hard in a row.

## Open for Dennis
- Nothing open from this chat.
