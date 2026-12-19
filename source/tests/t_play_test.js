/* The test family moves to Google Play (circles/screen.js maybePlayTest, RULES.playTest; owner 2026-12-18: "The current
   testers&friends family should be auto testers"). A member of the test family on Android, in the app from omajong.nl,
   gets one card: "1. Word tester" opens the Google Group that is the closed test's tester list, "2. Naar Google Play"
   opens Play's opt-in page. After "Niet nu" once more, three days later; never with the switch off, outside the test
   family, in the Play app, on a computer or iPhone, or in grandma mode. */
'use strict';

const DAY = 864e5;
const NOW = Date.parse('2026-10-07T15:00:00');      // the tests' fixed clock (lib.js TODAY)
const card = (name, level) => ({ name, avatar: '😊', points: level * 100, level, j: 3, t: NOW - 30 * DAY });
const legacy = { name: 'De testfamilie', owner: 'admin', kind: 'legacy', t: NOW - 90 * DAY, members: { 'test-ann': card('Ann', 40), 'test-bo': card('Bo', 30) } };
const GROUP = 'https://groups.google.com/g/omajong', OPT_IN = 'https://play.google.com/apps/testing/nl.oma.mahjong';
const rulesOn = (on = true) => [[/\/js\/rules\.js/, async route => {
  const res = await route.fetch();
  route.fulfill({ response: res, body: (await res.text()) + `\nRULES.circles.on = true; RULES.playTest.on = ${on};\n` });
}]];
// the app as it comes from omajong.nl (installer: none) or from Play
const siteApp = () => { window.Android = { vibrate() { }, installer() { return ''; } }; };
const playApp = () => { window.Android = { vibrate() { }, installer() { return 'com.android.vending'; } }; };
const dbFor = (FakeDB, inTest = true) => new FakeDB({ founders: { count: 40, of: { 'test-ann': 3 } }, scores: {},
  circles: inTest ? { cfamily: legacy } : { cother: { ...legacy, kind: 'founder', owner: 'test-x' } },
  myCircles: { 'test-ann': inTest ? { cfamily: NOW } : { cother: NOW } } });
const ann = { level: 40, pid: 'test-ann', name: 'Ann', circleCur: 'cfamily' };

module.exports = [
  {
    name: 'play test: a tester in the app from the site gets the card once; its two taps open the group and Play',
    async run(t, { FakeDB, sleep, modal, click }) {
      const opened = [];
      const routes = [...rulesOn(), [/^https:\/\/(groups|play)\.google\.com\//, r => { opened.push(r.request().url()); r.fulfill({ status: 200, body: 'ok' }); }]];
      const p = await t.phone({ db: dbFor(FakeDB), routes, init: siteApp, state: ann });
      await p.evaluate(() => window.__mjBoot); await sleep(400);
      const m = await modal(p);
      t.ok(m && m.title === 'Oma\'s Mahjong via Google Play' && /testfamilie/.test(m.text) && /blijven gewoon bewaard/.test(m.text), 'the card', m);
      t.ok(m && m.buttons.includes('ptGroup') && m.buttons.includes('ptPlay') && m.buttons.includes('ptLater'), 'two steps and not now', m);
      t.ok(await p.evaluate(() => $('#modalBox').classList.contains('play-test')), 'its own look');
      await click(p, '#ptGroup'); await sleep(600);
      t.ok(opened.includes(GROUP), 'step 1 opens the Google Group', opened);
      // (the app hands the address to Android and stays; this browser page leaves for it)
      // back in the game later the same day: not again yet
      const p2 = await t.phone({ db: dbFor(FakeDB), routes, init: siteApp, state: { ...ann, playTest: { n: 1, t: NOW, group: NOW } } });
      await p2.evaluate(() => window.__mjBoot); await sleep(400);
      t.ok(!/Google Play/.test(((await modal(p2)) || {}).title || ''), 'not again the same day', await modal(p2));
      await p2.evaluate(() => { S.playTest.t = Date.now() - 3 * 864e5; maybePlayTest(); }); await sleep(200);
      t.ok(await p2.evaluate(() => $('#ptGroup').classList.contains('done')), 'three days later again, step 1 ticked');
      await click(p2, '#ptPlay'); await sleep(800);
      t.ok(opened.includes(OPT_IN), 'step 2 opens Play\'s tester page', opened);
      const p3 = await t.phone({ db: dbFor(FakeDB), routes, init: siteApp, state: { ...ann, playTest: { n: 1, t: NOW - 9 * DAY, play: NOW - 9 * DAY } } });
      await p3.evaluate(() => window.__mjBoot); await sleep(400);
      t.ok(!(await p3.evaluate(() => playTestDue())), 'never after the Play step');
      t.eq([p.errors, p2.errors, p3.errors].flat(), [], 'no errors');
    },
  },
  {
    name: 'play test: "Niet nu" brings it back once after three days, then never',
    async run(t, { FakeDB, sleep, modal, click }) {
      const p = await t.phone({ db: dbFor(FakeDB), routes: rulesOn(), init: siteApp, state: ann });
      await p.evaluate(() => window.__mjBoot); await sleep(400);
      t.ok(((await modal(p)) || {}).title === 'Oma\'s Mahjong via Google Play', 'first time', await modal(p));
      await click(p, '#ptLater'); await sleep(200);
      t.ok(!(await p.evaluate(() => playTestDue())), 'not the same day');
      t.ok(!(await p.evaluate(() => { S.playTest.t = Date.now() - 2 * 864e5; return playTestDue(); })), 'not after two days');
      t.ok(await p.evaluate(() => { S.playTest.t = Date.now() - 3 * 864e5; return playTestDue(); }), 'after three days');
      t.ok(await p.evaluate(() => maybePlayTest()), 'shown the second time');
      await click(p, '#ptLater'); await sleep(200);
      t.ok(!(await p.evaluate(() => { S.playTest.t = Date.now() - 30 * 864e5; return playTestDue(); })), 'after two times never again');
      t.eq(p.errors, [], 'no errors');
    },
  },
  {
    name: 'play test: never with the switch off, outside the test family, in the Play app, on a computer or iPhone, in grandma mode',
    async run(t, { FakeDB, sleep }) {
      const cases = [
        ['switch off', { routes: rulesOn(false), init: siteApp }],
        ['not in the test family', { routes: rulesOn(), init: siteApp, inTest: false }],
        ['the app from Play', { routes: rulesOn(), init: playApp }],
        ['a computer browser', { routes: rulesOn() }],
        ['iPhone', { routes: rulesOn(), ios: true }],
        ['grandma mode', { routes: rulesOn(), init: siteApp, state: { name: 'Oma Ann' } }],
      ];
      for (const [what, o] of cases) {
        const p = await t.phone({ db: dbFor(FakeDB, o.inTest !== false), routes: o.routes, init: o.init, ios: o.ios, state: { ...ann, ...(o.state || {}) } });
        await p.evaluate(() => window.__mjBoot); await sleep(300);
        t.ok(!(await p.evaluate(() => playTestDue() || !!document.getElementById('ptGroup'))), what);
        t.eq(p.errors, [], what + ': no errors');
        await p.ctx.close();
      }
    },
  },
];
