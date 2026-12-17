'use strict';
/* 2.02 part D, a home screen that grows (features/start/grow.js homeGrow, at the end of renderHome): a new player sees
   only Spelen, the greeting and the settings; more buttons come as she reaches them (level 2: Dagpuzzel, coins, Levels;
   3: Winkel, Prijzen, tasks, the goal bar, the family button, Kalender; 4: Ranglijst; 5 or after 3 losses in a row: the
   route button), each with a "Nieuw" badge until it is tapped once (S.seen, event home_new {id}). Players from before
   2.02, restored players and players with a family see what they have reached at once, without badges (a family player
   has the family button from the start). Nothing is locked: a button is simply not there yet. */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fresh = { level: 1, name: undefined, pid: undefined, seenIntro: false, seenTray: false, stars: {}, lvlPts: {}, theme: 'sunflower', bg: 'sunfield' };
const IDS = ['homeCoins', 'btnTasks', 'btnSettings', 'homeFamily', 'btnPlay', 'btnRoute', 'btnDaily', 'btnCalendar', 'btnLevels', 'btnShop', 'btnTrophies', 'btnRanking', 'nextUnlock'];
const launch = () => { window.__familyLaunch = true; };
const look = p => p.evaluate(ids => {
  const on = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  return { on: ids.filter(id => on(document.getElementById(id))), badges: [...document.querySelectorAll('#home .grow-new')].filter(on).map(b => b.closest('[id]').id).sort() };
}, IDS);
const at = async (p, level, extra = {}) => { await p.evaluate(([l, x]) => { S.level = l; Object.assign(S, x); save(); show('home'); }, [level, extra]); await sleep(150); return look(p); };
const newEvents = async (p, pid) => { await p.evaluate(() => flushLog()); await p.waitForFunction(() => !flushing && !readQ().length); return p.db.plays(pid).filter(e => e.k === 'home_new').map(e => e.id); };
// the buttons sit in the middle of the screen, none outside it; in every row the buttons fill it edge to edge (no holes)
const calm = p => p.evaluate(() => {
  const vis = [...document.querySelectorAll('#home button, #home .goal, #home #homeCoins')].filter(el => el.getClientRects().length && el.offsetWidth);
  const out = vis.filter(el => { const b = el.getBoundingClientRect(); return b.left < -6 || b.right > innerWidth + 6 || b.bottom > innerHeight + 1; }).map(el => el.id || el.className);
  const hb = document.querySelector('#home .home-buttons').getBoundingClientRect(), routeOn = $('#btnRoute').getClientRects().length > 0;
  const rows = [...document.querySelectorAll('#home .home-buttons > *')].filter(el => el.getClientRects().length);
  const holes = [];
  for (const row of rows) {
    const kids = [...row.children].filter(el => el.getClientRects().length), gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    for (const top of new Set(kids.map(el => el.offsetTop))) {
      const line = kids.filter(el => el.offsetTop === top), w = line.reduce((a, el) => a + el.offsetWidth, 0) + (line.length - 1) * gap;
      if (Math.abs(w - row.clientWidth) > 3) holes.push([row.className, line.map(el => el.id), w, row.clientWidth]);
    }
  }
  return { out, holes, routeOn, playWide: $('#btnPlay').offsetWidth / document.querySelector('#home .home-buttons').clientWidth,
    centred: Math.abs((hb.left + hb.right) / 2 - innerWidth / 2) < 2, rowsFull: rows.every(el => Math.abs(el.offsetWidth - rows[0].parentElement.clientWidth) < 2) };
});
const calmOk = c => c.centred && !c.holes.length && c.rowsFull && !c.out.length && (c.routeOn || c.playWide > 0.97);

