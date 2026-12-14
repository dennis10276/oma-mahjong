/* The Familiepas (features/circles/pass.js): in a browser it goes to the website with the circle's invite code; in the
   Android app it goes through Google Play (a fake window.Android here) and never mentions the website; the server's
   answer puts the pass on the circle; grandma never sees it. The server itself is tested in source/functions/test. */
'use strict';

const DAY = 864e5;
const NOW = Date.parse('2026-10-07T15:00:00');      // the tests' fixed clock (lib.js TODAY)
const card = (name, level) => ({ name, avatar: '😊', points: level * 100, level, j: 3, t: NOW - 30 * DAY });
// circles and the pass switched on before any script runs
const on = (extra = '') => [[/\/js\/rules\.js/, async route => {
  const res = await route.fetch();
  route.fulfill({ response: res, body: (await res.text()) + `\nRULES.circles.on = true; RULES.circles.pass = true;\n${extra}\n` });
}]];
// a fake Play Billing bridge, as MainActivity/PassBilling give it to the game
const fakeAndroid = `window.Android = { calls: [],
  vibrate() {},
  passConnect() { this.calls.push(['connect']); setTimeout(() => window.passEvent(JSON.stringify({ type: 'info', ready: true, price: '€ 21,49' })), 10); },
  passBuy(cid, account) { this.calls.push(['buy', cid, account]); setTimeout(() => window.passEvent(JSON.stringify({ type: 'bought', token: 'tok-play-1', state: 'paid', cid })), 10); },
  passOwned() { this.calls.push(['owned']); } };`;
const dbWith = (FakeDB, circle) => new FakeDB({
  scores: { 'test-ann': { name: 'Ann', level: 40, points: 4000, t: 1 } },
  founders: { count: 3, of: {}, free: {} },
  circles: { cbridge: { name: 'Bridgeclub', owner: 'test-ann', kind: 'extra', cap: 8, n: 2, t: NOW - 30 * DAY,
    trial: { start: NOW - 20 * DAY }, members: { 'test-ann': card('Ann', 40), 'test-bob': card('Bob', 51) }, ...circle } },
  myCircles: { 'test-ann': { cbridge: NOW - 30 * DAY } },
});

