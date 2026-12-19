/* The workflow "Pages" runs tools/pages_mirror.sh: once the repo is private, the published files live on in the
   owner's public pages repo so the old web address keeps serving (the owner, 2026-12-19). Played here against a
   repository on disk: nothing reaches GitHub. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const SCRIPT = path.join(__dirname, '..', 'tools', 'pages_mirror.sh');
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };

function world() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-')), root = path.join(dir, 'repo'), pages = path.join(dir, 'pages.git');
  const put = (rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  put('index.html', 'home'); put('play/index.html', 'game'); put('play/bundle.json', '{"v":1}'); put('dash/index.html', 'dash');
  put('apk.json', '{"code":1}'); put('OmasMahjong.apk', 'apk'); put('source/www/js/secret.js', 'SOURCE'); put('AGENTS.md', 'notes'); put('.github/workflows/x.yml', 'wf');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', pages], { env: ENV });
  const run = (env = {}) => execFileSync('bash', [SCRIPT], { cwd: root, encoding: 'utf8', env: { ...ENV, ROOT: root, FOLDER: 'oma-mahjong', PAGES_URL: pages, SOURCE_SHA: 'abc1234', ...env } });
  const git = args => execFileSync('git', args, { cwd: pages, encoding: 'utf8', env: ENV }).trim();
  return { dir, root, put, run, files: () => git(['ls-tree', '-r', '--name-only', 'main']).split('\n').sort(), show: f => git(['show', 'main:' + f]), count: () => Number(git(['rev-list', '--count', 'main'])) };
}

module.exports = [
  {
    name: 'pages mirror: only the published files go to the pages repo, in one commit that is replaced',
    async run(t) {
      const w = world();
      try {
        const quiet = w.run({ PAGES_URL: '' });
        t.ok(/nothing mirrored/.test(quiet), 'without a pages repo it does nothing and says so', quiet);
        w.run();
        t.eq(w.files(), ['.nojekyll', 'index.html', 'oma-mahjong/OmasMahjong.apk', 'oma-mahjong/apk.json', 'oma-mahjong/dash/index.html', 'oma-mahjong/index.html', 'oma-mahjong/play/bundle.json', 'oma-mahjong/play/index.html'],
          'the published files under the repo name; no source, notes or workflows');
        t.ok(/url=https:\/\/omajong\.nl\//.test(w.show('index.html')), 'the bare address sends a visitor to the site');
        w.put('play/bundle.json', '{"v":2}'); fs.rmSync(path.join(w.root, 'dash'), { recursive: true });
        w.run();
        t.eq([w.show('oma-mahjong/play/bundle.json'), w.files().includes('oma-mahjong/dash/index.html'), w.count()], ['{"v":2}', false, 1], 'a later run replaces everything: new file in, removed file out, still one commit');
        // another job's folder (the test app's feed) lives beside it and survives a mirror run, and the other way round
        const feed = path.join(w.dir, 'feed'); fs.mkdirSync(feed); fs.writeFileSync(path.join(feed, 'test.json'), '{"code":7}');
        const put = path.join(__dirname, '..', 'tools', 'pages_put.sh');
        execFileSync('bash', [put], { encoding: 'utf8', env: { ...ENV, PAGES_URL: path.join(w.dir, 'pages.git'), FOLDER: 'oma-mahjong-test', FROM: feed, NOTE: 'test feed' } });
        t.eq([w.show('oma-mahjong-test/test.json'), w.show('oma-mahjong/play/bundle.json'), w.count()], ['{"code":7}', '{"v":2}', 1], 'a second folder is added beside the game, still one commit');
        w.put('play/bundle.json', '{"v":3}'); w.run();
        t.eq([w.show('oma-mahjong-test/test.json'), w.show('oma-mahjong/play/bundle.json')], ['{"code":7}', '{"v":3}'], 'and the next mirror run keeps it');
        fs.rmSync(path.join(w.root, 'play'), { recursive: true });
        let failed = false; try { w.run(); } catch (e) { failed = /not in/.test(String(e.stdout) + String(e.stderr)); }
        t.ok(failed && w.show('oma-mahjong/play/bundle.json') === '{"v":3}', 'a repo without the published game mirrors nothing and keeps what was there');
      } finally { fs.rmSync(w.dir, { recursive: true, force: true }); }
    },
  },
];
