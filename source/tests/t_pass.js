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
  passOwned() { this.calls.push(['owned']); }, installer() { return 'com.android.vending'; } };`;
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
      t.eq(m.title, 'Familiepas+', 'the pass screen: the Familiepas+ while places among the first 500 are left');
      t.ok(/€\s19,99/.test(m.text) && /iDEAL/.test(m.text) && /Geen abonnement/.test(m.text), 'price, website payment, not a subscription', m.text);
      await click(ann, '#psBuy'); await sleep(500);
      const opened = await ann.evaluate(() => window.__opened);
      const code = await ann.evaluate(() => S.circleCodes && S.circleCodes.cbridge);
      t.ok(code && db.get('invites/' + code + '/cid') === 'cbridge', 'an invite code for the circle', code);
      t.eq(opened[0], `https://omasmahjong.nl/familiepas/?c=${code}`, 'the website opens with that code');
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
      t.ok(/€\s21,49/.test(m.text), 'Play\'s own price', m.text);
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
        founder: passOption({ kind: 'founder' }).id, legacy: passOption({ kind: 'legacy' }).id,
        life: passOption({ kind: 'founder', pass: { until: Date.UTC(9999, 0, 1) } }).id,
        soon: passOption({ kind: 'extra', pass: { until: Date.now() + 30 * 864e5 } }).id,
        none: passOption({ kind: 'extra' }).id,
      }));
      t.eq(r, { long: 'ahead', founder: 'buy', legacy: 'free', life: 'life', soon: 'renew', none: 'buy' }, 'what each circle can buy (a free family can take the pass too)');
      await ann.evaluate(() => openCircles());
      t.ok(!(await ann.evaluate(() => !!document.querySelector('#ciPass'))), 'no pass button when it runs another 200 days');
      // a Play app from before the pass (window.Android without passBuy): never the website
      const old = await t.phone({ db: dbWith(FakeDB, {}), routes: on("window.Android = { vibrate() {}, installer() { return 'com.android.vending'; } };"), state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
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
  {
    name: 'family pass: the live switch, the APK from the website pays on the website, a free family can take it for life',
    async run(t, { FakeDB, sleep, modal, click }) {
      // RULES.circles.pass stays off: only the database switch sale/pass (admin only) puts the pass on sale
      const db = dbWith(FakeDB, { kind: 'founder' });
      db.set('sale/pass', true);
      const offRules = [[/\/js\/rules\.js/, async route => {
        const res = await route.fetch();
        route.fulfill({ response: res, body: (await res.text()) + "\nRULES.circles.on = true; RULES.circles.pass = false;\nwindow.Android = { vibrate() {}, passConnect() {}, passBuy() {}, passOwned() {}, installer() { return 'com.google.android.packageinstaller'; } };\n" });
      }]];
      const ann = await t.phone({ db, routes: offRules, state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
      await ann.evaluate(() => fetchCircleRanking()); await sleep(300);
      t.eq(await ann.evaluate(() => familyPass.on()), true, 'on sale by the live switch');
      t.eq(await ann.evaluate(() => familyPass.way()), 'web', 'the APK from the website pays on the website');
      await ann.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); return null; }; openCircles(); });
      t.ok((await modal(ann)).buttons.includes('ciPass'), 'a free (founder) family offers the pass too', await modal(ann));
      await click(ann, '#ciPass'); await sleep(200);
      const m = await modal(ann);
      t.ok(/voor altijd/.test(m.text) && /Familiepas\+/.test(m.text) && /familie van 24/.test(m.text) && /drie families van 8/.test(m.text), 'before player 500: for life, Familiepas+, 24 or 3 of 8 families', m.text);
      t.ok(!/na een jaar stopt/.test(m.text), 'no "stops after a year" before player 500', m.text);
      await click(ann, '#psBuy'); await sleep(500);
      t.ok(/^https:\/\/omasmahjong\.nl\/familiepas\/\?c=[A-Z0-9]{8}$/.test((await ann.evaluate(() => window.__opened))[0] || ''), 'the website opens', await ann.evaluate(() => window.__opened));
      // switch off again: not on sale, no button
      db.set('sale/pass', null);
      await ann.evaluate(() => { closeModal(); return fetchCircleRanking(); }); await sleep(200);
      t.eq(await ann.evaluate(() => familyPass.on()), false, 'off with the switch');
      t.eq(ann.errors, [], 'no errors');
    },
  },
  {
    name: 'family pass: room for 24 with a lifetime big pass, a lifetime family, and the 2 more families of a lifetime pass',
    async run(t, { FakeDB, sleep, modal, click }) {
      const LIFE = Date.UTC(9999, 0, 1);
      const eight = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['test-m' + i, card('M' + i, 10)]));
      const r = await (await t.phone({ db: dbWith(FakeDB, {}), routes: on(), state: { level: 40, pid: 'test-ann', name: 'Ann' } })).evaluate(({ eight, LIFE }) => {
        const c = { kind: 'founder', cap: 8, n: 8, members: eight };
        return {
          full: Circles.isFull(c), pass: Circles.isFull({ ...c, pass: { until: LIFE, life: 'big' } }),
          cap: Circles.capOf({ ...c, pass: { until: LIFE, life: 'big' } }), year: Circles.capOf({ ...c, pass: { until: Date.now() + 864e5 } }), lapsed: Circles.capOf({ ...c, pass: { until: Date.now() - 1 } }),
          more: Circles.capOf({ ...c, pass: { until: LIFE, life: 'more', room: 8 } }), life: Circles.isLife({ pass: { until: LIFE } }),
          founderPass: Circles.state({ kind: 'founder', pass: { until: LIFE } }).pass, legacy: Circles.capOf({ kind: 'legacy', pass: { until: LIFE } }),
        };
      }, { eight, LIFE });
      t.eq(r, { full: true, pass: false, cap: 24, year: 8, lapsed: 8, more: 8, life: true, founderPass: true, legacy: null }, 'places: 24 only with a lifetime big pass; a yearly pass stays at 8 (owner, 16 Dec)');

      // Ann bought "2 more families": her own second family gets one right away when she makes it
      const db = dbWith(FakeDB, { kind: 'founder', pass: { until: LIFE, life: 'more', room: 8 } });
      db.set('founders/of/test-ann', 3); db.set('founders/free/test-ann', 'cbridge'); db.set('lifeCredits/test-ann', { left: 2 });
      const asked = [];
      const routes = [...on(), [/cloudfunctions\.net\/passApi\/life/, async route => {
        const req = route.request();
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
        const cid = JSON.parse(req.postData()).cid; asked.push(cid);
        db.set(`circles/${cid}/pass`, { until: LIFE, life: 'credit', room: 8 }); db.set('lifeCredits/test-ann/left', 1);
        route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ state: 'granted', cid, until: LIFE }) });
      }]];
      const ann = await t.phone({ db, routes, state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
      await ann.evaluate(() => fetchCircleRanking()); await sleep(300);
      await ann.evaluate(() => { DB_AUTH = 'tok-u1-1'; openCircles(); });
      const panel = await modal(ann);
      t.ok(/Familiepas\+ voor altijd/.test(panel.text) && !panel.buttons.includes('ciPass'), 'the lifetime family says so and offers nothing to buy', panel);
      await click(ann, '#ciNew'); await sleep(200);
      t.ok(/nog 2 families/.test((await modal(ann)).text), 'starting a family: it will be one of her 2', (await modal(ann)).text);
      await ann.fill('#ciName', 'Bridge');
      await click(ann, '#ciMake'); await sleep(1200);
      const cid = await ann.evaluate(() => S.circleCur);
      t.ok(cid !== 'cbridge' && asked[0] === cid, 'the new family is handed to the server', { cid, asked });
      t.eq(await ann.evaluate(c => circleData.credits, cid), 1, 'one left');
      t.eq(db.get(`circles/${cid}/kind`), 'extra', 'still an extra family, with a lifetime pass');
      t.eq(ann.errors, [], 'no errors');
    },
  },
  {
    name: 'family pass: making a family is quick: the invite sheet comes at once, the slow pass server follows behind',
    async run(t, { FakeDB, sleep, click }) {
      // the owner, 19 Dec 2026 (1.0.5): "Making a family felt a bit slow when making the name before I got to the invite
      // screen". The button waited for the pass server (seconds when it wakes up) and two rounds of reads.
      const LIFE = NOW + 100 * 365 * DAY;
      const db = dbWith(FakeDB, { kind: 'founder', pass: { until: LIFE, life: 'more', room: 8 } });
      db.set('founders/of/test-ann', 3); db.set('founders/free/test-ann', 'cbridge'); db.set('lifeCredits/test-ann', { left: 2 });
      const asked = [];
      const routes = [...on(), [/cloudfunctions\.net\/passApi\/life/, async route => {
        const req = route.request();
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
        const cid = JSON.parse(req.postData()).cid; asked.push(cid);
        await new Promise(r => setTimeout(r, 4000));   // a cold server
        db.set(`circles/${cid}/pass`, { until: LIFE, life: 'credit', room: 8 }); db.set('lifeCredits/test-ann/left', 1);
        route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ state: 'granted', cid, until: LIFE }) });
      }]];
      const ann = await t.phone({ db, routes, state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
      await ann.evaluate(() => fetchCircleRanking()); await sleep(300);
      await ann.evaluate(() => { DB_AUTH = 'tok-u1-1'; openCircles(); });
      await click(ann, '#ciNew'); await sleep(200);
      await ann.fill('#ciName', 'Game life');
      const t0 = Date.now();
      await click(ann, '#ciMake');
      const said = await ann.evaluate(() => $('#ciMake') ? $('#ciMake').textContent.trim() : '(sheet already)');
      t.ok(/Familie maken…|sheet already/.test(said), 'the button says at once that it is busy', said);
      await ann.waitForSelector('#ivSend', { timeout: 2500 });
      const took = Date.now() - t0;
      t.ok(took < 2000, 'the invite sheet is there before the pass server answers', took);
      const now = await ann.evaluate(() => ({ cid: S.circleCur, name: circleData.list[S.circleCur]?.name, n: circleData.list[S.circleCur]?.n,
        me: !!circleData.list[S.circleCur]?.members?.['test-ann'], rows: JSON.parse(localStorage.getItem(LB_CACHE) || '[]').map(e => e.id) }));
      t.ok(now.cid !== 'cbridge' && now.name === 'Game life' && now.n === 1 && now.me, 'the new family is on the phone at once', now);
      t.eq(now.rows, ['test-ann'], 'its ranking (under the sheet, for the picture) is me alone');
      await ann.waitForFunction(() => circleData.credits === 1 && circleData.list[S.circleCur]?.pass?.life === 'credit', null, { timeout: 8000 });
      t.ok(asked[0] === now.cid, 'the pass still went on the new family', asked);
      t.eq(ann.errors, [], 'no errors');
    },
  },
  {
    name: 'family: a family started before level 10 becomes the free one when the seat comes',
    async run(t, { FakeDB, sleep }) {
      const db = dbWith(FakeDB, {});   // Ann (level 40 in scores) started cbridge as an extra family, and has no seat yet
      db.set('founders/count', 3);
      const ann = await t.phone({ db, routes: on(), state: { level: 12, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
      await ann.evaluate(() => fetchCircleRanking()); await sleep(400);
      t.eq(db.get('founders/of/test-ann'), 4, 'she took seat 4');
      t.eq(db.get('circles/cbridge/kind'), 'founder', 'her family is now free for life');
      t.eq(db.get('founders/free/test-ann'), 'cbridge', 'and counts as her free one');
      t.eq(ann.errors, [], 'no errors');
    },
  },
  {
    name: 'family pass: a pass code bought on the website without a family goes on a new family typed under Enter code',
    async run(t, { FakeDB, sleep, modal, click }) {
      const LIFE = Date.UTC(9999, 0, 1);
      const db = dbWith(FakeDB, {});
      db.set('founders/of/test-ann', 3); db.set('founders/free/test-ann', 'cbridge');
      const asked = [];
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
      const routes = [...on(), [/cloudfunctions\.net\/passApi\/voucher/, route => route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ found: true, used: false, life: 'big' }) })],
        [/cloudfunctions\.net\/passApi\/redeem/, async route => {
          const req = route.request();
          if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
          const b = JSON.parse(req.postData()); asked.push(b);
          db.set(`circles/${b.cid}/pass`, { until: LIFE, life: 'big' });
          route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ state: 'granted', until: LIFE, life: 'big' }) });
        }]];
      const ann = await t.phone({ db, routes, state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cbridge' } });
      await ann.evaluate(() => fetchCircleRanking()); await sleep(300);
      await ann.evaluate(() => { DB_AUTH = 'tok-u1-1'; askInviteCode(); });
      await ann.fill('#ivCode', 'PASS2345'); await click(ann, '#ivGo'); await sleep(500);
      const m = await modal(ann);
      t.ok(/Je Familiepas/.test(m.title || '') && /plek voor 24/.test(m.text), 'the code is recognised as a Family Pass', m);
      await click(ann, '#vcNew'); await sleep(200);
      t.ok(/De Familiepas gaat er meteen op/.test((await modal(ann)).text), 'make a family for it');
      await ann.fill('#ciName', 'Kleinkinderen');
      await click(ann, '#ciMake'); await sleep(1200);
      const cid = await ann.evaluate(() => S.circleCur);
      t.ok(cid !== 'cbridge' && asked[0] && asked[0].cid === cid && asked[0].code === 'PASS2345', 'the new family gets the pass code', { cid, asked });
      t.eq(db.get(`circles/${cid}/pass/life`), 'big', 'for life');
      t.eq(ann.errors, [], 'no errors');
    },
  },
  {
    name: 'family pass: a tester (the test family) is told once about the free Familiepas+, on their own family or for their first',
    async run(t, { FakeDB, sleep, modal, click }) {
      const LIFE = Date.UTC(9999, 0, 1);
      const legacy = { name: 'De testfamilie', owner: 'admin', kind: 'legacy', t: NOW - 90 * DAY, members: { 'test-ann': card('Ann', 40), 'test-bo': card('Bo', 30) } };
      const dbA = new FakeDB({ founders: { count: 40, of: { 'test-ann': 3 } }, scores: {},
        circles: { cfamily: legacy, cown: { name: 'Familie Jansen', owner: 'test-ann', kind: 'founder', cap: 8, n: 1, t: NOW - 5 * DAY,
          pass: { until: LIFE, life: 'big', by: 'tester', src: 'tester' }, members: { 'test-ann': card('Ann', 40) } } },
        myCircles: { 'test-ann': { cfamily: NOW, cown: NOW } } });
      const ann = await t.phone({ db: dbA, routes: on(), state: { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cfamily' } });
      await ann.evaluate(() => window.__mjBoot); await sleep(400);
      let m = await modal(ann);
      t.ok(/Cadeau voor de testers/.test(m.title || '') && /Familiepas\+ gratis, voor altijd/.test(m.text) && /Familie Jansen/.test(m.text), 'the thank-you names her family', m);
      await click(ann, '#tgGo'); await sleep(500);
      m = await modal(ann);
      t.ok(m.title === 'Familie Jansen' && /Als tester heb je de Familiepas\+ gratis/.test(m.text), 'her family panel says so', m);
      await ann.evaluate(() => { closeModal(); maybeTesterThanks(); }); await sleep(200);
      t.ok(!(await modal(ann)), 'only once', await modal(ann));
      t.eq(ann.errors, [], 'no errors');
      // no family of his own yet, a lifetime credit waits; no gift yet (the tool has not run): no pop-up
      const dbB = new FakeDB({ founders: { count: 40, of: { 'test-bo': 4 } }, scores: {}, lifeCredits: { 'test-bo': { left: 1, big: 1, tester: NOW } },
        circles: { cfamily: legacy }, myCircles: { 'test-bo': { cfamily: NOW } } });
      const bo = await t.phone({ db: dbB, routes: on(), state: { level: 30, pid: 'test-bo', name: 'Bo', circleCur: 'cfamily' } });
      await bo.evaluate(() => window.__mjBoot); await sleep(400);
      m = await modal(bo);
      t.ok(/Maak je eigen familie, dan gaat hij er meteen op/.test(m.text) && m.buttons.includes('tgGo'), 'make a family for it', m);
      const dbC = new FakeDB({ founders: { count: 40, of: { 'test-bo': 4 } }, scores: {}, circles: { cfamily: legacy }, myCircles: { 'test-bo': { cfamily: NOW } } });
      const bo2 = await t.phone({ db: dbC, routes: on(), state: { level: 30, pid: 'test-bo', name: 'Bo', circleCur: 'cfamily' } });
      await bo2.evaluate(() => window.__mjBoot); await sleep(400);
      t.ok(!/testers/.test(JSON.stringify(await modal(bo2))), 'nothing before the gift is really there', await modal(bo2));
    },
  },
];
