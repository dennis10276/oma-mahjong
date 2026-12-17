/* The test player and the harder levels (www/hard.js), and the alarm clock in the game. */
'use strict';
const path = require('path'), fs=require('fs'), vm=require('vm');
global.HARD_LEVELS=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../www/levels-hard.js'),'utf8')+';HARD_LEVELS');
const Hard = require(path.join(__dirname, '..', 'www', 'hard.js'));
const L = require(path.join(__dirname, '..', 'www', 'layouts.js'));
const asGame = d => {
  const tiles = d.tiles.map(([x, y, z]) => ({ x, y, z })), nb = L.neighbors(tiles), n = tiles.length;
  const ob = d.obst, rules = ob && (Object.keys(ob.ice || {}).length || (ob.keys || []).length) ? { iceNb: L.iceNeighbors(tiles), ice: ob.ice || {}, locks: (ob.keys || []).length ? new Set(ob.locks) : null, keys: ob.keys || [] } : null;
  return { tiles, nb, n, rules };
};
const STARS = Object.fromEntries(Array.from({ length: 99 }, (_, i) => [i + 1, 2]));
const SEEN = { gold: 1, gift: 1, joker: 1, joker2: 1, ice: 1, lock: 1, clock: 1, clockMoves: 1 };

module.exports = [
  {
    name: 'hard: designed levels are the same every time, can be finished, fair, near their target; face-down only where it hurts; the clock from 80',
    cpu: true,
    async run(t) {
      const a = Hard.makeNow(83, 1.6), b = Hard.makeNow(83, 1.6);
      t.eq(a.faces, b.faces, 'the same level and screen give the same design (every phone)');
      for (const lv of [72, 77, 83, 91]) {
        const d = Hard.get(lv), g = asGame(d), all = new Uint8Array(g.n).fill(1);
        t.ok(L.solve(g.tiles, g.nb, d.faces, all, [], 200000, g.rules), `level ${lv}: can be finished with ice and locks`);
        const expected=lv>=80?Hard.target(lv,'strong'):lv<75?0.69:0.55-0.2*(lv-75)/75;
        t.ok(Math.abs((lv>=80?d.info.strong:d.info.rate) - expected) <= (lv>=80?0.1:0.2), `level ${lv}: the calibrated test player wins about the target share`, d.info);
        if (lv >= 75) {
          t.ok(d.info.strong >= d.info.rate - 0.1, `level ${lv}: playing better helps (strong ${d.info.strong}, sensible ${d.info.rate})`);
          const free0 = d.down.filter(i => L.isFree(i, all, g.nb));
          t.eq(free0, [], `level ${lv}: no face-down tile that is free at the start (it could just be turned over)`);
          t.ok(d.down.length <= Math.round(g.n * 0.4), `level ${lv}: not more face-down tiles than before`, d.down.length);
        }
        if (lv >= 80) {
          t.ok(d.clock && d.clock.n > 0, `level ${lv}: an alarm clock`, d.clock);
          const bad = new Set([...d.down, ...(d.gold || []), ...Object.keys((d.obst && d.obst.ice) || {}).map(Number), ...((d.obst && d.obst.locks) || []), ...((d.obst && d.obst.keys) || [])]);
          t.ok(d.clock && !bad.has(d.clock.i), `level ${lv}: the clock is not on a face-down, iced, locked or gold tile`);
        } else t.eq(d.clock, null, `level ${lv}: no clock yet`);
      }
    },
  },
  {
    name: 'hard: the test player knows only what a person can see, and is fitted to real players (strong ~ the strong real player, average ~ the middle real player)',
    cpu: true,
    async run(t) {
      const cal = require(path.join(__dirname, '..', 'tools', 'sim', 'calibration.json'));
      t.ok(cal.owner.realWin > 0.8 && cal.doubt.realWin < 0.5, 'the real players in the fit', { owner: cal.owner.realWin, doubt: cal.doubt.realWin });
      t.ok(Hard.REF.strong.temp < Hard.REF.sensible.temp && Hard.REF.sensible.temp < Hard.REF.average.temp, 'three test players, from strong to average');
      // what it cannot see does not steer it: swapping the pictures of two covered face-down tiles
      // does not change its first moves
      const d = Hard.makeNow(77, 1.6), g = asGame(d), all = new Uint8Array(g.n).fill(1);
      const down = new Uint8Array(g.n); d.down.forEach(i => down[i] = 1);
      const hidden = d.down.filter(i => g.nb.above[i].length >= 2 && g.tiles[i].z === 0 && d.faces[i] < 100);
      const [x, y] = [hidden[0], hidden.find(j => d.faces[j] !== d.faces[hidden[0]])];
      const sw = d.faces.slice(); [sw[x], sw[y]] = [sw[y], sw[x]];
      const run = faces => { const tr = []; Hard.play({ tiles: g.tiles, nb: g.nb, faces, down, rules: g.rules }, Hard.P, 7, tr); return tr.slice(0, 2).map(e => e.pick.join('+')); };
      t.eq(run(sw), run(d.faces), 'it cannot look under face-down tiles');
    },
  },
  {
    name: 'hard: the alarm clock counts down with every tile taken, ends the level at 0, and is safe once its tile is gone',
    async run(t, { startLevel, sleep, modal }) {
      const p = await t.phone({ state: { name: 'Daan', pid: 'test-daan', level: 90, stars: STARS, seenSp: SEEN } });
      await startLevel(p, 82);
      const st = await p.evaluate(() => ({ made: !!__mj.G.o.spec.made, clock: __mj.G.clock, badge: (document.querySelector('#clockBadge') || {}).textContent }));
      t.ok(st.made && st.clock && st.badge === '⏰' + st.clock.n + 'zetten', 'designed level with a clock badge showing the moves', st);
      // the timer stays whole wherever the clock lies: put the clock on every tile in turn (top row, right edge, ...)
      const cut = await p.evaluate(() => {
        const G = __mj.G, keep = G.clock.i, w = document.querySelector('#boardWrap').getBoundingClientRect(), bad = [];
        for (let i = 0; i < G.tiles.length; i++) {
          if (!G.tiles[i].r || !G.tiles[i].el) continue;
          G.clock.i = i; clockBadge();
          const b = document.querySelector('#clockBadge').getBoundingClientRect();
          if (b.top < w.top - 0.5 || b.left < w.left - 0.5 || b.right > w.right + 0.5 || b.bottom > w.bottom + 0.5) bad.push(i);
        }
        G.clock.i = keep; clockBadge();
        return bad;
      });
      t.eq(cut, [], 'the clock timer is never cut off by the edge of the board');
      // take a pair that is not the clock: the number goes down by 2
      const pair = await p.evaluate(() => { const G = __mj.G, Lx = __mj.Layouts; const fr = G.tiles.map((t, i) => i).filter(i => i !== G.clock.i && G.alive[i] && !G.down[i] && canTake(i)); for (const a of fr) for (const b of fr) if (a < b && G.tiles[a].face === G.tiles[b].face) return [a, b]; return null; });
      if (t.ok(pair, 'a free pair')) {
        await p.evaluate(([a, b]) => { __mj.onTap(a); __mj.onTap(b); }, pair); await sleep(900);
        t.eq(await p.evaluate(() => [__mj.G.mv, document.querySelector('#clockBadge').textContent]), [2, '⏰' + (st.clock.n - 2) + 'zetten'], 'two moves used');
      }
      // run the clock out: one move left, take another tile
      await p.evaluate(() => { __mj.G.clock.n = __mj.G.mv + 1; });
      const one = await p.evaluate(() => { const G = __mj.G; return G.tiles.map((t, i) => i).find(i => i !== G.clock.i && G.alive[i] && !G.down[i] && canTake(i)); });
      await p.evaluate(i => __mj.onTap(i), one); await sleep(1500);
      const m = await modal(p);
      t.ok(m && /wekker ging af/i.test(m.text) && m.buttons.includes('sRetry'), 'the level is over, with a try again', m);
      const ends = Object.values(p.db.get('plays/test-daan') || {}).filter(e => e.k === 'end');
      t.ok(ends.some(e => e.ck === 1 && e.r === 'stuck'), 'logged as lost by the clock');
      // a new try: the clock starts again; taking the clock tile makes it safe
      await p.evaluate(() => document.querySelector('#sRetry').click()); await sleep(900);
      t.eq(await p.evaluate(() => [__mj.G.mv, __mj.G.clock.n === __mj.G.o.clock.n]), [0, true], 'a new try starts the count again');
      await p.evaluate(() => { const G = __mj.G; for (const j of G.nb.above[G.clock.i]) G.alive[j] = 0; G.down[G.clock.i] = 0; updateBlocked(); });
      const freeClock = await p.evaluate(() => canTake(__mj.G.clock.i));
      if (freeClock) {
        await p.evaluate(() => __mj.onTap(__mj.G.clock.i)); await sleep(900);
        t.eq(await p.evaluate(() => [clockOn(), !!document.querySelector('#clockBadge')]), [false, false], 'clock tile taken: no more clock');
      }
      t.eq(p.errors, [], 'no errors');
    },
  },
  {
    name: 'hard: the designed levels come ready-made: the same on every phone, started at once (also past the last one); grandma keeps her own levels',
    async run(t, { startLevel, sleep }) {
      const look = async (size, lv) => {
        const p = await t.phone({ state: { name: 'Daan', pid: 'test-daan', level: 300, stars: STARS, seenSp: SEEN }, size });
        const t0 = Date.now(); await p.evaluate(lv => { localStorage.removeItem('omamj.cur'); __mj.startLevel(lv); }, lv); const ms = Date.now() - t0;
        const r = await p.evaluate(() => ({ made: !!__mj.G.o.spec.made, faces: __mj.G.tiles.map(t => t.face).join(), tiles: __mj.G.tiles.map(t => t.x + ',' + t.y + ',' + t.z).join(' '), clock: __mj.G.clock }));
        return { p, ms, ...r };
      };
      for (const lv of [76, 150, 280]) {
        const a = await look([390, 820], lv), b = await look([360, 640], lv);
        t.ok(a.made && b.made, `level ${lv}: designed`);
        t.ok(a.faces === b.faces && a.tiles === b.tiles && JSON.stringify(a.clock) === JSON.stringify(b.clock), `level ${lv}: the same level on a big and a small phone`);
        t.ok(a.ms < 400 && b.ms < 400, `level ${lv}: starts at once`, [a.ms, b.ms]);
        await a.p.ctx.close(); await b.p.ctx.close();
      }
      const p = await t.phone({ state: { name: 'Daan', pid: 'test-daan', level: 90, stars: STARS, seenSp: SEEN } });
      await startLevel(p, 77);
      // a half-played designed level comes back the same
      await p.evaluate(() => { const G = __mj.G; const i = G.tiles.findIndex((t, i) => G.alive[i] && !G.down[i] && canTake(i)); __mj.onTap(i); saveCur(); });
      const before = await p.evaluate(() => ({ faces: __mj.G.tiles.map(t => t.face).join(), mv: __mj.G.mv }));
      await p.evaluate(() => __mj.startLevel(77)); await sleep(800);
      t.eq(await p.evaluate(() => ({ faces: __mj.G.tiles.map(t => t.face).join(), mv: __mj.G.mv })), before, 'resumed exactly');
      const g = await t.phone({ state: { name: 'OmaHanny', pid: 'test-oma', level: 85 } });
      await g.evaluate(() => { localStorage.removeItem('omamj.cur'); __mj.startSun(85); });   // her levels are the sunny route
      await g.waitForFunction(() => __mj.G && __mj.G.key === 'Z85', null, { timeout: 30000 }); await sleep(700);
      t.ok(await g.evaluate(() => !__mj.G.o.spec.made && !__mj.G.clock && __mj.G.o.track === 'care'), 'grandma: her own gentle level, no clock');
      t.eq([...p.errors, ...g.errors], [], 'no errors');
    },
  },
];
