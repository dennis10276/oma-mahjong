// uses: core/* (S, save, toast, openModal, closeModal, $, logEvt, dbGet), rules, lang, grandma (careMode),
//       circles/circles, circles/screen (circleData, circlesOn, syncCircles, patchRoot, openCircles, dateText),
//       circles/pass (familyPass, passInfo, passSend, passAccount), ads/ads (AdPlan)
/* Oma's Mahjong — ads on the phone: the Android app's ad bridge (AdsBridge.java through window.Android), Google's consent
   question, and the one ad after every third level won. The rules themselves are in ads/ads.js.

   Dormant until all of these hold: RULES.ads.on, the Android app has the bridge (a new APK), founders/count >= 500.
   Then a player who has won level 85, is not in grandma mode, not in a circle with a Familiepas and has no solo pass:
   - the first time, at a tap on "next level": a choice of three (keep playing with ads, a Familiepas for the circle,
     or a solo pass: one year without ads for this player, Google Play only), then Google's consent question for
     those who keep the ads (only where the law asks for it: Google decides that from the phone's country);
     Settings keeps a "Play without ads" button that opens the same choice;
   - after every third level won, the win screen says an ad comes first, and the tap on "next level" shows it.
     Nothing pops up by itself; leaving through the menu skips it (it then waits for the next "next level").
   - a friend's gift (a player I invited reached level 85, or the one who invited me) replaces the next ad with a month
     without ads.
   Grandma never reaches any of this: in grandma mode the app is never even asked about consent. */
'use strict';

// where the ads come from: the Android app's AdMob bridge, or Google's game ads in the browser (ads/web.js); null = none
const adsNative = () => typeof window.Android === 'object' && !!window.Android && typeof window.Android.adShow === 'function';
const adBridge = () => adsNative() ? window.Android : (typeof adWebOk === 'function' && adWebOk() ? adWeb : null);
const adsApp = () => !!adBridge();
/* The test app (debug build: it only ever gets Google's test ads) has ads on from the start, whatever the switch, the
   counter or the level say, so the choice and the ads can be tried. Grandma mode still never gets them. */
const adTestApp = () => adsNative() && typeof window.Android.adTest === 'function' && window.Android.adTest() === true;
const adsOn = () => !!(RULES.ads && RULES.ads.on) || adTestApp();
// what the app told us this session: consent ('' not asked yet, 'asking', 'ok', 'no'), privacy (a settings entry is
// required), loaded (an ad is ready to show)
let adNative = { consent: '', privacy: false, loaded: false }, adGifts = {}, adWaiters = [];

// (the pass itself, not Circles.state: that calls a founder or legacy circle 'free' before it looks at a pass)
const adPassCircle = (now = Date.now()) => Object.values((circleData && circleData.list) || {}).some(c => Circles.passUntil(c) > now);   // (a founder circle's free year counts)
function adWhy(now = Date.now()) {
  S.ads = AdPlan.fresh(S.ads);
  return AdPlan.why({
    on: adsOn(), app: adsApp(), care: careMode(),
    founders: adTestApp() ? AdPlan.ADS.founders : circleData && circleData.f && circleData.f.count,
    won: adTestApp() ? Math.max(topLevel() - 1, AdPlan.ADS.fromLevel) : topLevel() - 1,   // either route (owner 2026-12-15)
    pass: adPassCircle(), solo: S.ads.soloUntil, freeUntil: S.ads.freeUntil, now,
  });
}

// ---------- the app's answers (AdsBridge.java calls window.adEvent(json)) ----------
window.adEvent = function (json) {
  let e = null;
  try { e = JSON.parse(json); } catch (x) { return; }
  if (!e) return;
  if (e.type === 'consent') {
    adNative.consent = e.can ? 'ok' : 'no';
    adNative.privacy = !!e.privacy;
    logEvt('ad_consent', { can: e.can ? 1 : 0, st: e.status });
  } else if (e.type === 'loaded') adNative.loaded = true;
  else if (e.type === 'loadFail') { adNative.loaded = false; logEvt('ad_fail', { code: e.code, at: 'load' }); }
  else if (e.type === 'closed' || e.type === 'showFail' || e.type === 'none') adNative.loaded = false;
  const w = adWaiters; adWaiters = [];
  for (const f of w) f(e);
};
// wait for the next answer of one of these types (or give up after ms)
function adWait(types, ms) {
  return new Promise(resolve => {
    const t = setTimeout(() => { adWaiters = adWaiters.filter(x => x !== f); resolve(null); }, ms);
    const f = e => { if (types.includes(e.type)) { clearTimeout(t); resolve(e); } else adWaiters.push(f); };
    adWaiters.push(f);
  });
}

