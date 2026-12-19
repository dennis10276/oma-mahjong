/* The must-update screen (core/update.js, the owner 2026-12-17: "make the players forcefully download the new APK"):
   an Android app older than RULES.app.minShell gets a full screen that stays until the new app is installed. Only once
   the website really serves a new enough APK (apk.json), never in a level, never in a new app, a Play app, the test
   app, a browser or on an iPhone. */
'use strict';
const fs = require('fs'), path = require('path');

const MIN = 123;
const preApp = () => { window.Android = { vibrate() { } }; };                                  // before 2.01: no installer
const oldApp = () => { window.Android = { vibrate() { }, installer() { return ''; } }; };      // 2.01-2.01.5: no shellCode
const newApp = () => { window.Android = { vibrate() { }, installer() { return ''; }, shellCode() { return 123; } }; };
const playApp = () => { window.Android = { vibrate() { }, installer() { return 'com.android.vending'; }, shellCode() { return 100; } }; };
const apkJson = code => ['https://omasmahjong.nl/apk.json*', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ code, name: '1.0' }) })];
const noUpdate = ['**/version.json*', r => r.fulfill({ status: 404, body: '' })];
const shown = p => p.evaluate(() => !!document.getElementById('mustUpdate'));

module.exports = [
  {
    name: 'must update: an old Android app gets the full screen once the new APK is on the website, and cannot play round it',
    async run(t, { WWW, sleep }) {
      const file = 'file://' + path.join(WWW, 'index.html');
      for (const [label, init] of [['an app from before 2.01', preApp], ['a 2.01 app', oldApp]]) {
        const p = await t.phone({ url: file, clock: false, init, routes: [noUpdate, apkJson(MIN)], state: { level: 30 } });
        await p.waitForFunction(() => !!document.getElementById('mustUpdate'), null, { timeout: 8000 }).catch(() => { });
        t.ok(await shown(p), `${label}: the screen is there`);
        const look = await p.evaluate(() => {
          const d = document.getElementById('mustUpdate'), b = d.querySelector('.mu-box'), r = b.getBoundingClientRect(), i = d.querySelector('img');
          const top = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('#mustUpdate'); };
          return { title: d.querySelector('h1').textContent, steps: d.querySelectorAll('.mu-steps li').length, safe: d.querySelector('.mu-safe').textContent,
            covers: [[5, 5], [innerWidth / 2, innerHeight / 2], [innerWidth - 5, innerHeight - 5], [40, innerHeight - 40]].every(([x, y]) => top(x, y)),
            fits: r.top >= 0 && r.bottom <= innerHeight && b.scrollHeight <= b.clientHeight + 1 && d.scrollHeight <= d.clientHeight + 1,
            icon: i.src.startsWith('data:image/') && i.complete && i.naturalWidth > 0, close: !!d.querySelector('.link-btn, [id$="Close"], [id$="Later"]') };
        });
        t.eq([look.title, look.steps, look.covers, look.fits, look.icon, look.close], ['Installeer de nieuwe Oma\'s Mahjong-app', 3, true, true, true, false],
          `${label}: the title, three steps, the whole screen covered, nothing scrolls, the icon shows, no way to close it`, look);
        t.ok(/blijven bewaard/.test(look.safe), `${label}: it says the progress stays`);
        // the back button and a tap on what lies under it change nothing
        await p.evaluate(() => { window.handleBack && window.handleBack(); document.querySelector('#btnPlay')?.click(); });
        await sleep(300);
        t.ok(await shown(p) && await p.evaluate(() => curScreen !== 'game' || !!document.getElementById('mustUpdate')), `${label}: it stays after Back`);
        const opened = [];
        await p.ctx.route('https://omasmahjong.nl/Omajong.apk', r => { opened.push(r.request().url()); r.fulfill({ status: 200, body: 'apk' }); });
        await p.evaluate(() => document.querySelector('#muGo').click()); await sleep(800);
        t.ok(opened.includes('https://omasmahjong.nl/Omajong.apk'), `${label}: the button fetches the APK from omasmahjong.nl`, opened);
        await p.ctx.close();
      }
      // small phones: everything on the screen, nothing scrolls
      for (const size of [[360, 640], [320, 568]]) {
        const s = await t.phone({ url: file, clock: false, init: oldApp, size, routes: [noUpdate, apkJson(MIN)], state: { level: 30 } });
        await s.waitForFunction(() => !!document.getElementById('mustUpdate'), null, { timeout: 8000 }).catch(() => { });
        const fit = await s.evaluate(() => { const d = document.getElementById('mustUpdate'); if (!d) return null; const b = d.querySelector('.mu-box'), r = b.getBoundingClientRect(), g = d.querySelector('#muGo').getBoundingClientRect(), h = d.querySelector('.mu-help').getBoundingClientRect();
          return [r.top >= 0 && r.bottom <= innerHeight, b.scrollHeight <= b.clientHeight + 1, g.bottom <= innerHeight && h.bottom <= r.bottom, g.height >= 48]; });
        t.eq(fit, [true, true, true, true], `${size.join('x')}: the box, the button and the help line are on the screen, the button is big enough`, fit);
        await s.ctx.close();
      }
    },
  },
  {
    name: 'must update: not before the website serves the new APK, not offline, not in a level; never in a new app, a Play app, a browser',
    async run(t, { WWW, sleep, startLevel }) {
      const file = 'file://' + path.join(WWW, 'index.html');
      // the release is live but the APK on the website is still the old one: no screen (it would download the old app again)
      const a = await t.phone({ url: file, clock: false, init: oldApp, routes: [noUpdate, apkJson(MIN - 1)], state: { level: 30 } });
      await sleep(3000);
      t.ok(await a.evaluate(() => mustUpdateApp()) && !(await shown(a)), 'the old APK is still on the website: play goes on');
      await a.ctx.close();
      // no answer (offline, the file is not there yet)
      const b = await t.phone({ url: file, clock: false, init: oldApp, routes: [noUpdate, ['https://omasmahjong.nl/apk.json*', r => r.fulfill({ status: 404, body: 'not found' })]], state: { level: 30 } });
      await sleep(3000);
      t.ok(!(await shown(b)), 'no apk.json: play goes on');
      await b.ctx.close();
      const c = await t.phone({ url: file, clock: false, init: oldApp, routes: [noUpdate, ['https://omasmahjong.nl/apk.json*', r => r.abort()]], state: { level: 30 } });
      await sleep(3000);
      t.ok(!(await shown(c)), 'no network: play goes on');
      await c.ctx.close();
      // in a level it waits until the level is left
      const g = await t.phone({ url: file, clock: false, init: oldApp, routes: [noUpdate, ['https://omasmahjong.nl/apk.json*', r => r.fulfill({ status: 404, body: '' })]], state: { level: 30 } });
      await sleep(1500);
      await startLevel(g, 5);
      await g.ctx.unroute('https://omasmahjong.nl/apk.json*');
      await g.ctx.route(...apkJson(MIN));
      await g.evaluate(() => { mustAsked = 0; return checkMustUpdate(); });
      t.ok(await g.evaluate(() => curScreen === 'game') && !(await shown(g)), 'during a level: nothing comes over the board');
      await g.evaluate(() => { show('home'); return checkMustUpdate(); });
      t.ok(await shown(g), 'once the level is left: the screen');
      await g.ctx.close();
      // who never sees it
      for (const [label, opts] of [['the new app (shellCode 123)', { url: file, init: newApp }], ['an app from Google Play', { url: file, init: playApp }], ['a browser', { init: oldApp }]]) {
        const p = await t.phone({ clock: false, routes: [noUpdate, apkJson(MIN + 5)], state: { level: 30 }, ...opts });
        await sleep(2500);
        t.ok(!(await p.evaluate(() => mustUpdateApp())) && !(await shown(p)), `${label}: never`);
        await p.ctx.close();
      }
      const off = await t.phone({ url: file, clock: false, init: () => { window.__app = { must: false }; window.Android = { vibrate() { } }; }, routes: [noUpdate, apkJson(MIN)], state: { level: 30 } });
      await sleep(2500);
      t.ok(!(await shown(off)), 'RULES.app.must off: no screen');
      await off.ctx.close();
    },
  },
  {
    name: 'must update: the number in the rules fits the APK of this release, and the website tells which APK it serves',
    async run(t, { ROOT }) {
      const rules = fs.readFileSync(path.join(ROOT, 'www', 'js', 'rules.js'), 'utf8'), man = fs.readFileSync(path.join(ROOT, 'android', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
      const min = +rules.match(/minShell: (\d+)/)[1], code = +man.match(/android:versionCode="(\d+)"/)[1];
      t.ok(min <= code + 1, 'RULES.app.minShell is not above the APK the next release makes (release.py adds 1 to versionCode): else every phone is locked for good', { min, code });
      const main = fs.readFileSync(path.join(ROOT, 'android', 'src', 'main', 'java', 'nl', 'oma', 'mahjong', 'MainActivity.java'), 'utf8');
      t.ok(/public int shellCode\(\) \{ return BuildConfig\.VERSION_CODE; \}/.test(main), 'the app tells its own number (Android.shellCode)');
      t.ok(/apk\.json/.test(fs.readFileSync(path.join(ROOT, 'tools', 'apk.yml'), 'utf8')) && /apk\.json/.test(fs.readFileSync(path.join(ROOT, 'website', 'build.js'), 'utf8'))
        && /"\/apk\.json"/.test(fs.readFileSync(path.join(ROOT, 'website', 'firebase.json'), 'utf8')), 'the APK workflow writes apk.json, the website build copies it, and the site lets the app read it');
    },
  },
];
