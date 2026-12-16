'use strict';
/* 2.01: after a win the game asks to start a family (once a day, from level 3, not in grandma mode) and tells a
   player straight away when the win took one of the first 500 lifetime places. */
module.exports = {
  name: 'family launch: the win screen promotes a family and announces a fresh lifetime place',
  async run(t, { FakeDB, sleep, modal, click, startLevel }) {
    const init = () => { window.__familyLaunch = true; };
    // click through the game's own pop-ups after a win (new trophies ...) until `done` holds
    const rewardsThrough = async (p, done) => {
      for (let i = 0; i < 15; i++) {
        if (await p.evaluate(done)) return true;
        const b = await p.evaluate(() => (document.querySelector('#modalBox #trOk, #modalBox #tlOk') || {}).id || '');
        if (b) await p.evaluate(id => document.getElementById(id).click(), b);
        await sleep(400);
      }
      return false;
    };
    const winScreen = async p => {
      await p.waitForFunction(() => __mj.G && __mj.G.key && !document.querySelector('#buildMsg'), null, { timeout: 30000 });
      await p.evaluate(() => win());
      await p.waitForSelector('#wNext', { timeout: 8000 });
      await sleep(300);
    };

    // a player without a family, past level 3: the promotion shows with the counter and leads to the family screen
    const db = new FakeDB({ founders: { count: 120 } });
    const p = await t.phone({ db, init, state: { level: 5, pid: 'test-promo', name: 'Ria' } });
    await p.evaluate(() => window.__mjBoot);
    await startLevel(p, 5); await winScreen(p);
    const line = await p.evaluate(() => document.querySelector('#wFamPromo')?.textContent || '');
    t.ok(/familie/i.test(line), 'the win screen asks to start a family');
    t.ok(line.includes('Nog 380 '), 'the promotion shows how many lifetime places are left');
    await click(p, '#wFamPromo');
    await rewardsThrough(p, () => curScreen === 'ranking' && !!document.querySelector('#ciNew'));
    t.ok(await p.evaluate(() => curScreen === 'ranking'), 'the promotion opens the ranking');
    t.ok(!!await p.$('#ciNew'), 'with the family panel open to start one');
    await p.evaluate(() => closeModal());

    // the same day it does not ask again
    await startLevel(p, 6); await winScreen(p);
    t.ok(!await p.$('#wFamPromo'), 'only once a day');
    await p.evaluate(() => document.querySelector('#wMenu').click());
    await rewardsThrough(p, () => curScreen === 'home');

    // grandma mode never sees it
    const g = await t.phone({ db: new FakeDB({ founders: { count: 3 } }), init, state: { level: 5, pid: 'test-oma', name: 'OmaTest' } });
    await g.evaluate(() => window.__mjBoot);
    t.ok(await g.evaluate(() => careMode()), 'OmaTest plays in grandma mode');
    await startLevel(g, 5); await winScreen(g); t.ok(!await g.$('#wFamPromo'), 'never in grandma mode');

    // the win on level 10 takes a lifetime place: the news comes right after the win, and "start" goes to the family
    const db2 = new FakeDB({ founders: { count: 7 } });
    const s = await t.phone({ db: db2, init, state: { level: 10, pid: 'test-seat', name: 'Kees', famPromoDay: '' } });
    await s.evaluate(() => window.__mjBoot);
    await startLevel(s, 10); await winScreen(s);
    await s.waitForFunction(() => S.seatNews > 0, null, { timeout: 8000 }).catch(() => {});
    t.eq(db2.get('founders/count'), 8, 'the win took place 8');
    await s.evaluate(() => document.querySelector('#wMenu').click());
    t.ok(await rewardsThrough(s, () => !!document.querySelector('#stGo')), 'the lifetime place is announced right after the win');
    await click(s, '#stGo'); await sleep(900);
    t.ok(await s.evaluate(() => curScreen === 'ranking' && !!document.querySelector('#ciName')), '"start" opens the new family form, not the menu');
  },
};
