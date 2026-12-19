/* The workflow "Branches" runs tools/branch_cleanup.sh: finished thread branches go, idle ones are kept as a tag first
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
  const tags = () => Object.fromEntries(git(origin, ['for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/tags']).split('\n').filter(Boolean).map(l => l.split(' ')));
  return { dir, work, git, commit, branch, run, heads, tags };
}

module.exports = [
  {
    name: 'branch cleanup: finished thread branches go, idle ones become a tag first, everything else stays',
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
        const idle = w.branch('claude/idle', 'main', 9);                 // own work, 9 days untouched: tag, then goes
        w.branch('claude/busy', 'main', 2);                              // own work, 2 days: stays
        const clash = w.branch('claude/clash', 'main', 12);              // idle, but its tag name marks another commit: stays
        w.git(w.work, ['push', '-q', 'origin', `${doneOld}:refs/tags/archive/claude/clash`]);
        w.branch('wip/builder', 'main', 40);                             // not a thread branch: never touched
        const before = w.heads();

        const dry = w.run({ DRY: '1' });
        t.eq(w.heads(), before, 'a dry run changes nothing');
        t.ok(/dry run/.test(dry) && /deleted  claude\/done-old/.test(dry), 'and says what it would do', dry);

        const out = w.run();
        t.eq(w.heads(), ['claude/busy', 'claude/clash', 'claude/done-fresh', 'main', 'next', 'wip/builder'], 'the finished and the idle thread branch are gone, the rest stays');
        t.eq(w.tags()['archive/claude/idle'], idle, 'the idle branch lives on as a tag on its last commit');
        t.eq(w.tags()['archive/claude/clash'], doneOld, 'a tag that already marks another commit is not moved');
        t.ok(clash && /kept claude\/clash/.test(out), 'and that branch is kept with a warning', out);
        t.ok(/1 deleted, 1 archived, 3 kept/.test(out), 'the count line', out);
        w.git(w.work, ['fetch', '-q', 'origin', 'tag', 'archive/claude/idle']);
        w.git(w.work, ['push', '-q', 'origin', 'refs/tags/archive/claude/idle:refs/heads/claude/idle']);
        t.ok(w.heads().includes('claude/idle'), 'the tag brings the branch back');
        t.ok(/0 deleted, 1 archived, 3 kept/.test(w.run()) && !w.heads().includes('claude/idle'), 'a later run archives it again without a second tag');
        t.ok(w.heads().includes('main') && w.heads().includes('next') && w.heads().includes('wip/builder'), 'main, next and other branches never go');
      } finally { fs.rmSync(w.dir, { recursive: true, force: true }); }
    },
  },
];
