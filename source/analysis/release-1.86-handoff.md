# Release 1.86: handoff (branch `wip/home-shop-free`)

Dennis approved all of this for 1.86 on 2026-11-30 ("Above is good. Include this in 1.86", then "Let this be
released in 1.86 by the other session"). He saw stills of every screen below. The branch sits directly on
`main` 1.85 (0358b7c). Release it from `main` after merging, as usual:
`python3 source/release.py 1.86 --deploy`. No new Firebase rules are needed.

## What is in it (3 commits)

1. **Home: "🎁 Gratis" on the Winkel button.** A green badge (same shape as the Prijzen/Ranglijst badges)
   shows while this week's free Steen terugleggen or Spieken can still be taken (`freeHelperWaiting()` in
   `features/shop/screen.js`, set in `renderHome`). While it shows, tapping Winkel opens the shop on Hulpen.
   English: "🎁 Free". Test: `t_shop.js` "home: the Winkel button shows ...".
2. **Tasks, chest and daily gift give only coins, and say so.** Dennis: stars come only from levels; no points
   from tasks or the chest for now (maybe later).
   - Task done: +2 🪙 (no star). The message is "✅ Taak klaar: ... (+2 🪙)" and shows at the top of the
     screen (`toast(..., { top: true })`), as does "all tasks done".
   - Chest: +15 🪙 only (no points, no stars); the popup shows "+15 munten"; play log `chest {coins}`.
   - Daily gift: 5 or 8 🪙 only (it gave 1-2 stars and hid the coins); title "+5 munten!"; log `gift {coins}`.
   - Stars already earned from these stay (`bonusStars` untouched). The dagpuzzel still gives stars (asked
     Dennis whether it should stop too: no answer yet, so unchanged).
   - `RULES.dailyGift` and `RULES.chest` removed from `rules.js` (nothing else read them).
   Tests: `t_progress.js` (tasks and chest), `t_joy.js` (daily gift).
3. **Shop prices at 25%.** Every item on Bord, Muziek and Familie costs 25% of its old price (rounded to 5):
   e.g. tile sets 80-120, backgrounds 60-115, music 85-115, frames 75-110, nicknames 55-85; postcards
   20/25/30 -> 5/6/8. The helpers stay 600 (undo) and 450 (peek). Dennis: "An average player should be able
   to buy stuff". Gifts already on their way keep the price they were sent at (`pendingGiftOut.price`).
   No refunds for earlier buys. Tests updated: `t_shop.js`, `t_task17_postcards.js`.

## Tests

Full suite on the branch: 251/253. The two failures ("shop: swipe left moves Bord to Muziek" and "win hearts:
small English screen") pass when run on their own: timing under load, not these changes. Run the suite again
before releasing.

## For AGENTS.md (add at release)

- Shop and rewards (Dennis, 2026-11-30, release 1.86): stars only from levels. Tasks (+2 🪙), the chest (+15 🪙)
  and the daily gift (5/8 🪙) give only coins and show the amount; no points from tasks or the chest for now.
  Shop items cost 25% of the 1.85 prices; helpers stay 600/450. The home Winkel button shows "🎁 Gratis" while
  a free weekly helper waits and then opens on Hulpen.
