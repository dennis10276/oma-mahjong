/* Grandma keeps one thing: her own, easier levels. Since 2026-12-15 they are the sunny route, which anyone can play;
   grandma mode makes it her big Spelen button. Everything else she used to get is gone. */
'use strict';
const OMA = { name: 'OmaHanny', pid: 'test-oma', level: 12, sunV: undefined };   // (her levels move to her sunny route on start)
const DAAN = { name: 'Daan', pid: 'test-daan', level: 12 };

module.exports = [
  {
    name: 'grandma: old switches for deleted parts are ignored',
    async run(t, { FakeDB, startSun, fillTray, modal, click, sleep }) {
      const db = new FakeDB({ scores: {}, plays: { 'test-cfg-oma': {
        a: { k: 'cfg', t: 1, news: false }, b: { k: 'cfg', t: 2, nudge: false }, c: { k: 'cfg', t: 3, pro: false }, d: { k: 'cfg', t: 4, rescue: true },
        e: { k: 'cfg', t: 5, adapt: true }, f: { k: 'cfg', t: 6, gentle: true }, g: { k: 'cfg', t: 7, retry: true } } } });
      const p = await t.phone({ state: OMA, db });
      await p.evaluate(async () => { await loadCfg(); });
      t.ok(await p.evaluate(() => careMode()), 'grandma is recognised');
      t.eq(await p.evaluate(() => [__mj.S.level, __mj.S.sun.level]), [1, 12], 'her levels became her sunny route; the steep route starts at 1');
      await startSun(p, 12);
      t.eq(await p.evaluate(() => [__mj.G.o.track, __mj.G.ez]), ['care', 0], 'her own levels, no gentler deal on top');
      t.eq(await fillTray(p), 4, 'tray full');
      const m = await modal(p);
      t.ok(m && m.buttons.includes('sRetry') && !m.buttons.includes('rsBack') && !m.buttons.includes('rsRetry'), 'a full tray ends the level, as for others', m);
      t.eq(await p.evaluate(() => __mj.S.fails.Z12), 1, 'one failed try counted (on the sunny route)');
      for (let k = 0; k < 3; k++) { await click(p, '#sRetry'); await sleep(900); t.eq(await p.evaluate(() => __mj.G.ez), 0, 'retries stay as they were'); await fillTray(p); }
      t.eq(await p.evaluate(() => [Object.keys(help()).sort().join(), help().lucky.fromLevel, help().toolsGoneFrom]), ['comboMs,jokersGoneFrom,lucky,toolsGoneFrom', 10, 50], 'she gets the help everyone gets');
      t.eq(await p.evaluate(() => PARTS.map(x => x.id)), ['levels', 'perfect'], 'two parts: her route, and always PERFECT');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'others: a full tray simply ends the level, retries stay the same',
    async run(t, { startLevel, fillTray, modal, click, sleep }) {
      const p = await t.phone({ state: DAAN });
      t.ok(!(await p.evaluate(() => careMode())), 'Daan is not in grandma mode');
      await startLevel(p, 12);
      const faces0 = await p.evaluate(() => __mj.G.tiles.map(t => t.face).join());
      t.eq(await fillTray(p), 4, 'tray full');
      const m = await modal(p);
      t.ok(m && m.buttons.includes('sRetry') && !m.buttons.includes('rsBack'), 'game over', m);
      for (let k = 0; k < 3; k++) {
        await click(p, '#sRetry'); await sleep(900);
        t.eq(await p.evaluate(() => __mj.G.ez), 0, 'no easier retry');
        t.eq(await p.evaluate(() => __mj.G.tiles.map(t => t.face).join()), faces0, '"Opnieuw" gives the same deal');
        await fillTray(p);
      }
    },
  },
  {
    name: 'sunny route: gentler levels with the same points, for grandma and anyone else; the steep route stays the normal one',
    async run(t, { startLevel, startSun, solve, sleep }) {
      const p = await t.phone({ state: { ...OMA, level: 40 } });
      await startSun(p, 35);
      const g = await p.evaluate(() => { const G = __mj.G; return { track: G.o.track, down: G.down.reduce((a, b) => a + b, 0), n: G.tiles.length, scale: G.ptsScale }; });
      t.eq(g.track, 'care', 'her own set of levels');
      t.ok(g.down <= 3, 'at most 3 face-down tiles at level 35', g);
      t.ok(g.scale > 1 && Math.abs(g.scale * g.n - 86) <= 6, 'her smaller pile scores like the normal one', g);
      t.ok(p.db.plays('test-oma').some(e => e.k === 'start' && e.lv === 35 && e.tk === 'care' && e.z === 1), 'logged for the dashboard (z: sunny route)');
      t.eq(await p.evaluate(() => __mj.G.clock), null, 'no alarm clock on the sunny route');
      t.ok(await p.evaluate(() => !!__mj.G.ob), 'ice at level 35, like everyone');
      const q = await t.phone({ state: { ...DAAN, level: 40 } });
      await startLevel(q, 35);
      t.eq(await q.evaluate(() => [__mj.G.o.track || '', __mj.G.down.reduce((a, b) => a + b, 0) > 10]), ['', true], 'Daan: the normal levels');
      // Daan's saved steep level 35 is not resumed as sunny level 35
      await startSun(q, 35, false);
      t.eq(await q.evaluate(() => [__mj.G.o.track, __mj.G.key]), ['care', 'Z35'], 'the sunny level 35: its own deal, not the saved steep one');
      t.ok(await solve(q), 'and it can be cleared');
      await sleep(1500);
      t.eq(await q.evaluate(() => [__mj.S.level, __mj.S.sun.stars[35] > 0, !!__mj.S.stars[35], __mj.S.sun.pts[35] > 0]), [40, true, false, true], 'a sunny win: sunny stars and points, the steep route untouched');
    },
  },
  {
    name: 'grandma levels from 157: the climb follows her tries and stays the same for every try of a level',
    async run(t, { startSun, sleep }) {
      const att = { L157: 40, L158: 2, L159: 2, L160: 2 };
      const p = await t.phone({ state: { ...OMA, level: 161, att } });
      t.eq(await p.evaluate(() => [__mj.S.att.Z157, __mj.S.att.L157]), [40, undefined], 'her tries moved to the sunny route');
      await startSun(p, 161);
      const want = await p.evaluate(() => Layouts.careFit(161, { L157: 40, L158: 2, L159: 2, L160: 2 }));
      t.eq(await p.evaluate(() => [__mj.G.o.track, __mj.G.o.careAt, __mj.S.sun.careAt[161]]), ['care', want, want], 'her place on the climb is worked out and kept');
      t.ok(p.db.plays('test-oma').some(e => e.k === 'start' && e.lv === 161 && e.cp === want), 'logged for the dashboard (cp)');
      const faces0 = await p.evaluate(() => __mj.G.tiles.map(t => t.face).join());
      await p.evaluate(() => { __mj.S.att.Z158 = 9; });   // even if an earlier level is played again
      await p.evaluate(() => restart()); await sleep(900);
      t.eq(await p.evaluate(() => [__mj.G.o.careAt, __mj.G.tiles.map(t => t.face).join()]), [want, faces0], 'the next try: the same board');
      await startSun(p, 161, false);
      t.eq(await p.evaluate(() => [__mj.G.o.careAt, __mj.G.tiles.map(t => t.face).join()]), [want, faces0], 'opened again later: still the same board');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  { name: 'oma tag: "70 or older?" is asked once on the home screen; yes gives the PERFECT sign for good, the answer stays on the phone, Settings can change it',
    async run(t, { FakeDB, sleep, modal }) {
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ db, state: { name: 'Riet', pid: 'test-oma70', level: 12, oma70: undefined, stars: { L1: 2 } } });
      await sleep(1300);
      const m = await modal(p);
      t.ok(m && m.buttons.includes('omaYes') && m.buttons.includes('omaNo') && /70/.test(m.text), 'the question, with yes and no', m);
      t.eq(await p.evaluate(() => isPerfect()), false, 'before the answer: no sign');
      await p.evaluate(() => $('#omaYes').click()); await sleep(600);
      const tag = await modal(p);
      t.ok(tag && tag.buttons.includes('omaOk') && /PERFECT/.test(tag.text), 'yes: she is told she is always PERFECT', tag);
      await p.evaluate(() => $('#omaOk').click()); await sleep(600);
      t.eq(await p.evaluate(() => [S.oma70, isPerfect(), part('perfect'), part('levels'), modalFree()]), [true, true, true, false, true], 'the tag gives the sign; her route stays her own choice');
      t.eq((db.get('scores/test-oma70') || {}).perfect, true, 'the others see the sign');
      const sent = JSON.stringify(db.log.filter(l => l.m !== 'GET').map(l => l.body));
      t.ok(!/oma70|70/.test(sent.replace(/"t":\d+|\d{10,}/g, '')), 'the answer itself is never uploaded', sent.slice(0, 300));
      await p.evaluate(() => renderHome()); await sleep(1000);
      t.eq(await modal(p), null, 'not asked again');
      await p.evaluate(() => openSettings()); await sleep(300);
      await p.evaluate(() => $('#modalBox .tog[data-k="oma70"]').click()); await sleep(400);
      t.eq(await p.evaluate(() => [S.oma70, isPerfect()]), [false, false], 'switched off in Settings: the sign is gone');
      t.eq((db.get('scores/test-oma70') || {}).perfect, false, 'for the others too');
      await p.evaluate(() => closeModal());
      // no: nothing changes, and the question does not come back
      const q = await t.phone({ state: { name: 'Daan', pid: 'test-oma70-no', level: 12, oma70: undefined } });
      await sleep(1300);
      await q.evaluate(() => $('#omaNo').click()); await sleep(300);
      t.eq(await q.evaluate(() => [S.oma70, isPerfect(), modalFree()]), [false, false, true], 'no: no tag');
      // a new player without a name, and grandma herself, are not asked
      const n = await t.phone({ state: { name: '', pid: 'test-oma70-new', level: 1, oma70: undefined } });
      await sleep(1300);
      t.eq(await n.evaluate(() => omaAskDue()), false, 'not before she has a name');
      t.eq(await p.evaluate(() => [partOn('perfect', GRANDMA.pids[0], 'x', {}), partOn('perfect', 'pX', 'OmaJans', {}), partOn('perfect', 'pX', 'OmaJans', {}, true), partOn('perfect', 'pX', 'x', { super: true }), partOn('perfect', 'pX', 'x', { perfect: false }, true), partOn('levels', 'pX', 'OmaJans', {})]),
        [true, false, true, true, false, true], 'grandma herself has it; a name with Oma does not; the tag does; the dashboard switches win; the sunny route still follows the name');
      t.eq([p.errors, q.errors, n.errors], [[], [], []], 'no page errors');
    } },
];
