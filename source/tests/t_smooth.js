'use strict';
/* 1.58: a level opens and plays without the phone redoing the whole pile (see renderBoard in
   board.js, boardFace in tiles.js, fly in fx.js), and the lessons move instead of redrawing. */
const seen = { gold: 1, joker2: 1, ice: 1, lock: 1, clock: 1, clockMoves: 1, trayPair: 1 };
module.exports = [
  { name: 'smooth: the pile is pictures in a few layer groups; glowing tiles rise above it; sparkles leave the canvas alone', async run(t, { startLevel, sleep }) {
    const p = await t.phone({ state: { name: 'Daan', level: 30, theme: 'classic', seenSp: seen } });
    await startLevel(p, 30);
    const b = await p.evaluate(() => {
      const board = $('#board'), tiles = [...board.querySelectorAll('.tile')];
      const zs = [...new Set(G.tiles.map(t => t.z))];
      return {
        svg: board.querySelectorAll('svg').length, groups: board.querySelectorAll(':scope > .lyr').length, layers: zs.length,
        inGroup: tiles.every(el => el.parentNode.classList.contains('lyr')),
        sameLayer: G.tiles.every(t => t.el.parentNode === board.children[zs.sort((a, b) => a - b).indexOf(t.z)]),
        pictures: [...board.querySelectorAll('.fi')].every(f => getComputedStyle(f).backgroundImage.startsWith('url("data:image/svg+xml')),
        nodes: board.querySelectorAll('*').length, n: G.tiles.length,
        placed: G.tiles.every(t => t.el.style.left === t.r.l + 'px' && t.el.style.top === t.r.t + 'px'),
      };
    });
    t.eq(b.svg, 0, 'no live SVG on the board');
    t.eq([b.groups, b.inGroup, b.sameLayer], [b.layers, true, true], 'one group per layer, each tile in its own layer');
    t.ok(b.pictures, 'every classic face is a shared picture');
    t.ok(b.nodes <= b.n * 4 + b.layers, 'a few elements per tile', b);
    t.ok(b.placed, 'tiles are put in place when they are made');
    // the corner numbers are part of the picture; the game always shows the picture without them (body.nonum,
    // owner 2026-11-26), so z below is the picture with them
    const pics = await p.evaluate(() => { const f = $('#board .fi'), a = getComputedStyle(f).backgroundImage; document.body.classList.remove('nonum'); const z = getComputedStyle(f).backgroundImage; document.body.classList.add('nonum'); return [a.length, z.length, a === z, f.dataset.f]; });
    t.ok(+pics[3] >= 31 || !pics[2], 'numbers off: another picture for faces with a number', pics);
    // a glowing tile leaves its group (above the whole pile) and goes back afterwards
    const g = await p.evaluate(() => {
      const i = G.tiles.findIndex((t, i) => G.alive[i] && t.z === 0 && free(i));
      const el = G.tiles[i].el, home = el.parentNode;
      glow(i, 'lucky', true); const up = el.parentNode === $('#board');
      glow(i, 'lucky', false); return [up, el.parentNode === home];
    });
    t.eq(g, [true, true], 'glowing tile lifted and put back');
    // a pair: sparkles are elements handed to the graphics chip; the canvas draws nothing
    await p.evaluate(() => { const path = __mj.solveNow(80000); for (const m of path.slice(0, 2)) __mj.onTap(m); });
    await sleep(500);
    const fx = await p.evaluate(() => ({ flying: document.querySelectorAll('#fxl .fxp').length, anims: [...document.querySelectorAll('#fxl .fxp')].every(e => e.getAnimations().length === 1) }));
    t.ok(fx.flying > 0 && fx.anims, 'sparkles fly on their own', fx);
    await sleep(1600);
    t.eq(await p.evaluate(() => document.querySelectorAll('#fxl .fxp').length), 0, 'and are cleaned up');
  }},

  { name: 'smooth: level 328 paints the match before starting its particle effects', async run(t, { startLevel }) {
    const p = await t.phone({ size: [392, 730], state: { name: 'Test', level: 328, theme: 'sunflower' } });
    await startLevel(p, 328);
    await p.evaluate(() => {
      const [a, b] = __mj.solveNow(250000);
      const meter = $('#flowMeter'), fxp = () => document.querySelectorAll('#fxl .fxp').length;   // (#fxl is made with the first effect)
      // (17 Dec 2026: this compared two requestAnimationFrame callbacks, the game's and the test's, and failed on a slow
      // test computer when they fell in different frames. Now it counts the frames between the meter change and the
      // first particle: the game must let at least one frame paint in between, which is what the test is about.)
      window.firstMatchFrame = null;
      let frames = 0, meterSeen = false;
      const tick = () => { if (meterSeen) frames++; if (!window.firstMatchFrame) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      new MutationObserver((_, o) => {
        o.disconnect(); meterSeen = true;
        window.meterCharge = meter.querySelectorAll('.pip.on').length;
        window.particlesAtMeter = fxp();
      }).observe(meter, { attributes: true, attributeFilter: ['class'], subtree: true });
      new MutationObserver((_, o) => {
        if (!fxp()) return;
        o.disconnect();
        window.firstMatchFrame = { charge: window.meterCharge, particles: window.particlesAtMeter, painted: meterSeen && frames >= 1 };
      }).observe(document.body, { childList: true, subtree: true });
      for (const i of [a, b]) {
        __mj.onTap(i);
        if (G.alive[i]) __mj.onTap(i);
      }
    });
    await p.waitForFunction(() => window.firstMatchFrame, null, { timeout: 3000 });
    t.eq(await p.evaluate(() => window.firstMatchFrame), { charge: 1, particles: 0, painted: true }, 'the flow meter is ready to paint before laying out the particles');
    await p.waitForFunction(() => document.querySelectorAll('#fxl .fxp').length > 0, null, { timeout: 3000 });
    t.ok(await p.evaluate(() => [...document.querySelectorAll('#fxl .fxp')].every(el => el.getAnimations().length === 1)), 'the match particles still animate');
  }},

];
