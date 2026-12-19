// uses: tiles, core/*, layouts, lang, board, specials, intro, settings, rewards/*, family/*, win
/* Oma's Mahjong — wiring: buttons, touch, app lifecycle and start-up. */
'use strict';

// ---------- wiring ----------
/* Easy tapping: always keep the tile under the finger, including blocked tiles.
   Only a tap in empty space can snap to the nearest free tile, within 6–10px.
   Every finger is handled on its own, so two tiles can be tapped at the same time. */
function pickTile(cx, cy) {
  if (!G) return -1;
  const br = $('#board').getBoundingClientRect();
  const x = cx - br.left, y = cy - br.top, pad = Math.min(10, Math.max(6, (G.tw || 50) * 0.16));
  let top = -1, topZ = -1, near = -1, nearZ = -1, nearD = Infinity;
  G.tiles.forEach((t, i) => {
    if (!G.alive[i] || !t.r) return;
    const r = t.r;
    if (x >= r.l && x <= r.l + r.w && y >= r.t && y <= r.t + r.h) { if (r.zi > topZ) { topZ = r.zi; top = i; } }
    else {
      const dx = Math.max(r.l - x, 0, x - r.l - r.w), dy = Math.max(r.t - y, 0, y - r.t - r.h);
      const d = dx * dx + dy * dy;
      if (d <= pad * pad && (d < nearD || (d === nearD && r.zi > nearZ)) && free(i)) { nearD = d; nearZ = r.zi; near = i; }
    }
  });
  return top >= 0 ? top : near;
}
$('#boardWrap').addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  const i = pickTile(e.clientX, e.clientY);
  const point = [Math.round(e.clientX), Math.round(e.clientY)];
  if (i >= 0) { e.preventDefault(); onTap(i, false, point); }
  else if (G && !G.done) replayMark('miss', point);
});
$('#btnPeek').onclick = () => helperTap('peek');
$('#btnUndo').onclick = () => helperTap('undo');
$('#btnRestart').onclick = () => {
  if (!G || G.done || G.busy) return;
  openModal(`<h2>${tx('restartTitle')}</h2>
    <p>${tx('restartText')}</p>
    <button class="big-btn play" id="rYes"><span class="bb-text"><b>${tx('restartYes')}</b></span></button>
    <button class="link-btn" id="rNo">${tx('restartNo')}</button>`, true);
  $('#rYes').onclick = () => { closeModal(); restart(); };
  $('#rNo').onclick = closeModal;
};
$('#btnHome').onclick = () => { saveCur(); if (G && !G.done) logLvl('pause'); show('home'); };
$('#btnPlay').onclick = () => startRoute(playSun());
$('#btnRoute').onclick = () => startRoute(!playSun());
$('#btnDaily').onclick = () => startDaily(todayKey());
$('#btnCalendar').onclick = () => { selDate = todayKey(); const n = new Date(); calY = n.getFullYear(); calM = n.getMonth(); show('daily'); };
$('#btnLevels').onclick = () => show('levels');
$('#btnShop').onclick = () => { if (freeHelperWaiting()) shopTab = 'hulpen'; show('shop'); };
$('#btnTrophies').onclick = () => show('trophies');
$('#btnRanking').onclick = () => { if (!S.name) askName(() => show('ranking')); else show('ranking'); };
$('#rankName').onclick = () => askName(() => renderRanking());
bindRankingNavigation();
$('#btnTasks').onclick = () => { renderTaskChip(); if (chestReady()) openChest(); else openTasks(); };
$('#btnSettings').onclick = openSettings;
$('#btnPlayDaily').onclick = () => startDaily(selDate);
$('#calPrev').onclick = () => { calM--; if (calM < 0) { calM = 11; calY--; } renderDaily(); };
$('#calNext').onclick = () => { calM++; if (calM > 11) { calM = 0; calY++; } renderDaily(); };
document.querySelectorAll('.back').forEach(b => b.onclick = () => show('home'));
document.addEventListener('click', e => { if (e.target.closest('button') && !e.target.closest('.tool')) { Sound.init(); Sound.button(); } }, true);
document.addEventListener('pointerdown', () => Sound.init(), { once: true });
addEventListener('resize', () => { if (curScreen === 'game') layoutBoard(); else fitTexts(document.getElementById(curScreen)); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { Sound.suspend(); if (curScreen === 'game') pauseClock(); }
  else { Sound.resume(); resumeClock(); if (curScreen === 'home') { if (applyUpdate()) return; renderHome(); checkHearts(); } checkUpdate(); loadCfg(); }
});

