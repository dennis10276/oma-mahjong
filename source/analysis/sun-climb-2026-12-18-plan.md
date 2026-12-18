# Sunny climb from 101 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sunny levels 1-100 fixed; from 101 the adaptive climb; no ceiling for players whose steep level is higher.

**Architecture:** All difficulty logic stays in `www/layouts.js` (`careFit` = place on the climb, `forCare` = place ->
deal settings). `www/js/board.js careAtFor` decides once per level (stored in `S.sun.careAt`) and passes the steep-ahead
flag and the continuity anchor.

**Tech Stack:** plain JS, Playwright test runner (`node source/tests/run.js <filter>`).

**Spec:** `source/analysis/sun-climb-2026-12-18.md`

## Global Constraints

- Levels 1-100 deal exactly as today (golden boards unchanged for `grandma/*/L1`..`L100`).
- Climb: from 101, place 0 = 8% face-down / 75% first-try target; place 100 = family values; 4+ tries = 10 back;
  3 first-try wins in a row = 3 up; +1 per level; at most 20 ahead of plan; never past 100.
- Steep ahead (`S.level > level` when the level first opens): no 20-ahead limit, no 100 ceiling; places 100-200 move
  evenly to 70% face-down / 15% target; past 200 stays there.
- Tile counts and the 58 px rule unchanged (`t_sun_size.js` stays green). No clock.
- A stored place for a level is never recomputed (same board on every try).

## Review Focus

- Grandma (stored places from 157, steep level low): her next level continues from her last stored place, not 56 higher.
- A player whose steep level drops below their sunny level after being ahead: the ceiling applies again (place clamped).
- A steep-ahead player who loses a lot: still steps back 10 and never below 0.
- Restore from another phone (`restore.js` reads `cp` events): places for 101-156 come back too.
- `forLevel(level, aspect, 1, 'care')` without a place (golden boards, tools): plan value, capped at 100.

---

### Task 1: The climb in layouts.js

**Files:** Modify `source/www/layouts.js`; Test `source/tests/t_layouts.js`

**Interfaces:**
- Produces: `Layouts.CARE_CLIMB = { from: 101, span: 100, down0: 0.08, rate0: 0.75, hard: 4, back: 10, run: 3, up: 3,
  ahead: 20, endDown: 0.70, endRate: 0.15 }` (replaces `CARE_RESET`; `CARE_CATCHUP`/`careCatchup` removed).
- Produces: `Layouts.careFit(level, att = {}, o = {}) -> number|null`; `o.open` (bool, steep ahead), `o.from` + `o.at`
  (anchor: a stored place `o.at` for level `o.from`, iterate from there). null below 101.
- `forCare` maps place p: p <= 100 as today; p > 100 (only reachable when open) mixes family -> end values by
  `min(1, (p - 100) / 100)`.

- [ ] Step 1: Replace the tests "grandma catches up from level 119" and "grandma starts afresh at 157" and "grandma's
  climb follows how she does" with: "sunny climb from 101" (101 = 8%/75%; 1-100 diff identical to the old rule — compare
  `forLevel(lv,1.6,1,'care').diff` for 1..100 against values recorded before the change; steady to family at 201),
  "sunny climb adapts" (the old careFit cases shifted to 101), "steep ahead: no ceiling"
  (`careFit(400, all-ones, {open:true}) > 100`; `forLevel(lv,1.6,1,'care',150).diff.down` strictly between family 0.40
  and 0.70; place 250 -> 0.70 / 0.15; open player with 4+ tries still steps back 10, never below 0), "continuity"
  (`careFit(180, {}, {from:175, at:30}) === 35`; with tries 4+ on 177 -> 25).
- [ ] Step 2: `node source/tests/run.js t_layouts` -> the new tests FAIL.
- [ ] Step 3: Implement per Interfaces. Clamps per step: always `pos >= 0`; when not open also `pos <= span` and
  `pos <= plan + ahead` (plan = n + 1 - from).
- [ ] Step 4: `node source/tests/run.js t_layouts` -> PASS.
- [ ] Step 5: Commit.

### Task 2: careAtFor in board.js (open flag + anchor)

**Files:** Modify `source/www/js/board.js`; Test `source/tests/t_grandma.js`

**Interfaces:** Consumes Task 1's `careFit(level, att, { open, from, at })`, `CARE_CLIMB.from`.

- [ ] Step 1: Tests in t_grandma.js: "sunny climb from 101 in the game": a steep-ahead player (steep 300, sunny 130,
  20 first-try wins stored) opens 130 -> stored place > 50 and `S.sun.careAt[130]` kept; grandma-like player (steep 1,
  stored `careAt[175] = 30`, tries 2 on 175..179) opens 180 -> place 35; existing "climb follows her tries" test moved
  to start at 101 (its `careFit(161, ...)` call gets the same anchor the game uses).
- [ ] Step 2: Run `node source/tests/run.js t_grandma` -> FAIL.
- [ ] Step 3: `careAtFor(level)`: below `CARE_CLIMB.from` -> undefined; anchor = highest key of `z.careAt` below
  `level` with a number; `open = (S.level || 1) > level`; store once.
- [ ] Step 4: Run -> PASS.
- [ ] Step 5: Commit.

### Task 3: Golden boards, docs, full suite

**Files:** `source/tests/fixtures/golden-boards.json`, `AGENTS.md` (sunny route paragraph), `source/www/js/board.js`
comment.

- [ ] Step 1: `GOLDEN=record node source/tests/run.js "golden boards: every level and daily puzzle deals exactly as
  recorded (grandma"`, then restore grandma `D*` keys from the old file (they mirror normal/390x820) and check only
  `grandma/*/L101`..`L250` changed.
- [ ] Step 2: AGENTS.md: replace the two grandma climb paragraphs' "now" with the new rule (owner quote 2026-12-18).
- [ ] Step 3: Push the branch; workflow "Tests" green. Then merge latest `next`, green again, merge into `next` with a
  `next.md` line (no stills: no screen changes; no rules, no APK).