module.exports = [
  { name: 'home grows: a new player sees Spelen first; each level brings its buttons with a Nieuw badge until tapped', async run(t, { click }) {
    const pid = 'test-grow';
    const p = await t.phone({ state: { ...fresh, pid, name: 'Daan' } });
    let s = await look(p);
    t.eq(s.on, ['btnSettings', 'btnPlay'], 'level 1: Spelen and the settings');
    t.eq(s.badges, [], 'nothing new yet');
    t.ok(await p.evaluate(() => !!$('#greet').textContent && $('#greet').getClientRects().length > 0 && $('#homeTip').getClientRects().length === 0), 'the greeting stays; no tip yet');
    const c1 = await calm(p);
    t.ok(calmOk(c1), 'Spelen alone spans the row, centred', c1);
    s = await at(p, 2);
    t.eq(s.on, ['homeCoins', 'btnSettings', 'btnPlay', 'btnDaily', 'btnLevels'], 'level 2: Dagpuzzel, coins, Levels');
    t.eq(s.badges, ['btnDaily', 'btnLevels'], 'with a Nieuw badge');
    t.eq(await p.evaluate(() => document.querySelector('#btnLevels .grow-new').textContent), 'Nieuw', 'the badge says Nieuw');
    const c2 = await calm(p);
    t.ok(calmOk(c2), 'no holes: a lone button spans its row', c2);
    await click(p, '#btnLevels'); await sleep(200);
    t.eq(await p.evaluate(() => curScreen), 'levels', 'the button does what it always did');
    s = await at(p, 2);
    t.eq(s.badges, ['btnDaily'], 'tapped once: its badge is gone, the other stays');
    t.eq(await p.evaluate(() => S.seen.btnLevels), 1, 'remembered (S.seen)');
    s = await at(p, 3);
    t.eq(s.on, ['homeCoins', 'btnTasks', 'btnSettings', 'btnPlay', 'btnDaily', 'btnCalendar', 'btnLevels', 'btnShop', 'btnTrophies', 'nextUnlock'], 'level 3: Winkel, Prijzen, tasks, the goal, Kalender');
    t.eq(s.badges, ['btnCalendar', 'btnDaily', 'btnShop', 'btnTasks', 'btnTrophies'], 'new ones with a badge');
    const c3 = await calm(p);
    t.ok(calmOk(c3), 'three in the 2x2 grid: the last one spans the row', c3);
    s = await at(p, 4);
    t.eq(s.on.includes('btnRanking') && !s.on.includes('btnRoute'), true, 'level 4: Ranglijst, no route button yet');
    s = await at(p, 5);
    t.eq(s.on.includes('btnRoute') && s.badges.includes('btnRoute'), true, 'level 5: the route button, new');
    t.eq((await newEvents(p, pid)).sort(), ['btnCalendar', 'btnDaily', 'btnLevels', 'btnRanking', 'btnRoute', 'btnShop', 'btnTasks', 'btnTrophies'], 'home_new once per button');
    await p.evaluate(() => document.querySelector('#dailyLabel').click()); await sleep(400);   // (a finger on the text inside the button)
    await p.evaluate(() => show('home')); await sleep(150);
    t.ok(!(await look(p)).badges.includes('btnDaily'), 'the daily puzzle tapped: its badge is gone');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'home grows: three losses in a row bring the route button early; it stays', async run(t) {
    const p = await t.phone({ state: { ...fresh, level: 2, seenIntro: true, seen: {} } });
    t.ok(!(await look(p)).on.includes('btnRoute'), 'level 2: no route button');
    let s = await at(p, 2, { fails: { L2: 3 } });
    t.ok(s.on.includes('btnRoute') && s.badges.includes('btnRoute'), 'after 3 lost tries on level 2: the route button, new');
    s = await at(p, 3, { fails: {} });
    t.ok(s.on.includes('btnRoute'), 'it stays once it is there');
  }},
  { name: 'home grows: players from before 2.02, restored players and families see what they reached at once', async run(t) {
    // a player from before 2.02 (no S.seen yet, has seen the explanation): everything, no badges
    const a = await t.phone({ state: { level: 2, seenIntro: true } });
    let s = await look(a);
    t.eq([s.on.length, s.badges], [IDS.length - 1, []], 'before 2.02: every button (not the family bar: families are off), no badges');
    t.eq(await a.evaluate(() => S.seen.all), 1, 'remembered');
    // a restored player: the restore marks the explanation as seen (features/restore/restore.js)
    const b = await t.phone({ state: { ...fresh, level: 40, seenIntro: true } });
    t.eq((await look(b)).badges, [], 'restored: everything, no badges');
    // an invited new player (families on): the family button from level 1, the rest grows
    const c = await t.phone({ init: launch, state: { ...fresh, pid: 'test-grow-fam', name: 'Daan', inviteCode: 'ABCD23' } });
    await c.evaluate(() => { const m = $('#modal'); if (!m.classList.contains('hidden')) closeModal(); show('home'); }); await sleep(200);
    s = await look(c);
    t.eq(s.on, ['btnSettings', 'homeFamily', 'btnPlay'], 'invited at level 1: Spelen, settings and the family button');
    t.eq(s.badges, [], 'without badges');
    t.ok(await c.evaluate(() => $('#home').classList.contains('has-fam')), 'the home screen makes room for the family bar');
    // a new player without an invite and families on: no family bar before level 3
    const d = await t.phone({ init: launch, state: { ...fresh, pid: 'test-grow-nofam', name: 'Daan' } });
    s = await look(d);
    t.ok(!s.on.includes('homeFamily') && !(await d.evaluate(() => $('#home').classList.contains('has-fam'))), 'no invite: no family bar on level 1');
    s = await at(d, 3);
    t.ok(s.on.includes('homeFamily'), 'level 3: the family bar for everyone');
    t.eq([a.errors, b.errors, c.errors, d.errors], [[], [], [], []], 'no browser errors');
  }},
  { name: 'home grows: few buttons stay centred and calm on a small phone, a tall phone and a tablet', async run(t) {
    for (const size of [[320, 568], [360, 740], [412, 915], [768, 1004]]) {
      const p = await t.phone({ size, state: { ...fresh, name: 'Daan' } });
      for (const lv of [1, 2, 3, 4, 5]) {
        await at(p, lv);
        const c = await calm(p);
        t.ok(calmOk(c), `${size.join('x')} level ${lv}: centred, no holes, nothing off the screen`, c);
        // the logo and the buttons sit together in the middle: no big empty sky above them on a tall screen
        if (lv <= 2 && size[1] >= 741) t.ok(await p.evaluate(() => { const top = document.querySelector('#home .logo-tiles').getBoundingClientRect().top - document.querySelector('#home .home-top').getBoundingClientRect().bottom, last = [...document.querySelectorAll('#home .home-buttons')][0].getBoundingClientRect().bottom; return top < (innerHeight - last) * 2 + 40; }), `${size.join('x')} level ${lv}: the empty space is shared above and below`);
      }
      t.eq(p.errors, [], 'no browser errors');
    }
  }},
];
