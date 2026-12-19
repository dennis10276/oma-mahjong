/* Every pop-up fits on a phone: nothing has to be scrolled to reach a button (owner, 2026-12-07: "Every popup
   should fit on a phone. No scroll to get the full page"). Each pop-up is opened with a lot in it (a big family,
   long names and messages, every frame), in Dutch and English, on small and big phones. */
'use strict';

// the owner's app, the reference phone, a common small Android, iPhone in Safari, iPhone SE, the smallest
const SIZES = [[392, 785], [392, 730], [360, 640], [390, 664], [375, 560], [320, 568]];
const NAMES = ['Gerda', 'Elisabeth-Marie', 'Rashmi', 'Mrs. Doubtfire', 'PUK', 'Blind', 'Topspeler', 'Tante Wilhelmina', 'Opa', 'Mama', 'Papa'];
const FAM = Object.fromEntries(NAMES.map((name, i) => ['pfam' + i, { name, avatar: '😊', frame: ['rainbow', 'crown', 'none'][i % 3], level: 18 + i * 9, points: 28080 + i, t: 1, wk: '2026-10-05', wkPts: 15000 - i * 900 }]));
const PLAYER = { winStreak: 4, level: 112, name: 'Topspeler', pid: 'test-popups', avatar: '🚀', coins: 900, stars: { 1: 3, 2: 3, 3: 2 }, wk: { id: '2026-10-05', pts: 5000 },
  seenSp: { gold: 1, gift: 1, joker: 1, joker2: 1, ice: 1, lock: 1, clock: 1, clockMoves: 1, trayPair: 1 } };
const LONG = 'Wat heb je dat goed gedaan vandaag, ik ben zo trots op jou! Kom je zondag weer koffie drinken met de hele familie? Dikke kus van ons allemaal hier.';

