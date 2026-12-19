/* The Android test app ("Oma's Mahjong test"): plays in its own corner of the database (test/), as a brand-new player with
   circles on, under its own copy of the rules (firebase/rules_test.js). The real game is unchanged. */
'use strict';
const fs = require('fs'), path = require('path');
const TEST_UA = () => { const ua = navigator.userAgent + ' OmaTestApp'; Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua }); };

module.exports = [
  {
    name: 'test app: rules.json and rules-transition.json carry the current test area (firebase/rules_test.js)',
    async run(t) {
      const RT = require('../firebase/rules_test');
      const dir = path.join(__dirname, '..', 'firebase'), read = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      const want = RT.testNode(read('rules.json'));
      for (const f of ['rules.json', 'rules-transition.json']) t.eq(read(f).rules.test, want, f + ': run node source/firebase/rules_test.js');
      // a rule inside test/ only looks inside test/ (or at the real admins/)
      const outside = (JSON.stringify(want).match(/root\.child\('[^']*'/g) || []).filter(m => !/^root\.child\('(test\/|admins)/.test(m));
      t.eq(outside, [], 'every root.child in the test area points into test/');
      t.ok(want.circles && want.founders && want.scores && want.owners && !want.admins, 'the test area has circles, the counter, scores and owners of its own');
    },
  },
  {
    name: 'test app: a new player there uses test/, gets a test- id and has circles on; the real game does not',
    async run(t, lib) {
      const db = new lib.FakeDB({ scores: { pLive: { name: 'Gerda', avatar: '🙂', points: 5000, level: 50, t: 1 } } });
      const p = await t.phone({ db, init: TEST_UA, state: { pid: undefined, name: 'Nieuw', level: 1 } });
      const g = await p.evaluate(() => ({ url: DB_URL, circles: circlesOn(), test: IS_TEST_APP }));
      t.ok(g.test && g.url.endsWith('/test') && g.circles, 'test app: test/ and circles on', g);
      await p.evaluate(() => { ensureId(); return pushScore(); });
      const pid = await p.evaluate(() => S.pid);
      t.ok(pid.startsWith('test-'), 'a test- player id', pid);
      t.ok(db.log.length > 0 && db.log.every(e => e.p.startsWith('/test')), 'every database call goes to test/', db.log.map(e => e.p).filter(x => !x.startsWith('/test')).slice(0, 3));
      t.ok(db.get('test/scores/' + pid), 'the score lands in test/scores/', db.log.map(e => e.m + ' ' + e.p));
      t.eq(db.get('scores/' + pid), null, 'nothing in the real scores/');

      const real = await t.phone({});
      const r = await real.evaluate(() => ({ url: DB_URL, circles: circlesOn(), test: IS_TEST_APP }));
      t.ok(!r.test && !r.url.endsWith('/test') && !r.circles, 'the real game: as before', r);
    },
  },
  {
    name: 'test app: a newer test build with the same shell comes in the background; a new shell waits for the app install',
    async run(t) {
      // the app's bridge (TestChannel.java): shell() and fetch(id, name) -> window.__omaTestDone(id, text)
      const bridge = () => {
        const ua = navigator.userAgent + ' OmaTestApp'; Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua });
        window.__served = { 'version.json': { v: '99.1', shell: 'sAAA' }, 'bundle.json': { v: '99.1', css: 'x', body: 'x', js: ['1'] } };
        window.__asked = [];
        window.OmaTest = { shell: () => 'sAAA', fetch: (id, name) => { __asked.push(name); setTimeout(() => window.__omaTestDone(id, JSON.stringify(__served[name] || null)), 5); } };
      };
      const p = await t.phone({ url: 'file://' + path.join(__dirname, '..', 'www', 'index.html'), clock: false, init: bridge });
      const run = () => p.evaluate(async () => {
        applyUpdate = () => false; lastUpdateCheck = 0; updateReady = false;
        localStorage.removeItem('omamj.code');
        await checkUpdate();
        const c = JSON.parse(localStorage.getItem('omamj.code') || 'null');
        return { v: c && c.v, asked: __asked.splice(0) };
      });
      let r = await run();
      t.eq(r.v, '99.1', 'same shell: the new game files are kept for the next start');
      t.eq(r.asked, ['version.json', 'bundle.json'], 'asked the app for version.json, then bundle.json');
      await p.evaluate(() => { __served['version.json'].shell = 'sBBB'; });
      r = await run();
      t.eq(r.v, null, 'another shell: nothing taken (the app offers the install)');
      t.eq(r.asked, ['version.json'], 'only version.json asked');
    },
  },
  {
    name: 'test app: a test build counts from the newest released version, also when next still carries an older number',
    async run(t) {
      // 19 Dec 2026: next said 2.02.5 while 2.02.7 was out (a release bumps main only); the owner's test app showed
      // "5.100192" and he took it for an old build. tools/test_bundle.py now takes the highest of save.js and next.md.
      const os = require('os'), { execFileSync } = require('child_process');
      const SRC = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oma-testbundle-'));
      try {
        fs.cpSync(path.join(SRC, 'www'), path.join(tmp, 'www'), { recursive: true });
        fs.mkdirSync(path.join(tmp, 'tools')); fs.mkdirSync(path.join(tmp, 'analysis'));
        fs.copyFileSync(path.join(SRC, 'tools', 'test_bundle.py'), path.join(tmp, 'tools', 'test_bundle.py'));
        const save = path.join(tmp, 'www', 'js', 'core', 'save.js');
        const setVer = v => fs.writeFileSync(save, fs.readFileSync(save, 'utf8').replace(/const APP_VERSION = '[^']*';/, `const APP_VERSION = '${v}';`));
        const run = (code, md) => {
          fs.writeFileSync(path.join(tmp, 'analysis', 'next.md'), md);
          execFileSync('python3', [path.join(tmp, 'tools', 'test_bundle.py'), String(code), 'sh1', path.join(tmp, 'out' + code)], { stdio: 'pipe' });
          return JSON.parse(fs.readFileSync(path.join(tmp, 'out' + code, 'version.json'), 'utf8')).v;
        };
        setVer('2.02.5');
        const md = '## Since 2.02.5 (released as 2.02.6, shown as Versie 1.0.6, on 2026-12-19)\n- x\n## Since 2.02.6 (released as 2.02.7, shown as Versie 1.0.7, on 2026-12-19)\n- y\n## Since 2.02.7\n- z\n';
        t.eq(run(100192, md), '2.02.7.100192', 'next at 2.02.5, 2.02.7 released: the test build is 2.02.7.<build>');
        const html = fs.readFileSync(path.join(tmp, 'www', 'index.html'), 'utf8');
        t.ok(html.includes("var BUILT = '2.02.7.100192'"), 'and the app carries that number');
        setVer('2.03');
        t.eq(run(100193, md), '2.03.100193', 'a higher number in save.js wins');
        setVer('2.02.5');
        t.eq(run(100194, '# no releases yet\n'), '2.02.5.100194', 'without released versions in next.md: save.js as before');
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    },
  },
  {
    name: 'test app: the test player gets 1000 coins and the owner\'s look once; the real game never',
    async run(t) {
      // owner, 19 Dec 2026: "Show me the test app in my theme I use on the normal app and with 1000 coins" (main.js testSeed)
      const st = { econV: 2, coins: 40, theme: 'classic', bg: 'bg' };
      const p = await t.phone({ init: TEST_UA, state: st });
      const g = () => p.evaluate(() => ({ coins: S.coins, theme: S.theme, bg: S.bg, ownT: S.owned.tiles.includes(TEST_SEED.look.tiles), ownB: S.owned.bg.includes(TEST_SEED.look.bg), sunny: document.body.classList.contains('sunny'), seed: S.testSeed, shown: document.getElementById('bg').style.background.includes('rgb(61, 79, 168)') }));
      const a = await g();
      // the owner's normal app shows Sterrennacht ('night'): the test app must show the same background on screen
      t.eq([a.coins, a.theme, a.bg, a.ownT, a.ownB, a.sunny, a.seed, a.shown], [1000, 'sunflower', 'night', true, true, true, 2, true], 'test app: 1000 coins, the owner\'s look owned and on screen', a);
      await p.evaluate(() => { S.coins = 250; S.bg = 'bg'; save(); });
      await p.reload(); await p.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 });
      const b = await g();
      t.eq([b.coins, b.bg], [250, 'bg'], 'once: spent coins and a changed look stay as the player left them', b);
      // a test player seeded by v1 (sunflower field) gets the owner's background once more, and coins back to 1000
      const v1 = await t.phone({ init: TEST_UA, state: { ...st, coins: 300, theme: 'sunflower', bg: 'sunfield', testSeed: 1 } });
      const c = await v1.evaluate(() => ({ coins: S.coins, bg: S.bg, seed: S.testSeed }));
      t.eq([c.coins, c.bg, c.seed], [1000, 'night', 2], 'v2 reaches a player who already had v1', c);
      const real = await t.phone({ state: st });
      const r = await real.evaluate(() => ({ coins: S.coins, theme: S.theme, seed: S.testSeed }));
      t.eq([r.coins, r.theme, r.seed], [40, 'classic', null], 'the real game: nothing given', r);
    },
  },
];
