// uses: rules, lang, core/util, core/save, family/week, family/ranking
/* Oma's Mahjong — family/presence: who is online, uploading my score, my id. */
'use strict';

const THREE_DAYS = 3 * 86400000;
function presenceOf(e, now = Date.now()) {
  if (!isFam(e)) return null;
  const heartbeatAge = now - e.online;
  if (e.online > 0 && heartbeatAge >= 0 && heartbeatAge < 90000) return { online: true, text: tx('playerOnline') };

  const sentHeart = S.heartsOut?.[e.id];
  // A receipt records when we checked it. Its send time is the earliest the other player could have seen it.
  const seenHeartAtLeast = sentHeart?.seen ? Number(sentHeart.t) || 0 : 0;
  const last = Math.max(Number(e.online) || 0, Number(e.t) || 0,
    Number(S.heartsSeen?.[e.id]) || 0, seenHeartAtLeast);
  const age = now - last;
  if (last <= 0 || age < 0 || age > THREE_DAYS) return null;

  const minutes = Math.floor(age / 60000), hours = Math.floor(minutes / 60), days = Math.floor(hours / 24);
  const text = minutes < 5 ? tx('lastOnlineNow') : hours < 1 ? tx('lastOnlineMinutes', minutes)
    : days < 1 ? tx('lastOnlineHours', hours) : days === 1 ? tx('lastOnlineYesterday') : tx('lastOnlineDays', days);
  return { online: false, text };
}
function presenceSubHTML(presence, hasSubtitle = true) {
  if (!presence) return '';
  const { online, text } = presence;
  return `${hasSubtitle ? ' ' : ''}<span class="presence-sub">${hasSubtitle ? '· ' : ''}<span class="${online ? 'presence-text' : 'presence-last'}">${text}</span></span>`;
}

