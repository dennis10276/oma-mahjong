/* The live dashboard (site/dash/live/live.js) under the strict rules (firebase/rules.json), on the real Firebase
   database emulator, localhost only:
     EMULATOR_JAR=/path/firebase-database-emulator-v4.11.2.jar node source/tests/dash_rules_emulator.js
   (the jar: https://storage.googleapis.com/firebase-preview-drop/emulator/firebase-database-emulator-v4.11.2.jar; needs java)
   Checks: the admin can make every read the page makes (whole nodes such as circles/ and blocks/ included, which the
   per-circle rules alone did not allow); a signed-in phone and a visitor without sign-in get none of the private
   ones; nobody writes ops/ through the rules (the hub's archive job uses the database secret). */
'use strict';
const assert = require('assert/strict'), fs = require('fs'), path = require('path'), net = require('net');
const { spawn } = require('child_process');
const root = path.resolve(__dirname, '..');

const tok = uid => {
  const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  return b({ alg: 'none', typ: 'JWT' }) + '.' + b({ sub: uid, user_id: uid, iat: now, exp: now + 3600, aud: 'demo', iss: 'https://securetoken.google.com/demo', auth_time: now, firebase: { sign_in_provider: 'anonymous' } }) + '.';
};

async function main() {
  const jar = process.env.EMULATOR_JAR || path.join(root, 'build/toolchain/firebase-database-emulator-v4.11.2.jar');
  const port = await new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const base = `http://127.0.0.1:${port}`, ns = 'demo-dash';
  const proc = spawn(process.env.JAVA || 'java', ['-Duser.language=en', '-jar', jar, '--host', '127.0.0.1', '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; proc.stdout.on('data', b => { log += b; }); proc.stderr.on('data', b => { log += b; });
  // who: 'OWNER' = emulator owner (seeding), 'admin' = the dashboard's admin account, a pid = that player's phone, '' = no sign-in
  const call = async (p, method, body, who, query = {}) => {
    const u = new URL(`${base}/${p}.json`); u.searchParams.set('ns', ns);
    for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
    const headers = {};
    if (who === 'OWNER') headers.Authorization = 'Bearer owner'; else if (who) u.searchParams.set('auth', tok('u-' + who));
    const r = await fetch(u, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10000) });
    return { status: r.status, text: await r.text() };
  };
  const ok = async (what, p, who, q) => { const r = await call(p, 'GET', undefined, who, q); assert.equal(r.status, 200, `${what}: ${r.text}`); return JSON.parse(r.text); };
  const no = async (what, p, who, q) => { const r = await call(p, 'GET', undefined, who, q); assert.notEqual(r.status, 200, `${what} should be refused`); };
  try {
    let ready = false;
    for (let i = 0; i < 80; i++) { try { if ((await call('.settings/rules', 'GET', undefined, 'OWNER')).status === 200) { ready = true; break; } } catch (_) { } await new Promise(r => setTimeout(r, 150)); }
    assert.ok(ready, 'emulator did not start: ' + log.slice(-800));
    const rules = JSON.parse(fs.readFileSync(path.join(root, 'firebase/rules.json'), 'utf8'));
    assert.equal((await call('.settings/rules', 'PUT', rules, 'OWNER')).status, 200, 'rules load');
    const now = Date.now();
    const seed = {
      admins: { 'u-admin': true },
      owners: { ann: { uid: 'u-ann', t: 1 }, bob: { uid: 'u-bob', t: 1 } }, pidOf: { 'u-ann': 'ann', 'u-bob': 'bob' },
      scores: { ann: { name: 'Ann', avatar: '🙂', points: 1, level: 12, t: now }, bob: { name: 'Bob', avatar: '🙂', points: 1, level: 3, t: now } },
      plays: { ann: { '-Aaaaaaaaaaaaaaaaaaa': { k: 'open', t: now, v: '1.99', dev: 'web' } }, bob: { '-Aaaaaaaaaaaaaaaaaaa': { k: 'open', t: now, v: '1.98', dev: 'ios' } } },
      founders: { count: 1, seats: { 1: 'ann' }, of: { ann: 1 } },
      circles: { c1: { name: 'Club', owner: 'ann', kind: 'founder', cap: 8, n: 1, t: now, members: { ann: { name: 'Ann', avatar: '🙂', points: 1, level: 12, j: 12, t: now } } } },
      reports: { r1: { by: 'ann', about: 'bob', what: 'name', t: now } },
      blocks: { ann: { bob: now } },
      deletions: { bob: now },
      passOrders: { o1: { cid: 'c1', src: 'play', order: 'GPA.1', state: 'granted', t: now } },
      passPending: { k1: { token: 'x', t: now } },
      passCheckout: { r1: { cid: 'c1', pay: 'tr_1', t: now } },
      ops: { archive: { t: now, ok: true, n: 3 } },
    };
    for (const [k, v] of Object.entries(seed)) assert.equal((await call(k, 'PUT', v, 'OWNER')).status, 200, 'seed ' + k);

    // every read live.js makes, as the admin
    const whole = ['scores', 'owners', 'founders/count', 'circles', 'reports', 'blocks', 'deletions', 'passOrders', 'passPending', 'passCheckout', 'ops'];
    for (const p of whole) await ok('admin reads ' + p, p, 'admin');
    assert.equal(Object.keys(await ok('admin lists every circle', 'circles', 'admin')).length, 1);
    const last = await ok('admin reads the newest event', 'plays/bob', 'admin', { orderBy: '"$key"', limitToLast: '1' });
    assert.equal(Object.values(last)[0].v, '1.98');
    await ok('admin reads the last 24 hours', 'plays/ann', 'admin', { orderBy: '"$key"', startAt: '"-"' });

    // the private ones: never for a phone, never without sign-in
    const priv = ['circles', 'reports', 'blocks', 'passOrders', 'passPending', 'passCheckout', 'ops', 'plays/bob', 'founders/seats'];
    for (const p of priv) { await no('a phone reads ' + p, p, 'ann'); await no('a visitor reads ' + p, p, ''); }
    for (const p of ['scores', 'owners', 'deletions']) await no('a visitor reads ' + p, p, '');
    await ok('a phone still reads its own circle', 'circles/c1', 'ann');
    await ok('a phone still reads its own blocks', 'blocks/ann', 'ann');
    await no('a phone reads someone else\'s blocks', 'blocks/ann', 'bob');

    // what a player has on travels in their own play events (telemetry.js lookInfo): the rules must take it
    const lookEv = { k: 'start', t: now, v: '1.99', dev: 'android', ses: 'x', lv: 12, th: 'sunflower', bg: 'sunfield', fin: 'fin_ivory', tray: 'tray_honey', fx: 'fx_sun', mu: 'mus_sunflower', mx: 1, sx: 'off' };
    assert.equal((await call('plays/ann', 'POST', lookEv, 'ann')).status, 200, 'a phone sends its look with a level start');
    assert.notEqual((await call('plays/ann', 'POST', lookEv, 'bob')).status, 200, 'not in someone else\'s name');

    // ops/ only through the database secret
    for (const who of ['ann', 'admin', '']) assert.notEqual((await call('ops/archive', 'PUT', { t: now, ok: false }, who)).status, 200, `${who || 'a visitor'} writes ops/`);
    console.log('PASS: the live dashboard reads everything as admin, phones and visitors get none of it, ops/ is server-only.');
  } finally { proc.kill(); }
}
main().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
