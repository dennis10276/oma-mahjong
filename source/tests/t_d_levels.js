'use strict';
/* 2.02 part D, smaller first levels (owner approved the 2.02 package on 2026-12-17): levels 1, 2 and 3 have 24, 36 and 48
   tiles (were 56, 58, 60), on the steep route and on the sunny route; level 4 and up are exactly as before. Points stay
   what they were (ptsScale makes up for the smaller pile), stars and coins are not tile-based. A game saved on the old,
   bigger board of level 1-3 starts again on the new one; stars already earned stay. */
const path = require('path');
const Layouts = require(path.join(__dirname, '..', 'www', 'layouts.js'));
// the size rule as it was before 2.02 (layouts.js targetFor up to 1.99/2.01)
const OLD = level => {
  if (level <= 10) return 56 + Math.round((level - 1) * 2 / 2) * 2;
  if (level <= 26) return 74 + Math.round((level - 10) / 2) * 2;
  if (level % 10 === 0) return 96;
  const r = Layouts.rng(level * 31 + 7);
  return 72 + Math.floor(r() * 12) * 2;
};
const solvable = spec => {
  const d = Layouts.makeDeal(spec), nb = Layouts.neighbors(spec.tiles);
  return !!Layouts.solve(spec.tiles, nb, d.faces, new Uint8Array(spec.tiles.length).fill(1), [], 200000);
};

module.exports = [
  {
    name: 'first levels: 24, 36 and 48 tiles on levels 1-3, level 4 and up unchanged',
    async run(t) {
      t.eq([1, 2, 3, 4].map(Layouts.targetFor), [24, 36, 48, 62], 'targetFor 1-4');
      const changed = []; for (let L = 4; L <= 600; L++) if (Layouts.targetFor(L) !== OLD(L)) changed.push(L);
      t.eq(changed, [], 'targetFor from level 4 on is exactly as before');
      t.eq([1, 2, 3, 4, 10].map(Layouts.layersFor), [2, 3, 3, 3, 3], 'layers as before: level 1 has 2');
      for (const [L, want] of [[1, 24], [2, 36], [3, 48]]) for (const a of [0.9, 1.2, 1.5, 1.6, 1.9, 2.2]) {
        for (const track of ['', 'care']) {
          const s = Layouts.forLevel(L, a, 1, track), n = s.tiles.length, top = Math.max(...s.tiles.map(x => x.z));
          t.ok(n % 2 === 0 && Math.abs(n - want) <= 4, `level ${L} ${track || 'steep'} @${a}: about ${want} tiles (the builder gets within 2-4, as on every level)`, n);
          t.ok(L > 1 || top === 1, `level 1 ${track || 'steep'} @${a}: two layers`, top);
          t.ok(solvable(s), `level ${L} ${track || 'steep'} @${a}: can be cleared`);
          // points as before: the pair points are scaled to the old pile
          t.ok(Math.abs(s.ptsScale * n - OLD(L)) < 0.001, `level ${L} ${track || 'steep'} @${a}: points scaled to the old ${OLD(L)} tiles`, s.ptsScale);
        }
      }
      // level 4: no point scale on the steep route (as before), the sunny route's own as before
      t.eq(Layouts.forLevel(4, 1.5).ptsScale, undefined, 'level 4 steep: no point scale');
      const c4 = Layouts.forLevel(4, 1.5, 1, 'care');
      t.ok(Math.abs(c4.ptsScale * c4.tiles.length - 62) < 0.001, 'level 4 sunny: scaled to 62 as before', c4.ptsScale);
      // the climb 1 -> 4 is even: each level a bit bigger
      const sizes = [1, 2, 3, 4].map(L => Layouts.forLevel(L, 1.6).tiles.length);
      t.ok(sizes.every((n, i) => !i || n - sizes[i - 1] >= 8), 'levels 1-4 grow step by step', sizes);
    },
  },
  {
    name: 'first levels: a game saved on the old big board of level 1 starts again on the new one; stars and points stay',
    async run(t, { startLevel, sleep }) {
      const p = await t.phone({ state: { level: 3, stars: { 1: 3, 2: 2 }, lvlPts: { 1: 900, 2: 700 } } });
      await startLevel(p, 1);
      const fresh = await p.evaluate(() => __mj.G.tiles.length);
      t.ok(Math.abs(fresh - 24) <= 2, 'level 1 has about 24 tiles', fresh);
      // a game saved by 2.01 on its 56-tile board of level 1 (same screen, a few tiles taken)
      await p.evaluate(() => {
        const i = G.tiles.findIndex((_, i) => G.alive[i] && canTake(i)); onTap(i);
      });
      await sleep(700);
      await p.evaluate(() => {
        show('home'); G = null;   // (nothing writes the level again on the way out)
        const c = JSON.parse(localStorage.getItem(CUR)), pad = (a, v) => a.concat(Array(56 - a.length).fill(v));
        Object.assign(c, { n: 56, faces: pad(c.faces, 4), alive: pad(c.alive, 1), down: pad(c.down || [], 0) });
        localStorage.setItem(CUR, JSON.stringify(c));
      });
      await p.reload(); await p.waitForFunction(() => window.__mjReady === true);
      await startLevel(p, 1, false);
      const g = await p.evaluate(() => ({ n: __mj.G.tiles.length, alive: [...__mj.G.alive].filter(Boolean).length, tray: __mj.G.tray.length, stars: S.stars[1], pts: S.lvlPts[1] }));
      t.eq(g, { n: fresh, alive: fresh, tray: 0, stars: 3, pts: 900 }, 'a fresh new board; stars and points kept');
      // a game saved on the new board resumes as always
      await p.evaluate(() => { const i = G.tiles.findIndex((_, i) => G.alive[i] && canTake(i)); onTap(i); });
      await sleep(700);
      await p.evaluate(() => show('home'));
      await p.reload(); await p.waitForFunction(() => window.__mjReady === true);
      await startLevel(p, 1, false);
      t.eq(await p.evaluate(() => __mj.G.tiles.length - [...__mj.G.alive].filter(Boolean).length), 1, 'a game on the new board resumes');
    },
  },
];
