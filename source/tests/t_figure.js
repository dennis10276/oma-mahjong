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
        const f = { base: 'm40', skin: 's3', hair: 'red', outfit: 'pimp', hat: 'crown', glasses: 'heart', hand: 'mic', pet: 'dog', shoes: 'gold', back: 'none' };
        const code = Figure.encodeFig(f);
        return [code.length <= 24, JSON.stringify(Figure.decodeFig(code)) === JSON.stringify(f), Figure.decodeFig('1000')?.shoes, Figure.decodeFig('x12'), Figure.decodeFig('')];
      });
      t.eq(r, [true, true, 'normal', null, null], 'same figure back; missing slots get their first choice; junk is no figure');
      const r2 = await p.evaluate(() => {
        const f = { base: 'mbald', skin: 's5', hair: 'blue', outfit: 'flame', hat: 'flamecrown', glasses: 'diamond', hand: 'torch', pet: 'dragon', shoes: 'rocket', back: 'dragonwings' };
        const code = Figure.encodeFig(f), old = Figure.decodeFig('1' + '433823512');
        return [code.length <= 24, JSON.stringify(Figure.decodeFig(code)) === JSON.stringify(f), old.back, old.outfit, Figure.FIG_KEYS.base.slice(0, 12).join(), Figure.FIG_KEYS.hat.slice(0, 9).join()];
      });
      t.eq(r2, [true, true, 'none', 'pimp', 'oma,opa,girl,boy,w20,m20,w30,m30,w40,m40,w50,m50', 'none,curlers,straw,crown,beanie,chef,party,flowers,headphones'],
        'the newest pieces fit the code; a 2.01 code (no back) still reads the same figure; the lists only grew at the end');
    },
  },
  {
    name: 'figure: no ages in the names, every piece is drawn, and the routes have their own themes',
    async run(t) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fg1b', level: 12, econV: 2 } });
      const r = await p.evaluate(() => {
        const names = Object.values(Figure.BASES).flatMap(b => [b.nl, b.en]).concat(SHOP_CATALOG.fig.flatMap(it => [it.nl, it.en]));
        const plain = Figure.figureSVG({ base: 'w30' });
        const undrawn = SHOP_CATALOG.fig.filter(it => !Figure.FIG_KEYS[it.slot].includes(it.piece) || (it.piece !== 'normal' && it.piece !== 'tulip' && Figure.figureSVG({ base: 'w30', [it.slot]: it.piece }) === plain)).map(it => it.id);
        const unlisted = Figure.FIG_SLOTS.filter(s => !['base', 'skin', 'hair'].includes(s)).flatMap(s => Figure.FIG_KEYS[s].filter(k => k && k !== 'none' && !SHOP_CATALOG.fig.some(it => it.slot === s && it.piece === k)).map(k => s + '_' + k));
        const count = k => SHOP_CATALOG.fig.filter(it => it[k]).length;
        const top = SHOP_CATALOG.fig.filter(it => it.steep >= 300).map(it => it.id).sort().join();
        // every figure's box holds all it wears: nothing is cut off
        const cut = [];
        for (const s of Figure.FIG_SLOTS.slice(3)) for (const k of Figure.FIG_KEYS[s]) for (const crop of ['', s === 'hat' ? 'hat' : s === 'pet' ? 'pet' : s === 'shoes' ? 'feet' : '']) {
          const d = document.createElement('div'); d.innerHTML = Figure.figureSVG({ base: 'w30', [s]: k }, crop); document.body.appendChild(d);
          const svg = d.firstChild, vb = svg.viewBox.baseVal, g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          while (svg.firstChild) g.appendChild(svg.firstChild); svg.appendChild(g);
          const b = g.getBBox(); d.remove();
          if (b.width && (b.x < vb.x - .5 || b.y < vb.y - .5 || b.x + b.width > vb.x + vb.width + .5 || b.y + b.height > vb.y + vb.height + .5)) cut.push(`${s}.${k}/${crop}`);
        }
        return [cut, names.filter(n => /\d|\+/.test(n)), undrawn, unlisted, count('sun') >= 20, count('steep') >= 25, top, SHOP_CATALOG.fig.filter(it => (it.sun || it.steep || it.weeks) && (it.price || !it.earnOnly)).length];
      });
      t.eq(r, [[], [], [], [], true, true, 'back_dragonwings,back_goldwings,glasses_diamond,hand_torch,hat_flamecrown,outfit_flame,outfit_gold,outfit_pimp,pet_dragon,shoes_rocket', 0],
        'no piece is cut off by its box; no "30+" anywhere; all catalog pieces have art and all art is in the catalog; past 300 come the wings and the dragon set; route pieces are never sold');
    },
  },
  {
    name: 'figure: a piece not earned yet is a grey card with a lock; the routes have their own headings',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fg1c', level: 95, econV: 2, coins: 50, sun: { level: 30, stars: {}, pts: {}, careAt: {} } } });
      await openAvatars(p, click, sleep);
      await p.evaluate(() => document.querySelector('[data-ftab="hat"]').click()); await sleep(200);
      const r = await p.evaluate(() => {
        const cell = id => document.querySelector(`[data-fid="${id}"]`), grey = el => getComputedStyle(el.querySelector('.fig-pv')).filter.includes('grayscale');
        return [[...document.querySelectorAll('.fig-grp b')].map(b => b.textContent.replace(/^\S+ /, '')), document.querySelector('.fig-grp.steep i').textContent,
          ['hat_viking', 'hat_mohawk', 'hat_straw', 'hat_party', 'hat_cap'].map(id => [cell(id).classList.contains('locked'), !!cell(id).querySelector('.fig-lock'), grey(cell(id))]),
          cell('hat_mohawk').querySelector('.earn-only').textContent, cell('hat_viking').querySelector('.earn-only.got').textContent, !!cell('hat_cap').querySelector('.earn-only')];
      });
      t.eq(r, [['Zonnige route', 'Steile route', 'Week gewonnen'], '2/6', [[false, false, false], [true, true, true], [false, false, false], [true, true, true], [false, false, false]], '⛰️ level 225', '✓ ⛰️ level 75', false],
        'earned and coin pieces in colour; unearned grey with a lock and what it takes; an earned piece says how it was earned');
      await p.evaluate(() => document.querySelector('[data-ftab="back"]').click()); await sleep(200);
      await p.evaluate(() => document.querySelector('[data-fid="back_cape"]').click()); await sleep(200);
      t.eq(await p.evaluate(() => [__mj.S.fig.back, Figure.decodeFig(figCode()).back]), ['cape', 'cape'], 'an earned back piece goes on and into the code');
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
      for (const tab of ['base', 'outfit', 'hat', 'hand', 'shoes', 'pet', 'back', 'glasses']) {
        await p.evaluate(tab => document.querySelector(`[data-ftab="${tab}"]`).click(), tab); await sleep(200);
        const r = await p.evaluate(() => {
          const page = document.querySelector('#shop .scroll[data-tab="avatars"]'), w = page.getBoundingClientRect().right;
          const els = [...page.querySelectorAll('.fig-stage, .fig-tabs button, .fig-cell')];
          return { out: els.filter(e => e.getBoundingClientRect().right > w + 1).length, clip: [...page.querySelectorAll('.fig-tabs button, .fig-cell .nm, .fig-use, .fig-me b, .fig-change')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) };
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
  {
    name: 'figure: the card lists what someone wears, special pieces first; a tap says why they have it and how far I am',
    async run(t, { FakeDB, sleep }) {
      const F = require('../www/js/features/figure/figure.js');
      const fig = F.encodeFig({ base: 'oma', outfit: 'sun', hat: 'crown', glasses: 'sun', hand: 'can', pet: 'cat', back: 'goldwings' });
      const db = new FakeDB({ scores: { pRiet: { name: 'Oma Riet', avatar: '👵', points: 200, level: 306, t: 1, fig } } });
      const p = await t.phone({ size: [360, 640], db, state: { pid: 'pFigMe', name: 'Sanne', level: 289, weekWins: 1, coins: 0 } });
      await p.evaluate(() => __mj.show('ranking')); await sleep(800);
      t.eq(await p.evaluate(() => [figWornHTML({ id: 'x', name: 'Els' }, false), figWornHTML({ id: 'x', name: 'Els', fig: 'junk' }, false)]), ['', ''], 'no figure, no row');
      await p.evaluate(() => document.querySelector('#rankList .rrow[data-pid="pRiet"] .rn').click()); await sleep(300);
      const row = await p.evaluate(() => [document.querySelector('#modalBox .fig-worn h4').textContent, document.querySelector('#modalBox .fig-worn h4').scrollWidth <= document.querySelector('#modalBox .fig-worn h4').clientWidth, new Set([...document.querySelectorAll('#modalBox .fig-wp')].map(b => Math.round(b.getBoundingClientRect().top))).size, [...document.querySelectorAll('#modalBox .fig-wp')].map(b => b.dataset.figpiece),
        [...document.querySelectorAll('#modalBox .fig-wp')].every(b => b.getBoundingClientRect().right <= document.querySelector('#modalBox').getBoundingClientRect().right)]);
      t.eq(row, ['Dit draagt het poppetje · tik voor uitleg', true, 1, ['hat_crown', 'back_goldwings', 'glasses_sun', 'hand_can', 'pet_cat', 'outfit_sun'], true], 'week wins, steep, sunny, bought; plain shoes are left out; one line that fits a small phone');
      const pop = async id => { await p.evaluate(id => document.querySelector(`#modalBox [data-figpiece="${id}"]`).click(), id); await sleep(150);
        const r = await p.evaluate(() => [document.querySelector('#figPiece h3')?.textContent, document.querySelector('#figPiece .why')?.textContent, (document.querySelector('#figPiece .goal')?.textContent || '').replace(/\s+/g, " ").trim(), !!document.querySelector('#modalBox .rc-fig, #modalBox .fig-card')]);
        await p.evaluate(() => document.querySelector('#figPieceClose').click()); return r; };
      t.eq(await pop('back_goldwings'), ['Gouden vleugels', '⛰️ Verdiend op de steile route: level 300', 'Jij: nog 12 levels Je bent bij ⛰️ level 289 van 300', true], 'why, and my distance as a goal; the card stays under it');
      t.eq(await pop('hat_crown'), ['Kroon', '🏆 Verdiend met 3 weken winnen', 'Jij: nog 2 weken winnen Je hebt 1 van de 3 weken', true], 'week wins');
      t.eq(await pop('glasses_sun'), ['Zonnebril', '⛰️ Verdiend op de steile route: level 100', 'Jij hebt hem ook!', true], 'one I have too');
      t.eq(await pop('pet_cat'), ['Kat', '🪙 Gekocht in de winkel', '', true], 'a bought piece: no goal and no shop offer');
      t.ok(await p.evaluate(() => !document.querySelector('#figPiece') && !document.querySelector('#modal').classList.contains('hidden')), 'Sluiten closes only the small pop-up');
      t.eq(await p.evaluate(() => /Dit draagt jouw poppetje/.test(figWornHTML({ id: 'pFigMe', name: 'Sanne', me: true, fig: Figure.encodeFig({ base: 'w30', hat: 'curlers' }) }, true))), true, 'my own row has its own heading');
    },
  },
];

function Figure_decode(code) { return require('../www/js/features/figure/figure.js').decodeFig(code)?.hat; }
