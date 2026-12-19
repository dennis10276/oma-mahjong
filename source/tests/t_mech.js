/* 1.18: the joker fits every picture, no more gifts, ice from level 35, lock & key from level 45. */
'use strict';
const DAAN = { name: 'Daan', pid: 'test-daan' };
const findLevel = async (p, startLevel, from, to, test) => {
  for (let L = from; L <= to; L++) { await startLevel(p, L); if (await p.evaluate(test)) return L; }
  return null;
};
// play the level to the end with the solver that knows ice and locks; report what happened on the way
const playOut = page => page.evaluate(async () => {
  const G = __mj.G, seen = { refused: 0, melted: 0, unlocked: false, steps: 0 };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let s = 0; s < 400 && !G.done; s++) {
    // now and then: try a frozen or locked tile that is otherwise free: it must stay put
    const blocked = G.tiles.findIndex((t, i) => G.alive[i] && __mj.Layouts.isFree(i, G.alive, G.nb) && !__mj.canTake(i));
    if (blocked >= 0 && seen.refused < 3) { __mj.onTap(blocked); if (G.alive[blocked]) seen.refused++; else return { error: 'a frozen or locked tile was taken' }; }
    const path = __mj.solveNow(60000);
    if (!path || !path.length) return { error: 'no way forward', steps: s, seen };
    // a peek pair (3 waiting, the face-down tile first): the twin's tap takes both
    const m = path[0]; __mj.onTap(m);
    const pair = path[1] !== undefined && G.tiles[path[1]].face === G.tiles[m].face && G.tray.length >= 3;
    if (G.alive[m] && G.peek === m && !pair) __mj.onTap(m);
    seen.steps++;
    await wait(300);
  }
  if (G.ob) { seen.melted = Object.values(G.ob.left).filter(v => v === 0).length; seen.unlocked = G.ob.unlocked; }
  return seen;
});

