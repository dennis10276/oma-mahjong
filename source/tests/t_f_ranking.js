/* 2.02 part F: the week ranking as a race you can see (family/race.js) in the game: the goal with Speel and the honest
   line, the track, "+20 vandaag" from the score line's dPts, "▲ 1 plek", the Stijger (and its Monday prize), the family
   news, a player alone, the page on three phone sizes, the upload with its fall-back. Names are invented. */
'use strict';
const fs = require('fs'), path = require('path');
const SCORE_RULES = JSON.parse(fs.readFileSync(path.join(__dirname, '../firebase/rules.json'), 'utf8')).rules.scores.$id;
const nd = v => ({ val: () => v, isString: () => typeof v === 'string', isNumber: () => typeof v === 'number', isBoolean: () => typeof v === 'boolean', hasChildren: ks => ks.every(k => k in v) });
const refused = rec => Object.entries(rec).filter(([k, v]) => !SCORE_RULES[k] || !new Function('newData', 'return ' + SCORE_RULES[k]['.validate'])(nd(v))).map(([k]) => k);

const T = '2026-10-07', WK = '2026-10-05', LAST = '2026-09-28', BEFORE = '2026-09-21';   // T: a Wednesday
const THU = '2026-10-08', SUN = '2026-10-11';
const line = (name, avatar, wkPts, more = {}) => ({ name, avatar, frame: 'none', points: 5000, level: 10, wk: WK, wkPts, wkV: 2, t: 1, prevWk: LAST, prevWkPts: 0, ...more });
const FAMILY = {
  pRiet: line('Oma Riet', '👵', 95, { prevWkPts: 40, daily: T, dPts: T + ':55', level: 9, sun: true }),
  pMarjan: line('Marjan', '🌷', 140, { prevWkPts: 180, dPts: T + ':20', level: 14 }),
  pTom: line('Tom', '🐱', 60, { prevWkPts: 90, dPts: '2026-10-06:15', level: 13 }),
  pKees: line('Kees', '🦊', 30, { prevWk: '' }),    // an older app: no dPts in its line
};
const ME = { name: 'Daan', pid: 'test-race', level: 12, econV: 2, theme: 'sunflower', bg: 'sunfield', coins: 100,
  wk: { id: WK, v: 2, pts: 125, day: T, dayWins: 1, dayPts: 40, dailyDone: '', cups: ['bronze'], postDiamond: 0, prPaid: false }, prevWk: { id: LAST, pts: 110, v: 2 } };

async function open(t, FakeDB, sleep, { state = {}, scores = FAMILY, size = [392, 800], day } = {}) {
  const p = await t.phone({ size, day, state: { ...ME, ...state }, db: new FakeDB({ scores: JSON.parse(JSON.stringify(scores)) }) });
  await p.evaluate(() => fetchOnline());
  await p.evaluate(() => __mj.show('ranking')); await sleep(400);
  return p;
}
// the moves of a visit are over (race.js raceIntro): figures on their places, the list where it glided to
const settled = p => p.waitForFunction(() => performance.now() - raceVisit.t0 > 700 && !document.getAnimations().some(a => a.effect?.target?.closest?.('#ranking') && a.effect.getComputedTiming().iterations !== Infinity && a.playState === 'running'), null, { timeout: 9000 });
const tileText = p => p.evaluate(() => document.querySelector('#rankList .race-tile').innerText.replace(/\s+/g, ' '));
// what was logged so far: sent to the database or still waiting on the phone
// (an event being sent right now is in both for a moment: each one counts once)
const evts = async (p, k) => { const seen = new Set(); return [...Object.values(p.db.get('plays/test-race') || {}), ...await p.evaluate(() => readQ())].filter(e => e.k === k && !seen.has(JSON.stringify(e)) && seen.add(JSON.stringify(e))); };
const cardText = p => p.evaluate(() => document.querySelector('#modalBox .rank-card')?.innerText.replace(/\s+/g, ' ') || '');
const rowSub = (p, name) => p.evaluate(n => [...document.querySelectorAll('#rankList .rrow')].find(r => r.querySelector('.nmt')?.textContent === n)?.querySelector('.rn small').textContent, name);

