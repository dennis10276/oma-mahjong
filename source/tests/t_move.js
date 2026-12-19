/* The move to the game's own address (js/features/move/move.js, RULES.move): the old web address shows "Oma's Mahjong
   verhuist" with a one-time handover code, the new address takes the exact save in. The new address is played here by
   routing https://omasmahjong.nl/play/ to the test server, with the same fake database behind both.
   The second move (owner, 19 Dec 2026: "Can we make omasmahjong.nl the public facing site?"): omajong.nl/play/
   (RULES.move.prev) is an old address too, except for a home-screen app there, which plays on quietly. */
'use strict';
const HOME = 'https://omasmahjong.nl/play/';
const PREV = 'https://omajong.nl/play/';
const PID = 'test-move';
const OLD_SAVE = { pid: PID, name: 'Riet', avatar: '🌷', level: 40, sunSeen: true, stars: { 1: 3, 2: 2, 39: 3 }, lvlPts: { 1: 900, 2: 700, 39: 1200 } };

// the new address: same files, other origin (no service worker there: it would bypass the test routes)
const serve = lib => async route => {
  const u = new URL(route.request().url());
  const resp = await route.fetch({ url: lib.server.url + u.pathname.replace(/^.*?\/play\//, '') });   // (also GitHub Pages' /oma-mahjong/play/)
  return route.fulfill({ response: resp });
};
const routes = lib => [[HOME + '**', serve(lib)], [PREV + '**', serve(lib)]];
function init(arg) {
  window.__fbKey = arg.key;
  window.__move = { on: true, home: arg.home };
  if (/^(omasmahjong|omajong)\.nl$/.test(location.hostname)) try { delete Navigator.prototype.serviceWorker; } catch (e) { }
  if (arg.standalone) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
  if (arg.pwa) { const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() { }, removeEventListener() { } } : mm(q); }
}
const atNewHome = async (p, pid) => {
  await p.waitForFunction(([home, pid]) => location.href.startsWith(home) && window.__mjReady === true && !window.__mjMoving && window.__mj && __mj.S.pid === pid && !location.search, [HOME, pid], { timeout: 10000 });
};

module.exports = [
  {
    name: 'move: the old address makes a code with the whole save, one tap moves it to omasmahjong.nl',
    async run(t, lib) {
      const { FakeDB, modal, click, sleep } = lib;
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: OLD_SAVE, db, init, initArg: { key: 'test-key', home: HOME }, routes: routes(lib) });
      await p.waitForSelector('#mvGo', { timeout: 6000 });
      const m = await modal(p);
      t.ok(m && /verhuist/.test(m.title), 'the old address shows "Oma\'s Mahjong verhuist"', m);
      t.ok(m && m.buttons.includes('mvLater'), 'with a way to play on here for now', m && m.buttons);
      const codes = Object.entries(db.get('handover') || {});
      t.eq(codes.length, 1, 'one handover code');
      const [code, h] = codes[0] || [];
      t.ok(/^[A-Z0-9]{8}$/.test(code || ''), 'of 8 characters', code);
      const carried = h && JSON.parse(h.save);
      t.ok(h && h.pid === PID && typeof h.t === 'number', 'for this player, with the server time', h && { pid: h.pid, t: h.t });
      t.ok(carried && carried.level === 40 && carried.stars[39] === 3 && carried.name === 'Riet', 'the code carries the save itself', carried && carried.level);
      const old = await p.evaluate(() => JSON.parse(localStorage.getItem('omamj.v1')));
      await click(p, '#mvGo');
      await atNewHome(p, PID);
      const S = await p.evaluate(() => __mj.S);
      t.eq([S.level, S.name, S.avatar, S.stars[39], S.coins], [40, 'Riet', '🌷', 3, old.coins], 'the new address plays on with the exact save (coins too)');
      const owner = db.get('owners/' + PID);
      t.ok(owner && owner.uid !== 'u1' && owner.code === code, 'the new address owns the player now, proven by the code', owner);
      t.eq(await p.evaluate(pid => Auth.owns(pid), PID), true, 'and knows it');
      t.eq(db.get('handover/' + code), null, 'the used code is thrown away');
      await sleep(700);
      const w = await modal(p);
      t.ok(w && /Welkom op omasmahjong\.nl, Riet/.test(w.title), 'a welcome on the new address', w && w.title);
      t.ok(w && /oude Oma's Mahjong/.test(w.text), 'which says the old icon or bookmark can go', w && w.text);
      await click(p, '#mvOk'); await sleep(200);
      await p.reload(); await atNewHome(p, PID); await sleep(1200);
      t.eq(await modal(p), null, 'the welcome shows only once');
    },
  },
  {
    name: 'move: an iPhone home-screen app shows the code; the new home-screen app takes it typed in',
    async run(t, lib) {
      const { FakeDB, modal, click, sleep } = lib;
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: OLD_SAVE, db, ios: true, init, initArg: { key: 'test-key', home: HOME, standalone: true }, routes: routes(lib) });
      await p.waitForSelector('.mv-code', { timeout: 6000 });
      const code = await p.evaluate(() => document.querySelector('.mv-code').textContent);
      t.ok(db.get('handover/' + code) && db.get('handover/' + code).pid === PID, 'the code on screen is in the database', code);
      t.eq(await p.evaluate(() => document.querySelector('#mvOpen').getAttribute('href')), HOME, 'a link to the new address');
      t.ok(await p.evaluate(() => document.querySelectorAll('.mv-steps li').length === 4), 'with the steps (Safari, home screen, type the code)');
      t.eq(await p.evaluate(() => document.querySelector('#mvGo')), null, 'no one-tap move: a home-screen app cannot take its storage along');
      // the new home-screen app starts empty and asks once
      await p.goto(HOME);
      await p.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 });
      await p.waitForSelector('#mvHave', { timeout: 4000 });
      const a = await modal(p);
      t.ok(a && /Speelde je al Oma's Mahjong/.test(a.title), 'a fresh home-screen app asks whether the player comes from the old one', a && a.title);
      await click(p, '#mvHave'); await sleep(250);
      t.ok(/verhuiscode/.test((await modal(p)).text), 'the code screen names the moving code');
      await p.fill('#rcIn', code.toLowerCase());
      await click(p, '#rcGo');
      await atNewHome(p, PID);
      t.eq(await p.evaluate(() => [__mj.S.level, __mj.S.name, __mj.S.moveAsked]), [40, 'Riet', undefined], 'the save is in, the question is not asked again');
      t.eq(db.get('handover/' + code), null, 'the used code is thrown away');
    },
  },
  {
    name: 'move: a fresh player in Safari at omasmahjong.nl is asked once and one tap opens the old Oma\'s Mahjong at omajong.nl',
    async run(t, lib) {
      const { FakeDB, modal, click } = lib;
      const OLD = PREV;   // where web players were last (before 19 Dec 2026 it was GitHub Pages)
      const r = [[HOME + '**', serve(lib)], [OLD + '**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>old</p>' })]];
      const p = await t.phone({ db: new FakeDB({ scores: {} }), ios: true, init, initArg: { key: 'test-key', home: HOME }, routes: r, url: HOME, state: null });
      await p.waitForSelector('#mvOld', { timeout: 6000 });
      const a = await modal(p);
      t.ok(a && /Speelde je al Oma's Mahjong/.test(a.title), 'a fresh Safari visit asks whether the player played before', a && a.title);
      t.ok(a && /open het oude icoon\./.test(a.text) && /6 tekens/.test(a.text), 'with the iPhone icon hint and both kinds of code', a && a.text);
      t.ok(a && a.buttons.includes('mvHave'), 'and a code can still be typed');
      t.ok(await p.evaluate(() => __mj.S.moveAsked === true), 'asked only once');
      await click(p, '#mvOld');
      await p.waitForURL(OLD + '**', { timeout: 5000 }).catch(() => {});
      t.ok(p.url().startsWith(OLD), 'one tap opens the old address, which moves the progress here', p.url());
      const b = await t.phone({ db: new FakeDB({ scores: {} }), init, initArg: { key: 'test-key', home: HOME }, routes: routes(lib), url: HOME, state: null });
      await b.waitForSelector('#mvOld', { timeout: 6000 });
      t.ok(!/open het oude icoon\./.test((await modal(b)).text), 'another browser gets no iPhone hint');
    },
  },
  {
    name: 'move: in Safari the code stays for the home-screen app, and a wrong code says so',
    async run(t, lib) {
      const { FakeDB, modal, click, sleep } = lib;
      const db = new FakeDB({ scores: {}, handover: { AAAA2345: { pid: PID, t: Date.now(), save: JSON.stringify(OLD_SAVE) } } });
      const p = await t.phone({ state: null, db, ios: true, init, initArg: { key: 'test-key', home: HOME }, routes: routes(lib), url: HOME + '?overzetten=AAAA2345' });
      await atNewHome(p, PID); await sleep(700);
      const w = await modal(p);
      t.ok(w && /beginscherm/.test(w.text) && w.text.includes('AAAA2345'), 'Safari on an iPhone: put it on the home screen and type the code there once more', w && w.text);
      t.ok(db.get('handover/AAAA2345'), 'so the code stays (it runs out after an hour)');
      await click(p, '#mvOk');
      await p.goto(HOME + '?overzetten=ZZZZ2345');
      await p.waitForSelector('#mvTry', { timeout: 6000 });
      t.ok(/klopt niet/.test((await modal(p)).text), 'an unknown code: a clear message and a way to type another');
      t.eq(await p.evaluate(() => [__mj.S.level, location.search]), [40, ''], 'nothing is lost, and the code leaves the address');
    },
  },
  {
    name: 'move: without a code (not signed in) a browser carries the save in the address',
    async run(t, lib) {
      const { FakeDB, click } = lib;
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: OLD_SAVE, db, init, initArg: { key: '', home: HOME }, routes: routes(lib) });
      await p.waitForSelector('#mvGo', { timeout: 6000 });
      t.eq(db.get('handover'), null, 'no code could be made');
      await click(p, '#mvGo');
      await atNewHome(p, PID);
      t.eq(await p.evaluate(() => [__mj.S.level, __mj.S.stars[39], location.hash]), [40, 3, ''], 'the save arrived, and left the address');
    },
  },
  {
    name: 'move: a new player is simply sent on; Later plays on here',
    async run(t, lib) {
      const { FakeDB, modal, click, sleep } = lib;
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: { level: 1, stars: {}, lvlPts: {} }, db, init, initArg: { key: 'test-key', home: HOME }, routes: routes(lib) });
      await p.waitForSelector('#mvGo', { timeout: 6000 });
      t.eq(db.get('handover'), null, 'nothing to take along: no code');
      await click(p, '#mvLater'); await sleep(200);
      t.eq(await modal(p), null, 'Later closes it');
    },
  },
  {
    name: 'move: one switch moves updates, invite links and the terms link; off changes nothing',
    async run(t, lib) {
      const { FakeDB, modal, sleep } = lib;
      const off = await t.phone({ db: new FakeDB({ scores: {} }), init: () => { window.__move = { on: false }; } });   // 2.01 ships it on
      await sleep(900);
      t.eq(await modal(off), null, 'switched off: no moving screen');
      t.eq(await off.evaluate(() => [UPDATE_URL, Move.isOld()]), ['https://dennis10276.github.io/oma-mahjong/play/bundle.json', false], 'switched off: the app updates from the old address');
      const on = await t.phone({ db: new FakeDB({ scores: {} }), init, initArg: { key: '', home: HOME }, routes: routes(lib), url: HOME, state: null });
      t.eq(await on.evaluate(() => [UPDATE_URL, Move.isOld(), Move.atHome()]), [HOME + 'bundle.json', false, true], 'switched on: the app updates from omasmahjong.nl');
      t.eq(await on.evaluate(() => Move.inviteLink('ABCD2345', 'Oma Riet')), 'https://omasmahjong.nl/uitnodiging/?c=ABCD2345&van=Oma%20Riet', 'invite links go to the website\'s invite page (c and van)');
      t.eq(await on.evaluate(() => { __mj.S.lang = 'en'; return [Move.inviteLink('ABCD2345', ''), Move.siteUrl('terms')]; }), ['https://omasmahjong.nl/en/invite/?c=ABCD2345', 'https://omasmahjong.nl/en/terms/'], 'in English the English pages');
      t.eq(await on.evaluate(() => [RULES.move.home, RULES.move.site, RULES.move.prev]), ['https://omasmahjong.nl/play/', 'https://omasmahjong.nl/', 'https://omajong.nl/play/'],
        'the released game lives at omasmahjong.nl; omajong.nl is the address before it (owner, 19 Dec 2026)');
    },
  },
  {
    name: 'move: a browser at omajong.nl/play hops to omasmahjong.nl without a word, with the whole save and its link',
    async run(t, lib) {
      // owner, 19 Dec 2026: "I want this move to happen without players noticing and informing"
      const { FakeDB, modal, sleep } = lib;
      const db = new FakeDB({ scores: {} });
      // only the test server stands in for both addresses
      const at = await t.phone({ state: OLD_SAVE, db, init, initArg: { key: 'test-key', home: HOME }, routes: routes(lib), url: PREV + '?kring=ABCD2345' });
      await at.waitForFunction(([home, pid]) => location.href.startsWith(home) && window.__mjReady === true && !window.__mjMoving && window.__mj && __mj.S.pid === pid, [HOME, PID], { timeout: 10000 });
      t.eq(await at.evaluate(() => [location.origin, __mj.S.level, __mj.S.stars[39], __mj.S.name]), ['https://omasmahjong.nl', 40, 3, 'Riet'], 'plays on at omasmahjong.nl, exactly where she was');
      t.eq(await at.evaluate(() => [location.search, location.hash, __mj.S.inviteCode]), ['', '', 'ABCD2345'], 'the invite she came with comes along in her save; the code leaves the address');
      await sleep(1500);
      const m = await modal(at);
      t.ok(!m || !/verhuis|Welkom op/i.test((m.title || '') + (m.text || '')), 'no moving screen and no welcome', m && m.title);
      t.eq(await at.evaluate(() => __mj.S.movedIn && [__mj.S.movedIn.how, __mj.S.movedIn.quiet, __mj.S.movedIn.shown]), ['link', true, true], 'moved by the code, quietly');
      t.eq(Object.keys(db.get('handover') || {}).length, 0, 'the code is used up');
      // a new player at the old address simply lands at the new one
      const nn = await t.phone({ state: null, db: new FakeDB({ scores: {} }), init, initArg: { key: 'test-key', home: HOME }, routes: routes(lib), url: PREV + '?kring=WXYZ2345' });
      await nn.waitForFunction(home => location.href.startsWith(home) && window.__mjReady === true && window.__mj && __mj.S.inviteCode === 'WXYZ2345', HOME, { timeout: 10000 }).catch(() => {});
      t.eq(await nn.evaluate(() => [location.origin, __mj.S.inviteCode]), ['https://omasmahjong.nl', 'WXYZ2345'], 'a new player with an invite lands at omasmahjong.nl with that invite');
      // not signed in (no code can be made): the save travels in the address, just as quietly
      const h = await t.phone({ state: OLD_SAVE, db: new FakeDB({ scores: {} }), init, initArg: { key: '', home: HOME }, routes: routes(lib), url: PREV });
      await h.waitForFunction(home => location.href.startsWith(home) && window.__mjReady === true && !window.__mjMoving && window.__mj && __mj.S.level === 40, HOME, { timeout: 10000 });
      await sleep(1200);
      const hm = await modal(h);
      t.ok(!hm || !/verhuis|Welkom op/i.test((hm.title || '') + (hm.text || '')), 'without a code: no screen either', hm && hm.title);
      t.eq(await h.evaluate(() => [__mj.S.stars[39], location.hash, __mj.S.movedIn && __mj.S.movedIn.how]), [3, '', 'hash'], 'the save arrived and left the address');
    },
  },
  {
    name: 'move: a home-screen app at omajong.nl (iPhone or Android) plays on there without the moving screen',
    async run(t, lib) {
      const { FakeDB, modal, sleep } = lib;
      for (const [what, opts, arg] of [['iPhone', { ios: true }, { standalone: true }], ['Android', {}, { pwa: true }]]) {
        const db = new FakeDB({ scores: {} });
        const p = await t.phone({ state: OLD_SAVE, db, ...opts, init, initArg: { key: 'test-key', home: HOME, ...arg }, routes: routes(lib), url: PREV });
        await p.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 });
        await sleep(1500);
        t.eq(await modal(p), null, `${what}: no moving screen in a home-screen app at omajong.nl`);
        t.eq(await p.evaluate(() => [location.origin, Move.atPrev(), Move.isOld(), __mj.S.level]), ['https://omajong.nl', true, false, 40], `${what}: it plays on there with its own save`);
        t.eq(db.get('handover'), null, `${what}: no handover code is made`);
      }
      // the same kind of app on GitHub Pages (the first old address) still gets the code and the steps
      const OLD = 'https://dennis10276.github.io/oma-mahjong/play/';
      const g = await t.phone({ state: OLD_SAVE, db: new FakeDB({ scores: {} }), ios: true, init, initArg: { key: 'test-key', home: HOME, standalone: true }, routes: [...routes(lib), [OLD + '**', serve(lib)]], url: OLD });
      await g.waitForSelector('.mv-code', { timeout: 6000 });
      t.eq(await g.evaluate(() => document.querySelector('#mvOpen').getAttribute('href')), HOME, 'GitHub Pages home-screen app: the code with a link to omasmahjong.nl');
    },
  },
];
