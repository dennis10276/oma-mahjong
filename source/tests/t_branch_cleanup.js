/* The workflow "Branches" runs tools/branch_cleanup.sh: finished thread branches go, idle ones are put away on the archive branch first
   (the owner, 2026-12-19). Played here on a small repository on disk with made-up dates: nothing reaches GitHub. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const SCRIPT = path.join(__dirname, '..', 'tools', 'branch_cleanup.sh');
const DAY = 86400, NOW = 1797000000;

function world() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'branches-')), origin = path.join(dir, 'origin.git'), work = path.join(dir, 'work');
  const git = (cwd, args, env = {}) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', ...env } }).trim();
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['init', '-q', '-b', 'main', work]);
  git(work, ['remote', 'add', 'origin', origin]);
  let n = 0;
  const commit = daysAgo => { const d = `${NOW - daysAgo * DAY} +0000`; fs.writeFileSync(path.join(work, 'f' + (++n)), String(n)); git(work, ['add', '-A']); git(work, ['commit', '-q', '-m', 'c' + n], { GIT_AUTHOR_DATE: d, GIT_COMMITTER_DATE: d }); return git(work, ['rev-parse', 'HEAD']); };
  const branch = (name, from, daysAgo) => { git(work, ['checkout', '-q', '-B', name, from]); const sha = daysAgo == null ? git(work, ['rev-parse', 'HEAD']) : commit(daysAgo); git(work, ['push', '-q', 'origin', name]); return sha; };
  const run = (env = {}) => execFileSync('bash', [SCRIPT], { cwd: work, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', NOW: String(NOW), ...env } });
  const heads = () => git(origin, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']).split('\n').filter(Boolean).sort();
  return { dir, work, git, commit, branch, run, heads };
}

module.exports = [
  {
    name: 'branch cleanup: finished thread branches go, idle ones are put away first, everything else stays',
    async run(t) {
      const w = world();
      try {
        w.commit(30); w.git(w.work, ['push', '-q', 'origin', 'main']);
        w.branch('next', 'main', 20);
        const doneOld = w.branch('claude/done-old', 'next', 3);          // merged below, 3 days old: goes
        w.git(w.work, ['checkout', '-q', 'next']); w.git(w.work, ['merge', '-q', '--no-ff', 'claude/done-old', '-m', 'merge'], { GIT_COMMITTER_DATE: `${NOW - 3 * DAY} +0000`, GIT_AUTHOR_DATE: `${NOW - 3 * DAY} +0000` });
        w.git(w.work, ['push', '-q', 'origin', 'next']);
        w.branch('claude/done-fresh', 'next', 0.2);                      // merged below, 5 hours old: stays for now
        w.git(w.work, ['checkout', '-q', 'next']); w.git(w.work, ['merge', '-q', '--no-ff', 'claude/done-fresh', '-m', 'merge']);
        w.git(w.work, ['push', '-q', 'origin', 'next']);
        const idle = w.branch('claude/idle', 'main', 9);                 // own work, 9 days untouched: put away, then goes
        const idle2 = w.branch('claude/idle-too', 'main', 30);           // a second one: the same archive branch
        w.branch('claude/busy', 'main', 2);                              // own work, 2 days: stays
        w.branch('wip/builder', 'main', 40);                             // not a thread branch: never touched
        const before = w.heads();

        const dry = w.run({ DRY: '1' });
        t.eq(w.heads(), before, 'a dry run changes nothing');
        t.ok(/dry run/.test(dry) && /deleted  claude\/done-old/.test(dry) && /put away claude\/idle /.test(dry), 'and says what it would do', dry);

        const out = w.run();
        t.eq(w.heads(), ['archive/threads', 'claude/busy', 'claude/done-fresh', 'main', 'next', 'wip/builder'], 'the finished and the idle thread branches are gone, the rest stays');
        t.ok(/1 deleted, 2 put away, 2 kept/.test(out), 'the count line', out);
        const kept = sha => { try { w.git(w.dir + '/origin.git', ['merge-base', '--is-ancestor', sha, 'archive/threads']); return true; } catch (e) { return false; } };
        t.ok(kept(idle) && kept(idle2), 'both idle branches are kept alive by the archive branch');
        const log = w.git(w.dir + '/origin.git', ['log', '--format=%s', 'archive/threads']);
        t.ok(log.includes(`put away claude/idle ${idle}`) && log.includes(`put away claude/idle-too ${idle2}`), 'its messages name each branch and commit', log);
        t.eq(w.git(w.dir + '/origin.git', ['ls-tree', 'archive/threads']), '', 'the archive branch itself holds no files');
        w.git(w.work, ['fetch', '-q', 'origin', 'archive/threads']);
        w.git(w.work, ['push', '-q', 'origin', `${idle}:refs/heads/claude/idle`]);
        t.ok(w.heads().includes('claude/idle'), 'the commit from the message brings the branch back');
        const again = w.run();
        t.ok(/0 deleted, 1 put away, 2 kept/.test(again) && !w.heads().includes('claude/idle'), 'a later run puts it away again', again);
        t.eq(w.git(w.dir + '/origin.git', ['log', '--format=%s', 'archive/threads']), log, 'without a second archive commit');
        t.ok(['main', 'next', 'wip/builder'].every(b => w.heads().includes(b)), 'main, next and other branches never go');
      } finally { fs.rmSync(w.dir, { recursive: true, force: true }); }
    },
  },
];
