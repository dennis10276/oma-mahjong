/* The workflow "Deploy" publishes source/firebase/rules.json to the live database by itself (tools/publish_rules.js),
   so the owner no longer copies it into the Firebase console. All database traffic is simulated. */
'use strict';
const fs = require('fs'), path = require('path');
const P = require('../tools/publish_rules.js');

// a fake database: GET/PUT of /.settings/rules.json, with the token checked
function fakeDb(liveText, { token = 'tok', putStatus = 200, keepOld = false } = {}) {
  const db = { text: liveText, calls: [] };
  db.request = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    db.calls.push(method + ' ' + url);
    const ok = (opts.headers || {}).Authorization === 'Bearer ' + token;
    const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => body });
    if (!url.endsWith('/.settings/rules.json')) return reply(404, 'no such path');
    if (!ok) return reply(401, '{"error":"Unauthorized request."}');
    if (method === 'GET') return reply(200, db.text);
    if (method === 'PUT') { if (putStatus !== 200) return reply(putStatus, '{"error":"no"}'); if (!keepOld) db.text = opts.body; return reply(200, '{"status":"ok"}'); }
    return reply(405, '');
  };
  return db;
}
const quiet = () => {};
const RULES = { rules: { scores: { '.read': 'auth != null' }, hearts: { '.read': true } } };
const text = JSON.stringify(RULES, null, 2);

module.exports = [
  {
    name: 'rules publish: nothing is sent when the live rules already match (layout, key order and comments do not count)',
    async run(t) {
      const live = '{\n  // set by hand\n  "rules": { "hearts": { ".read": true }, /* the ranking */ "scores": { ".read": "auth != null" } }\n}';
      const db = fakeDb(live);
      const r = await P.publishRules({ token: 'tok', text, apply: true, request: db.request, log: quiet });
      t.eq(r, { changed: false, applied: false, nodes: [] }, 'nothing to publish');
      t.eq(db.calls.filter(c => c.startsWith('PUT')).length, 0, 'no PUT');
      t.eq(P.stripComments('{"a":"http://x/*y*/"} // c'), '{"a":"http://x/*y*/"} ', 'comment signs inside a string stay');
    },
  },
  {
    name: 'rules publish: different rules are published with --apply, read back, and the changed nodes are named',
    async run(t) {
      const old = { rules: { scores: { '.read': true }, hearts: { '.read': true }, gone: { '.read': false } } };
      const db = fakeDb(JSON.stringify(old));
      const lines = [];
      const dry = await P.publishRules({ token: 'tok', text, request: db.request, log: l => lines.push(l) });
      t.eq(dry, { changed: true, applied: false, nodes: ['scores', '-gone'] }, 'compare only names scores (changed) and gone (removed)');
      t.eq(db.calls.filter(c => c.startsWith('PUT')).length, 0, 'compare only sends nothing');
      t.ok(lines.includes('  rules/scores/.read: live true -> file "auth != null"'), 'the log names the exact place and both values', lines);
      t.ok(lines.some(l => l.startsWith('  rules/gone: live {')), 'and a node that would go', lines);
      const r = await P.publishRules({ token: 'tok', text, apply: true, request: db.request, log: quiet });
      t.eq(r.applied, true, 'published');
      t.eq(db.text, text, 'the live rules are now exactly rules.json');
      t.ok(db.calls[db.calls.length - 1].startsWith('GET'), 'read back after the PUT');
      t.ok(db.calls.every(c => c.includes('europe-west1.firebasedatabase.app/.settings/rules.json')), 'the European database address', db.calls);
    },
  },
  {
    name: 'rules publish: refuses broken files, a missing or wrong token, a failed PUT and a read-back that does not match',
    async run(t) {
      const db = fakeDb('{"rules":{}}');
      const fails = async (opts, re, msg) => {
        try { await P.publishRules({ text, apply: true, request: db.request, log: quiet, ...opts }); t.ok(false, msg + ' (no error)'); }
        catch (e) { t.ok(re.test(e.message), msg, e.message); }
      };
      await fails({ token: '' }, /no GOOGLE_TOKEN/, 'no token');
      await fails({ token: 'tok', text: '{"rules": {' }, /not valid JSON/, 'broken JSON is never sent');
      await fails({ token: 'tok', text: '{"x": 1}' }, /no "rules"/, 'a file without "rules" is never sent');
      t.eq(db.calls.length, 0, 'nothing was asked of the database for those');
      await fails({ token: 'bad' }, /HTTP 401/, 'a refused token says so');
      await fails({ token: 'tok', request: fakeDb('{"rules":{}}', { putStatus: 403 }).request }, /publishing the rules failed: HTTP 403/, 'a refused PUT says so');
      await fails({ token: 'tok', request: fakeDb('{"rules":{}}', { keepOld: true }).request }, /reading the rules back/, 'a PUT that did not stick fails');
    },
  },
  {
    name: 'rules publish: the real rules.json is valid and the workflow publishes rules before functions, only from main',
    async run(t) {
      const file = JSON.parse(fs.readFileSync(path.join(__dirname, '../firebase/rules.json'), 'utf8'));
      t.ok(file.rules && file.rules.scores, 'rules.json has rules.scores');
      const wf = fs.readFileSync(path.join(__dirname, '../tools/deploy.yml'), 'utf8');
      t.ok(/github-rules@oma-mahjong\.iam\.gserviceaccount\.com/.test(wf), 'rules sign in as github-rules (keyless)');
      t.ok(/needs:\s*rules/.test(wf), 'functions wait for the rules (one order: rules, then functions)');
      t.ok(/refs\/heads\/main/.test(wf), 'only main publishes');
      t.ok(!/FIREBASE_DB_SECRET|credentials_json/.test(wf), 'no key or secret in the workflow');
      // the functions' settings get their code defaults (a deploy without a terminal cannot be asked for them)
      const line = wf.split('\n').find(l => l.includes('node -e') && l.includes('defineString')).trim().replace(/^node -e "/, '').replace(/"$/, '');
      const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'fn-'));
      fs.copyFileSync(path.join(__dirname, '../functions/index.js'), path.join(dir, 'index.js'));
      require('child_process').execFileSync(process.execPath, ['-e', line], { cwd: dir });
      const env = fs.readFileSync(path.join(dir, '.env.oma-mahjong'), 'utf8');
      t.ok(env.includes('SITE="https://omajong.nl"') && env.includes('SMTP_FROM="Oma\'s Mahjong <support@omajong.nl>"'), 'the .env file holds the code defaults', env);
      t.eq(env.trim().split('\n').length, 6, 'all six settings');
      const rel = fs.readFileSync(path.join(__dirname, '../release.py'), 'utf8');
      t.ok(rel.includes("'deploy.yml'"), 'release.py keeps the workflow in .github/workflows');
    },
  },
];