// Android back button (called from the native wrapper). Return true when handled.
window.handleBack = () => {
  if (introRun) return true;        // the intro film (js/intro.js) ends with its button
  if (!modalFree()) { if (modalClosable) closeModal(); return true; }
  if (curScreen === 'game') { saveCur(); show('home'); return true; }
  if (curScreen !== 'home') { show('home'); return true; }
  return false;
};

/* The Android test app only (owner, 19 Dec 2026: "Show me the test app in my theme I use on the normal app and with 1000
   coins"): once per TEST_SEED.v the test player gets at least `coins` coins and the owner's own look (owned and put on).
   Raise v to give it again. Never in the real app or a browser. Test: t_test_app.js.
   v2 (owner: "I don't have the same background then my normal account"): his phone's ranking screenshot of 19 Dec 12:15
   shows the Sterrennacht background ('night'), not the sunflower field. */
const TEST_SEED = { v: 2, coins: 1000, look: { tiles: 'sunflower', bg: 'night' } };
function testSeed(st = S) {
  if (!IS_TEST_APP || (Number(st.testSeed) || 0) >= TEST_SEED.v) return false;
  st.coins = Math.max(Math.floor(Number(st.coins) || 0), TEST_SEED.coins);
  for (const [cat, id] of Object.entries(TEST_SEED.look)) {
    st.owned = st.owned || {};
    if (!Array.isArray(st.owned[cat])) st.owned[cat] = [];
    if (!st.owned[cat].includes(id)) st.owned[cat].push(id);
    if (cat === 'tiles') st.theme = id; else st[cat] = id;
  }
  st.testSeed = TEST_SEED.v;
  save();
  return true;
}
testSeed();
Sound.setSfx(S.sfx); Sound.setMusic(S.music); Sound.applyAudio({ musicTrack: S.musicTrack });   // the equipped music and tile sounds
applyLang();
applyTheme();
applyBg();
applyEmoji();
/* A visit from omajong.nl in this same tab (the site keeps an anonymous visit number in sessionStorage, no cookie):
   when this start makes a brand-new player, the site's visit trail gets "new player" with the new player id, so the
   admin sees which player the visit became (the owner, 17 Dec 2026). Not for a moved player (?overzetten=) or the test app. */
function siteNewPlayer() {
  try {
    if (IS_TEST_APP || /[?&]overzetten=/.test(location.search) || !navigator.sendBeacon) return;
    const v = JSON.parse(sessionStorage.getItem('oj.visit') || 'null');
    if (!v || !/^[a-z0-9]{8,16}$/.test(v.v || '') || !(Date.now() - (v.last || 0) < 30 * 60000)) return;
    v.last = Date.now(); sessionStorage.setItem('oj.visit', JSON.stringify(v));
    const ua = navigator.userAgent || '', d = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop';
    navigator.sendBeacon(SITE_HIT, JSON.stringify({ v: v.v, a: Date.now() - (v.t0 || Date.now()), k: 'e', w: 'newplayer', l: S.lang === 'en' ? 'en' : 'nl', d, pid: S.pid }));
  } catch (e) { }
}
if (!S.pid) { ensureId(); siteNewPlayer(); }
ensureId();
/* Which players also visit omajong.nl (owner, 18 Dec 2026: "I want to know who of the app players visit the site",
   with no new app install): while the game is played (in the Android app, on an iPhone, in a browser) it tells the
   site counter at most once an hour that this player plays on this network. No visit, no count: the counter only keeps
   the network with the player (functions/lib/site.js, ops/site/playerIp), so a website visit from that same network
   shows the player's name on the dashboard. Not for the test app or a test browser. */
