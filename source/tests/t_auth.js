/* Invisible sign-in for the database lock (js/core/auth.js): every phone gets its own anonymous account,
   claims its player id once and sends its token with every database request. The player never sees it,
   and nothing breaks when Google cannot be reached. */
'use strict';
const { TODAY } = require('./lib');
const NOW = new Date(TODAY + 'T15:00:00').getTime();
const KEY = () => { window.__fbKey = 'test-key'; };
const PID = 'test-auth';

module.exports = [
  {
    name: 'auth: a phone signs in once, claims its player and sends its token',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: { pid: PID }, db, init: KEY });
      await p.evaluate(() => pushScore()); await sleep(300);
      t.eq(db.auth && db.auth.signUps, 1, 'one anonymous account');
      const owner = db.get('owners/' + PID);
      t.ok(owner && owner.uid === 'u1' && typeof owner.t === 'number' && owner.t > 0 && !('code' in owner), 'the player id is claimed with the server time (the fake database fills in .sv like Firebase)', owner);
      t.eq(db.get('pidOf/u1'), PID, 'and the account points back at the player');
      const score = db.log.filter(e => e.p === '/scores/' + PID && e.m === 'PUT').pop();
      t.ok(score && score.auth === 'tok-u1-1', 'the score is sent with the token', score && score.auth);
      await p.evaluate(() => { logEvt('open', {}); return flushLog(); });
      await sleep(400);
      const play = db.log.filter(e => e.p === '/plays/' + PID && e.m === 'POST').pop();
      t.ok(play && play.auth === 'tok-u1-1', 'play events carry the token too', play && play.auth);
      // a second start of the app keeps the same account and does not claim again
      const claims = db.log.filter(e => e.m === 'PATCH' && e.p === '/').length;
      await p.reload(); await p.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 });
      await p.evaluate(() => pushScore()); await sleep(300);
      t.eq(db.auth.signUps, 1, 'no new account after a restart');
      t.eq(db.log.filter(e => e.m === 'PATCH' && e.p === '/').length, claims, 'no second claim');
      t.eq(await p.evaluate(() => [Auth.uid(), Auth.owns(__mj.S.pid)]), ['u1', true], 'the account owns the player');
    },
  },
  {
    name: 'auth: an expired token is refreshed, not replaced by a new account',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({ scores: {} });
      const p = await t.phone({ state: { pid: PID }, db, init: KEY });
      await p.evaluate(() => pushScore()); await sleep(300);
      // the token runs out (an hour later)
      await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('omamj.auth')); a.exp = Date.now() - 1000; localStorage.setItem('omamj.auth', JSON.stringify(a)); });
      await p.reload(); await p.waitForFunction(() => window.__mjReady === true, null, { timeout: 8000 });
      await p.evaluate(() => pushScore()); await sleep(300);
      t.eq([db.auth.signUps, db.auth.refreshes > 0], [1, true], 'refreshed with the same account');
      const score = db.log.filter(e => e.p === '/scores/' + PID && e.m === 'PUT').pop();
      t.ok(score && /^tok-u1-[2-9]/.test(score.auth), 'the new token is used', score && score.auth);
    },
  },
  {
    name: 'auth: without Google the game plays and sends as before',
    async run(t, { FakeDB, sleep }) {
      const db = new FakeDB({ scores: {} });
      db.auth = { signUps: 0, refreshes: 0, fail: true, n: 0 };
      const p = await t.phone({ state: { pid: PID }, db, init: KEY });
      await p.evaluate(() => pushScore()); await sleep(300);
      t.ok(db.get('scores/' + PID), 'the score still arrives (without a token)');
      t.ok(!db.get('owners/' + PID), 'no claim without an account');
      // Google is back: the next request signs in (after the one-minute pause between tries)
      db.auth.fail = false;
      await p.clock.setFixedTime(NOW + 2 * 60000);
      await p.evaluate(() => pushScore()); await sleep(300);
      t.eq(db.get('owners/' + PID) && db.get('owners/' + PID).uid, 'u1', 'claimed once Google answers');
    },
  },
  {
    name: 'auth: a new phone takes over its player with the restore code',
    async run(t, { FakeDB, modal, click, sleep }) {
      const db = new FakeDB({
        scores: { 'test-restore': { name: 'Rashmi', avatar: '🌷', frame: 'none', level: 4, points: 3500, t: NOW - 9e6 } },
        plays: { 'test-restore': { a: { k: 'start', lv: 1, at: 1, t: NOW - 9e6 } } },
        owners: { 'test-restore': { uid: 'old-phone', t: NOW - 9e6 } },
        restoreCodes: { K7M2QX: { pid: 'test-restore', t: NOW - 60000 } },
      });
      const p = await t.phone({ state: { level: 1, name: undefined, pid: undefined, stars: {}, lvlPts: {} }, db, init: KEY });
      await p.evaluate(() => openSettings()); await sleep(200);
      await click(p, '#mRestore'); await sleep(200);
      await p.fill('#rcIn', 'K7M2QX');
      await click(p, '#rcGo'); await sleep(800);
      const m = await modal(p);
      t.ok(m && m.title.includes('Rashmi'), 'found through restoreCodes/', m);
      const owner = db.get('owners/test-restore');
      t.ok(owner && owner.uid === 'u1' && owner.code === 'K7M2QX', 'the new phone owns the player, proven by the code', owner);
      const order = db.log.map(e => e.p);
      t.ok(order.indexOf('/') < order.indexOf('/plays/test-restore'), 'claimed before reading the play log (only the owner may)', order);
      const loaded = p.waitForEvent('load', { timeout: 8000 });
      await click(p, '#rcYes');
      await loaded;
      await p.waitForFunction(() => window.__mjReady === true && __mj.S.pid === 'test-restore', null, { timeout: 8000 });
      await sleep(300);
      t.eq(await p.evaluate(() => [Auth.uid(), Auth.owns('test-restore')]), ['u1', true], 'same account after the reload, owning the player');
    },
  },
  {
    // The owner, 19 Dec 2026: "Can't make a family in the test app?". The test app's first builds (15 Dec) played in the
    // live area and claimed the player there; the phone remembered the claim, so it never claimed in test/ and every write
    // that needs the owner (making a family) was refused. A claim now counts only in the area it was made in.
    name: 'auth: the test app claims its player in its own area (test/), even when the phone claimed it in the live area before',
    async run(t, { FakeDB, sleep }) {
      const old = { tok: 'tok-u1-1', refresh: 'ref-u1', uid: 'u1', exp: NOW + 3600e3, claimed: PID };   // as the live-area builds left it
      const start = async testApp => {
        const db = new FakeDB({ scores: {} });
        const p = await t.phone({ state: { pid: PID }, db, init: ([old, testApp]) => {
          window.__fbKey = 'test-key'; localStorage.setItem('omamj.auth', JSON.stringify(old));
          if (testApp) { const ua = navigator.userAgent + ' OmaTestApp'; Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua }); }
        }, initArg: [old, testApp] });
        await p.evaluate(() => pushScore()); await sleep(400);
        return { db, p, claims: db.log.filter(e => e.m === 'PATCH' && /^\/(test\/)?$/.test(e.p)).map(e => e.p) };
      };
      const a = await start(true);
      t.eq(a.claims, ['/test/'], 'the test app claims once, in test/');
      t.eq([a.db.get('test/owners/' + PID)?.uid, a.db.get('test/pidOf/u1')], ['u1', PID], 'test/owners and test/pidOf are written');
      t.eq(await a.p.evaluate(pid => Auth.owns(pid), PID), true, 'and the account owns the player there');
      const b = await start(false);
      t.eq(b.claims, [], 'a live phone with the same claim does not claim again (nothing changes for players)');
    },
  },
];
