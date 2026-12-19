'use strict';
/* Daag iemand uit (owner, 19 Dec 2026, idea 1 of "how do we get players to invite people", then "if i make it in less or
   more ... or later does Daan know? He should"): the win-screen button once a day on a level that is the same board for
   everyone, the challenge written to challenges/<code>, the receiver playing it without touching their own progress,
   a win reported (a loss never), the family offer after it, and the sender hearing every result, also later.
   Names are invented. */
const T = '2026-10-07', WK = '2026-10-05', NOW = Date.parse(T + 'T15:00:00');
const init = () => { window.__familyLaunch = true; };
const line = (name, more = {}) => ({ name, avatar: '🌷', frame: 'none', points: 900, level: 40, wk: WK, wkPts: 100, wkV: 2, t: NOW - 7200e3, ...more });
const DAAN = 'test-daan', LISA = 'test-lisa', CODE = 'KX7P2QRM', IC = 'FAM2CDE3';
function famDB(more = {}) {
  const others = { p1: line('Oma'), p2: line('Henk') };
  const members = Object.fromEntries(Object.entries({ ...others, [DAAN]: line('Daan') }).map(([pid, m], i) => [pid, { ...m, j: 1, t: NOW - 864e6 + i * 1000 }]));
  return { scores: { ...others, [DAAN]: line('Daan', { level: 61 }) }, circles: { c1: { name: 'Familie Jansen', owner: DAAN, kind: 'founder', cap: 8, n: 3, t: NOW - 864e6, members } },
    myCircles: { [DAAN]: { c1: NOW - 864e6 } }, founders: { count: 14, of: { [DAAN]: 9 }, free: { [DAAN]: 'c1' } }, ...more };
}
const DAAN_STATE = { name: 'Daan', pid: DAAN, level: 61, theme: 'sunflower', bg: 'sunfield', seen: { all: 1 }, circleCur: 'c1', econV: 2, circleCodes: { c1: IC } };
const ready = p => p.waitForFunction(() => typeof circleData !== 'undefined' && circleData.at > 0, null, { timeout: 10000 });
const quiet = p => p.evaluate(() => { try { closeModal(); } catch (e) { } });
const modalText = p => p.evaluate(() => (document.querySelector('#modalBox')?.innerText || '').replace(/\s+/g, ' '));
const winScreen = async (p, startLevel, sleep, lv) => {
  await startLevel(p, lv);
  await p.waitForFunction(() => __mj.G && __mj.G.key && !document.querySelector('#buildMsg'), null, { timeout: 30000 });
  await p.evaluate(() => { G.elapsed = 161; G.tStart = 0; win(); });
  await p.waitForSelector('#wNext', { timeout: 8000 }); await sleep(400);
};
const rewardsThrough = async (p, done, sleep) => {
  for (let i = 0; i < 20; i++) {
    if (await p.evaluate(done)) return true;
    const b = await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden') ? '' : (document.querySelector('#modalBox #trOk, #modalBox #tlOk, #modalBox #fnLater, #modalBox #hrOk') || {}).id || '');
    if (b) await p.evaluate(id => document.getElementById(id).click(), b);
    await sleep(400);
  }
  return false;
};
const chalSeed = (r = {}) => ({ [CODE]: { by: DAAN, bn: 'Daan', lv: 60, s: 161, t: NOW - 2 * 864e5, ic: IC, ...(Object.keys(r).length ? { r } : {}) } });

