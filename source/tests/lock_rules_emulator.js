#!/usr/bin/env node
/* Checks the database lock rules (source/firebase/rules.json and rules-transition.json) in the Firebase
   Realtime Database emulator, without touching the real database.

     EMULATOR_JAR=/path/firebase-database-emulator-v4.11.2.jar node source/tests/lock_rules_emulator.js

   The jar: https://storage.googleapis.com/firebase-preview-drop/emulator/firebase-database-emulator-v4.11.2.jar
   (needs Java). Players sign in the way the game does: a token in ?auth=. The emulator accepts unsigned tokens. */
'use strict';
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs');

const JAR = process.env.EMULATOR_JAR;
if (!JAR) { console.error('set EMULATOR_JAR'); process.exit(2); }
const PORT = 9400 + Math.floor(Math.random() * 500), NS = 'oma-mahjong-default-rtdb';
const BASE = `http://127.0.0.1:${PORT}`;
const RULES = path.join(__dirname, '..', 'firebase');

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = uid => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: uid, user_id: uid, aud: 'oma-mahjong', iss: 'https://securetoken.google.com/oma-mahjong', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600, firebase: { sign_in_provider: 'anonymous' } })}.`;

async function req(who, method, p, body) {
  const q = new URLSearchParams({ ns: NS });
  const headers = { 'Content-Type': 'application/json' };
  if (who === 'owner') headers.Authorization = 'Bearer owner';     // the emulator's all-powerful key (setup only)
  else if (who) q.set('auth', token(who));
  const r = await fetch(`${BASE}/${p}.json?${q}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch (e) { }
  return { ok: r.ok, status: r.status, json };
}
const get = (who, p) => req(who, 'GET', p), put = (who, p, b) => req(who, 'PUT', p, b), post = (who, p, b) => req(who, 'POST', p, b),
  patch = (who, p, b) => req(who, 'PATCH', p, b), del = (who, p) => req(who, 'DELETE', p);
const TS = { '.sv': 'timestamp' };

