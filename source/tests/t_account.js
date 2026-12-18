/* Google login (features/account/account.js, Auth.google in core/auth.js): Google is linked to the invisible account a
   phone already has, so the player keeps its id and everything in the database; the same Google account on another
   phone brings that player back. Off while GOOGLE_CLIENT_ID is ''. */
'use strict';
const { TODAY } = require('./lib');
const NOW = new Date(TODAY + 'T15:00:00').getTime();
const PID = 'test-glogin';
const jwt = o => ['e30', Buffer.from(JSON.stringify(o)).toString('base64url'), 'sig'].join('.');
const GTOK = jwt({ sub: 'g-111', email: 'oma@example.com' });
// the Android app: a stub of window.Android whose Credential Manager hands out GTOK (or what the test sets)
const APP = tok => { window.__fbKey = 'test-key'; window.__gClient = 'client-1.apps.googleusercontent.com';
  window.__gTok = tok; window.__gAsked = [];
  window.Android = { vibrate() { }, passConnect() { }, passOwned() { }, passBuy() { },
    googleSignIn(c, m) { window.__gAsked.push([c, m]); setTimeout(() => window.googleEvent(JSON.stringify(window.__gTok ? { type: 'token', token: window.__gTok } : { type: 'cancel' })), 30); } }; };
const WEB = () => { window.__fbKey = 'test-key'; window.__gClient = 'client-1.apps.googleusercontent.com'; };

