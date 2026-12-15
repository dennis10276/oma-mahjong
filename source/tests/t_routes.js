/* The two routes (owner decision 2026-12-15, www/js/features/grandma/grandma.js): ⛰️ the steep route (the levels
   everyone has) and 🌻 the sunny route (gentler levels made on the phone, no alarm clock), each with its own level.
   Spelen starts the steep route and the sunny one sits under it; in grandma mode the other way round. PERFECT counts
   the steep route only; points of both routes count; the ranking shows the higher level, with a 🌻 when it is sunny. */
'use strict';
const DAAN = { name: 'Daan', pid: 'test-daan', level: 5 };

const homeButtons = p => p.evaluate(() => ({
  play: document.querySelector('#playLabel').textContent.trim(), playSun: document.querySelector('#btnPlay').classList.contains('sun'),
  route: document.querySelector('#routeName').textContent.trim(), routeLabel: document.querySelector('#routeLabel').textContent.trim(),
}));

module.exports = [
  {
    name: 'routes: Spelen is the steep route, the sunny route is the tile beside it; a sunny win moves only the sunny route on',
    async run(t, { solve, sleep, closeModal }) {
      const p = await t.phone({ state: DAAN });
      await p.evaluate(() => __mj.show('home')); await sleep(300);
      t.eq(await homeButtons(p), { play: 'Level 5', playSun: false, route: 'Zonnig', routeLabel: '1' }, 'Spelen with the sunny tile beside it');
      await p.evaluate(() => { localStorage.removeItem('omamj.cur'); document.querySelector('#btnRoute').click(); });
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'Z1', null, { timeout: 30000 }); await sleep(700); await closeModal(p);
      t.eq(await p.evaluate(() => [__mj.G.o.track, __mj.G.clock]), ['care', null], 'the sunny route: gentler levels, no clock');
      t.ok(await solve(p), 'sunny level 1 cleared');
      await sleep(800);
      t.eq(await p.evaluate(() => [__mj.S.level, __mj.S.sun.level, __mj.S.sun.stars[1] > 0, !!__mj.S.stars[1]]), [5, 2, true, false], 'the sunny route moved on, the steep one did not');
      t.eq(await p.evaluate(() => (document.querySelector('#wPerfect') || {}).textContent || ''), '', 'no PERFECT on the sunny route');
      t.ok(await p.evaluate(() => (document.querySelector('#wNext') || {}).textContent.includes('🌻 level 2')), 'next: the next sunny level');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'routes: in grandma mode Spelen is the sunny route and the steep route is the tile beside it',
    async run(t, { sleep }) {
      const p = await t.phone({ state: { name: 'OmaHanny', pid: 'test-oma', level: 30, sunV: undefined } });   // (her 30 levels become her sunny route)
      await p.evaluate(() => __mj.show('home')); await sleep(300);
      const h = await homeButtons(p);
      t.eq(h, { play: 'Zonnige route · Level 30', playSun: true, route: 'Steil', routeLabel: '1' }, 'her big button is the sunny route');
    },
  },
  {
    name: 'routes: once the sunny level passes the steep one, Spelen becomes the sunny route (and back)',
    async run(t, { sleep }) {
      const p = await t.phone({ state: { ...DAAN, sun: { level: 9 } } });
      await p.evaluate(() => __mj.show('home')); await sleep(300);
      t.eq(await homeButtons(p), { play: 'Zonnige route · Level 9', playSun: true, route: 'Steil', routeLabel: '5' }, 'sunny 9 > steep 5: Spelen is sunny');
      await p.evaluate(() => { localStorage.removeItem('omamj.cur'); document.querySelector('#btnPlay').click(); });
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'Z9', null, { timeout: 30000 });
      await p.evaluate(() => { __mj.S.level = 9; __mj.show('home'); }); await sleep(300);
      t.eq(await homeButtons(p), { play: 'Level 9', playSun: false, route: 'Zonnig', routeLabel: '9' }, 'equal: Spelen is steep again');
    },
  },
  {
    name: 'routes: the ranking shows the higher level with a 🌻, points of both routes count, the score carries sun',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({ scores: { 'test-ann': { name: 'Ann', avatar: '🦊', points: 500, level: 20, t: 1 } } });
      const p = await t.phone({ db, state: { ...DAAN, lvlPts: { 1: 100 }, sun: { level: 40, stars: { 1: 3 }, pts: { 1: 50, 2: 60 } } } });
      t.eq(await p.evaluate(() => [topLevel(), sunOnTop(), __mj.myPoints() >= 210]), [40, true, true], 'level 40 (sunny), points of both routes');
      await p.evaluate(() => __mj.pushScore()); await sleep(500);
      const sc = db.get('scores/test-daan');
      t.eq(sc && [sc.level, sc.sun], [40, true], 'the score: the higher level, marked sunny');
      await p.evaluate(() => { rankMode = 'all'; __mj.show('ranking'); }); await sleep(800);
      const page = await p.evaluate(() => ({ salt: !!document.querySelector('.rk-salt'), me: document.querySelector('.rrow.me .rp').textContent }));
      t.ok(page.salt, 'the wink under the ranking');
      t.ok(page.me.includes('🌻') && page.me.includes('40'), 'my row: 🌻 level 40', page);
      t.eq(await p.evaluate(() => perfectBlockers().length), 4, 'PERFECT looks at the steep route only');
    },
  },
  {
    name: 'routes: grandma doing well on the sunny route is asked once to try the steep route',
    async run(t, { sleep, modal }) {
      const p = await t.phone({ state: { name: 'OmaHanny', pid: 'test-oma', level: 1, sunV: 1, sun: { level: 52 } } });
      await p.evaluate(() => __mj.show('home')); await sleep(1300);
      const m = await modal(p);
      t.ok(m && m.buttons.includes('snYes'), 'the nudge', m);
      t.eq(await p.evaluate(() => __mj.S.sunNudge), 50, 'remembered');
      await p.evaluate(() => document.querySelector('#snNo').click()); await sleep(300);
      await p.evaluate(() => __mj.show('home')); await sleep(1300);
      t.eq(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden')), true, 'not again until level 75');
    },
  },
  {
    name: 'routes: the levels screen switches between the routes',
    async run(t, { sleep }) {
      const p = await t.phone({ state: { ...DAAN, sun: { level: 4, stars: { 1: 3, 2: 2 } } } });
      await p.evaluate(() => __mj.show('levels')); await sleep(300);
      t.eq(await p.evaluate(() => [document.querySelector('#lvRoute').hidden, document.querySelector('#levelGrid .current').textContent.trim()[0]]), [false, '5'], 'the route Spelen plays first (steep)');
      await p.evaluate(() => document.querySelector('#lvRoute [data-sun="1"]').click()); await sleep(300);
      t.eq(await p.evaluate(() => [document.querySelector('#levelsFilter').hidden, document.querySelector('#levelGrid .current').textContent.trim()[0]]), [true, '4'], 'the sunny route: its own levels, no PERFECT filter');
      t.eq(p.errors, [], 'no page errors');
    },
  },
];
