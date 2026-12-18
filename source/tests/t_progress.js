/* Progress outside a single level: daily tasks and the chest, the weekly challenge, unlocking
   backgrounds and the prize theme, no "erase progress" button, and continuing a level after closing the app. */
'use strict';
const DAAN = { name: 'Daan', pid: 'test-prog' };
// click through the pop-ups after a level; returns their titles
async function clickThrough(p, modal, click, sleep, n = 10) {
  const titles = [];
  for (let k = 0; k < n; k++) {
    const m = await modal(p);
    if (!m) { await sleep(500); if (!(await modal(p))) break; continue; }
    titles.push(m.title);
    const id = m.buttons.find(b => !['trSee', 'wMenu', 'sunLater'].includes(b));
    if (!id) break;
    await click(p, '#' + id); await sleep(900);
  }
  return titles;
}

module.exports = [
  {
    name: 'tasks: three done give coins each (no stars), then the chest gives only coins and says so',
    async run(t, { modal, click, sleep }) {
      const p = await t.phone({ state: { ...DAAN, level: 20 } });
      const [c0, SHOP_RULES_TASK] = await p.evaluate(() => [__mj.S.coins, SHOP_RULES.coins.task]);
      const r = await p.evaluate(() => { const T = __mj.ensureTasks(); T.list.forEach(x => __mj.taskProgress(x.id, x.goal, x.id === 'combo')); renderTaskChip(); return { done: T.list.filter(x => x.done).length, stars: __mj.S.bonusStars, coins: __mj.S.coins, chip: document.querySelector('#taskDots').textContent }; });
      t.eq(r, { done: 3, stars: 0, coins: c0 + 3 * SHOP_RULES_TASK, chip: '🎁 Kist' }, 'tasks done: +2 coins each, no stars, the chest is ready');
      const topToast = await p.waitForFunction(() => { const e = document.querySelector('#toast'); return e.classList.contains('on') && e.classList.contains('top') && e.getBoundingClientRect().top < 60; }, null, { timeout: 4000 }).then(() => true, () => false);
      t.ok(topToast, 'the task-done message shows at the top of the screen');
      const wk0 = await p.evaluate(() => __mj.S.wk.pts);
      await click(p, '#btnTasks'); await sleep(500);
      t.eq((await modal(p) || {}).title, 'Schatkist!', 'the chest opens');
      const s = await p.evaluate(() => ({ stars: __mj.S.bonusStars, pts: __mj.S.bonusPts, wk: __mj.S.wk.pts, chests: __mj.S.stats.chests, coins: __mj.S.coins, loot: document.querySelector('.chest-loot').innerText.replace(/\s+/g, ' ').trim() }));
      t.eq(s, { stars: 0, pts: 0, wk: wk0, chests: 1, coins: c0 + 3 * SHOP_RULES_TASK + 15, loot: '🪙 +15 munten' }, 'the chest: +15 coins and the popup says so; no points, no stars');
      await click(p, '#chOk'); await sleep(300);
      await click(p, '#btnTasks'); await sleep(300);
      t.ok(/Schatkist van vandaag is open/.test((await modal(p) || {}).text), 'only once a day');
    },
  },
  {
    name: 'week: a new week starts at 0 and last week\'s place is shown once',
    async run(t, { modal, click, sleep }) {
      const p = await t.phone({ state: { ...DAAN, level: 10, wk: { id: '2026-09-28', v: 2, pts: 99999 } } });
      await sleep(900);
      const m = await modal(p);
      t.eq(m?.title, 'Vorige week', 'a solo player sees the personal week result');
      t.eq(await p.evaluate(() => [[__mj.S.wk.id, __mj.S.wk.v, __mj.S.wk.pts], __mj.S.weekWins, __mj.S.stats.weeks]), [['2026-10-05', 2, 0], 0, 1], 'new week at 0, no unverified winner');
      await click(p, '#lwOk'); await p.reload(); await p.waitForFunction(() => window.__mjReady); await sleep(900);
      t.eq(await modal(p), null, 'not shown again');
    },
  },
  {
    name: 'unlocks: stars open a new background; level 20 brings no prize pop-up and leaves the look alone',
    async run(t, { startLevel, solve, modal, click, sleep }) {
      const p = await t.phone({ state: { ...DAAN, econV: 2, level: 20, bonusStars: 7, toolsSeen: true, theme: 'classic', bg: 'jade' } });
      const locked = () => p.evaluate(() => bgLocked(BGS.find(b => b.id === 'sunrise')));
      t.eq(await locked(), true, 'before: background locked (7 stars)');
      await startLevel(p, 20);
      t.ok(await solve(p, 3800), 'level 20 won');
      t.eq(await locked(), false, 'after: 10 stars open the background');
      const titles = await clickThrough(p, modal, click, sleep);
      t.ok(!titles.includes('De hoofdprijs is van jou!') && !titles.includes('Nieuwe achtergrond! 🎉'), 'no prize pop-up and no star-based background pop-up', titles);
      t.eq(await p.evaluate(() => [__mj.S.theme, __mj.S.bg]), ['classic', 'jade'], 'the chosen look stays');
    },
  },
  {
    name: 'looks: a new player starts on the Zonnebloem look with Klassiek free; an existing player keeps the look and now owns Zonnebloem',
    async run(t, { sleep }) {
      const owns = p => p.evaluate(() => ['tiles:sunflower', 'tiles:classic', 'bg:sunfield', 'bg:jade'].map(x => ShopEconomy.ownsItem(S, ...x.split(':'))));
      const fresh = await t.phone({ state: null });   // a first start: no save at all
      t.eq(await fresh.evaluate(() => [S.level, S.theme, S.bg, S.musicTrack, document.body.classList.contains('sunny')]), [1, 'sunflower', 'sunfield', 'mus_sunflower', true], 'level 1 starts on Zonnebloem tiles, field and summer music');
      t.eq(await owns(fresh), [true, true, true, true], 'Zonnebloem and Klassiek (and their backgrounds) are both free');
      t.ok(await fresh.evaluate(() => !document.querySelector('#nextUnlock').classList.contains('sun')), 'the home goal is the weekly cup, not a prize to win');
      const old = await t.phone({ state: { ...DAAN, econV: 2, level: 5, theme: 'classic', bg: 'jade', musicTrack: 'mus_piano', owned: { tiles: ['classic'], bg: ['jade'] } } });
      await sleep(300);
      t.eq(await old.evaluate(() => [S.theme, ShopEconomy.resolveEquippedItem(S, 'bg'), S.musicTrack]), ['classic', 'jade', 'mus_piano'], 'an existing player keeps the chosen look');
      t.eq(await owns(old), [true, true, true, true], 'and now owns Zonnebloem too, without coins');
      const legacy = await t.phone({ state: { ...DAAN, level: 5, theme: 'fruit' } });
      t.eq(await legacy.evaluate(() => S.theme), 'fruit', 'a pre-shop save keeps its theme');
    },
  },
  {
    // regression (owner, 18 Dec 2026: "take away the voortgang wissen button in settings"): one tap there erased a player's
    // levels, stars and prizes for good; it must never come back, in Dutch or English
    name: 'settings: no "erase progress" button (Voortgang wissen) anywhere in settings',
    async run(t, { modal, sleep }) {
      const p = await t.phone({ state: { ...DAAN, level: 30, stars: { 1: 3, 2: 2 }, bonusStars: 5, contrast: true } });
      t.ok(await p.evaluate(() => !Object.hasOwn(__mj.S, 'contrast')), 'old contrast preference is discarded when loading saved progress');
      for (const lang of ['nl', 'en']) {
        await p.evaluate(l => { setLang(l); openSettings(); }, lang); await sleep(200);
        const m = await modal(p), text = await p.evaluate(() => document.querySelector('#modalBox').innerText);
        t.ok(!m.buttons.includes('mReset') && !/Voortgang wissen|Erase progress/i.test(text), lang + ': no erase-progress button', m.buttons);
      }
      t.eq(await p.evaluate(() => [typeof confirmReset, __mj.S.level]), ['undefined', 30], 'the erase code is gone and the progress stays');
    },
  },
  {
    name: 'resume: a level continues where it was after closing the app (everyone)',
    async run(t, { startLevel, sleep }) {
      const p = await t.phone({ state: { ...DAAN, level: 10 } });
      await startLevel(p, 10);
      const path = await p.evaluate(() => __mj.solveNow(60000));
      for (const m of path.slice(0, 7)) { await p.evaluate(m => { const G = __mj.G; if (!G.alive[m]) return; __mj.onTap(m); if (G.alive[m]) __mj.onTap(m); }, m); await sleep(300); }
      const snap = () => p.evaluate(() => { const G = __mj.G; return { left: G.alive.reduce((a, b) => a + b, 0), tray: G.tray.map(t => G.tiles[t].face), score: G.score, at: G.attempt, faces: G.tiles.map(t => t.face).join() }; });
      const before = await snap();
      await p.reload(); await p.waitForFunction(() => window.__mjReady); await sleep(300);
      t.ok(/Verder met level 10/.test(await p.evaluate(() => document.querySelector('#playLabel').textContent)), 'home says "Verder met level 10"');
      await startLevel(p, 10, false);
      t.eq(await snap(), before, 'same tiles, tray, score and try');
      t.ok(p.db.plays('test-prog').some(e => e.k === 'start' && e.res === true), 'logged as continued');
    },
  },
];
