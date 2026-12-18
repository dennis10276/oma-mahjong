/* 2.02 part B: effects for every tile theme (THEME_FX) and the small things on the level and the win screen. */
'use strict';
const BASE = { name: 'Lotte', pid: 'test-bfx', level: 12, sunSeen: true, econV: 2 };

// spy on the pair shower, the flyer and the win sound
const spy = p => p.evaluate(() => {
  window.__fx = { emoji: [], fly: [], win: [] };
  const em = FX.emoji; FX.emoji = (x, y, list, n) => { __fx.emoji.push([list.join(''), n]); return em(x, y, list, n); };
  const fl = window.flyBy; window.flyBy = e => { __fx.fly.push(e); return fl(e); };
  const w = Sound.win; Sound.win = step => { __fx.win.push(step | 0); return w(step); };
});

module.exports = [
  {
    name: 'B fx: THEME_FX has every tile theme, sunflower exactly as before',
    async run(t) {
      const p = await t.phone({ state: BASE });
      const r = await p.evaluate(() => ({ ids: SHOP_CATALOG.tiles.map(x => x.id).filter(id => !THEME_FX[id]), sun: THEME_FX.sunflower,
        fb: themeFx('nope') === THEME_FX.classic, counts: Object.values(THEME_FX).every(f => f.pair.length === 3 && f.star.length === 2 && f.big),
        flyers: Object.entries(THEME_FX).filter(([, f]) => f.fly).map(([id]) => id) }));
      t.eq(r.ids, [], 'every tile theme in the shop has its effects');
      t.eq(r.sun, { pair: ['🌻', '🌼', '✨'], big: '🐝', fly: '🐝', star: ['🌻', '✨'] }, 'sunflower unchanged');
      t.ok(r.fb && r.counts, 'unknown falls back to classic; every theme the same shape');
      t.eq(r.flyers, ['sunflower'], 'only the sunflower bee flies across the board (owner 2026-12-18: the Hollands bike looked like a loose tile)');
    },
  },
  {
    name: 'B fx: a big combo showers the theme\'s own emoji; only the sunflower bee flies across',
    async run(t, { startLevel, sleep }) {
      const p = await t.phone({ state: BASE });
      await startLevel(p, 12); await spy(p);
      const combo = theme => p.evaluate(theme => { S.theme = theme; __fx.emoji = []; __fx.fly = [];
        onMatch({ x: 120, y: 200 }, faceOf(0), false, { flow: 3, charged: false }); }, theme);
      await combo('classic'); await sleep(250);
      t.eq(await p.evaluate(() => [__fx.emoji[0], __fx.fly]), [['🎋🏮🐉✨', 8], []], 'classic: bamboo, lantern, the dragon in the shower; nothing flies');
      for (const [th, sh] of [['tiles_dutch', '🌷🧀🚲✨'], ['tiles_kitchen', '☕🥐🧁✨']]) {   // ("a flying bike" on level 124, 2026-12-18)
        await combo(th); await sleep(250);
        t.eq(await p.evaluate(() => [__fx.emoji[0], __fx.fly, document.querySelectorAll('.bee').length]), [[sh, 8], [], 0], th + ': its shower, no bike or cupcake flying over the board');
      }
      await combo('sunflower'); await sleep(250);
      t.eq(await p.evaluate(() => [__fx.emoji[0], __fx.fly]), [['🌻🌼🐝✨', 8], ['🐝']], 'sunflower: as before, the bee');
      await p.evaluate(() => { S.theme = 'tiles_dutch'; __fx.emoji = []; onMatch({ x: 120, y: 200 }, faceOf(0), false, { flow: 1, charged: false }); });
      await sleep(250);
      t.eq(await p.evaluate(() => __fx.emoji[0]), ['🌷🧀✨', 5], 'a plain pair: five of the theme\'s shower');
      t.eq(await p.evaluate(() => document.body.classList.contains('sunny')), true, 'body.sunny still follows the equipped sunflower only');
    },
  },
  {
    name: 'B fx: win stars puff the theme, the sound rises with wins in a row, the chip shows from 2 in a row',
    async run(t, { startLevel, solve, sleep }) {
      const p = await t.phone({ state: { ...BASE, winStreak: 2, stars: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i + 1, 3])) } });
      await startLevel(p, 12);
      t.ok(await p.evaluate(() => /2 op rij/.test(document.querySelector('#gameTitle .rows-chip')?.textContent || '')), 'the chip "✨ 2 op rij"');
      await spy(p); await p.evaluate(() => { S.theme = 'animals'; });
      await solve(p, 3500);
      const r = await p.evaluate(() => ({ stars: __fx.emoji.filter(e => e[0] === '🐾✨').length, win: __fx.win, time: !!document.querySelector('.win-time') }));
      t.ok(r.stars >= 1, 'animals: paw puffs on the stars', r);
      t.eq(r.win, [2], 'third first-try win in a row: the sound two steps up');
      t.eq(r.time, false, 'a first win shows no time');
      await startLevel(p, 5);
      t.eq(await p.evaluate(() => document.querySelectorAll('.rows-chip').length), 0, 'no chip on a level won before');
    },
  },
  {
    name: 'B fx: the time shows only for a personal best on a replayed level',
    async run(t, { startLevel, solve }) {
      const p = await t.phone({ state: { ...BASE, level: 13, stars: { 12: 2 }, bestT: { L12: 9999 } } });
      await startLevel(p, 12); await solve(p, 3500);
      t.ok(await p.evaluate(() => /persoonlijk record/.test(document.querySelector('.win-time')?.innerText || '')), 'faster than before: the time and "persoonlijk record"');
      t.ok(await p.evaluate(() => S.bestT.L12 < 9999), 'the new best time is stored');
    },
  },
  {
    name: 'B fx: passing a family member shows one heart line; the family box replaces the ranking link',
    async run(t, { FakeDB, startLevel, solve }) {
      const p = await t.phone({ state: { ...BASE, name: 'Oma', pid: 'oma' }, db: new FakeDB({ scores: {
        wies: { name: 'Wies', points: 1000, level: 12, stars: 33, wk: '2026-10-05', wkPts: 100 } } }) });
      await startLevel(p, 12); await solve(p, 3800);
      const r = await p.evaluate(() => ({ heart: document.querySelector('#wHeart')?.innerText, lines: document.querySelectorAll('#wHeart').length,
        link: !!document.querySelector('#wRanking'), go: !!document.querySelector('#wFamily .fam-title.go') }));
      t.ok(/Stuur Wies een hartje\?/.test(r.heart || '') && r.lines === 1, 'one line: Stuur Wies een hartje?', r);
      t.eq([r.link, r.go], [false, true], 'no ranking link under the family box; its title leads to the ranking');
    },
  },
  {
    name: 'B fx: praise sometimes carries the name (not in the first levels); the lucky tile has no hurry on the sunny route',
    async run(t, { startLevel, startSun, sleep }) {
      const p = await t.phone({ state: { ...BASE, sun: { level: 2, stars: { 1: 3 }, pts: {}, careAt: {} } } });
      await startLevel(p, 12);
      await p.evaluate(() => { Math.random = () => 0; cheer('Knap hoor!'); });
      await sleep(200);
      t.ok(await p.evaluate(() => /Knap hoor, Lotte!/.test(document.querySelector('#gameMsg').innerText)), 'Knap hoor, Lotte!');
      await startLevel(p, 2);
      await p.evaluate(() => { cheer('Super!'); });
      await sleep(200);
      t.ok(await p.evaluate(() => !/Lotte/.test(document.querySelector('#gameMsg').innerText)), 'not on level 2');
      t.eq(await p.evaluate(() => [luckyCalm(), /snel/i.test(tx('luckyCalm'))]), [false, false], 'steep: the usual lucky moment');
      await startSun(p, 2);
      t.eq(await p.evaluate(() => luckyCalm()), true, 'sunny route: no time limit');
    },
  },
];
