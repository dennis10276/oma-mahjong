/* Testers (owner, 17 Dec 2026: "tesplayers should fill a spot but get a lifetime familypass+"): every player in the old
   shared family ranking (the 'legacy' circle) gets
     1. a place among the first 250 (a numbered seat), if they have none yet (founders/count + 1, the same write the game makes at level 10);
     2. a Familiepas+ for life, "one big family" (room for 24, no ads), the way a buyer gets it:
        - on the family they own (their free family first, else the oldest one they started): circles/<cid>/pass;
        - no family of their own yet: a lifetime credit 'big' (lifeCredits/<pid> = { left, big, tester }); the game puts it on
          the first family they make (passApi /life, ledger.useCredit), or on one they pick with "Deze familie voor altijd maken".
   Players who already have a Familiepas+ for life are skipped, so running it twice changes nothing.

   Run in Cloud Shell, from a clone of the repository (~/pass-deploy):
     cd ~/pass-deploy && git pull && node source/functions/tools/tester-life.js        (shows what it would do, writes nothing)
     node source/functions/tools/tester-life.js --yes                                   (does it)
   It uses firebase-tools with the Cloud Shell login, like the deploy (admin writes, the rules do not apply). */
'use strict';
const { execFileSync } = require('child_process');
const crypto = require('crypto');

const FB = ['--project', 'oma-mahjong', '--instance', 'oma-mahjong-default-rtdb'];
const LIFE = Date.UTC(9999, 0, 1);
const fb = args => execFileSync('npx', ['-y', 'firebase-tools', ...args, ...FB], { encoding: 'utf8' });
const get = (path, shallow = false) => JSON.parse(fb(['database:get', path, ...(shallow ? ['--shallow'] : [])]).trim() || 'null');
const set = (path, value) => fb(['database:set', path, '--data', JSON.stringify(value), '-f']);
const update = (path, value) => fb(['database:update', path, '--data', JSON.stringify(value), '-f']);
// the ledger's order key (lib/ledger.js orderKey)
const orderKey = (src, order) => crypto.createHash('sha256').update(`${src}:${order}`).digest('base64url').slice(0, 20);

function main(write) {
  const say = (who, what) => console.log(`  ${who}: ${write ? what : 'would get: ' + what}`);
  const cids = Object.keys(get('/circles', true) || {});
  const kinds = Object.fromEntries(cids.map(cid => [cid, get(`/circles/${cid}/kind`)]));
  const legacy = cids.filter(cid => kinds[cid] === 'legacy');
  if (!legacy.length) { console.log('No old family ranking (kind legacy) found. Nothing to do.'); return; }
  const pids = [...new Set(legacy.flatMap(cid => Object.keys(get(`/circles/${cid}/members`, true) || {})))];
  console.log(`Old family ranking ${legacy.join(', ')}: ${pids.length} players.`);
  let count = Number(get('/founders/count')) || 0;
  for (const pid of pids) {
    const who = `${get(`/scores/${pid}/name`) || '?'} (${pid})`;
    // 1. a numbered seat
    if (!get(`/founders/of/${pid}`)) {
      count += 1;   // (seats go on past the first 250: they count players; a tester's Familiepas+ does not need one)
      if (write) update('/founders', { count, [`seats/${count}`]: pid, [`of/${pid}`]: count });
      say(who, `place ${count}${count <= 250 ? ' of the first 250' : ''}`);
    }
    // 2. the Familiepas+ for life on their own family, or waiting for their first one
    const own = Object.keys(get(`/myCircles/${pid}`, true) || {})
      .filter(cid => kinds[cid] && kinds[cid] !== 'legacy' && get(`/circles/${cid}/owner`) === pid);
    if (own.some(cid => Number(get(`/circles/${cid}/pass/until`)) >= LIFE && get(`/circles/${cid}/pass/life`) === 'big')) { console.log(`  ${who}: already has the Familiepas+, skipped`); continue; }
    const free = get(`/founders/free/${pid}`);
    const target = own.includes(free) ? free : own.sort((a, b) => (Number(get(`/circles/${a}/t`)) || 0) - (Number(get(`/circles/${b}/t`)) || 0))[0];
    const okey = orderKey('tester', pid), now = Date.now();
    if (target) {
      const name = get(`/circles/${target}/name`) || target;
      if (write) {
        update(`/circles/${target}/pass`, { until: LIFE, life: 'big', by: 'tester', src: 'tester', room: null, [`orders/${okey}`]: now });
        set(`/passOrders/${okey}`, { cid: target, life: 'big', src: 'tester', order: pid, by: 'tester', t: now, state: 'granted', until: LIFE });
      }
      say(who, `Familiepas+ for life on "${name}" (room for 24, no ads)`);
    } else {
      const cur = get(`/lifeCredits/${pid}`) || {};
      if (cur.tester) { console.log(`  ${who}: has the Familiepas+ waiting for their first family already, skipped`); continue; }
      if (write) set(`/lifeCredits/${pid}`, { ...cur, left: (Number(cur.left) || 0) + 1, big: (Number(cur.big) || 0) + 1, tester: now });
      say(who, 'no family of their own yet: the Familiepas+ goes on the first family they make (room for 24, no ads)');
    }
  }
  if (!write) console.log('\nNothing written. Run again with --yes to do it.');
}
main(process.argv.includes('--yes'));
