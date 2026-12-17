// uses: features/shop/shop, rules, core/*, board, family/week, family/presence, rewards/*
/* Omajong — core/save: the saved progress (S) and its counters. */
'use strict';

const STORE = 'omamj.v1', CUR = 'omamj.cur';
const APP_VERSION = '2.0';
// (the one-time wipe of 2026-10-07 is gone from the code; its key omamj.reset stays in old saves and is ignored)

const defaults = ShopEconomy.econDefaults;
// 2.02 B (features/loss/loss.js; old saves lack them, so every reader defaults): S.best { <levelKey>: 0..1 } best try on a level
// not won yet · S.grit.n petals given today (beside S.grit.lastDay) · S.lossGift { k } the level where the 5th-loss helper was
// offered · S.exit { k, m: 'steep', lv, d } where "Terug naar level N" goes, today only · S.bestT { <levelKey>: seconds } best win time
let savedProgress;
try { savedProgress = localStorage.getItem(STORE); } catch { }
const progress = ShopEconomy.loadAndMigrateSave(savedProgress);
let S = progress.S;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); return true; } catch (e) { return false; } };   // true when stored (the shop waits for it before a gift counts as paid)
if (progress.migrated) save();
/* Fields added in 2.02 part C (the day loop; all optional, old saves load without them):
   S.dailyAt    { <day>: <day it was played> }  first win of a daily puzzle (rewards/streak.js: catch-up within 2 days)
   S.streakPaid highest streak milestone paid in this run; S.streakRun the first day of that run
   S.wbDay      the last day the welcome card showed (features/welcome)
   S.tipsSeen   [tip ids] the home tips this player has seen (tips/tips.js)
   S.prevWk     { id, pts, v } last finished week (already there; the solo "Jij, vorige week" row reads it) */

const LEVEL_LOCK_CACHE = 'omamj.levelLock';
try {
  const cached = JSON.parse(localStorage.getItem(LEVEL_LOCK_CACHE));
  if (Number.isSafeInteger(cached?.from) && cached.from >= 0 && typeof cached.message === 'string' && Number.isFinite(cached.t)) globalLevelLock = cached;
} catch (e) { }

async function loadLevelLock() {
  try {
    const events = Object.values(await dbGet('plays/cfg-global') || {});
    const cfg = playerCfg(events);
    const n = Number(cfg.blockedFrom);
    if (!Number.isSafeInteger(n)) return;
    const t = events.reduce((latest, e) => e?.k === 'cfg' && 'blockedFrom' in e ? Math.max(latest, Number(e.t) || 0) : latest, 0);
    if (t < (globalLevelLock?.t ?? 0)) return;
    const next = { from: Math.max(n, 0), message: n > 0 ? msgText(cfg).trim() : '', t };
    const changed = globalLevelLock?.from !== next.from || globalLevelLock?.message !== next.message;
    if (!changed && globalLevelLock.t === next.t) return;
    globalLevelLock = next;
    try { localStorage.setItem(LEVEL_LOCK_CACHE, JSON.stringify(next)); } catch (e) { }
    if (changed && curScreen === 'home') renderHome();
    if (changed && curScreen === 'levels') renderLevels();
  } catch (e) { }   // offline or older rules: keep the cached lock or the build's default
}

const totalStars = () => sum(S.stars) + sum(sunState().stars) + sum(S.daily) + S.bonusStars;   // (sunState: grandma/grandma.js, the sunny route)
function mainLevelStars(level) {
  return Math.min(3, Math.floor(Math.max(0, Number(S.stars[level]) || 0, Number(S.stars['L' + level]) || 0)));
}
function mainStars() {
  let total = 0;
  for (let level = 1; level < S.level; level++) total += mainLevelStars(level);
  return total;
}

function bumpStat(k, n = 1) { if (G && G.film) return;   // (the intro film counts nothing: js/intro.js)
  S.stats[k] = (S.stats[k] || 0) + n; }
// extra stars and points outside a level (tasks, chest, gift, streak); points also count for the week
function giveBonus(stars = 0, pts = 0) { S.bonusStars += stars; S.bonusPts += pts; }
// uses: features/shop/shop, rules, core/*, board, family/week, family/presence, rewards/*
/* Omajong — core/save: the saved progress (S) and its counters. */
'use strict';

const STORE = 'omamj.v1', CUR = 'omamj.cur';
const APP_VERSION = '2.0';
// (the one-time wipe of 2026-10-07 is gone from the code; its key omamj.reset stays in old saves and is ignored)

const defaults = ShopEconomy.econDefaults;
let savedProgress;
try { savedProgress = localStorage.getItem(STORE); } catch { }
const progress = ShopEconomy.loadAndMigrateSave(savedProgress);
let S = progress.S;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); return true; } catch (e) { return false; } };   // true when stored (the shop waits for it before a gift counts as paid)
if (progress.migrated) save();
// 2.02 save fields (old saves load without them): S.seen { <home button id>: 0 badge | 1 tapped, all, fam } (features/start/grow.js)

const LEVEL_LOCK_CACHE = 'omamj.levelLock';
try {
  const cached = JSON.parse(localStorage.getItem(LEVEL_LOCK_CACHE));
  if (Number.isSafeInteger(cached?.from) && cached.from >= 0 && typeof cached.message === 'string' && Number.isFinite(cached.t)) globalLevelLock = cached;
} catch (e) { }

async function loadLevelLock() {
  try {
    const events = Object.values(await dbGet('plays/cfg-global') || {});
    const cfg = playerCfg(events);
    const n = Number(cfg.blockedFrom);
    if (!Number.isSafeInteger(n)) return;
    const t = events.reduce((latest, e) => e?.k === 'cfg' && 'blockedFrom' in e ? Math.max(latest, Number(e.t) || 0) : latest, 0);
    if (t < (globalLevelLock?.t ?? 0)) return;
    const next = { from: Math.max(n, 0), message: n > 0 ? msgText(cfg).trim() : '', t };
    const changed = globalLevelLock?.from !== next.from || globalLevelLock?.message !== next.message;
    if (!changed && globalLevelLock.t === next.t) return;
    globalLevelLock = next;
    try { localStorage.setItem(LEVEL_LOCK_CACHE, JSON.stringify(next)); } catch (e) { }
    if (changed && curScreen === 'home') renderHome();
    if (changed && curScreen === 'levels') renderLevels();
  } catch (e) { }   // offline or older rules: keep the cached lock or the build's default
}

const totalStars = () => sum(S.stars) + sum(sunState().stars) + sum(S.daily) + S.bonusStars;   // (sunState: grandma/grandma.js, the sunny route)
function mainLevelStars(level) {
  return Math.min(3, Math.floor(Math.max(0, Number(S.stars[level]) || 0, Number(S.stars['L' + level]) || 0)));
}
function mainStars() {
  let total = 0;
  for (let level = 1; level < S.level; level++) total += mainLevelStars(level);
  return total;
}

function bumpStat(k, n = 1) { if (G && G.film) return;   // (the intro film counts nothing: js/intro.js)
  S.stats[k] = (S.stats[k] || 0) + n; }
// extra stars and points outside a level (tasks, chest, gift, streak); points also count for the week
function giveBonus(stars = 0, pts = 0) { S.bonusStars += stars; S.bonusPts += pts; }
