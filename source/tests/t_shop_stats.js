/* Coins and shop visits in the play log, for the dashboard (Dennis 2026-12-03). */
'use strict';

module.exports = [
  {
    name: 'shop stats: a visit logs open, buy, too expensive, tabs and close; every event has the balance',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Dennis', pid: 'test-shopstats', level: 12, sunSeen: true, econV: 2, coins: 130 } });
      await click(p, '#btnShop'); await sleep(300);
      await click(p, '#shop .th[data-id="tiles_dutch"] .price'); await sleep(150);
      await click(p, '#buyOk'); await sleep(200);                          // 130 - 120 = 10 left
      await click(p, '#shop .th[data-id="tiles_kitchen"] .price'); await sleep(150);   // 110: too expensive now
      await click(p, '#buyNo'); await sleep(150);
      await click(p, '#shopTabs button[data-tab="muziek"]'); await sleep(600);
      await click(p, '#shop .back'); await sleep(800);
      const ev = p.db.plays('test-shopstats');
      const open = ev.find(e => e.k === 'shop_open'), close = ev.find(e => e.k === 'shop_close');
      const spend = ev.find(e => e.k === 'coin' && e.d < 0), short = ev.find(e => e.k === 'shop_short');
      t.ok(open && open.tab && open.from === 'home', 'shop_open with tab and where from', open);
      t.ok(spend && spend.d === -120 && spend.src === 'buy' && spend.co === 10, 'coin event for the buy, balance after', spend);
      t.ok(short && short.cat === 'tiles' && short.id === 'tiles_kitchen' && short.p === 110 && short.need === 100, 'too expensive logged', short);
      t.ok(close && close.tabs === open.tab + ',muziek' && close.buy === 1 && close.sp === 120 && close.short === 1 && close.s >= 0 && close.why === 'home', 'shop_close sums up the visit', close);
      t.ok(ev.length > 3 && ev.every(e => Number.isInteger(e.co)), 'balance on every event', ev.filter(e => !Number.isInteger(e.co)).map(e => e.k));
      const buy = ev.find(e => e.k === 'shop_buy');
      t.ok(buy && buy.co === 10, 'shop_buy carries the coins left', buy);
    },
  },
  {
    name: 'shop stats: putting the app away ends the visit, coming back starts a new one',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Dennis', pid: 'test-shopstats2', level: 12, sunSeen: true, econV: 2, coins: 50 } });
      await click(p, '#btnShop'); await sleep(300);
      const flip = hidden => p.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
      await flip(true); await sleep(200);
      await flip(false); await sleep(200);
      await click(p, '#shop .back'); await sleep(800);
      const ks = p.db.plays('test-shopstats2').filter(e => e.k.startsWith('shop_')).map(e => e.k + ':' + (e.from || e.why)).join(' ');
      t.eq(ks, 'shop_open:home shop_close:hide shop_open:back shop_close:home', 'two visits');
    },
  },
  {
    name: 'shop stats: winning a level logs the coins won with their source',
    async run(t, { startLevel, solve }) {
      const p = await t.phone({ state: { level: 16, name: 'Dennis', pid: 'test-coinwin', econV: 2, coins: 5 } });
      await startLevel(p, 16);
      await solve(p, 3500);
      const ev = p.db.plays('test-coinwin');
      const won = ev.filter(e => e.k === 'coin' && e.src === 'win');
      t.ok(won.length === 1 && won[0].d > 0 && won[0].lv >= 16, 'coin event from the win', won);
      // the ledger adds up: start balance + every coin event = what the phone has now
      const coins = ev.filter(e => e.k === 'coin'), now = await p.evaluate(() => __mj.S.coins);
      t.eq([5 + coins.reduce((a, e) => a + e.d, 0), coins[coins.length - 1].co], [now, now], 'coin events add up to the balance');
    },
  },
];
