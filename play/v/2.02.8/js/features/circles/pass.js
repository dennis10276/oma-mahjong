// uses: core/* (S, save, toast, esc, openModal, closeModal, $, logEvt, DB_AUTH), core/auth, rules, lang,
//       grandma (careMode), circles/circles, circles/screen (circleData, syncCircles, fetchCircleRanking, inviteCode, dateText)
/* Oma's Mahjong — the Familiepas: one year of ranking for a circle that needs it (an 'extra' circle after its
   free week). EUR 19.99, paid once, stops by itself. It belongs to the circle, not to the buyer's phone, so
   everyone in the circle has it on Android, iPhone and the computer.

   Two ways to pay, never both on one device:
   - In the Android app: Google Play Billing (the app's PassBilling.java through window.Android). Play's rules
     forbid pointing to any other way to pay from the app, so the app never mentions the website.
   - In a browser (iPhone, iPad, computer): the Oma's Mahjong website with Mollie (RULES.circles.passUrl ?c=<invite code>).
   The phone never writes the pass itself: the server checks every payment (source/functions) and writes
   circles/<cid>/pass. The game only reads it back (Circles.state).
   Off until RULES.circles.pass; never shown in grandma mode. */
'use strict';

const PASS_BUY_WITHIN = 60 * 864e5;                           // the next year can be bought in the last 60 days
const passInApp = () => typeof window.Android === 'object' && !!window.Android;
const passBridge = () => passInApp() && typeof window.Android.passBuy === 'function';
/* Installed from Google Play? Only then does the app sell through Play, and only then must it never point to the
   website (Play's payments rule). The APK from the website pays on the website like a browser does. An app without
   the installer() bridge (2.0 and older) never came from Play: none was on Play yet. */
const passFromPlay = () => { try { return passInApp() && typeof window.Android.installer === 'function' && window.Android.installer() === 'com.android.vending'; } catch (e) { return false; } };
let passInfo = { ready: false, price: '', soloReady: false, soloPrice: '' }, passOpen = null;  // passOpen: the circle whose pass screen is showing

/* What the pass screen can offer for circle c now:
   'free' (the legacy family ranking), 'ahead' (runs longer than 60 days), 'buy' or 'renew'.
   A founder or launch family (free for good) can take the pass too: no ads and the family avatars (room for 24 only with a lifetime 'big')
   (the owner, 16 Dec 2026: the buyer puts the pass on the free family, or on another family of their own). */
