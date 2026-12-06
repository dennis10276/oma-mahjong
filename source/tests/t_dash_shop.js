/* The dashboard's coins and shop panel (Dennis 2026-12-03), and the gold star coin on the dashboard. */
'use strict';
const path = require('path');
const fs = require('fs');

module.exports = [
  {
    name: 'dashboard shop: balance card, coin chart, earned/spent, visits, purchases, too expensive, feed lines',
    async run(t, { serve, FakeDB, browser, WWW, sleep }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now(), H = 36e5, D = 864e5;
      const base = { v: '1.90', dev: 'android', ses: 's1' };
      const rows = [
        { k: 'open', t: now - 5 * D, co: 40, lv: 30, name: 'Gerda' },
        { k: 'coin', t: now - 5 * D + 1000, co: 45, d: 5, src: 'win', lv: 30 },
        { k: 'coin', t: now - 3 * D, co: 47, d: 2, src: 'task', lv: 31 },
        { k: 'coin', t: now - 2 * D, co: 162, d: 115, src: 'chest', lv: 31 },
        { k: 'shop_open', t: now - 2 * H, co: 162, tab: 'bord', from: 'home' },
        { k: 'shop_short', t: now - 2 * H + 5000, co: 162, cat: 'tiles', id: 'tiles_kitchen', p: 200, need: 38 },
        { k: 'coin', t: now - 2 * H + 9000, co: 42, d: -120, src: 'buy', lv: 31 },
        { k: 'shop_buy', t: now - 2 * H + 9000, co: 42, cat: 'tiles', id: 'tiles_dutch', p: 120 },
        { k: 'shop_close', t: now - 2 * H + 95000, co: 42, s: 95, tabs: 'bord,muziek', buy: 1, sp: 120, short: 1, why: 'home' },
        { k: 'end', t: now - 90 * 60e3, co: 42, r: 'win', lv: 31 },
        { k: 'coin', t: now - 90 * 60e3 + 20000, co: 36, d: -6, src: 'postcard', lv: 32 },
        { k: 'shop_postcard_out', t: now - 90 * 60e3 + 20000, co: 36, id: 'pc_bouquet', p: 6, to: 'pAl' },
        { k: 'start', t: now - 80 * 60e3, co: 36, lv: 32 },
        { k: 'peek_free', t: now - 79 * 60e3, co: 36, stock: 1 },
        { k: 'shop_open', t: now - H, co: 42, tab: 'hulpen', from: 'home', badge: 'new' },
        { k: 'shop_close', t: now - H + 30000, co: 42, s: 30, tabs: 'hulpen', buy: 0, sp: 0, why: 'hide' },
      ];
      const plays = { pGer: Object.fromEntries(rows.map((e, i) => ['-e' + i, { ...base, ...e }])) };
      const scores = { pGer: { name: 'Gerda', avatar: '👵', level: 31, points: 1, t: now } };
      const ctx = await browser.newContext({ viewport: { width: 1600, height: 1200 } });
      const db = new FakeDB({ scores, plays });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage();
      const errors = []; p.on('pageerror', e => errors.push(String(e)));
      try {
        await p.goto(site.url + 'dash/#pGer');
        await p.waitForFunction(() => !!PLAYS.pGer && document.querySelector('#shopStats .shop-head'));
        await sleep(300);
        const kpi = await p.evaluate(() => [...document.querySelectorAll('#kpis .kpi')].map(c => c.innerText).find(x => x.startsWith('Munten')) || '');
        t.ok(/🪙 42/.test(kpi) && /\+122 verdiend · −126 uitgegeven/.test(kpi), 'Munten card: balance and last 7 days', kpi);
        const panel = await p.evaluate(() => document.querySelector('#shopStats').innerText);
        t.ok(/Nu 🪙 42/.test(panel), 'balance now', panel.slice(0, 80));
        t.ok(await p.evaluate(() => document.querySelectorAll('#shopStats .coin-chart polyline').length === 1), 'balance line drawn');
        t.ok(/Verdiend\s+\+122[\s\S]*Schatkist\s+115[\s\S]*Uitgegeven\s+−126[\s\S]*Winkel\s+120/.test(panel), 'earned and spent by source', panel);
        t.ok(/Via het label op Winkel: ✨ Nieuw 1× \(van 2 keer open\)/.test(panel), 'visits that came in through the Nieuw label', panel);
        t.ok(/2×\s*bezoeken/.test(panel) && /2:05\s*totaal/.test(panel) && /1×\s*niets gekocht/.test(panel) && /1×\s*te duur getikt/.test(panel), 'visit numbers', panel);
        t.ok(/Hollands\s+🛍️ Winkel\s+120 🪙\s+42 🪙/.test(panel), 'purchase with where, price and coins left', panel);
        t.ok(/Bloemetje[^\n]*kaart\s+💌 Na een level\s+6 🪙\s+36 🪙/.test(panel), 'a postcard sent from the hearts after a level', panel);
        t.ok(/Spieken gratis\s+🎮 In een level\s+gratis\s+36 🪙/.test(panel), 'a free helper taken during a level', panel);
        const order = panel.indexOf('Spieken gratis') < panel.indexOf('Bloemetje') && panel.indexOf('Bloemetje') < panel.indexOf('Hollands');
        t.ok(order, 'newest first');
        t.ok(/Gezellige Keuken\s+200 🪙\s+162 🪙\s+1×/.test(panel), 'too expensive: price, what they had, taps', panel);
        const feed = await p.evaluate(() => document.querySelector('#feed').innerText);
        t.ok(/Winkel bekeken 1:35 \(Bord, Muziek\) · 1 gekocht voor 120 🪙 · 1× te duur/.test(feed), 'feed: a finished visit', feed);
        t.ok(/Wilde ☕ Gezellige Keuken kopen \(200 🪙\), had 38 te weinig/.test(feed), 'feed: too expensive');
        t.ok(!/•\s*coin|•\s*shop_open/.test(feed), 'coin and shop_open events stay out of the feed');
        const coins = await p.evaluate(() => [...document.querySelectorAll('.coin')].filter(c => c.offsetParent).map(c => [c.textContent, getComputedStyle(c).backgroundImage.startsWith('url("data:image/svg+xml')]));
        t.ok(coins.length >= 5 && coins.every(([txt, pic]) => txt === '🪙' && pic), 'every 🪙 on the dashboard is the gold star coin', coins.length);
        if (process.env.SHOT) await p.locator('#shopStats').locator('xpath=ancestor::section[1]').screenshot({ path: process.env.SHOT + '/dash-shop.png' });
        t.eq(errors, [], 'no page errors');
      } finally { await ctx.close(); }
    },
  },
  {
    name: 'dashboard shop: a player on an older app shows "unknown", not 0',
    async run(t, { serve, FakeDB, browser, WWW, sleep }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now();
      const plays = { pOld: { a: { k: 'open', t: now - 60000, v: '1.88', name: 'Oud' }, b: { k: 'shop_buy', t: now - 5000, v: '1.88', cat: 'title', id: 'ttl_couch', p: 340 } } };
      const ctx = await browser.newContext({ viewport: { width: 1600, height: 1200 } });
      const db = new FakeDB({ scores: { pOld: { name: 'Oud', level: 3, points: 1, t: now } }, plays });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage();
      try {
        await p.goto(site.url + 'dash/#pOld');
        await p.waitForFunction(() => !!PLAYS.pOld && document.querySelector('#shopStats .shop-head'));
        const panel = await p.evaluate(() => document.querySelector('#shopStats').innerText);
        t.ok(/Munten nog onbekend/.test(panel) && /Nog geen bezoeken gemeten/.test(panel), 'unknown balance and visits', panel);
        t.ok(/340 🪙\s+–/.test(panel), 'old purchase still listed, coins left unknown', panel);
      } finally { await ctx.close(); }
    },
  },
  {
    name: 'dashboard shop: the dashboard coin is the same picture as the game coin',
    async run(t) {
      const grab = f => { const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); return s.slice(s.indexOf('const COIN_URL'), s.indexOf('})();', s.indexOf('const COIN_URL'))); };
      t.eq(grab('site/dash/coin.js') === grab('www/js/core/util.js'), true, 'site/dash/coin.js matches www/js/core/util.js');
    },
  },
];