module.exports = [
  {
    name: 'challenge: the win screen offers "Daag iemand uit" once a day, only on a level that is the same for everyone; it is written with my time',
    async run(t, { FakeDB, sleep, startLevel }) {
      const db = new FakeDB(famDB({ invites: { [IC]: { cid: 'c1', by: DAAN, bn: 'Daan', t: NOW } } }));
      const p = await t.phone({ db, init, day: T, state: DAAN_STATE });
      await ready(p); await quiet(p);
      // level 30 is made for this phone's screen: no challenge
      await winScreen(p, startLevel, sleep, 30);
      t.eq(await p.evaluate(() => !!document.querySelector('#wChal')), false, 'no button on level 30 (made per phone)');
      await p.evaluate(() => closeModal());
      // a sunny level or an eased deal (help after losses) is never a challenge
      await p.evaluate(() => { localStorage.removeItem('omamj.cur'); __mj.startSun(5); }); await p.waitForFunction(() => __mj.G && __mj.G.o.sun, null, { timeout: 20000 });
      t.eq(await p.evaluate(() => chalWinBtn({ stars: 3, sun: true, daily: false })), '', 'no challenge from the sunny route');
      await startLevel(p, 60); await p.waitForFunction(() => __mj.G && __mj.G.key === 'L60', null, { timeout: 20000 });
      t.eq(await p.evaluate(() => { G.ez = 1; const b = chalWinBtn({ stars: 3, sun: false, daily: false }); G.ez = 0; return b; }), '', 'no challenge from an eased deal');
      t.eq(await p.evaluate(() => S.chalDay || ''), '', 'and the day is not used up');
      // level 60 is a table level: the button, in place of the family line
      await winScreen(p, startLevel, sleep, 60);
      const btn = await p.evaluate(() => document.querySelector('#wChal')?.innerText.replace(/\s+/g, ' ') || '');
      t.ok(/Daag iemand uit/.test(btn) && /sneller dan 2:41/.test(btn), 'the button with my time', btn);
      t.eq(await p.evaluate(() => !!document.querySelector('#wFamPromo')), false, 'and no second promo line under it');
      await p.evaluate(() => document.querySelector('#wChal').click());
      t.ok(await rewardsThrough(p, () => !!document.querySelector('#chSend'), sleep), 'the challenge sheet opens');
      const sheet = await modalText(p);
      t.ok(/level 60/i.test(sheet) && /2:41/.test(sheet), 'the message names the level and my time', sheet);
      const codes = Object.keys(db.get('challenges') || {});
      t.eq(codes.length, 1, 'one challenge in the database');
      const ch = db.get('challenges/' + codes[0]);
      t.ok(ch && ch.by === DAAN && ch.bn === 'Daan' && ch.lv === 60 && ch.s === 161 && ch.ic === IC && ch.t > 0, 'by, name, level, time and my family\'s invite code', JSON.stringify(ch));
      t.ok(/u=1&lv=60&s=161/.test(sheet) && sheet.includes('c=' + codes[0]), 'the link carries the code, level and time for the website', sheet);
      t.ok(await p.evaluate(c => !!(S.chalSent && S.chalSent[c] && S.chalSent[c].lv === 60), codes[0]), 'kept on my phone to hear the results');
      t.ok(await p.evaluate(() => !!document.querySelector('.chal-pic img')), 'with the picture of the puzzle');
      await p.evaluate(() => document.querySelector('#chClose').click()); await sleep(500);
      t.eq(await p.evaluate(() => curScreen), 'home', 'closing goes home');
      // the same day: not again
      await winScreen(p, startLevel, sleep, 60);
      t.eq(await p.evaluate(() => !!document.querySelector('#wChal')), false, 'once a day');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'challenge: the receiver plays the same level without touching their own progress; a loss is never reported, a win is, then the family',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB(famDB({ challenges: chalSeed(), invites: { [IC]: { cid: 'c1', by: DAAN, bn: 'Daan', t: NOW } } }));
      const st = { name: 'Lisa', pid: LISA, level: 12, coins: 50, theme: 'sunflower', bg: 'sunfield', seen: { all: 1 }, econV: 2 };
      const p = await t.phone({ db, init, day: T, state: st });
      await p.waitForFunction(() => typeof S !== 'undefined' && window.__mjBoot, null, { timeout: 10000 }); await quiet(p);
      // half way through my own level 12
      await p.evaluate(() => { localStorage.removeItem('omamj.cur'); __mj.startLevel(12); });
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'L12', null, { timeout: 20000 });
      const before = await p.evaluate(() => ({ level: S.level, coins: S.coins, att: JSON.stringify(S.att || {}), stars: JSON.stringify(S.stars || {}) }));
      await p.evaluate(c => offerInvite(c), CODE); await sleep(800);
      const offer = await modalText(p);
      t.ok(/Daan daagt je uit/.test(offer) && /Level 60/.test(offer) && /2:41/.test(offer), 'who, which level, the time to beat', offer);
      t.ok(/Daan ziet je naam en tijd als je hem haalt/.test(offer), 'told up front what Daan will see', offer);
      await p.click('#chGo');
      await p.waitForFunction(() => __mj.G && __mj.G.mode === 'chal' && __mj.G.level === 60, null, { timeout: 20000 });
      t.ok(await p.evaluate(() => document.querySelector('.toolbar').classList.contains('gone')), 'no helpers in a challenge (the times compare)');
      const same = await p.evaluate(() => ({ sun: !!G.o.sun, track: G.o.track, ez: G.ez || 0, tiles: JSON.stringify(G.o.spec.tiles.map(t => [t.x, t.y, t.z])) === JSON.stringify(Hard.earlySpec(60).tiles.map(t => [t.x, t.y, t.z])) }));
      t.eq(same, { sun: false, track: '', ez: 0, tiles: true }, 'the steep level 60 as it is for everyone: not sunny, not eased, the table board');
      // lost: nothing written
      await p.evaluate(() => gameOver()); await sleep(600);
      t.ok(/Net niet|Bijna|niet gelukt/i.test(await modalText(p)) && !!await p.$('#clAgain'), 'a lost try: try again', await modalText(p));
      t.eq(db.get(`challenges/${CODE}/r`), null, 'a loss is never reported');
      await p.click('#clAgain');
      await p.waitForFunction(() => __mj.G && __mj.G.mode === 'chal' && !__mj.G.done, null, { timeout: 20000 });
      // won in 1:35
      await p.evaluate(() => { G.elapsed = 95; G.tStart = 0; win(); }); await sleep(1500);
      const res = await modalText(p);
      t.ok(/Je hebt Daan verslagen/.test(res) && /1:35/.test(res) && /2:41/.test(res), 'my time against Daan\'s', res);
      const r = db.get(`challenges/${CODE}/r/${LISA}`);
      t.ok(r && r.n === 'Lisa' && r.s === 95 && r.t > 0, 'my win is written for Daan', JSON.stringify(r));
      t.ok(/Familie Jansen/.test(res) && !!await p.$('#wFamPromo'), 'then: play along in Daan\'s family', res);
      const after = await p.evaluate(() => ({ level: S.level, coins: S.coins, att: JSON.stringify(S.att || {}), stars: JSON.stringify(S.stars || {}) }));
      t.eq(after, before, 'my own level, coins, tries and stars are untouched');
      t.eq(await p.evaluate(() => (JSON.parse(localStorage.getItem('omamj.cur') || 'null') || {}).key), 'L12', 'my own level 12 is still saved');
      await p.evaluate(() => { closeModal(); __mj.startLevel(12); }); await p.waitForFunction(() => __mj.G && __mj.G.key === 'L12', null, { timeout: 20000 });
      t.ok(await p.evaluate(() => !document.querySelector('.toolbar').classList.contains('gone') && G.mode === 'level'), 'my own level 12 again, with its helpers');
      await p.evaluate(c => { G = { ...G, chal: null }; }, 0);
      await p.evaluate(c => offerInvite(c), CODE); await sleep(800); await p.click('#chGo');
      await p.waitForFunction(() => __mj.G && __mj.G.mode === 'chal', null, { timeout: 20000 });
      await p.evaluate(() => { G.elapsed = 99; G.tStart = 0; win(); }); await sleep(1500);
      t.eq(db.get(`challenges/${CODE}/r/${LISA}/s`), 95, 'a slower second win does not replace my best');
      await p.click('#wFamPromo'); await sleep(1200);
      t.ok(/Familie Jansen/.test(await modalText(p)), 'the family\'s join card', await modalText(p));
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'challenge: the sender hears every result on the next start, also days later, and again only when someone gets faster',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB(famDB({ challenges: chalSeed({ [LISA]: { n: 'Lisa', s: 95, t: NOW - 864e5 }, 'test-tim': { n: 'Tim', s: 200, t: NOW - 3600e3 } }) }));
      const st = { ...DAAN_STATE, chalSent: { [CODE]: { lv: 60, s: 161, t: NOW - 2 * 864e5, seen: {} } } };
      const p = await t.phone({ db, init, day: T, state: st });
      await ready(p);
      await p.waitForFunction(() => /uitdaging is gespeeld/.test(document.querySelector('#modalBox')?.innerText || ''), null, { timeout: 10000 }).catch(() => { });
      const txt = await modalText(p);
      t.ok(/Je uitdaging is gespeeld!/.test(txt), 'the pop-up', txt);
      t.ok(/Lisa/.test(txt) && /1:35/.test(txt) && /1:06/.test(txt), 'Lisa: faster, by how much', txt);
      t.ok(/Tim/.test(txt) && /3:20/.test(txt), 'Tim: also there, calmly', txt);
      t.ok(/gisteren/.test(txt), 'when', txt);
      t.ok(!!await p.$('#cnAgain'), 'I can try to beat Lisa\'s time');
      await p.click('#cnOk'); await sleep(400);
      t.eq(await p.evaluate(() => chalCheck()), false, 'told once');
      // Lisa gets faster: told again
      db.set(`challenges/${CODE}/r/${LISA}`, { n: 'Lisa', s: 80, t: NOW });
      t.eq(await p.evaluate(() => chalCheck()), true, 'a better time is news again');
      // my own try again lowers my time
      await p.evaluate(() => showChalNews()); await sleep(300);
      await p.click('#cnAgain');
      await p.waitForFunction(() => __mj.G && __mj.G.mode === 'chal' && __mj.G.level === 60, null, { timeout: 20000 });
      await p.evaluate(() => { G.elapsed = 70; G.tStart = 0; win(); }); await sleep(1200);
      t.ok(/1:10/.test(await modalText(p)), 'my new time', await modalText(p));
      t.eq(db.get(`challenges/${CODE}/s`), 70, 'my time in the challenge is lowered');
      t.eq(db.get(`challenges/${CODE}/r/${DAAN}`), null, 'and not written as a result of my own');
      t.eq(p.errors, [], 'no page errors');
    },
  },
];
