'use strict';
/* Daag iemand uit (owner, 19 Dec 2026, idea 1 of "how do we get players to invite people", then "if i make it in less or
   more ... or later does Daan know? He should", then "Capture the level of that player and let it be the challenge"):
   the win-screen button once a day on any level (steep or 🌻 sunny, also one made for the sender's screen or eased after
   losses), the board exactly as the sender played it written to challenges/<code>, the receiver playing that same board
   on another screen without touching their own progress, a win reported (a loss never), the family offer after it, and
   the sender hearing every result, also later. Names are invented. */
const T = '2026-10-07', WK = '2026-10-05', NOW = Date.parse(T + 'T15:00:00');
const init = () => { window.__familyLaunch = true; };
const line = (name, more = {}) => ({ name, avatar: '🌷', frame: 'none', points: 900, level: 40, wk: WK, wkPts: 100, wkV: 2, t: NOW - 7200e3, ...more });
const DAAN = 'test-daan', LISA = 'test-lisa', CODE = 'KX7P2QRM', IC = 'FAM2CDE3', SUN = 25;
function famDB(more = {}) {
  const others = { p1: line('Oma'), p2: line('Henk') };
  const members = Object.fromEntries(Object.entries({ ...others, [DAAN]: line('Daan') }).map(([pid, m], i) => [pid, { ...m, j: 1, t: NOW - 864e6 + i * 1000 }]));
  return { scores: { ...others, [DAAN]: line('Daan', { level: 61 }) }, circles: { c1: { name: 'Familie Jansen', owner: DAAN, kind: 'founder', cap: 8, n: 3, t: NOW - 864e6, members } },
    myCircles: { [DAAN]: { c1: NOW - 864e6 } }, founders: { count: 14, of: { [DAAN]: 9 }, free: { [DAAN]: 'c1' } }, ...more };
}
// Daan plays the sunny route on a small phone: his sunny boards are made for his screen and his play
const DAAN_STATE = { name: 'Daan', pid: DAAN, level: 61, theme: 'sunflower', bg: 'sunfield', seen: { all: 1 }, circleCur: 'c1', econV: 2, circleCodes: { c1: IC },
  sun: { level: 30, stars: {}, pts: {}, careAt: {} } };
