#!/usr/bin/env node
/* Runs the tests for Oma's Mahjong.

     node tests/run.js              all offline tests (a fake database, nothing is sent anywhere)
     node tests/run.js rescue       only tests whose name (or file name) contains "rescue"
     node tests/run.js --online     also the tests against the real database (test- players only,
                                    cleaned up afterwards)
     JOBS=1 node tests/run.js       one test at a time (default: 3 at once, each in its own browser tab)
     SHARD=2/4 node tests/run.js    only the second of four equal parts (the workflow "Tests" runs the parts side by side)
     RETRY=0 node tests/run.js      no second try for a failed test (see below)

   A failed test gets ONE second try at the end, alone (nothing else running). Passing alone means it failed on the
   load of the other tests, not on a bug: it counts as passed but is listed as FLAKY, with its first failure, so it can
   be fixed (a fixed wait that should wait for a state). A test that fails twice fails the run.

   Needs Node and Playwright with Chromium (set CHROME=/path/to/chrome if it is not found). */
'use strict';
const fs = require('fs'), path = require('path');
const lib = require('./lib');

const args = process.argv.slice(2);
const online = args.includes('--online');
const filter = args.find(a => !a.startsWith('--'));
const JOBS = Math.max(1, +process.env.JOBS || 3);
const RETRY = process.env.RETRY !== '0';
const GH = !!process.env.GITHUB_ACTIONS;

const tests = [];
for (const f of fs.readdirSync(__dirname).filter(f => /^t_.*\.js$/.test(f)).sort()) {
  for (const t of [].concat(require(path.join(__dirname, f)))) tests.push({ ...t, file: f });
}
let todo = tests.filter(t => (!filter || t.name.toLowerCase().includes(filter.toLowerCase()) || t.file.includes(filter)) && (!t.online || online));

// SHARD=i/n: split the tests into n parts of about equal time (timings.json: seconds per test from an earlier run;
// a test not in it counts 3 s), longest first, each into the part with the least time so far. Every part gets the same
// split, so the n parts together are exactly the whole suite.
const shard = /^(\d+)\/(\d+)$/.exec(process.env.SHARD || '');
if (shard) {
  const [i, n] = [+shard[1], +shard[2]];
  const dup = todo.map(t => t.name).filter((x, k, a) => a.indexOf(x) !== k);
  if (dup.length) { console.log('Two tests share a name (the parts are split by name): ' + dup.join(' | ')); process.exit(1); }
  let secs = {}; try { secs = JSON.parse(fs.readFileSync(path.join(__dirname, 'timings.json'), 'utf8')); } catch (e) { }
  const cost = t => secs[t.name] || 3;
  const parts = Array.from({ length: n }, () => ({ s: 0, names: new Set() }));
  for (const t of [...todo].sort((a, b) => cost(b) - cost(a) || (a.name < b.name ? -1 : 1))) {
    const p = parts.reduce((m, x) => x.s < m.s ? x : m); p.s += cost(t); p.names.add(t.name);
  }
  todo = todo.filter(t => parts[i - 1].names.has(t.name));
  console.log(`part ${i} of ${n}: ${todo.length} tests, about ${Math.round(parts[i - 1].s)} s of test time`);
}

async function runOne(test) {
  const fails = [], pages = [];
  const t = {
    ok(cond, msg, detail) { if (!cond) fails.push(msg + (detail !== undefined ? ' — ' + JSON.stringify(detail) : '')); return !!cond; },
    eq(a, b, msg) { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fails.push(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); return ok; },
    async phone(opts) { const p = await lib.phone(opts); pages.push(p); return p; },
    log: (...a) => { if (process.env.VERBOSE) console.log('   ', ...a); },
  };
  const s = Date.now();
  try { await test.run(t, lib); }
  catch (e) { fails.push('crashed: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  for (const p of pages) {
    if (!test.allowErrors && p.errors.length) fails.push('errors on the page: ' + p.errors.slice(0, 3).join(' | '));
    try { await p.ctx.close(); } catch (e) { }
  }
  const secs = (Date.now() - s) / 1000;
  console.log(`${fails.length ? '✗ FAIL' : '✓ ok  '}  ${test.name}  (${secs.toFixed(1)}s)`);
  for (const f of fails) console.log('         ' + f);
  return { name: test.name, file: test.file, fails, secs };
}

(async () => {
  await lib.setup();
  const t0 = Date.now(), results = [];
  // the engine tests (t_layouts) only compute, for many seconds, which keeps this process busy:
  // they go first, on their own, so they never hold up a phone page of another test
  const cpu = t => t.file === 't_layouts.js' || t.cpu === true;     // (t.cpu: a test that designs levels in this process, t_hard.js)
  for (const t of todo.filter(cpu)) results.push(await runOne(t));
  // then the tests that keep a browser tab busy for minutes (t.heavy: the golden boards), a few at a time: they would
  // slow down the timing of ordinary tests, but they do not mind each other much
  const pool = async list => Promise.all(Array.from({ length: Math.min(JOBS, list.length) }, async () => {
    while (list.length) results.push(await runOne(list.shift()));
  }));
  await pool(todo.filter(t => !cpu(t) && t.heavy));
  // the rest a few at the same time: most of a test is waiting for animations and timers
  await pool(todo.filter(t => !cpu(t) && !t.heavy));

  // a second try, alone, for every failed test
  const flaky = [];
  let bad = results.filter(r => r.fails.length);
  if (RETRY && bad.length && bad.length <= 15) {
    console.log(`\n${bad.length} failed: each gets a second try on its own`);
    for (const r of bad) {
      const again = await runOne(todo.find(t => t.name === r.name));
      if (!again.fails.length) { flaky.push(r); r.flaky = true; }
      else r.fails = again.fails;
    }
    bad = bad.filter(r => !r.flaky);
  } else if (RETRY && bad.length > 15) console.log(`\n${bad.length} failed: too many to be load, no second tries`);
  await lib.teardown();

  if (process.env.TIMINGS_OUT) fs.writeFileSync(process.env.TIMINGS_OUT, JSON.stringify(Object.fromEntries(results.map(r => [r.name, +r.secs.toFixed(1)])), null, 1));
  if (flaky.length) {
    console.log('\nFLAKY (failed with other tests running, passed alone; counted as passed, please fix the wait):');
    for (const r of flaky) {
      console.log(`  ⚠ ${r.name}  [${r.file}]\n      first try: ${r.fails[0]}`);
      if (GH) console.log(`::warning file=source/tests/${r.file}::FLAKY ${r.name}: ${r.fails[0]}`.replace(/\n/g, ' '));
    }
  }
  if (bad.length) console.log('\nFailed:\n' + bad.map(r => '  ✗ ' + r.name).join('\n'));
  console.log(`\n${results.length - bad.length}/${results.length} tests passed${flaky.length ? ` (${flaky.length} only on a second try)` : ''} in ${Math.round((Date.now() - t0) / 1000)}s` + (online ? '' : ' (offline; add --online for the real-database tests)'));
  process.exit(bad.length ? 1 : 0);
})();
