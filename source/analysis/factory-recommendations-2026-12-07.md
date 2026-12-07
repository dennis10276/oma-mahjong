# Level factory: recommendations for 350+ (for the PC session, 14 Dec)

Written 7 Dec 2026 in a cloud chat with Dennis. Nothing in the game or the factory was changed. The evidence comes from Dennisisdebeste's real plays on 299–346 (Firebase `plays/`, tries counted until the first win) and the builder files on `wip/cc-builder-loop` (26 Nov). Full per-level table: `source/analysis/levels-299-346-analysis-2026-12-07.md` (also in the claude.ai project as `claude/levels-299-346-analysis.md`).

## What Dennis decided or agreed in this chat
- **Count the clock becomes the core trap for 350+, and gets expanded.**
- **Drop ideas that are easy right away or by their second appearance.**
- **Extreme ideas are wanted.** We are in the high levels now.
- **No clock spare in 350+.** The clock equals the exact shortest route.
- **About one in three levels lighter, so it stays fun.** Dennis: "We can do that." A lighter level is one where the clock gets one spare move (Dennis, 7 Dec).
- **What makes a level hard is the illogical part:** the move that looks right is the trap, and the right move feels wrong until you see why. A long but logical route is just work.

## The evidence in short
- **Count the clock:** 315, 320, 328 and 339 took 11–15 tries each, average 9 tries over its 6 levels. It stayed hard when repeated. The losses were the clock running out, or the tray filling before the clock. Exceptions: 322 (14-move clock, the longest) and 343 (paired with save the pair, 4 links, free key not part of the trap).
- **Save the pair:** average 1.9 tries, a one-try level even on its first appearance (313).
- **Wait for the twin:** mostly one-try levels (303, 319, 331, 333, 335, 337, 345). Only hard together with count the clock (320) and on 323.
- **Ice and detours:** a frozen clock on its own made no difference (23 levels with one averaged 4.0 tries, 24 without averaged 4.0). Long ice detours were not harder: 8+ extra moves averaged 3.3 tries, against 5.2 for 1–4 extra moves.
- **Spare:** spare 1 averaged 4.8 tries, spare 2 averaged 3.4.
- **Openings where the free tiles don't pair worked:** 330 was lost 4 times after just 4 taps. 314 and 307 were lost 4 times each before the clock.
- **The post-clock tray-pressure number did not predict his losses.** 331, 333, 335 and 337 (8–9 pressure parks after 1.72) were one-try levels. 320, 324 and 328 were lost after the clock 7–10 times each.
- **Free keys:** level 343 felt easy partly because you reach its free key and the clock with 2 in the tray, without thinking. Its free key is on the winning route, not in a trap. Note that over all levels, whether the free key was bait did not predict his tries.

## Recommendations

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
- New rule: track Dennis's real tries per idea. If an idea's first two appearances took 2 tries or fewer each, retire it as a main trap.
- His results are not the whole family's. Check Gerda's and Mrs. Doubtfire's tries before cutting an idea from the levels everyone plays.

### 4. Use the extreme boards
`lookalikeCoverThaw-L18-s4-p1` and `lookalikeCoverThaw-L36-s3-p1` are in `SKIP` in `source/tools/builder/bank/assemble_all.js` ("too extreme: far end"). On 14 Nov Dennis said "a little too extreme. I like it though!" and asked to keep them for very late levels. Candidates for 350+, with spare 0.

### 5. No free specials
A key or clock you reach on autopilot with 2 or fewer in the tray is decoration, which breaks "every special must matter". For every free key or reachable special at the start, require one of these:
- taking it early costs something;
- or it is not free at the start.

For repeated ideas, put tray pressure on the way to the keys and the clock too. The 1.72 change only raised it after the clock.

### 6. Use openings where the free tiles don't pair
As in 330, 314 and 307: the first few free tiles fill the tray unless you pick the right one. This makes a good hard start, combined with count the clock.

### 7. Judge difficulty by real plays, not the old pressure number
The post-clock pressure-parks measure did not match Dennis's results (see above). Before relying on any difficulty number for 350+, check it against real tries in Firebase `plays/` for 299–346: tries until the first win, time, and whether losses come before or after the clock (the `clock` event marks reaching it).

### 8. Pacing: one in three lighter
320 and 324 took 40+ minutes each. Make about one in three levels lighter. Dennis decided (7 Dec) that a lighter level is one where the clock gets **one spare move**; every other 350+ level stays at spare 0. Re-price that level's wrong moves for spare 1: a bait must then cost at least two extra moves to lose. Avoid two spare-0 levels that are both very hard in a row.

## Open for Dennis
- Should the family's results (Gerda, Mrs. Doubtfire) weigh in on which ideas to retire?
