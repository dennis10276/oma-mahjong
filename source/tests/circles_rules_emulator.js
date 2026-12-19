/* The circle rules (firebase/rules_circles.js) on the real Firebase database emulator, localhost only.
   EMULATOR_JAR=/path/firebase-database-emulator-v4.11.2.jar node source/tests/circles_rules_emulator.js
   AREA=test node source/tests/circles_rules_emulator.js   the same inside the test app's area (firebase/rules_test.js)
   (the jar: https://storage.googleapis.com/firebase-preview-drop/emulator/firebase-database-emulator-v4.11.2.jar; needs java)
   The writes come from www/js/features/circles/circles.js, so this tests the game's own writes against the rules. */
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), net = require('net');
const { spawn } = require('child_process');
const C = require('../www/js/features/circles/circles.js');
const AdPlan = require('../www/js/features/ads/ads.js');
const root = path.resolve(__dirname, '..');
const AREA = process.env.AREA || '';   // e.g. AREA=test: run everything inside test/ (the test app's area)

const tok = uid => {
  const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  return b({ alg: 'none', typ: 'JWT' }) + '.' + b({ sub: uid, user_id: uid, iat: now, exp: now + 3600, aud: 'demo', iss: 'https://securetoken.google.com/demo', auth_time: now, firebase: { sign_in_provider: 'anonymous' } }) + '.';
};