module.exports = [
  {
    name: 'account: the app offers Google once and links it to the same account and player',
    async run(t, { FakeDB, click, sleep }) {
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: { pid: PID, level: 6 }, db, init: APP, initArg: GTOK });
      await p.evaluate(() => pushScore()); await sleep(400);
      t.eq(db.get('owners/' + PID) && db.get('owners/' + PID).uid, 'u1', 'claimed by the anonymous account first');
      await p.evaluate(() => { __mj.show('home'); maybeOfferGoogle(); }); await sleep(200);
      t.ok(await p.$('#gGo'), 'the offer is on screen');
      t.ok(await p.evaluate(() => !!__mj.S.gOffer), 'and is remembered (only once)');
      await click(p, '#gGo'); await sleep(700);
      t.eq(await p.evaluate(() => window.__gAsked), [['client-1.apps.googleusercontent.com', 'button']], 'the app was asked for a Google token with the web client id');
      t.eq(await p.evaluate(() => [Auth.uid(), Auth.linked(), Auth.googleEmail(), __mj.S.pid]), ['u1', true, 'oma@example.com', PID], 'same account, same player, now with Google');
      t.eq(db.auth.links && db.auth.links['g-111'], 'u1', 'Google is linked to the anonymous account (not a new one)');
      t.eq(db.get('owners/' + PID).uid, 'u1', 'the player id still belongs to that account');
      t.ok(!JSON.stringify(db.data).includes('oma@example.com'), 'the e-mail address is never written to the database');
      t.ok(await p.evaluate(() => !(document.querySelector('#modal:not(.hidden) #gGo'))), 'the pop-up closed');
      await p.evaluate(() => openSettings()); await sleep(200);
      t.ok(/Google/.test(await p.evaluate(() => document.querySelector('.g-saved')?.textContent || '')), 'settings say it is saved with Google');
      t.eq(await p.evaluate(() => maybeOfferGoogle()), false, 'no second offer');
    },
  },
  {
    name: 'account: the same Google account on a new phone brings the player back (after a yes)',
    async run(t, { FakeDB, click, sleep }) {
      const db = new FakeDB({
        scores: { 'test-old': { name: 'Rashmi', avatar: '🌷', frame: 'none', level: 41, points: 9000, t: NOW - 9e6 } },
        plays: { 'test-old': { a: { k: 'end', r: 'win', lv: 40, st: 3, sc: 500, t: NOW - 9e6 } } },
        owners: { 'test-old': { uid: 'u9', t: NOW - 9e6 } },
        pidOf: { u9: 'test-old' },
      });
      db.auth = { signUps: 0, refreshes: 0, fail: false, n: 0, links: { 'g-111': 'u9' } };
      const p = await t.phone({ state: { pid: 'test-new', level: 3 }, db, init: APP, initArg: GTOK });
      await p.evaluate(() => pushScore()); await sleep(400);
      await p.evaluate(() => { googleLogin(null); }); await sleep(900);
      t.ok(/Rashmi/.test(await p.evaluate(() => document.querySelector('#modalBox h2')?.textContent || '')), 'asks to continue as the Google account\'s player');
      t.eq(await p.evaluate(() => Auth.uid()), 'u1', 'nothing switched before the yes');
      await click(p, '#gsYes');
      await p.waitForFunction(() => window.__mjReady === true && window.__mj && __mj.S.pid === 'test-old', null, { timeout: 8000 }); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.pid, __mj.S.name, __mj.S.level >= 41, Auth.uid(), Auth.owns('test-old')]), ['test-old', 'Rashmi', true, 'u9', true], 'the phone plays as that player now, on its account');
    },
  },
  {
    name: 'account: "no" keeps this phone\'s player and does not link Google',
    async run(t, { FakeDB, click, sleep }) {
      const db = new FakeDB({ scores: { 'test-old': { name: 'Rashmi', avatar: '🌷', level: 41, points: 9000, t: NOW } }, owners: { 'test-old': { uid: 'u9', t: NOW } }, pidOf: { u9: 'test-old' } });
      db.auth = { signUps: 0, refreshes: 0, fail: false, n: 0, links: { 'g-111': 'u9' } };
      const p = await t.phone({ state: { pid: 'test-new', level: 7 }, db, init: APP, initArg: GTOK });
      await p.evaluate(() => pushScore()); await sleep(400);
      await p.evaluate(() => { googleLogin(null); }); await sleep(900);
      await click(p, '#gsNo'); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.pid, __mj.S.level, Auth.uid(), Auth.linked()]), ['test-new', 7, 'u1', false], 'nothing changed');
    },
  },
  {
    name: 'account: a cancelled Google sheet changes nothing and the game goes on',
    async run(t, { FakeDB, click, sleep }) {
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: { pid: PID, level: 6 }, db, init: APP, initArg: '' });
      await p.evaluate(() => { __mj.show('home'); maybeOfferGoogle(); }); await sleep(200);
      await click(p, '#gGo'); await sleep(500);
      t.eq(await p.evaluate(() => Auth.linked()), false, 'not linked');
      await click(p, '#gLater'); await sleep(200);
      t.ok(await p.evaluate(() => modalFree()), 'the offer can be put off');
    },
  },
  {
    name: 'account: with ACCOUNT.need "circles" the app asks for Google before the circles',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: { pid: PID, level: 12 }, db, init: APP, initArg: GTOK });
      await p.evaluate(() => { ACCOUNT.need = 'circles'; openCircles(); }); await sleep(200);
      t.ok(await p.$('#gGo'), 'Google first');
      await p.click('#gGo'); await sleep(900);
      t.ok(await p.evaluate(() => Auth.linked() && !!document.querySelector('#ciNew')), 'then the circles open');
    },
  },
  {
    name: 'account: a browser comes back from Google with a token and links it',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: { pid: PID, level: 4 }, db, init: WEB });
      await p.evaluate(() => pushScore()); await sleep(400);
      t.ok(await p.evaluate(() => googleOn() && !gApp()), 'Google login is on in the browser');
      // what googleToken() leaves behind before it goes to Google
      const tok = jwt({ sub: 'g-222', email: 'web@example.com', nonce: 'n-1' });
      await p.evaluate(() => localStorage.setItem('omamj.glogin', JSON.stringify({ state: 's-1', nonce: 'n-1', t: Date.now() })));
      await p.goto(new URL('#id_token=' + tok + '&state=s-1', p.url().split('#')[0]).href);
      await p.reload();
      await p.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 }); await sleep(1200);
      t.eq(await p.evaluate(() => [Auth.uid(), Auth.linked(), location.hash]), ['u1', true, ''], 'linked, and the token is gone from the address');
      // a token with the wrong state is ignored
      await p.evaluate(() => localStorage.setItem('omamj.glogin', JSON.stringify({ state: 's-2', nonce: 'n-2', t: Date.now() })));
      const before = db.auth.idp;
      await p.goto(new URL('#id_token=' + jwt({ sub: 'g-333', nonce: 'n-2' }) + '&state=WRONG', p.url().split('#')[0]).href); await p.reload();
      await p.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 }); await sleep(1000);
      t.eq(db.auth.idp, before, 'a token that was not asked for is never sent to Firebase');
    },
  },
  {
    name: 'account: "delete my data" deletes the sign-in account too',
    async run(t, { FakeDB, click, sleep }) {
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: { pid: PID, level: 6 }, db, init: APP, initArg: GTOK });
      await p.evaluate(() => pushScore()); await sleep(400);
      await p.evaluate(() => googleLogin(null)); await sleep(700);
      await p.evaluate(() => removeOwnData());   // (after the owner approved "delete my data", t_circles.js)
      t.eq(db.auth.deleted, ['u1'], 'the Firebase account u1 is deleted (with its Google link)');
      t.eq(await p.evaluate(() => [Auth.uid(), Auth.linked()]), ['', false], 'the phone forgets it');
    },
  },
  {
    name: 'account: without a client id there is no Google anywhere',
    async run(t, { FakeDB, sleep }) {
      const p = await t.phone({ state: { pid: PID, level: 6 }, init: () => { window.__fbKey = 'test-key'; window.__gClient = ''; } });
      t.eq(await p.evaluate(() => [googleOn(), maybeOfferGoogle()]), [false, false], 'off');
      await p.evaluate(() => openSettings()); await sleep(200);
      t.ok(!(await p.$('#mGoogle')), 'no settings button');
    },
  },
];
