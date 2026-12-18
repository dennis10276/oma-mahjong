'use strict';
/* The dashboard shows how hard each sunny level was (owner, 2026-12-18: "Make it clear for me on the dash on what
   difficulty a sunny level is played by a player"): a line under every sunny level in Alle levels and the card
   "🌻 Zonnig nu" (site/dash/sun-level.js, from the start events' cp and sa). */
const path = require('path');
module.exports = [
  {
    name: 'dashboard: the difficulty of every sunny level, and the card "Zonnig nu"',
    async run(t, { serve, FakeDB, browser, WWW, sleep }) {
      const site = await serve(path.join(__dirname, '..', 'site'), { '/play/': WWW });
      const now = Date.now(), min = 60e3;
      let n = 0;
      const ev = (mAgo, e) => ['-e' + String(++n).padStart(4, '0'), { t: now - mAgo * min, v: '2.03', dev: 'android', ses: 's1', ...e }];
      const z = { z: 1 };
      const oma = [
        ev(500, { k: 'start', lv: 60, at: 1, ...z }), ev(499, { k: 'end', r: 'win', lv: 60, at: 1, st: 3, dur: 100, ...z }),
        ev(480, { k: 'start', lv: 120, at: 1, ...z }), ev(479, { k: 'end', r: 'win', lv: 120, at: 1, st: 3, dur: 100, ...z }),   // before 2026-12-18: no cp
        ...[1, 2, 3].flatMap(at => [ev(400 - at * 5, { k: 'start', lv: 140, at, cp: 37, ...z }), ev(399 - at * 5, { k: 'end', r: 'stuck', lv: 140, at, left: 9, dur: 200, ...z })]),
        ev(370, { k: 'start', lv: 140, at: 4, cp: 37, ...z }), ev(369, { k: 'end', r: 'win', lv: 140, at: 4, st: 3, dur: 200, ...z }),
        ev(300, { k: 'start', lv: 141, at: 1, cp: 28, ...z }), ev(299, { k: 'end', r: 'win', lv: 141, at: 1, st: 3, dur: 200, ...z }),
        ev(200, { k: 'start', lv: 142, at: 1, cp: 33, ...z }), ev(199, { k: 'end', r: 'win', lv: 142, at: 1, st: 3, dur: 200, ...z }),
      ];
      const daan = [ev(100, { k: 'start', lv: 101, at: 1, cp: 100, sa: 1, ...z }), ev(99, { k: 'start', lv: 301, at: 1 })];
      const db = new FakeDB({ plays: { pZ: Object.fromEntries(oma), pS: Object.fromEntries(daan) },
        scores: { pZ: { name: 'OmaHanny', level: 142, sun: true, t: now }, pS: { name: 'Daan', level: 301, t: now } } });
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(site.url + 'dash/#pZ');
        await p.waitForFunction(() => document.getElementById('lvl-Z142'));
        const line = k => p.evaluate(k => { const d = document.querySelector(`#lvl-${k} .sun-diff`); return d ? d.textContent : null; }, k);
        t.eq(await line('Z60'), 'vast · oma-niveau', 'sunny 1-100: fixed');
        t.eq(await line('Z120'), 'moeilijkheid onbekend', 'an old try without a place');
        t.eq(await line('Z140'), '🟡 gemiddeld · 37/100 · 20% omgedraaid', 'place, word and face-down share');
        t.eq(await line('Z141'), '🟢 makkelijk · 28/100 · 17% omgedraaid · ▼10 (na 4+ pogingen)', 'a step back after 4+ tries, with the reason');
        t.eq(await line('Z142'), '🟢 makkelijk · 33/100 · 19% omgedraaid · ▲4 (3× achter elkaar in één keer)', 'a step up');
        const kpi = () => p.evaluate(() => { const c = [...document.querySelectorAll('#kpis .kpi')].find(k => /Zonnig nu/.test(k.innerText)); return c && c.innerText.replace(/\s+/g, ' ').trim(); });
        t.eq(await kpi(), '🌻 Zonnig nu Level 142 🟢 makkelijk · 33/100 · 19% omgedraaid', 'the card: the latest sunny level');
        await p.goto(site.url + 'dash/#pS'); await p.reload();
        await p.waitForFunction(() => document.getElementById('lvl-Z101'));
        t.eq(await line('Z101'), '🔵 familie-niveau · 100/100 · 40% omgedraaid · voorsprong steile route', 'steep ahead: the head start');
        t.ok(/steile route voor \(geen plafond\)/.test(await kpi()), 'the card says the steep route is ahead', await kpi());
        t.eq(await p.evaluate(() => document.querySelector('#lvl-L301 .sun-diff')), null, 'no line under a steep level');
        t.eq(errs, [], 'no dashboard errors');
      } finally { await ctx.close(); site.close(); }
    },
  },
];
