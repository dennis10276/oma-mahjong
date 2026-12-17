/* 2.02 part C (features/welcome, rewards/streak, family/ranking, rewards/tasks): one welcome card on the first home visit
   of the day instead of a row of pop-ups; at most one other start-up pop-up per app open; the streak on home, the
   calendar and the daily win screen; someone to beat when alone; the task chip says what it is. */
'use strict';

const TODAY = '2026-10-07';             // lib.js: the tests' fixed day (a Wednesday)
const day = n => { const d = new Date(2026, 9, 7 - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const daily = (...ns) => Object.fromEntries(ns.map(n => [day(n), 3]));
// a player whose card is due today (lib.js sets wbDay to today, so every other test skips the card)
const due = (extra = {}) => ({ name: 'Wiebe', pid: 'test-wb', level: 12, wbDay: '', giftDay: '', ...extra });
const cardOpen = p => p.waitForSelector('#modalBox.welcome-card', { timeout: 8000 }).then(() => true, () => false);
const events = (p, k) => Object.values(p.db.get('plays/test-wb') || {}).filter(e => e.k === k);
// on how many of 20 days the three tasks hold "Stuur een hartje"
async function heartDays(p) {
  let n = 0;
  for (let d = 1; d <= 20; d++) {
    await p.clock.setFixedTime(new Date(2026, 10, d, 15));
    n += await p.evaluate(() => { S.tasks = null; return ensureTasks().list.some(x => x.id === 'heart') ? 1 : 0; });
  }
  await p.clock.setFixedTime(new Date(TODAY + 'T15:00:00'));
  return n;
}
const flush = p => p.evaluate(() => flushLog && flushLog());

module.exports = [
  {
    name: 'welcome C: a solo player gets one short card a day: greeting, gift by streak day, daily; nothing else pops up',
    async run(t, { sleep, FakeDB }) {
      const p = await t.phone({ state: due({ daily: daily(1, 2, 3), coins: 100 }), db: new FakeDB({ scores: {} }) });
      t.ok(await cardOpen(p), 'the card opens');
      const text = await p.evaluate(() => document.querySelector('#modalBox').innerText);
      t.ok(/Wiebe!/.test(text), 'greets by name', text);
      t.ok(/Dag 4/.test(text), 'the gift says which day of the streak it is', text);
      t.ok(/3 dagen op rij/.test(text) && /dagpuzzel van vandaag wacht/i.test(text), 'the streak and today\'s puzzle', text);
      t.eq(await p.evaluate(() => document.querySelectorAll('#modalBox .wb-row').length), 2, 'only gift and daily: no empty sections');
      t.ok(await p.evaluate(() => !!document.querySelector('#wbPlay') && !!document.querySelector('#wbDaily')), 'two buttons: play and daily');
      const c0 = await p.evaluate(() => S.coins);
      await p.click('#wbGift'); await sleep(300);
      t.eq(await p.evaluate(c => S.coins - c, c0), 6, 'day 4 of the streak gives 6 coins');
      t.ok(/\+6 munten/.test(await p.evaluate(() => document.querySelector('#wbGift').innerText)), 'and the card says so');
      await p.click('#wbClose'); await sleep(1800);
      t.eq(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden')), true, 'no gift pop-up after the card');
      t.eq(await p.evaluate(() => S.wbDay), TODAY, 'remembered for today');
      await flush(p); await sleep(300);
      t.eq(events(p, 'welcome').map(e => e.tap), ['close'], 'logged welcome {tap}');
      t.eq(events(p, 'gift').map(e => e.coins), [6], 'the gift is logged once');
      await p.reload(); await p.waitForFunction(() => window.__mjReady); await sleep(2500);
      t.eq(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden')), true, 'the same day: no card again');
    },
  },
  {
    name: 'welcome C: a gift left unopened is not lost; Spelen starts the level; level 1 and before the intro: no card',
    async run(t, { sleep, FakeDB }) {
      const p = await t.phone({ state: due({ coins: 50 }), db: new FakeDB({ scores: {} }) });
      t.ok(await cardOpen(p), 'the card opens');
      const c0 = await p.evaluate(() => S.coins);
      await p.click('#wbPlay'); await sleep(1200);
      t.eq(await p.evaluate(c => [S.coins - c, S.giftDay, __mj.G && __mj.G.key], c0), [5, TODAY, 'L12'], 'gift added (no streak: 5), level 12 started');
      for (const st of [{ level: 1 }, { seenIntro: false }]) {
        const q = await t.phone({ state: due(st), db: new FakeDB({ scores: {} }) });
        await q.waitForTimeout(3000);
        t.eq(await q.evaluate(() => !!document.querySelector('#modalBox.welcome-card') && !document.querySelector('#modal').classList.contains('hidden')), false, 'no card: ' + JSON.stringify(st));
        await q.ctx.close();
      }
    },
  },
  {
    name: 'welcome C: hearts, who passed you and last week are in the card, and their own pop-ups stay away',
    async run(t, { sleep, FakeDB }) {
      const oldWeek = '2026-09-28';
      const db = new FakeDB({
        scores: {
          pMama: { name: 'Mama', avatar: '🌷', level: 30, points: 9000, t: 1, prevWk: oldWeek, prevWkPts: 200 },
          pOpa: { name: 'Opa', avatar: '🧓', level: 8, points: 100, t: 1, prevWk: oldWeek, prevWkPts: 50 },
        },
        hearts: { 'test-wb': { pMama: { name: 'Mama', t: Date.parse('2026-10-07T09:00:00') } } },
      });
      const p = await t.phone({ db, size: [360, 640], state: due({ name: 'Elisabeth-Marie', famBelow: ['pMama', 'pOpa'], wk: { id: oldWeek, v: 2, pts: 350 } }) });
      t.ok(await cardOpen(p), 'the card opens');
      await sleep(400);
      const text = await p.evaluate(() => document.querySelector('#modalBox').innerText);
      t.ok(/Mama stuurde je een hartje/.test(text), 'the heart', text);
      t.ok(/Mama haalde je in \(level 30\)/.test(text) && /2e in de familie/.test(text), 'who passed you', text);
      t.ok(/won vorige week/.test(text) && /Jij, vorige week: 350 punten\. Haal je dat weer\?/.test(text), 'last week, and its points as the target, in full', text);
      t.eq(await p.evaluate(() => [...document.querySelectorAll('#modalBox .wb-txt b, #modalBox .wb-txt small, #modalBox .wb-hi')]
        .filter(e => { const cs = getComputedStyle(e); return cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none' || e.scrollWidth > e.clientWidth + 1 || (cs.overflow !== 'visible' && e.scrollHeight > e.clientHeight + 1); }).map(e => e.textContent)), [], 'nothing cut off at 360 px with a long name');
      t.eq(await p.evaluate(() => [S.passedNews, S.lastWeek, S.pendingHearts.length]), [null, null, 0], 'taken by the card');
      await p.click('#modalBox [data-back="pMama"]'); await sleep(600);
      t.ok(!!db.get('hearts/pMama/test-wb'), 'a heart back is sent');
      t.ok(await p.evaluate(() => document.querySelector('[data-back="pMama"]').disabled), 'once');
      await p.click('#wbClose'); await sleep(800);
      // the week was won: its trophy comes right after the card, then nothing else of these
      const m = await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden') ? '' : document.querySelector('#modalBox').innerText);
      t.ok(!/hartje voor jou|haalde je in|Vorige week/i.test(m), 'no hearts, passed or podium pop-up', m);
      await p.evaluate(() => { while (!document.querySelector('#modal').classList.contains('hidden')) document.querySelector('#modalBox button:last-of-type').click(); });
      await sleep(2500);
      t.eq(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden')), true, 'and none later');
      await flush(p); await sleep(300);
      t.eq(events(p, 'heart_back').length, 1, 'logged heart_back');
    },
  },
  {
    name: 'welcome C: at most one other start-up pop-up per app open, after the card; the rest waits for the next open',
    async run(t, { sleep, FakeDB }) {
      // the seat number and "70 or older?" are both due
      const p = await t.phone({ state: due({ seatNews: 42, oma70: undefined }), db: new FakeDB({ scores: {} }) });
      t.ok(await cardOpen(p), 'the card first');
      await p.click('#wbClose'); await sleep(1500);
      t.ok(/speler 42/i.test(await p.evaluate(() => document.querySelector('#modalBox').innerText)), 'then the seat number (first in order)');
      await p.click('#stLater'); await sleep(2500);
      t.eq(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden')), true, 'not the question as well');
      await p.reload(); await p.waitForFunction(() => window.__mjReady); await sleep(2500);
      t.ok(/70/.test(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden') ? '' : document.querySelector('#modalBox').innerText)), 'the next open: the question');
    },
  },
  {
    name: 'streak C: the daily win notes the day, pays the day-3 milestone once, home and calendar show the streak',
    async run(t, { sleep, solve, FakeDB }) {
      const p = await t.phone({ state: { name: 'Wiebe', pid: 'test-wb', level: 12, daily: daily(1, 2), coins: 0 }, db: new FakeDB({ scores: {} }) });
      t.ok(/🔥 2 · vandaag nog open/.test(await p.evaluate(() => document.querySelector('#dailyLabel').innerText)), 'home: the streak, today still open');
      await p.evaluate(d => __mj.startDaily(d), TODAY);
      await p.waitForFunction(d => __mj.G && __mj.G.key === 'D' + d, TODAY); await sleep(700);
      await solve(p, 4000);
      t.eq(await p.evaluate(d => S.dailyAt[d], TODAY), TODAY, 'played on the day itself');
      const mile = await p.evaluate(() => document.querySelector('#wStreakMile') && document.querySelector('#wStreakMile').innerText);
      t.ok(/3 dagen op rij! \+10/.test(mile || ''), 'the milestone line on the win screen', mile);
      t.eq(await p.evaluate(() => [S.streakPaid, S.streakRun]), [3, day(2)], 'paid 3 in this run');
      await p.click('#wMenu'); await sleep(1500);
      await p.evaluate(() => { while (!document.querySelector('#modal').classList.contains('hidden')) document.querySelector('#modalBox button').click(); });
      t.ok(/🔥 3/.test(await p.evaluate(() => document.querySelector('#dailyLabel').innerText)), 'home: 🔥 3');
      // play it again: no second milestone
      const coins = await p.evaluate(() => S.coins);
      await p.evaluate(d => __mj.startDaily(d), TODAY);
      await p.waitForFunction(d => __mj.G && __mj.G.key === 'D' + d && !__mj.G.done, TODAY); await sleep(700);
      await solve(p, 4000);
      t.eq(await p.evaluate(() => !!document.querySelector('#wStreakMile')), false, 'a second win pays no milestone');
      await flush(p); await sleep(300);
      t.eq(events(p, 'streak').map(e => [e.n, e.coins]), [[3, 10]], 'logged streak {n, coins} once');
      t.ok(await p.evaluate(c => S.coins - c < 10, coins), 'no second 10 coins');
    },
  },
  {
    name: 'streak C: a missed day shows as "nog in te halen" and can be caught up; the 7-day milestone gives a title',
    async run(t, { sleep, solve, FakeDB }) {
      const p = await t.phone({ state: { name: 'Wiebe', pid: 'test-wb', level: 12, daily: daily(0, 2, 3, 4, 5, 6), streakPaid: 3, streakRun: day(6) }, db: new FakeDB({ scores: {} }) });
      await p.evaluate(() => __mj.show('daily')); await sleep(300);
      const cal = await p.evaluate(() => ({ catchDays: [...document.querySelectorAll('.cd.catch')].map(e => +e.textContent), btn: document.querySelector('#btnCatchUp').hidden ? '' : document.querySelector('#btnCatchUp').textContent, streak: document.querySelector('#dStreak').textContent }));
      t.eq(cal, { catchDays: [6], btn: '🔥 Haal gisteren in', streak: '🔥 6' }, 'yesterday open, the streak keeps 6');
      await p.click('#btnCatchUp');
      await p.waitForFunction(d => __mj.G && __mj.G.key === 'D' + d, day(1)); await sleep(700);
      await solve(p, 4000);
      t.eq(await p.evaluate(d => S.dailyAt[d], day(1)), TODAY, 'caught up today');
      t.ok(/7 dagen op rij! \+25/.test(await p.evaluate(() => document.querySelector('#wStreakMile')?.innerText || '')), '7 days: +25');
      t.ok(/Volhouder/.test(await p.evaluate(() => document.querySelector('#wStreakMile')?.innerText || '')), 'and the title');
      t.ok(await p.evaluate(() => S.owned.title.includes('ttl_streak7')), 'the title is owned');
      t.eq(await p.evaluate(() => ShopEconomy.buyItem ? ShopEconomy.buyItem(S, 'title', 'ttl_streak30').reason : 'earn_only'), 'earn_only', 'streak titles cannot be bought');
    },
  },
  {
    name: 'rival C: alone, a shadow row of last week; the record flag; no rank badge; with family the badge and no shadow',
    async run(t, { sleep, FakeDB }) {
      const p = await t.phone({ state: { name: 'Wiebe', pid: 'test-wb', level: 12, wk: { id: '2026-10-05', v: 2, pts: 120 }, prevWk: { id: '2026-09-28', v: 2, pts: 300 }, bestWeekPts: 400 }, db: new FakeDB({ scores: {} }) });
      t.eq(await p.evaluate(() => document.querySelector('#rankBadge').hidden), true, 'home: no "#1" when alone');
      await p.evaluate(() => __mj.show('ranking')); await sleep(500);
      const r = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#rankList .rrow')].map(e => e.classList.contains('ghost') ? 'ghost:' + e.querySelector('.rp').textContent + ':' + e.querySelector('.rk').textContent : 'me'), flag: !!document.querySelector('#rankList .prmark'), heart: !!document.querySelector('#rankList .ghost .heart-btn') }));
      t.eq(r, { rows: ['ghost:300:', 'me'], flag: true, heart: false }, 'last week above me, no place, no heart; the record flag on the track');
      t.ok(/Jij, vorige week/.test(await p.evaluate(() => document.querySelector('#rankList .rrow.ghost').innerText)), 'named as my own shadow');
      // near the record: the record is the goal
      await p.evaluate(() => { S.wk.pts = 380; renderRanking(); }); await sleep(300);
      t.ok(/Nog 21 pt\s+voor een nieuw record/.test(await p.evaluate(() => document.querySelector('#rankList .week-tile').innerText)), 'record nearer than the next cup (2.02 F: 21 beats a record of 400)');
      const q = await t.phone({ state: { name: 'Wiebe', pid: 'test-wb', level: 12, wk: { id: '2026-10-05', v: 2, pts: 120 }, prevWk: { id: '2026-09-28', v: 2, pts: 300 } },
        db: new FakeDB({ scores: { pMama: { name: 'Mama', avatar: '🌷', level: 30, points: 9000, t: 1, wk: '2026-10-05', wkV: 2, wkPts: 80 } } }) });
      await q.evaluate(() => fetchOnline()); await q.evaluate(() => renderHome()); await sleep(300);
      t.eq(await q.evaluate(() => document.querySelector('#rankBadge').hidden), false, 'with family: the badge');
      await q.evaluate(() => __mj.show('ranking')); await sleep(500);
      t.eq(await q.evaluate(() => document.querySelectorAll('#rankList .ghost').length), 0, 'no shadow when someone else played');
    },
  },
  {
    name: 'tasks C: the chip says "Taken 1/3", the heart task only with family, sending a heart does it',
    async run(t, { sleep, FakeDB }) {
      const p = await t.phone({ state: { name: 'Wiebe', pid: 'test-wb', level: 12 }, db: new FakeDB({ scores: {} }) });
      t.eq(await p.evaluate(() => document.querySelector('#taskDots').textContent), 'Taken 0/3', 'a label, not dots');
      await p.evaluate(() => { const T = __mj.ensureTasks(); __mj.taskProgress(T.list[0].id, T.list[0].goal); renderTaskChip(); });
      t.eq(await p.evaluate(() => document.querySelector('#taskDots').textContent), 'Taken 1/3', 'one done');
      // the heart task: over many days never for a player alone, sometimes with family
      const alone = await heartDays(p);
      t.eq(alone, 0, 'never alone');
      const lb = [{ id: 'pMama', name: 'Mama', avatar: '🌷', level: 30, points: 9000, t: 1 }];
      const q = await t.phone({ state: { name: 'Wiebe', pid: 'test-wb', level: 12 }, lb, db: new FakeDB({ scores: { pMama: lb[0] } }) });
      const fam = await heartDays(q);
      t.ok(fam > 3 && fam < 18, 'with family on some days', fam);
      await q.evaluate(() => { S.tasks = { date: todayKey(), chest: false, list: [{ id: 'pairs', goal: 20, prog: 0, done: false }, { id: 'levels', goal: 2, prog: 0, done: false }, { id: 'heart', goal: 1, prog: 0, done: false }] }; save(); });
      await q.evaluate(() => doSendHeart('pMama', 'Mama', null, '', false)); await sleep(300);
      t.eq(await q.evaluate(() => S.tasks.list[2].done), true, 'sending a heart does the task');
      t.ok(/Stuur een hartje/.test(await q.evaluate(() => { openTasks(); return document.querySelector('#modalBox').innerText; })), 'the task text');
    },
  },
];
