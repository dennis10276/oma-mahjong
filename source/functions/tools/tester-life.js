/* One-off (owner, 17 Dec 2026): the players in the old shared family ranking (the 'legacy' circle, the testers) get a
   normal Familiepas for life: one lifetime credit each (lifeCredits/<pid>/left = 1, the same credit a Familiepas+
   "three families" buyer gets). The first family they make themselves then gets the pass for life (8 places, no ads),
   or they put it on a family they already own with "Deze familie voor altijd maken".

   Run in Cloud Shell, from a clone of the repository (Dennis's ~/pass-deploy):
     cd ~/pass-deploy && git pull && node source/functions/tools/tester-life.js          (shows who, writes nothing)
     node source/functions/tools/tester-life.js --yes                                     (writes the credits)
   It uses firebase-tools with the Cloud Shell login, like the deploy. Players who already have a credit are skipped. */
'use strict';
const { execFileSync } = require('child_process');

const BASE = ['firebase-tools', 'database:get', '--project', 'oma-mahjong', '--instance', 'oma-mahjong-default-rtdb'];
const get = (path, shallow = false) => {
  const out = execFileSync('npx', ['-y', ...BASE, path, ...(shallow ? ['--shallow'] : [])], { encoding: 'utf8' });
  return JSON.parse(out.trim() || 'null');
};
const set = (path, value) => execFileSync('npx', ['-y', 'firebase-tools', 'database:set', path, '--data', JSON.stringify(value),
  '--project', 'oma-mahjong', '--instance', 'oma-mahjong-default-rtdb', '-f'], { encoding: 'utf8' });

function main(write) {
  const cids = Object.keys(get('/circles', true) || {});
  const legacy = cids.filter(cid => get(`/circles/${cid}/kind`) === 'legacy');
  if (!legacy.length) { console.log('No old family ranking (kind legacy) found. Nothing to do.'); return; }
  const pids = [...new Set(legacy.flatMap(cid => Object.keys(get(`/circles/${cid}/members`, true) || {})))];
  console.log(`Old family ranking ${legacy.join(', ')}: ${pids.length} players.`);
  for (const pid of pids) {
    const name = get(`/scores/${pid}/name`) || '?';
    const cur = get(`/lifeCredits/${pid}`);
    if (cur && (Number(cur.left) > 0 || cur.tester)) { console.log(`  ${name} (${pid}): already has it, skipped`); continue; }
    const next = { ...(cur || {}), left: (Number(cur && cur.left) || 0) + 1, tester: Date.now() };
    if (write) set(`/lifeCredits/${pid}`, next);
    console.log(`  ${name} (${pid}): ${write ? 'lifetime Familiepas given' : 'would get a lifetime Familiepas'}`);
  }
  if (!write) console.log('\nNothing written. Run again with --yes to give them.');
}
main(process.argv.includes('--yes'));
