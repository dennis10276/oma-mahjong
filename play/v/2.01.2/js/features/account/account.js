// uses: core/* (Auth, S, save, dbUrl), rules (GOOGLE_CLIENT_ID, ACCOUNT), lang, restore/restore (buildRestoredSave, totalStarsOf)
/* Google login (owner, 2026-12-14: "at launch players log in with Google"; iPhone stays a web app where the player's
   name is the account).

   Google is added to the invisible account a phone already has (core/auth.js, Auth.google): the player id, its
   database records and everything in them stay as they are. What it adds: on a new phone, or after the app was
   removed, "Doorgaan met Google" brings the player back by itself, without a restore code from the dashboard.

   Where the Google ID token comes from:
   - Android app: Credential Manager (android/.../GoogleLogin.java) through window.Android.googleSignIn; the answer
     comes back as window.googleEvent(json). Google does not allow its login page inside a WebView, so no web login there.
   - A browser (iPhone, web): a full-page trip to Google and back (OpenID Connect, response_type=id_token), no popup and
     no Firebase SDK. Needs the game's address in the OAuth client's "Authorized redirect URIs".

   How much it is needed: ACCOUNT.need in rules.js ('optional' | 'circles' | 'play'). Off while GOOGLE_CLIENT_ID is ''. */
'use strict';

const GLOGIN_KEY = 'omamj.glogin';
const gApp = () => typeof window.Android === 'object' && !!window.Android && typeof window.Android.googleSignIn === 'function';
const gWeb = () => !gApp() && ACCOUNT.web && (location.protocol === 'https:' || location.hostname === '127.0.0.1');   // (127.0.0.1: tests)
const googleOn = () => !!GOOGLE_CLIENT_ID && Auth.on() && (gApp() || gWeb());
const gNeeded = kind => googleOn() && gApp() && !Auth.linked() && (ACCOUNT.need === 'play' || (ACCOUNT.need === 'circles' && kind === 'circles'));
let gWait = null;   // the Android answer we are waiting for: { resolve }

