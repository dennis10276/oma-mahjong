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
    t.ok(line.includes('Nog 130 '), 'the promotion shows how many lifetime places are left');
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

    /* Hotfix 18 Dec 2026 (owner, on 1.0.1: "I don't want to see this as a family pass+ holder"): the line that asks to
       START a family is only for a player who has no family at all and no Familiepas+. A tester sits in the test family
       and has a lifetime Familiepas+ waiting, so "een jaar gratis" was both unwanted and untrue for them. */
    const LIFE = Date.UTC(9999, 0, 1), card = (name, level) => ({ name, avatar: '😊', points: level * 100, level, t: 1, j: 1 });
    const promoOf = async (seed, pid, state = {}) => {
      const q = await t.phone({ db: new FakeDB({ founders: { count: 120, of: { [pid]: 12 } }, ...seed }), init, state: { level: 20, pid, name: 'Ria', seen: { fam: 1 }, ...state } });
      await q.evaluate(() => window.__mjBoot);
      await q.waitForFunction(() => circleData.at > 0, null, { timeout: 8000 });
      const home = await q.evaluate(() => { renderHomeFamily(); return document.querySelector('#homeFamily').innerText; });
      // the "you are player N: a family, a year free" news (welcome pop-ups and after a win both call showSeatNews)
      const seat = await q.evaluate(() => { closeModal(); S.seatNews = 12; showSeatNews(); const txt = document.querySelector('#modalBox')?.innerText || ''; const open = !modalFree(); if (open) closeModal(); return open ? txt : ''; });
      await startLevel(q, 20); await winScreen(q);
      const line = await q.evaluate(() => document.querySelector('#wFamPromo')?.textContent || '');
      await q.close();
      return { line, home, seat };
    };
    const testFam = pid => ({ name: 'De testfamilie', owner: 'admin', kind: 'legacy', n: 2, t: 1, members: { [pid]: card('Ria', 20), pB: card('Bo', 9) } });
    // a tester with the Familiepas+ waiting (lifetime credit), in the test family only: the owner's own case
    let r = await promoOf({ circles: { cfamily: testFam('test-plus') }, myCircles: { 'test-plus': { cfamily: true } }, lifeCredits: { 'test-plus': { left: 1, big: true, tester: true } } }, 'test-plus');
    t.eq(r.line, '', 'a Familiepas+ holder in the test family gets no "start a family, a year free" line after a win');
    t.eq(r.seat, '', 'nor the "you are player 12: a family, a year free" news');
    t.ok(!/250/.test(r.home) && /Familiepas\+/.test(r.home), 'and the home button talks about their Familiepas+, not the free places of the first 250', r.home);
    // a Familiepas+ on an own family with nobody else in it yet: no line at all (not the invite one either)
    r = await promoOf({ circles: { cown: { name: 'Wij', owner: 'test-own', kind: 'founder', n: 1, t: 1, pass: { until: LIFE, life: 'big', room: 24 }, members: { 'test-own': card('Ria', 20) } } },
      myCircles: { 'test-own': { cown: true } }, founders: { count: 120, of: { 'test-own': 12 }, free: { 'test-own': 'cown' } } }, 'test-own');
    t.eq(r.line, '', 'a Familiepas+ holder is not asked anything after a win');
    // in somebody else's family (no pass of my own): never "start a family"
    r = await promoOf({ circles: { coth: { name: 'Buren', owner: 'pB', kind: 'founder', n: 2, t: Date.now(), members: { 'test-mem': card('Ria', 20), pB: card('Bo', 9) } } }, myCircles: { 'test-mem': { coth: true } } }, 'test-mem');
    t.eq(r.line, '', 'a player who already plays in a family is not asked to start one');
    // the test family without a gift yet: the same
    r = await promoOf({ circles: { cfamily: testFam('test-leg') }, myCircles: { 'test-leg': { cfamily: true } } }, 'test-leg');
    t.eq(r.line, '', 'a member of the test family is not asked to start one');
    // unchanged: my own free family with nobody in it still gets the invite line
    r = await promoOf({ circles: { csolo: { name: 'Wij', owner: 'test-solo', kind: 'founder', n: 1, t: Date.now(), members: { 'test-solo': card('Ria', 20) } } },
      myCircles: { 'test-solo': { csolo: true } }, founders: { count: 120, of: { 'test-solo': 12 }, free: { 'test-solo': 'csolo' } } }, 'test-solo');
    t.ok(/Nodig je familie uit/.test(r.line), 'alone in my own free family: the invite line stays', r.line);
    t.ok(/een jaar gratis/.test(r.seat), 'and the news of the place among the first 250 still comes', r.seat);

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
