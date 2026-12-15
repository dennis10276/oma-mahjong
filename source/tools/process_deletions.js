/* "Delete my data" (features/circles/screen.js): the phone removes what it may and leaves deletions/<pid>.
   This finishes the rest, nightly (replay-retention.yml): hearts and messages the player sent to others, their
   line in any circle, the sign-in links, anything the phone could not reach, and their recordings in the archive.
   Needs FIREBASE_DB_SECRET (a GitHub secret, admin access); without it, it does nothing and says so.
   node tools/process_deletions.js [--apply] [--archive <dir>]          (dry run without --apply) */
'use strict';
const fs = require('fs'), path = require('path');
const config = require('./replay-retention.json');
const RemovePlayer = require('../site/dash/remove-player.js');
const validKey = k => typeof k === 'string' && k.length > 0 && k.length <= 128 && !/[.#$\[\]/\u0000-\u001f\u007f]/.test(k);

async function processDeletions({ base = config.databaseURL, secret = process.env.FIREBASE_DB_SECRET || '', apply = false, archiveDir = '', request = fetch, log = console.log } = {}) {
  if (!secret) { log('process_deletions: no FIREBASE_DB_SECRET, skipped'); return { skipped: true }; }
  const url = (p, params = {}) => {
    const u = new URL(p + '.json', base.replace(/\/$/, '') + '/');
    for (const [k, v] of Object.entries({ ...params, auth: secret })) u.searchParams.set(k, v);
    return u.href;
  };
  const get = async (p, params) => { const r = await request(url(p, params), { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error(`read ${p}: HTTP ${r.status}`); return r.json(); };
  const del = async p => { if (!apply) { log('would delete', p); return; } const r = await request(url(p), { method: 'DELETE', signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error(`delete ${p}: HTTP ${r.status}`); };
  const put = async (p, v) => { if (!apply) { log('would write', p, JSON.stringify(v)); return; } const r = await request(url(p), { method: 'PUT', body: JSON.stringify(v), signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error(`write ${p}: HTTP ${r.status}`); };

  const queue = await get('deletions') || {};
  const pids = Object.keys(queue).filter(validKey);
  const stats = { players: pids.length, removed: 0 };
  if (!pids.length) { log('process_deletions: nothing to do'); return stats; }
  for (const pid of pids) {
    // everything in Firebase: the same list as the dashboard's "Speler verwijderen" (site/dash/remove-player.js)
    const res = await RemovePlayer.remove(pid, { get, del, put });
    if (res.failed.length) { log('process_deletions: could not finish ' + pid + ': ' + res.failed.map(f => f.join(' ')).join('; ')); stats.failed = (stats.failed || 0) + 1; continue; }
    // the archive of recordings (git branch archive): the workflow commits and pushes it
    if (archiveDir) {
      const dir = path.join(archiveDir, 'replays', pid);
      if (fs.existsSync(dir)) { if (apply) fs.rmSync(dir, { recursive: true, force: true }); log((apply ? 'removed ' : 'would remove ') + dir); }
    }
    await del(`deletions/${pid}`);
    stats.removed++;
  }
  log('process_deletions:', JSON.stringify(stats));
  return stats;
}
if (require.main === module) {
  const args = process.argv.slice(2), at = args.indexOf('--archive');
  processDeletions({ apply: args.includes('--apply'), archiveDir: at >= 0 ? args[at + 1] : '' }).catch(e => { console.error(e.message); process.exit(1); });
}
module.exports = { processDeletions };