// scores/ as ranking entries: the old list of everyone (no families) and 🌐 Iedereen read it
function scoreEntries(data) {
  return Object.entries(data).filter(([id, v]) => v && typeof v.points === 'number' && !id.startsWith('test-') && !String(v.name || '').startsWith('test-') && !hiddenFromRanking(id, v.name))
    .map(([id, v]) => ({
      id, name: String(v.name || '?').slice(0, 24), avatar: String(v.avatar || '🙂').slice(0, 8),
      frame: String(v.frame || 'none').slice(0, 16), points: v.points, level: v.level || 1,
      wk: v.wk || '', wkPts: v.wkPts || 0, wkV: v.wkV || 0, online: Number(v.online) || 0, t: Number(v.t) || 0,
      stars: Number(v.stars) || 0, daily: v.daily || '', prevWk: v.prevWk || '', prevWkPts: v.prevWkPts || 0,
      ...(v.title ? { title: String(v.title).slice(0, 16) } : {}), ...(v.perfect === true ? { perfect: true } : {}), ...(v.sun === true ? { sun: true } : {}),
      ...(typeof v.fig === 'string' && v.fig ? { fig: v.fig.slice(0, 24) } : {}),
      ...(typeof v.dPts === 'string' && v.dPts ? { dPts: v.dPts.slice(0, 16) } : {}),
      ...(v.gp === 'oma' || v.gp === 'opa' ? { gp: v.gp } : {}),   // the oma/opa mark (grandma/grandma.js, 2.02 H)
      ...routeLevels(v),   // both routes' levels once both are played (the card shows both, 2026-12-19)
      ...(v.world === true ? { world: true } : {}),   // said yes to the list of everyone (🌐 Iedereen, 2026-12-19)
    }));
}
// the test app plays as a test- player: hidden from everyone's ranking (fetchOnline) and circles
function ensureId() { if (!S.pid) { S.pid = (IS_TEST_APP ? 'test-' : '') + 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); save(); } }
async function fetchOnline() {
  if (!DB_URL) return false;
  if (circlesOn()) return fetchCircleRanking();
  try {
    await dbAuthReady();
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 6000);
    const res = await fetch(dbUrl('scores'), { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(to);
    if (!res.ok) return false;
    const data = await res.json() || {};
    const list = scoreEntries(data);
    localStorage.setItem(LB_CACHE, JSON.stringify(list));
    raceRemember(list);   // the week history for the Stijger (family/race.js)
    S.lbOnlineAt = Date.now(); save();
    return true;
  } catch (e) { return false; }
}
/* 🌐 Iedereen (the owner 2026-12-19: "I think we want a global ranking as well"): everyone who said yes to it (S.world, their
   record says world: true). Read only while that list is on screen, at most every 5 minutes (scores/ is the whole game). */
const LBW_CACHE = 'omamj.lbw', WORLD_EVERY = 5 * 60000;
let worldReadAt = 0;
async function fetchWorld(force = false) {
  if (!DB_URL || (!force && Date.now() - worldReadAt < WORLD_EVERY)) return false;
  worldReadAt = Date.now();
  try {
    await dbAuthReady();
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 8000);
    const res = await fetch(dbUrl('scores'), { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(to);
    if (!res.ok) { worldReadAt = 0; return false; }
    localStorage.setItem(LBW_CACHE, JSON.stringify(scoreEntries(await res.json() || {}).filter(e => e.world)));
    return true;
  } catch (e) { worldReadAt = 0; return false; }
}
// Serialize score uploads and presence changes so a delayed win cannot undo a later hide.
let scoreQueue = Promise.resolve();
function queueScoreWrite(write) {
  scoreQueue = scoreQueue.then(write).catch(() => {});
  return scoreQueue;
}
// my figure's code, or '' (figure/wardrobe.js loads after this file)
const figCodeNow = () => typeof figCode === 'function' ? figCode() : '';
// both routes' levels (the next level to play on each), only once both routes are played: the card shows
// "⛰️ level 62 · 🌻 level 14" (the owner 2026-12-19: "We also want to see sunny and steep levels if both are played")
const myRouteLevels = () => S.level > 1 && sunLevel() > 1 ? { stLv: Math.min(100000, S.level), zLv: Math.min(100000, sunLevel()) } : {};
const routeLevels = v => Number(v.stLv) >= 1 && Number(v.zLv) >= 1 ? { stLv: Math.floor(Number(v.stLv)), zLv: Math.floor(Number(v.zLv)) } : {};
async function pushScore() {
  if (!DB_URL || !S.name) return;
  ensureId();
  const path = `scores/${S.pid}`, t = Date.now();
  const base = { name: S.name.slice(0, 24), avatar: (S.avatar || '😊').slice(0, 8), points: myPoints(), level: topLevel(), t };
  const v177 = { ...base, frame: (S.frame || 'none').slice(0, 12), wk: ensureWeek().id, wkPts: S.wk.pts, online: document.hidden ? 0 : t };
  const today = todayKey();
  const current = { ...v177, wkV: S.wk.v, title: (S.title || '').slice(0, 16), perfect: isPerfect() };
  const full = {
    // stars: every star she sees on her own screens (steep, sunny, daily, bonus: core/save.js totalStars); before 2026-12-19
    // the family saw only the steep stars, so a grandma on the sunny route looked starless (the owner: "fix it")
    ...current, frame: (S.frame || 'none').slice(0, 16), stars: Math.min(100000, totalStars()),
    daily: S.daily[today] ? today : '', prevWk: S.prevWk?.id || '', prevWkPts: Math.min(100000, S.prevWk?.pts || 0),
    ...(sunOnTop() ? { sun: true } : {}),   // the level is a sunny-route one (rules from 2026-12-15 know this field)
    ...(figCodeNow() ? { fig: figCodeNow() } : {}),   // my dressed figure (rules from 2026-12-16 know this field)
    dPts: raceDayCode(),   // today and my week points of today, "2026-12-17:40" (family/race.js; rules from 2.02 know this field)
    ...(gpOf(S) ? { gp: gpOf(S) } : {}),   // 👵/👴 when she said so herself (grandma/grandma.js; rules from 2.02 know this field)
    ...myRouteLevels(),   // both routes' levels once both are played (rules from 2026-12-19 know these fields)
    ...(S.world === true ? { world: true } : {}),   // in 🌐 Iedereen: only after her own yes (rules from 2026-12-19 know this field)
  };
  return queueScoreWrite(async () => {
    let r = await dbSend(path, full);
    // database rules from before 2.02 refuse "dPts" and "gp", from before the figure also "fig", from before the sunny route also "sun": send the rest
    // database rules from before 2026-12-19 refuse "stLv", "zLv" and "world": send without them
    if (!r.ok && ('stLv' in full || 'world' in full)) { const { stLv, zLv, world, ...rest } = full; r = await dbSend(path, rest); }
    if (!r.ok) { const { dPts, gp, stLv, zLv, world, ...rest } = full; r = await dbSend(path, rest); }
    if (!r.ok && full.fig) { const { fig, dPts, gp, stLv, zLv, world, ...rest } = full; r = await dbSend(path, rest); }
    if (!r.ok && full.sun) { const { sun, fig, dPts, gp, stLv, zLv, world, ...rest } = full; r = await dbSend(path, rest); }
    // older database rules only know fewer fields: fall back to the v1.77 set, then without online, then the basic ones
    if (!r.ok && !(await dbSend(path, current)).ok) {
      const old = await dbSend(path, v177);
      if (!old.ok) {
        const { online, ...legacy } = v177;
        const older = await dbSend(path, legacy);
        if (!older.ok) await dbSend(path, base);
      }
    }
    await pushCircleCards();
  });
}

function updatePresence(active = !document.hidden) {
  if (!DB_URL || !S.name || !S.pid || !navigator.onLine) return Promise.resolve();
  const path = `scores/${S.pid}`, t = Date.now(), online = active ? t : 0;
  // pushScore creates the record. A visit only edits activity on an existing score.
  return queueScoreWrite(async () => {
    await dbAuthReady();
    const ctl = new AbortController(), timeout = setTimeout(() => ctl.abort(), 6000);
    try {
      await fetch(dbUrl(path), {
        method: 'PATCH', body: JSON.stringify({ online, t }),
        headers: { 'Content-Type': 'application/json' }, keepalive: true, signal: ctl.signal,
      });
    } finally { clearTimeout(timeout); }
    await pushCircleCards({ online });
  });
}
