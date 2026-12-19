/* Ads (features/ads): dormant until RULES.ads.on, the Android app's bridge and 500 players; then past level 85 one ad
   per 3 wins, only on the tap on "next level", after a one-time choice (ads, Familiepas or a solo pass) and Google's
   consent question; never in grandma mode, for a circle with a Familiepas or with a solo pass; a friend reaching
   level 85 gives both a month without ads.
   The Android side is a fake window.Android here, answering like AdsBridge.java. */
'use strict';
const AdPlan = require('../www/js/features/ads/ads.js');

const DAY = 864e5;
const NOW = Date.parse('2026-10-07T15:00:00');      // the tests' fixed clock (lib.js TODAY)
const card = (name, level, extra = {}) => ({ name, avatar: '😊', points: level * 100, level, j: 3, t: NOW - 30 * DAY, ...extra });

// the rules switched on before any script runs (extra: more lines)
const on = (extra = '') => [[/\/js\/rules\.js/, async route => {
  const res = await route.fetch();
  route.fulfill({ response: res, body: (await res.text()) + `\nRULES.circles.on = true; RULES.ads.on = true;\n${extra}\n` });
}]];
// a fake ad bridge, as MainActivity/AdsBridge give it to the game
const fakeAndroid = `window.Android = { calls: [],
  vibrate() {},
  adConsent() { this.calls.push('consent'); setTimeout(() => window.adEvent(JSON.stringify({ type: 'consent', can: true, privacy: true, status: 3 })), 10); },
  adLoad() { this.calls.push('load'); setTimeout(() => window.adEvent(JSON.stringify({ type: 'loaded' })), 10); },
  adShow() { this.calls.push('show'); setTimeout(() => window.adEvent(JSON.stringify({ type: 'shown' })), 10); setTimeout(() => window.adEvent(JSON.stringify({ type: 'closed' })), 60); },
  adPrivacy() { this.calls.push('privacy'); },
  passConnect() { this.calls.push('connect'); setTimeout(() => window.passEvent(JSON.stringify({ type: 'info', ready: true, price: '€ 19,99', soloReady: true, soloPrice: '€ 4,99' })), 10); },
  passOwned() {},
  passBuySolo(pid, account) { this.calls.push('solo:' + pid); setTimeout(() => window.passEvent(JSON.stringify({ type: 'bought', token: 'tok-solo-1', state: 'paid', product: 'reclamevrij' })), 10); } };`;
// the ad calls only (the pass price question is not an ad call)
const adCalls = async p => (await calls(p)).filter(c => c !== 'connect');
const dbWith = (FakeDB, count, extra = {}) => new FakeDB({
  scores: {},
  founders: { count, of: { 'test-ann': 1, 'test-bob': 2 }, free: { 'test-ann': 'cfam' } },
  circles: { cfam: { name: 'Familie', owner: 'test-ann', kind: 'founder', cap: 8, n: 2, t: NOW - 400 * DAY,   // (its free Familiepas year is over)
    members: { 'test-ann': card('Ann', 90), 'test-bob': card('Bob', 90, { via: 'ABCD2345' }) } } },
  myCircles: { 'test-ann': { cfam: NOW - 30 * DAY }, 'test-bob': { cfam: NOW - 30 * DAY } },
  invites: { ABCD2345: { cid: 'cfam', by: 'test-ann', bn: 'Ann', t: NOW - 30 * DAY } },
  ...extra,
});
const calls = p => p.evaluate(() => window.Android.calls.slice());
// a win, then the tap on "next level", then through the game's own reward pop-ups (trophies ...) until the next level
// starts or our own note (#adOk) shows. Returns whether the win screen announced an ad.
async function winAndNext(p, sleep) {
  await p.waitForFunction(() => __mj.G && __mj.G.key && !document.querySelector('#buildMsg'), null, { timeout: 30000 });
  const key = await p.evaluate(() => { const k = __mj.G.key; win(); return k; });
  try { await p.waitForSelector('#wNext', { timeout: 8000 }); } catch (e) { throw new Error('no win screen: ' + JSON.stringify(await p.evaluate(() => [__mj.G.key, document.querySelector('#modalBox') && document.querySelector('#modalBox').innerText.slice(0, 200), curScreen]))); }
  await sleep(200);
  const note = await p.evaluate(() => !!document.querySelector('.ad-note'));
  await p.evaluate(() => document.querySelector('#wNext').click()); await sleep(500);
  await through(p, sleep, key);
  return note;
}
async function through(p, sleep, key) {
  for (let i = 0; i < 12; i++) {
    const st = await p.evaluate(key => ({ moved: !!(__mj.G && __mj.G.key !== key), ad: !!document.querySelector('#adOk'),
      btn: (document.querySelector('#modalBox #trOk, #modalBox #tlOk, #modalBox .big-btn') || {}).id || '' }), key);
    if (st.moved || st.ad) return;
    if (st.btn) await p.evaluate(id => document.getElementById(id).click(), st.btn);
    await sleep(400);
  }
}

