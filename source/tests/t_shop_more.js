/* More shop items (Dennis 2026-12-06: "way more items in the shop"): win effects, backgrounds, trays, frames, titles, postcards. */
'use strict';

module.exports = [
  {
    name: 'shop more: a bought win effect plays in the shop and after the next win; every effect runs without errors',
    async run(t, { click, sleep, startLevel, solve }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Dennis', pid: 'test-fx', level: 16, sunSeen: true, econV: 2, coins: 300 } });
      const errors = []; p.on('pageerror', e => errors.push(String(e)));
      await p.evaluate(() => { window.__fx = []; const c = FX.celebrate; FX.celebrate = id => { __fx.push(id); return c(id); }; });
      await click(p, '#btnShop'); await sleep(300);
      await click(p, '#shopTabs button[data-tab="bord"]'); await sleep(300);
      await click(p, '#shop [data-fxprev="fx_hearts"]'); await sleep(200);
      await click(p, '#shop .row-item[data-cat="fx"][data-id="fx_snow"] .price'); await sleep(500);
      await click(p, '#buyOk'); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.winFx, __mj.S.coins]), ['fx_snow', 230], 'Sneeuwbui bought for 70 and in use');
      t.eq(await p.evaluate(() => __fx), ['fx_hearts', 'fx_snow'], 'the ▶ button and the buy popup both show the effect');
      await click(p, '#shop .back'); await sleep(300);
      await startLevel(p, 16); await solve(p, 3500); await sleep(300);
      t.eq(await p.evaluate(() => __fx.slice(2)), ['fx_snow'], 'the win plays Sneeuwbui');
      await p.evaluate(async () => { for (const it of SHOP_CATALOG.fx) { FX.celebrate(it.id); await new Promise(r => setTimeout(r, 60)); } });
      await sleep(2600);
      t.eq(errors, [], 'no errors from any effect');
    },
  },
  {
    name: 'shop more: the new items are in the shop with names, and every bought frame has its ranking style',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Dennis', pid: 'test-more', level: 16, sunSeen: true, econV: 2, coins: 0 } });
      await click(p, '#btnShop'); await sleep(400);
      const ids = await p.evaluate(() => [...document.querySelectorAll('#shop [data-cat][data-id]')].map(b => b.dataset.cat + '/' + b.dataset.id));
      for (const id of ['tiles/tiles_winter', 'tiles/tiles_veluwe', 'tiles/tiles_treats', 'tiles/tiles_sea', 'tiles/tiles_travel', 'tiles/tiles_sport', 'tiles/tiles_music', 'tiles/tiles_home', 'bg/surf_snow', 'bg/surf_heath', 'bg/surf_beach', 'bg/surf_cocoa', 'tray/tray_delft', 'tray/tray_mint', 'tray/tray_ice', 'fx/fx_fireworks', 'frame/frm_snow', 'frame/frm_heather', 'title/ttl_king', 'title/ttl_owl', 'fx/fx_bubbles'])
        t.ok(ids.includes(id), id + ' is in the shop');
      t.ok(await p.evaluate(() => ['pc_luck', 'pc_hug', 'pc_xmas', 'pc_birthday'].every(id => paidPostcards().some(x => x.id === id))), 'the four new postcards can be sent');
      const missing = await p.evaluate(() => SHOP_CATALOG.frame.filter(f => f.id !== 'none' && !f.ownLook).filter(f => { const el = document.createElement('span'); el.className = 'ra fr-' + f.id; document.body.appendChild(el); const ok = getComputedStyle(el).borderTopStyle === 'solid'; el.remove(); return !ok; }).map(f => f.id));
      t.eq(missing, [], 'every shop frame has a ranking style');
    },
  },
  {
    name: 'shop more: ✨ Nieuw on the home Winkel button until the shop is opened; it opens on Bord, new items wear a tag; 🎁 Gratis goes first',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Dennis', pid: 'test-new', level: 16, sunSeen: true, econV: 2, coins: 0 } });
      const badges = () => p.evaluate(() => [$('#shopFree').hidden ? '' : 'free', $('#shopNew').hidden ? '' : 'new'].filter(Boolean).join(','));
      t.eq(await badges(), 'free', 'a free helper waiting: only 🎁 Gratis');
      await p.evaluate(() => { ShopEconomy.claimFreeUndo(__mj.S); ShopEconomy.claimFreePeek(__mj.S); show('home'); }); await sleep(300);
      t.eq(await badges(), 'new', 'helpers taken: ✨ Nieuw');
      await click(p, '#btnShop'); await sleep(400);
      t.eq(await p.evaluate(() => shopTab), 'bord', 'opens on Bord, where the new things are');
      const tagged = await p.evaluate(() => [...document.querySelectorAll('#shop .newtag')].map(n => n.closest('[data-id], [data-postcard-shop]')).map(b => b.dataset.id || b.dataset.postcardShop));
      t.ok(tagged.includes('tiles_winter') && tagged.includes('fx_fireworks') && tagged.includes('pc_birthday') && !tagged.includes('tiles_dutch'), 'new items wear a Nieuw tag, old ones do not', tagged.length);
      const open = p.db.plays('test-new').filter(e => e.k === 'shop_open').pop();
      t.eq([open.from, open.badge], ['home', 'new'], 'shop_open says the Nieuw label was showing');
      await click(p, '#shop .back'); await sleep(400);
      t.eq(await badges(), '', 'after a visit the label is gone');
      await p.reload(); await sleep(800);
      t.eq(await badges(), '', 'and stays gone after a restart');
    },
  },
  {
    name: 'shop more: Nachtuil and Zondagsspeler are earned, not bought: a late win or 3 Sundays gives them',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Dennis', pid: 'test-earn', level: 16, sunSeen: true, econV: 2, coins: 500 } });
      t.eq(await p.evaluate(() => [ShopEconomy.buyItem(__mj.S, 'title', 'ttl_owl').reason, ShopEconomy.canGiftShopItem('title', 'ttl_owl'), __mj.S.coins]), ['earn_only', false, 500], 'cannot be bought or given');
      const r = await p.evaluate(() => {
        const S = __mj.S, at = s => new Date(s);
        return [
          ShopEconomy.earnTitles(S, at('2026-12-05T21:00:00')),   // a Saturday evening: nothing
          ShopEconomy.earnTitles(S, at('2026-12-05T23:30:00')),   // late: Nachtuil
          ShopEconomy.earnTitles(S, at('2026-12-06T12:00:00')), ShopEconomy.earnTitles(S, at('2026-12-06T15:00:00')),   // 1 Sunday, twice
          ShopEconomy.earnTitles(S, at('2026-12-13T12:00:00')),
          ShopEconomy.earnTitles(S, at('2026-12-20T12:00:00')),   // the 3rd Sunday
          ShopEconomy.earnTitles(S, at('2026-12-27T00:30:00')),   // already has both
        ];
      });
      t.eq(r, [[], ['ttl_owl'], [], [], [], ['ttl_sunday'], []], 'earned at the right moment, once');
      await click(p, '#btnShop'); await sleep(300); await click(p, '#shopTabs button[data-tab="familie"]'); await sleep(400);
      t.eq(await p.evaluate(() => [...document.querySelectorAll('#shop .row-item[data-cat="title"] .earn-only')].length), 0, 'both earned: no lock left');
    },
  },
  {
    name: 'shop more: every card name stays on one line, so all tile cards are the same height (Gezellige Keuken), on a small and a big phone',
    async run(t, { click, sleep }) {
      for (const size of [[360, 640], [392, 785]]) {
        const p = await t.phone({ size, state: { name: 'Dennis', pid: 'test-names', level: 120, sunSeen: true, econV: 2, coins: 0 } });
        await click(p, '#btnShop'); await sleep(400); await click(p, '#shopTabs button[data-tab="bord"]'); await sleep(900);
        const r = await p.evaluate(() => [...document.querySelectorAll('#shop .th')].filter(b => b.offsetParent).map(b => { const n = b.querySelector('.nm'); return { id: b.dataset.id, cat: b.dataset.cat, h: Math.round(b.getBoundingClientRect().height), one: n.getClientRects().length === 1 && n.getBoundingClientRect().height < 30, clipped: n.scrollWidth > n.clientWidth + 1 }; }));
        t.eq(r.filter(x => !x.one || x.clipped).map(x => x.id), [], size.join('x') + ': every name on one line, nothing cut off');
        const kitchen = r.find(x => x.id === 'tiles_kitchen'), winter = r.find(x => x.id === 'tiles_winter');
        t.eq(kitchen.h, winter.h, size.join('x') + ': Gezellige Keuken is as big as the new sets');
      }
    },
  },
];