module.exports = [
  {
    name: 'race F: the tile names the person above, "one win is enough" for today\'s step, the track, Speel plays',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep);
      const tile = await tileText(p);
      t.ok(/jij · 125/.test(tile) && /tot zondag/.test(tile), 'my points under my picture, and the chip', tile);
      t.ok(/Nog 15 pt tot Marjan/.test(tile), 'the nearest goal: Marjan, 15 above', tile);
      t.ok(/Eén winst is genoeg \(\+15\)/.test(tile), 'the second win of today gives 15: enough', tile);
      t.eq(await p.evaluate(() => !!document.querySelector('.race-goal .rg')), true, 'her picture in front');
      const track = await p.evaluate(() => ({
        figs: [...document.querySelectorAll('.race-tile .rfig')].map(f => f.getAttribute('aria-label').split(' · ')[0]),
        me: !!document.querySelector('.race-tile .rfig.me'),
        cups: [...document.querySelectorAll('.race-tile .cupmark')].map(c => c.textContent + (c.classList.contains('not') ? ' grey' : '')),
      }));
      t.ok(track.figs.length <= 5 && track.me && track.figs.includes('Marjan'), 'me and the family on the track', track);
      t.eq(track.cups, ['🥉', '🥈 grey'], 'zoomed to Zilver: Brons passed in colour, Zilver grey');
      await p.click('#rkGo');
      t.ok(await p.waitForFunction(() => __mj.G && __mj.G.key === 'L12', null, { timeout: 8000 }).then(() => true, () => false), 'Speel starts the level the home button starts');
    },
  },
  {
    name: 'race F: first place shows the lead; the daily puzzle line; more than three wins says nothing; Sunday is the last day',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { state: { wk: { ...ME.wk, pts: 200 } } });
      const tile = await tileText(p);
      t.ok(/60 pt voor op Marjan/.test(tile) && /Nog 50 pt tot \S* ?Zilver/.test(tile), 'first: the lead, the next cup as the goal', tile);
      await p.evaluate(() => { S.wk.pts = 125; const lb = JSON.parse(localStorage.getItem('omamj.lb')); lb.find(e => e.id === 'pMarjan').wkPts = 143; localStorage.setItem('omamj.lb', JSON.stringify(lb)); renderRanking(); });
      t.ok(/De dagpuzzel is genoeg \(\+20\)/.test(await tileText(p)), '18 to go, a win gives 15: the daily puzzle (20) is enough');
      await p.evaluate(() => { S.daily[todayKey()] = 3; renderRanking(); });
      t.ok(/Twee winsten/.test(await tileText(p)), 'daily done: two wins');
      await p.evaluate(() => { const lb = JSON.parse(localStorage.getItem('omamj.lb')); lb.find(e => e.id === 'pMarjan').wkPts = 240; localStorage.setItem('omamj.lb', JSON.stringify(lb)); S.bestWeekPts = 0; renderRanking(); });
      t.eq(await p.evaluate(() => [!!document.querySelector('.race-line'), document.querySelector('.race-tile .wt-top .now').textContent.trim()]), [false, '🏁 125 punten'], '115 to go (Zilver 125): more than three wins, nothing said: the week\'s points stand there');
      const sun = await open(t, FakeDB, sleep, { day: SUN });
      t.ok(/Laatste dag/.test(await tileText(sun)) && !/tot zondag/.test(await tileText(sun)), 'Sunday: "Laatste dag", no countdown');
    },
  },
  {
    name: 'race F: alone, the goal is my own last week (no place, no heart); the record when it is nearer; no badge on home',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { scores: {}, state: { prevWk: { id: LAST, pts: 200, v: 2 } } });
      const tile = await tileText(p);
      t.ok(/Nog 75 pt tot vorige week/.test(tile), 'the shadow of last week', tile);
      t.eq(await p.evaluate(() => document.querySelectorAll('.race-tile .rfig.ghost').length), 1, 'the shadow stands on the track, greyed');
      t.eq(await p.evaluate(() => [document.querySelectorAll('#rankList .ghost .heart-btn').length, document.querySelector('#rankList .rrow.ghost .rk').textContent]), [0, ''], 'its row: no heart, no place');
      await p.evaluate(() => { S.bestWeekPts = 130; renderRanking(); });
      t.ok(/Nog 6 pt tot je record/.test(await tileText(p)), 'a record 5 above: 6 for a new one (a tie is no record)');
      t.eq(await p.evaluate(() => !!document.querySelector('.race-tile .prmark')), true, 'the record flag on the same track');
      await p.evaluate(() => __mj.show('home')); await sleep(200);
      t.eq(await p.evaluate(() => document.querySelector('#rankBadge').hidden), true, 'home: no "#1" alone');
    },
  },
  {
    name: 'race F: rows say what each did today (dPts), an old line says nothing, "▲" only upward and only since the last look',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { state: { rkSeen: { wk: WK, r: 3 } } });
      t.ok(/\+20 vandaag/.test(await rowSub(p, 'Marjan')), 'today\'s line: +20 vandaag');
      t.ok(/vandaag nog niet gespeeld/.test(await rowSub(p, 'Tom')), 'a line from yesterday: not played yet today');
      t.ok(!/vandaag/.test(await rowSub(p, 'Kees')), 'an older app without dPts: nothing');
      const mine = await rowSub(p, 'Daan');
      t.ok(/\+40 vandaag/.test(mine) && /▲ 1 plek/.test(mine), 'my row: my points today and one place up since my last look', mine);
      await p.evaluate(() => renderRanking()); await sleep(100);
      t.ok(/▲ 1 plek/.test(await rowSub(p, 'Daan')), 'a redraw keeps it during this look');
      await p.evaluate(() => __mj.show('home')); await p.evaluate(() => __mj.show('ranking')); await sleep(200);
      t.ok(!/▲/.test(await rowSub(p, 'Daan')), 'the next look: no change, no arrow');
      const down = await open(t, FakeDB, sleep, { state: { rkSeen: { wk: WK, r: 1 } } });
      t.ok(!/▲|▼/.test(await rowSub(down, 'Daan')), 'lower than last time: nothing');
      await settled(p);   // my own row pulses (a little larger) during the moves of a visit
      const rows = await p.evaluate(() => [...document.querySelectorAll('#rankList .rrow')].map(r => [Math.round(r.getBoundingClientRect().height), r.querySelector('.rn small').getBoundingClientRect().height < 24]));
      t.ok(rows.every(([h, one]) => h === rows[0][0] && one), 'every row the same height, one line under the name', rows);
    },
  },
  {
    name: 'race F: the Stijger (largest gain over last week) from Thursday only, as the line under the name (2.02 H)',
    async run(t, { FakeDB, sleep }) {
      const wed = await open(t, FakeDB, sleep);
      t.eq(await wed.evaluate(() => document.querySelectorAll('#rankList .rris, #rankList .riser').length), 0, 'Wednesday: not yet');
      const thu = await open(t, FakeDB, sleep, { day: THU, scores: { ...FAMILY, pMarjan: { ...FAMILY.pMarjan, dPts: THU + ':20' } } });
      const who = await thu.evaluate(() => [...document.querySelectorAll('#rankList .rrow')].filter(r => r.querySelector('.rris')).map(r => r.querySelector('.nmt').textContent));
      t.eq(who, ['Oma Riet'], 'Thursday: Oma Riet (+55 on her 40), not Marjan (fewer than last week) nor me (+15)');
      t.eq(await rowSub(thu, 'Oma Riet'), '📈 Stijger', 'she played yesterday: the Stijger alone, no "not played yet" beside it');
      t.eq(await thu.evaluate(() => document.querySelectorAll('#rankList .nm1 .riser').length), 0, 'no badge beside the name any more');
      await thu.evaluate(() => { const lb = JSON.parse(localStorage.getItem('omamj.lb')); lb.find(e => e.id === 'pRiet').dPts = '2026-10-08:55'; localStorage.setItem('omamj.lb', JSON.stringify(lb)); renderRanking(); });
      t.eq(await rowSub(thu, 'Oma Riet'), '📈 Stijger · +55 vandaag', 'and with points today: both, in that order');
      const narrow = await open(t, FakeDB, sleep, { day: THU, size: [360, 640], scores: { ...FAMILY, pRiet: { ...FAMILY.pRiet, dPts: THU + ':55', perfect: true } } });
      const cut = await narrow.evaluate(() => { const s = [...document.querySelectorAll('#rankList .rrow')].find(r => r.dataset.pid === 'pRiet').querySelector('.rn small');
        return [s.scrollWidth > s.clientWidth + 1, getComputedStyle(s.querySelector('.rris .rw')).display]; });
      t.eq(cut, [false, 'none'], '360 wide: only 📈 in the row, so "+55 vandaag" is not cut');
    },
  },
  {
    name: 'cards H: a row is one glance: name + PERFECT, one line, a small sunflower before the points, a long name keeps 8 letters',
    async run(t, { FakeDB, sleep }) {
      const long = { ...FAMILY, pRiet: { ...FAMILY.pRiet, name: 'Oma Riet van Bergen-Hoogstraten', title: 'ttl_cookie' } };
      for (const size of [[360, 740], [392, 800]]) {
        const p = await open(t, FakeDB, sleep, { scores: long, size });
        const riet = await p.evaluate(() => { const r = [...document.querySelectorAll('#rankList .rrow')].find(x => x.dataset.pid === 'pRiet');
          const n = r.querySelector('.nmt'), c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(n).font;
          return { shown: n.clientWidth, eight: c.measureText('Oma Riet').width, sub: r.querySelector('.rn small').textContent, pts: r.querySelector('.rp').textContent, sun: !!r.querySelector('.rp .rsun') }; });
        t.ok(riet.shown >= riet.eight - 1, `${size[0]} px: the name shows at least 8 letters`, riet);
        t.eq([riet.sub, riet.sun, riet.pts], ['+55 vandaag', true, '🌻95'], `${size[0]} px: one line about today, the sunny route as a small 🌻 before the points`);
        const words = await p.evaluate(() => document.querySelector('#rankList').innerText);
        t.ok(!/zonnige route|gezien|Koekjesmonster/i.test(words), `${size[0]} px: presence, nickname, heart seen and route words live on the card now`, words.slice(0, 300));
      }
    },
  },
  {
    name: 'cards H: the all-time page keeps one line (nickname first); no "tap someone" line under the list (owner, 2026-12-18)',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { scores: { ...FAMILY, pTom: { ...FAMILY.pTom, title: 'ttl_cookie' } } });
      t.eq(await p.evaluate(() => [document.querySelectorAll('#ranking .rk-hint').length, /Tik op iemand/.test(document.querySelector('#ranking').innerText)]), [0, false], 'first visit: no line of explanation under the list');
      await p.evaluate(() => { rankMode = 'all'; renderRanking(); }); await sleep(100);
      const tom = await rowSub(p, 'Tom');
      t.eq(tom, '🍪 Koekjesmonster', 'all-time: one thing under the name (the nickname), not the day line');
    },
  },
  {
    name: 'race F: one line of family news with a heart, "meer" opens up to 5 with their hearts; the sunny wink is gone from the week page',
    async run(t, { FakeDB, sleep }) {
      const snap = { wk: WK, p: { pRiet: { l: 9, w: 75, dy: '' }, pMarjan: { l: 13, w: 90, dy: '' }, pTom: { l: 13, w: 95, dy: '' }, pKees: { l: 10, w: 30, dy: '' } }, rs: [] };
      const p = await open(t, FakeDB, sleep, { state: { rkSnap: snap, heartsSent: { pRiet: T } } });
      const news = await p.evaluate(() => ({ line: document.querySelector('#rankList .rk-news')?.innerText.replace(/\s+/g, ' '), first: document.querySelector('#rankList .rl-scroll').firstElementChild.className, salt: !!document.querySelector('#rankList .rk-salt') }));
      t.ok(news.line && /📣/.test(news.line) && /meer/.test(news.line), 'the news line', news);
      t.eq([news.first, news.salt], ['rk-news', false], 'first in the list, instead of the sunny wink');
      await p.click('#rkNewsMore'); await sleep(300);
      const sheet = await p.evaluate(() => [...document.querySelectorAll('#modalBox .nw-row')].map(r => [r.querySelector('.nw-txt').textContent, r.querySelector('.nw-heart')?.textContent]));
      t.ok(sheet.length >= 4 && sheet.length <= 5, 'up to 5 items', sheet);
      const all = sheet.map(s => s[0]).join(' | ');
      t.ok(/Oma Riet won de dagpuzzel/.test(all) && /Marjan haalde level 14/.test(all) && /Marjan ging Tom voorbij/.test(all), 'what happened since my last look', all);
      t.ok(!/Daan|terug|viel/.test(all), 'nothing about me, nothing bad');
      t.ok(sheet.filter(s => /Oma Riet/.test(s[0])).every(s => s[1] === '❤️'), 'a heart already sent today shows ❤️');
      const marjan = await p.evaluate(() => [...document.querySelectorAll('#modalBox .nw-heart')].findIndex(b => b.dataset.pid === 'pMarjan'));
      await p.locator('#modalBox .nw-heart').nth(marjan).click(); await sleep(500);
      t.ok(p.db.get('hearts/pMarjan/test-race'), 'one tap sends her a heart');
      t.ok(await p.evaluate(() => [...document.querySelectorAll('#modalBox .nw-heart[data-pid="pMarjan"]')].every(b => b.textContent === '❤️')), 'and every item of hers shows it');
      // the news stays for today; on the All-time page the wink is still there
      await p.evaluate(() => { closeModal(); rankMode = 'all'; renderRanking(); }); await sleep(200);
      t.eq(await p.evaluate(() => [!!document.querySelector('#rankList .rk-salt'), !!document.querySelector('#rankList .rk-news')]), [true, false], 'All-time unchanged');
    },
  },
  {
    name: 'race F: a tap on a figure on the track opens the same card as a tap on the row',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep);
      await p.locator('.race-tile .rfig[data-pid="pMarjan"] .ra').click();   // (her picture: the stalk under it is not a button) await sleep(400);
      const fromFig = await p.evaluate(() => document.querySelector('#modalBox').innerText);
      await p.evaluate(() => closeModal()); await sleep(300);
      await p.locator('#rankList .rrow[data-pid="pMarjan"] .nmt').click(); await sleep(400);
      const fromRow = await p.evaluate(() => document.querySelector('#modalBox').innerText);
      t.ok(/Marjan/.test(fromFig) && fromFig === fromRow, 'the same card', [fromFig.slice(0, 60), fromRow.slice(0, 60)]);
    },
  },
  {
    name: 'cards H: a tap on someone above me: the gap, the honest line and Speel, three figures, the rest in one line',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { scores: { ...FAMILY, pMarjan: { ...FAMILY.pMarjan, points: 9120, stars: 39, title: 'ttl_cookie' } } });
      await p.locator('#rankList .rrow[data-pid="pMarjan"] .nmt').click(); await sleep(300);
      const c = await cardText(p);
      t.ok(/Marjan staat 15 pt voor je/.test(c) && /Eén winst is genoeg \(\+15\)/.test(c), 'the gap and the honest line of the tile', c);
      t.eq(await p.evaluate(() => [...document.querySelectorAll('#modalBox .rc-grid b')].map(b => b.textContent)), ['140', '+20', '180'], 'this week, today, last week');
      t.eq(await p.evaluate(() => document.querySelector('#modalBox .rc-facts').textContent), '⛰️ level 14 · ⭐ 39 · 📅 nog niet', 'the rest in one short line: route and level, stars, today\'s daily');
      t.ok(/🍪 Koekjesmonster/.test(await p.evaluate(() => document.querySelector('#modalBox .rc-pills').textContent)) && await p.evaluate(() => !document.querySelector('#modalBox .rc-more')), 'her nickname is a pill; nothing to say about last seen: no second line', c);
      t.ok(/#1 deze week/.test(c) && !/Stijger/.test(c), 'first this week: the pill; Wednesday: no Stijger', c);
      t.ok(!/Blokkeren|Melden/.test(c) && await p.locator('#rcHeart').count() === 1, 'without circles: a heart and Sluiten');
      t.eq((await evts(p, 'card')).map(e => e.w), ['up'], 'logged card {w: up}');
      await p.click('#rcGo');
      t.ok(await p.waitForFunction(() => __mj.G && __mj.G.key === 'L12', null, { timeout: 8000 }).then(() => true, () => false), 'Speel starts what the tile\'s Speel starts');
      t.eq((await evts(p, 'race_go')).map(e => e.g), ['card'], 'logged race_go {g: card}');
    },
  },
  {
    name: 'cards H: a tap on someone below me: my lead and what they did today, no Speel; my own card: goal, streak, dress-up',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { state: { daily: { '2026-10-06': 3, '2026-10-05': 3 }, dailyAt: {} } });
      await p.locator('#rankList .rrow[data-pid="pRiet"] .nmt').click(); await sleep(300);
      const c = await cardText(p);
      t.ok(/Je staat 30 pt voor op Oma Riet/.test(c) && /Vandaag al \+55 gehaald/.test(c), 'my lead, her day', c);
      t.ok(/🌻 level 9 · ⭐ \d+ · 📅 ✔/.test(c), 'her route and her daily', c);
      t.eq(await p.locator('#rcGo').count(), 0, 'no Speel, no alarm words below me');
      t.ok(!/kwijt|verlies|haalt je in|nog \d+ dag/i.test(c), 'nothing unkind', c);
      await p.evaluate(() => closeModal()); await sleep(200);
      await p.locator('#rankList .rrow.me .nmt').click(); await sleep(300);
      const m = await cardText(p);
      t.ok(/Daan/.test(m) && /Nog 15 pt/.test(m) && /tot Marjan/.test(m) && await p.locator('#rcGo').count() === 1, 'my own card: the tile\'s goal with Speel', m);
      t.ok(/2 dagen op rij/.test(m) && /⛰️ level 12/.test(m) && /Poppetje aankleden/.test(m), 'my streak, my line, dress-up', m);
      t.ok(!/Laatst gezien|hartje is gezien/.test(m) && await p.locator('#rcHeart').count() === 0, 'no last seen or heart for myself', m);
      t.eq((await evts(p, 'card')).map(e => e.w), ['down', 'me'], 'logged card {w: down} and {w: me}');
      await p.click('#rcDress'); await sleep(300);
      t.eq(await p.evaluate(() => [curScreen, shopTab]), ['shop', 'avatars'], 'dress-up opens the avatars in the shop');
    },
  },
  {
    name: 'cards H: the oma/opa mark beside the name (rows, climb, family box), as a pill on the card with "always PERFECT", on the plaque',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { scores: { ...FAMILY, pRiet: { ...FAMILY.pRiet, gp: 'oma', perfect: true }, pKees: { ...FAMILY.pKees, gp: 'opa', perfect: true }, pTom: { ...FAMILY.pTom, gp: 'baby' } } });
      const marks = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#rankList .rrow')].map(r => [r.querySelector('.nmt').textContent, r.querySelector('.nm1 .gp-mark')?.textContent || ''])));
      t.eq([marks['Oma Riet'], marks.Kees, marks.Tom, marks.Daan], ['👵', '👴', '', ''], 'a mark only from oma or opa');
      t.ok(await p.evaluate(() => { const r = document.querySelector('#rankList .rrow[data-pid="pRiet"]'); return [...r.querySelector('.nm1').children].map(c => c.className).join(' ') === 'nmt gp-mark' && !!r.querySelector('.rav .pf-av .pf'); }), 'name and mark; PERFECT sits on her picture (owner 17 Dec)');
      const pf = await p.evaluate(() => { const r = document.querySelector('#rankList .rrow[data-pid="pRiet"]'), a = r.querySelector('.rav .ra').getBoundingClientRect(), b = r.querySelector('.pf-av').getBoundingClientRect(), row = r.getBoundingClientRect();
        return { over: b.top < a.bottom && b.bottom > a.bottom - 14 && b.left < a.right && b.right > a.left, inRow: b.left >= row.left && b.right <= row.right && b.bottom <= row.bottom + 0.5, w: Math.round(b.width) }; });
      t.ok(pf.over && pf.inRow && pf.w <= 44, 'small, over the lower edge of the picture, inside the row', pf);
      await p.locator('#rankList .rrow[data-pid="pRiet"] .pf-av').click(); await sleep(300);
      t.ok(await p.evaluate(() => !!document.querySelector('#modalBox .perfect-plaque')), 'a tap on it still shows her plaque');
      await p.evaluate(() => closeModal()); await sleep(200);
      await p.locator('#rankList .rrow[data-pid="pRiet"] .nmt').click(); await sleep(300);
      const c = await cardText(p);
      t.ok(/👵 Oma/.test(c) && !/Voor ons altijd|Steile route t\/m/.test(c), 'the card: the pill; no reason line any more', c);
      const at = await p.evaluate(() => { const h = document.querySelector('#modalBox .rc-hero').getBoundingClientRect(), s = document.querySelector('#modalBox .rc-hero .rc-pfon').getBoundingClientRect();
        const whole = [[s.left + 2, s.top + s.height / 2], [s.left + s.width / 2, s.top + 2], [s.right - 2, s.top + s.height / 2]].every(([x, y]) => { const el = document.elementFromPoint(x, y); return !!el && !!el.closest('.rc-pfon'); });
        return [document.querySelectorAll('#modalBox .pf').length, s.left >= h.left && s.top >= h.top && s.right < h.left + h.width / 2 && s.bottom < h.top + h.height / 2, whole]; });
      t.eq(at, [1, true, true], 'PERFECT sits in the top left corner of her picture, nowhere else on the card, and the round corner cuts nothing off it (owner 17 Dec: "lop left preferably")');
      const shine = await p.evaluate(() => { const h = document.querySelector('#modalBox .rc-hero'), s = document.querySelector('#modalBox .rc-pfon').getBoundingClientRect();
        return [getComputedStyle(h, '::before').animationName, s.width >= 100]; });
      t.eq(shine, ['rcGlow', true], 'owner 17 Dec "much bigger and shining": a big sticker, and her picture glows');
      await p.click('#rcPerfect'); await sleep(300);
      t.ok(/Voor ons altijd PERFECT/.test(await p.evaluate(() => document.querySelector('#modalBox .perfect-plaque')?.innerText || '')), 'a tap on it: the plaque says why');
      await p.evaluate(() => closeModal()); await sleep(200);
      await p.locator('#rankList .rrow[data-pid="pTom"] .nmt').click(); await sleep(300);
      t.ok(!/Oma|Opa|altijd PERFECT/.test(await cardText(p)), 'no mark, no pill');
      await p.evaluate(() => { closeModal(); showPerfectPlaque(ranking(undefined, 'week').find(e => e.id === 'pKees')); }); await sleep(200);
      t.ok(await p.evaluate(() => /👴/.test(document.querySelector('#modalBox h2').innerHTML) && /altijd PERFECT/.test(document.querySelector('#modalBox').innerText)), 'the plaque: the mark by the name, always PERFECT');
      const boxes = await p.evaluate(() => { closeModal(); return [famHTML('week', undefined, 'x', true, true), (() => { const d = document.createElement('div'); d.innerHTML = rowHTML(ranking(undefined, 'week').find(e => e.id === 'pRiet'), 3, 'week'); return d.innerHTML; })()]; });
      t.ok(boxes.every(h => /gp-mark[^>]*>👵/.test(h)), 'the win screen family box and the climb rows have it too');
    },
  },
  {
    name: 'cards H 2b: a tall sheet with the whole figure on top; with a one-line row of worn pieces it still fits (1.0 at 392x800, 0.85+ at 360x640); without a figure the picture large',
    async run(t, { FakeDB, sleep }) {
      const scores = { ...FAMILY, pRiet: { ...FAMILY.pRiet, gp: 'oma', fig: '1491234524', online: Date.parse('2026-10-07T13:00:00') }, pMarjan: { ...FAMILY.pMarjan, fig: '1491234524' } };
      for (const [size, min] of [[[392, 800], 1], [[360, 640], 0.85]]) {
        const p = await open(t, FakeDB, sleep, { size, scores, state: { figOn: true, fig: { base: 'w30', hat: 'curlers' } } });
        await p.addStyleTag({ content: '#modalBox, #modalBox * { animation: none !important; transition: none !important; }' });
        for (const [who, worn] of [['pRiet', false], ['pRiet', true], ['test-race', true]]) {
          const a = await p.evaluate(([id, worn]) => { closeModal(); window.figWornHTML = worn ? () => '<div class="worn-standin" style="height:50px">7 pieces, one line</div>' : undefined; openRankCard(id);
            const b = document.querySelector('#modalBox'), r = b.getBoundingClientRect(), z = +(b.style.getPropertyValue('--fit') || 1), svg = b.querySelector('.rc-hero .rc-fig svg'), h = (document.querySelector('#rcHeart') || document.querySelector('#rcDress')).getBoundingClientRect();
            return { fit: z, tall: r.height >= innerHeight * 0.8, fig: svg ? svg.getBoundingClientRect().height / innerHeight : 0, heart: h.bottom <= innerHeight && h.top >= 0, scrolls: b.scrollHeight > b.clientHeight + 1, row: !!b.querySelector('.worn-standin') }; }, [who, worn]);
          t.ok(a.fit >= min && a.tall && a.fig >= 0.12 && a.heart && !a.scrolls && a.row === worn, `${size.join('x')} ${who}${worn ? ' with the row' : ''}: fits (${a.fit}), the figure large, the heart in view, no scrolling`, a);
        }
        await p.evaluate(() => { closeModal(); window.figWornHTML = undefined; openRankCard('pTom'); }); await sleep(300);
        t.ok(await p.evaluate(() => !!document.querySelector('#modalBox .rc-hero.none .rc-av') && /Nog geen poppetje/.test(document.querySelector('#modalBox .rc-nofig').textContent)), `${size.join('x')}: no figure: the picture large and one grey line`);
      }
    },
  },
  {
    name: 'cards H: in a family with circles the card keeps Blokkeren and Melden; a blocked player gets only the small card',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep);
      // (Tom is in the family: the ranking shows the chosen family's own players until its read is back, t_family_switch.js)
      await p.evaluate(() => { RULES.circles.on = true; circleData = { list: { c1: { name: 'Familie', owner: 'pOther', kind: 'founder', n: 2, t: Date.now(), members: { pTom: { name: 'Tom', avatar: '🐱', level: 13, points: 1300 } } } }, f: {} }; S.circleCur = 'c1'; openRankCard('pTom'); }); await sleep(300);
      t.ok(await p.locator('#rcBlock').count() === 1 && await p.locator('#rcReport').count() === 1 && await p.locator('#rcRemove').count() === 0, 'block and report, no remove for a member');
      await p.evaluate(() => { closeModal(); S.blocked = { pTom: 1 }; openRankCard('pTom'); }); await sleep(300);
      t.ok(await p.evaluate(() => !document.querySelector('#modalBox .rank-card') && /Deblokkeren/.test(document.querySelector('#modalBox').innerText)), 'blocked: no card, only the way to unblock');
    },
  },
  {
    name: 'race F: the week page fits 360x640, 392x800 and 768x1004 with 2, 4 and 12 in the family',
    async run(t, { FakeDB, sleep }) {
      const extra = ['Elisabeth-Marie', 'Opa Kees', 'Mama', 'Papa', 'Tante Wilhelmina', 'Sanne', 'Bram', 'Noor'];
      for (const size of [[360, 640], [392, 800], [768, 1004]]) for (const n of [2, 4, 12]) {
        const scores = Object.fromEntries(Object.entries(FAMILY).slice(0, Math.min(3, n - 1)));
        extra.slice(0, Math.max(0, n - 4)).forEach((name, i) => { scores['pX' + i] = line(name, '😺', 150 - i * 7, { dPts: T + ':' + i * 5 }); });
        const p = await open(t, FakeDB, sleep, { size, scores, state: { rkSnap: { wk: WK, p: {}, rs: [] } } });
        await settled(p);   // the run along the track is over: everyone stands on their own place
        const m = await p.evaluate(() => {
          const tile = document.querySelector('.race-tile').getBoundingClientRect(), block = document.querySelector('.rank-block').getBoundingClientRect();
          const sc = document.querySelector('#ranking .scroll'), go = document.querySelector('#rkGo').getBoundingClientRect(), gt = document.querySelector('.race-goal .gt').getBoundingClientRect();
          const cut = [...document.querySelectorAll('.race-tile .wt-top > span, .race-goal .gt b')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent);
          const figs = [...document.querySelectorAll('.race-tile .rfig .ra')].map(e => e.getBoundingClientRect());
          const covered = figs.some((a, i) => figs.some((b, j) => j > i && a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2));
          return { wide: sc.scrollWidth > sc.clientWidth, tileOut: tile.bottom > innerHeight, rowsSeen: block.top + 60 < innerHeight, goBeside: gt.right <= go.left + 1, cut, covered, rows: document.querySelectorAll('#rankList .rrow').length };
        });
        const tag = `${size.join('x')} with ${n}`;
        t.ok(!m.wide && !m.tileOut && m.rowsSeen && m.goBeside && !m.cut.length && !m.covered && m.rows === n, tag, m);
        await p.ctx.close();
      }
    },
  },
  {
    name: 'race F: the score line and the circle card carry dPts; older rules that refuse it still get the rest',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ db, state: { ...ME } });
      await p.evaluate(() => pushScore()); await sleep(400);
      const rec = db.get('scores/test-race');
      t.eq(rec && rec.dPts, T + ':40', 'today and the week points of today');
      t.eq(refused(rec), [], 'the new rules (rules.json) accept every field');
      t.ok(!('gp' in rec), 'no oma/opa mark unless she said so');
      await p.evaluate(() => { S.oma70 = true; S.gp = 'opa'; return pushScore(); }); await sleep(300);
      const gp = db.get('scores/test-race');
      t.eq([gp.gp, refused(gp), refused({ ...gp, gp: 'baby' })], ['opa', [], ['gp']], '2.02 H: the mark goes along; the rules take only oma or opa');
      await p.evaluate(() => { S.oma70 = false; delete S.gp; });
      // a win adds to today's points; the next day starts at 0
      const day = await p.evaluate(() => { WeekEconomy.awardWin(S, { mode: 'level', fresh: true, date: '' }); const a = S.wk.dayPts; WeekEconomy.ensureWeek(S, new Date(2026, 9, 8, 9)); return [a, S.wk.dayPts]; });
      t.eq(day, [55, 0], '+15 today, a new day from 0');
      // the published rules of today do not know dPts yet
      const q = await t.phone({ db: new FakeDB({ scores: {} }), state: { ...ME, pid: 'test-race2', oma70: true, gp: 'oma' } });
      await q.ctx.route(/\/scores\/test-race2\.json$/, route => {
        const body = route.request().postData() || '';
        if (route.request().method() === 'PUT' && (body.includes('"dPts"') || body.includes('"gp"'))) return route.fulfill({ status: 401, body: '{"error":"Permission denied"}', headers: { 'Access-Control-Allow-Origin': '*' } });
        return route.fallback();
      });
      await q.evaluate(() => pushScore()); await sleep(400);
      const old = q.db.get('scores/test-race2');
      t.ok(old && old.wkV === 2 && old.prevWk === LAST && !('dPts' in old) && !('gp' in old) && old.perfect === true, 'everything else stored (the mark waits for the rules; her sign stays)', old);
      // a circle card: the same field; a refused multi-path write goes again without it
      const r = await q.evaluate(async () => {
        RULES.circles.on = true;
        circleData = { list: { c1: { name: 'Fam', members: { 'test-race2': { name: 'Daan', j: 1, t: 1 } } } }, f: {}, at: Date.now() };
        return [circleScore().dPts, Circles.entries({ members: { a: { name: 'A', dPts: '2026-10-07:5', j: 1 } } })[0].dPts, circleScore().gp, Circles.entries({ members: { a: { name: 'A', gp: 'opa', j: 1 }, b: { name: 'B', gp: 'x', j: 2 } } }).map(e => e.gp)];
      });
      t.eq(r, [T + ':40', '2026-10-07:5', 'oma', ['opa', undefined]], 'circleScore sends them, a circle card is read with them (only oma or opa)');
      await q.ctx.route(/firebasedatabase\.app\/\.json/, route => {
        const body = route.request().postData() || '';
        if (route.request().method() === 'PATCH' && (body.includes('dPts') || body.includes('"gp"') || body.includes('/gp"'))) return route.fulfill({ status: 401, body: '{"error":"Permission denied"}', headers: { 'Access-Control-Allow-Origin': '*' } });
        return route.fallback();
      });
      t.eq(await q.evaluate(() => pushCircleCards()), true, 'the card is written without it');
      t.eq([q.db.get('circles/c1/members/test-race2/wkPts'), q.db.get('circles/c1/members/test-race2/dPts'), q.db.get('circles/c1/members/test-race2/gp')], [125, null, null], 'the rest of the card arrived');
    },
  },
  {
    name: 'race F: Monday names last week\'s Stijger beside the top three; mine pays 10 coins once',
    async run(t, { FakeDB, sleep }) {
      // the rollover keeps the week before last week as base
      const p0 = await t.phone({ state: { ...ME } });
      const base = await p0.evaluate(([LAST, BEFORE]) => { S.wk = { id: LAST, v: 2, pts: 150, day: '2026-10-04', dayWins: 0, cups: [] }; S.prevWk = { id: BEFORE, pts: 60, v: 2 }; WeekEconomy.ensureWeek(S); return S.lastWeek; }, [LAST, BEFORE]);
      t.eq([base.id, base.pts, base.base], [LAST, 150, 60], 'last week 150, the week before 60');
      // the welcome card on the first look of the week: I gained the most (+90)
      const fam = { pMarjan: line('Marjan', '🌷', 30, { prevWk: LAST, prevWkPts: 180 }), pTom: line('Tom', '🐱', 10, { prevWk: LAST, prevWkPts: 90 }) };
      const p = await t.phone({ db: new FakeDB({ scores: fam }), state: { ...ME, wbDay: '', giftDay: T, lastWeek: { id: LAST, pts: 150, v: 2, base: 60 }, wk: { ...ME.wk, pts: 0 },
        rkHist: { pMarjan: { [LAST]: 180, [BEFORE]: 170 }, pTom: { [LAST]: 90, [BEFORE]: 30 } } } });
      await p.waitForFunction(() => document.querySelector('#modalBox.welcome-card'), null, { timeout: 8000 }); await sleep(300);
      const card = await p.evaluate(() => document.querySelector('#modalBox').innerText);
      t.ok(/Jij was de Stijger van vorige week! \+10/.test(card), 'the card names me', card);
      t.eq(await p.evaluate(() => [S.coins, S.riserPaid]), [110, LAST], 'paid once');
      t.eq(await p.evaluate(([LAST, fam]) => { raceLastRiser({ id: LAST, pts: 150, base: 60 }, Object.entries(fam).map(([id, e]) => ({ id, ...e }))); return S.coins; }, [LAST, fam]), 110, 'not twice');
      // someone else: named, no coins
      const other = await p.evaluate(([LAST, fam]) => { const r = raceLastRiser({ id: LAST, pts: 150, base: 120 }, Object.entries(fam).map(([id, e]) => ({ id, ...e }))); return [riserLine(r), S.coins]; }, [LAST, fam]);
      t.eq(other, ['📈 Stijger van vorige week: Tom', 110], 'Tom (+60 on his own week) is named, nothing paid to me');
    },
  },
  {
    name: 'race F: the win screen\'s family box is unchanged (no day line, no Stijger, no news)',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { day: THU });
      const box = await p.evaluate(() => famHTML('week', ranking(undefined, 'week'), 'Familie', true, true));
      t.ok(box && !/vandaag|Stijger|rk-news|rfig|▲/.test(box), 'the box as before', box.slice(0, 200));
    },
  },
  {
    // owner, 2026-12-18: "I want the total yellow screen to be smaller. Now only 3 fit in the pink. And it should be the same height as the all time yellow"
    name: 'race tile: as tall as the All-time tile, everything inside it, more rows under it (360x640, 360x800, 392x800; 4 and 12 in the family)',
    async run(t, { FakeDB, sleep }) {
      const extra = ['Elisabeth-Marie', 'Opa Kees', 'Mama', 'Papa', 'Tante Wilhelmina', 'Sanne', 'Bram', 'Noor'];
      for (const size of [[360, 640], [360, 800], [392, 800]]) for (const n of [4, 12]) {
        const scores = { ...FAMILY };
        extra.slice(0, n - 4).forEach((name, i) => { scores['pX' + i] = line(name, '😺', 150 - i * 7, { dPts: T + ':' + i * 5 }); });
        const p = await open(t, FakeDB, sleep, { size, scores });
        await settled(p);
        const m = await p.evaluate(() => {
          const tile = document.querySelector('#rankList .race-tile'), box = tile.getBoundingClientRect(), goal = tile.querySelector('.race-goal').getBoundingClientRect();
          const out = [...tile.querySelectorAll('.wt-top, .race-goal, .rfig .ra, .ryou, .track, .cupmark')].filter(e => { const r = e.getBoundingClientRect(); return r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1 || r.right > box.right + 1; }).map(e => e.className);
          const onGoal = [...tile.querySelectorAll('.rfig .ra')].filter(e => e.getBoundingClientRect().top < goal.bottom - 3).length;   // (a picture may bob 3 px)
          const rows = document.querySelector('#rankList .rl-scroll').getBoundingClientRect();
          const whole = [...document.querySelectorAll('#rankList .rrow')].filter(r => { const b = r.getBoundingClientRect(); return b.top >= rows.top - 1 && b.bottom <= rows.bottom + 1; }).length;
          return { h: tile.offsetHeight, out, onGoal, whole };
        });
        await p.click('#rkAll');
        await p.waitForFunction(() => rankMode === 'all' && !document.querySelector('#rankViewport').classList.contains('rank-moving'), null, { timeout: 5000 });
        const all = await p.evaluate(() => document.querySelector('#rankList .all-tile').offsetHeight);
        const tag = `${size.join('x')} with ${n}`;
        t.eq(m.h, all, tag + ': the week tile is exactly as tall as the All-time tile');
        t.ok(!m.out.length && !m.onGoal, tag + ': nothing sticks out of the tile, no picture over the goal line', m);
        t.ok(m.whole >= Math.min(n, size[1] >= 800 ? 5 : 3), tag + ': whole rows under it', m);
        await p.ctx.close();
      }
    },
  },
  {
    // owner, 2026-12-18: "I want it to be clearer where you are and that you can click the icons on the ladder to show their and your profile avatar"
    name: 'race tile: my own picture says "jij" with my points and opens my card; the one I chase is marked; the finger taps until a picture was tapped',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep);
      await settled(p);
      const m = await p.evaluate(() => {
        const me = document.querySelector('#rankList .rfig.me'), rival = document.querySelector('#rankList .rfig.rival');
        const fill = document.querySelector('#rankList .track > i').getBoundingClientRect();
        const big = me.querySelector('.ra').offsetWidth, rest = [...document.querySelectorAll('#rankList .rfig:not(.me) .ra')].map(e => e.offsetWidth);
        return { tag: me.tagName, you: me.querySelector('.ryou').textContent, rival: rival?.getAttribute('aria-label'), tapOn: document.querySelector('#rankList .rtap')?.parentElement.getAttribute('aria-label'),
          taps: document.querySelectorAll('#rankList .rtap').length, bigger: rest.every(w => w < big), barAtMe: Math.abs(fill.right - (me.getBoundingClientRect().left + me.getBoundingClientRect().width / 2)) < 3,
          buttons: [...document.querySelectorAll('#rankList .rfig')].every(f => f.tagName === 'BUTTON') };
      });
      t.eq([m.tag, m.you], ['BUTTON', 'jij · 125'], 'my picture is a button with "jij" and my points under it');
      t.ok(m.bigger && m.buttons, 'mine is the biggest; every family picture is a button', m);
      t.ok(/^Marjan/.test(m.rival || '') && m.barAtMe, 'Marjan (15 above) is marked as the one I chase; the white bar ends at my picture', m);
      t.ok(m.taps === 1 && /^Marjan/.test(m.tapOn || ''), 'one finger, tapping her picture', m);
      await p.click('#rankList .rfig.me .ra'); await sleep(300);
      t.ok(/Daan/.test(await cardText(p)) && /Poppetje aankleden|Kleed/.test(await cardText(p)), 'a tap on my own picture: my own card', await cardText(p));
      t.eq(await p.evaluate(() => [S.rkTap, document.querySelectorAll('#ranking .rtap').length]), [1, 0], 'a picture was tapped: the finger is gone');
      await p.evaluate(() => { closeModal(); renderRanking(true); }); await settled(p);
      t.eq(await p.evaluate(() => document.querySelectorAll('#ranking .rtap').length), 0, 'and it stays away on the next visit');
      await p.click('#rankList .rfig.rival .ra'); await sleep(300);
      t.ok(/Marjan staat 15 pt voor je/.test(await cardText(p)), 'a tap on her picture: her card', await cardText(p));
    },
  },
  {
    // owner, 2026-12-18: "more animations ... like showing where you are on the ranking if a bit down and who you are competing with"
    name: 'ranking: far down the list it glides to my own row (week and All-time), the row above me nods; a redraw does not start the moves over',
    async run(t, { FakeDB, sleep }) {
      const scores = {};
      ['Elisabeth', 'Opa Kees', 'Mama', 'Papa', 'Wilhelmina', 'Sanne', 'Bram', 'Noor', 'Puk', 'Wies'].forEach((name, i) => { scores['pX' + i] = line(name, '😺', 400 - i * 25, { level: 40 - i, dPts: T + ':' + i * 5 }); });
      const p = await open(t, FakeDB, sleep, { size: [360, 640], scores });   // I have 125: 11th of 11... Wies has 175
      const seen = () => p.evaluate(() => { const rows = document.querySelector('#rankList .rl-scroll').getBoundingClientRect(), me = document.querySelector('#rankList .rrow.me').getBoundingClientRect(); return me.top >= rows.top - 1 && me.bottom <= rows.bottom + 1; });
      t.eq(await p.evaluate(() => document.querySelector('#rankList .rl-scroll').scrollTop), 0, 'the visit starts at the top of the list');
      t.eq(await seen(), false, '(my row is below the fold there)');
      t.ok(await p.waitForFunction(() => { const rows = document.querySelector('#rankList .rl-scroll').getBoundingClientRect(), me = document.querySelector('#rankList .rrow.me').getBoundingClientRect(); return me.bottom <= rows.bottom + 1; }, null, { timeout: 6000 }).then(() => true, () => false), 'the list glided to my own row');
      const m = await p.evaluate(() => { const r = document.querySelector('#rankList .rrow.rival-row'); return { who: r?.querySelector('.nmt').textContent, words: document.querySelectorAll('#ranking .rk-gap, #ranking .rgap').length, next: r?.nextElementSibling.classList.contains('me') }; });
      t.eq(m, { who: 'Wies', words: 0, next: true }, 'the row right above mine is the one I chase: it nods; no chip between the rows, no striped piece on the track (owner, 2026-12-18: "I dont like this")');
      // fresh scores come in during the moves: they go on (a negative delay), they do not start again
      const el = await p.evaluate(() => { renderRanking(); return parseInt(document.querySelector('#rankList .race-tile').style.getPropertyValue('--el')); });
      t.ok(el < -300, 'a redraw during the moves carries how far they are', el);
      t.eq(await seen(), true, 'and the list stays where it glided to');
      await p.evaluate(() => { raceVisit.t0 = -1e9; renderRanking(); });
      t.eq(await p.evaluate(() => [document.querySelectorAll('#rankList .intro').length, document.querySelectorAll('#rankList .rival-row').length]), [0, 0], 'after the moves a redraw is still');
      // owner, 19 Dec 2026: "the animation is faster now ... Too fast": a redraw counted from the moment of the first draw,
      // not from what the screen showed, so every fresh score made the moves jump on. Now it goes on exactly there.
      await p.evaluate(() => renderRanking(true)); await sleep(250);
      const at = await p.evaluate(() => { const a = document.querySelector('#rankList .race-tile .track > i').getAnimations().find(x => x.animationName === 'raceFill'); const was = a.currentTime; renderRanking(); return { was, el: -parseInt(document.querySelector('#rankList .race-tile').style.getPropertyValue('--el')) }; });
      t.ok(Math.abs(at.el - at.was) < 30, 'a redraw early in the moves goes on where the screen was (no jump)', at);
      await settled(p);
      await p.click('#rkAll');
      await p.waitForFunction(() => rankMode === 'all' && !document.querySelector('#rankViewport').classList.contains('rank-moving'), null, { timeout: 5000 });
      t.ok(await p.waitForFunction(() => { const rows = document.querySelector('#rankList .rl-scroll').getBoundingClientRect(), me = document.querySelector('#rankList .rrow.me').getBoundingClientRect(); return me.bottom <= rows.bottom + 1 && me.top >= rows.top - 1; }, null, { timeout: 6000 }).then(() => true, () => false), 'All-time: the list glides to my row there too');
      // near the top nothing moves
      const q = await open(t, FakeDB, sleep, { size: [360, 640], scores, state: { wk: { ...ME.wk, pts: 390 } } });
      await settled(q); await sleep(500);
      t.eq(await q.evaluate(() => document.querySelector('#rankList .rl-scroll').scrollTop), 0, 'second of eleven: the list stays at the top');
    },
  },
  {
    // hotfix after 1.0.1 (owner, 2026-12-18: "On the right side the heart is cut off"): a long line of family news on top of
    // the list made the list's one column wider than the pink block, and every row with it
    name: 'ranking hotfix: a long family news line does not push the rows out of the pink block (hearts whole, week and All-time, news sheet, 360 and 392 wide)',
    async run(t, { FakeDB, sleep }) {
      const scores = JSON.parse(JSON.stringify(FAMILY));
      scores.pMarjan.name = 'Rashmiisookdebeste'; scores.pMarjan.level = 122;
      scores.pTom.name = 'Elisabeth-Marie van A'; scores.pTom.level = 45;
      // the family as this phone saw it last: both were on a lower level, so two long news lines ("... haalde level 122")
      const rkSnap = { wk: WK, p: { pMarjan: { l: 100, w: 140, dy: '' }, pTom: { l: 10, w: 60, dy: '' } }, rs: [] };
      const inside = p => p.evaluate(() => {
        const out = [];
        for (const box of document.querySelectorAll('#rankList .rl-scroll, #modalBox .news-list')) {
          const b = box.getBoundingClientRect();
          if (box.scrollWidth > box.clientWidth + 1) out.push(`${box.className}: ${box.scrollWidth} wide in ${box.clientWidth}`);
          for (const el of box.querySelectorAll('.rrow, .rk-news, .nw-row, .heart-btn, .nw-heart, .rp')) {
            const r = el.getBoundingClientRect();
            if (r.left < b.left - 1 || r.right > b.right + 1) out.push(`${el.className} sticks out ${Math.round(Math.max(b.left - r.left, r.right - b.right))} px`);
          }
        }
        return out;
      });
      for (const size of [[360, 800], [392, 800]]) {
        const p = await open(t, FakeDB, sleep, { size, scores, state: { rkSnap } });
        await settled(p);
        const tag = size.join('x');
        t.ok(/haalde level/.test(await p.evaluate(() => document.querySelector('#rankList .rk-news')?.textContent || '')), tag + ': (the long news line is on top of the list)');
        t.eq(await inside(p), [], tag + ': week page: the news line, every row and every heart stay inside the pink block');
        t.eq(await p.evaluate(() => document.querySelectorAll('#rankList .rrow .heart-btn').length), 4, tag + ': (four hearts to check)');
        await p.click('#rkNewsMore'); await sleep(300);
        t.eq(await inside(p), [], tag + ': the news sheet: every line and heart inside');
        await p.evaluate(() => closeModal());
        await p.click('#rkAll');
        await p.waitForFunction(() => rankMode === 'all' && !document.querySelector('#rankViewport').classList.contains('rank-moving'), null, { timeout: 5000 });
        t.eq(await inside(p), [], tag + ': All-time page: every row and heart inside');
        // the same kind of list elsewhere: the small family box (win screen, podium, "passed" pop-up), in a pop-up, with and without hearts
        for (const [mode, hearts, activity] of [['week', true, false], ['week', false, true], ['all', true, false]]) {
          const box = await p.evaluate(([mode, hearts, activity]) => {
            openModal(`<div id="famProbe">${famHTML(mode, null, undefined, hearts, activity)}</div>`);
            const b = document.querySelector('#famProbe .fam-box'), r = b.getBoundingClientRect();
            const out = [...b.querySelectorAll('.fam-row, .fam-row > *, .fam-row button')].filter(e => { const q = e.getBoundingClientRect(); return q.left < r.left - 1 || q.right > r.right + 1; }).map(e => e.className);
            const res = { rows: b.querySelectorAll('.fam-row').length, wide: b.scrollWidth > b.clientWidth + 1, out };
            closeModal();
            return res;
          }, [mode, hearts, activity]);
          t.ok(box.rows >= 4 && !box.wide && !box.out.length, `${tag}: the family box (${mode}${hearts ? ', hearts' : ''}${activity ? ', win screen' : ''}) keeps every row and button inside`, box);
        }
        await p.ctx.close();
      }
    },
  },
];