function passOption(c, now = Date.now()) {
  if (!c || !['extra', 'founder', 'launch'].includes(c.kind)) return { id: 'free' };
  if (Circles.isLife(c)) return { id: 'life' };
  const until = Number(c.pass && c.pass.until) || 0;
  if (until - now > PASS_BUY_WITHIN) return { id: 'ahead', until, from: until - PASS_BUY_WITHIN };
  return { id: until > now ? 'renew' : 'buy', until };
}
// a short, stable stand-in for the player id that Google may see (its fraud checks only need it to be the same)
function passAccount(pid) {
  let h = 0x811c9dc5;
  for (const ch of String(pid || '')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'p' + h.toString(36);
}

const familyPass = {
  on: () => passSale() && !careMode(),   // (circles/screen.js: RULES.circles.pass or the live switch sale/pass)
  // is the pass on sale? (an extra circle may then be started; its free week comes first)
  available: () => familyPass.on(),
  // how this device pays: 'play' (the app), 'web' (a browser), '' (an app too old for the pass, or not on sale)
  way: () => !familyPass.on() ? '' : passFromPlay() ? (passBridge() ? 'play' : '') : (RULES.circles.passUrl ? 'web' : ''),
  price: () => familyPass.way() === 'play' ? passInfo.price : tx('passPriceWeb'),
  offer(cid, c) {
    if (!familyPass.on() || !cid || !c) { openModal(`<h2>${tx('passTitle')}</h2><p>${tx('passSoon')}</p><button class="big-btn play" id="psOk"><span class="bb-text"><b>${tx('gotIt')}</b></span></button>`); $('#psOk').onclick = closeModal; return; }
    passOpen = cid;
    passScreen(cid, c);
    if (familyPass.way() === 'play' && !passInfo.ready) window.Android.passConnect();
  },
};

// the Familiepas+ (lifetime, 24 places or 3 families of 8) is on sale: fewer than 250 places taken (owner, 17 Dec 2026)
const plusOnSale = () => founderCountFresh && Circles.placesLeft(circleData.f) > 0;
function passScreen(cid, c, note = '') {
  const opt = passOption(c), way = familyPass.way(), price = familyPass.price();
  const has = opt.id !== 'life' && opt.until > Date.now() ? `<p class="note">${tx('passHas', dateText(opt.until))}</p>` : '';
  // until player 250 every pass is for life (the owner, 16 Dec 2026); the website lets the buyer choose: room for 24 or 2 more families
  const lifeNow = opt.id !== 'life' && opt.id !== 'free' && plusOnSale();
  // the countdown (the owner, 17 Dec 2026: "a countdown ... so it's clear and there is urgency"): the real count of the
  // first 250 places, the same founders/count that ends lifetime sales on the server (ledger.lifeOnSale)
  // short and to the core (the owner, 17 Dec 2026: "very unclear and very long"): what you have now, three ticks, the countdown, buy
  const ticks = lifeNow ? ['passTickNoAds', way === 'play' ? 'passTick24Play' : 'passTick24', 'passTickOnce']
    : opt.id === 'free' || opt.id === 'life' ? [] : ['passTickYear', 'passTick8', 'passTickPay'];
  let action = ticks.length ? `<ul class="pass-ticks">${ticks.map(k => `<li>${tx(k)}</li>`).join('')}</ul>` : '';
  if (lifeNow) action += `<p class="pass-count">${tx('passLifeCount', Circles.placesLeft(circleData.f))}</p>`;
  if (opt.id === 'free') action = `<p class="note">${tx('passFreeCircle')}</p>`;
  else if (opt.id === 'life') action = `<p class="note">${tx('passLifeHas')}</p>`;
  else if (opt.id === 'ahead') action += `<p class="note">${tx('passNextFrom', dateText(opt.from))}</p>`;
  else if (!way) action += `<p class="note">${tx(passFromPlay() ? 'passUpdateApp' : 'passSoon')}</p>`;
  else if (way === 'play' && !passInfo.ready) action += `<p class="note">${tx('passBusy')}</p>`;
  else action += `<button class="big-btn gold" id="psBuy"><span class="bb-text"><b>${tx(lifeNow ? 'passBuyPlusPrice' : opt.id === 'renew' ? 'passRenew' : 'passBuyPrice', String(price).replace(/ /g, '\u00a0'))}</b></span></button>
    ${way === 'web' ? `<p class="note small">${tx('passWeb')}</p>` : ''}`;
  const freeEnd = Circles.freeEnd(c);
  const now = freeEnd > Date.now() ? `<p>${tx('passFreeNow', dateYear(freeEnd))}</p>` : '';
  openModal(`<h2>${tx(lifeNow ? 'passTitlePlus' : 'passTitle')}</h2>
    ${now}${has}${action}
    <div class="heart-error" id="psMsg" role="status"${note ? '' : ' hidden'}>${esc(note)}</div>
    <button class="link-btn" id="psClose">${tx('close')}</button>`, true, null, 'circles-panel');
  $('#psClose').onclick = () => { passOpen = null; closeModal(); };
  if ($('#psBuy')) $('#psBuy').onclick = () => passBuy(cid, c);
}
/* "2 more families" of a lifetime pass: put one on a family of my own (the server checks and writes it). */
async function passUseLife(cid) {
  if (!RULES.circles.passApi) return null;
  try {
    await Auth.ready();
    if (!DB_AUTH) return null;
    const r = await fetch(`${RULES.circles.passApi}/life`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${DB_AUTH}` }, body: JSON.stringify({ cid }),
    });
    const j = r.status >= 500 ? null : await r.json().catch(() => null);
    if (j && j.state === 'granted') {
      logEvt('life_used', { cid });
      await fetchCircleRanking();
      if (curScreen === 'ranking') renderRanking();
      toast(tx('passLifeUsed'), 4000);
    }
    return j;
  } catch (e) { return null; }
}
const lifeLeft = () => Number(circleData.credits) || 0;

/* A Familiepas bought on the website without a family gives a pass code (the owner, 16 Dec 2026). Typed under
   Family > Enter code, it goes on a new family or on one of my own (the server checks and writes it). */
async function passCheckCode(code) {
  if (!RULES.circles.passApi) return null;
  try { const r = await fetch(`${RULES.circles.passApi}/voucher?code=${encodeURIComponent(code)}`); return r.status === 404 ? { found: false } : r.ok ? await r.json() : null; } catch (e) { return null; }
}
async function passRedeem(code, cid) {
  try {
    await Auth.ready();
    if (!DB_AUTH) return null;
    const r = await fetch(`${RULES.circles.passApi}/redeem`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${DB_AUTH}` }, body: JSON.stringify({ code, cid }),
    });
    const j = r.status >= 500 ? null : await r.json().catch(() => null);
    if (j && j.state === 'granted') {
      logEvt('pass_code_used', { cid });
      await fetchCircleRanking();
      if (curScreen === 'ranking') renderRanking();
      toast(tx('passCodeDone'), 4000);
    } else toast(tx(j && j.state === 'used' ? 'passCodeUsed' : 'passCodeFail'), 4000);
    return j;
  } catch (e) { toast(tx('passCodeFail'), 4000); return null; }
}
function offerPassCode(code, v) {
  if (v.used || v.void) { toast(tx('passCodeUsed'), 4000); return; }
  const mine = myCircleIds().filter(id => { const c = circleData.list[id]; return c && c.owner === S.pid && c.kind !== 'legacy' && !Circles.isLife(c); });
  openModal(`<div class="heart-big sm">🎟️</div><h2>${tx('passCodeTitle')}</h2>
    <p>${tx(v.life === 'more' ? 'passCodeMore' : v.life ? 'passCodeBig' : 'passCodeYear')}</p>
    ${mine.length ? `<p class="note">${tx('passCodePick')}</p>` : ''}
    ${mine.map(id => `<button class="big-btn gold" data-vcid="${id}"><span class="bb-text"><b>${esc(circleData.list[id].name)}</b></span></button>`).join('')}
    <button class="big-btn play" id="vcNew"><span class="bb-text"><b>${tx('passCodeNewBtn')}</b></span></button>
    <button class="link-btn" id="vcBack">${tx('backPlain')}</button>`, true, null, 'circles-panel');
  $('#vcBack').onclick = closeModal;
  $('#vcNew').onclick = () => { closeModal(); startCircle(code); };
  document.querySelectorAll('[data-vcid]').forEach(b => b.onclick = async () => {
    document.querySelectorAll('[data-vcid],#vcNew').forEach(x => x.disabled = true);
    const r = await passRedeem(code, b.dataset.vcid);
    closeModal();
    if (r && r.state === 'granted') { S.circleCur = b.dataset.vcid; save(); show('ranking'); }
  });
}
const passShowing = () => !!(passOpen && $('#psClose'));    // the pass screen is the pop-up on screen now
function passSay(text) {
  const m = $('#psMsg');
  if (m && passShowing()) { m.textContent = text; m.hidden = false; } else toast(text, 4000);
}