// name -> what opens it (runs in the game page, where every script shares one scope)
const POPUPS = {
  profile: () => askName(),
  'first name': () => { const n = S.name; S.name = ''; askName(); S.name = n; },
  settings: () => openSettings(),
  'emoji picker': () => openEmojiPicker(),
  'how to play': () => showIntro(),
  'tile help menu': () => showLessonMenu(),
  'face-down tip': () => showDownTip(),
  tasks: () => openTasks(),
  chest: () => { ensureTasks().chest = false; openChest(); },
  'daily gift': () => { S.giftDay = ''; maybeDailyGift(); },
  // 2.02 the welcome card (features/welcome) with everything in it: gift, four hearts with long messages, six passed, last week
  'welcome card': () => { S.giftDay = ''; S.daily = { '2026-10-06': 3, '2026-10-05': 3, '2026-10-04': 3 };
    S.pendingHearts = [1, 2, 3, 4].map(i => ({ from: 'pfam' + i, name: NAMES_[i], t: i, msg: LONG_ }));
    S.passedNews = { by: onlineEntries('all').slice(0, 6), rank: 9 };
    S.lastWeek = { id: '2026-09-28', pts: 15000, v: 2 }; lastWeekRead = { id: '2026-09-28', ready: true, rows: onlineEntries('all') };
    openWelcome(); },
  // 2.02 F the family news sheet (family/race.js): five items with the longest names
  'family news': () => { S.rkNews = [['daily'], ['level', { lv: 312 }], ['cup', { c: 'diamond' }], ['pass', { m: NAMES_[7] }], ['riser']].map(([k, more], i) => ({ d: todayKey(), k, id: 'pfam' + (i + 1), n: NAMES_[i + 1], t: 10 - i, ...(more || {}) })); openRaceNews(); },
  // and last week's Stijger beside the top three (the welcome card with everything in it, plus that line)
  'welcome card with Stijger': () => { S.giftDay = ''; S.pendingHearts = [1, 2, 3].map(i => ({ from: 'pfam' + i, name: NAMES_[i], t: i, msg: LONG_ }));
    S.lastWeek = { id: '2026-09-28', pts: 15000, v: 2, base: 1 }; lastWeekRead = { id: '2026-09-28', ready: true, rows: onlineEntries('all') };
    openWelcome(); },
  'tools unlocked': () => showToolsUnlock(() => {}),
  'one prize': () => showTrophies(TROPHIES.slice(0, 1), () => {}),
  'six prizes': () => showTrophies(TROPHIES.slice(0, 6), () => {}),
  'perfect plaque': () => showPerfectPlaque({ name: 'Elisabeth-Marie', level: 113 }),
  'passed by one': () => { S.passedNews = { by: onlineEntries('all').slice(0, 1), rank: 4 }; showPassed(); },
  'passed by one with a figure': () => { S.passedNews = { by: onlineEntries('all').slice(0, 1).map(e => ({ ...e, fig: '1491234524', title: 'ttl_cookie' })), rank: 4 }; showPassed(); },
  'passed by six': () => { S.passedNews = { by: onlineEntries('all').slice(0, 6), rank: 9 }; showPassed(); },
  // with the one-tap "Zeg het me meteen" (Android app, seintjes not on yet; remind/remind.js remindEasyOn)
  'passed by six, seintjes button': () => { window.Android = { remindSupported: () => true, remindAllowed: () => false }; S.passedNews = { by: onlineEntries('all').slice(0, 6), rank: 9 }; showPassed(); delete window.Android; },
  'heart in a level': () => heartPop([1, 2].map(i => ({ from: 'pfam' + i, name: NAMES_[i], t: i, msg: LONG_ }))),
  'send a heart': () => sendHeart('pfam1', 'Elisabeth-Marie', null),
  'heart sent': () => showHeartSent('Elisabeth-Marie'),
  'heart received': () => showHearts([{ from: 'pfam1', name: 'Elisabeth-Marie', t: 1, msg: LONG }], () => {}),
  'three hearts received': () => showHearts([1, 2, 3].map(i => ({ from: 'pfam' + i, name: NAMES_[i], t: i, msg: LONG_ })), () => {}),
  'postcard received': () => showHearts([{ from: 'pfam1', name: 'Elisabeth-Marie', t: 1, msg: LONG_, pc: paidPostcards()[0].id }], () => {}),
  'postcard confirm': () => confirmPostcard('pfam1', 'Elisabeth-Marie', paidPostcards()[0].id, LONG_, () => {}, () => {}),
  'postcard family list': () => postcardPicker(paidPostcards()[0].id),
  'gift family list': () => giftPicker('frame', SHOP_CATALOG.frame.find(x => ShopEconomy.canGiftShopItem('frame', x.id)).id),
  'buy tiles': () => buyPopup('tiles', SHOP_CATALOG.tiles.find(x => x.price).id),
  'buy a background': () => buyPopup('bg', SHOP_CATALOG.bg.find(x => x.price).id),
  'buy a frame': () => buyPopup('frame', SHOP_CATALOG.frame.find(x => x.price).id),
  'restore code': () => askRestore(),
  'moving (iPhone home screen)': () => Move.oldScreen('K7M2QXAB', true),
  'moving (browser)': () => Move.oldScreen('K7M2QXAB', false),
  'restore found': () => confirmRestore({ name: 'Elisabeth-Marie', avatar: '🌷', level: 99, stars: {}, daily: {} }, 'ABC123'),
  climb: () => showClimb(3000, 30000, () => {}, 'week'),
  'film ice': () => playIntroFilm('ice'),
  'film lock': () => playIntroFilm('lock'),
  'lesson clock': () => playLesson('clock'),
  'film pair': () => playIntroFilm('trayPair'),
  'helper used up': () => helperOut('peek', true),
  'helper question': () => askHelper('undo'),
  'start over': () => document.querySelector('#btnRestart').onclick(),
  'tray full': () => gameOver(),
  // 2.02 (features/loss/loss.js): the fullest loss pop-ups: on the steep route her best and both ways out, on the sunny
  // route her best and the Terug she has (the helper at the 5th loss is sunny-only)
  'tray full, fifth loss': () => { S.fails[G.key] = 4; S.undoStock = 2; delete S.lossGift; S.best = { [G.key]: 0.5 }; S.daily = {}; gameOver(); },
  // circles (features/circles/screen.js): a full circle on screen, a long circle name
  // (the family fixtures below keep the saved ranking list of pfam0.. as the family's own list: omamj.lbc = 'c1', circles/screen.js)
  'my circles': () => { RULES.circles.on = true; circleData = { list: { c1: { name: 'Familie van Elisabeth-Marie', owner: S.pid, kind: 'extra', cap: 10, n: 9, t: 1, trial: { start: Date.now() }, members: { [S.pid]: { name: S.name } } } }, f: { count: 241, of: 0 } }; S.circleCur = 'c1'; localStorage.setItem('omamj.lbc', 'c1'); openCircles(); },
  'new circle': () => { RULES.circles.on = true; RULES.circles.extraBeforePass = true; startCircle(); },
  'family pass soon': () => familyPass.offer(),
  // the pass screen (features/circles/pass.js): a long circle name, a pass that runs out soon, the website note (browser)
  'family pass': () => { RULES.circles.on = true; RULES.circles.pass = true; const c = { name: 'Familie van Elisabeth-Marie', owner: S.pid, kind: 'extra', cap: 10, n: 9, t: 1, pass: { until: Date.now() + 20 * 864e5 }, members: { [S.pid]: { name: S.name } } }; circleData = { list: { c1: c }, f: {} }; familyPass.offer('c1', c); },
  'enter a code': () => askInviteCode(),
  // 2.02 H the card behind a tap on a ranking row (family/card.js): a long name, a figure, PERFECT, everything on it
  'a ranking card': () => { const lb = JSON.parse(localStorage.getItem('omamj.lb')); lb.forEach(e => { e.fig = '1491234524'; e.perfect = true; e.title = 'ttl_cookie'; e.avatar = '🦄'; e.daily = todayKey(); e.dPts = todayKey() + ':55'; e.online = Date.now(); }); localStorage.setItem('omamj.lb', JSON.stringify(lb)); S.heartsOut = { pfam1: { t: Date.now(), seen: Date.now() } }; openRankCard('pfam1'); },
  'a ranking card of someone above': () => { S.wk = { ...S.wk, pts: 10 }; openRankCard('pfam0'); },
  'my own card': () => { S.daily = { [todayKey()]: 3 }; S.dailyAt = {}; S.figOn = true; S.fig = { base: 'w30', hat: 'curlers' }; openRankCard(S.pid); },
  'a ranking card in a circle': () => { RULES.circles.on = true; circleData = { list: { c1: { name: 'Familie', owner: S.pid, kind: 'founder', n: 2, members: {} } }, f: {} }; S.circleCur = 'c1'; localStorage.setItem('omamj.lbc', 'c1'); openRankCard('pfam1'); },
  'a figure in a circle': () => { const lb = JSON.parse(localStorage.getItem('omamj.lb')); lb.forEach(e => { e.fig = '1000000000'; }); localStorage.setItem('omamj.lb', JSON.stringify(lb)); RULES.circles.on = true; circleData = { list: { c1: { name: 'Familie', owner: S.pid, kind: 'founder', n: 2, members: {} } }, f: {} }; S.circleCur = 'c1'; localStorage.setItem('omamj.lbc', 'c1'); openPlayer('pfam1'); },
  'a player in a circle': () => { RULES.circles.on = true; circleData = { list: { c1: { name: 'Familie', owner: S.pid, kind: 'founder', n: 2, members: {} } }, f: {} }; S.circleCur = 'c1'; localStorage.setItem('omamj.lbc', 'c1'); openPlayer('pfam1'); },
  'block a player': () => confirmBlock('pfam1', 'Elisabeth-Marie'),
  'report a player': () => openReport('pfam1', 'Elisabeth-Marie', LONG),
  'terms of use': () => { RULES.circles.on = true; S.termsOk = 0; needTerms(() => {}); },
  'leave a circle': () => confirmLeave('c1', { name: 'Familie van Elisabeth-Marie' }),
  'delete my data': () => confirmDeleteData(),
  'delete my data: requested (settings)': () => { RULES.circles.on = true; S.delAsked = Date.now(); openSettings(); },
  'google login': () => askGoogle(null, false),
  'google login needed': () => askGoogle(null, true),
  'player number': () => { S.seatNews = 242; showSeatNews(); },
  // families that grow (circles/invite.js, circles/challenge.js, 19 Dec 2026)
  'someone joined with welcome flowers': () => { RULES.circles.on = true; delete S.invJoined; S.joinTold = {}; S.circleCodes = { c1: 'KX7P2QRM' }; circleData = { list: { c1: { name: 'Familie van Elisabeth-Marie', owner: S.pid, kind: 'founder', cap: 8, n: 2, t: 1, members: { [S.pid]: { name: S.name }, pfam1: { name: 'Elisabeth-Marie', t: Date.now(), via: 'KX7P2QRM' } } } }, f: {} }; showJoinNews(); },
  'challenge results': () => { S.chalSent = { KX7P2QRM: { lv: 160, s: 161, t: Date.now(), seen: {} } }; chalNews = [[1, 95], [2, 200], [3, 140], [4, 300]].map(([i, s]) => ({ code: 'KX7P2QRM', pid: 'pfam' + i, n: NAMES_[i], s, t: Date.now() - i * 864e5, lv: 160, mine: 161 })); showChalNews(); },
  'challenge lost': () => { const m = G.mode; G.mode = 'chal'; chalLost('clock'); G.mode = m; G.logged = false; },
  // the figure (features/figure/news.js): a piece with the longest name, three at once, and the one catch-up pop-up with everything
  'figure: a new piece': () => showFigNews([findCatalogItem('fig', 'hat_sunpin')], () => {}),
  'figure: four new pieces': () => showFigNews(['hat_flamecrown', 'outfit_flame', 'back_dragonwings', 'pet_dragon'].map(id => findCatalogItem('fig', id)), () => {}),   // (four at once, e.g. after a restore)
  'figure: all I earned before': () => showFigNews(SHOP_CATALOG.fig.filter(it => it.earnOnly), () => {}),
  // the clock on the level (features/clock/clock.js): a level with a clock, the ring message with the Grit flower
  'clock start card': () => { __mj.startLevel(92); clockCard(true); },
  'clock rang': () => { __mj.startLevel(92); ringSheet({ petals: 3 }); },
  'clock rang, fifth loss': () => { __mj.startLevel(92); S.fails.L92 = 5; S.undoStock = 0; delete S.lossGift; S.daily = {}; G.loss = { pct: 74, prev: 81, record: false, n: 5 }; ringSheet({ petals: 3 }); },
  'calm clock offer': () => { __mj.startLevel(92); calmOffer(null); },
  'oma question': () => { S.oma70 = undefined; askOma(); S.oma70 = false; },
  'oma or opa again': () => { S.oma70 = true; delete S.gp; askOma(); S.oma70 = false; },
  'settings with oma': () => { S.oma70 = true; S.gp = 'oma'; openSettings(); S.oma70 = false; delete S.gp; },
  'oma tag': () => omaTagShow(),
  // reminders (features/remind/remind.js, 2.02): the question after a daily win, Settings with every reminder row (a fake Android bridge)
  'reminder question': () => { window.Android = { remindSupported: () => true }; askRemind(() => {}); delete window.Android; },
  // (the third and last time, about the streak; and the step to the phone's settings after a yes)
  'reminder question, last time': () => { window.Android = { remindSupported: () => true }; S.remind = { asked: true, asks: 2, askDay: '2026-01-01' }; askRemind(() => {}); delete window.Android; delete S.remind; },
  'reminder step': () => { window.Android = { remindSupported: () => true }; remindStep(() => {}); delete window.Android; },
  'settings with reminders': () => { window.Android = { remindSupported: () => true }; openSettings(); delete window.Android; },
  'reminder settings': () => { window.Android = { remindSupported: () => true, remindAllowed: () => false, remindSet() {}, remindClear() {} }; S.remind = { asked: true, on: true, daily: true, week: true }; openRemindSettings(); delete window.Android; delete S.remind; },
  'calm clock back': () => { __mj.startLevel(92); S.calm = true; S.calmWins = 12; G.clock.calm = 1; calmNudge(); S.calm = false; S.calmWins = 0; },
  // (last: it leaves a sunny level on the screen)
  'tray full, fifth loss on the sunny route': () => { __mj.startSun(1); S.fails[G.key] = 4; S.undoStock = 2; delete S.lossGift; S.best = { [G.key]: 0.5 }; gameOver(); },
};
const IN_LEVEL = ['challenge lost', 'helper used up', 'helper question', 'start over', 'tray full', 'tray full, fifth loss', 'clock start card', 'clock rang', 'clock rang, fifth loss', 'calm clock offer', 'calm clock back', 'tray full, fifth loss on the sunny route'];   // these belong to the game screen
const WAIT = { climb: 4500, 'tray full': 600, 'tray full, fifth loss': 600, 'tray full, fifth loss on the sunny route': 900 };

