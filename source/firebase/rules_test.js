#!/usr/bin/env node
/* The test app's own corner of the database: test/ (www/js/rules.js, IS_TEST_APP). There the Android test app plays as a
   brand-new player: its own players, owners, circles and first-500 counter, and no family ranking. Its rules are the
   strict rules of rules.json (everything but test itself), copied under "test" with every root.child('x...') turned
   into root.child('test/x...'), so a rule inside test/ only ever looks at test/. Only admins/ stays the real one:
   the admin's dashboard account is the admin there too.
   The same "test" node goes into rules-transition.json as well, so whichever file is published carries it.

     node source/firebase/rules_test.js          rewrite "test" in rules.json and rules-transition.json
     node source/firebase/rules_test.js --check  fail when either is out of date (run by the tests)

   Run it after node source/firebase/rules_circles.js. */
'use strict';
const fs = require('fs'), path = require('path');

const KEEP = ['admins'];     // nodes the test area shares with the real database

function retarget(expr) {
  return expr.replace(/root\.child\('([^']*)'/g, (m, p) => KEEP.includes(p.split('/')[0]) ? m : `root.child('test/${p}'`);
}
function mirror(node) {
  if (typeof node === 'string') return retarget(node);
  if (Array.isArray(node)) return node.map(mirror);
  if (!node || typeof node !== 'object') return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) out[k] = mirror(v);
  return out;
}
function testNode(strict) {
  const rules = { ...strict.rules };
  delete rules.test;
  for (const k of KEEP) delete rules[k];
  return mirror(rules);
}
// the file with "test" as its last node (put there, or replaced)
function withTest(text, node) {
  const cur = JSON.parse(text);
  const { test, ...rest } = cur.rules;
  return JSON.stringify({ ...cur, rules: { ...rest, test: node } }, null, 2) + '\n';
}

if (require.main === module) {
  const strictFile = path.join(__dirname, 'rules.json'), transFile = path.join(__dirname, 'rules-transition.json');
  const node = testNode(JSON.parse(fs.readFileSync(strictFile, 'utf8')));
  let stale = false;
  for (const f of [strictFile, transFile]) {
    const text = fs.readFileSync(f, 'utf8');
    const before = JSON.parse(text), after = JSON.parse(withTest(text, node));
    if (JSON.stringify(before.rules.test) === JSON.stringify(after.rules.test)) continue;
    if (process.argv.includes('--check')) { console.error(path.basename(f) + ': the test area is out of date: run node source/firebase/rules_test.js'); stale = true; }
    else { fs.writeFileSync(f, withTest(text, node)); console.log(path.basename(f) + ' updated'); }
  }
  if (stale) process.exit(1);
  if (process.argv.includes('--check')) console.log('the test area is current in rules.json and rules-transition.json');
}
module.exports = { testNode, retarget, withTest, KEEP };
