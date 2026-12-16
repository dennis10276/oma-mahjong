/* Replay store: read player try recordings from the replay archive, and download from Firebase only
   what the archive does not have yet.

   The archive is the `archive` branch of the PRIVATE repository oma-mahjong-hub (not this public one,
   since 2026-12): the hub's nightly job (.github/workflows/replay-archive.yml there, running
   prune_replays.js from this repo) moves every recording older than 30 days there as
   replays/<pid>/<aid>.json, in exactly the shape Firebase holds it. Use a checkout of that branch as <archiveDir>
   (needs access to the hub):
     git clone --single-branch --branch archive --depth 1 https://github.com/dennis10276/oma-mahjong-hub <archiveDir>

   Commands:
     node source/tools/replay_store.js sync <archiveDir> <pid> [<pid> ...] [--push]
         Lists the player's recordings in Firebase (keys only, cheap), and downloads only the finished
         ones (older than 12 hours) that are not in the archive yet, into <archiveDir>/replays/<pid>/.
         --push commits and pushes them to the hub's `archive` branch, so every agent can use them.
     node source/tools/replay_store.js dump <archiveDir> <pid> > replays.json
         All of the player's recordings in the archive as one JSON object { aid: record }.

   In code: const { loadReplays } = require('./replay_store.js'); loadReplays(arg)
   where arg is a replays.json file, or "<archiveDir>:<pid>". */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DB = 'https://oma-mahjong-default-rtdb.europe-west1.firebasedatabase.app';
const FINISHED_MS = 12 * 3600 * 1000;   // a try older than this is finished; younger ones may still grow

function playerDir(archiveDir, pid) { return path.join(archiveDir, 'replays', pid); }

function loadArchive(archiveDir, pid) {
  const dir = playerDir(archiveDir, pid), out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) out[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  return out;
}

// replays.json file, or "<archiveDir>:<pid>" (the archive, after a sync)
function loadReplays(arg) {
  const m = /^(.*):([A-Za-z0-9_-]+)$/.exec(arg);
  if (m && fs.existsSync(path.join(m[1], 'replays'))) return loadArchive(m[1], m[2]);
  return JSON.parse(fs.readFileSync(arg, 'utf8'));
}

// after the database lock only the admin may read recordings: set FIREBASE_DB_SECRET (Firebase console, Project settings,
// Service accounts, Database secrets) in the environment; it never goes into a file
const SECRET = process.env.FIREBASE_DB_SECRET || '';
async function get(p, query = '') {
  const q = SECRET ? (query ? query + '&' : '?') + 'auth=' + encodeURIComponent(SECRET) : query;
  const res = await fetch(`${DB}/${p}.json${q}`);
  if (!res.ok) throw new Error(`Firebase ${p}: HTTP ${res.status}`);
  const text = await res.text();
  return { value: JSON.parse(text), bytes: text.length };
}

async function sync(archiveDir, pids, { now = Date.now(), push = false } = {}) {
  const stats = { listed: 0, inArchive: 0, tooNew: 0, downloaded: 0, bytes: 0 };
  for (const pid of pids) {
    const have = new Set(fs.existsSync(playerDir(archiveDir, pid)) ? fs.readdirSync(playerDir(archiveDir, pid)).map(f => f.replace(/\.json$/, '')) : []);
    const list = await get(`replays/${encodeURIComponent(pid)}`, '?shallow=true');
    stats.bytes += list.bytes;
    const aids = Object.keys(list.value || {});
    stats.listed += aids.length;
    for (const aid of aids) {
      if (have.has(aid)) { stats.inArchive++; continue; }
      const created = await get(`replays/${encodeURIComponent(pid)}/${encodeURIComponent(aid)}/createdAt`);
      stats.bytes += created.bytes;
      if (!Number.isFinite(created.value) || now - created.value < FINISHED_MS) { stats.tooNew++; continue; }
      const rec = await get(`replays/${encodeURIComponent(pid)}/${encodeURIComponent(aid)}`);
      stats.bytes += rec.bytes;
      if (!rec.value) continue;
      fs.mkdirSync(playerDir(archiveDir, pid), { recursive: true });
      // same format as prune_replays.js, so the nightly job finds nothing to change
      fs.writeFileSync(path.join(playerDir(archiveDir, pid), `${aid}.json`), JSON.stringify(rec.value, null, 2) + '\n');
      stats.downloaded++;
    }
  }
  if (push && stats.downloaded) {
    const git = (...a) => execFileSync('git', ['-C', archiveDir, ...a], { stdio: 'pipe' }).toString();
    git('add', 'replays');
    git('commit', '-q', '-m', `Add ${stats.downloaded} finished replay attempts from Firebase before expiry (${new Date(now).toISOString().slice(0, 10)})`);
    git('push', '-q', 'origin', 'HEAD:archive');
    stats.pushed = true;
  }
  return stats;
}

module.exports = { loadReplays, loadArchive, sync };

if (require.main === module) {
  const [cmd, archiveDir, ...rest] = process.argv.slice(2);
  const push = rest.includes('--push'), pids = rest.filter(a => !a.startsWith('--'));
  if (cmd === 'sync' && archiveDir && pids.length) sync(archiveDir, pids, { push }).then(s => console.log(JSON.stringify(s))).catch(e => { console.error(e.message); process.exitCode = 1; });
  else if (cmd === 'dump' && archiveDir && pids.length === 1) process.stdout.write(JSON.stringify(loadArchive(archiveDir, pids[0])));
  else { console.error('Usage: replay_store.js sync <archiveDir> <pid>... [--push] | dump <archiveDir> <pid>'); process.exitCode = 1; }
}