module.exports = [
  {
    name: 'ads: the plain rules (who, when, the gift month)',
    async run(t) {
      const base = { on: true, app: true, care: false, founders: 500, won: 86, pass: false, solo: 0, freeUntil: 0, now: NOW };
      t.eq(AdPlan.why(base), '', 'past 85, 500 players, in the app: ads');
      t.eq(AdPlan.why({ ...base, on: false }), 'off', 'the switch');
      t.eq(AdPlan.why({ ...base, app: false }), 'web', 'iPhone and web: none');
      t.eq(AdPlan.why({ ...base, care: true }), 'grandma', 'grandma never');
      t.eq(AdPlan.why({ ...base, founders: 499 }), 'counter', 'not before 500 players');
      t.eq(AdPlan.why({ ...base, won: 84 }), 'level', 'not before level 85 is won');
      t.eq(AdPlan.why({ ...base, won: 85 }), '', 'from level 85 won');
      t.eq(AdPlan.why({ ...base, pass: true }), 'pass', 'a Familiepas circle: none');
      t.eq(AdPlan.why({ ...base, solo: NOW + DAY }), 'solo', 'a solo pass running: none');
      t.eq(AdPlan.why({ ...base, solo: NOW - DAY }), '', 'a solo pass that ran out: ads again');
      t.eq(AdPlan.why({ ...base, freeUntil: NOW + DAY }), 'free', 'a gift month running: none');
      let a = AdPlan.fresh();
      a = AdPlan.countWin(AdPlan.countWin(a));
      t.eq(AdPlan.due(a, NOW), false, 'two wins: no ad yet');
      a = AdPlan.countWin(a);
      t.eq(AdPlan.due(a, NOW), true, 'the third win: an ad');
      a = AdPlan.shown(a, NOW);
      t.eq([a.wins, a.shown, AdPlan.due(AdPlan.countWin(AdPlan.countWin(AdPlan.countWin(a))), NOW + 1000)], [0, 1, false], 'never two within a minute');
      const g = AdPlan.useGift({ ...a, freeUntil: NOW + 5 * DAY }, 'test-bob', NOW);
      t.eq([g.freeUntil, AdPlan.openGifts({ 'test-bob': 'X', 'test-cy': 'Y' }, g)], [NOW + 35 * DAY, ['test-cy']], 'a gift adds a month after the running one, once');
      t.eq(AdPlan.giftWrite({ me: 'test-bob', by: 'test-ann', code: 'ABCD2345' }), { 'adGifts/test-ann/test-bob': 'ABCD2345', 'adGifts/test-bob/test-ann': 'ABCD2345' }, 'both get it');
      t.eq(AdPlan.giftWrite({ me: 'test-ann', by: 'test-ann', code: 'X' }), {}, 'never to yourself');
    },
  },
  {
    name: 'ads: dormant below 500 players, on the web and when switched off; nothing is asked',
    async run(t, { FakeDB, sleep, startLevel }) {
      const few = await t.phone({ db: dbWith(FakeDB, 499), routes: on(fakeAndroid), state: { level: 90, pid: 'test-ann', name: 'Ann' } });
      await few.evaluate(() => fetchCircleRanking()); await sleep(200); await startLevel(few, 90);
      for (let i = 0; i < 4; i++) await winAndNext(few, sleep);
      t.eq(await adCalls(few), [], '499 players: the app is never asked about consent or ads');
      t.eq(await few.evaluate(() => adWhy()), 'counter', 'waiting for the counter');
      const web = await t.phone({ db: dbWith(FakeDB, 500), routes: on(), state: { level: 90, pid: 'test-ann', name: 'Ann' } });
      await web.evaluate(() => fetchCircleRanking()); await sleep(200); await startLevel(web, 90);
      const note = await winAndNext(web, sleep);
      t.eq(await web.evaluate(() => [adWhy(), !!document.querySelector('#adOk')]).then(x => [...x, note]), ['web', false, false], 'a browser: no ads, no note');
    },
  },
  {
    name: 'ads: past level 85 the first "next level" gives the choice, asks consent, then one ad after every third win',
    async run(t, { FakeDB, sleep, modal, startLevel }) {
      const p = await t.phone({ db: dbWith(FakeDB, 500), routes: on(fakeAndroid), state: { level: 90, pid: 'test-ann', name: 'Ann' } });
      await p.evaluate(() => fetchCircleRanking()); await sleep(200);
      await startLevel(p, 90); await p.evaluate(() => win());
      await p.waitForSelector('#wNext'); await sleep(200);
      await p.evaluate(() => document.querySelector('#wNext').click()); await sleep(600);
      await through(p, sleep, 'L90');
      const m = await modal(p);
      t.eq(m.title, 'Hoe wil je verder spelen?', 'the choice first', m);
      t.ok(/Doorspelen met reclame/.test(m.text) && /Familiepas/.test(m.text) && /Solopas: alleen ik zonder reclame\s*€ 4,99 per jaar/.test(m.text), 'three ways, the solo pass with Play\'s price', m.text);
      t.ok(!/gewonnen levels|na elke/.test(m.text), 'not a word on how often', m.text);
      await p.evaluate(() => document.querySelector('#adFam').click()); await sleep(200);
      t.ok(/binnenkort/.test((await modal(p)).text) && await p.evaluate(() => !!document.querySelector('#adOk')), 'a pass not on sale yet says so, the choice stays');
      t.eq(await adCalls(p), [], 'the consent question waits for the tap');
      await p.evaluate(() => document.querySelector('#adOk').click()); await sleep(400);
      await through(p, sleep, 'L90');
      t.eq((await adCalls(p))[0], 'consent', 'then Google\'s consent question');
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'L91', null, { timeout: 8000 });
      t.ok(true, 'and on to the next level');
      t.eq(await winAndNext(p, sleep), false, 'win 2: no ad note');
      t.ok((await calls(p)).includes('load'), 'the ad is loaded before it is due');
      t.eq(await winAndNext(p, sleep), true, 'win 3: the win screen says an ad comes first');
      t.eq((await calls(p)).filter(c => c === 'show').length, 1, 'the tap shows it');
      t.eq(await p.evaluate(() => [S.ads.wins, S.ads.shown]), [0, 1], 'counted');
      await p.evaluate(() => openSettings()); await sleep(200);
      t.ok(await p.evaluate(() => !!document.querySelector('#mAdPrivacy')), 'the settings let you change your choice');
    },
  },
  {
    name: 'ads: grandma, a Familiepas circle and levels before 85 never get an ad',
    async run(t, { FakeDB, sleep, startLevel }) {
      const oma = await t.phone({ db: dbWith(FakeDB, 500), routes: on(fakeAndroid), state: { level: 300, pid: 'test-ann', name: 'Oma', cfg: { super: true } } });
      await oma.evaluate(() => fetchCircleRanking()); await sleep(200); await startLevel(oma, 300);
      for (let i = 0; i < 4; i++) await winAndNext(oma, sleep);
      t.eq(await adCalls(oma), [], 'grandma: not even the consent question');
      const db = dbWith(FakeDB, 500);
      db.set('circles/cfam/kind', 'extra'); db.set('circles/cfam/pass', { until: NOW + 100 * DAY });
      const pass = await t.phone({ db, routes: on(fakeAndroid), state: { level: 90, pid: 'test-ann', name: 'Ann', ads: { intro: 1 } } });
      await pass.evaluate(() => fetchCircleRanking()); await sleep(200); await startLevel(pass, 90);
      for (let i = 0; i < 4; i++) await winAndNext(pass, sleep);
      t.eq((await adCalls(pass)).filter(c => c !== 'consent'), [], 'a Familiepas circle: no ads');
      const young = await t.phone({ db: dbWith(FakeDB, 500), routes: on(fakeAndroid), state: { level: 83, pid: 'test-ann', name: 'Ann' } });
      await young.evaluate(() => fetchCircleRanking()); await sleep(200); await startLevel(young, 83);
      for (let i = 0; i < 2; i++) await winAndNext(young, sleep);
      t.eq(await young.evaluate(() => [S.level, adWhy()]), [85, 'level'], 'winning 83 and 84: still none');
      t.eq(await adCalls(young), [], 'not asked yet');
    },
  },
  {
    name: 'ads: a friend reaching level 85 gives both a month without ads, starting at the first ad',
    async run(t, { FakeDB, sleep, startLevel }) {
      const db = dbWith(FakeDB, 500);
      const bob = await t.phone({ db, routes: on(fakeAndroid), state: { level: 85, pid: 'test-bob', name: 'Bob' } });
      await bob.evaluate(() => fetchCircleRanking()); await sleep(200);
      await startLevel(bob, 85); await bob.evaluate(() => win()); await sleep(800);
      t.eq([db.get('adGifts/test-ann/test-bob'), db.get('adGifts/test-bob/test-ann')], ['ABCD2345', 'ABCD2345'], 'winning 85 sends the gift both ways');
      const ann = await t.phone({ db, routes: on(fakeAndroid), state: { level: 90, pid: 'test-ann', name: 'Ann', ads: { intro: 1, wins: 2 } } });
      await ann.evaluate(() => fetchCircleRanking().then(adGiftsRead)); await sleep(200); await startLevel(ann, 90);
      await winAndNext(ann, sleep);
      t.eq((await adCalls(ann)).filter(c => c === 'show'), [], 'the due ad becomes the gift');
      t.ok(await ann.evaluate(() => S.ads.freeUntil > Date.now() + 29 * 864e5 && adWhy() === 'free'), 'a month without ads');
    },
  },
  {
    name: 'ads: the solo pass from the choice: Play buys it, the server grants a year, no ads and no consent question',
    async run(t, { FakeDB, sleep, modal, startLevel }) {
      const db = dbWith(FakeDB, 500);
      const routes = [...on(fakeAndroid), [/cloudfunctions\.net\/passApi\/play/, async route => {
        const req = route.request();
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
        const body = JSON.parse(req.postData() || '{}');
        db.set('adFree/test-ann', { until: NOW + 365 * DAY, order: 'GPA.1' });
        route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: 'granted', pid: body.cid, until: NOW + 365 * DAY }) });
      }]];
      const p = await t.phone({ db, routes, state: { level: 90, pid: 'test-ann', name: 'Ann' } });
      await p.evaluate(() => { DB_AUTH = 'tok-u1-1'; return fetchCircleRanking(); }); await sleep(200);
      await startLevel(p, 90); await sleep(4000);   // past the start-up check: it must not ask consent while the choice waits
      await p.evaluate(() => win());
      await p.waitForSelector('#wNext'); await sleep(200);
      await p.evaluate(() => document.querySelector('#wNext').click()); await sleep(600);
      await through(p, sleep, 'L90');
      await p.waitForSelector('#adSolo small', { timeout: 5000 });
      await p.evaluate(() => document.querySelector('#adSolo').click());
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'L91', null, { timeout: 8000 });
      t.eq((await calls(p)).filter(c => c.startsWith('solo:')), ['solo:test-ann'], 'Play is asked for the solo pass, for this player');
      t.ok(await p.evaluate(() => S.ads.soloUntil > Date.now() + 360 * 864e5 && adWhy() === 'solo'), 'a year without ads');
      for (let i = 0; i < 3; i++) await winAndNext(p, sleep);
      t.eq((await adCalls(p)).filter(c => !c.startsWith('solo:')), [], 'no consent question and no ad');
      const later = await t.phone({ db, routes: on(fakeAndroid), state: { level: 120, pid: 'test-ann', name: 'Ann', ads: { intro: 1 } } });
      await later.evaluate(() => adSoloRead()); await sleep(200);
      t.eq(await later.evaluate(() => adWhy()), 'solo', 'another phone of the same player reads the pass from the database');
    },
  },
  {
    name: 'ads: the test app (debug build) has ads on right away, also at a low level and few players',
    async run(t, { FakeDB, sleep, modal, startLevel }) {
      const off = [[/\/js\/rules\.js/, async route => { const res = await route.fetch(); route.fulfill({ response: res, body: (await res.text()) + `\n${fakeAndroid}\nwindow.Android.adTest = () => true;\n` }); }]];
      const p = await t.phone({ db: dbWith(FakeDB, 12), routes: off, state: { level: 5, pid: 'test-ann', name: 'Ann' } });
      await sleep(300); await startLevel(p, 5); await p.evaluate(() => win());
      await p.waitForSelector('#wNext'); await sleep(200);
      await p.evaluate(() => document.querySelector('#wNext').click()); await sleep(600);
      await through(p, sleep, 'L5');
      t.eq((await modal(p)).title, 'Hoe wil je verder spelen?', 'the choice at once');
      await p.evaluate(() => document.querySelector('#adOk').click()); await sleep(400);
      t.eq((await adCalls(p))[0], 'consent', 'then the consent question');
      const real = await t.phone({ db: dbWith(FakeDB, 12), routes: on(fakeAndroid + '\nwindow.Android.adTest = () => false;'), state: { level: 5, pid: 'test-ann', name: 'Ann' } });
      await sleep(300);
      t.eq(await real.evaluate(() => adWhy()), 'counter', 'the real app still waits for 500 players');
    },
  },
  {
    name: 'ads: iPhone and web get Google\'s game ads with the same rules, and the solo pass on the website',
    async run(t, { FakeDB, sleep, modal, startLevel }) {
      // Google's script, faked: ready at once, every "next" break is watched
      const fakeAdsense = `window.__adb = []; (function () { const q = window.adsbygoogle || [];
        const handle = o => { __adb.push(o.type || 'config'); if (o.onReady) setTimeout(o.onReady, 10);
          if (o.type) { o.beforeAd && o.beforeAd(); o.afterAd && o.afterAd(); o.adBreakDone && o.adBreakDone({ breakStatus: 'viewed' }); } };
        q.forEach(handle); window.adsbygoogle = { push: handle }; })();`;
      const routes = [...on(`RULES.ads.web = true; RULES.ads.client = 'ca-pub-1234567890123456'; RULES.ads.webTest = true;
        window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; };`),
        [/pagead2\.googlesyndication\.com/, route => route.fulfill({ status: 200, contentType: 'text/javascript', body: fakeAdsense })]];
      const db = dbWith(FakeDB, 500);
      const p = await t.phone({ db, routes, state: { level: 90, pid: 'test-ann', name: 'Ann' } });
      await p.evaluate(() => fetchCircleRanking()); await sleep(200);
      t.eq(await p.evaluate(() => [adWhy(), !!document.querySelector('script[src*="googlesyndication"]')]), ['', false], 'ads apply, but nothing goes to Google before the choice');
      await startLevel(p, 90); await p.evaluate(() => win());
      await p.waitForSelector('#wNext'); await sleep(200);
      await p.evaluate(() => document.querySelector('#wNext').click()); await sleep(600);
      await through(p, sleep, 'L90');
      const m = await modal(p);
      t.ok(/Solopas: alleen ik zonder reclame\s*€ 4,99 per jaar/.test(m.text), 'the solo pass, sold on the website', m.text);
      await p.evaluate(() => document.querySelector('#adOk').click());
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'L91', null, { timeout: 8000 });
      t.ok(await p.evaluate(() => !!document.querySelector('script[src*="googlesyndication"][data-adbreak-test="on"]')), 'Google\'s script (test ads) once ads are chosen');
      await winAndNext(p, sleep);
      t.eq(await winAndNext(p, sleep), true, 'win 3: the win screen says an ad comes first');
      t.eq(await p.evaluate(() => [__adb.filter(x => x === 'next').length, S.ads.shown]), [1, 1], 'one "next" break, counted');
      // the solo pass from Settings: the website with this player, then the pass from the database
      await p.evaluate(() => adChoice(() => { }, 'settings')); await sleep(200);
      await p.evaluate(() => document.querySelector('#adSolo').click()); await sleep(200);
      t.eq(await p.evaluate(() => window.__opened), ['https://omasmahjong.nl/reclamevrij/?p=test-ann'], 'the website opens for this player');
      db.set('adFree/test-ann', { until: NOW + 365 * DAY });
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(400);
      t.eq(await p.evaluate(() => adWhy()), 'solo', 'back in the game: no ads');
      const ap = await t.phone({ db: dbWith(FakeDB, 500), routes: on(`${fakeAndroid}\nRULES.ads.web = true; RULES.ads.client = 'ca-pub-1234567890123456'; RULES.ads.webTest = true;`), state: { level: 90, pid: 'test-ann', name: 'Ann' } });
      await sleep(300);
      t.eq(await ap.evaluate(() => [adBridge() === window.Android, typeof adWebOk === 'function' && adWebOk()]), [true, false], 'the Android app never uses the web ads');
    },
  },
];