/* Google's consent question (UMP). The app asks Google whether this phone needs it, shows it when it does, and answers
   with { can, privacy }. Asked once per app start, and only for a player who can get ads. */
async function adConsent() {
  if (!adsApp()) return false;
  if (adNative.consent === 'ok') return true;
  if (adNative.consent === 'no' || adNative.consent === 'asking') return false;
  adNative.consent = 'asking';
  adBridge().adConsent();
  const e = await adWait(['consent'], 120e3);
  if (!e) { adNative.consent = ''; return false; }
  return adNative.consent === 'ok';
}
// load the next ad in good time: from the second win before it is due
function adPreload() {
  if (adNative.consent !== 'ok' || adNative.loaded || adWhy() !== '') return;
  if (AdPlan.fresh(S.ads).wins >= AdPlan.ADS.every - 1) adBridge().adLoad(String((RULES.ads && RULES.ads.unit) || ''));
}

/* The first time ads apply (and from Settings): three ways to go on.
   keep   play on with an ad after every third win (then Google's consent question)
   fam    a Familiepas: no ads for everyone in the circle (opens the circle's pass screen, or the circles to start one)
   solo   a year without ads for this player alone (Google Play; only shown when Play offers it) */
// the solo pass: Google Play in the Android app; on iPhone and the web the website sells it (Mollie, RULES.ads.soloUrl)
const adSoloWeb = () => !adsNative() && adsApp() && /^https:\/\//.test(String((RULES.ads && RULES.ads.soloUrl) || ''));
const adSoloOn = () => adSoloWeb() || (adsNative() && typeof window.Android.passBuySolo === 'function');
const adSoloReady = () => adSoloWeb() || (adSoloOn() && passInfo.soloReady);
const adSoloPrice = () => adSoloWeb() ? tx('adSoloPriceWeb') : passInfo.soloPrice;
function adChoice(then, from = 'level') {
  // the choice counts as seen once a way is picked (not when it opens: the start-up consent check must not pop up over it)
  logEvt('ad_choice', { from });
  if (adsNative() && adSoloOn() && !passInfo.soloReady) window.Android.passConnect();   // Play's price for the solo pass
  // always the three ways (owner, 15 Dec: short, no word on how often); one not on sale yet says so when tapped
  const famOk = typeof familyPass === 'object' && familyPass.on();
  const draw = () => {
    const solo = adSoloReady(), price = solo ? adSoloPrice() : '';
    openModal(`<h2>${tx('adIntroTitle')}</h2>
      <button class="big-btn play" id="adOk"><span class="bb-text"><b>${tx('adKeep')}</b></span></button>
      <button class="big-btn gold" id="adFam"><span class="bb-text"><b>${tx('adFam')}</b></span></button>
      <button class="big-btn gold" id="adSolo"><span class="bb-text"><b>${tx('adSolo')}</b>${price ? `<small>${tx('adSoloPrice', price)}</small>` : ''}</span></button>
      <div class="heart-error" id="adMsg" role="status" hidden></div>`, false);
    const soon = () => { const m = $('#adMsg'); if (m) { m.textContent = tx('adSoon'); m.hidden = false; } };
    $('#adOk').onclick = () => { logEvt('ad_pick', { k: 'keep' }); adPicked(); closeModal(); adConsent().then(() => { adPreload(); then(); }); };
    $('#adFam').onclick = () => { logEvt('ad_pick', { k: 'fam', ok: famOk ? 1 : 0 }); if (!famOk) return soon(); adPicked(); closeModal(); adFamily(); };
    $('#adSolo').onclick = () => { logEvt('ad_pick', { k: 'solo', ok: adSoloReady() ? 1 : 0 }); if (!adSoloReady()) return soon(); adSoloBuy(then); };
  };
  adChoiceRedraw = () => { if ($('#adOk') && !$('#adSolo small') && passInfo.soloReady) draw(); };
  draw();
}
let adChoiceRedraw = null;
function adPicked() { S.ads = { ...AdPlan.fresh(S.ads), intro: AdPlan.fresh(S.ads).intro || Date.now() }; save(); }
// the Familiepas from the choice: an extra circle I am in gets the pass screen; otherwise the circles, to start one
function adFamily() {
  const list = (circleData && circleData.list) || {};
  const cid = Object.keys(list).find(id => list[id].kind === 'extra');
  if (cid) familyPass.offer(cid, list[cid]);
  else { if (typeof openCircles === 'function') openCircles(); toast(tx('adFamHow'), 5000); }
}