module.exports = [
  {
    name: 'mechanics: gold pairs from level 20, jokers (a pair) from level 30 to 49',
    async run(t, { startLevel }) {
      const p = await t.phone({ state: { ...DAAN, level: 60 } });
      const look = () => p.evaluate(() => { const G = __mj.G; return { jokers: G.tiles.filter(t => t.face === 101).length, gold: G.gold.size }; });
      let withJoker = 0;
      for (const L of [18, 19]) { await startLevel(p, L); t.eq(await look(), { jokers: 0, gold: 0 }, `level ${L}: nothing special yet`); }
      for (const L of [22, 26]) { await startLevel(p, L); t.eq(await look(), { jokers: 0, gold: 2 }, `level ${L}: a gold pair, no joker`); }
      for (let L = 30; L <= 37; L++) {
        await startLevel(p, L); const r = await look();
        t.ok(r.gold === 2 && (r.jokers === 0 || r.jokers === 2), `level ${L}: a gold pair, jokers come in pairs`, r);
        withJoker += r.jokers > 0;
      }
      t.ok(withJoker >= 2, 'jokers in several levels', withJoker);
      // from level 50: no jokers any more (grandma too: her keep-jokers switch is gone)
      for (let L = 50; L <= 57; L++) { await startLevel(p, L); t.eq((await look()).jokers, 0, `level ${L}: no jokers`); }
      const g = await t.phone({ state: { name: 'OmaHanny', pid: 'test-oma', level: 70 } });
      let omaJoker = 0;
      for (let L = 50; L <= 57; L++) { await startLevel(g, L); omaJoker += await g.evaluate(() => __mj.G.tiles.some(t => t.face === 101)); }
      t.eq(omaJoker, 0, 'grandma mode: no jokers after level 50 either');
    },
  },
  {
    name: 'joker: takes a tile out of the tray together with its twin; with an empty tray it waits',
    async run(t, { startLevel, sleep }) {
      const p = await t.phone({ state: { ...DAAN, level: 40 } });
      // make a free tile a joker by swapping pictures with a joker tile (counts stay the same)
      const setup = () => p.evaluate(() => {
        const G = __mj.G, L = __mj.Layouts, free = i => G.alive[i] && !G.down[i] && __mj.canTake(i);
        const jokers = G.tiles.map((t, i) => i).filter(i => G.tiles[i].face === 101);
        if (!jokers.length) return null;
        let j = jokers.find(free);
        if (j === undefined) {
          const u = G.tiles.findIndex((t, i) => free(i) && t.face < 100 && !jokers.includes(i));
          const f = G.tiles[u].face; G.tiles[u].face = 101; G.tiles[jokers[0]].face = f;
          for (const i of [u, jokers[0]]) G.tiles[i].el.querySelector('.face').innerHTML = Tiles.faceHTML(__mj.S.theme, G.tiles[i].face);
          j = u;
        }
        return j;
      });
      const L = await findLevel(p, startLevel, 30, 60, () => __mj.G.tiles.some(t => t.face === 101));
      if (!t.ok(L, 'a level with jokers')) return;
      let j = await setup();
      // put a tile in the tray whose twin is not free
      const x = await p.evaluate(j => { const G = __mj.G, c = i => G.alive[i] && !G.down[i] && __mj.canTake(i); const x = G.tiles.findIndex((t, i) => i !== j && c(i) && t.face < 100 && !G.tiles.some((u, k) => k !== i && c(k) && u.face === t.face)); __mj.onTap(x); return x; }, j);
      await sleep(400);
      const before = await p.evaluate(x => ({ tray: __mj.G.tray.length, twins: __mj.G.tiles.filter((t, k) => k !== x && __mj.G.alive[k] && t.face === __mj.G.tiles[x].face).length }), x);
      t.eq(before.tray, 1, 'one tile waiting');
      await p.evaluate(j => __mj.onTap(j), j); await sleep(700);
      const after = await p.evaluate(([x, j]) => ({ tray: __mj.G.tray.length, j: __mj.G.alive[j], twins: __mj.G.tiles.filter((t, k) => k !== x && __mj.G.alive[k] && t.face === __mj.G.tiles[x].face).length }), [x, j]);
      t.eq(after, { tray: 0, j: 0, twins: before.twins - 1 }, 'joker, the tray tile and its twin are gone');
      // the other joker with an empty tray: waits, then takes the next tile and its twin
      j = await setup();
      if (j !== null) {
        await p.evaluate(j => __mj.onTap(j), j); await sleep(400);
        t.eq(await p.evaluate(() => __mj.G.tray.map(t => __mj.G.tiles[t].face)), [101], 'joker waits in the tray');
        const y = await p.evaluate(() => { const G = __mj.G; const y = G.tiles.findIndex((t, i) => G.alive[i] && !G.down[i] && __mj.canTake(i) && t.face < 100); const f = G.tiles[y].face; const n0 = G.tiles.filter((t, k) => G.alive[k] && t.face === f).length; __mj.onTap(y); return { y, f, n0 }; });
        await sleep(700);
        const n1 = await p.evaluate(f => __mj.G.tiles.filter((t, k) => __mj.G.alive[k] && t.face === f).length, y.f);
        t.eq([await p.evaluate(() => __mj.G.tray.length), y.n0 - n1], [0, 2], 'next tile and its twin taken with the joker');
      }
      t.ok(await p.evaluate(() => __mj.S.stats.jokers >= 1), 'counted');
    },
  },
  {
    name: 'ice (level 35+): frozen tiles stay put until tiles around them are gone; level can be won',
    async run(t, { startLevel, sleep, modal }) {
      const p = await t.phone({ state: { ...DAAN, level: 40 } });
      const L = await findLevel(p, startLevel, 35, 44, () => !!(__mj.G.ob && Object.keys(__mj.G.ob.need).length));
      if (!t.ok(L, 'a level with ice')) return;
      t.ok(await p.evaluate(() => document.querySelectorAll('#board .ob[data-k^="ice"]').length >= 2), 'ice drawn on the tiles');
      const r = await playOut(p);
      t.ok(!r.error, 'played to the end', r);
      t.ok(r.melted >= 2, 'the ice melted on the way', r);
      await sleep(3500);
      t.ok((await modal(p) || {}).buttons.includes('wNext'), 'won');
    },
  },
  {
    name: 'lock & key (level 45+): locked tiles open after the key pair; level can be won',
    async run(t, { startLevel, sleep, modal }) {
      const p = await t.phone({ state: { ...DAAN, level: 50 } });
      const L = await findLevel(p, startLevel, 45, 52, () => !!(__mj.G.ob && __mj.G.ob.keys.length));
      if (!t.ok(L, 'a level with lock and key')) return;
      t.ok(await p.evaluate(() => document.querySelectorAll('#board .ob[data-k="lock"]').length >= 2 && document.querySelectorAll('#board .ob[data-k="key"]').length === 2), 'locks and keys drawn');
      // keys keep the same picture
      t.ok(await p.evaluate(() => { const [a, b] = __mj.G.ob.keys; return __mj.G.tiles[a].face === __mj.G.tiles[b].face; }), 'the two keys are a pair');
      // a tap on a locked tile, free or still covered, shows the keys; tiles lying on a key turn see-through
      const shown = await p.evaluate(() => {
        const G = __mj.G, locks = [...G.ob.locks].filter(i => G.alive[i]);
        const lock = locks.find(i => !__mj.Layouts.isFree(i, G.alive, G.nb)) ?? locks[0] ?? -1;   // a covered one if there is one
        const over = new Set(), todo = G.ob.keys.filter(k => G.alive[k]);
        while (todo.length) for (const j of G.nb.above[todo.pop()]) if (G.alive[j] && !over.has(j)) { over.add(j); todo.push(j); }
        __mj.onTap(lock);
        return { lock, keys: G.ob.keys.filter(k => G.alive[k]).map(k => G.tiles[k].el.classList.contains('obhint')),
          over: [...over].map(j => G.tiles[j].el.classList.contains('xray')) };
      });
      t.ok(shown.lock >= 0 && shown.keys.length && shown.keys.every(Boolean), 'a tap on a locked tile wiggles the keys', shown);
      t.ok(shown.over.every(Boolean), 'tiles on top of a key turn see-through', shown);
      const r = await playOut(p);
      t.ok(!r.error && r.unlocked, 'played to the end, locks opened', r);
      await sleep(3500);
      t.ok((await modal(p) || {}).buttons.includes('wNext'), 'won');
    },
  },
  {
    name: 'mechanics: below level 35 nothing new; first time ice shows up it is explained',
    async run(t, { startLevel, sleep, modal }) {
      const p = await t.phone({ state: { ...DAAN, level: 40 } });
      for (const L of [20, 30, 34]) { await startLevel(p, L); t.eq(await p.evaluate(() => __mj.G.ob), null, `level ${L}: no ice or locks`); }
      const q = await t.phone({ state: { ...DAAN, level: 40, seenSp: { gold: 1, joker2: 1 } } });
      await q.evaluate(() => { localStorage.removeItem('omamj.cur'); __mj.startLevel(35); }); await sleep(1800);
      const m = await q.evaluate(() => $('#introPanel h2') && $('#introPanel h2').textContent);   // (the intro film's pop-up, js/intro.js)
      t.ok(/Bevroren/.test(m || ''), 'ice explained', m);
    },
  },
  {
    // (the owner, 2026-12-19: "the sun", all ice melting by itself when nothing can be taken, goes out of the game)
    name: 'mechanics: only frozen tiles free: the try ends and says why, the ice does not melt by itself',
    async run(t, { startLevel, sleep, modal }) {
      const freeze = keep => {
        const G = __mj.G;
        G.ob = G.ob || { need: {}, left: {}, locks: new Set(), keys: [], unlocked: true }; G.inb = G.inb || __mj.Layouts.iceNeighbors(G.tiles);
        let kept = 0;   // freeze every tile that is free right now, but for the first `keep`
        G.tiles.forEach((x, i) => { if (__mj.Layouts.isFree(i, G.alive, G.nb) && kept++ >= keep) { G.ob.need[i] = 9; G.ob.left[i] = 9; } });
        obStuck();
        return { take: G.tiles.some((x, i) => __mj.canTake(i)), ice: Object.values(G.ob.left).filter(n => n > 0).length > 0, over: !!G.overShown, tray: G.tray.length };
      };
      const p = await t.phone({ state: { ...DAAN, level: 40 } });
      await startLevel(p, 36);
      t.eq(await p.evaluate(freeze, 1), { take: true, ice: true, over: false, tray: 0 }, 'one tile can still be taken: the try goes on');
      t.eq(await p.evaluate(freeze, 0), { take: false, ice: true, over: true, tray: 0 }, 'nothing can be taken: the ice stays and the try is over');
      await sleep(900);
      const why = await p.evaluate(() => $('.loss-pop .loss-why') && $('.loss-pop .loss-why').textContent);
      t.ok(/ijs/.test(why || '') && !/vakjes|slot/.test(why || ''), 'the loss pop-up says it was the ice, not a full tray or a lock', why);
      t.ok((await modal(p)).buttons.includes('sRetry'), 'with Nog een keer');
      // a family challenge ends the same way, with its own words
      const q = await t.phone({ state: { ...DAAN, level: 40 } });
      await startLevel(q, 36);
      await q.evaluate(() => { __mj.G.mode = 'chal'; });
      await q.evaluate(freeze, 0); await sleep(300);
      const m = await modal(q);
      t.ok(/geen steen meer te pakken/i.test(m.text || '') && m.buttons.includes('clAgain'), 'challenge: its own pop-up', m.text);
    },
  },
  {
    name: 'joker: as the very last tile it finishes the level with a bonus',
    async run(t, { startLevel, sleep, modal }) {
      const p = await t.phone({ state: { ...DAAN, level: 40 } });
      const L = await findLevel(p, startLevel, 30, 60, () => __mj.G.tiles.some(t => t.face === 101));
      if (!t.ok(L, 'a level with jokers')) return;
      // clear the board down to a single joker
      const j = await p.evaluate(() => { const G = __mj.G; const j = G.tiles.findIndex(t => t.face === 101); G.tiles.forEach((t, k) => { if (k !== j) { G.alive[k] = 0; t.el.classList.add('hidden'); } }); G.down[j] = 0; G.tiles[j].el.classList.remove('back'); if (G.ob) G.ob.left = {}; G.tray = []; return j; });
      const s0 = await p.evaluate(() => __mj.G.score);
      await p.evaluate(j => __mj.onTap(j), j);
      let m = null;   // wait for the win screen (longer when the computer is busy with other tests)
      for (let k = 0; k < 30 && !(m && m.buttons.includes('wNext')); k++) { await sleep(400); m = await modal(p); }
      t.eq(await p.evaluate(() => __mj.G.done), true, 'level finished');
      t.ok((await p.evaluate(() => __mj.S.lvlPts[__mj.G.level])) >= s0 + 200, 'bonus points');
      t.ok(m && m.buttons.includes('wNext'), 'win screen', m);
    },
  },
];