// what does not fit: everything that scrolls in the pop-up, and what sticks out of the screen
const look = p => p.evaluate(() => {
  const pop = document.querySelector('#heartPop.on .hp-card'), box = pop || document.querySelector('#modalBox');
  if (!pop && document.querySelector('#modal').classList.contains('hidden')) return { closed: true };
  const r = box.getBoundingClientRect(), off = [];
  for (const el of [box, ...box.querySelectorAll('*')]) {
    if (el.matches('textarea, input')) continue;
    if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) off.push(`${el.id || el.className} scrolls ${el.scrollHeight - el.clientHeight}px`);
  }
  if (r.top < -0.5 || r.bottom > innerHeight + 0.5) off.push(`sticks out ${Math.round(r.top)}..${Math.round(r.bottom)} of ${innerHeight}`);
  if (box.scrollWidth > box.clientWidth + 1) off.push(`too wide ${box.scrollWidth - box.clientWidth}px`);
  const b = [...box.querySelectorAll('button')].map(x => x.getBoundingClientRect()).filter(x => x.width);
  if (b.some(x => x.bottom > r.bottom + 0.5 || x.left < r.left - 0.5 || x.right > r.right + 0.5)) off.push('a button is cut off');
  return { off, fit: +(box.style.getPropertyValue('--fit') || 1), h: Math.round(r.height) };
});

