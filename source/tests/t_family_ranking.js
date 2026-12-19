'use strict';

const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const NOW = new Date('2026-10-07T15:00:00').getTime();
const score = (name, level, wkPts, t, online = 0) =>
  ({ name, avatar: '🌷', level, points: 12340, wk: '2026-10-05', wkV: 2, wkPts, t, online });
const me = { name: 'Oma', pid: 'pOma', level: 12 };
const person = (p, scope, name) => p.locator(scope).filter({ hasText: name });
const statuses = row => row.locator('.presence-text, .presence-last').allTextContents();
const settled = p => p.waitForFunction(() => !document.querySelector('#rankViewport')?.classList.contains('rank-moving'));

module.exports = [
  {
    name: 'family ranking: leaving without a win records activity and preserves the score',
    async run(t, { FakeDB }) {
      const existing = score('Oma', 47, 10000, NOW - DAY);
      const db = new FakeDB({ scores: { pOma: existing } });
      const p = await t.phone({ db, state: me });
      t.eq(db.get('scores/pOma'), { ...existing, t: NOW, online: NOW }, 'opening refreshes activity without changing score fields');
      await p.clock.setFixedTime(NOW + MINUTE);
      await p.evaluate(() => updatePresence(false));
      t.eq(db.get('scores/pOma'), { ...existing, t: NOW + MINUTE, online: 0 }, 'leaving clears foreground presence and preserves last seen');
      t.eq(await p.evaluate(() => S.lbOnlineAt), NOW, 'writing presence cannot mark the leaderboard cache as fetched');
    },
  },
  {
    name: 'family ranking: a slow score upload finishes before a later hide',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({ scores: { pOma: score('Oma', 11, 10000, NOW - DAY) } });
      const p = await t.phone({ db, state: me });
      let reached, release;
      const pendingPut = new Promise(resolve => { reached = resolve; });
      const allowPut = new Promise(resolve => { release = resolve; });
      await p.ctx.route(/\/scores\/pOma\.json$/, async route => {
        if (route.request().method() === 'PUT') { reached(); await allowPut; }
        await route.fallback();
      });
      try {
        await p.evaluate(() => { window.scoreUpload = pushScore(); });
        await pendingPut;
        await p.clock.setFixedTime(NOW + MINUTE);
        await p.evaluate(() => { window.hideUpload = updatePresence(false); });
        await sleep(6300);
        t.eq(db.get('scores/pOma/online'), NOW, 'a pending win delays its subsequent hide');
      } finally { release(); }
      await p.evaluate(() => Promise.all([window.scoreUpload, window.hideUpload]));
      t.eq(db.get('scores/pOma/level'), 12, 'full score succeeds on a slow connection');
      t.eq(db.get('scores/pOma/online'), 0, 'hide lands after the completed upload');
      t.eq(db.get('scores/pOma/t'), NOW + MINUTE, 'hide is the newest recorded activity');
    },
  },
  {
    name: 'family ranking: both tabs use fresh activity up to 72 hours and All-time shows levels instead of points',
    async run(t, { FakeDB }) {
      const db = new FakeDB({ scores: {
        pRosa: score('Rosa', 47, 8000, NOW - DAY, NOW - 89999),
        pNoor: score('Noor', 45, 7000, NOW - HOUR, NOW - 90000),
        pIris: score('Iris', 44, 6000, NOW - 18 * MINUTE),
        pLina: score('Lina', 40, 5000, NOW - 2 * HOUR),
        pEmma: score('Emma', 39, 4500, NOW - 26 * HOUR),
        pSara: score('Sara', 35, 4000, NOW - 3 * DAY),
        pMilo: score('Milo', 30, 3000, NOW - 3 * DAY - 1),
        pPuck: score('Puck', 25, 2000, NOW + MINUTE, NOW + MINUTE),
        pBram: score('Bram', 24, 1000, 0),
        pSven: score('Sven', 20, 500, NOW - 4 * DAY),
        pTess: score('Tess', 19, 400, NOW - 5 * DAY),
      }, hearts: { pTess: { pOma: { name: 'Oma', t: -(NOW - 5 * DAY) } } } });
      const p = await t.phone({ db, size: [360, 730], state: {
        ...me, heartsSeen: { pBram: NOW - 4 * MINUTE },
        heartsOut: {
          pTess: { t: NOW - 5 * DAY, seen: 0 }, pSven: { t: NOW - 2 * DAY, seen: NOW - HOUR },
          pLina: { t: NOW - 3 * HOUR, seen: NOW - 2 * HOUR },
        },
      } });
      await p.evaluate(() => checkSentHearts());
      t.eq(await p.evaluate(() => S.heartsOut.pTess.seen), NOW, 'viewer has just discovered a five-day-old receipt');
      await p.locator('#btnRanking').click();
      const row = name => person(p, '#rankList .rrow', name);
      const expected = {
        Rosa: ['online'], Noor: ['zojuist'], Iris: ['18m geleden'], Lina: ['2u geleden'], Emma: ['gisteren'],
        Sara: ['3d geleden'], Milo: [], Puck: [], Bram: ['zojuist'], Sven: ['2d geleden'], Tess: [], Oma: [],
      };
      // 2.02 H: the week page's line is about today; last seen lives on the card, and on the all-time page's one line
      for (const [name] of Object.entries(expected)) t.eq(await statuses(row(name)), [], '#rkWeek: no status for ' + name);
      await p.locator('#rkAll').click();
      await settled(p);
      for (const [name, want] of Object.entries(expected)) t.eq(await statuses(row(name)), want, '#rkAll status for ' + name);
      t.eq(await row('Rosa').locator('.presence-dot').count(), 1, 'active avatar gets a dot');
      t.eq(await row('Noor').locator('.presence-dot').count(), 0, '90-second heartbeat is no longer online');
      t.eq(await p.locator('#rkAll').innerText(), '🏆 All-time', 'Dutch keeps the existing label');
      t.ok(!/12[.,]340|punten/.test(await row('Lina').innerText()), 'all-time card omits total points');
      t.ok(/level\s*40/i.test(await row('Lina').innerText()), 'all-time card still shows level');
      t.ok(await row('Lina').locator('.heart-btn').count() === 1, 'the heart button stays on the row');
      t.ok(!/gezien/.test(await row('Lina').innerText()), 'a seen heart is told on the card now, not on the row (2.02 H)');
      t.eq(await p.evaluate(() => JSON.parse(localStorage.getItem('omamj.lb')).find(e => e.id === 'pSara').t), NOW - 3 * DAY, 'score timestamp survives the cache');
      await p.evaluate(() => { S.lang = 'en'; applyLang(); renderRanking(); });
      for (const [name, want] of [['Noor', 'just now'], ['Iris', '18m ago'], ['Lina', '2h ago'], ['Emma', 'yesterday'], ['Sara', '3d ago']]) {
        t.eq(await statuses(row(name)), [want], 'English status for ' + name);
      }
      await row('Lina').locator('.heart-btn').click();
      t.eq(await statuses(p.locator('.heart-compose')), [], 'the send-heart dialog keeps activity on the ranking card');
    },
  },
  {
    name: 'family ranking: win, climb and passed notifications show the same recent activity',
    async run(t, { FakeDB, startLevel, solve }) {
      const db = new FakeDB({ scores: {
        pRosa: score('Rosa', 47, 100000, NOW, NOW - 1000),
        pNoor: score('Noor', 45, 50000, NOW - 2 * HOUR),
        pMilo: score('Milo', 35, 5000, NOW - 4 * DAY),
      } });
      const p = await t.phone({ db, size: [360, 730], state: me });
      await startLevel(p, 12);
      await solve(p);
      await p.waitForSelector('#wFamily .fam-row');
      const win = name => person(p, '#wFamily .fam-row', name);
      t.eq(await statuses(win('Noor')), ['2u geleden'], 'win standings preserve recent status');
      t.eq(await statuses(win('Milo')), [], 'win standings hide old activity');
      t.ok(await win('Noor').evaluate(row => {
        const status = row.querySelector('.presence-last');
        return status && status.getBoundingClientRect().right <= row.querySelector('.fr-name').getBoundingClientRect().right + 1;
      }), 'win status fits in the narrow name column');
      await p.evaluate(() => { closeModal(); showClimb(0, 60000, () => {}, 'week'); });
      const climb = name => person(p, '.climb .rrow', name);
      t.eq(await statuses(climb('Rosa')), ['online'], 'next climb target is online');
      t.eq(await statuses(climb('Noor')), ['2u geleden'], 'overtaken row shows last online');
      t.eq(await statuses(climb('Milo')), [], 'climb hides old activity');
      await p.evaluate(() => {
        closeModal(); show('home');
        S.famBelow = ['pRosa', 'pNoor', 'pMilo'];
        checkPassed();
      });
      const passed = name => person(p, '.passed-row', name);
      t.eq(await statuses(passed('Rosa')), ['online'], 'passed-by-family row shows online');
      t.eq(await passed('Rosa').locator('.presence-dot').count(), 1, 'passed-by-family avatar gets a dot');
      t.eq(await statuses(passed('Noor')), ['2u geleden'], 'passed-by-family row shows last online');
      t.eq(await statuses(passed('Milo')), [], 'passed-by-family row hides old activity');
      const family = await p.evaluate(() => famHTML('week', undefined, undefined, true, false));
      t.ok(family.includes('2u geleden'), 'ordinary family rows also show activity');
    },
  },
  {
    name: 'family ranking: swiping changes tabs and vertical gestures scroll',
    async run(t, { FakeDB }) {
      const scores = Object.fromEntries(Array.from({ length: 14 }, (_, i) => ['pFam' + i, score('Speler ' + i, i + 20, 1000 + i, NOW)]));
      const p = await t.phone({ db: new FakeDB({ scores }), size: [360, 700], state: me });
      await p.locator('#btnRanking').click();
      const cdp = await p.ctx.newCDPSession(p);
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      async function drag(x, y, dx, dy) {
        await touch('touchStart', x, y);
        for (let step = 1; step <= 5; step++) await touch('touchMove', x + dx * step / 5, y + dy * step / 5);
        await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // the finger is drawn once per frame
      }
      async function swipe(x, y, dx, dy) {
        await drag(x, y, dx, dy);
        await touch('touchEnd');
        await settled(p);
      }
      const tab = () => p.locator('#ranking .rk-tabs .on').getAttribute('id');
      const geometry = () => p.evaluate(() => {
        const x = sel => document.querySelector(sel).getBoundingClientRect().left;
        const tabs = document.querySelector('#ranking .rk-tabs');
        const highlight = new DOMMatrixReadOnly(getComputedStyle(tabs, '::before').transform);
        const next = document.querySelector('#rankNext');
        return { header: x('#ranking .header'), sky: x('#bg'), tabs: tabs.getBoundingClientRect().left,
          block: x('#rankList'), highlight: highlight.m41, incoming: !!next && !next.hidden && next.inert };
      });
      const begin = await geometry();
      await drag(250, 440, -17, 2);
      const sliding = await geometry();
      t.eq([sliding.header, sliding.sky, sliding.tabs], [begin.header, begin.sky, begin.tabs], 'header, scene and labels stay anchored');
      t.ok(sliding.block < begin.block - 12, 'the standings block follows the finger before release', sliding);
      t.ok(sliding.highlight > begin.highlight + 5, 'the pink tab highlight moves with the drag', sliding);
      t.ok(sliding.incoming, 'adjacent standings are visible during drag and inert');
      t.eq(await tab(), 'rkWeek', 'a drag does not commit before release');
      await touch('touchEnd');
      await settled(p);
      t.eq(await geometry(), begin, 'a tiny drag snaps the block and highlight back');
      await p.evaluate(() => {
        const row = $('#rankList .rrow'), header = $('#ranking .header');
        const first = new Touch({ identifier: 1, target: row, clientX: 250, clientY: 440 });
        const drag = new Touch({ identifier: 1, target: row, clientX: 187, clientY: 440 });
        const second = new Touch({ identifier: 2, target: header, clientX: 100, clientY: 45 });
        row.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [first] }));
        row.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [drag] }));
        header.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [drag, second] }));
        row.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [second], changedTouches: [drag] }));
        header.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [second] }));
      });
      const unstuck = await p.waitForFunction(() => $('#rankNext').hidden, null, { timeout: 1300 }).then(() => true, () => false);
      if (!t.ok(unstuck, 'a second contact outside the standings cannot strand the drag')) { await cdp.detach(); return; }
      t.eq(await geometry(), begin, 'an interrupted drag restores the original standings and highlight');
      await swipe(250, 440, -28, 4);
      t.eq(await tab(), 'rkAll', 'a short left swipe switches to All-time');
      await swipe(105, 440, 28, 4);
      t.eq(await tab(), 'rkWeek', 'a short right swipe returns to Deze week');
      await swipe(220, 520, -50, -145);
      t.eq(await tab(), 'rkWeek', 'mostly vertical gesture keeps tab');
      const scroll = p.locator('#rankList .rl-scroll');
      await p.waitForFunction(() => document.querySelector('#rankList .rl-scroll').scrollTop > 0);
      t.ok(await scroll.evaluate(el => el.scrollTop > 0), 'vertical gesture scrolls the rows of the block');
      await scroll.evaluate(el => { el.scrollTop = 0; });
      // (on a busy machine the tap can land before the switch starts, so settled() alone may return too early:
      // wait up to 3 s for the tab itself; a tap that is really ignored still fails)
      const tabIs = id => p.waitForFunction(id => document.querySelector('#ranking .rk-tabs .on')?.id === id, id, { timeout: 3000 }).catch(() => {});
      await p.locator('#rkAll').tap();
      await tabIs('rkAll'); await settled(p);
      t.eq(await tab(), 'rkAll', 'All-time tap still works');
      await p.locator('#rkWeek').tap();
      await tabIs('rkWeek'); await settled(p);
      t.eq(await tab(), 'rkWeek', 'Deze week tap still works');
      const heart = p.locator('#rankList .heart-btn').first();
      await heart.scrollIntoViewIfNeeded();
      const box = await heart.boundingBox();
      await swipe(box.x + box.width / 2, box.y + box.height / 2, -28, 0);
      t.eq(await tab(), 'rkAll', 'a swipe beginning on a heart still switches tabs');
      t.eq(await p.locator('.heart-compose').count(), 0, 'swiping from a button does not open the heart composer');
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await p.locator('#rkWeek').evaluate(button => button.click());
      t.eq(await tab(), 'rkWeek', 'reduced motion commits tab selection immediately');
      t.ok(!(await geometry()).incoming, 'reduced motion leaves no preview list');
      await cdp.detach();
    },
  },
  {
    name: 'family ranking: the swipe is smooth (other page ready ahead, kept on arrival, a flick is enough, height glides)',
    async run(t, { FakeDB, sleep }) {
      const scores = Object.fromEntries(Array.from({ length: 10 }, (_, i) => ['pFam' + i, score('Speler ' + i, i + 20, 1000 + i, NOW)]));
      const db = new FakeDB({ scores });
      const p = await t.phone({ db, size: [392, 800], state: me });
      await p.locator('#btnRanking').click();
      await p.waitForFunction(() => $('#rankNext').dataset.mode === 'all', null, { timeout: 3000 }).catch(() => {});
      const ahead = await p.evaluate(() => { const n = $('#rankNext'); return [n.dataset.mode, !!n.querySelector('.rrow'), n.hidden, n.inert, getComputedStyle(n).visibility]; });
      t.eq(ahead, ['all', true, true, true, 'hidden'], 'All-time is drawn ahead while idle: laid out, hidden, inert');
      await p.evaluate(() => { $('#rankNext').querySelector('.rrow').dataset.mark = 'kept'; });
      // a finger at real speed (the protocol's own touches are too slow here for a flick): moves 8 ms apart unless given
      const flick = (xs, gaps = []) => p.evaluate(async ([xs, gaps]) => {
        const row = $('#rankList .rrow'), at = x => new Touch({ identifier: 7, target: row, clientX: x, clientY: 500 });
        row.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [at(xs[0])], changedTouches: [at(xs[0])] }));
        for (let i = 1; i < xs.length; i++) {
          await new Promise(r => setTimeout(r, gaps[i] ?? 8));
          row.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [at(xs[i])], changedTouches: [at(xs[i])] }));
        }
        await new Promise(r => setTimeout(r, 8));
        row.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [at(xs[xs.length - 1])] }));
      }, [xs, gaps]);
      // a flick: 22 px in three quick moves (under the 24 px a slow drag needs)
      const heights = [];
      await p.evaluate(() => { window.__h = []; const v = $('#rankViewport'); const f = () => { window.__h.push(v.getBoundingClientRect().height); if (window.__h.length < 40) requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await flick([300, 293, 286, 278]);
      await p.waitForFunction(() => !$('#rankViewport').classList.contains('rank-moving'), null, { timeout: 2000 });
      t.eq(await p.evaluate(() => [$('#ranking .rk-tabs .on').id, rankMode]), ['rkAll', 'all'], 'a quick short flick switches');
      t.eq(await p.evaluate(() => $('#rankList .rrow')?.dataset.mark || ''), 'kept', 'the page that slid in stays as it is (not drawn again at the end)');
      t.eq(await p.evaluate(() => [$('#rankNext').dataset.mode, !!$('#rankNext .race-goal, #rankNext .rrow')]), ['week', true], 'the page left behind is the ready other page');
      await sleep(400);
      heights.push(...await p.evaluate(() => window.__h));
      const steps = heights.slice(1).map((h, i) => Math.abs(h - heights[i])), total = Math.abs(heights[heights.length - 1] - heights[0]);
      // a taller page coming in gets its room at once when the finger starts (neither page may be cut off while both show);
      // after that first step the height only glides, and it ends exactly at the height it has at rest
      const moves = steps.filter(x => x > 0.5), grew = (heights.find(h => Math.abs(h - heights[0]) > 0.5) ?? heights[0]) > heights[0], rest = grew ? moves.slice(1) : moves;
      t.ok(total < 2 || !rest.length || Math.max(...rest) < total * .6, 'the height glides from one page to the other (no jump on arrival)', { total, grew, steps: moves.map(Math.round) });
      await p.locator('#rankList .rrow[data-pid]').first().click();
      t.ok(await p.evaluate(() => !!document.querySelector('#modalBox .rank-card')), 'a row on the page that slid in still opens its card');
      await p.evaluate(() => closeModal()); await sleep(200);
      // a slow drag back that changes its mind: a quick flick back keeps the page
      await flick([100, 112, 124, 136, 148, 160, 172, 160, 148, 140], [0, 30, 30, 30, 30, 30, 30, 8, 8, 8]);
      await p.waitForFunction(() => !$('#rankViewport').classList.contains('rank-moving'), null, { timeout: 2000 });
      t.eq(await p.evaluate(() => rankMode), 'all', 'flicked back before letting go: stays on All-time');
      // new scores arriving mid-glide are drawn once the glide ends
      await p.locator('#rkWeek').tap();
      await p.evaluate(() => { const lb = JSON.parse(localStorage.getItem('omamj.lb')); lb[0].name = 'Nieuwe naam'; localStorage.setItem('omamj.lb', JSON.stringify(lb)); renderRanking(); });
      await p.waitForFunction(() => !$('#rankViewport').classList.contains('rank-moving'), null, { timeout: 2000 });
      t.ok(await p.evaluate(() => /Nieuwe naam/.test($('#rankList').textContent)), 'a redraw asked during the glide happens right after it');
    },
  },
  {
    name: 'family ranking: the block shows whole rows (5 or 6, what fits the screen), scrolls by whole rows and long names fit',
    async run(t, { FakeDB }) {
      const scores = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['pFam' + i, score('Speler ' + i, 30 + i, 1000 + i, NOW)]));
      scores.pLong = { ...score('Elisabeth-Marie', 31, 195, NOW - 26 * HOUR), avatar: '🧑‍🦳', title: 'ttl_cookie', perfect: true, dPts: '2026-10-07:20' };
      const p = await t.phone({ db: new FakeDB({ scores }), size: [392, 785], state: me });
      await p.locator('#btnRanking').click();
      await p.evaluate(() => document.fonts.ready);
      const rows = () => p.evaluate(() => {
        const b = document.querySelector('#rankList .rl-scroll').getBoundingClientRect();
        return { block: document.querySelector('#rankList .rank-block').clientHeight + 6, inner: b.height,
          inside: [...document.querySelectorAll('#rankList .rrow')].filter(r => { const q = r.getBoundingClientRect(); return q.top >= b.top - 0.5 && q.bottom <= b.bottom + 0.5; }).length };
      });
      // the week tile is as tall as the All-time tile again (owner, 2026-12-18): six whole rows fit on 392x785 too
      const r = await rows();
      t.eq([r.block, r.inner, r.inside], [412, 390, 6], 'the top 6 rows are fully inside the block at 392x785', r);
      t.ok(await p.evaluate(() => document.querySelector('#rankList .rank-block').getBoundingClientRect().bottom <= innerHeight), 'and the block ends above the bottom edge of the screen');
      const tall = await t.phone({ db: new FakeDB({ scores }), size: [392, 860], state: me });
      await tall.locator('#btnRanking').click();
      await tall.evaluate(() => document.fonts.ready);
      const r6 = await tall.evaluate(() => { const b = document.querySelector('#rankList .rl-scroll').getBoundingClientRect();
        return [document.querySelector('#rankList .rank-block').clientHeight + 6, b.height, [...document.querySelectorAll('#rankList .rrow')].filter(r => { const q = r.getBoundingClientRect(); return q.top >= b.top - 0.5 && q.bottom <= b.bottom + 0.5; }).length, document.querySelector('#rankList .rank-block').getBoundingClientRect().bottom <= innerHeight]; });
      t.eq(r6, [412, 390, 6, true], 'on a taller phone (392x860) the top 6 rows are fully inside the block, above the bottom edge', r6);
      await tall.ctx.close();
      await p.waitForFunction(() => performance.now() - raceVisit.t0 > 1600, null, { timeout: 5000 });   // the list has glided to my row (race.js rankSpotMe)
      await p.locator('#rankList .rl-scroll').evaluate(el => { el.scrollTo({ top: 140, behavior: 'instant' }); });
      await p.waitForFunction(() => { const el = document.querySelector('#rankList .rl-scroll'); return el.scrollTop % 66 === 0 && el.scrollTop > 0; }, null, { timeout: 3000 }).catch(() => {});
      const top = await p.locator('#rankList .rl-scroll').evaluate(el => el.scrollTop);
      t.ok(top > 0 && top % 66 === 0, 'the block scrolls by whole rows (scroll 140 snaps to a multiple of 66)', top);
      const fit = await p.locator('#rankList .rrow').filter({ hasText: 'Elisabeth-Marie' }).evaluate(el => {
        const c = document.createElement('canvas').getContext('2d'), width = (n) => { const cs = getComputedStyle(n); c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; return c.measureText(n.textContent).width; };
        const nm = el.querySelector('.nmt'), small = el.querySelector('.rn small'), pf = el.querySelector('.pf');
        return { w: [width(nm), nm.clientWidth, width(small), small.clientWidth, el.querySelector('.rn').clientWidth], name: width(nm) <= nm.clientWidth + 0.5, small: width(small) <= small.clientWidth + 0.5, sticker: !!pf, text: small.textContent };
      });
      t.ok(fit.name && fit.small && fit.sticker, 'long name with PERFECT and its line fits', fit);
      t.eq(fit.text, '+20 vandaag', 'the one line under the name is about today (2.02 H: nickname and last seen are on the card)');
    },
  },
  {
    name: 'family ranking: the tiles, my Perfect state, shop titles and a bought frame',
    async run(t, { FakeDB }) {
      const stars = Object.fromEntries(Array.from({ length: 11 }, (_, i) => ['L' + (i + 1), i === 4 ? 2 : 3]));   // the game's own key format
      const scores = { pA: { ...score('Anna', 40, 100, NOW - HOUR), title: 'ttl_cheese', perfect: true, frame: 'frm_tulip' }, pB: score('Bas', 20, 50, NOW - HOUR) };
      const p = await t.phone({ db: new FakeDB({ scores }), size: [392, 785], state: { ...me, level: 12, stars, title: 'ttl_coffee', owned: { frame: ['none', 'frm_sky'] }, frame: 'frm_sky' } });
      await p.locator('#btnRanking').click();
      t.ok(/jij · \d+/.test(await p.locator('#rankList .week-tile').innerText()) && await p.locator('#rankList #rkGo').count() === 1, 'the week tab starts with the race tile');
      await p.locator('#rkAll').click(); await settled(p);
      const tile = await p.locator('#rankList .week-tile').innerText();
      t.ok(/Nog 1 level/.test(tile) && /10 van 11 levels/.test(tile), 'one level without 3 stars', tile);
      t.eq(await p.evaluate(() => [!!$('#rankList .all-tile .at-me .ra'), !!$('#rankList .all-tile .at-pf.ghost .pf'), !!$('#rkMyPerfect'), $('#rankList .all-tile .at-bar i').style.width]),
        [true, true, false, '91%'], 'the tile shows my own picture with a grey PERFECT on it (not mine yet) and a bar of 10/11');
      const mine = p.locator('#rankList .rrow.me');
      t.ok(!(await mine.locator('.pf').count()) && /Koffiepauze/.test(await mine.innerText()), 'not Perfect yet, shows my nickname');
      t.eq(await mine.locator('.ra').evaluate(el => el.className.includes('fr-frm_sky') && getComputedStyle(el).boxShadow !== 'none'), true, 'my bought frame is drawn');
      t.eq(await p.locator('#rankList .rrow').filter({ hasText: 'Anna' }).locator('.pf').count(), 1, 'a Perfect family member gets the sticker');
      await p.evaluate(() => { S.stars.L5 = 3; renderRanking(); });
      const early = await p.locator('#rankList .week-tile').innerText();
      t.ok(/Haal level 85/.test(early) && /nog 74 levels/.test(early) && !/PERFECT/.test(await p.locator('#rankList .all-tile .gt').innerText()) && !(await mine.locator('.pf').count()), 'all 3 stars at level 12: no sign yet, the tile says how far level 85 is', early);
      t.eq(await p.evaluate(() => isPerfect()), false, 'and the upload says not PERFECT');
      await p.evaluate(() => { for (let l = 1; l <= 85; l++) S.stars['L' + l] = 3; S.level = 85; renderRanking(); });
      t.eq(await p.locator('#rankList .rrow.me .pf').count(), 0, 'on level 85, not beaten yet: no sign');
      await p.evaluate(() => { S.level = 86; renderRanking(); });
      t.ok(/Overal 3 ⭐ gehaald/.test(await p.locator('#rankList .week-tile').innerText()) && !/Jij bent|PERFECT\n|PERFECT$/.test(await p.locator('#rankList .all-tile .gt').innerText()) && await p.locator('#rankList .rrow.me .pf').count() === 1, 'level 85 beaten, all levels 3 stars: PERFECT tile and sticker');
      t.eq(await p.evaluate(() => [!!$('#rankList .all-tile .at-me.on #rkMyPerfect .pf'), !!$('#rankList .all-tile .at-pf.ghost')]), [true, false], 'the tile: PERFECT on my own picture, in colour, with a glow');
      await p.locator('#rkMyPerfect').click();
      t.ok(/PERFECT/.test(await p.locator('#modalBox .perfect-plaque').innerText()), 'a tap on it opens my plaque');
      await p.evaluate(() => closeModal());
      await p.evaluate(() => { S.figOn = true; S.fig = { base: 'm30' }; renderRanking(); });
      t.eq(await p.evaluate(() => [!!$('#rankList .all-tile.with-fig .at-stage.on .at-fig svg'), $('#rankList .all-tile .at-rank').textContent, !!$('#rankList .all-tile .at-stage #rkMyPerfect')]),
        [true, '#1', true], 'with a figure: my whole figure on a glowing stage, my place on it, PERFECT at its feet (owner: "show the new avatars here in a cool way")');
      await p.evaluate(() => { S.figOn = false; renderRanking(); });
      await p.evaluate(() => { S.stars.L80 = 2; renderRanking(); });
      t.eq(await p.locator('#rankList .rrow.me .pf').count(), 0, 'one level with a helper: the sign is gone');
      // the oma tag: always PERFECT. A name that starts with "Oma" is not enough (this player is called Oma): her own "70 or older" is
      await p.evaluate(() => { S.level = 3; S.stars = { L1: 2 }; renderRanking(); });
      t.eq(await p.evaluate(() => [isPerfect(), part('levels')]), [false, true], 'called Oma, not asked yet: no sign (her name still gives her the sunny route as before)');
      await p.evaluate(() => { S.oma70 = true; renderRanking(); });
      t.eq(await p.locator('#rankList .rrow.me .pf').count(), 0, 'the tag without the oma/opa mark (a yes from before 2.02): no gift yet');
      await p.evaluate(() => { S.gp = 'oma'; renderRanking(); });
      const gift = await p.locator('#rankList .week-tile').innerText();
      t.ok(/Voor ons altijd/.test(gift) && !/PERFECT/.test(await p.locator('#rankList .all-tile .gt').innerText()) && await p.locator('#rankList .rrow.me .pf').count() === 1, 'a grandma-mode player always shows PERFECT', gift);
      await p.locator('#rankList .rrow.me .pf-button').click(); await settled(p);
      t.ok(/Voor ons altijd PERFECT/.test(await p.locator('#modalBox').innerText()), 'and her plaque says so, without a count of levels');
      await p.evaluate(() => { closeModal(); S.cfg = { ...(S.cfg || {}), perfect: false }; renderRanking(); });
      t.eq(await p.locator('#rankList .rrow.me .pf').count(), 0, 'switched off for her on the family dashboard: she earns it like everyone');
      await p.evaluate(() => { delete S.cfg.perfect; S.oma70 = false; delete S.gp; });
      await p.evaluate(() => { S.level = 86; for (let l = 1; l <= 85; l++) S.stars['L' + l] = 3; renderRanking(); });
      await p.locator('#rkPlay').click();
      t.eq(await p.evaluate(() => curScreen), 'levels', 'Speel opens the levels');
    },
  },
  {
    name: 'family ranking: long names and framed avatars fit beside multi-digit ranks on phones',
    async run(t, { FakeDB }) {
      const scores = Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['pFam' + i, score('Speler ' + i, 500 + i, 20000 + i, NOW)]));
      scores.pLong = { ...score('rashmiisdebeste', 455, 18000, NOW, NOW - MINUTE), avatar: '🌻', frame: 'crown' };
      // the widest frame rings (owner, 2026-11-27: on his phone the sun and rainbow rings ran into the place and the name)
      scores.pFam1.frame = 'sun'; scores.pFam2.frame = 'rainbow'; scores.pFam3.frame = 'frm_velvet'; scores.pFam4.frame = 'gold';
      const p = await t.phone({ db: new FakeDB({ scores }), size: [392, 730], state: me });
      await p.locator('#btnRanking').click();
      await p.locator('#rkAll').click();
      await settled(p);
      await p.evaluate(() => document.fonts.ready);
      for (const width of [392, 360]) {
        await p.setViewportSize({ width, height: 730 });
        const row = person(p, '#rankList .rrow', 'rashmiisdebeste');
        const layout = await row.evaluate(el => {
          const rank = el.querySelector('.rk');
          const name = el.querySelector('.nmt');
          const cs = getComputedStyle(name), c = document.createElement('canvas').getContext('2d');
          c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
          const title = { width: c.measureText(name.textContent).width };
          const lines = 1;
          const range = new Range();
          range.selectNodeContents(rank);
          const place = range.getBoundingClientRect();
          const avatar = el.querySelector('.ra').getBoundingClientRect();
          return { lines, fits: title.width <= name.clientWidth + 0.5, gap: avatar.left - place.right,
            rank: rank.textContent, rankFits: place.width <= rank.clientWidth + 1 };
        });
        t.eq(layout.rank, '#10', 'multi-digit place at ' + width + ' px');
        t.ok(layout.rankFits && layout.gap >= 4, 'rank stays clear of the framed avatar at ' + width + ' px', layout);
        t.ok(layout.lines === 1 && layout.fits, 'the entire name fits on one line at ' + width + ' px', layout);
        // the frame ring (a box-shadow outside the avatar) stays clear of the place and the name in every row
        const clash = await p.evaluate(() => [...document.querySelectorAll('#rankList .rrow')].map(el => {
          const a = el.querySelector('.ra'), box = a.getBoundingClientRect();
          const ring = Math.max(0, ...getComputedStyle(a).boxShadow.split(/,(?![^(]*\))/).filter(s => !/inset/.test(s))
            .map(s => { const n = s.replace(/rgba?\([^)]*\)|#[0-9a-f]+/gi, '').trim().split(/\s+/).map(parseFloat); return (n[3] || 0) + (n[2] || 0) / 4; }));
          const r = new Range(); r.selectNodeContents(el.querySelector('.rk')); const place = r.getBoundingClientRect();
          const name = el.querySelector('.rn').getBoundingClientRect();
          return { who: el.querySelector('.nmt').textContent, frame: a.className, left: Math.round(box.left - ring - place.right), right: Math.round(name.left - box.right - ring) };
        }).filter(x => x.left < 1 || x.right < 1));
        t.eq(clash, [], 'framed avatars keep clear of the place and the name at ' + width + ' px');
      }
    },
  },
  {
    // owner 2026-12-07: Blind's rocket lay over the Royal Velvet ring (it was drawn inside the avatar), and the cream button
    // under the profile picture at the top stuck out below the rainbow ring
    name: 'family ranking: every frame ring lies outside the picture, and no button shows under a framed profile picture',
    async run(t, { FakeDB }) {
      const p = await t.phone({ db: new FakeDB({ scores: {} }), size: [392, 730], state: { ...me, avatar: '🚀', frame: 'none', owned: { frame: ['none', 'frm_velvet'] } } });
      await p.locator('#btnRanking').click(); await settled(p);
      await p.evaluate(() => document.fonts.ready);
      const look = id => p.evaluate(id => {
        S.frame = id; renderRanking();
        const b = document.querySelector('#rankName'), cs = getComputedStyle(b);
        const tight = [b.querySelector('.ra'), document.querySelector('#rankList .rrow.me .ra')].filter(el => {
          const r = new Range(); r.selectNodeContents(el);
          return r.getBoundingClientRect().width > el.clientWidth;
        }).length;
        return { tight, button: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.boxShadow !== 'none', size: b.offsetWidth };
      }, id);
      const ids = await p.evaluate(() => FRAMES.map(f => f.id));
      t.ok(ids.includes('frm_velvet') && ids.includes('rainbow'), 'old and shop frames are checked', ids);
      for (const id of ids) t.eq(await look(id), { tight: 0, button: id === 'none', size: 44 }, 'frame ' + id);
      t.eq((await look('none')).button, true, 'without a frame the button comes back');
    },
  },
  {
    // bug 19 Dec 2026 (owner: "a lot of players in the ranking last online yesterday but I know it's been longer"):
    // a family card's t is when the player JOINED (the rules keep it fixed), and the ranking read it as last seen
    name: 'family ranking: in a family, last seen is the last visit (scores/<pid>/t), never the day someone joined',
    async run(t, { FakeDB, sleep }) {
      const now = NOW;   // (the phone's clock in these tests)
      const joined = now - 26 * HOUR;   // the family was made yesterday, with every player in it
      const scores = {
        pOma: score('Oma', 12, 100, now),
        pAnke: score('Anke', 40, 900, now - 10 * DAY),    // gone for ten days
        pBert: score('Bert', 30, 800, now - 2 * HOUR),    // here two hours ago
        pCor: score('Cor', 20, 700, now - 4 * DAY),       // four days
      };
      const members = Object.fromEntries(Object.entries(scores).map(([id, s]) => [id, { ...s, t: joined, online: 0, j: 1 }]));
      delete scores.pCor.t;   // (an odd record without a time: no last seen, not the join time)
      const db = new FakeDB({ scores, circles: { cfamily: { name: 'Familie', owner: 'pOma', kind: 'legacy', n: 4, t: joined, members } }, myCircles: { pOma: { cfamily: joined } } });
      const routes = [[/\/js\/rules\.js/, async route => { const res = await route.fetch(); route.fulfill({ response: res, body: (await res.text()) + '\nRULES.circles.on = true;\n' }); }]];
      const p = await t.phone({ db, routes, size: [392, 785], state: me });
      await p.evaluate(() => { try { closeModal(); } catch (e) { } show('ranking'); }); await sleep(1200);
      await p.evaluate(() => document.querySelector('#rkAll').click());
      await settled(p);
      const row = name => person(p, '#rankList .rrow', name);
      t.eq(await statuses(row('Anke')), [], 'ten days away: no "gisteren" from the day the family was made');
      t.eq(await statuses(row('Bert')), ['2u geleden'], 'two hours ago: the real last visit');
      t.eq(await statuses(row('Cor')), [], 'no visit time known: nothing rather than the join day');
      // the same people elsewhere: the card behind a tap, and the family rows on the win screen
      await p.evaluate(() => openRankCard('pAnke')); await sleep(300);
      t.ok(!/gisteren|Laatst gezien/.test(await p.locator('.rc-more').allTextContents().then(a => a.join(' '))), 'the card does not say "gisteren" either');
      await p.evaluate(() => { closeModal(); openRankCard('pBert'); }); await sleep(300);
      t.ok(/Laatst gezien: 2u geleden/.test(await p.locator('.rc-more').innerText()), 'the card tells the real last visit');
      await p.evaluate(() => closeModal());
      const fam = await p.evaluate(() => famHTML('week', undefined, undefined, true, false));
      t.ok(!fam.includes('gisteren') && fam.includes('2u geleden'), 'win-screen family rows tell the same');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'family ranking: on a short screen with the family buttons the pink block ends above the bottom edge, its rows scroll inside',
    async run(t, { FakeDB, sleep }) {
      const now = Date.now(), scores = {}, members = {};
      for (let i = 0; i < 14; i++) { const id = i ? 'p' + i : 'pOma'; scores[id] = score(i ? 'Speler ' + i : 'Oma', 300 - i * 9, 100, now); members[id] = { ...scores[id], j: 1 }; }
      const db = new FakeDB({ scores, circles: { cfamily: { name: 'Familie', owner: 'pOma', kind: 'legacy', n: 14, t: 1, members } }, myCircles: { pOma: { cfamily: 1 } } });
      const routes = [[/\/js\/rules\.js/, async route => { const res = await route.fetch(); route.fulfill({ response: res, body: (await res.text()) + '\nRULES.circles.on = true;\n' }); }]];
      const p = await t.phone({ db, routes, size: [411, 700], state: { ...me, level: 300 } });
      await p.evaluate(() => { try { closeModal(); } catch (e) { } show('ranking'); }); await sleep(1200);
      await p.evaluate(() => document.querySelector('#rkAll').click()); await sleep(700);
      const m = await p.evaluate(() => { const b = document.querySelector('.rank-block').getBoundingClientRect(), r = document.querySelector('.rl-scroll'); return { bottom: b.bottom, vh: innerHeight, bar: !!document.querySelector('#circleBar .cb-chip'), inner: r.scrollHeight > r.clientHeight }; });
      t.ok(m.bar, 'the family buttons are there');
      t.ok(m.bottom + 5 <= m.vh, 'the block (and its 3D edge) ends on the screen', m);
      t.ok(m.inner, 'the other rows scroll inside the block', m);
      t.eq(p.errors, [], 'no page errors');
    },
  },
];