async function passBuy(cid, c) {
  const b = $('#psBuy');
  if (b) b.disabled = true;
  logEvt('pass_tap', { cid, way: familyPass.way() });
  if (familyPass.way() === 'play') {
    S.passWant = { cid, t: Date.now() }; save();     // which circle, if the app is closed before the answer comes
    window.Android.passBuy(cid, passAccount(S.pid));
    return;
  }
  // the website: it finds the circle by its invite code (the same code anyone in the circle can share)
  const code = await inviteCode(cid);
  if (!code) { if (b) b.disabled = false; passSay(tx('passFail')); return; }
  const url = `${RULES.circles.passUrl}?c=${encodeURIComponent(code)}${isEn() ? '&lang=en' : ''}`;
  S.passWebAt = Date.now(); save();
  window.open(url, '_blank', 'noopener');
  if (b) b.disabled = false;
}

/* Hand a Play purchase to the server, which checks it with Google and puts the year on the circle.
   Returns the server's answer, or null when it could not be reached (then it is tried again later). */
async function passSend(token, cid) {
  if (!RULES.circles.passApi) return null;
  try {
    await Auth.ready();
    if (!DB_AUTH) return null;
    const r = await fetch(`${RULES.circles.passApi}/play`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${DB_AUTH}` },
      body: JSON.stringify({ token, cid }),
    });
    return r.status >= 500 ? null : await r.json().catch(() => null);
  } catch (e) { return null; }
}
async function passHandOver(token, cid, live) {
  S.passTokens = { ...(S.passTokens || {}), [token]: { cid, t: Date.now() } }; save();
  const r = await passSend(token, cid);
  if (r && r.state !== 'pending' && r.state !== 'signed-out') { delete S.passTokens[token]; save(); }
  if (!live) return r;
  if (r && r.state === 'granted') {
    logEvt('pass_bought', { cid: r.cid, way: 'play' });
    await fetchCircleRanking();
    if (curScreen === 'ranking') renderRanking();
    passSay(tx('passDone', dateText(r.until)));
    const c = circleData.list[r.cid];
    if (passShowing() && passOpen === r.cid && c) passScreen(r.cid, c, tx('passDone', dateText(r.until)));
  } else if (r && r.state === 'pending') passSay(tx('passPending'));
  else if (!r) passSay(tx('passCheckLater'));
  else passSay(tx('passFail'));
  return r;
}

// answers from the app (PassBilling.java)
window.passEvent = function (json) {
  let e = null;
  try { e = JSON.parse(json); } catch (x) { return; }
  if (!e) return;
  if (e.type === 'info') {
    passInfo = { ready: !!e.ready, price: String(e.price || ''), soloReady: !!e.soloReady, soloPrice: String(e.soloPrice || '') };
    if (passShowing() && circleData.list[passOpen]) passScreen(passOpen, circleData.list[passOpen]);
    if (typeof adChoiceRedraw === 'function') adChoiceRedraw();   // the ads choice waits for the solo price (features/ads)
    if (passInfo.ready && Object.keys(S.passTokens || {}).length) window.Android.passOwned();
  } else if (S.passWant && S.passWant.solo && ['bought', 'cancel', 'error'].includes(e.type) || (e.type === 'bought' && e.product === 'reclamevrij')) {
    S.passWant = null; save();
    if (typeof adSoloBought === 'function') adSoloBought(e);   // the solo ad-free pass (features/ads)
  } else if (e.type === 'bought') {
    const cid = (S.passWant && S.passWant.cid) || e.cid;
    if (e.state === 'pending') { S.passTokens = { ...(S.passTokens || {}), [e.token]: { cid, t: Date.now() } }; save(); passSay(tx('passPending')); }
    else passHandOver(e.token, cid, true);
    S.passWant = null; save();
  } else if (e.type === 'cancel') {
    S.passWant = null; save();
    const b = $('#psBuy'); if (b) b.disabled = false;
  } else if (e.type === 'error') {
    S.passWant = null; save();
    const b = $('#psBuy'); if (b) b.disabled = false;
    logEvt('pass_error', { code: e.code });
    passSay(tx(Number(e.code) === 7 ? 'passOwnedAlready' : 'passFail'));   // 7 = ITEM_ALREADY_OWNED
  } else if (e.type === 'owned') {
    // purchases that never reached the server (the app was closed, no internet): hand them over now
    for (const p of e.list || []) {
      if (p.state !== 'paid' || p.acked) { if (p.acked && S.passTokens?.[p.token]) { delete S.passTokens[p.token]; save(); } continue; }
      const cid = (S.passTokens && S.passTokens[p.token] && S.passTokens[p.token].cid) || p.cid;
      if (cid) passHandOver(p.token, cid, false).then(r => {
        if (r && r.state === 'granted') { if (p.product === 'reclamevrij') { if (typeof adSoloRead === 'function') adSoloRead(); } else fetchCircleRanking(); }
      });
    }
  }
};

// At start: in the app, connect to Play when the pass is on sale (gets the price; recovers unfinished purchases).
// In a browser, coming back from the website: read the circles again so the new pass shows.
function passStart() {
  if (!familyPass.on() || !circlesOn()) return;
  if (familyPass.way() === 'play') window.Android.passConnect();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !S.passWebAt || Date.now() - S.passWebAt > 2 * 3600e3) return;
  fetchCircleRanking().then(ok => { if (ok && curScreen === 'ranking') renderRanking(); });
});
setTimeout(passStart, 3000);