const DAAN_SIZE = [360, 640];
const LISA_STATE = { name: 'Lisa', pid: LISA, level: 12, coins: 50, theme: 'sunflower', bg: 'sunfield', seen: { all: 1 }, econV: 2 };
const ready = p => p.waitForFunction(() => typeof circleData !== 'undefined' && circleData.at > 0, null, { timeout: 10000 });
const quiet = p => p.evaluate(() => { try { closeModal(); } catch (e) { } });
const modalText = p => p.evaluate(() => (document.querySelector('#modalBox')?.innerText || '').replace(/\s+/g, ' '));
const boardNow = p => p.evaluate(() => JSON.stringify(G.b0));
const sunStart = async (p, lv) => {
  await p.evaluate(lv => { localStorage.removeItem('omamj.cur'); __mj.startSun(lv); }, lv);
  await p.waitForFunction(lv => __mj.G && __mj.G.o.sun && __mj.G.level === lv && !document.querySelector('#buildMsg'), lv, { timeout: 30000 });
};
const winNow = async (p, sleep, secs = 161) => {
  await p.evaluate(s => { G.elapsed = s; G.tStart = 0; win(); }, secs);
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
// Daan's sunny level as it was dealt on his phone (the board a challenge of his carries)
let daanBoard = null;
async function sunnyBoard(t) {
  if (daanBoard) return daanBoard;
  const p = await t.phone({ init, day: T, state: DAAN_STATE, size: DAAN_SIZE });
  await p.waitForFunction(() => typeof S !== 'undefined' && window.__mjBoot, null, { timeout: 10000 }); await quiet(p);
  await sunStart(p, SUN);
  daanBoard = await boardNow(p);
  return daanBoard;
}
const chalSeed = (b, r = {}) => ({ [CODE]: { by: DAAN, bn: 'Daan', lv: SUN, z: 1, b, s: 161, t: NOW - 2 * 864e5, ic: IC, ...(Object.keys(r).length ? { r } : {}) } });

module.exports = [
  {
    name: 'challenge: the win screen offers "Daag iemand uit" once a day on any level, also a sunny one made for my phone; it carries my board as dealt',
    async run(t, { FakeDB, sleep, startLevel }) {
      const db = new FakeDB(famDB({ invites: { [IC]: { cid: 'c1', by: DAAN, bn: 'Daan', t: NOW } } }));
      const p = await t.phone({ db, init, day: T, state: DAAN_STATE, size: DAAN_SIZE });
      await ready(p); await quiet(p);
      await sunStart(p, SUN);
      const dealt = await boardNow(p);
      t.ok(JSON.parse(dealt).t.length >= 20 && JSON.parse(dealt).a > 0, 'the board as dealt is kept (piles, pictures, screen shape)');
      // never after helpers, never for the daily puzzle; an eased deal or a level made for this screen is fine
      const offers = await p.evaluate(() => {
        const one = f => { const keep = { pu: G.peekUsed, ez: G.ez }; f(); const b = chalWinBtn({ stars: 3, sun: true, daily: false }); G.peekUsed = keep.pu; G.ez = keep.ez; S.chalDay = ''; S.chalPend = null; return !!b; };
        return { peek: one(() => { G.peekUsed = 1; }), eased: one(() => { G.ez = 1; }), daily: !!chalWinBtn({ stars: 3, sun: false, daily: true }) };
      });
      t.eq(offers, { peek: false, eased: true, daily: false }, 'not after a helper, not the daily puzzle; an eased deal goes along as it is');
      t.eq(await p.evaluate(() => S.chalDay || ''), '', 'and the day is not used up by those checks');
      // the sunny win: the button, in place of the family line
      await winNow(p, sleep);
      const btn = await p.evaluate(() => document.querySelector('#wChal')?.innerText.replace(/\s+/g, ' ') || '');
      t.ok(/Daag iemand uit/.test(btn) && /sneller dan 2:41/.test(btn), 'the button with my time', btn);
      t.eq(await p.evaluate(() => !!document.querySelector('#wFamPromo')), false, 'and no second promo line under it');
      await p.evaluate(() => document.querySelector('#wChal').click());
      t.ok(await rewardsThrough(p, () => !!document.querySelector('#chSend'), sleep), 'the challenge sheet opens');
      const sheet = await modalText(p);
      t.ok(new RegExp(`level 🌻 ${SUN}`, 'i').test(sheet) && /2:41/.test(sheet), 'the message names the sunny level and my time', sheet);
      const codes = Object.keys(db.get('challenges') || {});
      t.eq(codes.length, 1, 'one challenge in the database');
      const ch = db.get('challenges/' + codes[0]);
      t.ok(ch && ch.by === DAAN && ch.bn === 'Daan' && ch.lv === SUN && ch.z === 1 && ch.s === 161 && ch.ic === IC && ch.t > 0, 'by, name, level, sunny, time and my family\'s invite code', JSON.stringify({ ...ch, b: '...' }));
      t.eq(ch && ch.b, dealt, 'the board exactly as it was dealt to me');
      t.ok(sheet.includes(`u=1&lv=${SUN}&s=161&z=1`) && sheet.includes('c=' + codes[0]), 'the link carries the code, level, time and the sunflower for the website', sheet);
      t.ok(await p.evaluate(c => !!(S.chalSent && S.chalSent[c] && S.chalSent[c].z === 1 && S.chalSent[c].b && S.chalSent[c].b.t.length), codes[0]), 'kept on my phone, with the board, to hear the results and try again');
      t.ok(await p.evaluate(() => !!document.querySelector('.chal-pic img')), 'with the picture of the puzzle');
      await p.evaluate(() => document.querySelector('#chClose').click()); await sleep(500);
      t.eq(await p.evaluate(() => curScreen), 'home', 'closing goes home');
      // the same day: not again, also not on a steep level
      await startLevel(p, 60);
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'L60' && !document.querySelector('#buildMsg'), null, { timeout: 30000 });
      await winNow(p, sleep);
      t.eq(await p.evaluate(() => !!document.querySelector('#wChal')), false, 'once a day');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'challenge: the receiver plays the sender\'s very board on another screen, without touching their own progress; a loss is never reported, a win is, then the family',
    async run(t, { FakeDB, sleep }) {
      const b = await sunnyBoard(t);
      const db = new FakeDB(famDB({ challenges: chalSeed(b), invites: { [IC]: { cid: 'c1', by: DAAN, bn: 'Daan', t: NOW } } }));
      const p = await t.phone({ db, init, day: T, state: LISA_STATE });
      await p.waitForFunction(() => typeof S !== 'undefined' && window.__mjBoot, null, { timeout: 10000 }); await quiet(p);
      // half way through my own level 12
      await p.evaluate(() => { localStorage.removeItem('omamj.cur'); __mj.startLevel(12); });
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'L12', null, { timeout: 20000 });
      const before = await p.evaluate(() => ({ level: S.level, coins: S.coins, att: JSON.stringify(S.att || {}), stars: JSON.stringify(S.stars || {}), sun: JSON.stringify(S.sun || {}) }));
      await p.evaluate(c => offerInvite(c), CODE); await sleep(800);
      const offer = await modalText(p);
      t.ok(/Daan daagt je uit/.test(offer) && new RegExp(`Level 🌻 ${SUN}`).test(offer) && /2:41/.test(offer), 'who, which level, the time to beat', offer);
      t.ok(/Daan ziet je naam en tijd als je hem haalt/.test(offer), 'told up front what Daan will see', offer);
      await p.click('#chGo');
      await p.waitForFunction(lv => __mj.G && __mj.G.mode === 'chal' && __mj.G.level === lv, SUN, { timeout: 20000 });
      t.ok(await p.evaluate(() => document.querySelector('.toolbar').classList.contains('gone')), 'no helpers in a challenge (the times compare)');
      t.eq(await boardNow(p), b, 'exactly Daan\'s board: piles, pictures, face-down tiles, gold, ice, locks and clock');
      t.eq(await p.evaluate(() => ({ faces: JSON.stringify(G.tiles.map(x => x.face)), n: G.tiles.length, title: document.querySelector('#gameTitle, .g-title, #title')?.innerText || G.title })),
        { faces: JSON.stringify(JSON.parse(b).f), n: JSON.parse(b).t.length, title: `🎯 Uitdaging · level 🌻 ${SUN}` }, 'the same pictures on the same tiles, under the sunny title');
      t.ok(await p.evaluate(() => innerWidth !== 360), 'on a screen of another size than Daan\'s');
      // lost: nothing written
      await p.evaluate(() => gameOver()); await sleep(600);
      t.ok(/Net niet|Bijna|niet gelukt/i.test(await modalText(p)) && !!await p.$('#clAgain'), 'a lost try: try again', await modalText(p));
      t.eq(db.get(`challenges/${CODE}/r`), null, 'a loss is never reported');
      await p.click('#clAgain');
      await p.waitForFunction(() => __mj.G && __mj.G.mode === 'chal' && !__mj.G.done, null, { timeout: 20000 });
      t.eq(await boardNow(p), b, 'another try: the same board again');
      // won in 1:35
      await p.evaluate(() => { G.elapsed = 95; G.tStart = 0; win(); }); await sleep(1500);
      const res = await modalText(p);
      t.ok(/Je hebt Daan verslagen/.test(res) && /1:35/.test(res) && /2:41/.test(res), 'my time against Daan\'s', res);
      const r = db.get(`challenges/${CODE}/r/${LISA}`);
      t.ok(r && r.n === 'Lisa' && r.s === 95 && r.t > 0, 'my win is written for Daan', JSON.stringify(r));
      t.ok(/Familie Jansen/.test(res) && !!await p.$('#wFamPromo'), 'then: play along in Daan\'s family', res);
      const after = await p.evaluate(() => ({ level: S.level, coins: S.coins, att: JSON.stringify(S.att || {}), stars: JSON.stringify(S.stars || {}), sun: JSON.stringify(S.sun || {}) }));
      t.eq(after, before, 'my own level, sunny route, coins, tries and stars are untouched');
      t.eq(await p.evaluate(() => (JSON.parse(localStorage.getItem('omamj.cur') || 'null') || {}).key), 'L12', 'my own level 12 is still saved');
      await p.evaluate(() => { closeModal(); __mj.startLevel(12); }); await p.waitForFunction(() => __mj.G && __mj.G.key === 'L12', null, { timeout: 20000 });
      t.ok(await p.evaluate(() => !document.querySelector('.toolbar').classList.contains('gone') && G.mode === 'level'), 'my own level 12 again, with its helpers');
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
    name: 'challenge: the sender hears every result on the next start, also days later, and again only when someone gets faster; trying again plays their own board',
    async run(t, { FakeDB, sleep }) {
      const b = await sunnyBoard(t);
      const db = new FakeDB(famDB({ challenges: chalSeed(b, { [LISA]: { n: 'Lisa', s: 95, t: NOW - 864e5 }, 'test-tim': { n: 'Tim', s: 200, t: NOW - 3600e3 } }) }));
      const st = { ...DAAN_STATE, chalSent: { [CODE]: { lv: SUN, z: 1, b: JSON.parse(b), s: 161, t: NOW - 2 * 864e5, seen: {} } } };
      const p = await t.phone({ db, init, day: T, state: st });
      await ready(p);
      await p.waitForFunction(() => /uitdaging is gespeeld/.test(document.querySelector('#modalBox')?.innerText || ''), null, { timeout: 10000 }).catch(() => { });
      const txt = await modalText(p);
      t.ok(/Je uitdaging is gespeeld!/.test(txt), 'the pop-up', txt);
      t.ok(/Lisa/.test(txt) && /1:35/.test(txt) && /1:06/.test(txt), 'Lisa: faster, by how much', txt);
      t.ok(/Tim/.test(txt) && /3:20/.test(txt), 'Tim: also there, calmly', txt);
      t.ok(/gisteren/.test(txt) && new RegExp(`Level 🌻 ${SUN}`).test(txt), 'which level and when', txt);
      t.ok(!!await p.$('#cnAgain'), 'I can try to beat Lisa\'s time');
      await p.click('#cnOk'); await sleep(400);
      t.eq(await p.evaluate(() => chalCheck()), false, 'told once');
      // Lisa gets faster: told again
      db.set(`challenges/${CODE}/r/${LISA}`, { n: 'Lisa', s: 80, t: NOW });
      t.eq(await p.evaluate(() => chalCheck()), true, 'a better time is news again');
      // my own try again: my own board, on this other screen too; it lowers my time
      await p.evaluate(() => showChalNews()); await sleep(300);
      await p.click('#cnAgain');
      await p.waitForFunction(lv => __mj.G && __mj.G.mode === 'chal' && __mj.G.level === lv, SUN, { timeout: 20000 });
      t.eq(await boardNow(p), b, 'the board I sent');
      await p.evaluate(() => { G.elapsed = 70; G.tStart = 0; win(); }); await sleep(1200);
      t.ok(/1:10/.test(await modalText(p)), 'my new time', await modalText(p));
      t.eq(db.get(`challenges/${CODE}/s`), 70, 'my time in the challenge is lowered');
      t.eq(db.get(`challenges/${CODE}/r/${DAAN}`), null, 'and not written as a result of my own');
      t.eq(p.errors, [], 'no page errors');
    },
  },
];
