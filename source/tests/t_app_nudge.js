/* An Android app from before 2.01 (no Android.installer) is asked to install the new app over it (core/update.js
   appNudge): the icon, the name and the invite links only change with a new APK. Once, again after a week; never in
   a 2.01+ app or in a browser. */
'use strict';
const path = require('path');

const oldApp = () => { window.Android = { vibrate() { } }; };
const newApp = () => { window.Android = { vibrate() { }, installer() { return ''; } }; };

module.exports = [
  {
    name: 'app nudge: an old Android app is asked once to install the new app; a new app and a browser never',
    async run(t, { WWW, sleep, modal, click }) {
      const file = 'file://' + path.join(WWW, 'index.html'), noUpdate = [['**/version.json*', r => r.fulfill({ status: 404, body: '' })]];
      const p = await t.phone({ url: file, clock: false, init: oldApp, routes: noUpdate, state: { level: 30 } });
      await sleep(3500);
      const m = await modal(p);
      t.ok(m && /nieuwe Oma's Mahjong-app/.test(m.title) && /blijven gewoon bewaard/.test(m.text), 'the old app is asked', m);
      // the icon is inside the code (an old app's own files may not have it) and it shows
      t.ok(await p.evaluate(() => { const i = document.querySelector('#modal img'); return !!i && i.src.startsWith('data:image/') && i.complete && i.naturalWidth > 0; }), 'the icon shows without any file');
      t.ok(!(await p.evaluate(() => !!document.getElementById('loadErr'))), 'no load-error bar');
      t.ok(Number(await p.evaluate(() => S.appNudge)) > 0, 'remembered');
      const opened = [];
      await p.ctx.route('https://omasmahjong.nl/**', r => { opened.push(r.request().url()); r.fulfill({ status: 200, body: 'apk' }); });
      await click(p, '#anGo'); await sleep(800);
      t.ok(opened.some(u => u === 'https://omasmahjong.nl/Omajong.apk'), 'the button opens the APK on omasmahjong.nl', opened);
      await p.goto(file); await p.waitForFunction(() => window.__mjReady === true); await sleep(3500);
      t.ok(!/nieuwe Oma's Mahjong-app/.test(((await modal(p)) || {}).title || ''), 'not again the next start');
      t.ok(await p.evaluate(() => { S.appNudge = Date.now() - 8 * 864e5; return appNudgeDue(); }), 'again after a week while the app stays old');

      const q = await t.phone({ url: file, clock: false, init: newApp, routes: noUpdate, state: { level: 30 } });
      await sleep(3500);
      t.ok(!/nieuwe Oma's Mahjong-app/.test(((await modal(q)) || {}).title || '') && !(await q.evaluate(() => appNudgeDue())), 'a 2.01+ app is not asked');
      const w = await t.phone({ init: oldApp, state: { level: 30 } });
      t.ok(!(await w.evaluate(() => appNudgeDue())), 'a browser is not asked');
      // a picture that fails once the game runs leaves a gap, never the load-error bar (index.html, 2.01.3 hotfix)
      await w.evaluate(() => { const i = document.createElement('img'); i.src = 'icons/missing-picture.png'; document.body.appendChild(i); });
      await sleep(600);
      t.ok(!(await w.evaluate(() => !!document.getElementById('loadErr'))), 'a broken picture shows no load-error bar');
      t.eq([...p.errors, ...q.errors, ...w.errors], [], 'no page errors');
    },
  },
];