async function main() {
  const jar = process.env.EMULATOR_JAR || path.join(root, 'build/toolchain/firebase-database-emulator-v4.11.2.jar');
  const port = await new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const base = `http://127.0.0.1:${port}`, ns = 'demo-circles';
  const proc = spawn(process.env.JAVA || 'java', ['-Duser.language=en', '-jar', jar, '--host', '127.0.0.1', '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; proc.stdout.on('data', b => { log += b; }); proc.stderr.on('data', b => { log += b; });
  // who: 'OWNER' = emulator owner (seeding), a pid = that player's phone, 'admin' = the owner's dashboard
  const call = async (p, method, body, who) => {
    // AREA=test: the same story inside the test app's area (firebase/rules_test.js); admins/ stays the real one
    if (AREA && !/^(\.settings|admins)(\/|$)/.test(p)) p = p ? `${AREA}/${p}` : AREA;
    const u = new URL(`${base}/${p}.json`); u.searchParams.set('ns', ns);
    const headers = {};
    if (who === 'OWNER') headers.Authorization = 'Bearer owner'; else if (who) u.searchParams.set('auth', tok('u-' + who));
    const r = await fetch(u, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10000) });
    return { status: r.status, text: await r.text() };
  };
  const ok = async (what, p, m, b, who) => { const r = await call(p, m, b, who); assert.equal(r.status, 200, `${what}: ${r.text}`); return r.text ? JSON.parse(r.text) : null; };
  const no = async (what, p, m, b, who) => { const r = await call(p, m, b, who); assert.notEqual(r.status, 200, `${what} should be refused`); };
  const patch = (w, who) => call('', 'PATCH', w, who);
  const okW = async (what, w, who) => { const r = await patch(w, who); assert.equal(r.status, 200, `${what}: ${r.text}`); };
  const noW = async (what, w, who) => { const r = await patch(w, who); assert.notEqual(r.status, 200, `${what} should be refused`); };
  const get = async p => JSON.parse((await call(p, 'GET', undefined, 'OWNER')).text);
  const score = (name, level) => ({ name, avatar: '🙂', points: level * 100, level, stars: 0 });
  try {
    let ready = false;
    for (let i = 0; i < 80; i++) { try { if ((await call('.settings/rules', 'GET', undefined, 'OWNER')).status === 200) { ready = true; break; } } catch (_) { } await new Promise(r => setTimeout(r, 150)); }
    assert.ok(ready, 'emulator did not start: ' + log.slice(-800));
    const rules = JSON.parse(fs.readFileSync(path.join(root, 'firebase/rules.json'), 'utf8'));
    await ok('rules', '.settings/rules', 'PUT', rules, 'OWNER');
    // the lock's part, seeded: each player owns their pid; the owner's dashboard is admin
    const players = { ann: 12, bob: 5, cas: 3, dan: 30, eve: 8, fay: 80, gus: 86 };
    const seed = { admins: { 'u-admin': true }, owners: {}, pidOf: {}, scores: {} };
    for (const [p, lv] of Object.entries(players)) { seed.owners[p] = { uid: 'u-' + p, t: 1 }; seed.pidOf['u-' + p] = p; seed.scores[p] = { ...score(p, lv), t: 1 }; }
    for (const [k, v] of Object.entries(seed)) await ok('seed ' + k, k, 'PUT', v, 'OWNER');

    // ---- the counter to 500 ----
    await noW('bob below level 10 takes a seat', C.seatWrite({ count: 0 }, 'bob'), 'bob');
    await noW('ann takes seat 2 while 1 is free', { 'founders/count': 2, 'founders/seats/2': 'ann', 'founders/of/ann': 2 }, 'ann');
    await noW('ann takes a seat for dan', C.seatWrite({ count: 0 }, 'dan'), 'ann');
    await okW('ann takes seat 1', C.seatWrite({ count: 0 }, 'ann'), 'ann');
    await noW('ann takes a second seat', C.seatWrite({ count: 1 }, 'ann'), 'ann');
    await okW('dan takes seat 2', C.seatWrite({ count: 1 }, 'dan'), 'dan');
    assert.equal(await ok('count is public', 'founders/count', 'GET', undefined, 'bob'), 2);
    await no('seats are not public', 'founders/seats', 'GET', undefined, 'bob');
    await no('a seat cannot be taken over', 'founders/seats/1', 'PUT', 'bob', 'bob');

    // ---- starting circles ----
    const now = Date.now();
    const A = 'cann', codeA = 'ANNKADE2';
    await noW('bob starts a founder circle without a seat', C.createWrite({ cid: 'cbob', name: 'Bob', pid: 'bob', score: score('bob', 5), kind: 'founder', code: 'BBBKADE2', now }), 'bob');
    await noW('ann starts a circle in dan\'s name', C.createWrite({ cid: A, name: 'Familie', pid: 'dan', score: score('dan', 30), kind: 'extra', code: codeA, now }), 'ann');
    await okW('ann starts her free circle', C.createWrite({ cid: A, name: 'Familie', pid: 'ann', score: score('ann', 12), kind: 'founder', code: codeA, now }), 'ann');
    await noW('ann starts a second free circle', C.createWrite({ cid: 'cann2', name: 'Werk', pid: 'ann', score: score('ann', 12), kind: 'founder', code: 'ANNKADE3', now }), 'ann');
    // a phone whose clock runs ahead (the owner's phone, 19 Dec 2026): the phone's own time is refused, the game sends the
    // database clock ({'.sv': 'timestamp'}, t_server_time.js), so its family goes through
    const ahead = C.createWrite({ cid: 'cann2', name: 'Werk', pid: 'ann', score: score('ann', 12), kind: 'extra', code: 'ANNKADE3' });
    await noW('a family stamped with a phone clock 60 s ahead', { ...ahead, 'circles/cann2/t': now + 60000, 'invites/ANNKADE3': { ...ahead['invites/ANNKADE3'], t: now + 60000 } }, 'ann');
    await okW('ann starts an extra circle (Familiepas later)', ahead, 'ann');
    // the 2.01 free launch: a 'launch' family (free for good) only while fewer than 500 places are taken
    await okW('eve starts a launch family before place 250', C.createWrite({ cid: 'ceve', name: 'Bridge', pid: 'eve', score: score('eve', 8), kind: 'launch', code: 'EVEKADE2', now }), 'eve');
    await ok('the counter at 250 (test)', 'founders/count', 'PUT', 250, 'OWNER');
    await noW('no launch family after place 250', C.createWrite({ cid: 'ceve2', name: 'Werk', pid: 'eve', score: score('eve', 8), kind: 'launch', code: 'EVEKADE3', now }), 'eve');
    await ok('the counter back', 'founders/count', 'PUT', 2, 'OWNER');
    for (const p of ['circles/ceve', 'myCircles/eve', 'invites/EVEKADE2']) await ok('clean up ' + p, p, 'DELETE', undefined, 'OWNER');
    await no('a phone cannot set the pass', `circles/cann2/pass`, 'PUT', { until: now + 1e10, by: 'x' }, 'ann');
    await ok('the server (admin) sets the pass', `circles/cann2/pass`, 'PUT', { until: now + 1e10, by: 'play' }, 'admin');

    // ---- invites and joining ----
    const c = () => get('circles/' + A);
    await okW('bob joins with the invite', C.joinWrite({ cid: A, c: await c(), pid: 'bob', score: score('bob', 5), code: codeA, now }), 'bob');
    await no('eve cannot read the circle', 'circles/' + A, 'GET', undefined, 'eve');
    await no('eve cannot read its members', `circles/${A}/members`, 'GET', undefined, 'eve');
    assert.equal(await ok('eve reads its name before joining', `circles/${A}/name`, 'GET', undefined, 'eve'), 'Familie');
    assert.equal(await ok('eve reads its number of players', `circles/${A}/n`, 'GET', undefined, 'eve'), 2);
    await no('nobody lists all invites', 'invites', 'GET', undefined, 'eve');
    await ok('an invite with the inviter\'s name', 'invites/BBBKADE4', 'PUT', { cid: A, by: 'bob', bn: 'Bob', t: { '.sv': 'timestamp' } }, 'bob');
    assert.ok((await ok('bob reads the circle', 'circles/' + A, 'GET', undefined, 'bob')).members.ann, 'ann in bob\'s circle');
    await noW('cas joins with a wrong code', C.joinWrite({ cid: A, c: await c(), pid: 'cas', score: score('cas', 3), code: 'WRANGCD2', now }), 'cas');
    await noW('cas joins without raising n', { ...C.joinWrite({ cid: A, c: await c(), pid: 'cas', score: score('cas', 3), code: codeA, now }), [`circles/${A}/n`]: 2 }, 'cas');
    await noW('cas puts eve in', C.joinWrite({ cid: A, c: await c(), pid: 'eve', score: score('eve', 8), code: codeA, now }), 'cas');
    await okW('cas joins', C.joinWrite({ cid: A, c: await c(), pid: 'cas', score: score('cas', 3), code: codeA, now }), 'cas');
    await no('eve makes an invite for ann\'s circle', 'invites/EVEKADE2', 'PUT', { cid: A, by: 'eve', t: now }, 'eve');
    await ok('bob makes an invite for his circle', 'invites/BBBKADE3', 'PUT', { cid: A, by: 'bob', t: now }, 'bob');
    await okW('bob updates his card', C.cardWrite([A], 'bob', { level: 6, points: 650 }), 'bob');
    await noW('bob updates cas\'s card', C.cardWrite([A], 'cas', { level: 99 }), 'bob');
    await noW('bob changes when he joined', { [`circles/${A}/members/bob/j`]: 1 }, 'bob');
    // full: admin shrinks the cap to the member count
    await ok('admin sets cap 3', `circles/${A}/cap`, 'PUT', 3, 'admin');
    await noW('eve joins a full circle', C.joinWrite({ cid: A, c: await c(), pid: 'eve', score: score('eve', 8), code: codeA, now }), 'eve');
    await ok('admin sets cap 8', `circles/${A}/cap`, 'PUT', 8, 'admin');
    await no('bob raises the cap', `circles/${A}/cap`, 'PUT', 10, 'bob');

    // ---- the inviter's bonus: cas (invited) starts his own circle ----
    const B = 'ccas', fromA = await c();
    const start = { ...C.createWrite({ cid: B, name: 'Cas', pid: 'cas', score: score('cas', 3), kind: 'extra', from: A, code: 'CASKADE2', now }),
      ...C.bonusWrite({ from: fromA, fromCid: A, pid: 'cas', cid: B }) };
    await okW('cas starts a circle, ann\'s circle gets 2 places', start, 'cas');
    assert.equal((await c()).cap, 10);
    const B2 = 'ccas2';
    await noW('the bonus only once', { ...C.createWrite({ cid: B2, name: 'Cas 2', pid: 'cas', score: score('cas', 3), kind: 'extra', from: A, code: 'CASKADE3', now }),
      [`circles/${A}/bonus/cas`]: B2, [`circles/${A}/lastBonus`]: 'cas', [`circles/${A}/cap`]: 12 }, 'cas');
    await noW('ann gives her own circle a bonus', { [`circles/${A}/bonus/ann`]: 'cann2', [`circles/${A}/lastBonus`]: 'ann', [`circles/${A}/cap`]: 12 }, 'ann');

    // ---- the free week ----
    await ok('a member starts the free week', `circles/${B}/trial/start`, 'PUT', { '.sv': 'timestamp' }, 'cas');
    await no('nobody restarts it', `circles/${B}/trial/start`, 'PUT', { '.sv': 'timestamp' }, 'cas');

    // ---- hearts messages, blocks, reports ----
    const msg = (from, cc) => ({ k: 'msg', t: now, from, name: from, c: cc, m0: 'Goed bezig!' });
    await ok('bob sends ann a message', 'msgs/ann/m1', 'PUT', msg('bob', A), 'bob');
    await no('bob sends as cas', 'msgs/ann/m2', 'PUT', msg('cas', A), 'bob');
    await no('eve (no shared circle) sends ann a message', 'msgs/ann/m3', 'PUT', msg('eve', A), 'eve');
    await no('bob reads ann\'s messages', 'msgs/ann', 'GET', undefined, 'bob');
    assert.ok((await ok('ann reads her messages', 'msgs/ann', 'GET', undefined, 'ann')).m1);
    await ok('ann blocks bob', 'blocks/ann/bob', 'PUT', now, 'ann');
    await no('blocked bob cannot send', 'msgs/ann/m4', 'PUT', msg('bob', A), 'bob');
    await no('bob reads ann\'s blocks', 'blocks/ann', 'GET', undefined, 'bob');
    await ok('ann deletes a message', 'msgs/ann/m1', 'DELETE', undefined, 'ann');
    await ok('ann reports bob', 'reports/r1', 'PUT', { by: 'ann', about: 'bob', what: 'message', text: 'rude', cid: A, t: now }, 'ann');
    await no('a report in someone else\'s name', 'reports/r2', 'PUT', { by: 'cas', about: 'bob', what: 'name', t: now }, 'ann');
    await no('ann reads reports', 'reports', 'GET', undefined, 'ann');
    await no('ann changes her report', 'reports/r1/text', 'PUT', 'x', 'ann');
    assert.ok((await ok('the dashboard reads reports', 'reports', 'GET', undefined, 'admin')).r1);

    // ---- leaving, removing, handing over ----
    await noW('bob removes cas (not the owner)', C.leaveWrite({ cid: A, c: await c(), pid: 'cas', by: 'bob' }), 'bob');
    await okW('ann removes cas', C.leaveWrite({ cid: A, c: await c(), pid: 'cas', by: 'ann' }), 'ann');
    assert.equal((await c()).n, 2);
    await okW('ann leaves, bob becomes owner', C.leaveWrite({ cid: A, c: await c(), pid: 'ann' }), 'ann');
    assert.equal((await c()).owner, 'bob');
    await okW('bob leaves last, the circle closes', C.leaveWrite({ cid: A, c: await c(), pid: 'bob' }), 'bob');
    assert.equal(await c(), null);

    // ---- today's players: the legacy circle, only the owner puts players in and out ----
    const L = 'cfamily';
    await ok('admin makes the family circle', 'circles/' + L, 'PUT', { name: 'Familie', owner: 'dan', kind: 'legacy', cap: 8, n: 2, t: now,
      members: { dan: { ...score('dan', 30), j: 30, t: now }, eve: { ...score('eve', 8), j: 8, t: now } } }, 'admin');
    await okW('eve updates her card in the family circle', C.cardWrite([L], 'eve', { level: 9 }), 'eve');
    await no('dan makes an invite for the family circle', 'invites/DANKADE2', 'PUT', { cid: L, by: 'dan', t: now }, 'dan');
    await ok('admin makes an invite (never used by phones)', 'invites/DANKADE3', 'PUT', { cid: L, by: 'dan', t: now }, 'admin');
    await noW('bob joins the family circle even with a code', C.joinWrite({ cid: L, c: await get('circles/' + L), pid: 'bob', score: score('bob', 6), code: 'DANKADE3', now }), 'bob');
    await noW('dan (owner) removes eve', C.leaveWrite({ cid: L, c: await get('circles/' + L), pid: 'eve', by: 'dan' }), 'dan');
    await okW('admin puts bob in', { [`circles/${L}/members/bob`]: { ...score('bob', 6), j: 6, t: now }, [`circles/${L}/n`]: 3 }, 'admin');
    await okW('eve leaves herself (delete my data)', C.leaveWrite({ cid: L, c: await get('circles/' + L), pid: 'eve' }), 'eve');

    // ---- ads: a friend's month without ads (fay was invited by ann, wins level 85) ----
    await ok('seed the gift circle', 'circles/cgift', 'PUT', { name: 'Vrienden', owner: 'ann', kind: 'extra', cap: 8, n: 3, t: now,
      members: { ann: { ...score('ann', 120), j: 100, t: now }, fay: { ...score('fay', 86), j: 1, t: now, via: 'GFTKADE2' }, gus: { ...score('gus', 86), j: 1, t: now } } }, 'OWNER');
    await ok('seed the invite', 'invites/GFTKADE2', 'PUT', { cid: 'cgift', by: 'ann', t: now }, 'OWNER');
    await ok('seed fay at 84', 'scores/fay/level', 'PUT', 85, 'OWNER');
    const gift = AdPlan.giftWrite({ me: 'fay', by: 'ann', code: 'GFTKADE2' });
    await noW('fay before winning 85', gift, 'fay');
    await ok('fay wins 85', 'scores/fay/level', 'PUT', 86, 'fay');
    await noW('ann writes the gift for herself', gift, 'ann');
    await noW('gus (not invited with that code) claims it', AdPlan.giftWrite({ me: 'gus', by: 'ann', code: 'GFTKADE2' }), 'gus');
    await noW('fay names someone else as inviter', AdPlan.giftWrite({ me: 'fay', by: 'bob', code: 'GFTKADE2' }), 'fay');
    await okW('fay gives both a month', gift, 'fay');
    await noW('only once', gift, 'fay');
    assert.equal(await ok('ann reads her gifts', 'adGifts/ann/fay', 'GET', undefined, 'ann'), 'GFTKADE2');
    await no('bob reads ann\'s gifts', 'adGifts/ann', 'GET', undefined, 'bob');
    await no('ann writes her own solo pass', 'adFree/ann', 'PUT', { until: now + 1e10 }, 'ann');
    await ok('the server (admin) writes it', 'adFree/ann', 'PUT', { until: now + 1e10, src: 'play' }, 'admin');
    assert.ok((await ok('ann reads hers', 'adFree/ann', 'GET', undefined, 'ann')).until > now);
    await no('bob reads ann\'s', 'adFree/ann', 'GET', undefined, 'bob');

    // ---- delete my data: the queue for the nightly job ----
    await ok('cas asks for deletion', 'deletions/cas', 'PUT', { '.sv': 'timestamp' }, 'cas');
    await no('cas asks for deletion of bob', 'deletions/bob', 'PUT', { '.sv': 'timestamp' }, 'cas');
    // only the admin approves (owner, 18 Dec 2026: "would need a click from me the developer")
    await no('cas approves her own request', 'deletions/cas', 'PUT', { t: now, ok: now }, 'cas');
    await no('dan asks with an approval already in it', 'deletions/dan', 'PUT', { t: now, ok: now }, 'dan');
    await ok('the admin approves', 'deletions/cas', 'PUT', { t: now, ok: { '.sv': 'timestamp' } }, 'admin');
    await no('the admin writes an approval without a time', 'deletions/cas', 'PUT', { t: now }, 'admin');
    await no('cas changes the answer', 'deletions/cas/ok', 'PUT', now, 'cas');
    await ok('cas reads her answer', 'deletions/cas', 'GET', undefined, 'cas');
    await ok('the admin turns a request down', 'deletions/cas', 'DELETE', undefined, 'admin');
    // "someone passed you" seintjes: the phone keeps its own push address; nobody else reads or writes it
    await ok('cas registers her phone for passed seintjes', 'push/cas', 'PATCH', { tok: 'fcm-token-cas', lang: 'nl', min: 1170, up: (1 << 22) | (1 << 23), tz: -60, t: now }, 'cas');
    await no('bob reads cas\'s push address', 'push/cas', 'GET', undefined, 'bob');
    await no('bob writes cas\'s push address', 'push/cas', 'PATCH', { tok: 'mine' }, 'bob');
    await no('a field the server does not know', 'push/cas', 'PATCH', { x: 1 }, 'cas');
    await no('a time of day that does not exist', 'push/cas', 'PATCH', { min: 1440 }, 'cas');
    await no('an hour bit past 23', 'push/cas', 'PATCH', { up: 1 << 24 }, 'cas');
    await ok('cas reads her own', 'push/cas', 'GET', undefined, 'cas');
    await ok('the admin reads it', 'push/cas', 'GET', undefined, 'admin');
    await ok('cas switches passed seintjes off', 'push/cas', 'DELETE', undefined, 'cas');

    // ---- Daag iemand uit (circles/challenge.js): the sender makes it, others add only their own win, the sender reads them ----
    const CH = 'KX7P2QRM', chal = { by: 'ann', bn: 'Ann', lv: 60, s: 161, t: { '.sv': 'timestamp' }, ic: 'FAM2CDE3', b: JSON.stringify({ t: [[0, 0, 0], [2, 0, 0]], f: [1, 1] }), z: 1 };
    await no('bob makes a challenge in ann\'s name', 'challenges/' + CH, 'PUT', { ...chal }, 'bob');
    await no('a challenge with a bad code', 'challenges/abc', 'PUT', { ...chal }, 'ann');
    await no('a challenge without its board', 'challenges/' + CH, 'PUT', { ...chal, b: undefined }, 'ann');
    await no('a board that is far too big', 'challenges/' + CH, 'PUT', { ...chal, b: 'x'.repeat(12001) }, 'ann');
    await ok('ann makes her challenge', 'challenges/' + CH, 'PUT', { ...chal }, 'ann');
    await no('ann writes over it', 'challenges/' + CH, 'PUT', { ...chal, lv: 61 }, 'ann');
    await ok('bob reads who, the level and the time', 'challenges/' + CH + '/lv', 'GET', undefined, 'bob');
    await ok('bob reads the time to beat', 'challenges/' + CH + '/s', 'GET', undefined, 'bob');
    await no('bob reads the whole challenge (with the results)', 'challenges/' + CH, 'GET', undefined, 'bob');
    await ok('bob adds his win', `challenges/${CH}/r/bob`, 'PUT', { n: 'Bob', s: 95, t: { '.sv': 'timestamp' } }, 'bob');
    await no('bob writes cas\'s result', `challenges/${CH}/r/cas`, 'PUT', { n: 'Cas', s: 300, t: { '.sv': 'timestamp' } }, 'bob');
    await no('bob adds more than his name and time', `challenges/${CH}/r/bob`, 'PUT', { n: 'Bob', s: 95, t: { '.sv': 'timestamp' }, x: 1 }, 'bob');
    await no('bob changes ann\'s time', `challenges/${CH}/s`, 'PUT', 1, 'bob');
    await no('cas reads bob\'s result', `challenges/${CH}/r`, 'GET', undefined, 'cas');
    await ok('bob reads his own result', `challenges/${CH}/r/bob`, 'GET', undefined, 'bob');
    assert.equal((await ok('ann reads the results', `challenges/${CH}/r`, 'GET', undefined, 'ann')).bob.s, 95);
    await ok('ann lowers her own time', `challenges/${CH}/s`, 'PUT', 140, 'ann');
    await no('ann raises it again', `challenges/${CH}/s`, 'PUT', 150, 'ann');
    await ok('bob reads the board', 'challenges/' + CH + '/b', 'GET', undefined, 'bob');
    await no('ann changes the board', `challenges/${CH}/b`, 'PUT', 'x', 'ann');
    await no('ann changes the level', `challenges/${CH}/lv`, 'PUT', 61, 'ann');
    await no('a result on a challenge that does not exist', 'challenges/ZZZZZZZZ/r/bob', 'PUT', { n: 'Bob', s: 95, t: { '.sv': 'timestamp' } }, 'bob');
    await ok('the admin removes it (delete my data)', 'challenges/' + CH, 'DELETE', undefined, 'admin');
    console.log('PASS: circle rules hold on the Firebase emulator (counter, circles, invites, bonus, free week, messages, blocks, reports, legacy circle, ad gifts, deletion queue, push addresses, challenges).');
  } finally { proc.kill(); }
}
main().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