// ---------- getting a Google ID token ----------
function googleToken(quiet) {
  if (gApp()) {
    return new Promise(resolve => {
      gWait = { resolve };
      try { window.Android.googleSignIn(GOOGLE_CLIENT_ID, quiet ? 'offer' : 'button'); }
      catch (e) { gWait = null; resolve({ type: 'error', msg: 'bridge' }); }
    });
  }
  // a browser: off to Google; the page comes back with #id_token=... (gReturn below)
  const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  const pend = { state: rnd(), nonce: rnd(), t: Date.now() };
  try { localStorage.setItem(GLOGIN_KEY, JSON.stringify(pend)); } catch (e) { }
  const q = new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: gRedirect(), response_type: 'id_token', scope: 'openid email',
    nonce: pend.nonce, state: pend.state, prompt: 'select_account' });
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
  return new Promise(() => { });   // the page leaves
}
// the address Google sends the player back to: the game's own page, without index.html, ?query or #hash
const gRedirect = () => location.origin + location.pathname.replace(/index\.html$/, '');
window.googleEvent = function (json) {
  let e = {}; try { e = typeof json === 'string' ? JSON.parse(json) : json || {}; } catch (x) { }
  const w = gWait; gWait = null;
  if (w) w.resolve(e);
};
// back from Google in a browser: take the token out of the address at once (it must not stay in the history)
function gReturn() {
  if (!/[#&]id_token=/.test(location.hash) && !/[#&]error=/.test(location.hash)) return null;
  const h = new URLSearchParams(location.hash.slice(1));
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
  let pend = null; try { pend = JSON.parse(localStorage.getItem(GLOGIN_KEY)); localStorage.removeItem(GLOGIN_KEY); } catch (e) { }
  if (!pend || h.get('state') !== pend.state || Date.now() - pend.t > 15 * 60000) return { type: 'error', msg: 'state' };
  if (h.get('error')) return { type: 'cancel' };
  const tok = h.get('id_token') || '';
  let nonce = '';
  try { nonce = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).nonce; } catch (e) { }
  if (nonce !== pend.nonce) return { type: 'error', msg: 'nonce' };
  return { type: 'token', token: tok };
}

// ---------- logging in ----------
/* then(ok): ok = this phone is now saved with Google (or switched to the player of that Google account) */
/* answers true, false, or 'kept' (the player chose to keep this phone's player over the Google account's) */
async function googleLogin(then, quiet = false) {
  const ev = await googleToken(quiet);
  return googleFinish(ev, then);
}
async function googleFinish(ev, then) {
  const done = ok => { if (then) then(ok); return ok; };
  if (!ev || ev.type !== 'token') {
    logEvt('google', { r: ev && ev.type === 'cancel' ? 'cancel' : ev && ev.type === 'none' ? 'none' : 'err', why: ev && ev.msg ? String(ev.msg).slice(0, 40) : undefined });
    if (ev && ev.type === 'none') toast(tx('gNone'), 3500);
    else if (!ev || ev.type !== 'cancel') toast(tx('gFail'), 3500);
    return done(false);
  }
  toast(tx('gBusy'), 1500);
  const r = await Auth.google(ev.token);
  if (r.ok) {
    logEvt('google', { r: 'ok' });
    toast(tx('gSaved'), 3000);
    try { pushScore(); } catch (e) { }
    return done(true);
  }
  if (r.other) {
    if (r.other.pid && r.other.pid === S.pid) { Auth.useOther(r.other); logEvt('google', { r: 'same' }); toast(tx('gSaved'), 3000); return done(true); }
    if (!r.other.pid) { logEvt('google', { r: 'empty' }); toast(tx('gEmpty'), 5000); return done(false); }
    return gSwitch(r.other, then);
  }
  logEvt('google', { r: 'err', why: String(r.err || '').slice(0, 40) });
  toast(tx(r.err === 'offline' ? 'gOffline' : 'gFail'), 3500);
  return done(false);
}

// that Google account already plays on another phone (or played before the app was removed): take that player over?
async function gSwitch(other, then) {
  const get = async path => { try { const x = await fetch(`${DB_URL}/${path}.json?auth=${encodeURIComponent(other.acct.tok)}`, { cache: 'no-store' }); return x.ok ? x.json() : null; } catch (e) { return null; } };
  const [score, plays, cfg] = await Promise.all([get(`scores/${other.pid}`), get(`plays/${other.pid}`), get(`plays/${cfgKey(other.pid)}`)]);
  if (!score) { toast(tx('gFail'), 3500); if (then) then(false); return false; }
  const keep = { sfx: S.sfx, music: S.music, musicShuffle: !!S.musicShuffle, vibrate: S.vibrate, highlight: S.highlight, nums: S.nums, lang: S.lang, seenSp: S.seenSp, seenTray: S.seenTray, seenDown: S.seenDown };
  const next = buildRestoredSave(other.pid, score, Object.values(plays || {}), playerCfg(Object.values(cfg || {})), keep);
  const mine = topLevel() > 1 && S.pid !== other.pid;
  openModal(`<h2>${tx('rcFound', esc(next.name))}</h2>
    <p style="font-size:40px;margin:6px 0">${esc(next.avatar)}</p>
    <p>${tx('rcWhat', topLevel(next), totalStarsOf(next))}</p>
    ${mine ? `<p style="color:#a33">${tx('rcReplace', topLevel())}</p>` : ''}
    <button class="big-btn play" id="gsYes"><span class="bb-text"><b>${tx('rcYes')}</b></span></button>
    <button class="link-btn" id="gsNo">${tx('gKeepHere')}</button>`, false);
  return new Promise(resolve => {
    $('#gsNo').onclick = () => { closeModal(); logEvt('google', { r: 'kept' }); toast(tx('gNotSaved'), 4000); if (then) then(false); resolve('kept'); };
    $('#gsYes').onclick = () => {
      $('#gsYes').disabled = true; modalOnClose = null;
      Auth.useOther(other);
      Object.keys(S).forEach(k => delete S[k]);
      Object.assign(S, next);
      clearCur(); G = null;
      if (!save()) { toast(tx('rcFail')); resolve(false); return; }
      try { logEvt('google', { r: 'switch', lv: S.level }); flushLog(); } catch (e) { }
      setTimeout(() => location.reload(), 400);
      resolve(true);
    };
  });
}

// ---------- on screen ----------
// the pop-up that asks for Google. need: true = cannot be put off (ACCOUNT.need 'play'), unless Google fails on this phone
function askGoogle(then, need = false) {
  let failed = false;
  const draw = () => {
    openModal(`<div class="sun-big">🔐</div><h2>${tx(need ? 'gNeedTitle' : 'gTitle')}</h2>
      <p>${tx('gWhy')}</p>
      <p class="note small">${tx('gPrivacy')}</p>
      <button class="big-btn play" id="gGo"><span class="bb-text"><b>${tx('gGo')}</b></span></button>
      ${!need || failed ? `<button class="link-btn" id="gLater">${tx(need ? 'gWithout' : 'notNow')}</button>` : ''}`, !need);
    $('#gGo').onclick = async () => {
      $('#gGo').disabled = true;
      const ok = await googleLogin(null);
      if (ok === true) { closeModal(); if (then) then(true); return; }
      if (ok === 'kept') { if (then) then(false); return; }   // (that pop-up is already closed)
      failed = true; draw();
    };
    if ($('#gLater')) $('#gLater').onclick = () => {
      closeModal();
      if (need) { S.gSkip = Date.now(); save(); logEvt('google', { r: 'without' }); }
      if (then) then(false);
    };
  };
  draw();
}
// the circles (and the Familiepas) on Android when ACCOUNT.need is 'circles': Google first
function googleGate(kind, then) {
  if (!gNeeded(kind)) return then();
  askGoogle(ok => { if (ok) then(); }, false);
}
// the Android app offers Google once, on the home screen, from level ACCOUNT.offerFrom (also to today's players after the update)
function maybeOfferGoogle() {
  if (!googleOn() || !gApp() || Auth.linked() || curScreen !== 'home' || !modalFree()) return false;
  if (ACCOUNT.need === 'play') { if (S.gSkip) return false; askGoogle(null, true); return true; }
  if (S.gOffer || topLevel() < ACCOUNT.offerFrom || needsName()) return false;
  S.gOffer = Date.now(); save();
  logEvt('google', { r: 'offer' });
  askGoogle(null, false);
  return true;
}
// a line for the settings pop-up
function googleSettingsHTML() {
  if (!googleOn()) return '';
  if (Auth.linked()) return `<p class="note small g-saved">${tx('gSavedAs', esc(Auth.googleEmail()))}</p>`;
  return `<button class="btn2 g-save" id="mGoogle">${tx('gSettings')}</button>`;
}
function bindGoogleSettings() {
  if ($('#mGoogle')) $('#mGoogle').onclick = () => { closeModal(); googleLogin(ok => { if (ok && curScreen === 'home') renderHome(); }); };
}
// the name screen of a new player: "I already play" can also be Google
function googleNameHTML() { return googleOn() ? `<button class="btn2 g-save" id="nmGoogle">${tx('gHaveAccount')}</button>` : ''; }

// back from Google in a browser: finish once the game is on screen
(function () {
  const ev = gReturn();
  if (!ev) return;
  const go = () => window.__mjReady ? googleFinish(ev) : setTimeout(go, 200);
  setTimeout(go, 300);
})();
