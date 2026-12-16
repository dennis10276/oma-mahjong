/* The Android test app ("Omajong test"): plays in its own corner of the database (test/), as a brand-new player with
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
];
