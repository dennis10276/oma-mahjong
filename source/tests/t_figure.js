// The dressable figure (route B, 2026-12-16): wardrobe on the shop's Avatars tab, earned on the routes and with week wins,
// its head in the ranking ring, a player's card and the week podium.
'use strict';
const oldWeek = '2026-09-28';
const openAvatars = async (p, click, sleep) => {
  await click(p, '#btnShop'); await sleep(300);
  await p.evaluate(() => [...document.querySelectorAll('#shop .shop-tabs button')].find(b => b.textContent === 'Avatars').click()); await sleep(500);
};

module.exports = [
  {
    name: 'figure: the code round-trips, and an old shorter code still reads',
    async run(t) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fg1', level: 12, econV: 2 } });
      const r = await p.evaluate(() => {
        const f = { base: 'm40', skin: 's3', hair: 'red', outfit: 'pimp', hat: 'crown', glasses: 'heart', hand: 'mic', pet: 'dog', shoes: 'gold' };
        const code = Figure.encodeFig(f);
        return [code.length <= 24, JSON.stringify(Figure.decodeFig(code)) === JSON.stringify(f), Figure.decodeFig('1000')?.shoes, Figure.decodeFig('x12'), Figure.decodeFig('')];
      });
      t.eq(r, [true, true, 'normal', null, null], 'same figure back; missing slots get their first choice; junk is no figure');
    },
  },
  {
    name: 'figure: steep levels give the cool pieces, sunny levels the nice ones; trophy at 1 week won, crown at 3',
    async run(t) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fg2', level: 99, econV: 2, coins: 9000, weekWins: 0 } });
      const owns = ids => p.evaluate(ids => (syncEarnedFig(), ids.map(id => ShopEconomy.ownsItem(__mj.S, 'fig', id))), ids);
      t.eq(await owns(['glasses_heart', 'glasses_sun', 'hat_headphones', 'outfit_pimp', 'hat_straw', 'hand_trophy', 'hat_crown']),
        [true, false, false, false, false, false, false], 'steep 99: only the level 50 piece');
      await p.evaluate(() => { __mj.S.level = 326; __mj.S.weekWins = 1; });
      t.eq(await owns(['glasses_sun', 'hat_headphones', 'outfit_gold', 'outfit_pimp', 'hat_straw', 'hand_trophy', 'hat_crown']),
        [true, true, true, true, false, true, false], 'steep 326: the whole steep ladder; 1 week won: the trophy, not yet the crown');
      await p.evaluate(() => { __mj.S.weekWins = 3; __mj.S.sun = { level: 160, stars: {}, pts: {}, careAt: {} }; });
      t.eq(await owns(['hat_crown', 'hat_straw', 'hand_knit']), [true, true, true], '3 weeks: the crown; sunny 160: the sunny ladder');
      t.eq(await p.evaluate(() => ['outfit_pimp', 'hat_crown', 'hat_straw', 'hat_flowers'].map(id => [ShopEconomy.buyItem(__mj.S, 'fig', id, {}).ok, ShopEconomy.canGiftShopItem('fig', id)])),
        [[false, false], [false, false], [false, false], [false, false]], 'earned and pass pieces are never sold or given');
      t.eq(await p.evaluate(() => ShopEconomy.canGiftShopItem('fig', 'hat_beanie')), true, 'a coin piece can be given');
    },
  },
  {
    name: 'figure: buying a piece puts it on; the figure becomes the picture and goes to the database',
    async run(t, { click, sleep, FakeDB }) {
      const db = new FakeDB({});
      const p = await t.phone({ size: [392, 785], db, state: { name: 'Daan', pid: 'pFig3', level: 12, econV: 2, coins: 200 } });
      await openAvatars(p, click, sleep);
      t.eq(await p.evaluate(() => [...document.querySelectorAll('#shop .scroll[data-tab="avatars"] h3.sec')][0].textContent), 'Mijn poppetje', 'the figure comes first');
      await p.evaluate(() => document.querySelector('[data-ftab="hat"]').click()); await sleep(200);
      await p.evaluate(() => document.querySelector('[data-fid="hat_beanie"]').click()); await sleep(200);
      t.ok(await p.evaluate(() => !!document.querySelector('#modalBox .pvbig svg')), 'the buy popup shows the figure wearing it');
      await click(p, '#buyOk'); await sleep(400);
      t.eq(await p.evaluate(() => [__mj.S.coins, __mj.S.fig.hat, __mj.S.figOn]), [110, 'beanie', true], 'paid 90 and worn');
      await p.evaluate(() => pushScore()); await sleep(300);
      t.eq(Figure_decode(db.get('scores/pFig3/fig')), 'beanie', 'others can see it');
      await p.evaluate(() => document.querySelector('[data-figuse]').click()); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.figOn, figCode()]), [false, ''], 'back to the emoji');
      await p.evaluate(() => document.querySelector('[data-fid="hat_straw"]').click()); await sleep(200);
      t.ok(await p.evaluate(() => /Verdien/.test(document.querySelector('.toast, #toast')?.textContent || '')), 'a locked piece says how to earn it');
      t.eq(await p.evaluate(() => __mj.S.fig.hat), 'beanie', 'and is not put on');
    },
  },
  {
    name: 'figure: old database rules without "fig" still get the score',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({});
      const p = await t.phone({ size: [392, 785], db, state: { name: 'Daan', pid: 'pFig4', level: 12, econV: 2, figOn: true, fig: { base: 'opa' } } });
      await p.ctx.route(/\/scores\/pFig4\.json$/, route => {
        const body = route.request().postData() || '';
        if (route.request().method() === 'PUT' && body.includes('"fig"')) return route.fulfill({ status: 401, body: '{"error":"Permission denied"}', headers: { 'Access-Control-Allow-Origin': '*' } });
        return route.fallback();
      });
      await p.evaluate(() => pushScore()); await sleep(300);
      t.eq([db.get('scores/pFig4/level'), db.get('scores/pFig4/fig')], [12, null], 'sent without the figure');
    },
  },
  {
    name: 'figure: the wardrobe fits a small phone with no overflow',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [360, 640], state: { name: 'Daan', pid: 'test-fg5', level: 12, econV: 2, coins: 50, lang: 'en' } });
      await openAvatars(p, click, sleep);
      for (const tab of ['base', 'outfit', 'hat', 'hand', 'shoes']) {
        await p.evaluate(tab => document.querySelector(`[data-ftab="${tab}"]`).click(), tab); await sleep(200);
        const r = await p.evaluate(() => {
          const page = document.querySelector('#shop .scroll[data-tab="avatars"]'), w = page.getBoundingClientRect().right;
          const els = [...page.querySelectorAll('.fig-stage, .fig-tabs button, .fig-cell')];
          return { out: els.filter(e => e.getBoundingClientRect().right > w + 1).length, clip: [...page.querySelectorAll('.fig-tabs button, .fig-cell .nm, .fig-use')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) };
        });
        t.eq(r, { out: 0, clip: [] }, tab + ': nothing sticks out or is cut off');
      }
    },
  },
  {
    name: 'figure: the ranking ring shows the head, a tap opens the card; the podium puts figures on blocks',
    async run(t, { FakeDB, sleep }) {
      const fig = '1' + '400300000';
      const db = new FakeDB({ scores: {
        pRiet: { name: 'Oma Riet', avatar: '👵', points: 200, level: 25, t: 1, fig, prevWk: oldWeek, prevWkPts: 290 },
        pEls: { name: 'Tante Els', avatar: '🌷', points: 100, level: 22, t: 1, wk: oldWeek, wkV: 2, wkPts: 245 },
      } });
      const p = await t.phone({ size: [392, 785], db, state: { pid: 'pFigMe', name: 'Sanne', level: 24, wk: { id: oldWeek, v: 2, pts: 350 }, figOn: true, fig: { base: 'w30', hat: 'curlers' } } });
      await p.waitForSelector('#lwOk');
      const pod = await p.evaluate(() => [document.querySelectorAll('#modalBox .fig-podium .fp-fig svg').length, document.querySelector('#modalBox .fp.p1 b')?.textContent, !!document.querySelector('#modalBox .fp.p3 .fp-emo'),
        document.querySelector('#modalBox').scrollHeight <= document.querySelector('#modalBox').clientHeight + 1]);
      t.eq(pod, [2, 'Sanne', true, true], 'two figures and an emoji on the blocks, the winner in the middle, no scrolling');
      await p.click('#lwOk'); await sleep(600);
      await p.evaluate(() => document.querySelector('#modal:not(.hidden) .link-btn, #modal:not(.hidden) .big-btn')?.click()); await sleep(300);
      await p.evaluate(() => __mj.show('ranking')); await sleep(800);
      t.ok(await p.evaluate(() => !!document.querySelector('#rankList .rrow[data-pid="pRiet"] .ra.has-fig svg')), 'Riet\'s ring shows her figure\'s head');
      t.ok(await p.evaluate(() => !document.querySelector('#rankList .rrow[data-pid="pEls"] .ra svg')), 'Els keeps her emoji');
      await p.evaluate(() => document.querySelector('#rankList .rrow[data-pid="pRiet"] .rn').click()); await sleep(300);
      const card = await p.evaluate(() => [!!document.querySelector('#modalBox .rc-fig svg'), document.querySelector('#modalBox h2')?.textContent, document.querySelectorAll('#modalBox .rc-grid > div').length, !!document.querySelector('#rcHeart')]);
      t.eq(card, [true, 'Oma Riet', 3, true], 'her card (2.02 H, family/card.js): the whole figure large, name, three figures, a heart');
    },
  },
];

function Figure_decode(code) { return require('../www/js/features/figure/figure.js').decodeFig(code)?.hat; }
