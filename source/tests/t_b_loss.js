/* 2.02 part B: a lost try gives something back (features/loss/loss.js).
   Best try on a level, the kinder loss pop-up, petals (3 a day), a way out after 3 losses on a steep level,
   the helper at the 5th loss, and the extras on the clock's ring sheet. */
'use strict';
const PID = 'test-loss';
const BASE = { name: 'Lotte', pid: PID, level: 84, sunSeen: true, econV: 2, peekStock: 0, undoStock: 0 };
const LV = 84;   // steep, face-down tiles, an alarm clock

// end the try with a full tray after clearing `share` of the tiles (the clock tile stays, so the clock never rings)
async function lose(p, share, sleep) {
  await p.evaluate(share => {
    const n = G.tiles.length, ck = G.clock ? G.clock.i : -1, gone = Math.round(share * n);
    const order = G.tiles.map((_, i) => i).filter(i => i !== ck);
    G.alive.fill(1);
    order.slice(0, gone).forEach(i => G.alive[i] = 0);
    const tray = order.slice(gone, gone + 4); tray.forEach(i => G.alive[i] = 0);
    G.tray = tray;
    checkStuck();
  }, share);
  await p.waitForSelector('#modal:not(.hidden) #sRetry', { timeout: 5000 });
  await sleep(200);
  return p.evaluate(() => ({ title: document.querySelector('#modalBox h2').textContent, text: document.querySelector('#modalBox').innerText,
    ids: [...document.querySelectorAll('#modalBox [id]')].map(e => e.id) }));
}
async function retry(p, sleep) { await p.evaluate(() => document.querySelector('#sRetry').click()); await sleep(1300); }
const events = async (p, k) => { await p.evaluate(() => flushLog()); await new Promise(r => setTimeout(r, 400)); return p.db.plays(PID).filter(e => e.k === k); };