const APP_SEEN_MS = 3600000;
function appSeen() {
  try {
    if (IS_TEST_APP || !S.pid || !navigator.sendBeacon || (navigator.webdriver && !window.__hitTest)) return;
    if (Date.now() - (Number(localStorage.getItem('oj.appSeen')) || 0) < APP_SEEN_MS) return;
    localStorage.setItem('oj.appSeen', String(Date.now()));
    const ua = navigator.userAgent || '', d = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop';
    navigator.sendBeacon(SITE_HIT, JSON.stringify({ k: 'a', pid: S.pid, d, g: Auth.linked() ? 1 : 0 }));
  } catch (e) { }
}
appSeen();
document.addEventListener('visibilitychange', () => { if (!document.hidden) appSeen(); });
/* A family link: ?kring=CODE (an invite or a Familiepas code) or ?familie=nieuw|code|open (the website's family buttons).
   On an iPhone the home-screen game starts empty (it does not share Safari's storage), so there the link stays in the
   address and the manifest link goes: "Zet op beginscherm" then saves this very address, and the new icon opens with
   the code. That icon opens with it every time, so a home-screen game acts on a link only once; Safari once per tab. */
{ const code = Circles.codeFromUrl(location.href), door = code ? '' : Circles.doorFromUrl(location.href), link = code || door;
  if (link) {
    let fresh = true;
    if (Move.iosApp()) { fresh = !(S.linkSeen && S.linkSeen[link]); S.linkSeen = { ...(S.linkSeen || {}), [link]: 1 }; }
    else if (Move.iosSafari() && location.protocol === 'https:') {
      try { fresh = sessionStorage.getItem('omamj.link') !== link; sessionStorage.setItem('omamj.link', link); } catch (e) { }
      const m = document.querySelector('link[rel="manifest"]'); if (m) m.remove();
    } else try { history.replaceState(null, '', location.pathname); } catch (e) { }
    if (fresh && code) S.inviteCode = code;
    if (fresh && door) famDoor = door;
    save();
  } }
