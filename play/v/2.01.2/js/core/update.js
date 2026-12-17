// uses: lang, core/*
/* Omajong — self-update: newer game files are fetched from the website (see the boot script in index.html). */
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
/* The test app (android/src/debug/.../TestChannel.java): its files are on the GitHub release "test-app", which a page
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
const APP_NUDGE = { againDays: 7, apk: () => RULES.move.site + 'Omajong.apk' };
const oldAndroidApp = () => location.protocol === 'file:' && !IS_TEST_APP && typeof window.Android === 'object' && !!window.Android
  && typeof window.Android.installer !== 'function';
function appNudgeDue(now = Date.now()) {
  return oldAndroidApp() && !(Number(S.appNudge) > now - APP_NUDGE.againDays * 864e5);
}
function appNudge() {
  if (!appNudgeDue() || curScreen !== 'home' || !modalFree() || topLevel() < 2) return false;
  S.appNudge = Date.now(); save();
  logEvt('app_nudge', {});
  openModal(`<div style="text-align:center"><img src="icons/icon192.png" alt="" style="width:88px;height:88px;border-radius:20px;box-shadow:0 4px 12px rgba(0,0,0,.18)"></div>
    <h2>${tx('appNewTitle')}</h2><p>${tx('appNewText')}</p>
    <button class="big-btn play" id="anGo"><span class="bb-text"><b>${tx('appNewGo')}</b></span></button>
    <p class="note small">${tx('appNewSafe')}</p>
    <button class="link-btn" id="anLater">${tx('appNewLater')}</button>`, true);
  $('#anLater').onclick = closeModal;
  $('#anGo').onclick = () => { logEvt('app_nudge_go', {}); closeModal(); setTimeout(() => location.assign(APP_NUDGE.apk()), 150); };
  return true;
}

