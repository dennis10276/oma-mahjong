// uses: lang, core/*
/* Oma's Mahjong — self-update: newer game files are fetched from the website (see the boot script in index.html). */
'use strict';

/* Updates come from the website: newer game files are downloaded in the background,
   kept on the phone, and used from the next start (or right away on the home screen). */
// (the Android app: from the old address until the move to omajong.nl, RULES.move; the old address keeps
// publishing bundle.json for phones that were offline, so they too find the version that points them on)
const UPDATE_URL = (RULES.move.on ? RULES.move.home : RULES.move.old) + 'bundle.json';
const CODE_KEY = 'omamj.code';
const verNewer = (a, b) => { a = String(a).split('.'); b = String(b).split('.'); for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = +a[i] || 0, y = +b[i] || 0; if (x !== y) return x > y; } return false; };
let updateReady = false, lastUpdateCheck = 0, updating = false, webTarget = '';
const VERSION_URL = UPDATE_URL.replace('bundle.json', 'version.json');
async function checkUpdate() {
  if (location.protocol === 'https:') return checkWebUpdate();          // the web / iPhone version
  if (location.protocol !== 'file:' || updateReady || updating) return;   // the Android app
  // the test app: the newest test build's game files, the same way (testGet below); never the live game's
  if (IS_TEST_APP && !(window.OmaTest && OmaTest.shell)) return;
  if (Date.now() - lastUpdateCheck < 30 * 1000) return;
  lastUpdateCheck = Date.now();
  updating = true;
  try {
    // first a tiny file with just the newest version number, the big download only when needed
    const vv = IS_TEST_APP ? await testGet('version.json')
      : await fetch(VERSION_URL + '?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null);
    if (vv && (!verNewer(vv.v, window.__mjCode || APP_VERSION) || localStorage.getItem('omamj.badv') === vv.v)) return;
    // a test build with a different Android shell comes as a whole app (TestChannel.java asks to install it)
    if (IS_TEST_APP && (!vv || vv.shell !== OmaTest.shell())) return;
    const b = IS_TEST_APP ? await testGet('bundle.json')
      : await fetch(UPDATE_URL + '?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null);
    if (!b || !b.v || !Array.isArray(b.js) || !b.body || !b.css) return;
    if (!verNewer(b.v, window.__mjCode || APP_VERSION)) return;
    if (localStorage.getItem('omamj.badv') === b.v) return;   // this one did not start before: skip it
    localStorage.setItem(CODE_KEY, JSON.stringify({ v: b.v, css: b.css, body: b.body, js: b.js, fail: 0 }));
    updateReady = true;
    applyUpdate();
  } catch (e) { } finally { updating = false; }
}
/* The test app (android/src/debug/.../TestChannel.java): its files are on the GitHub release "test-next", which a page
   cannot fetch itself (no CORS), so the app fetches them: OmaTest.fetch(id, name) answers window.__omaTestDone(id, text). */
const testWaiting = {};
let testAsked = 0;
window.__omaTestDone = (id, text) => { const done = testWaiting[id]; delete testWaiting[id]; if (done) done(text); };
function testGet(name) {
  return new Promise(res => {
    const id = ++testAsked;
    testWaiting[id] = text => { try { res(text ? JSON.parse(text) : null); } catch (e) { res(null); } };
    try { OmaTest.fetch(id, name); } catch (e) { delete testWaiting[id]; res(null); }
  });
}
// web / iPhone: the newest files are on the website, a reload is enough
async function checkWebUpdate() {
  if (updateReady || updating || Date.now() - lastUpdateCheck < 30 * 1000) return;
  lastUpdateCheck = Date.now(); updating = true;
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const vv = r.ok ? await r.json() : null;
    if (vv && verNewer(vv.v, APP_VERSION)) { webTarget = vv.v; updateReady = true; applyUpdate(); }
  } catch (e) { } finally { updating = false; }
}
// switch to the new version, but never in the middle of a level or a pop-up
function applyUpdate() {
  if (!updateReady || curScreen !== 'home' || !modalFree()) return false;
  updateReady = false;
  toast(tx('newVersion'), 1500);
  // web: a new address (?v=...), so the browser surely fetches the new index.html and not a kept copy
  setTimeout(() => webTarget ? location.replace(location.pathname + '?v=' + webTarget) : location.reload(), 1300);
  return true;
}

/* The Android app itself (its icon, its name, the invite links that open it) only changes when the player installs a
   new APK: the game updates above never touch it. An app from before 2.01 lacks Android.installer(), so it is old:
   ask once, and again a week later while it stays old, to install the new app over it (progress stays: the same app
   with the same key). Not in the Play build (from 2.01 on, Play installs always have it) and not in the test app. */
// the new app icon, inside the code: an app from before 2.01 runs this code with its own old files around it, and a
// picture it lacks would break (2.01.2 on the owner's phone: an empty box and the load-error bar)
const APP_ICON = 'data:image/jpeg;base64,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DNffb87HJJyj8cJL5N/lc0vE1yLzx9bBTlba0kk/F3Cj9FNbsU+IxzXD6BDqE99datqpQXV1tURp92GNc7VH510/2jC4zXzOaYuM6zUXdL+vzPTy+hL2fNJWbd9fuX4JGg1xz1orKa5560V5/tzu9kZyXPvUyXPvWKtz71Ktz7157izusbQuM8E0ZRuuKyVufepVuves2mPlRpjYOwp4kUVmi696cLnPepfMPlRpCYCj7RWd9o96PtHvSsw5TR+0UfaKzvtHvR9o96LMOU0TPmmF1NUPtHvSG596dmHKXHWM9QKgeKPPQVXa696ja596tc3cTgi4rqnTimtc+9UGufeomufeqSYuUvm4560VmG5560VfKxWM1bj3qVbn3rHW496kFx710OBokbC3PvTxc+9Y4uPeni596h0xmwLn3p4uvescXPvThc+9S6Y7GuLr3pftXvWQLn3pftPvS9mM1vtXvR9q96yftPvSfafel7MDWN17003XvWUbn3pDc+9UqYWNM3PvUbXPvWabn3ppufeqVMRom596ia496oG496ja496pQJaNA3HvRWYbj3oq+QViiHb1p4dvWiitmUPDt604O3rRRUsaHB29advb1ooqRiiRvWlDt60UUhhvb1pPMb1oopAIXb1pC7etFFUIaXb1ppdvWiimgGF29aYZG9aKKpEjTI3rRRRVCP/Z';
const APP_NUDGE = { againDays: 7, apk: () => RULES.move.site + 'Omajong.apk' };
const oldAndroidApp = () => location.protocol === 'file:' && !IS_TEST_APP && typeof window.Android === 'object' && !!window.Android
  && typeof window.Android.installer !== 'function';
function appNudgeDue(now = Date.now()) {
  return oldAndroidApp() && !(Number(S.appNudge) > now - APP_NUDGE.againDays * 864e5);
}
function appNudge() {
  if (!appNudgeDue() || curScreen !== 'home' || !modalFree() || topLevel() < 2 || $('#mustUpdate')) return false;
  S.appNudge = Date.now(); save();
  logEvt('app_nudge', {});
  openModal(`<div style="text-align:center"><img src="${APP_ICON}" alt="" style="width:88px;height:88px;border-radius:20px;box-shadow:0 4px 12px rgba(0,0,0,.18)"></div>
    <h2>${tx('appNewTitle')}</h2><p>${tx('appNewText')}</p>
    <button class="big-btn play" id="anGo"><span class="bb-text"><b>${tx('appNewGo')}</b></span></button>
    <p class="note small">${tx('appNewSafe')}</p>
    <button class="link-btn" id="anLater">${tx('appNewLater')}</button>`, true);
  $('#anLater').onclick = closeModal;
  $('#anGo').onclick = () => { logEvt('app_nudge_go', {}); closeModal(); setTimeout(() => location.assign(APP_NUDGE.apk()), 150); };
  return true;
}

/* The new app is a must (owner, 2026-12-17: "make the players forcefully download the new APK"). An Android app whose
   own number is below RULES.app.minShell gets a full screen without a way round it, until the new app is installed
   over it (progress stays: the same app with the same key). Rules that keep it safe:
   - Only once the new APK is really on the website. A release puts the game live first and the APK a few minutes
     later; a phone that asked in between would download the old app again and stay locked. So the website says which
     APK it serves (apk.json, written next to the APK by the APK workflow and copied by the website build), and the
     screen only comes when that number is high enough. No answer (offline, no file yet): play goes on, ask again later.
   - Never in the middle of a level (the clock would run under it): it waits until the level is left.
   - Not in a browser or on an iPhone (no app to install), not in the test app (it updates itself), and not in an app
     from Google Play (Play updates it, and the website's APK has another key there). */
const shellCode = () => { try { return typeof window.Android.shellCode === 'function' ? Number(window.Android.shellCode()) || 0 : 0; } catch (e) { return 0; } };
const appFromPlay = () => { try { return typeof window.Android.installer === 'function' && window.Android.installer() === 'com.android.vending'; } catch (e) { return false; } };
const mustUpdateApp = () => !!RULES.app.must && location.protocol === 'file:' && !IS_TEST_APP && typeof window.Android === 'object' && !!window.Android
  && !appFromPlay() && shellCode() < RULES.app.minShell;
const APK_INFO_URL = () => RULES.move.site + 'apk.json';
let mustAsked = 0, mustReady = false;
async function checkMustUpdate() {
  if (!mustUpdateApp() || $('#mustUpdate')) return false;
  if (!mustReady) {
    if (Date.now() - mustAsked < 60 * 1000) return false;
    mustAsked = Date.now();
    try {
      const r = await fetch(APK_INFO_URL() + '?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok || !(Number((await r.json()).code) >= RULES.app.minShell)) return false;
    } catch (e) { return false; }
    mustReady = true;
  }
  if (curScreen === 'game') return false;   // after the level: mustWatch asks again
  showMustUpdate();
  return true;
}
function showMustUpdate() {
  if ($('#mustUpdate')) return;
  logEvt('app_must', { code: shellCode() });
  const d = document.createElement('div');
  d.id = 'mustUpdate'; d.className = 'must-update';
  d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
  d.innerHTML = `<div class="mu-box"><img class="mu-icon" src="${APP_ICON}" alt="">
    <h1>${tx('mustTitle')}</h1><p class="mu-lead">${tx('mustText')}</p>
    <p class="mu-safe">${tx('mustSafe')}</p>
    <ol class="mu-steps"><li><span>${tx('mustStep1')}</span></li><li><span>${tx('mustStep2')}</span></li><li><span>${tx('mustStep3')}</span></li></ol>
    <p class="mu-allow">${tx('mustAllow')}</p>
    <button class="big-btn play" id="muGo"><span class="bb-text"><b>${tx('mustGo')}</b></span></button>
    <p class="mu-help">${tx('mustHelp')}</p></div>`;
  document.body.appendChild(d);
  if (!modalFree() && modalClosable) closeModal();
  $('#muGo').onclick = () => { logEvt('app_must_go', {}); location.assign(APP_NUDGE.apk()); };
}
// asks at the start, when the player comes back to the app, when a level is left, and every few minutes in between
function mustWatch() {
  if (!mustUpdateApp()) return;
  checkMustUpdate();
  setInterval(checkMustUpdate, 20 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { mustAsked = 0; checkMustUpdate(); } });
}

