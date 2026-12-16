// Avatars (2026-12-15): bought with coins, earned only, or with the Familiepas; worn as the emoji itself.
'use strict';
module.exports = [
  {
    name: 'avatars: buying one in the shop puts it on, keeps the emoji in S.avatar, and the profile can pick it',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-av1', level: 12, econV: 2, coins: 200, avatar: '🐱' } });
      await click(p, '#btnShop'); await sleep(300);
      await p.evaluate(() => [...document.querySelectorAll('#shop .shop-tabs button')].find(b => b.textContent === 'Avatars').click()); await sleep(500);
      t.eq(await p.evaluate(() => [...document.querySelectorAll('#shop .scroll[data-tab="avatars"] h3.sec')].map(h => h.textContent)), ['Mijn poppetje', 'Te koop', 'Niet te koop: verdien ze', 'Gratis'], 'sections: the figure first (no Familiepas section while the pass is off)');
      t.ok(await p.evaluate(() => document.querySelector('#shop .th[data-cat="avatar"][data-id="av_cat"]').classList.contains('on')), 'the cat she wears is marked');
      await p.evaluate(() => document.querySelector('#shop .th[data-cat="avatar"][data-id="av_dino"]').click()); await sleep(200);
      await click(p, '#buyOk'); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.avatar, __mj.S.coins, ShopEconomy.ownsItem(__mj.S, 'avatar', 'av_dino'), ShopEconomy.resolveEquippedItem(__mj.S, 'avatar')]), ['🦖', 120, true, 'av_dino'], 'bought for 80 and worn');
      t.ok(await p.evaluate(() => myAvatars().includes('🦖') && !myAvatars().includes('🦄')), 'the profile offers what she owns, not what she does not');
      await p.evaluate(() => document.querySelector('#shop .th[data-cat="avatar"][data-id="av_cat"]').click()); await sleep(200);
      t.eq(await p.evaluate(() => __mj.S.avatar), '🐱', 'a tap on a free one puts that on again');
    },
  },
  {
    name: 'avatars: earned ones are never sold or given, and become hers when she earns them',
    async run(t, { sleep }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-av2', level: 99, econV: 2, coins: 5000, weekWins: 2, stats: { hearts: 49 } } });
      t.eq(await p.evaluate(() => [ShopEconomy.buyItem(__mj.S, 'avatar', 'av_owl', {}).reason, ShopEconomy.canGiftShopItem('avatar', 'av_owl'), ShopEconomy.canGiftShopItem('avatar', 'av_dino')]), ['earn_only', false, true], 'not for sale, not giftable; a coin one is giftable');
      t.eq(await p.evaluate(() => (syncEarnedAvatars(), ['av_owl', 'av_cool', 'av_ninja', 'av_sweet'].map(id => ShopEconomy.ownsItem(__mj.S, 'avatar', id)))), [false, false, false, false], 'nothing earned yet');
      t.eq(await p.evaluate(() => { const S = __mj.S; S.level = 101; S.weekWins = 3; S.stats.hearts = 50; syncEarnedAvatars(); return ['av_owl', 'av_cool', 'av_ninja', 'av_sweet'].map(id => ShopEconomy.ownsItem(S, 'avatar', id)); }), [true, false, true, true], 'level 100 passed, 3 weeks, 50 hearts');
      t.eq(await p.evaluate(() => { __mj.S.level = 301; return myAvatars().includes('😎'); }), true, 'level 300 passed: the shades are in the profile');
      t.eq(await p.evaluate(() => [ShopEconomy.buyItem(__mj.S, 'avatar', 'av_family', {}).reason, ShopEconomy.canGiftShopItem('avatar', 'av_family')]), ['pass_only', false], 'a Familiepas avatar is not sold for coins or given');
    },
  },
  {
    name: 'avatars: the ranking names an earned avatar quietly, only when there is no nickname',
    async run(t) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-av3', level: 12, econV: 2 } });
      const tags = await p.evaluate(() => [avTagOf({ avatar: '😎' }), avTagOf({ avatar: '😎', title: 'ttl_coffee' }), avTagOf({ avatar: '🦖' }), avTagOf({ avatar: '👵' }), avTagOf({ avatar: '🦚' })]);
      t.eq(tags, ['🏆 Level 300-bril', '', '', '', ''], 'earned: its name; a nickname wins; bought, free and pass: nothing');
    },
  },
  {
    name: 'avatars: the Avatars tab fits three cards in a row without overflow on a small phone',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [360, 640], state: { name: 'Daan', pid: 'test-av4', level: 12, econV: 2, coins: 50 } });
      await click(p, '#btnShop'); await sleep(300);
      await p.evaluate(() => [...document.querySelectorAll('#shop .shop-tabs button')].find(b => b.textContent === 'Avatars').click()); await sleep(500);
      const r = await p.evaluate(() => {
        const page = document.querySelector('#shop .scroll[data-tab="avatars"]'), cards = [...page.querySelectorAll('.th:not(.fig-cell)')];
        const tops = new Set(cards.slice(0, 3).map(c => Math.round(c.getBoundingClientRect().top)));
        const tabs = [...document.querySelectorAll('#shopTabs button')].map(b => b.scrollWidth <= b.clientWidth + 1);
        return { row: tops.size, wide: cards.some(c => [...c.children].some(k => k.getBoundingClientRect().right > c.getBoundingClientRect().right + 1 || k.scrollWidth > k.clientWidth + 1)), tabs: tabs.every(Boolean) };
      });
      t.eq(r, { row: 1, wide: false, tabs: true }, 'first three side by side, no card or tab label overflows');
    },
  },
];
