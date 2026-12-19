// The dressable figure (route B, 2026-12-16): wardrobe on the shop's Avatars tab, earned on the routes and with week wins,
// its head in the ranking ring, a player's card and the week podium.
'use strict';
const oldWeek = '2026-09-28';
const openAvatars = async (p, click, sleep) => {
  await click(p, '#btnShop'); await sleep(300);
  await p.evaluate(() => document.querySelector('#shopTabs [data-tab="avatars"]').click()); await sleep(500);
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
        const top = SHOP_CATALOG.fig.filter(it => it.steep >= 300 && it.steep < 599).map(it => it.id).sort().join();   // (the three sets above the dragon have a test of their own)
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
    name: 'figure: a piece not earned yet is a grey card with a lock; a place is ONE list, every card says how it is earned, and no words about what a group of pieces is meant to be',
    async run(t, { click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fg1c', level: 95, econV: 2, coins: 50, sun: { level: 30, stars: {}, pts: {}, careAt: {} } } });
      await openAvatars(p, click, sleep);
      await p.evaluate(() => document.querySelector('[data-ftab="hat"]').click()); await sleep(200);
      const r = await p.evaluate(() => {
        const cell = id => document.querySelector(`[data-fid="${id}"]`), grey = el => getComputedStyle(el.querySelector('.fig-pv')).filter.includes('grayscale');
        return [document.querySelectorAll('#shop .fig-grp, #shop h4.fig-grp').length, document.querySelectorAll('#shop .fig-list').length,
          ['hat_helmet', 'hat_viking', 'hat_straw', 'hat_party', 'hat_cap'].map(id => [cell(id).classList.contains('locked'), !!cell(id).querySelector('.fig-lock'), grey(cell(id))]),
          cell('hat_viking').querySelector('.earn-only').textContent, cell('hat_helmet').querySelector('.earn-only.got').textContent, !!cell('hat_cap').querySelector('.earn-only'),
          [cell('hat_helmet').classList.contains('won'), cell('hat_cap').classList.contains('won'), cell('hat_viking').classList.contains('won')]];
      });
      t.eq(r, [0, 1, [[false, false, false], [true, true, true], [false, false, false], [true, true, true], [false, false, false]], '⛰️ level 150', '✓ ⛰️ level 75', false, [true, false, false]],
        'no headings, one list; earned and coin pieces in colour; unearned grey with a lock and what it takes; an earned piece says how it was earned');
      // (owner, 2026-12-18: "we can just show in the card how to earn so we can stack it all under eachother")
      t.eq(await p.evaluate(() => [...document.querySelectorAll('#shop .fig-list [data-fid]')].map(c => c.dataset.fid.replace('hat_', '')).join()),
        'curlers,santa,cap,beret,beanie,chef,cowboy,headphones,bow,straw,alpine,helmet,party,viking,antennae,sunpin,mohawk,suncrown,feathers,flamecrown,starhalo,crystalcrown,tilecrown,crown',
        'coin pieces first, then both routes together by level, then the week win');
      t.eq(await p.evaluate(() => [...document.querySelectorAll('#shop .fig-list [data-fid]')].filter(c => { const it = findCatalogItem('fig', c.dataset.fid); return (it.sun || it.steep || it.weeks) && !/[🌻⛰️🏆]/u.test(c.querySelector('.earn-only').textContent); }).length), 0,
        'every earned piece says on its own card how: 🌻 level, ⛰️ level or 🏆 weeks');
      // (owner, same day: "We should stop with saying in the app what I want outfits to do. Like groot en opvallend en lief en klein.")
      const words = /lief en klein|groot en opvallend|small and sweet|big and bold|flamboyant/i;
      const said = [];
      for (const lang of ['nl', 'en']) {
        await p.evaluate(lang => { __mj.S.lang = lang; refreshShop(); }, lang);
        for (const slot of ['outfit', 'hat', 'glasses', 'hand', 'shoes', 'pet', 'back']) {
          await p.evaluate(slot => document.querySelector(`[data-ftab="${slot}"]`).click(), slot); await sleep(120);
          if (words.test(await p.evaluate(() => document.querySelector('#shop').textContent))) said.push(lang + ':' + slot);
        }
      }
      t.eq([said, await p.evaluate(src => Object.keys(TEXT).filter(k => new RegExp(src, 'i').test(JSON.stringify(TEXT[k].map(x => typeof x === 'function' ? String(x) : x)))), words.source)], [[], []],
        'no place of the wardrobe and no text of the game says what a group of pieces is meant to look like');
      await p.evaluate(() => { __mj.S.lang = 'nl'; refreshShop(); document.querySelector('[data-ftab="hat"]').click(); }); await sleep(200);
      t.eq(await p.evaluate(() => { const c = document.querySelector('[data-fid="hat_flamecrown"]'), h = document.querySelector('[data-fid="hat_headphones"]');
        return [c.classList.contains('locked'), c.querySelector('.earn-only').textContent, h.classList.contains('locked'), h.querySelector('.price').textContent.trim()]; }),
        [true, '⛰️ level 475', false, '140 🪙'], 'the flame crown is a grey card with its level; the headphones are a coin piece with a price');
      await p.evaluate(() => document.querySelector('[data-fid="hat_flamecrown"]').click()); await sleep(200);
      t.ok(await p.evaluate(() => /Komt met de nieuwe levels: ⛰️ level 475/.test(document.querySelector('.toast, #toast')?.textContent || '')), 'a tap says it comes with the new levels');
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
        [true, false, false, true, false, true, false], 'steep 326: the steep ladder up to the fur coat, not the gold set (the last level) and not the headphones (for coins); 1 week won: the trophy, not yet the crown');
      // the top (owner, 2026-12-18): gold is the prize of the last level there is; the dragon set waits for the new levels
      await p.evaluate(() => { __mj.S.level = 349; });
      t.eq(await owns(['outfit_gold', 'back_goldwings']), [false, false], 'at level 349, not yet won: no gold');
      await p.evaluate(() => { __mj.S.level = 350; });
      t.eq(await owns(['outfit_gold', 'back_goldwings', 'outfit_flame', 'back_dragonwings', 'hat_flamecrown', 'pet_dragon']), [true, true, false, false, false, false], 'level 349 won: the gold suit and the golden wings; the dragon set is not reached');
      t.eq(await p.evaluate(() => { const soon = SHOP_CATALOG.fig.filter(it => figSoon(it) && it.steep < 599), open = SHOP_CATALOG.fig.filter(it => it.steep && !figSoon(it));
        return [soon.map(it => it.id + ':' + figHow(it)).sort().join(), Math.max(...open.map(it => it.steep)), open.filter(it => it.steep === 349).map(it => it.id + ':' + figHow(it)).sort().join(), RULES.levels.blockedFrom, figNext('steep')]; }),
        ['back_dragonwings:⛰️ level 450,hat_flamecrown:⛰️ level 475,outfit_flame:⛰️ level 400,pet_dragon:⛰️ level 500', 349, 'back_goldwings:⛰️ level 350,outfit_gold:⛰️ level 350', 350, null], 'the best piece that can be earned today is the gold set, shown as level 350 (349 won); the dragon set waits spread over the new levels (400, 450, 475, the dragon last at 500); nothing counts down to it');
      await p.evaluate(() => { RULES.levels.blockedFrom = 501; __mj.S.level = 401; });
      t.eq(await p.evaluate(() => [SHOP_CATALOG.fig.filter(it => figSoon(it) && it.steep < 599).map(it => it.id).join(), ['outfit_flame', 'back_dragonwings', 'hat_flamecrown', 'pet_dragon'].map(id => figEarned(findCatalogItem('fig', id))).join(), figNext('steep').it.id, figNext('steep').left,
        (__mj.S.level = 499, figEarned(findCatalogItem('fig', 'pet_dragon'))), (__mj.S.level = 500, figEarned(findCatalogItem('fig', 'pet_dragon')))]), ['', 'true,false,false,false', 'back_dragonwings', 49, false, true],
        'once the new levels are open: at 401 the flame suit (400) is earned, the dragon wings are 49 levels away, and the dragon itself comes last, on reaching level 500');
      await p.evaluate(() => { RULES.levels.blockedFrom = 350; __mj.S.level = 326; });
      t.eq(await p.evaluate(() => { const S = __mj.S; S.coins = 200; return [findCatalogItem('fig', 'hat_headphones').price, ShopEconomy.buyItem(S, 'fig', 'hat_headphones', {}).ok, S.coins, ShopEconomy.canGiftShopItem('fig', 'hat_headphones')]; }), [140, true, 60, true], 'the headphones are for coins (140) and can be given');
      await p.evaluate(() => { __mj.S.weekWins = 3; __mj.S.sun = { level: 160, stars: {}, pts: {}, careAt: {} }; });
      t.eq(await owns(['hat_crown', 'hat_straw', 'hand_knit']), [true, true, true], '3 weeks: the crown; sunny 160: the sunny ladder');
      t.eq(await p.evaluate(() => ['outfit_pimp', 'hat_crown', 'hat_straw', 'hat_flowers'].map(id => [ShopEconomy.buyItem(__mj.S, 'fig', id, {}).ok, ShopEconomy.canGiftShopItem('fig', id)])),
        [[false, false], [false, false], [false, false], [false, false]], 'earned and pass pieces are never sold or given');
      t.eq(await p.evaluate(() => ShopEconomy.canGiftShopItem('fig', 'hat_beanie')), true, 'a coin piece can be given');
    },
  },
  {
    // hotfix 2026-12-18 (owner, at level 350 in 1.0.1: "How can I already have the 450 stuff?"): 1.0.1 let whoever had passed
    // a piece's 1.0 level keep it, so the dragon wings stood there with a tick and "level 450"
    name: 'figure: nobody has a route piece before its level; what 1.0.1 let players keep from the old ladder goes back (only the headphones stay)',
    async run(t, { click, sleep }) {
      const WAS = { outfit_gold: 300, back_goldwings: 300, outfit_flame: 335, back_dragonwings: 340, hat_flamecrown: 345, pet_dragon: 349 };   // the 1.0 levels
      const ids = ['hat_headphones', ...Object.keys(WAS)];
      const kept = lv => ['hat_headphones', ...Object.keys(WAS).filter(id => lv > WAS[id])];   // what a 1.0.1 save holds
      const owns = p => p.evaluate(ids => ids.map(id => figOwns(findCatalogItem('fig', id))), ids);
      // the owner's own save: level 350, the dragon set kept and worn
      let p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fgk1', level: 350, econV: 2, figV: 2, figOn: true, owned: { fig: kept(350) },
        fig: { base: 'boy', outfit: 'flame', hat: 'flamecrown', back: 'dragonwings', pet: 'dragon' } } });
      t.eq(await owns(p), [true, true, true, false, false, false, false], 'at level 350: the headphones (a coin piece now) and the gold set (level 350) are mine, no dragon piece');
      t.eq(await p.evaluate(() => { const f = Figure.decodeFig(figCode()), S = __mj.S; return [f.outfit, f.back, f.hat, f.pet, S.figV, ['outfit_flame', 'back_dragonwings', 'hat_flamecrown', 'pet_dragon'].filter(id => S.figSeen.includes(id) || S.owned.fig.includes(id))]; }),
        ['gold', 'goldwings', 'feathers', 'leopard', 5, []], 'the figure wears the best piece that IS earned in each place; the dragon pieces are out of the save and will be told as new when they are earned');
      await openAvatars(p, click, sleep);
      const bad = [];
      for (const slot of ['outfit', 'hat', 'glasses', 'hand', 'pet', 'shoes', 'back']) {
        await p.evaluate(slot => document.querySelector(`[data-ftab="${slot}"]`).click(), slot); await sleep(150);
        bad.push(...await p.evaluate(() => [...document.querySelectorAll('.fig-list .earn-only.got')].map(e => e.textContent).filter(x => (/⛰️ level (\d+)/.exec(x) || [0, 0])[1] > __mj.S.level)));
      }
      t.eq(bad, [], 'no card in any place has a tick with a level above my own');
      await p.evaluate(() => document.querySelector('[data-ftab="back"]').click()); await sleep(150);
      t.eq(await p.evaluate(() => { const c = document.querySelector('[data-fid="back_dragonwings"]'); return [c.classList.contains('locked'), c.querySelector('.earn-only').textContent, !!c.querySelector('.earn-only.got')]; }),
        [true, '⛰️ level 450', false], 'the dragon wings are a grey card, level 450, no tick');
      await p.evaluate(() => { RULES.levels.blockedFrom = 501; __mj.S.level = 400; });
      t.eq(await p.evaluate(() => [figOwns(findCatalogItem('fig', 'outfit_flame')), figNewsList().map(it => it.id).join()]), [true, 'outfit_flame'], 'on reaching level 400 the flame suit is earned and told as new');
      // between 300 and 349: the gold set was kept too
      p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fgk2', level: 338, econV: 2, figV: 2, figOn: true, owned: { fig: kept(338) }, fig: { base: 'opa', outfit: 'gold', hat: 'headphones', back: 'goldwings' } } });
      t.eq(await owns(p), [true, false, false, false, false, false, false], 'at level 338: no gold set (level 350) and no flame suit, the headphones stay');
      t.eq(await p.evaluate(() => { const f = Figure.decodeFig(figCode()); return [f.outfit, f.hat, f.back]; }), ['pimp', 'headphones', 'peacock'], 'and the figure wears the fur coat (325) and the peacock tail (190) in their place');
      // straight from 1.0 (no 1.0.1 in between): 1.0 had stored the pieces as earned
      p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fgk3', level: 338, econV: 2, owned: { fig: kept(338) } } });
      t.eq(await owns(p), [true, false, false, false, false, false, false], 'a save straight from 1.0 at level 338: the same');
      p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fgk4', level: 160, econV: 2 } });
      t.eq(await owns(p), [true, false, false, false, false, false, false], 'a 1.0 player past level 150 who never opened the wardrobe still has the headphones');
      p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-fgk5', level: 140, econV: 2 } });
      await p.evaluate(() => { syncEarnedFig(); __mj.S.level = 301; });
      t.eq(await owns(p), [false, false, false, false, false, false, false], 'a player who was at 140 gets none of them for free later');
      // someone else's line, written by 1.0.1 and not opened since: the ranking never shows a piece above that player's level
      t.eq(await p.evaluate(() => { const code = Figure.encodeFig({ ...FIG_DEFAULT, base: 'boy', outfit: 'gold', hat: 'flamecrown', back: 'dragonwings', pet: 'dragon', glasses: 'sun' });
        const of = lv => { const e = { fig: code, level: lv, avatar: '😊' }, f = figOf(e); return [f.outfit, f.hat, f.back, f.pet, f.glasses, ringPic(e) === Figure.headSVG(f), /flamecrown/.test(JSON.stringify(f))].join(); };
        return [of(340), of(350), of(500)]; }),
        ['pimp,feathers,peacock,leopard,sun,true,false', 'gold,feathers,goldwings,leopard,sun,true,false', 'gold,flamecrown,dragonwings,dragon,sun,true,true'],
        'a line at level 340 shows the fur coat, at 350 the gold set, never a dragon piece; the ring shows the same head; at 500 everything is theirs');
      // the Viking helmet moved from level 75 to 150 (owner, 2026-12-18: "looks too cool already for level 75"): a 1.0.2 save below 150 hands it in
      const viking = async (lv, pid) => { const q = await t.phone({ size: [392, 785], state: { name: 'Daan', pid, level: lv, econV: 2, figV: 3, figOn: true, owned: { fig: ['hat_alpine', 'hat_viking'] }, fig: { base: 'opa', hat: 'viking' } } });
        return q.evaluate(() => { const S = __mj.S, it = id => findCatalogItem('fig', id); return [Figure.decodeFig(figCode()).hat, figOwns(it('hat_viking')), figOwns(it('hat_helmet')), S.figSeen.includes('hat_viking'), S.figV]; }); };
      t.eq([await viking(100, 'test-fgk6'), await viking(151, 'test-fgk7')], [['helmet', false, true, false, 5], ['viking', true, true, true, 5]],
        'at level 100 the Viking helmet goes back and the figure wears the climbing helmet of level 75; past level 150 it stays');
      // the microphone became a coin piece (owner, 2026-12-18: "microphone is buyable now. make it buyable and make the earned things for 140
      // something a bit cooler"): whoever had earned it at level 250 keeps it, the others buy it; the boombox is the piece of level 140
      const mic = async (lv, pid, st = {}) => { const q = await t.phone({ size: [392, 785], state: { name: 'Daan', pid, level: lv, econV: 2, coins: 200, figV: 4, figOn: true, ...st } });
        return q.evaluate(() => { const S = __mj.S, it = id => findCatalogItem('fig', id), m = it('hand_mic'), had = figOwns(m), buy = had ? null : ShopEconomy.buyItem(S, 'fig', 'hand_mic', {}).ok;
          return [m.price, !!m.earnOnly, had, buy, S.coins, figOwns(it('hand_boombox')), figHow(it('hand_boombox')), S.figV]; }); };
      t.eq([await mic(251, 'test-fgk8'), await mic(200, 'test-fgk9'), await mic(120, 'test-fgk10'), await mic(300, 'test-fgk11', { figV: 5 })],
        [[120, false, true, null, 200, true, '⛰️ level 140', 5], [120, false, false, true, 80, true, '⛰️ level 140', 5], [120, false, false, true, 80, false, '⛰️ level 140', 5], [120, false, false, true, 80, true, '⛰️ level 140', 5]],
        'a save from before it past level 250 keeps the microphone without paying; below 250 it costs 120 coins; the boombox is earned at level 140; a new save past 250 (figV 5) buys it like everyone');
      // every level: what is in the save is what the ladder gives
      t.eq(await p.evaluate(() => { const S = __mj.S, bad = []; for (let lv = 1; lv <= 350; lv++) { S.level = lv; S.figV = 2 + lv % 2; S.owned.fig = SHOP_CATALOG.fig.filter(it => it.steep).map(it => it.id); syncEarnedFig();
        for (const id of S.owned.fig) { const it = findCatalogItem('fig', id); if (it.steep && !(lv > it.steep)) bad.push(lv + ':' + id); } } return bad; }), [], 'at no level does a save keep a steep piece of a level that is not won');
    },
  },
  {
    // owner, 2026-12-18: "I want a developer outfit which can be earned in level 999 for normal players. Should be very cool", "everyone
    // should want it. And a code themed suite isnt cool for everyone", "not just a suite but a full outfit for future 999 as well",
    // and on the three drawn looks: "Make C more themed in my mahjong game. I like B and A as well for 600-800 range"; on the stills:
    // "The tiles of the grootmeester should be the real tiles. swap A and B on when earned."
    name: 'figure: three whole sets above the dragon (night sky 600-700, diamond 720-800, the grandmaster of Oma\'s Mahjong at 999, made of the real tiles of the game); the dashboard switch "Ontwikkelaar" gives the developer the 999 set (marked with a laptop) and every coin item for free; earned stays earned',
    async run(t, { click, sleep, FakeDB, cfgEvents, cfgPath }) {
      const SLOTS = ['outfit', 'hat', 'back', 'hand', 'pet', 'shoes'];
      const SETS = { diamond: ['diamond', 'crystalcrown', 'crystalwings', 'bigdiamond', 'icewolf', 'crystal'], sky: ['galaxy', 'starhalo', 'moon', 'starstaff', 'planet', 'star'], master: ['master', 'tilecrown', 'tilefan', 'goldtile', 'turtle', 'goldslip'] };
      // a normal player, at the top of what there is
      let p = await t.phone({ size: [392, 785], state: { name: 'Daan', pid: 'test-dv1', level: 350, econV: 2, coins: 9000, figOn: true } });
      t.eq(await p.evaluate(([SLOTS, SETS]) => Object.entries(SETS).map(([k, set]) => { const its = set.map((piece, i) => figItemOf(SLOTS[i], piece));
        return [k, its.every(Boolean), its.map(it => figLvl(it)).join(), its.every(it => it.earnOnly && !it.price && figSoon(it) && !figOwns(it)), its.filter(it => it.dev).length]; }), [SLOTS, SETS]),
        [['diamond', true, '800,775,790,760,740,720', true, 0], ['sky', true, '700,660,680,640,620,600', true, 0], ['master', true, '999,999,999,999,999,999', true, 6]],
        'each set is a suit, hat, back, hand, pet and shoes; the night sky 600-700, diamond 720-800, the whole grandmaster set at 999; all wait for the new levels');
      t.eq(await p.evaluate(() => { const svg = o => Figure.figureSVG({ base: 'opa', ...o }); const m = svg({ outfit: 'master', back: 'tilefan', hand: 'goldtile', pet: 'turtle', hat: 'tilecrown' });
        return [(m.match(/#5c9e34/g) || []).length >= 10, /#b9772e/.test(svg({ outfit: 'master' })), /3dff9a|&lt;\/&gt;/.test(m), Figure.FIG_KEYS.outfit.includes('dev')]; }), [true, true, false, false],
        'the grandmaster set is made of the game\'s own tiles (their green side) and its wooden tray; nothing of the code suit is left');
      // the real tiles: the faces of the Zonnebloem tiles, the board's own colours, the board's golden tile; and each picture paints its own
      t.eq(await p.evaluate(() => { const set = { base: 'opa', outfit: 'master', back: 'tilefan', hand: 'goldtile', pet: 'turtle', hat: 'tilecrown' }, m = Figure.figureSVG(set), m2 = Figure.figureSVG(set);
        const faces = [...m.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map(x => x[1]).filter(f => f !== '✨'), css = [...document.styleSheets].flatMap(sh => [...sh.cssRules]).map(r => r.cssText).filter(c => /^body\.sunny \.tile \{|^#board \.tile\.gold:not\(\.back\) \{/.test(c)).join(' ');
        const rgb = h => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`, cols = ['#fffef4', '#fff6d0', '#f9e39a', '#efd27a', '#5c9e34', '#fff8d0', '#ffe680', '#f2c230', '#e0a800'];
        const id = x => (x.match(/id="(otf\d+)"/) || [])[1];
        return [faces.length, faces.every(f => Tiles.THEMES.sunflower.faces.includes(f)) && [...new Set(faces)].sort().join('') === ['🌻', '🐝', '🐞', '🍀', '🍉'].sort().join(''), cols.filter(c => !m.includes(c)), cols.filter(c => !css.includes(c) && !css.includes(rgb(c))), /✨/.test(m), /url\(#OT/.test(m), !!id(m) && id(m) !== id(m2)]; }),
        [15, true, [], [], true, false, true], '15 tiles (fan 6, crown 3, turtle 3, tray 2, the golden one), every face a Zonnebloem tile face and only the five the owner chose (sunflower, bee, ladybird, clover, watermelon; no rainbow), the colours are those of style.css, and two pictures never share a gradient');
      t.eq(await p.evaluate(async () => { const set = { base: 'opa', pet: 'turtle' }, a = document.createElement('div'), b = document.createElement('div'); a.style.display = 'none'; a.innerHTML = Figure.figureSVG(set); b.innerHTML = Figure.figureSVG(set); b.style.cssText = 'position:fixed;left:0;top:0;width:300px;z-index:99999;background:#000';
        document.body.append(a, b); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const face = [...b.querySelectorAll('rect')].find(r => /otf/.test(r.getAttribute('fill'))), bb = face.getBoundingClientRect(), fill = getComputedStyle(face).fill, def = b.querySelector(fill.match(/#otf\d+/)[0]);
        const r = [!!def && b.contains(def), bb.width > 10 && Math.abs(bb.width / bb.height - 57.2 / 71.2) < .02]; a.remove(); b.remove(); return r; }),
        [true, true], 'a tile paints from its own picture also when the same figure sits in a hidden screen; it has the board tile\'s shape (57 by 71)');
      await openAvatars(p, click, sleep);
      await p.evaluate(() => document.querySelector('[data-ftab="outfit"]').click()); await sleep(200);
      t.eq(await p.evaluate(() => { const c = document.querySelector('[data-fid="outfit_master"]'), ids = [...document.querySelectorAll('.fig-list [data-fid]')].map(x => x.dataset.fid);
        return [c.classList.contains('locked'), c.querySelector('.earn-only').textContent, ShopEconomy.buyItem(__mj.S, 'fig', 'outfit_master', {}).ok, ShopEconomy.canGiftShopItem('fig', 'outfit_master'), ids.slice(-4).join(),
          [...document.querySelectorAll('.fig-list .fig-cell')].filter(x => x.querySelector('.nm').scrollWidth > x.clientWidth + 1).length]; }),
        [true, '⛰️ level 999', false, false, 'outfit_flame,outfit_galaxy,outfit_diamond,outfit_master', 0], 'a player: grey cards at the end of the list, level 999 last, not for sale, not to give; every name fits its card');
      await p.evaluate(() => { RULES.levels.blockedFrom = 1001; __mj.S.level = 999; });
      t.eq(await p.evaluate(() => [figOwns(findCatalogItem('fig', 'outfit_master')), figOwns(findCatalogItem('fig', 'outfit_galaxy')), figOwns(findCatalogItem('fig', 'shoes_crystal'))]), [false, true, true], 'at level 999, not yet won: the two lower sets, not the grandmaster');
      await p.evaluate(() => { __mj.S.level = 1000; syncEarnedFig(); });
      t.eq(await p.evaluate(() => { const it = findCatalogItem('fig', 'outfit_master'); return [SHOP_CATALOG.fig.filter(x => x.dev).every(figOwns), __mj.S.owned.fig.includes('outfit_master'), figHow(it), figWhy(it)]; }),
        [true, true, '⛰️ level 999', '⛰️ Verdiend op de steile route: level 999'], 'level 999 won: the whole set, earned like any steep piece');
      // the developer: the switch on the dashboard
      const db = new FakeDB({ plays: { [cfgPath('test-dv2')]: cfgEvents({ dev: true }) } });
      p = await t.phone({ size: [392, 785], db, state: { name: 'Daan', pid: 'test-dv2', level: 350, econV: 2, figOn: true, figSeen: [], fig: { base: 'boy' } } });
      for (let i = 0; i < 30 && !(await p.evaluate(() => !!(__mj.S.cfg && __mj.S.cfg.dev))); i++) await sleep(100);
      t.eq(await p.evaluate(() => { const it = findCatalogItem('fig', 'outfit_master'); return [SHOP_CATALOG.fig.filter(x => x.dev).every(figOwns), figNewsList().filter(x => x.dev).length, figWhy(it), figHow(it)]; }),
        [true, 6, '💻 Van de maker van Oma\'s Mahjong. Spelers verdienen het op level 999.', '💻 ⛰️ level 999'], 'the developer has the 999 set, it is told as new, and it says whose it is');
      // owner, 2026-12-18: "Me as developer should have everything unlocked for coins so I can test it all", then "only coins items free.
      // Earned still earned": with the switch on, everything that is sold for coins is the developer's without paying, in every part of
      // the shop; nothing of it is stored; what is earned or comes with the pass stays locked (but the level 999 set)
      t.eq(await p.evaluate(() => { const S = __mj.S, cats = Object.keys(SHOP_CATALOG).filter(c => Array.isArray(SHOP_CATALOG[c]) && SHOP_CATALOG[c][0] && typeof SHOP_CATALOG[c][0] === 'object');
        const coin = c => SHOP_CATALOG[c].filter(x => x.price > 0 && !x.earnOnly && !x.pass), locked = c => SHOP_CATALOG[c].filter(x => x.earnOnly || x.pass), owns = c => x => ShopEconomy.ownsItem(S, c, x.id);
        syncEarnedFig(); if (typeof syncEarnedAvatars === 'function') syncEarnedAvatars();
        const before = JSON.stringify(S.owned), lockedOn = cats.map(c => locked(c).filter(owns(c)).map(x => x.id).join());
        S.coins = 500; const buy = ShopEconomy.buyItem(S, 'fig', 'hand_cake', {});
        const r = [cats.filter(c => coin(c).length).length >= 8, cats.filter(c => !coin(c).every(owns(c))), figOwns(findCatalogItem('fig', 'hand_cake')), buy.ok, buy.reason, S.coins, JSON.stringify(S.owned) === before,
          SHOP_CATALOG.fig.filter(x => (x.earnOnly || x.pass) && figOwns(x) && !figEarned(x)).every(x => x.dev), figOwns(findCatalogItem('fig', 'pet_dragon')), figOwns(findCatalogItem('fig', 'outfit_galaxy')), figHow(findCatalogItem('fig', 'pet_dragon'))];
        S.cfg = {}; r.push(cats.map(c => locked(c).filter(owns(c)).map(x => x.id).join()).join('|') === lockedOn.join('|'), cats.filter(c => coin(c).some(x => !(S.owned[c] || []).includes(x.id) && owns(c)(x))), figOwns(findCatalogItem('fig', 'hand_cake'))); S.cfg = { dev: true }; return r; }),
        [true, [], true, false, 'already_owned', 500, true, true, false, false, '⛰️ level 500', true, [], false],
        'every coin item of every shop part is the developer\'s without paying and without being stored; earned and pass items are exactly as locked as with the switch off (only the 999 set is worn by the switch); with the switch off the coin items are for sale again');
      await p.evaluate(() => { figNewsTake(); if (!document.querySelector('#modal').classList.contains('hidden')) closeModal(); });
      await openAvatars(p, click, sleep);
      await p.evaluate(() => document.querySelector('[data-ftab="outfit"]').click()); await sleep(200);
      t.eq(await p.evaluate(() => { const c = document.querySelector('[data-fid="outfit_master"]'); return [c.classList.contains('locked'), c.querySelector('.earn-only.got').textContent]; }),
        [false, '✓ 💻 ⛰️ level 999'], 'the card is in colour, with 💻 before what it takes: open by the switch, not earned');
      await p.evaluate(() => document.querySelector('[data-fid="outfit_master"]').click()); await sleep(300);
      t.eq(await p.evaluate(() => [Figure.decodeFig(figCode()).outfit, __mj.S.owned.fig.some(id => findCatalogItem('fig', id).dev), __mj.S.figV]), ['master', false, 5], 'a tap puts it on and into the code; it is never stored as owned, and the take-back leaves it alone');
      t.eq(await p.evaluate(() => { __mj.S.cfg = {}; const r = [figOwns(findCatalogItem('fig', 'outfit_master')), Figure.decodeFig(figCode()).outfit]; __mj.S.cfg = { dev: true }; return r; }), [false, 'tulip'], 'switch off: the set is gone from the figure');
      // others see it on the developer's card
      t.eq(await p.evaluate(() => { const it = findCatalogItem('fig', 'pet_turtle'), code = Figure.encodeFig({ ...FIG_DEFAULT, outfit: 'master', pet: 'turtle', hat: 'starhalo' }), e = { id: 'x', name: 'Maker', fig: code, level: 350 };
        return [figOf(e).outfit, figOf(e).pet, figOf(e).hat, figWhy(it, e), figWhy(it, { ...e, level: 1000 }), Figure.FIG_KEYS.outfit.indexOf('flame'), Figure.FIG_KEYS.hat.indexOf('flamecrown')]; }),
        ['master', 'turtle', 'feathers', '💻 Van de maker van Oma\'s Mahjong. Spelers verdienen het op level 999.', '⛰️ Verdiend op de steile route: level 999', 16, 20],
        'in the ranking the developer wears the 999 set at any level, with the reason, but a piece of another set above their level is not shown; old codes keep their meaning (the new pieces are appended)');
    },
  },
  {
    // owner, 2026-12-18: "The familiepass things should be unlocked for poeple with familypass and familypass+". Before, only a
    // member of a family that has the pass got them: a Familiepas+ that is on no family yet (the testers' gift, or bought
    // without a family) gave nothing.
    name: 'figure: the Familiepas pieces and avatars are for everyone with a pass: a family of mine has it, or my Familiepas+ is on no family yet',
    async run(t, { FakeDB, click, sleep }) {
      const DAY = 864e5, NOW = Date.parse('2026-10-07T15:00:00');
      const card = (name, level) => ({ name, avatar: '😊', points: level * 100, level, j: 3, t: NOW - 30 * DAY });
      const on = [[/\/js\/rules\.js/, async route => { const res = await route.fetch(); route.fulfill({ response: res, body: (await res.text()) + '\nRULES.circles.on = true; RULES.circles.pass = true;\n' }); }]];
      const legacy = { name: 'De testfamilie', owner: 'admin', kind: 'legacy', t: NOW - 90 * DAY, members: { 'test-bo': card('Bo', 30), 'test-cas': card('Cas', 30), 'test-dee': card('Dee', 30) } };
      const has = p => p.evaluate(() => [['hat_flowers', 'pet_chick', 'back_angel'].map(id => figOwns(findCatalogItem('fig', id))), ['👨‍👩‍👧', '🦚', '🧚'].map(a => myAvatars().includes(a))]);
      const open = async (pid, name, db) => { const p = await t.phone({ size: [392, 785], db, routes: on, state: { level: 30, pid, name, circleCur: 'cfamily', econV: 2, seenTester: true } });
        await p.evaluate(() => window.__mjBoot); await sleep(400); await p.evaluate(() => closeModal()); return p; };
      // a Familiepas+ that waits for a family (a lifetime credit)
      const bo = await open('test-bo', 'Bo', new FakeDB({ founders: { count: 40, of: { 'test-bo': 4 } }, scores: {}, lifeCredits: { 'test-bo': { left: 1, big: 1 } }, circles: { cfamily: legacy }, myCircles: { 'test-bo': { cfamily: NOW } } }));
      t.eq(await has(bo), [[true, true, true], [true, true, true]], 'a Familiepas+ holder without a family of their own has the pass pieces and the pass avatars');
      await openAvatars(bo, click, sleep);
      await bo.evaluate(() => document.querySelector('[data-ftab="hat"]').click()); await sleep(200);
      t.eq(await bo.evaluate(() => { const c = document.querySelector('[data-fid="hat_flowers"]'); return [c.classList.contains('locked'), c.querySelector('.earn-only.got')?.textContent, c === [...document.querySelectorAll('.fig-list [data-fid]')].pop()]; }),
        [false, '✓ Familiepas', true], 'the flower crown is an open card with a tick, last in the list');
      await bo.evaluate(() => document.querySelector('[data-fid="hat_flowers"]').click()); await sleep(200);
      t.eq(await bo.evaluate(() => Figure.decodeFig(figCode()).hat), 'flowers', 'and it goes on');
      // no pass at all: the same pieces are grey cards
      const cas = await open('test-cas', 'Cas', new FakeDB({ founders: { count: 40, of: { 'test-cas': 5 } }, scores: {}, circles: { cfamily: legacy }, myCircles: { 'test-cas': { cfamily: NOW } } }));
      t.eq(await has(cas), [[false, false, false], [false, false, false]], 'without a pass: none of them');
      await openAvatars(cas, click, sleep);
      await cas.evaluate(() => document.querySelector('[data-ftab="hat"]').click()); await sleep(200);
      t.eq(await cas.evaluate(() => { const c = document.querySelector('[data-fid="hat_flowers"]'); return [c.classList.contains('locked'), c.querySelector('.earn-only').textContent]; }), [true, 'Familiepas'], 'a grey card that says Familiepas');
      // a member (not the owner) of a family with a one-year pass
      const dee = await open('test-dee', 'Dee', new FakeDB({ founders: { count: 40, of: { 'test-dee': 6 } }, scores: {},
        circles: { cfamily: legacy, cx: { name: 'Bridgeclub', owner: 'test-ann', kind: 'extra', cap: 8, n: 2, t: NOW - 30 * DAY, pass: { until: NOW + 200 * DAY }, members: { 'test-ann': card('Ann', 40), 'test-dee': card('Dee', 30) } } },
        myCircles: { 'test-dee': { cfamily: NOW, cx: NOW } } }));
      t.eq(await has(dee), [[true, true, true], [true, true, true]], 'a member of a family with the Familiepas has them, as before');
      t.eq([bo.errors, cas.errors, dee.errors], [[], [], []], 'no errors');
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
      t.eq(await p.evaluate(() => [...document.querySelectorAll('.fig-pick button')].map(b => [b.dataset.figpic, b.classList.contains('on'), b.querySelector('small').textContent, !!b.querySelector('svg')])),
        [['fig', true, 'Poppetje', true], ['emo', false, 'Emoji', false]], 'both pictures are on the stage: the figure\'s head (in use, with the tick) and my emoji');
      await p.evaluate(() => document.querySelector('[data-figpic="emo"]').click()); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.figOn, figCode(), document.querySelector('[data-figpic="emo"]').classList.contains('on')]), [false, '', true], 'a tap on Emoji: back to the emoji, and it says so');
      await p.evaluate(() => pushScore()); await sleep(300);
      t.eq(db.get('scores/pFig3/fig'), null, 'the family sees the emoji again');
      await p.evaluate(() => document.querySelector('[data-figpic="fig"]').click()); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.figOn, Figure.decodeFig(figCode()).hat]), [true, 'beanie'], 'a tap on Poppetje: the figure again, still dressed');
      await p.evaluate(() => document.querySelector('[data-figpic="emo"]').click()); await sleep(300);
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
          // the parts are one row that swipes sideways (2026-12-19): the row fits, the open part stands whole in it
          const els = [...page.querySelectorAll('.fig-stage, .fig-pick button, .fig-nx, .fig-tabs, .fig-tabs button.on, .fig-cell')];
          return { out: els.filter(e => e.getBoundingClientRect().right > w + 1).length, clip: [...page.querySelectorAll('.fig-tabs button, .fig-cell .nm, .fig-pic > b, .fig-pick small, .fig-nx-tx b, .fig-nx-tx small')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) };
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
      const db = new FakeDB({ scores: { pRiet: { name: 'Oma Riet', avatar: '👵', points: 200, level: 350, t: 1, fig } } });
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
      t.eq(await pop('back_goldwings'), ['Gouden vleugels', '⛰️ Verdiend op de steile route: level 350', 'Jij: nog 61 levels Je bent bij ⛰️ level 289 van 350', true], 'why, and my distance as a goal; the card stays under it');
      t.eq(await pop('hat_crown'), ['Kroon', '🏆 Verdiend met 3 weken winnen', 'Jij: nog 2 weken winnen Je hebt 1 van de 3 weken', true], 'week wins');
      t.eq(await pop('glasses_sun'), ['Zonnebril', '⛰️ Verdiend op de steile route: level 100', 'Jij hebt hem ook!', true], 'one I have too');
      t.eq(await pop('pet_cat'), ['Kat', '🪙 Gekocht in de winkel', '', true], 'a bought piece: no goal and no shop offer');
      t.ok(await p.evaluate(() => !document.querySelector('#figPiece') && !document.querySelector('#modal').classList.contains('hidden')), 'Sluiten closes only the small pop-up');
      t.eq(await p.evaluate(() => /Dit draagt jouw poppetje/.test(figWornHTML({ id: 'pFigMe', name: 'Sanne', me: true, fig: Figure.encodeFig({ base: 'w30', hat: 'curlers' }) }, true))), true, 'my own row has its own heading');
    },
  },
  {
    // the gap this closes (2026-12-18): the win that earned a piece said nothing; it only showed for whoever opened the right wardrobe tab
    name: 'figure news: the win that earns a piece says so, one tap puts it on, and it is told only once',
    async run(t, { FakeDB, sleep, startLevel, solve }) {
      const db = new FakeDB({});
      const p = await t.phone({ size: [392, 785], db, state: { name: 'Daan', pid: 'pFigN1', level: 25, econV: 2, figSeen: [] } });
      await sleep(1200);
      t.ok(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden') && !figNewsDue()), 'nothing earned yet: no pop-up on home');
      await startLevel(p, 25); await solve(p, 1200);
      await p.waitForSelector('#wNext');
      t.eq(await p.evaluate(() => !!document.querySelector('#wFig')), false, 'the next piece (level 50) is far: no line on the win screen');
      await p.evaluate(() => document.querySelector('#wNext').click());
      for (let i = 0; i < 4 && !(await p.evaluate(() => !!document.querySelector('#fnWear'))); i++) { await sleep(900); await p.evaluate(() => document.querySelector('#trOk')?.click()); }   // (a prize pop-up may come first)
      await p.waitForSelector('#fnWear');
      const pop = await p.evaluate(() => { const b = document.querySelector('#modalBox'); return [b.querySelector('h2').textContent, b.querySelector('.fn-item b').textContent, b.querySelector('.fn-item small').textContent,
        b.querySelector('.fn-next').textContent, !!b.querySelector('.fn-stage.steep svg'), b.scrollHeight <= b.clientHeight + 1, __mj.S.figOn || false]; });
      t.eq(pop, ['Nieuw voor je poppetje!', 'Berghoed met veer', '⛰️ Verdiend op de steile route: level 25', 'Volgende: Hartjesbril, nog 25 levels', true, true, false],
        'after the win of level 25: the piece by name, how it was earned, what comes next, my figure wearing it; it fits');
      await p.evaluate(() => document.querySelector('#fnWear').click());
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'L26', null, { timeout: 30000 });
      await p.evaluate(() => pushScore()); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.fig.hat, __mj.S.figOn, __mj.S.figSeen, ShopEconomy.ownsItem(__mj.S, 'fig', 'hat_alpine')]), ['alpine', true, ['hat_alpine'], true], 'Aantrekken: worn, the figure is my picture, told, and the next level starts');
      t.eq(Figure_decode(db.get('scores/pFigN1/fig')), 'alpine', 'the family sees the new hat');
      await p.evaluate(() => { __mj.show('home'); }); await sleep(1300);
      t.ok(await p.evaluate(() => !figNewsDue() && (document.querySelector('#modal').classList.contains('hidden') || !document.querySelector('#modalBox #fnWear'))), 'not told a second time');
    },
  },
  {
    name: 'figure news: a piece that is close is named on the win screen, on the route that was played, only within 3 levels',
    async run(t, { sleep, startLevel, solve }) {
      const p = await t.phone({ size: [360, 640], state: { name: 'Daan', pid: 'test-fgn2', level: 23, econV: 2, figSeen: [], sun: { level: 8, stars: {}, pts: {}, careAt: {} } } });
      const near = () => p.evaluate(() => [figNext('steep') && [figNext('steep').it.id, figNext('steep').left], figNext('sun') && [figNext('sun').it.id, figNext('sun').left],
        (figNearHTML('steep').match(/<span>(.*)<\/span><\/div>/) || [])[1] || '', (figNearHTML('sun').match(/<span>(.*)<\/span><\/div>/) || [])[1] || '']);
      t.eq(await near(), [['hat_alpine', 3], ['hat_bow', 3], 'Nog 3 levels: <b>Berghoed met veer</b> voor je poppetje', 'Nog 3 levels: <b>Strik</b> voor je poppetje'], 'level 23: the hat of level 25 is three wins away (23, 24, 25)');
      await p.evaluate(() => { __mj.S.level = 22; __mj.S.sun.level = 10; });
      t.eq(await near(), [['hat_alpine', 4], ['hat_bow', 1], '', 'Nog 1 level: <b>Strik</b> voor je poppetje'], 'four away: no line; one away: "1 level"');
      await p.evaluate(() => { __mj.S.level = 350; __mj.S.sun.level = 271; });
      t.eq(await near(), [null, null, '', ''], 'everything earned: nothing');
      await p.evaluate(() => { __mj.S.level = 23; __mj.S.sun.level = 8; });
      await startLevel(p, 23); await solve(p, 1200);
      await p.waitForSelector('#wFig');
      t.eq(await p.evaluate(() => { const b = document.querySelector('#modalBox'), f = document.querySelector('#wFig'); return [f.textContent.trim(), !!f.querySelector('svg'), b.scrollHeight <= b.clientHeight + 1, f.getBoundingClientRect().right <= b.getBoundingClientRect().right]; }),
        ['Nog 2 levels: Berghoed met veer voor je poppetje', true, true, true], 'on the win screen of level 23, with the piece\'s picture; the win screen still fits a small phone');
    },
  },
  {
    name: 'figure news: a player from before it gets ONE pop-up for everything on home; "Niet nu" changes nothing; the wardrobe shows what is next',
    async run(t, { click, sleep }) {
      const st = { name: 'Daan', pid: 'test-fgn3', level: 128, econV: 2, weekWins: 1, figSeen: undefined, sun: { level: 61, stars: {}, pts: {}, careAt: {} } };
      let p = await t.phone({ size: [360, 640], state: st });
      await p.waitForSelector('#fnSee');
      const pop = await p.evaluate(() => { const b = document.querySelector('#modalBox'); return [b.querySelector('h2').textContent, b.querySelectorAll('.fn-chips .fig-wp').length, !!b.querySelector('.fn-item'), b.scrollHeight <= b.clientHeight + 1,
        +(b.style.getPropertyValue('--fit') || 1) >= 0.85, [...b.querySelectorAll('button')].map(x => x.textContent.trim())]; });
      t.eq(pop, ['16 stukken voor je poppetje!', 7, false, true, true, ['Alles aantrekken', 'Bekijk mijn kast', 'Niet nu']], 'one pop-up with the count and the best seven, not sixteen pop-ups; it fits a small phone');
      await p.evaluate(() => document.querySelector('#fnLater').click()); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.figSeen.length, __mj.S.figOn || false, __mj.S.fig || null, figNewsDue()]), [16, false, null, false], '"Niet nu": told, my picture stays the emoji');
      await p.evaluate(() => __mj.renderHome()); await sleep(1100);
      t.ok(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden')), 'and it does not come back');
      await click(p, '#btnShop'); await sleep(300);
      await p.evaluate(() => document.querySelector('#shopTabs [data-tab="avatars"]').click()); await sleep(500);
      t.eq(await p.evaluate(() => [document.querySelector('.fig-next h4').textContent, [...document.querySelectorAll('.fig-nx')].map(b => [b.dataset.fignext, b.querySelector('b').textContent, b.querySelector('small').textContent])]),
        ['Volgende voor jou', [['hand_flower', 'Zonnebloem', '🌻 nog 15 levels'], ['hand_boombox', 'Boombox', '⛰️ nog 13 levels']]], 'the wardrobe names the next piece of each route and how far it is');
      await p.evaluate(() => document.querySelector('.fig-nx.steep').click()); await sleep(400);
      t.eq(await p.evaluate(() => [document.querySelector('.fig-tabs button.on').dataset.ftab, document.querySelector('[data-fid="hand_boombox"]').classList.contains('locked')]), ['hand', true], 'a tap goes to that piece\'s own (still grey) card');
      // "Alles aantrekken": the best new piece of each slot, and the figure becomes my picture
      p = await t.phone({ size: [392, 785], state: { ...st, pid: 'test-fgn3b', figOn: true, fig: { base: 'opa', outfit: 'sky', pet: 'cat' } } });
      await p.waitForSelector('#fnWear');
      await p.evaluate(() => document.querySelector('#fnWear').click()); await sleep(300);
      t.eq(await p.evaluate(() => { const f = __mj.S.fig; return [f.base, f.hat, f.glasses, f.hand, f.back, f.pet, f.outfit, __mj.S.figOn]; }), ['opa', 'helmet', 'sun', 'trophy', 'cape', 'goat', 'disco', true],
        'the trophy before any level piece in the hand, the highest steep piece per slot, my own figure kept');
      // the last level there is gives the gold set, and says that more comes with the new levels
      const CAT = require('../www/js/features/shop/catalog.js').SHOP_CATALOG.fig;
      p = await t.phone({ size: [360, 640], state: { name: 'Daan', pid: 'test-fgn3c', level: 350, econV: 2, figV: 2, figSeen: CAT.filter(it => it.earnOnly && !['outfit_gold', 'back_goldwings'].includes(it.id)).map(it => it.id) } });
      await p.waitForSelector('#fnWear');
      t.eq(await p.evaluate(() => { const b = document.querySelector('#modalBox'); return [b.querySelector('h2').textContent, [...b.querySelectorAll('.fn-item b')].map(x => x.textContent).sort().join(), b.querySelector('.fn-next').textContent, b.scrollHeight <= b.clientHeight + 1]; }),
        ['2 nieuwe stukken voor je poppetje!', 'Gouden pak,Gouden vleugels', 'Het mooiste dat er nu is. Nieuwe levels brengen nog mooiers.', true], 'level 349 won: both gold pieces in one pop-up, and the promise of more');
    },
  },
];

function Figure_decode(code) { return require('../www/js/features/figure/figure.js').decodeFig(code)?.hat; }