module.exports = [
  {
    name: 'B loss: best try is stored, marked on the bar, named in the pop-up, and cleared by a win',
    async run(t, { startLevel, sleep, solve }) {
      const L = 80;   // (no clock: the solver wins it)
      const p = await t.phone({ size: [392, 785], state: { ...BASE, level: L } });
      await startLevel(p, L);
      const pct = share => p.evaluate(share => Math.round(Math.round(share * G.tiles.length) / G.tiles.length * 100), share);
      const [p70, p40, p80] = [await pct(0.7), await pct(0.4), await pct(0.8)];
      t.eq(await p.evaluate(() => document.querySelectorAll('.best-mark').length), 0, 'no mark on the first try');
      const m1 = await lose(p, 0.7, sleep);
      t.eq(await p.evaluate(k => Math.round(S.best[k] * 100), 'L' + L), p70, 'best ~70% stored');
      t.ok(new RegExp(p70 + '%').test(m1.text) && /weg/.test(m1.text), 'first loss says how far she came', m1.text);
      t.ok(/vakjes/.test(m1.text), 'first loss: the long form names the full tray in a small line', m1.text);
      t.ok(!/Vol!/.test(m1.title) && !/vol/i.test(m1.title), 'the title is not "Vol!"', m1.title);
      t.ok(!/Winkel|🪙\s*\d|450|600/.test(m1.text.replace(/\+15 🪙/, '')), 'no shop and no price on a loss', m1.text);
      await retry(p, sleep);
      const mark = await p.evaluate(() => { const m = document.querySelector('.best-mark'); return m && { left: m.style.left, label: m.innerText }; });
      t.ok(mark && Math.round(parseFloat(mark.left)) === p70 && /beste/.test(mark.label), 'the retry shows the mark at ~70% with "beste"', mark);
      const m2 = await lose(p, 0.4, sleep);
      t.ok(m2.title !== m1.title, 'the title rotates', [m1.title, m2.title]);
      t.ok(new RegExp(p40 + '%').test(m2.text) && new RegExp('beste poging: ' + p70 + '%').test(m2.text), 'second loss: 40% and the best 70%', m2.text);
      t.ok(!/vakjes/.test(m2.text), 'second loss: the short form', m2.text);
      t.eq(m2.ids.indexOf('sRetry') >= 0, true, 'retry is there');
      await retry(p, sleep);
      const m3 = await lose(p, 0.8, sleep);
      t.eq(m3.title, 'Nieuw record!', 'a new best has its own title');
      t.ok(new RegExp(p80 + '%').test(m3.text) && /Verder dan ooit/.test(m3.text), 'and says further than ever', m3.text);
      const best = await events(p, 'best');
      t.eq(best.map(e => e.p), [p70, p80], 'best events for the two new bests');
      const ends = await events(p, 'end');
      t.eq(ends.map(e => e.bp || 0), [0, p70, p70], 'the end event carries the best before the try');
      // passing the best during a try
      await retry(p, sleep);
      await p.evaluate(() => { const n = G.tiles.length, ck = G.clock ? G.clock.i : -1; let k = 0;
        for (let i = 0; i < n && k < Math.ceil(0.82 * n); i++) if (i !== ck) { G.alive[i] = 0; k++; } updateProgress(); });
      await sleep(600);
      t.ok(await p.evaluate(() => /Verder dan ooit/.test(document.querySelector('#gameMsg').innerText)), 'passing the best: "Verder dan ooit!"');
      // a win clears the best
      await p.evaluate(() => localStorage.removeItem('omamj.cur'));
      await startLevel(p, L); await solve(p);
      t.eq(await p.evaluate(k => [S.best[k], S.level], 'L' + L), [undefined, L + 1], 'won: the best is gone');
    },
  },
  {
    name: 'B loss: petals for every try at 60% or more, at most 3 a day; the bloom stays 5 petals = 15 coins',
    async run(t) {
      const G = require('../www/js/features/rewards/grit.js');
      const S = { grit: { petals: 0, lastDay: '' }, coins: 0, econV: 2 };
      const day = '2026-12-17', log = [];
      const r = [0.7, 0.9, 0.6, 0.95].map(x => G.recordGritAttempt(S, { cleared: x * 100, total: 100, today: day }, { log: (k, d) => log.push([k, d]) }));
      t.eq(r.map(x => x.added), [true, true, true, false], 'three petals today, the fourth try none');
      t.eq([S.grit.petals, S.grit.n], [3, 3], 'three in the flower, three today');
      t.eq(log.filter(l => l[0] === 'petal').map(l => l[1].n), [1, 2, 3], 'petal events count today');
      t.eq(G.recordGritAttempt(S, { cleared: 50, total: 100, today: '2026-12-18' }).added, false, 'under 60% no petal');
      const b = [0.7, 0.7].map(() => G.recordGritAttempt(S, { cleared: 70, total: 100, today: '2026-12-18' }));
      t.eq([b[1].bloomed, b[1].coins, S.grit.petals, S.coins], [true, 15, 0, 15], 'the fifth petal blooms for 15 coins');
      // an old save has only lastDay: that day counts as one petal given
      const old = { grit: { petals: 2, lastDay: day }, coins: 0, econV: 2 };
      const o = [1, 2, 3].map(() => G.recordGritAttempt(old, { cleared: 80, total: 100, today: day }).added);
      t.eq(o, [true, true, false], 'old save: two more today');
    },
  },
  {
    name: 'B loss: from the 3rd loss on a steep level two quiet ways out; the sunny win leads back',
    async run(t, { startLevel, sleep, solve }) {
      const p = await t.phone({ size: [392, 785], state: { ...BASE, fails: { ['L' + LV]: 1 } } });
      await startLevel(p, LV);
      const m2 = await lose(p, 0.3, sleep);
      t.ok(!m2.ids.includes('lxSun'), 'no way out at the 2nd loss', m2.ids);
      await retry(p, sleep);
      const m3 = await lose(p, 0.3, sleep);
      t.ok(m3.ids.includes('lxSun') && m3.ids.includes('lxDaily'), 'the 3rd loss offers a sunny level and the daily puzzle', m3.ids);
      t.ok(m3.ids.indexOf('sRetry') < m3.ids.indexOf('lxSun'), '"Probeer opnieuw" comes first');
      t.ok(/zonder wekker/.test(m3.text), 'the sunny button says: calm, no clock', m3.text);
      await p.evaluate(() => document.querySelector('#lxSun').click());
      await p.waitForFunction(() => G && G.key && G.key[0] === 'Z', null, { timeout: 30000 }); await sleep(900);
      t.eq(await p.evaluate(() => ({ k: S.exit.k, m: S.exit.m })), { k: 'L' + LV, m: 'steep' }, 'S.exit remembers the steep level');
      t.eq((await events(p, 'loss_exit')).map(e => e.to), ['sun'], 'loss_exit to sun');
      await solve(p, 4500);
      const back = await p.evaluate(() => { const b = document.querySelector('#wBack'); const btns = [...document.querySelectorAll('#modalBox .big-btn')]; return b && { text: b.innerText, first: btns[0] === b }; });
      t.ok(back && /Terug naar level 84/.test(back.text) && back.first, 'the sunny win screen leads back first', back);
      await p.evaluate(() => document.querySelector('#wBack').click());
      await p.waitForFunction(() => G && G.key === 'L84' || !!document.querySelector('#modal:not(.hidden) #trOk, #modal:not(.hidden) #hOk'), null, { timeout: 30000 });
      for (let k = 0; k < 4 && await p.evaluate(() => !(G && G.key === 'L84')); k++) { await p.evaluate(() => { const b = document.querySelector('#modal:not(.hidden) #trOk, #modal:not(.hidden) #hOk, #modal:not(.hidden) #tlOk'); if (b) b.click(); }); await sleep(800); }
      t.eq(await p.evaluate(() => [G.key, S.exit]), ['L84', null].map((x, i) => i ? undefined : x), 'back on level 84, the exit is used up');
      t.eq((await events(p, 'loss_exit')).map(e => e.to), ['sun', 'back'], 'loss_exit back');
    },
  },
  {
    name: 'B loss: no way out on the sunny route or the daily puzzle; the daily button hides when it is done',
    async run(t, { startLevel, startSun, sleep, TODAY }) {
      const p = await t.phone({ size: [392, 785], state: { ...BASE, fails: { Z3: 2, ['D' + TODAY]: 2, ['L' + LV]: 2 }, daily: { [TODAY]: 3 }, sun: { level: 3, stars: { 1: 3, 2: 3 }, pts: {}, careAt: {} } } });
      await startSun(p, 3);
      t.ok(!(await lose(p, 0.3, sleep)).ids.includes('lxSun'), 'sunny route: no way out');
      await p.evaluate(today => { document.querySelector('#sMenu').click(); localStorage.removeItem('omamj.cur'); startDaily(today); }, TODAY);
      await p.waitForFunction(today => G && G.key === 'D' + today, TODAY); await sleep(900);
      t.ok(!(await lose(p, 0.3, sleep)).ids.includes('lxSun'), 'daily puzzle: no way out');
      await p.evaluate(() => document.querySelector('#sMenu').click());
      await startLevel(p, LV);
      const m = await lose(p, 0.3, sleep);
      t.ok(m.ids.includes('lxSun') && !m.ids.includes('lxDaily'), 'today\'s puzzle done: only the sunny way', m.ids);
    },
  },
  {
    name: 'B loss: at the 5th loss on the sunny route Terug she already has is pointed to (nothing spent), once per level',
    async run(t, { startSun, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { ...BASE, undoStock: 2, peekStock: 1, fails: { Z3: 4 }, sun: { level: 3, stars: { 1: 3, 2: 3 }, pts: {}, careAt: {} } } });
      await startSun(p, 3);
      const m = await lose(p, 0.5, sleep);
      t.ok(/2× Terug/.test(m.text) && /klaarzetten/.test(m.text) && m.ids.includes('lgUse'), 'points to the 2 Terug she has', m.text);
      t.ok(/2 sterren/.test(m.text), 'says help costs the third star', m.text);
      t.eq(await p.evaluate(() => [S.undoStock, S.peekStock, S.lossGift.k]), [2, 1, 'Z3'], 'nothing given or spent');
      t.eq((await events(p, 'loss_gift')).map(e => [e.tool, e.own]), [['undo', 1]], 'loss_gift undo, own');
      await p.evaluate(() => document.querySelector('#lgUse').click()); await sleep(1500);
      t.eq(await p.evaluate(() => [G.attempt > 1, S.undoStock, document.querySelector('#btnUndo').classList.contains('gift-pulse')]), [true, 2, true], 'a new try, Terug pulses, still 2');
      const m6 = await lose(p, 0.5, sleep);
      t.ok(!m6.ids.includes('lgUse') && !/cadeautje/.test(m6.text), 'not again on the same level', m6.text);
    },
  },
  {
    name: 'B loss: at the 5th loss with no Terug: Spieken she has on a face-down board (grandma mode), else one Terug as a present (sunny)',
    async run(t, { startLevel, startSun, sleep, FakeDB, GRANDMA, GRANDMA_CFG, cfgEvents, cfgPath }) {
      const db = new FakeDB({ scores: {}, plays: { [cfgPath(GRANDMA.pid)]: cfgEvents(GRANDMA_CFG) } });
      const p = await t.phone({ size: [392, 785], db, state: { ...BASE, ...GRANDMA, peekStock: 1, fails: { ['L' + LV]: 4 } } });
      await startLevel(p, LV);
      if (!t.ok(await p.evaluate(() => careMode() && !!(G.o.down && G.o.down.length)), 'grandma mode on a board with face-down tiles')) return;
      const m = await lose(p, 0.5, sleep);
      t.ok(/1× Spieken/.test(m.text) && m.ids.includes('lgUse'), 'no Terug, a Spieken and face-down tiles: points to Spieken', m.text);
      await p.evaluate(() => document.querySelector('#lgUse').click());
      await p.waitForFunction(() => !!document.querySelector('#modal:not(.hidden) #hYes'), null, { timeout: 8000 });
      t.eq(await p.evaluate(() => [/Spieken\?/.test(document.querySelector('#modalBox h2').textContent), S.peekStock]), [true, 1], 'the normal Spieken question, nothing spent');
      const q = await t.phone({ size: [392, 785], state: { ...BASE, pid: PID, fails: { Z3: 4 }, sun: { level: 3, stars: { 1: 3, 2: 3 }, pts: {}, careAt: {} } } });
      await startSun(q, 3);
      const g = await lose(q, 0.5, sleep);
      t.ok(/cadeautje/.test(g.text) && /1× Terug/.test(g.text) && !g.ids.includes('lgUse'), 'no helpers: one Terug as a present', g.text);
      t.eq(await q.evaluate(() => S.undoStock), 1, 'it is in the stock');
      await retry(q, sleep);
      t.ok(await q.evaluate(() => document.querySelector('#btnUndo').classList.contains('gift-pulse')), 'after Probeer opnieuw Terug pulses');
      t.eq(await q.evaluate(() => [SHOP_RULES.peek.price, SHOP_RULES.undo.price]), [450, 600], 'helper prices unchanged');
    },
  },
  {
    // the owner, 2026-12-17: "This is only for sunny route right?" ... "Make them only on sunny"
    name: 'B loss: on the steep route and the daily puzzle the 5th loss sets no helper ready and gives none',
    async run(t, { startLevel, sleep, TODAY }) {
      const p = await t.phone({ size: [392, 785], state: { ...BASE, undoStock: 2, peekStock: 1, fails: { ['L' + LV]: 4, ['D' + TODAY]: 4 } } });
      await startLevel(p, LV);
      const m = await lose(p, 0.5, sleep);
      t.ok(!m.ids.includes('lgUse') && !/klaarzetten|cadeautje/.test(m.text), 'steep, with helpers: nothing is pointed to', m.text);
      t.ok(m.ids.includes('lxSun'), 'the ways out are still there', m.ids);
      t.eq(await p.evaluate(() => [S.undoStock, S.peekStock, S.lossGift || null]), [2, 1, null], 'nothing given, nothing marked');
      await p.evaluate(today => { document.querySelector('#sMenu').click(); localStorage.removeItem('omamj.cur'); startDaily(today); }, TODAY);
      await p.waitForFunction(today => G && G.key === 'D' + today, TODAY); await sleep(900);
      const d = await lose(p, 0.5, sleep);
      t.ok(!d.ids.includes('lgUse') && !/klaarzetten|cadeautje/.test(d.text), 'daily puzzle: nothing either', d.text);
      const q = await t.phone({ size: [392, 785], state: { ...BASE, pid: PID, fails: { ['L' + LV]: 4 } } });
      await startLevel(q, LV);
      const g = await lose(q, 0.5, sleep);
      t.ok(!/cadeautje/.test(g.text), 'steep, without helpers: no present', g.text);
      t.eq(await q.evaluate(() => [S.undoStock | 0, S.peekStock | 0]), [0, 0], 'the stock stays empty');
      t.eq((await events(q, 'loss_gift')).length, 0, 'no loss_gift event');
    },
  },
  {
    name: 'B loss: the clock ring sheet says how far she came and offers the ways out at the 3rd loss',
    async run(t, { startLevel, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { ...BASE, fails: { ['L' + LV]: 2 } } });
      await startLevel(p, LV);
      if (!t.ok(await p.evaluate(() => !!G.clock), 'level 84 has a clock')) return;
      await p.evaluate(() => { const n = G.tiles.length, ck = G.clock.i; let k = 0;
        for (let i = n - 1; i >= 0 && k < Math.round(0.3 * n); i--) if (i !== ck && !G.nb.above[ck].includes(i)) { G.alive[i] = 0; k++; }
        G.alive[ck] = 1; G.mv = G.clock.n; checkClock(); });
      await p.waitForSelector('#modal:not(.hidden) #sRetry', { timeout: 5000 }); await sleep(200);
      const m = await p.evaluate(() => ({ text: document.querySelector('#modalBox').innerText, ids: [...document.querySelectorAll('#modalBox [id]')].map(e => e.id) }));
      t.ok(/\d+%/.test(m.text) && /weg/.test(m.text), 'the percentage line', m.text);
      t.ok(/wekker/.test(m.text) && m.ids.includes('sMenu'), 'its own clock text and buttons stay', m.ids);
      t.ok(m.ids.includes('lxSun'), 'the way out at the 3rd loss', m.ids);
    },
  },
  {
    name: 'B loss: under 10% cleared the pop-up leaves the number out ("0% weg." read harsh, the owner 2026-12-19)',
    async run(t, { startLevel, sleep }) {
      const L = 80;
      const p = await t.phone({ size: [392, 785], state: { ...BASE, level: L } });
      await startLevel(p, L);
      const m1 = await lose(p, 0, sleep);
      t.ok(!/%/.test(m1.text) && !/weg\./.test(m1.text), 'a loss at the very start: no "0% weg."', m1.text);
      t.ok(/vakjes/.test(m1.text) && m1.ids.includes('sRetry'), 'the pop-up still says the tray was full and offers a retry', m1.text);
      await retry(p, sleep);
      const p50 = await p.evaluate(() => Math.round(Math.round(0.5 * G.tiles.length) / G.tiles.length * 100));
      await lose(p, 0.5, sleep);
      await retry(p, sleep);
      const m3 = await lose(p, 0.03, sleep);
      t.ok(!/\b[0-9]%\s*weg/.test(m3.text) && new RegExp('beste poging: ' + p50 + '%').test(m3.text), 'a tiny try after a good one: only the best try is named', m3.text);
      t.eq(p.errors, [], 'no browser errors');
    },
  },
];