async function eachPopup(t, sleep, FakeDB, size, lang, names = Object.keys(POPUPS)) {
  const p = await t.phone({ state: { ...PLAYER, lang }, db: new FakeDB({ scores: FAM }), size });
  await p.addStyleTag({ content: '#modalBox, #modalBox * { animation: none !important; transition: none !important; }' });
  await p.evaluate(([n, l]) => { window.NAMES_ = n; window.LONG_ = l; }, [NAMES, LONG]);
  await p.evaluate(() => fetchOnline());
  const out = {};
  for (const name of names.sort((a, b) => IN_LEVEL.includes(a) - IN_LEVEL.includes(b))) {
    await p.evaluate(() => { const m = document.querySelector('#modal'); m.classList.add('hidden'); modalOnClose = null; const h = document.querySelector('#heartPop'); if (h) h.className = ''; if (introRun) stopIntroFilm(); });
    if (IN_LEVEL.includes(name) && await p.evaluate(() => curScreen !== 'game')) { await p.evaluate(() => { __mj.startLevel(20); }); await p.waitForFunction(() => __mj.G && __mj.G.key === 'L20'); await sleep(600); }
    await p.evaluate(`const LONG = LONG_; (${POPUPS[name]})()`);
    await sleep(WAIT[name] || 120);
    out[name] = await look(p);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${size.join('x')}-${lang}-${name.replace(/ /g, '-')}.png` });
  }
  await p.ctx.close();
  return out;
}

module.exports = SIZES.flatMap(size => ['nl', 'en'].map(lang => ({
  name: `popups: every pop-up fits without scrolling, ${size.join('x')} ${lang}`,
  async run(t, { FakeDB, sleep }) {
    const all = await eachPopup(t, sleep, FakeDB, size, lang);
    for (const [name, r] of Object.entries(all)) {
      if (process.env.SHOW) console.log('   ', size.join('x'), lang, name.padEnd(24), r.closed ? 'NOT OPEN' : `h ${r.h} fit ${r.fit} ${r.off.join('; ')}`);
      t.ok(!r.closed, `${name}: opens`);
      if (!r.closed) t.eq(r.off, [], name);
      if (!r.closed) t.ok(r.fit >= 0.6, `${name}: still big enough to read`, r.fit);
    }
    for (const name of size[1] >= 730 ? ['profile', 'settings', 'how to play'] : []) t.eq(all[name].fit, 1, `${name}: full size on a normal phone`);
  },
}))).concat([
  {
    name: 'popups: the profile shows 12 frames in two rows, with the name of the one you tap',
    async run(t) {
      const p = await t.phone({ state: { ...PLAYER, stats: { hearts: 3 } }, size: [392, 785] });
      await p.evaluate(() => askName());
      t.eq(await p.evaluate(() => new Set([...document.querySelectorAll('.frm')].map(b => Math.round(b.getBoundingClientRect().top))).size), 2, 'two rows');
      await p.locator('.frm[data-f="heart"]').click();
      t.eq(await p.locator('#frNote').textContent(), 'Hartjes', 'a frame you have: its name');
      await p.locator('.frm[data-f="crown"]').click();
      t.eq(await p.locator('#frNote').textContent(), '🔒 Kroon: win een week', 'a locked frame: how to get it');
      t.eq(await p.evaluate(() => document.querySelector('.frm.on').dataset.f), 'heart', 'and it is not put on');
      await p.locator('#nmOk').click();
      t.eq(await p.evaluate(() => S.frame), 'heart', 'the frame is saved');
    },
  },
  {
    name: 'popups: grows along with its text, and keeps its size while the keyboard is open',
    async run(t, { sleep }) {
      const p = await t.phone({ state: PLAYER, size: [360, 640] });
      await p.evaluate(() => { askHelper('peek'); document.querySelector('#modalBox p').innerHTML = 'Een lange uitleg. '.repeat(60); });
      await sleep(100);
      t.eq((await look(p)).off, [], 'a text that gets longer later still fits');
      await p.evaluate(() => { closeModal(); askName(); document.querySelector('#nmIn').focus(); });
      const was = await p.evaluate(() => [$('#modalBox').className, $('#modalBox').style.getPropertyValue('--fit')]);
      await p.setViewportSize({ width: 360, height: 340 }); await sleep(150);   // the keyboard comes up
      t.eq(await p.evaluate(() => [$('#modalBox').className, $('#modalBox').style.getPropertyValue('--fit')]), was, 'same size with the keyboard open');
      await p.setViewportSize({ width: 360, height: 640 }); await sleep(150);
      t.eq((await look(p)).off, [], 'fits again after it');
    },
  },
  {
    name: 'popups: a 3-star win fits too, after PERFECT has come up',
    async run(t, { FakeDB, startLevel, solve, sleep }) {
      for (const size of [[375, 560], [320, 568], [360, 640], [392, 785]]) {
        const p = await t.phone({ state: { ...PLAYER, level: 12 }, db: new FakeDB({ scores: FAM }), size });
        await startLevel(p, 12); await solve(p, 1000);
        await p.waitForSelector('#wPerfect.on', { timeout: 10000 }); await sleep(1200);
        t.eq((await look(p)).off, [], `${size.join('x')}: the win screen`);
        await p.ctx.close();
      }
    },
  },
]);
