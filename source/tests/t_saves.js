/* Saved games load the same: progress saved by 1.72 (fixtures/saves/*.json, made once by tools/make_save_fixtures.js
   on the unchanged code) must give the same home screen, level and half-played board after every later change. */
'use strict';
const fs = require('fs');
const S = require('./saves_common');
const names = fs.readdirSync(S.DIR).filter(f => /\.json$/.test(f)).map(f => f.replace(/\.json$/, '')).sort();

module.exports = names.map(name => ({
  name: `saves: ${name} loads to the same home screen${name.startsWith('cur-') ? ' and board' : ''}`,
  async run(t, lib) {
    const fx = S.read(name);
    const p = await S.openWithSave(t, lib, fx);
    const h = await S.home(p);
    // grandma's saves (her own levels, track 'care'): since 2026-12-15 those levels are her sunny route, the big
    // Spelen button, at the same level and with the same half-played board (saved as 'Z<level>'); her steep route starts at 1
    const sunny = name.includes('grandma') || (fx.cur && fx.cur.tr === 'care');
    t.eq(h.home, sunny ? `🌻 ${fx.expect.home}` : fx.expect.home, 'home label');
    t.eq(sunny ? [h.sun, h.level] : h.level, sunny ? [fx.expect.level, 1] : fx.expect.level, 'level');
    if (fx.cur) {
      const key = sunny ? fx.cur.key.replace(/^L/, 'Z') : fx.cur.key;
      await S.resume(p, lib, key);
      if (sunny) {
        // after 2.02.2: sunny piles follow the size rule (t_sun_size.js), so a half-played sunny board saved before it starts
        // the level again (its faces would land on another pile); the level and route stay
        t.eq(await p.evaluate(() => [G.key, G.mv, G.alive.every(a => a), G.tray.length]), [key, 0, true, 0], 'an old half-played sunny board starts again');
        await p.evaluate(() => { G.mv = 2; saveCur(); });
        await S.resume(p, lib, key);
        t.eq(await p.evaluate(() => G.mv), 2, 'a sunny board saved now resumes');
      } else {
        const want = fx.expect.board;
        // a level whose buried clock moved (tools/sim/clock_ladder.js, 2026-12-18: L120 of cur-designed) starts again on the
        // same board with the clock on its new tile; the saved progress above is untouched
        const moved = /^L\d+$/.test(key) && await p.evaluate(([k, hv]) => Hard.applies(+k.slice(1)) && Hard.designVersion(+k.slice(1)) === 14 && hv !== 14, [key, fx.cur.hv]);
        if (moved) {
          const b = await S.board(p), ck = await p.evaluate(() => [G.mv, G.o.clock.i, JSON.parse(localStorage.getItem(CUR)).hv]);
          t.eq([b.key, b.faces.slice().sort(), b.tray, b.alive.every(x => x === 1)], [want.key, want.faces.slice().sort(), [], true], 'the same board (pictures may have swapped places on the route to the clock), started again');
          t.eq([ck[0], ck[1] !== fx.cur.ck.i, ck[2]], [0, true, 14], 'no moves yet, the clock on another tile, saved under the new revision');
        } else t.eq(await S.board(p), want, 'half-played board');
      }
    }
    if (name === 'old-fields') {
      // the fields of 1.72 features stay in old saves and must not trip "erase progress"
      await p.evaluate(() => { openSettings(); document.querySelector('#mReset').click(); document.querySelector('#rsYes').click(); });
      await lib.sleep(600);
      t.eq(await p.evaluate(() => [__mj.S.level, Object.keys(__mj.S.stars).length]), [1, 0], 'progress wiped');
    }
    t.ok(p.errors.length === 0, 'no page error', p.errors);
  },
}));

module.exports.push({
  name: 'saves: the old care board opens on Sunny Route with missing dashboard settings',
  async run(t, lib) {
    const fx = S.read(names.find(name => name.startsWith('cur-') && name.includes('grandma')));
    fx.v1.name = 'Tester';
    fx.v1.pid = 'test-uncached-care';
    delete fx.v1.cfg;
    const p = await S.openWithSave(t, lib, fx);
    const key = fx.cur.key.replace(/^L/, 'Z');
    t.eq(await p.evaluate(() => [S.level, sunLevel(), loadCur()?.key]), [1, fx.expect.level, key], 'the saved care board identifies its route');
  },
});
