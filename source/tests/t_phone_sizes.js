'use strict';
/* Phone sizes: the main screens, the board and the pop-ups on a small set of real phone sizes, in Dutch and English,
   so a layout that breaks on a small or big phone is caught before a release (the owner 19 Dec 2026).
   The app is portrait only (AndroidManifest), so no landscape here; t_screens.js keeps one landscape check for the site.
   Sizes are what the game gets in CSS pixels, after the phone's bars:
     320x568  small phone, or a normal phone with "display size: large" (many grandmas)
     360x640  small Android          375x667  iPhone SE          392x785  the owner's phone in the app
     412x915  big Android            430x932  big iPhone         768x1024 tablet
   Kept small on purpose: the suite also runs on the owner's PC. */
const SIZES = [[320, 568], [360, 640], [375, 667], [392, 785], [412, 915], [430, 932], [768, 1024]];
const ios = ([w]) => w === 375 || w === 430;
const ST = { level: 120, theme: 'sunflower', bg: 'sunfield', sunSeen: true, name: 'Daan', winStreak: 3, stars: { 1: 3, 2: 3 }, lvlPts: { 1: 900 } };
const MIN_TILE = 30;   // px: the smallest tile a finger can still hit (320 wide gives about 33 today)

/* Everything on the open screen (or the open pop-up) stays inside the screen's width. An element clipped away by a
   parent (a page of a side-scrolling list, a bar that slides in) does not count: only the part a player can see. */
const outside = p => p.evaluate(() => {
  const vw = innerWidth, bad = [];
  const root = document.querySelector('#modal:not(.hidden)') || document.querySelector('section.active');
  for (const e of root.querySelectorAll('*')) {
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    let [l, rt] = [r.left, r.right];
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
      if (getComputedStyle(a).overflowX === 'visible') continue;
      const ar = a.getBoundingClientRect(); l = Math.max(l, ar.left); rt = Math.min(rt, ar.right);
    }
    if (rt - l < 1) continue;   // clipped away
    if (l < -3 || rt > vw + 3) bad.push(`${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''} ${Math.round(l)}..${Math.round(rt)}`);
  }
  return bad.slice(0, 5);
});
// a button the player needs is on the screen (scrolling a pop-up to it is fine)
const reachable = (p, sel) => p.evaluate(sel => {
  const b = document.querySelector(sel); if (!b) return { missing: sel };
  b.scrollIntoView({ block: 'nearest' });
  const r = b.getBoundingClientRect();
  return { ok: r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, r: [r.left, r.top, r.right, r.bottom].map(Math.round), vw: innerWidth, vh: innerHeight };
}, sel);

module.exports = [
  {
    name: 'phone sizes: the menus fit the width on every phone size, Dutch and English',
    async run(t, { FakeDB, sleep }) {
      for (const size of SIZES) for (const lang of ['nl', 'en']) {
        const at = `${size.join('x')} ${lang}`;
        const p = await t.phone({ size, ios: ios(size), state: { ...ST, lang }, db: new FakeDB({ scores: {} }) });
        for (const s of ['home', 'levels', 'daily', 'shop', 'trophies', 'ranking']) {
          await p.evaluate(s => __mj.show(s), s); await sleep(250);
          t.eq(await outside(p), [], `${at} ${s}: nothing sticks out at the sides`);
          t.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${at} ${s}: no sideways scrolling`);
        }
        await p.evaluate(() => __mj.show('home')); await sleep(250);
        for (const b of ['#btnPlay', '#btnSettings', '#btnRanking']) { const r = await reachable(p, b); t.ok(r.ok, `${at} home: ${b} on the screen`, r); }
        await p.evaluate(() => openSettings()); await sleep(300);
        t.eq(await outside(p), [], `${at} settings pop-up: nothing sticks out`);
        await p.ctx.close();
      }
    },
  },
  {
    name: 'phone sizes: the board fits, tiles are big enough to tap, helpers reachable',
    async run(t, { startLevel }) {
      for (const size of SIZES) {
        const p = await t.phone({ size, ios: ios(size), state: ST });
        for (const L of [30, 120]) {
          await startLevel(p, L);
          const at = `${size.join('x')} level ${L}`;
          const m = await p.evaluate(() => {
            const vw = innerWidth, vh = innerHeight, b = s => document.querySelector(s).getBoundingClientRect();
            const ts = [...document.querySelectorAll('#board .tile')].map(t => t.getBoundingClientRect());
            const top = b('.traybar').bottom;
            return { n: ts.length, off: ts.filter(r => r.left < -1 || r.right > vw + 1 || r.bottom > vh + 1).length,
              underBar: ts.filter(r => r.top < top - 1).length, minW: Math.round(Math.min(...ts.map(r => r.width))) };
          });
          t.ok(m.n > 0, `${at}: tiles drawn`, m);
          t.eq(m.off, 0, `${at}: every tile on the screen`);
          t.eq(m.underBar, 0, `${at}: no tile under the tray bar`);
          t.ok(m.minW >= MIN_TILE, `${at}: tiles at least ${MIN_TILE} px wide`, m);
          for (const s of ['#btnHome', '#btnRestart', '#btnPeek', '#btnUndo']) { const r = await reachable(p, s); t.ok(r.ok, `${at}: ${s} on the screen`, r); }
          t.eq(await outside(p), [], `${at}: nothing sticks out at the sides`);
        }
        await p.ctx.close();
      }
    },
  },
  {
    name: 'phone sizes: the loss pop-up fits and its buttons are reachable',
    async run(t, { startLevel, fillTray, sleep }) {
      for (const size of SIZES) {
        const p = await t.phone({ size, ios: ios(size), state: ST });
        await startLevel(p, 30);
        await fillTray(p);
        await p.waitForFunction(() => !document.querySelector('#modal').classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {});
        await sleep(600);
        const at = size.join('x');
        const btns = await p.evaluate(() => [...document.querySelectorAll('#modal:not(.hidden) #modalBox button')].filter(b => b.offsetParent).map(b => '#' + b.id).filter(s => s !== '#'));
        t.ok(btns.length > 0, `${at}: the loss pop-up is open with buttons`, btns);
        for (const s of btns) { const r = await reachable(p, s); t.ok(r.ok, `${at} loss pop-up: ${s} reachable`, r); }
        t.eq(await outside(p), [], `${at} loss pop-up: nothing sticks out`);
        await p.ctx.close();
      }
    },
  },
];