let fails = 0, passes = 0;
async function expect(name, promise, want) {
  const r = await promise;
  if (r.ok === want) passes++;
  else { fails++; console.log(`  FAIL ${name}: expected ${want ? 'allowed' : 'refused'}, got ${r.status} ${JSON.stringify(r.json)}`); }
  return r;
}
async function loadRules(file) {
  const rules = fs.readFileSync(path.join(RULES, file), 'utf8');
  const r = await fetch(`${BASE}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: rules });
  if (!r.ok) throw new Error(`${file} refused by the emulator: ${await r.text()}`);
  await req('owner', 'PUT', '', null);   // empty database
}
const claim = (uid, pid, extra = {}) => patch(uid, '', { [`owners/${pid}`]: { uid, t: TS, ...extra }, [`pidOf/${uid}`]: pid });
const score = (name, level = 5) => ({ name, avatar: '🙂', points: 10, level, t: Date.now() });
const event = (k = 'start') => ({ k, t: Date.now(), lv: 5 });

async function strict() {
  console.log('strict rules (rules.json)');
  await loadRules('rules.json');
  await put('owner', 'admins/dennis', true);

  // nobody signed in: nothing
  await expect('anonymous visitor reads scores', get(null, 'scores'), false);
  await expect('anonymous visitor writes a score', put(null, 'scores/pA', score('A')), false);
  await expect('anonymous visitor reads plays', get(null, 'plays'), false);

  // claiming player ids
  await expect('A claims pA', claim('ua', 'pA'), true);
  await expect('B claims pA too', claim('ub', 'pA'), false);
  await expect('B claims pB', claim('ub', 'pB'), true);
  await expect('B claims pX for someone else', patch('ub', '', { 'owners/pX': { uid: 'ua', t: TS } }), false);
  await expect('B points pidOf at a player it does not own', put('ub', 'pidOf/ub', 'pA'), false);
  await expect('B reads its own pidOf', get('ub', 'pidOf/ub'), true);
  await expect('B reads A\'s pidOf', get('ub', 'pidOf/ua'), false);
  await expect('claim with a made-up time', patch('uc', '', { 'owners/pC': { uid: 'uc', t: 5 } }), false);

  // scores
  await expect('A writes its score', put('ua', 'scores/pA', score('A')), true);
  await expect('A updates its presence', patch('ua', 'scores/pA', { online: Date.now(), t: Date.now() }), true);
  await expect('B overwrites A\'s score', put('ub', 'scores/pA', score('A', 999)), false);
  await expect('B reads the ranking', get('ub', 'scores'), true);
  await expect('unclaimed player writes a score', put('uz', 'scores/pZ', score('Z')), false);

  // play log
  const ev = await expect('A logs a play', post('ua', 'plays/pA', event()), true);
  await expect('B logs into A\'s play log', post('ub', 'plays/pA', event()), false);
  await expect('A changes a logged play', put('ua', `plays/pA/${ev.json && ev.json.name}`, event('win')), false);
  await expect('A reads its own play log', get('ua', 'plays/pA'), true);
  await expect('B reads A\'s play log', get('ub', 'plays/pA'), false);
  await expect('B lists all plays', get('ub', 'plays'), false);
  await expect('admin lists all plays', get('dennis', 'plays'), true);

  // hearts and messages
  await expect('B sends A a heart', put('ub', 'hearts/pA/pB', { name: 'B', t: Date.now() }), true);
  await expect('B sends a heart in someone else\'s name', put('ub', 'hearts/pA/pQ', { name: 'Q', t: Date.now() }), false);
  await expect('A marks the heart seen', put('ua', 'hearts/pA/pB', { name: 'B', t: -Date.now() }), true);
  await expect('A reads its hearts', get('ua', 'hearts/pA'), true);
  await put('owner', 'blocks/pA/pB', true);
  await expect('B sends A a heart after A blocked B', put('ub', 'hearts/pA/pB', { name: 'B', t: Date.now() + 1 }), false);
  await expect('A can still mark it seen', put('ua', 'hearts/pA/pB', { name: 'B', t: -Date.now() - 1 }), true);
  await put('owner', 'blocks', null);
  const m = await expect('B writes A a message', post('ub', 'plays/msg-pA', { k: 'msg', t: Date.now(), from: 'pB', name: 'B', m0: 'hoi' }), true);
  await expect('B writes a message in A\'s name', post('ub', 'plays/msg-pA', { k: 'msg', t: Date.now(), from: 'pA', name: 'A', m0: 'x' }), false);
  await expect('A reads its messages', get('ua', 'plays/msg-pA'), true);
  await expect('B reads A\'s messages', get('ub', 'plays/msg-pA'), false);
  await expect('B looks up its own message', get('ub', `plays/msg-pA/${m.json && m.json.name}`), true);
  await expect('B sees a postcard is not there yet', get('ub', 'plays/msg-pA/pc-pB-2026-12-14'), true);
  await expect('B sends a postcard', put('ub', 'plays/msg-pA/pc-pB-2026-12-14', { k: 'msg', t: Date.now(), from: 'pB', name: 'B', pc: 'roos', day: '2026-12-14' }), true);
  await expect('C (no player) reads B\'s postcard', get('uc', 'plays/msg-pA/pc-pB-2026-12-14'), false);
  await expect('B gives A a gift', put('ub', 'plays/gift-pA/g1', { k: 'shop_gift', t: Date.now(), gid: 'g1', from: 'pB', name: 'B', cat: 'bg', item: 'x' }), true);
  await expect('A reads its gifts', get('ua', 'plays/gift-pA'), true);
  await expect('B reads A\'s gifts', get('ub', 'plays/gift-pA'), false);

  // settings from the dashboard
  await expect('B reads A\'s settings (grandma\'s look-alikes need this)', get('ub', 'plays/cfg-pA'), true);
  await expect('admin writes A\'s settings', post('dennis', 'plays/cfg-pA', { k: 'cfg', t: Date.now(), super: true }), true);
  await expect('A uses up its restore code', post('ua', 'plays/cfg-pA', { k: 'cfg', t: Date.now(), restore: '' }), true);
  await expect('A gives itself settings', post('ua', 'plays/cfg-pA', { k: 'cfg', t: Date.now(), redo: 300 }), false);
  await expect('B writes A\'s settings', post('ub', 'plays/cfg-pA', { k: 'cfg', t: Date.now(), restore: '' }), false);
  await expect('admin sends a heart on B\'s behalf', put('dennis', 'hearts/pA/pB', { name: 'B', t: Date.now() }), true);

  // recordings
  const chunk = { v: 1, t: Date.now(), code: 'L5', aid: 'a1', seq: 0, data: '{}' };
  await expect('A uploads a recording', patch('ua', 'replays/pA/a1', { createdAt: Date.now(), c0: chunk }), true);
  await expect('B uploads into A\'s recordings', patch('ub', 'replays/pA/a2', { createdAt: Date.now(), c0: { ...chunk, aid: 'a2' } }), false);
  await expect('B reads A\'s recordings', get('ub', 'replays/pA'), false);
  await expect('admin reads all recordings', get('dennis', 'replays'), true);
  await expect('B deletes A\'s fresh recording', del('ub', 'replays/pA/a1'), false);

  // the old prediction test is admin-only now
  await expect('A locks a forecast', put('ua', 'forecasts/pA/7', { p: 2, t: TS, by: 'x' }), false);
  await expect('A reads forecasts', get('ua', 'forecasts'), false);

  // new phone: the dashboard makes a code, the new phone takes over pA
  await expect('A makes its own restore code', put('ua', 'restoreCodes/ABC234', { pid: 'pA', t: TS }), false);
  await expect('admin makes a restore code', put('dennis', 'restoreCodes/ABC234', { pid: 'pA', t: TS }), true);
  await expect('new phone lists all codes', get('un', 'restoreCodes'), false);
  await expect('new phone reads its code', get('un', 'restoreCodes/ABC234'), true);
  await expect('new phone claims pA with a wrong code', claim('un', 'pA', { code: 'ZZZ999' }), false);
  await expect('new phone claims pA without a code', claim('un', 'pA'), false);
  await expect('new phone claims pA with the code', claim('un', 'pA', { code: 'ABC234' }), true);
  await expect('the new phone writes pA\'s score', put('un', 'scores/pA', score('A', 6)), true);
  await expect('the old phone can no longer', put('ua', 'scores/pA', score('A', 7)), false);
  await expect('the new phone reads pA\'s play log', get('un', 'plays/pA'), true);
  await expect('the new phone throws the used code away', del('un', 'restoreCodes/ABC234'), true);
  await put('owner', 'restoreCodes/OLD999', { pid: 'pB', t: Date.now() - 25 * 3600000 });
  await expect('a code older than 24 hours', claim('un', 'pB', { code: 'OLD999' }), false);

  // moving the web game to a new address: the old phone makes a one-hour handover code, the new address claims with it
  await expect('B makes a handover code for A\'s player', put('ub', 'handover/MOVE12', { pid: 'pA', t: TS }), false);
  await expect('B makes a handover code for itself', put('ub', 'handover/MOVE12', { pid: 'pB', t: TS }), true);
  await expect('someone overwrites the code', put('uc', 'handover/MOVE12', { pid: 'pC', t: TS }), false);
  await expect('the code carries the save itself', put('ub', 'handover/MOVE34', { pid: 'pB', t: TS, save: JSON.stringify({ pid: 'pB', level: 40 }) }), true);
  await expect('the new address reads the code and its save', get('uw', 'handover/MOVE34/save'), true);
  await expect('a save that is not text', put('ub', 'handover/MOVE56', { pid: 'pB', t: TS, save: 5 }), false);
  await expect('a save over 300 000 characters', put('ub', 'handover/MOVE78', { pid: 'pB', t: TS, save: 'x'.repeat(300001) }), false);
  await expect('anything else in a code', put('ub', 'handover/MOVE90', { pid: 'pB', t: TS, coins: 999 }), false);
  await expect('the old phone throws its own code away', del('ub', 'handover/MOVE34'), true);
  await expect('the new address claims pB with it', claim('uw', 'pB', { code: 'MOVE12' }), true);
  await expect('the new address throws the code away', del('uw', 'handover/MOVE12'), true);
  await put('owner', 'handover/OLD123', { pid: 'pB', t: Date.now() - 2 * 3600000 });
  await expect('a handover code older than an hour', claim('ux', 'pB', { code: 'OLD123' }), false);
  await expect('pB moves back to B for the next checks', claim('ub', 'pB', { code: 'ABC234' }), false);
  await put('owner', 'owners/pB', { uid: 'ub', t: Date.now() });

  // delete my data (circles thread): the owner may remove everything of its own
  for (const p of ['scores/pA', 'plays/pA', 'plays/cfg-pA', 'plays/msg-pA', 'plays/gift-pA', 'replays/pA', 'hearts/pA', 'hearts/pA/pB', 'owners/pA'])
    await expect(`owner deletes ${p}`, del('un', p), true);
  for (const p of ['scores/pB', 'plays/pB', 'owners/pB'])
    await expect(`someone else deletes ${p}`, del('ua', p), false);

  // test players stay open to signed-in testers, as before
  await expect('a tester writes a test- score', put('ut', 'scores/test-x', score('test-x')), true);
  await expect('a tester logs a test- play', post('ut', 'plays/test-x', event()), true);
}

async function transition() {
  console.log('transition rules (rules-transition.json)');
  await loadRules('rules-transition.json');
  await expect('an old app (no sign-in) still writes its score', put(null, 'scores/pA', score('A')), true);
  await expect('an old app still logs a play', post(null, 'plays/pA', event()), true);
  await expect('the ranking is still public', get(null, 'scores'), true);
  await expect('a new app claims pA', claim('ua', 'pA'), true);
  await expect('another account claims pA', claim('ub', 'pA'), false);
  await expect('no sign-in cannot claim', put(null, 'owners/pB', { uid: 'x', t: TS }), false);
  await put('owner', 'admins/dennis', true);
  await expect('admin makes a restore code', put('dennis', 'restoreCodes/ABC234', { pid: 'pA', t: TS }), true);
  await expect('the new phone claims with it', claim('un', 'pA', { code: 'ABC234' }), true);
}

(async () => {
  const emu = spawn('java', ['-jar', JAR, '--port', String(PORT)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    await new Promise(r => setTimeout(r, 500));
    try { await fetch(`${BASE}/.json?ns=${NS}`); up = true; } catch (e) { }
  }
  try {
    if (!up) throw new Error('emulator did not start');
    await strict();
    await transition();
  } catch (e) { fails++; console.log('  CRASH', e.message); }
  emu.kill();
  console.log(`${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