module.exports = [
  {
    name: 'family pass: in a browser it opens the website with the circle\'s invite code',
    async run(t, { FakeDB, sleep, modal, click }) {
      const db = dbWith(FakeDB, {});
      const ann = await t.phone({ db, routes: on(), state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
      await ann.evaluate(() => fetchCircleRanking()); await sleep(300);
      await ann.evaluate(() => { window.__opened = []; window.open = (u, n) => { window.__opened.push(u); return null; }; openCircles(); });
      t.ok((await modal(ann)).buttons.includes('ciPass'), 'a sleeping extra circle offers the pass', await modal(ann));
      await click(ann, '#ciPass'); await sleep(200);
      const m = await modal(ann);
      t.eq(m.title, 'Familiepas', 'the pass screen');
      t.ok(/€ 19,99/.test(m.text) && /iDEAL/.test(m.text) && /Geen abonnement/.test(m.text), 'price, website payment, not a subscription', m.text);
      await click(ann, '#psBuy'); await sleep(500);
      const opened = await ann.evaluate(() => window.__opened);
      const code = await ann.evaluate(() => S.circleCodes && S.circleCodes.cbridge);
      t.ok(code && db.get('invites/' + code + '/cid') === 'cbridge', 'an invite code for the circle', code);
      t.eq(opened[0], `https://omajong.nl/familiepas/?c=${code}`, 'the website opens with that code');
      t.eq(db.get('circles/cbridge/pass'), null, 'the phone never writes the pass itself');
      t.eq(ann.errors, [], 'no errors');
    },
  },
  {
    name: 'family pass: in the Android app it goes through Google Play, the server\'s answer shows, no website anywhere',
    async run(t, { FakeDB, sleep, modal, click }) {
      const db = dbWith(FakeDB, {});
      const sent = [];
      const routes = [...on(fakeAndroid), [/cloudfunctions\.net\/passApi\/play/, async route => {
        const req = route.request();
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
        sent.push({ body: JSON.parse(req.postData()), auth: req.headers().authorization });
        // what the server does: a year on the circle
        db.set('circles/cbridge/pass', { until: NOW + 365 * DAY, by: 'test-ann', src: 'play', orders: { k1: NOW } });
        route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ state: 'granted', cid: 'cbridge', until: NOW + 365 * DAY }) });
      }]];
      const ann = await t.phone({ db, routes, state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
      await ann.evaluate(() => fetchCircleRanking()); await sleep(300);
      await ann.evaluate(() => { DB_AUTH = 'tok-u1-1'; openCircles(); });
      await click(ann, '#ciPass'); await sleep(300);
      const m = await modal(ann);
      t.ok(/€ 21,49/.test(m.text), 'Play\'s own price', m.text);
      t.ok(!/iDEAL|website|omajong\.nl\/familiepas|Mollie|iPhone/i.test(m.text), 'no other way to pay is mentioned in the app', m.text);
      await click(ann, '#psBuy'); await sleep(900);
      const calls = await ann.evaluate(() => window.Android.calls.filter(c => c[0] === 'buy'));
      t.ok(calls.length === 1 && calls[0][1] === 'cbridge' && /^p[0-9a-z]+$/.test(calls[0][2]), 'Play is asked for this circle, with a stand-in for the player id', calls);
      t.ok(sent.length === 1 && sent[0].body.token === 'tok-play-1' && sent[0].body.cid === 'cbridge' && sent[0].auth === 'Bearer tok-u1-1', 'the purchase goes to the server, signed in', sent);
      t.ok(/Gelukt! De Familiepas loopt tot/.test((await modal(ann)).text), 'done', (await modal(ann)).text);
      t.eq(await ann.evaluate(() => Object.keys(S.passTokens || {}).length), 0, 'nothing left to hand over');
      t.eq(await ann.evaluate(() => Circles.state(circleData.list.cbridge).id), 'free', 'the circle has its ranking back');
      t.eq(ann.errors, [], 'no errors');
    },
  },
  {
    name: 'family pass: an unfinished Play purchase is handed over at the next start; the server down keeps it',
    async run(t, { FakeDB, sleep }) {
      const db = dbWith(FakeDB, {});
      let up = false, posts = 0;
      const routes = [...on(fakeAndroid.replace("passOwned() { this.calls.push(['owned']); }",
        "passOwned() { this.calls.push(['owned']); setTimeout(() => window.passEvent(JSON.stringify({ type: 'owned', list: [{ token: 'tok-late', state: 'paid', acked: false, cid: 'cbridge' }] })), 10); }")),
      [/cloudfunctions\.net\/passApi\/play/, async route => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
        posts++;
        if (!up) return route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' });
        route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ state: 'granted', cid: 'cbridge', until: NOW + 365 * DAY }) });
      }]];
      const ann = await t.phone({ db, routes, state: { level: 40, pid: 'test-ann', name: 'Ann', passTokens: { 'tok-late': { cid: 'cbridge', t: NOW - 60000 } } } });
      await ann.evaluate(() => { DB_AUTH = 'tok-u1-1'; passStart(); }); await sleep(800);
      t.ok(posts >= 1, 'handed over at start', posts);
      t.ok(await ann.evaluate(() => !!S.passTokens['tok-late']), 'kept while the server cannot be reached');
      up = true;
      await ann.evaluate(() => passStart()); await sleep(800);
      t.eq(await ann.evaluate(() => Object.keys(S.passTokens).length), 0, 'gone once the server has it');
    },
  },
  {
    name: 'family pass: free circles, a pass that runs long, an old app and grandma',
    async run(t, { FakeDB, sleep }) {
      const db = dbWith(FakeDB, { pass: { until: NOW + 200 * DAY, by: 'web', src: 'mollie', orders: { k: NOW } } });
      const ann = await t.phone({ db, routes: on(), state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
      await ann.evaluate(() => fetchCircleRanking()); await sleep(300);
      const r = await ann.evaluate(() => ({
        long: passOption(circleData.list.cbridge).id,
        free: passOption({ kind: 'founder' }).id, legacy: passOption({ kind: 'legacy' }).id,
        soon: passOption({ kind: 'extra', pass: { until: Date.now() + 30 * 864e5 } }).id,
        none: passOption({ kind: 'extra' }).id,
      }));
      t.eq(r, { long: 'ahead', free: 'free', legacy: 'free', soon: 'renew', none: 'buy' }, 'what each circle can buy');
      await ann.evaluate(() => openCircles());
      t.ok(!(await ann.evaluate(() => !!document.querySelector('#ciPass'))), 'no pass button when it runs another 200 days');
      // an app from before the pass (window.Android without passBuy): never the website
      const old = await t.phone({ db: dbWith(FakeDB, {}), routes: on('window.Android = { vibrate() {} };'), state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
      await old.evaluate(() => fetchCircleRanking()); await sleep(300);
      await old.evaluate(() => familyPass.offer('cbridge', circleData.list.cbridge));
      const txt = await old.evaluate(() => document.querySelector('#modalBox').innerText);
      const buy = await old.evaluate(() => !!document.querySelector('#psBuy'));
      t.ok(/Werk de app bij/.test(txt) && !/iDEAL|website/i.test(txt) && !buy, 'an old app asks for an update, no website', txt);
      // grandma: no pass anywhere
      const oma = await t.phone({ db: dbWith(FakeDB, {}), routes: on(), state: { level: 40, pid: 'test-ann', name: 'Oma', cfg: { super: true }, circleCur: 'cbridge' } });
      t.eq(await oma.evaluate(() => familyPass.on()), false, 'grandma mode never offers the pass');
    },
  },
];
