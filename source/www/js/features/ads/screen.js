// uses: core/* (S, save, toast, openModal, closeModal, $, logEvt, dbGet), rules, lang, grandma (careMode),
//       circles/circles, circles/screen (circleData, circlesOn, syncCircles, patchRoot), ads/ads (AdPlan)
/* Omajong — ads on the phone: the Android app's ad bridge (AdsBridge.java through window.Android), Google's consent
   question, and the one ad after every third level won. The rules themselves are in ads/ads.js.

   Dormant until all of these hold: RULES.ads.on, the Android app has the bridge (a new APK), founders/count >= 500.
   Then a player past level 100 who is not in grandma mode and not in a circle with a Familiepas:
   - the first time, at a tap on "next level": a short note on how ads work here, then Google's consent question
     (only where the law asks for it: Google decides that from the phone's country);
   - after every third level won, the win screen says an ad comes first, and the tap on "next level" shows it.
     Nothing pops up by itself; leaving through the menu skips it (it then waits for the next "next level").
   - a friend's gift (a player I invited reached level 85, or the one who invited me) replaces the next ad with a month
     without ads.
   Grandma never reaches any of this: in grandma mode the app is never even asked about consent. */
'use strict';

const adsApp = () => typeof window.Android === 'object' && !!window.Android && typeof window.Android.adShow === 'function';
// what the app told us this session: consent ('' not asked yet, 'asking', 'ok', 'no'), privacy (a settings entry is
// required), loaded (an ad is ready to show)
let adNative = { consent: '', privacy: false, loaded: false }, adGifts = {}, adWaiters = [];

// (the pass itself, not Circles.state: that calls a founder or legacy circle 'free' before it looks at a pass)
const adPassCircle = (now = Date.now()) => Object.values((circleData && circleData.list) || {}).some(c => Number(c && c.pass && c.pass.until) > now);
function adWhy(now = Date.now()) {
  S.ads = AdPlan.fresh(S.ads);
  return AdPlan.why({
    on: !!(RULES.ads && RULES.ads.on), app: adsApp(), care: careMode(),
    founders: circleData && circleData.f && circleData.f.count, won: (S.level || 1) - 1,
    pass: adPassCircle(), freeUntil: S.ads.freeUntil, now,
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
  window.Android.adConsent();
  const e = await adWait(['consent'], 120e3);
  if (!e) { adNative.consent = ''; return false; }
  return adNative.consent === 'ok';
}
// load the next ad in good time: from the second win before it is due
function adPreload() {
  if (adNative.consent !== 'ok' || adNative.loaded || adWhy() !== '') return;
  if (AdPlan.fresh(S.ads).wins >= AdPlan.ADS.every - 1) window.Android.adLoad(String((RULES.ads && RULES.ads.unit) || ''));
}

/* The first time ads apply: a few honest lines before Google's question, so it doesn't come out of nowhere. */
function adIntro(then) {
  S.ads = { ...AdPlan.fresh(S.ads), intro: Date.now() }; save();
  logEvt('ad_intro');
  openModal(`<h2>${tx('adIntroTitle')}</h2>
    <p>${tx('adIntroText', AdPlan.ADS.every)}</p>
    <p class="note">${tx('adIntroFree', AdPlan.ADS.giftLevel)}</p>
    <button class="big-btn play" id="adOk"><span class="bb-text"><b>${tx('gotIt')}</b></span></button>`, false);
  $('#adOk').onclick = () => { closeModal(); then(); };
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
    return adIntro(() => adConsent().then(() => { adPreload(); then(); }));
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
  window.Android.adShow();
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
  if (adGiftBusy || !circlesOn() || !S.pid || (S.level || 1) - 1 < AdPlan.ADS.giftLevel || AdPlan.fresh(S.ads).sent) return;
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

// ---------- settings: change the consent later (required where Google asked for it) ----------
const adPrivacyBtn = () => adsApp() && adNative.privacy ? `<button class="link-btn small" id="mAdPrivacy">${tx('adPrivacy')}</button>` : '';
function adPrivacyBind() {
  const b = $('#mAdPrivacy');
  if (b) b.onclick = () => { closeModal(); window.Android.adPrivacy(); };
}

// At start: the circles (founders/count, passes) first; then, for a player who can get ads, the gifts and the consent
// check (Google wants it asked at every start; it only shows a question when one is due).
function adsStart() {
  if (!RULES.ads || !RULES.ads.on || !adsApp() || careMode()) return;
  syncCircles().then(async () => {
    await adGiftsRead();
    adGiftSend();
    if (AdPlan.fresh(S.ads).intro && AdPlan.needsConsent(adWhy())) { await adConsent(); adPreload(); }
  });
}
setTimeout(adsStart, 4000);
