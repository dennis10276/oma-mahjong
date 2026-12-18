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
    t.ok(/Speel met je familie/.test(line) && /een jaar gratis/.test(line), 'the win screen asks to start a family: a year free, as the website promises', line);
    t.ok(line.includes('nog 130 plekken'), 'the promotion shows how many places are left');
    // a real button (owner, 18 Dec 2026: "make it a nice button"), inside the pop-up and easy to tap
    const box = await p.evaluate(() => { const b = document.querySelector('#wFamPromo').getBoundingClientRect(), m = document.querySelector('#modalBox').getBoundingClientRect(), n = document.querySelector('#wNext').getBoundingClientRect();
      return { h: Math.round(b.height), inside: b.left >= m.left && b.right <= m.right, above: b.bottom <= n.top, bg: getComputedStyle(document.querySelector('#wFamPromo')).backgroundImage.includes('gradient') }; });
    t.ok(box.h >= 44 && box.inside && box.above && box.bg, 'it is a gold button of a tappable height above "next level"', box);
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
    t.ok(/Nodig je familie uit/.test(r.line), 'alone in my own free family: the invite button stays', r.line);
    t.ok(/een jaar gratis/.test(r.seat), 'and the news of the place among the first 250 still comes', r.seat);

    /* The Familiepas+ is promoted where it can be bought (owner, 18 Dec 2026: "promote family pass + in other screens
       (not to holders already)"): after a win and on the ranking, to a player in a family that has none yet. */
    const plusOf = async (seed, pid, state = {}, sale = true) => {
      const q = await t.phone({ db: new FakeDB({ founders: { count: 120, of: { [pid]: 12 } }, sale: { pass: sale }, ...seed }), init, state: { level: 20, pid, name: 'Ria', seen: { fam: 1 }, ...state } });
      await q.evaluate(() => window.__mjBoot);
      await q.waitForFunction(() => circleData.at > 0, null, { timeout: 8000 });
      // the home screen's family button, and the ranking (which stays free of it: the owner finds it full enough)
      const home = await q.evaluate(() => { closeModal(); show('home'); renderHomeFamily(); const b = document.querySelector('#homeFamily'); return b.hidden ? '' : b.innerText.replace(/\s+/g, ' '); });
      let homeTap = '';
      if (/Familiepas\+/.test(home)) { await click(q, '#btnHomeFamily'); await sleep(500); homeTap = await q.evaluate(() => document.querySelector('#modalBox #psClose') ? document.querySelector('#modalBox').innerText.replace(/\s+/g, ' ') : ''); await q.evaluate(() => closeModal()); }
      await q.evaluate(() => show('ranking')); await sleep(600);
      const strip = await q.evaluate(() => /Familiepas\+/.test(document.querySelector('#circleBar').innerText) ? 'on the ranking' : '');
      await q.evaluate(() => show('home'));
      await startLevel(q, 20); await winScreen(q);
      const line = await q.evaluate(() => document.querySelector('#wFamPromo')?.innerText.replace(/\s+/g, ' ') || '');
      let opened = '';
      if (/Familiepas\+/.test(line)) {
        await click(q, '#wFamPromo');
        await rewardsThrough(q, () => curScreen === 'ranking' && !!document.querySelector('#modalBox #psClose'));
        opened = await q.evaluate(() => document.querySelector('#modalBox')?.innerText.replace(/\s+/g, ' ') || '');
      }
      await q.close();
      return { strip, line, opened, home, homeTap };
    };
    const fam = (owner, n, extra = {}) => ({ name: 'Wij', owner, kind: 'founder', n, t: Date.now(),
      members: Object.fromEntries([owner, 'pB', 'pC'].slice(0, n).map(id => [id, card(id === owner ? 'Ria' : id, 20)])), ...extra });
    const mine = (pid, c) => ({ circles: { cw: c }, myCircles: { [pid]: { cw: true } }, invites: { ABC234: { cid: 'cw', by: c.owner, t: 1 } } });
    // my own family with others in it: the Familiepas+ after a win and on the ranking, and the tap opens its screen
    let q = await plusOf({ ...mine('test-buy', fam('test-buy', 3)), founders: { count: 120, of: { 'test-buy': 12 }, free: { 'test-buy': 'cw' } } }, 'test-buy');
    t.ok(/Familiepas\+ kopen/.test(q.line) && /Voor altijd · nooit reclame · 24 spelers · nog 130 plekken/.test(q.line), 'after a win: the Familiepas+, with what it is and the places left', q.line);
    t.ok(/Familiepas\+ kopen/.test(q.home) && /Voor altijd · nog 130/.test(q.home) && /Uitnodigen/.test(q.home), 'and on the home screen, in place of the family name and saying it is for sale (owner: "Kopen? not clear you can buy"), with the invite button still beside it', q.home);
    t.ok(/€\s?19,99/.test(q.homeTap), 'the home button opens the Familiepas+ screen too', q.homeTap);
    t.eq(q.strip, '', 'not on the ranking (owner, 18 Dec 2026: "already pretty full")');
    t.ok(/Familiepas\+/.test(q.opened) && /€\s?19,99/.test(q.opened), 'the tap opens the Familiepas+ screen with its price', q.opened);
    // a holder never sees it: the Familiepas+ on my family, or a lifetime credit waiting
    q = await plusOf({ ...mine('test-has', fam('test-has', 3, { pass: { until: LIFE, life: 'big' } })) }, 'test-has');
    t.ok(q.line === '' && !/Voor altijd · nog/.test(q.home) && /Wij/.test(q.home), 'never to a player whose family has the Familiepas+: home keeps the family name', q);
    t.ok(/Nog 130 van de 250/.test(q.home) && /Uitnodigen/.test(q.home), 'a holder sees how many of the 250 places are left under the family name (owner, 18 Dec 2026)', q.home);
    q = await plusOf({ ...mine('test-has2', fam('test-has2', 3, { pass: { until: LIFE, life: 'big' } })), founders: { count: 250, of: { 'test-has2': 12 } } }, 'test-has2');
    t.eq([q.line, q.home], ['', ''], 'and once the 250 places are taken the home button is gone for a holder');
    q = await plusOf({ ...mine('test-cred', fam('pB', 3, { members: { 'test-cred': card('Ria', 20), pB: card('Bo', 9), pC: card('Cas', 9) } })), lifeCredits: { 'test-cred': { left: 1, big: true } } }, 'test-cred');
    t.ok(q.line === '' && !/Voor altijd · nog/.test(q.home),  'never to a player with a Familiepas+ waiting', q);
    // not for sale (the switch is off, or the 250 places are gone), in grandma mode, or with only the test family: nothing
    q = await plusOf(mine('test-off', fam('test-off', 3)), 'test-off', {}, false);
    t.ok(q.line === '' && !/Voor altijd · nog/.test(q.home),  'not while the pass is not on sale');
    q = await plusOf({ ...mine('test-full', fam('test-full', 3)), founders: { count: 250, of: { 'test-full': 12 } } }, 'test-full');
    t.ok(q.line === '' && !/Voor altijd · nog/.test(q.home) && /Wij/.test(q.home),  'not once the 250 places are gone (then only the yearly pass is sold); a player without it keeps the family button', q);
    q = await plusOf({ circles: { cfamily: testFam('test-leg2') }, myCircles: { 'test-leg2': { cfamily: true } } }, 'test-leg2');
    t.ok(q.line === '' && !/Voor altijd · nog/.test(q.home),  'not on the test family');
    q = await plusOf(mine('test-oma2', fam('test-oma2', 3)), 'test-oma2', { name: 'OmaTest' });
    t.ok(q.line === '' && !/Voor altijd · nog/.test(q.home),  'never in grandma mode');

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
