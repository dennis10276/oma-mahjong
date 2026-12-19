'use strict';
/* Where the clock's number sits (owner, 2026-12-19, level 220: "Hij leek begraven onder pile 1 maar ... bleek die een slag
   daarboven te zitten", "Wekker logo on tile should be consistent top preferably but if not possible don't switch when it
   is"). Before, a covered clock's number sat on the clock tile's lower edge, over the tile below it, and jumped above the
   tile once the last tile on it was taken. Now Layouts.clockSpot picks one spot from the board as dealt and the number
   stays there for the whole level: above the top corner that shows, or inside the tile's lower part when no top quarter
   shows. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const H = require('../www/hard'), L = require('../www/layouts');
const load = () => vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../www/levels-hard.js'), 'utf8') + ';HARD_LEVELS');

// the number's place, measured from the clock tile's top left corner, in tile widths/heights
const spotNow = p => p.evaluate(() => {
  const ck = document.querySelector('#clockBadge').getBoundingClientRect(), r = __mj.G.tiles[__mj.G.clock.i].el.getBoundingClientRect();
  return { dx: +((ck.left - r.left) / r.width).toFixed(2), dy: +((ck.top - r.top) / r.height).toFixed(2), bottom: +((ck.bottom - r.top) / r.height).toFixed(2) };
});

// the same place, give or take a pixel or two (the number's little hop and rounding); the old jump was a whole tile
const same = (a, b) => Math.abs(a.dx - b.dx) <= 0.04 && Math.abs(a.dy - b.dy) <= 0.04;

module.exports = [
  { name: 'clock spot: every clock level gets a top spot when a top quarter of the clock shows from the start', cpu: true, async run(t) {
    const T = load(), live = global.HARD_LEVELS;
    global.HARD_LEVELS = T;
    try {
      const bottom = [];
      for (let lv = T.from; lv < T.from + T.levels.length; lv++) {
        const d = H.unpack(lv, T.levels[lv - T.from]);
        if (!d.clock) continue;
        const tiles = d.tiles.map(([x, y, z]) => ({ x, y, z })), c = tiles[d.clock.i], s = L.clockSpot(tiles, d.clock.i);
        const shows = (qx, qy) => !tiles.some(u => u.z > c.z && qx >= u.x && qx < u.x + 2 && qy >= u.y && qy < u.y + 2);
        if (s === 'b') { bottom.push(lv); t.ok(!shows(c.x, c.y) && !shows(c.x + 1, c.y), 'bottom only when no top quarter shows: ' + lv); }
        else t.ok(s === 'tr' ? shows(c.x + 1, c.y) : shows(c.x, c.y) && !shows(c.x + 1, c.y), 'the top spot lies over a quarter that shows: ' + lv, s);
      }
      t.eq(L.clockSpot(H.unpack(220, T.levels[220 - T.from]).tiles.map(([x, y, z]) => ({ x, y, z })), H.unpack(220, T.levels[220 - T.from]).clock.i), 'tr', 'level 220: the number sits above the clock tile');
      t.ok(bottom.length <= 18, 'no more clocks with only their lower part showing than on 2026-12-19 (18)', bottom);
    } finally { global.HARD_LEVELS = live; }
  } },
  { name: 'clock spot: level 220 keeps the number above the clock tile while the tiles on it are taken (regression)', async run(t, { startLevel, sleep }) {
    const p = await t.phone({ size: [392, 800], state: { name: 'Daan', pid: 'test-clock-spot', level: 220, theme: 'sunflower', bg: 'sunfield', sunSeen: true } });
    await startLevel(p, 220);
    const on = await p.evaluate(() => onClock());
    t.eq(on.length, 2, 'level 220 starts with two tiles on the clock');
    const first = await spotNow(p);
    t.ok(first.bottom <= 0.2, 'the number sits at the top of the clock tile from the start, not on its lower edge', first);
    // take what lies on the clock the way a player does: the top tile, then turn the face-down one over and take it
    const top = await p.evaluate(() => onClock().find(i => free(i)));
    await p.evaluate(i => __mj.onTap(i), top); await sleep(700);
    { const now = await spotNow(p); t.ok(same(now, first), 'one tile taken: the number stays where it was', [first, now]); }
    const last = await p.evaluate(() => onClock()[0]);
    await p.evaluate(i => __mj.onTap(i), last); await sleep(500);
    if (await p.evaluate(i => __mj.G.alive[i], last)) { await p.evaluate(i => __mj.onTap(i), last); await sleep(700); }
    t.eq(await p.evaluate(() => onClock().length), 0, 'nothing lies on the clock any more');
    { const now = await spotNow(p); t.ok(same(now, first), 'clock free: the number did not jump to another place', [first, now]); }
  } },
  { name: 'clock spot: a clock whose top shows only on the left, or only its lower part, keeps its number in one place too', async run(t, { startLevel, sleep }) {
    const p = await t.phone({ size: [392, 800], state: { name: 'Daan', pid: 'test-clock-spot2', level: 349, theme: 'sunflower', bg: 'sunfield', sunSeen: true } });
    for (const [lv, want] of [[90, 'tl'], [98, 'b']]) {
      await startLevel(p, lv);
      const before = await spotNow(p);
      const spot = await p.evaluate(() => { const G = __mj.G, c = G.tiles[G.clock.i];
        G.tiles.forEach((u, j) => { if (u.z > c.z && Math.abs(u.x - c.x) < 2 && Math.abs(u.y - c.y) < 2) { G.alive[j] = 0; u.el.classList.add('hidden'); } });
        clockBadge(); return G.ckSpot.s; });
      await sleep(200);
      t.eq(spot, want, 'level ' + lv + ' spot');
      { const now = await spotNow(p); t.ok(same(now, before), 'level ' + lv + ': the number stays put when the clock comes free', [before, now]); }
      if (want === 'b') t.ok(before.dy > 0.4 && before.bottom <= 1, 'level ' + lv + ': the number lies inside the clock tile, not over the tile below', before);
    }
  } },
];
