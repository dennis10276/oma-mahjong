// uses: rules (RULES.ads), core/audio (Sound)
/* Oma's Mahjong — ads in the browser (iPhone, iPad, computer): Google's H5 game ads (AdSense, the Ad Placement API,
   https://developers.google.com/ad-placement/apis). Decided 15 Dec 2026: iPhone and web get ads too, built switched off.

   adWeb answers like the Android app's ad bridge (adConsent, adLoad, adShow, adPrivacy; answers through window.adEvent),
   so ads/screen.js treats both the same way and every rule (500 players, level 85, one ad per 3 wins, grandma never,
   passes) is the same on every device.

   Only when all hold: not in the Android app (that has AdMob), RULES.ads.web, a publisher id in RULES.ads.client,
   and the game runs on omajong.nl (AdSense only serves sites it approved, with ads.txt there; the website build
   writes it). RULES.ads.webTest: Google's test ads, on any host (for trying it; never in a release).

   Google's script is only loaded once a player picks "play on with ads" (or had done so before): until then nothing
   goes to Google. The consent question for Europe is Google's own message (AdSense, Privacy & messaging), shown by
   that script when the law asks for it. */
'use strict';

const adWebOk = () => !(typeof window.Android === 'object' && window.Android)
  && !!(RULES.ads && RULES.ads.web) && /^ca-pub-\d{10,20}$/.test(String(RULES.ads.client || ''))
  && (/(^|\.)(omajong|omasmahjong)\.nl$/.test(location.hostname) || !!RULES.ads.webTest);

const adWeb = (() => {
  let state = '', ready = false;   // state: '' not loaded, 'loading', 'ok', 'failed' (blocked or offline)
  const emit = e => setTimeout(() => window.adEvent && window.adEvent(JSON.stringify(e)), 0);
  const answer = () => emit({ type: 'consent', can: state === 'ok', privacy: state === 'ok', status: state });
  function start() {
    if (state) return;
    state = 'loading';
    window.adsbygoogle = window.adsbygoogle || [];
    window.adBreak = window.adConfig = o => window.adsbygoogle.push(o);
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(RULES.ads.client);
    s.setAttribute('data-ad-client', RULES.ads.client);
    s.setAttribute('data-ad-frequency-hint', '60s');           // never two within a minute (AdPlan.ADS.minGapMs)
    if (RULES.ads.webTest) s.setAttribute('data-adbreak-test', 'on');
    s.onerror = () => { state = 'failed'; answer(); };
    document.head.appendChild(s);
    window.adConfig({ preloadAdBreaks: 'on', sound: 'on', onReady: () => { ready = true; if (state === 'loading') { state = 'ok'; answer(); } } });
    // a script that loads but never says it is ready (no ads approved yet, a blocker): go on without ads
    setTimeout(() => { if (state === 'loading') { state = ready ? 'ok' : 'failed'; answer(); } }, 15000);
  }
  return {
    adConsent() { if (state === 'ok' || state === 'failed') answer(); else start(); },
    adLoad() { emit({ type: ready ? 'loaded' : 'loadFail', code: ready ? undefined : 'not-ready' }); },
    adShow() {
      if (!ready) { emit({ type: 'none', code: 'not-ready' }); return; }
      window.adBreak({
        type: 'next', name: 'na-winst',
        beforeAd: () => { try { Sound.suspend(); } catch (e) { } emit({ type: 'shown' }); },
        afterAd: () => { try { Sound.resume(); } catch (e) { } },
        // always called, also when Google shows nothing (frequency cap, no ad, error)
        adBreakDone: info => {
          const st = String((info && info.breakStatus) || '');
          emit(st === 'viewed' || st === 'dismissed' ? { type: 'closed' } : { type: 'none', code: st });
        },
      });
    },
    // the "privacy choices" entry: Google's own message again (its consent tool on the page)
    adPrivacy() {
      const fc = window.googlefc = window.googlefc || {};
      fc.callbackQueue = fc.callbackQueue || [];
      fc.callbackQueue.push(() => { if (typeof fc.showRevocationMessage === 'function') fc.showRevocationMessage(); });
    },
  };
})();