// (window.__mjBoot: tests wait for it, so a stuck gift is settled before they look at the wallet)
// (checkDeletion first: once the owner approved "delete my data" this phone starts over, features/circles/screen.js)
window.__mjBoot = fetchOnline().then(async ok => { if (ok && await checkDeletion() === 'done') return; if (ok && curScreen === 'home') renderHome(); checkHearts(); checkSentHearts(); if (ok) { checkPassed(); await resumeShopGift(); } maybeOfferInvite(); if (ok) await chalCheck().catch(() => false); if (!otherPopup('seat') && !otherPopup('joined') && !otherPopup('chal') && !otherPopup('famgoal') && !otherPopup('tester')) otherPopup('playtest'); setTimeout(() => ACCOUNT.need === 'play' ? maybeOfferGoogle() : otherPopup('google'), 1800); });   // (one "other" pop-up per open: features/welcome)
// back to the app after a while (phones keep it in memory): the same as opening it again
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (hiddenAt && Date.now() - hiddenAt > 10 * 60000) fetchOnline().then(ok => { if (ok) { checkPassed(); checkDeletion(); } });
});
startHeartStream();
updatePresence();
setInterval(() => { if (!document.hidden) updatePresence(); }, 30000);
setInterval(() => {
  if (!document.hidden && winFamilyRefresh && !modalFree() && $('#wNext')) fetchOnline().then(() => { if (winFamilyRefresh) winFamilyRefresh(); });
}, 15000);
document.addEventListener('visibilitychange', () => updatePresence());
addEventListener('pagehide', () => updatePresence(false));
addEventListener('online', () => updatePresence());
loadCfg();
// a heart can arrive any moment (the live stream can miss one): look again every half minute
setInterval(() => {
  if (document.hidden) return;
  checkHearts(); loadCfg();
  if (curScreen === 'home') checkSentHearts();
  if (curScreen === 'ranking' && modalFree()) renderRanking();
}, 30000);
document.body.classList.add('nonum');   // the classic tiles never show corner numbers (owner, 2026-11-26)
show('home');
Move.boot();   // the move to omasmahjong.nl (RULES.move.home): the old address points on, the new one takes the progress in (features/move)
remindBoot();   // reminders the player asked for (Android app only, features/remind)
// an Android app older than RULES.app.minShell must install the new app (core/update.js, the must-update screen)
setTimeout(mustWatch, 1200);
// an Android app from before 2.01: ask to install the new app over it (core/update.js appNudge), once the home screen is free
if (appNudgeDue()) { let tries = 0; const tryNudge = () => { if (!appNudge() && ++tries < 40) setTimeout(tryNudge, 1500); }; setTimeout(tryNudge, 2500); }
window.__mjReady = true;   // the boot script and the load-error banner look at this
// dashboard: app opened, and how long it stays on screen
let fgStart = Date.now();
logEvt('open', { lv: S.level, zl: sunLevel(), name: S.name || '', vw: innerWidth, vh: innerHeight, ...lookInfo() });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { logEvt('hide', { fg: Math.round((Date.now() - fgStart) / 1000), scr: curScreen, ...(curScreen === 'game' && G && !G.done ? lvInfo() : {}) }); if (curScreen === 'shop') shopVisitEnd('hide'); }
  else { fgStart = Date.now(); logEvt('show', { scr: curScreen }); if (curScreen === 'shop') shopVisitStart('back'); }
});
setInterval(flushLog, 60 * 1000);
// web / iPhone version: works offline once loaded, and can be put on the home screen
if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
// after an update reload (?v=<new>) the address goes back to plain play/, so a later start from the
// home screen opens the saved copy at once instead of asking the internet first (see sw.js)
if (/[?&]v=/.test(location.search) && history.replaceState) try { history.replaceState(null, '', location.pathname); } catch (e) { }
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
// iPhone in Safari: Safari may erase a site's saved progress after 7 days without a visit, and a home-screen
// game keeps its own storage, apart from Safari. So: ask at every start while the loss is small (level 5 or
// lower), once more after that, and tell later players how to take their progress along.
// why 'family': a family link of the website brought a new player here (circles/screen.js openFamilyDoor): the steps, and
// where the family is made afterwards. Returns whether the steps were shown.
function iosHomeTip(why = '') {
  if (!IS_IOS || standalone || location.protocol !== 'https:' || !(S.level <= 5 || !S.iosTip)) return false;
  if (why === 'family' && S.level > 5) return false;   // someone who plays on in Safari makes the family there
  if (curScreen !== 'home' || !modalFree()) return false;
  S.iosTip = true; save();
  openModal(`<div class="sun-big">📱</div><h2>${tx('iosTitle')}</h2>
    <p style="text-align:left;font-size:19px">${tx('iosSteps')}</p>
    ${why === 'family' ? `<p style="font-size:19px">${tx('iosFamily')}</p>` : `<p class="note small" style="color:#a33">${tx('iosNote')}</p>`}${S.level > 5 ? `<p class="note small">${tx('iosMove')}</p>` : ''}
    <button class="big-btn play" id="iosOk"><span class="bb-text"><b>${tx('gotIt')}</b></span></button>`, false);
  $('#iosOk').onclick = closeModal;
  return true;
}
setTimeout(() => otherPopup('ios'), 1500);
// ---------- self-update (see the boot script in index.html) ----------
// this version started fine: forget earlier failed starts
try { const c = JSON.parse(localStorage.getItem(CODE_KEY) || 'null'); if (c && c.v === window.__mjCode && c.fail) { c.fail = 0; localStorage.setItem(CODE_KEY, JSON.stringify(c)); } } catch (e) { }
setTimeout(checkUpdate, 2500);
setTimeout(() => { try { Tiles.warm(S.theme); } catch (e) { } }, 1200);   // the tile pictures, before the first level (tiles.js)
setInterval(checkUpdate, 60 * 1000);          // every minute while the app is open
// just updated between two levels: continue with the next level
if (S.afterUpdate) { const a = S.afterUpdate; S.afterUpdate = null; save(); setTimeout(() => { if (a.level) startRoute(!!a.sun, a.level); else if (a.chal && S.chalPend) chalSend(S.chalPend); else if (a.show && a.show !== 'home') show(a.show); toast(tx('updatedTo', shownVersion(APP_VERSION)), 2200); }, 300); }
// for the automated tests
window.__mj = { get G() { return G; }, S, startLevel, startSun, startDaily, onTap, Layouts, restart, pickTile, show, ranking, myPoints, showClimb, ensureTasks, taskProgress, openChest, openTasks, weekInfo, checkLastWeek, fetchHearts, maybeLucky, renderHome, sendHeart, pushScore, solveNow, canTake };
