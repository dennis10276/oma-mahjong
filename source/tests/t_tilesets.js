/* Our own drawn tile sets (tilesets.js, Dennis 2026-12-06). */
'use strict';
module.exports = [
  {
    name: 'tile sets: 36 different faces per drawn set, each one a picture the phone can load',
    async run(t, { sleep }) {
      const p = await t.phone({ state: { name: 'Dennis', pid: 'test-tilesets', level: 30 } });
      const r = await p.evaluate(async () => {
        const out = {};
        for (const id of Object.keys(EMOJI_SET_FILES.sets)) await SetLoader.load(id);   // the 3D emoji sets come from their own files
        for (const id of ['tiles_winter', 'tiles_veluwe', 'tiles_treats', 'tiles_sea', 'tiles_travel', 'tiles_sport', 'tiles_music', 'tiles_home']) {
          const th = Tiles.THEMES[id], faces = th ? th.faces : [];
          const bad = [];
          for (let k = 0; k < faces.length; k++) {
            const doc = new DOMParser().parseFromString(faces[k], 'image/svg+xml');
            const ok = !doc.querySelector('parsererror') && await new Promise(res => { const im = new Image(); im.onload = () => res(im.naturalWidth > 0); im.onerror = () => res(false); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(faces[k]); });
            if (!ok) bad.push(k + 1);
          }
          out[id] = { n: faces.length, unique: new Set(faces).size, svg: !!(th && th.svg), bad };
        }
        return out;
      });
      for (const [id, x] of Object.entries(r)) t.eq([x.n, x.unique, x.svg, x.bad], [36, 36, true, []], id + ': 36 different faces that load as pictures');
    },
  },
  {
    name: 'tile sets: a bought drawn set shows on the board as pictures',
    async run(t, { click, sleep, startLevel }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Dennis', pid: 'test-tilesets2', level: 30, sunSeen: true, econV: 2, coins: 300 } });
      await click(p, '#btnShop'); await sleep(300);
      await click(p, '#shopTabs button[data-tab="bord"]'); await sleep(300);
      await click(p, '#shop .th[data-id="tiles_veluwe"] .price'); await sleep(200);
      await click(p, '#buyOk'); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.theme, __mj.S.coins]), ['tiles_veluwe', 50], 'bought for 250 and in use');
      await click(p, '#shop .back'); await sleep(300);
      await startLevel(p, 30); await sleep(800);
      const faces = await p.evaluate(() => __mj.G.tiles.filter(x => !x.el.classList.contains('back')).map(x => { const fi = x.el.querySelector('.fi'); return fi ? [fi.dataset.f, /^url\("(data:image\/svg\+xml|blob:)/.test(getComputedStyle(fi).backgroundImage)] : null; }));
      t.ok(faces.length > 10 && faces.every(f => f && /^tiles_veluwe_\d+$/.test(f[0]) && f[1]), 'every open tile is a drawn Veluwe picture', faces.slice(0, 3));
    },
  },
  {
    name: 'tile sets: the 3D emoji sets are not in the update; the shop shows their previews, an equipped set loads and redraws the board, and comes from the phone after that',
    async run(t, { click, sleep, startLevel }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Dennis', pid: 'test-lazy', level: 30, sunSeen: true, econV: 2, coins: 300 } });
      t.ok(await p.evaluate(() => !Tiles.THEMES.tiles_sea && typeof EmojiSets === 'undefined'), 'no emoji set pictures at start');
      await click(p, '#btnShop'); await sleep(300); await click(p, '#shopTabs button[data-tab="bord"]'); await sleep(800);
      t.ok(await p.evaluate(() => [...document.querySelectorAll('#shop .th[data-id="tiles_sea"] .pv .mini')].every(m => m.querySelector('svg'))), 'the shop card shows the 3 preview pictures');
      t.ok(await p.evaluate(() => !Tiles.THEMES.tiles_sea), 'previews only: the set itself is not loaded by the shop');
      await click(p, '#shop .th[data-id="tiles_sea"] .price'); await sleep(200); await click(p, '#buyOk'); await sleep(800);
      t.ok(await p.evaluate(() => !!Tiles.THEMES.tiles_sea && __mj.S.theme === 'tiles_sea'), 'bought and equipped: the set is loaded');
      await click(p, '#shop .back'); await sleep(300);
      await startLevel(p, 30); await sleep(800);
      t.ok(await p.evaluate(() => __mj.G.tiles.some(x => (x.el.querySelector('.fi') || {}).dataset?.f?.startsWith('tiles_sea_'))), 'the board uses the sea pictures');
      // a restart without the internet: the set comes from the phone (IndexedDB)
      await p.route('**/sets/**', r => r.abort());
      await p.reload(); await sleep(1500);
      t.ok(await p.evaluate(() => !!Tiles.THEMES.tiles_sea), 'after a restart, offline, the set is there again from the phone');
    },
  },
  {
    name: 'tile sets: a set that arrives during a level redraws the board in place',
    async run(t, { sleep, startLevel }) {
      const p = await t.phone({ size: [392, 785], state: { name: 'Dennis', pid: 'test-lazy2', level: 30, sunSeen: true, econV: 2, theme: 'tiles_home', owned: { tiles: ['classic', 'tiles_home'] } } });
      await p.evaluate(() => new Promise(res => { const q = indexedDB.deleteDatabase('omamj-sets'); q.onsuccess = q.onerror = q.onblocked = () => res(); }));
      await p.route('**/sets/home-*', async r => { await new Promise(res => setTimeout(res, 2500)); r.continue(); });
      await p.reload(); await sleep(200);
      await startLevel(p, 30); await sleep(300);
      const before = await p.evaluate(() => (__mj.G.tiles.find(x => x.el.querySelector('.fi')).el.querySelector('.fi').dataset.f));
      await sleep(3500);
      const after = await p.evaluate(() => (__mj.G.tiles.find(x => x.el.querySelector('.fi')).el.querySelector('.fi').dataset.f));
      t.ok(!/^tiles_home_/.test(before) && /^tiles_home_/.test(after), 'classic while loading, then the Hobby pictures', [before, after]);
    },
  },
];