// ---------- the solo pass (Play subscription "reclamevrij", one prepaid year; the server writes adFree/<pid>) ----------
let adSoloThen = null;
function adSoloBuy(then) {
  if (adSoloWeb()) {
    // the website (in Safari or a new tab); back in the game, the pass is read from the database
    window.open(`${RULES.ads.soloUrl}?p=${encodeURIComponent(S.pid || '')}`, '_blank', 'noopener');
    adSoloWatch();
    closeModal(); toast(tx('adSoloWeb'), 6000);
    return then();
  }
  adSoloThen = then;
  const b = $('#adSolo'); if (b) b.disabled = true;
  S.passWant = { solo: true, t: Date.now() }; save();
  window.Android.passBuySolo(S.pid, passAccount(S.pid));
}
// pass.js passes on the Play answers for the solo product
async function adSoloBought(e) {
  const say = t => { const m = $('#adMsg'); if (m) { m.textContent = t; m.hidden = false; } else toast(t, 4500); };
  if (e.type === 'cancel' || e.type === 'error') { const b = $('#adSolo'); if (b) b.disabled = false; if (e.type === 'error') say(tx('passFail')); return; }
  if (e.state === 'pending') { S.passTokens = { ...(S.passTokens || {}), [e.token]: { cid: S.pid, t: Date.now() } }; save(); say(tx('passPending')); return; }
  S.passTokens = { ...(S.passTokens || {}), [e.token]: { cid: S.pid, t: Date.now() } }; save();
  const r = await passSend(e.token, S.pid);
  if (r && r.state !== 'pending' && r.state !== 'signed-out') { delete S.passTokens[e.token]; save(); }
  if (r && r.state === 'granted') {
    S.ads = { ...AdPlan.fresh(S.ads), soloUntil: Number(r.until) || 0 }; adPicked();
    logEvt('ad_solo_bought', { until: S.ads.soloUntil });
    closeModal();
    toast(tx('adSoloDone', dateText(S.ads.soloUntil)), 5000);
    const then = adSoloThen; adSoloThen = null;
    if (then) then();
  } else say(tx(r ? 'passFail' : 'passCheckLater'));
}
let adSoloWatching = false;
function adSoloWatch() {
  if (adSoloWatching) return;
  adSoloWatching = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const was = AdPlan.fresh(S.ads).soloUntil || 0;
    adSoloRead().then(() => { const now = AdPlan.fresh(S.ads).soloUntil || 0; if (now > Date.now() && now !== was) { adPicked(); toast(tx('adSoloDone', dateText(now)), 5000); } });
  });
}
async function adSoloRead() {
  if (!S.pid || !DB_URL) return;
  try {
    const until = Number(await dbGet(`adFree/${S.pid}/until`)) || 0;
    if (until !== (AdPlan.fresh(S.ads).soloUntil || 0)) { S.ads = { ...AdPlan.fresh(S.ads), soloUntil: until }; save(); }
  } catch (e) { }
}

// ---------- after a win ----------
// win(): count this win towards the next ad (only while ads apply), and pass on a friend's gift when it is due
function adWin() {
  if (adWhy() === '') { S.ads = AdPlan.countWin(S.ads); save(); }
  adGiftSend();
  if (adNative.consent === 'ok') adPreload();
}
// a line for the win screen when the tap on "next level" will show an ad first
function adNoteHTML() {
  if (adWhy() !== '' || !AdPlan.due(S.ads) || !adNative.loaded) return '';
  if (AdPlan.openGifts(adGifts, S.ads).length) return '';
  return `<p class="note small ad-note">${tx('adNext')}</p>`;
}
/* The win screen's way out. dest 'next' is the tap on "next level": that is where an ad may come, and where the
   first-time note and the consent question come. Every other way out goes straight on. */
