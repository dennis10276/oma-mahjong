#!/usr/bin/env node
/* Publishes the database rules (source/firebase/rules.json) to the live Realtime Database, so nobody has to copy them
   into the Firebase console any more. Run by the workflow "Deploy" (tools/deploy.yml) after a push to main.

     GOOGLE_TOKEN=... node source/tools/publish_rules.js           compare only: do the live rules match rules.json?
     GOOGLE_TOKEN=... node source/tools/publish_rules.js --apply   publish rules.json when they differ, then read back

   GOOGLE_TOKEN is a short-lived Google access token (scopes userinfo.email + firebase.database) of an account that is
   "Firebase Realtime Database Admin". In GitHub it comes keyless from google-github-actions/auth as
   github-rules@oma-mahjong.iam.gserviceaccount.com; on a computer: gcloud auth print-access-token.
   REST: PUT <database>/.settings/rules.json (Firebase docs, "Manage Realtime Database rules via REST"). */
'use strict';
const fs = require('fs'), path = require('path');

const DB = 'https://oma-mahjong-default-rtdb.europe-west1.firebasedatabase.app';
const FILE = path.join(__dirname, '..', 'firebase', 'rules.json');

// The console allows comments in the rules; JSON.parse does not. Drop // and /* */ outside strings.
function stripComments(text) {
  let out = '', i = 0, inStr = false;
  while (i < text.length) {
    const c = text[i], n = text[i + 1];
    if (inStr) {
      out += c;
      if (c === '\\') { out += n || ''; i += 2; continue; }
      if (c === '"') inStr = false;
      i++;
    } else if (c === '"') { inStr = true; out += c; i++; }
    else if (c === '/' && n === '/') { while (i < text.length && text[i] !== '\n') i++; }
    else if (c === '/' && n === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? text.length : e + 2; }
    else { out += c; i++; }
  }
  return out;
}

// the same rules, whatever the layout, key order or comments
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    const o = {};
    for (const k of Object.keys(value).sort()) o[k] = canonical(value[k]);
    return o;
  }
  return value;
}
const parse = text => JSON.parse(stripComments(text));
const same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

// which top-level nodes under "rules" differ (for the log)
function changedNodes(live, want) {
  const l = (live && live.rules) || {}, w = (want && want.rules) || {};
  return [...new Set([...Object.keys(l), ...Object.keys(w)])].filter(k => !same(l[k] === undefined ? null : l[k], w[k] === undefined ? null : w[k]))
    .map(k => (k in l ? '' : '+') + (k in w ? '' : '-') + k);
}

// the exact places that differ (path: live -> file), for the log; at most \`max\`
function leafDiff(live, want, max = 40, at = 'rules') {
  const out = [];
  const walk = (a, b, p) => {
    if (out.length >= max) return;
    const obj = x => x && typeof x === 'object' && !Array.isArray(x);
    if (obj(a) && obj(b)) { for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) walk(a[k], b[k], p + '/' + k); return; }
    if (JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))) return;
    const show = x => x === undefined ? '(none)' : (s => s.length > 160 ? s.slice(0, 157) + '...' : s)(JSON.stringify(x));
    out.push(`${p}: live ${show(a)} -> file ${show(b)}`);
  };
  walk(live && live.rules, want && want.rules, at);
  return out;
}

async function readLive({ token, base, request }) {
  const res = await request(base + '/.settings/rules.json', { headers: { Authorization: 'Bearer ' + token } });
  const body = await res.text();
  if (!res.ok) throw new Error(`reading the live rules failed: HTTP ${res.status} ${body.slice(0, 300)}`);
  return body;
}

async function publishRules({ token, base = DB, file = FILE, text, apply = false, request = fetch, log = console.log } = {}) {
  if (!token) throw new Error('no GOOGLE_TOKEN: nothing can be read or published');
  if (text === undefined) text = fs.readFileSync(file, 'utf8');
  let want;
  try { want = parse(text); } catch (e) { throw new Error('rules.json is not valid JSON: ' + e.message); }
  if (!want || typeof want.rules !== 'object' || !want.rules) throw new Error('rules.json has no "rules" object');

  const liveText = await readLive({ token, base, request });
  let live = null;
  try { live = parse(liveText); } catch (e) { log('the live rules could not be read as JSON; treating them as different'); }
  if (live && same(live, want)) { log('The live rules already match rules.json. Nothing to publish.'); return { changed: false, applied: false, nodes: [] }; }

  const nodes = live ? changedNodes(live, want) : ['(all)'];
  log('The live rules differ from rules.json in: ' + (nodes.join(', ') || '(layout only)'));
  if (live) for (const line of leafDiff(live, want)) log('  ' + line);
  if (!apply) { log('Compare only (no --apply): nothing published.'); return { changed: true, applied: false, nodes }; }

  const res = await request(base + '/.settings/rules.json', { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: text });
  const body = await res.text();
  if (!res.ok) throw new Error(`publishing the rules failed: HTTP ${res.status} ${body.slice(0, 300)}`);
  const after = parse(await readLive({ token, base, request }));
  if (!same(after, want)) throw new Error('published, but reading the rules back does not give rules.json');
  log('Published rules.json to the live database and read it back: they match.');
  return { changed: true, applied: true, nodes };
}

module.exports = { publishRules, stripComments, canonical, same, changedNodes, leafDiff, DB };

if (require.main === module) {
  publishRules({ token: process.env.GOOGLE_TOKEN, apply: process.argv.includes('--apply') })
    .catch(e => { console.error('::error::' + e.message); process.exit(1); });
}