async function adBeforeNext(dest, then) {
  const why = adWhy();
  if (dest !== 'next' || !AdPlan.needsConsent(why)) return then();
  if (!AdPlan.fresh(S.ads).intro) {
    if (why !== '') return then();
    return adChoice(then);
  }
  if (adNative.consent === '') { await adConsent(); adPreload(); }
  if (why !== '' || !AdPlan.due(S.ads)) return then();
  // a friend's gift waits: a month without ads instead of this ad
  const gift = AdPlan.openGifts(adGifts, S.ads)[0];
  if (gift) {
    S.ads = AdPlan.useGift(S.ads, gift); save();
    logEvt('ad_gift', { until: S.ads.freeUntil });
    toast(tx('adGiftNow'), 4500);
    return then();
  }
  if (adNative.consent !== 'ok' || !adNative.loaded) { adPreload(); return then(); }   // nothing ready: no ad this time
  adBridge().adShow();
  const e = await adWait(['closed', 'showFail', 'none'], 180e3);
  if (e && e.type === 'closed') {
    S.ads = AdPlan.shown(S.ads); save();
    logEvt('ad_shown', { n: S.ads.shown });
  } else logEvt('ad_fail', { at: 'show', code: e ? e.code : 'timeout' });
  then();
}

// ---------- a friend's gift ----------
// When I have won level 85 and came in through someone's invite: both of us get a month (once).
let adGiftBusy = false;
async function adGiftSend() {
  if (adGiftBusy || !circlesOn() || !S.pid || topLevel() - 1 < AdPlan.ADS.giftLevel || AdPlan.fresh(S.ads).sent) return;
  const code = AdPlan.myInvite(circleData.list, S.pid);
  if (!code) return;
  adGiftBusy = true;
  try {
    const inv = await dbGet(`invites/${code}`);
    const w = inv && inv.by ? AdPlan.giftWrite({ me: S.pid, by: inv.by, code }) : {};
    if (Object.keys(w).length && await patchRoot(w)) {
      S.ads = { ...AdPlan.fresh(S.ads), sent: Date.now() }; save();
      adGifts = { ...adGifts, [inv.by]: code };
      logEvt('ad_gift_sent', { to: inv.by });
    } else if (inv === null) { S.ads = { ...AdPlan.fresh(S.ads), sent: -1 }; save(); }   // the invite is gone: nobody to thank
  } catch (e) { } finally { adGiftBusy = false; }
}
async function adGiftsRead() {
  if (!circlesOn() || !S.pid) return;
  try { adGifts = (await dbGet(`adGifts/${S.pid}`)) || {}; } catch (e) { }
}

// ---------- settings: play without ads (the same choice), and change the consent later (required where Google asked) ----------
const adPrivacyBtn = () => (adWhy() === '' && AdPlan.fresh(S.ads).intro ? `<button class="link-btn" id="mAdFree">${tx('adFreeBtn')}</button>` : '')
  + (adsApp() && adNative.privacy ? `<button class="link-btn small" id="mAdPrivacy">${tx('adPrivacy')}</button>` : '');
function adPrivacyBind() {
  const b = $('#mAdPrivacy');
  if (b) b.onclick = () => { closeModal(); adBridge().adPrivacy(); };
  const f = $('#mAdFree');
  if (f) f.onclick = () => { closeModal(); adChoice(() => { }, 'settings'); };
}

// At start: the circles (founders/count, passes) first; then, for a player who can get ads, the gifts and the consent
// check (Google wants it asked at every start; it only shows a question when one is due).
function adsStart() {
  if (!adsOn() || !adsApp() || careMode()) return;
  syncCircles().then(async () => {
    await Promise.all([adGiftsRead(), adSoloRead()]);
    adGiftSend();
    if (AdPlan.fresh(S.ads).intro && AdPlan.needsConsent(adWhy())) { await adConsent(); adPreload(); }
  });
}
setTimeout(adsStart, 4000);
