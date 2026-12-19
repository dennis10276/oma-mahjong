/* omasmahjong.nl is the public address (owner, 19 Dec 2026: "Can we make omasmahjong.nl the public facing site? it fits
   the new name better"). omajong.nl keeps working for good: its own Firebase Hosting site forwards every website page to
   the same page on omasmahjong.nl (query included: invite links carry ?c=CODE) and keeps serving what older apps and
   home-screen games read there (/play/, apk.json, Omajong.apk). Nothing that once worked at omajong.nl may break.
   The game side (move screen, quiet home-screen apps) is in t_move.js; the clipboard invite in t_site_family.js. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');

const SRC = path.join(__dirname, '..');
const NEW = 'https://omasmahjong.nl';
const hostingOf = () => JSON.parse(fs.readFileSync(path.join(SRC, 'website', 'firebase.json'), 'utf8')).hosting;
// what Firebase would answer for a path on the old site: the forward address, or null when the file itself is served
function forward(old, p) {
  for (const r of old.redirects || []) {
    if (r.source === p) return r.destination;
    if (r.regex) {
      const m = new RegExp(r.regex.replace(/\(\?P</g, '(?<')).exec(p);
      if (m) return r.destination.replace(/:(\w+)/g, (_, n) => m.groups[n] || '');
    }
  }
  return null;
}
let built = null;
function build() {
  if (built) return built;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omasmahjong-site-'));
  execFileSync(process.execPath, [path.join(SRC, 'website', 'build.js'), dir], { stdio: 'pipe' });
  return (built = dir);
}

module.exports = [
  {
    name: 'domain move: two Hosting sites; omajong.nl forwards every page and keeps what older apps read',
    async run(t) {
      const h = hostingOf();
      t.eq(h.map(x => x.site), ['omasmahjong', 'omajong'], 'the new site and the old one, from the same build');
      const [neu, old] = h;
      t.eq(neu.public, old.public, 'both serve the same folder');
      t.eq(neu.redirects, undefined, 'the new site forwards nothing');
      t.eq(JSON.stringify(old.headers), JSON.stringify(neu.headers), 'the old site keeps the same headers (CORS on /play/*.json, fonts, apk.json)');
      // every page the build makes is forwarded to the same page; everything else stays
      const dist = build();
      const KEEP = ['play', 'apk.json', 'Omajong.apk', 'edit', 'assets', 'img', 'favicon.png', '404.html'];
      for (const e of fs.readdirSync(dist)) {
        const p = '/' + e + (fs.statSync(path.join(dist, e)).isDirectory() ? '/' : '');
        if (KEEP.includes(e)) t.eq(forward(old, p), null, `${p} stays on omajong.nl`);
        else t.eq(forward(old, p), NEW + p, `${p} is forwarded to the same page`);
      }
      for (const p of ['/play/', '/play/bundle.json', '/play/version.json', '/play/fonts/emoji-tw.ttf', '/play/v/2.02.6/js/rules.js', '/apk.json', '/Omajong.apk', '/edit/'])
        t.eq(forward(old, p), null, `${p}: older apps and home-screen games keep reading it at omajong.nl`);
      for (const [p, to] of [['/', NEW + '/'], ['/uitnodiging/', NEW + '/uitnodiging/'], ['/en/invite/', NEW + '/en/invite/'], ['/familiepas/klaar/', NEW + '/familiepas/klaar/'],
        ['/en/family-pass/done/', NEW + '/en/family-pass/done/'], ['/verwijderen/', NEW + '/verwijderen/'], ['/en/privacy/', NEW + '/en/privacy/'], ['/en', NEW + '/en']])
        t.eq(forward(old, p), to, `${p} -> ${to}`);
      t.ok(old.redirects.every(r => r.type === 301), 'forwards are permanent (search engines move the pages along)');
      // the workflow forwards only once omasmahjong.nl answers, and checks the old address after every deploy
      const wf = fs.readFileSync(path.join(SRC, 'tools', 'website.yml'), 'utf8');
      t.ok(/hosting:omasmahjong/.test(wf) && /hosting:omajong/.test(wf) && /check_old_site\.js/.test(wf) && /delete h\.redirects/.test(wf),
        'the Website workflow deploys both, and omajong.nl keeps the whole site until omasmahjong.nl answers');
      t.eq(fs.readFileSync(path.join(SRC, '..', '.github', 'workflows', 'website.yml'), 'utf8'), wf, 'the live workflow is the same file');
    },
  },
  {
    name: 'domain move: the website, the game and the server speak of omasmahjong.nl; the counter and the app know both',
    async run(t) {
      const dist = build();
      const home = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
      t.ok(home.includes('<link rel="canonical" href="https://omasmahjong.nl/">'), 'the home page names omasmahjong.nl as its address');
      t.ok(/<loc>https:\/\/omasmahjong\.nl\//.test(fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8')) && !/omajong\.nl\//.test(fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8')), 'the sitemap too');
      // the visit counter counts on both addresses (it only counted omajong.nl: on the new address it would stay silent)
      const site = fs.readFileSync(path.join(SRC, 'website', 'assets', 'site.js'), 'utf8');
      const hostRe = new RegExp(/!\/(.+?)\/\.test\(location\.hostname\)\) return;/.exec(site)[1]);
      t.eq(['omasmahjong.nl', 'omajong.nl', 'www.omasmahjong.nl', 'evil-omasmahjong.nl.example.com'].map(h => hostRe.test(h)), [true, true, true, false], 'the counter runs on both addresses only');
      const S = require(path.join(SRC, 'functions', 'lib', 'site.js'));
      t.eq(['omasmahjong.nl', 'www.omasmahjong.nl', 'omajong.nl', 'google.nl'].map(h => S.source(h)), ['direct', 'direct', 'direct', 'google'], 'a visit from either address counts as direct');
      // the Android app reads invites of both addresses (new APKs; older ones get the omajong.nl form from the site)
      const java = fs.readFileSync(path.join(SRC, 'android', 'src', 'main', 'java', 'nl', 'oma', 'mahjong', 'MainActivity.java'), 'utf8');
      const inv = new RegExp(/\.compile\("(.+?)"\)\.matcher/.exec(java)[1].replace(/\\\\/g, '\\'));
      const code = s => { const m = inv.exec(s); return m ? m[1] : null; };
      t.eq([code('Doe mee: https://omasmahjong.nl/uitnodiging/?c=ABCD2345&van=Ria'), code('https://omajong.nl/en/invite/?c=PQRS2345'), code('https://omasmahjong.nl/uitnodiging/?c=ABCD23456')],
        ['ABCD2345', 'PQRS2345', null], 'the app finds an invite of either address on the clipboard');
      t.ok(/"omasmahjong\.nl"\.equals\(u\.getHost\(\)\)/.test(java) && /"omajong\.nl"\.equals\(u\.getHost\(\)\)/.test(java), 'web links (asleep) know both addresses');
      t.ok(/android:host="omasmahjong\.nl"/.test(fs.readFileSync(path.join(SRC, 'android', 'src', 'main', 'AndroidManifest.xml'), 'utf8')), 'and so does the manifest');
      // what a player reads in the game: omasmahjong.nl, never a link to the old pages (mail addresses stay @omajong.nl)
      const lang = fs.readFileSync(path.join(SRC, 'www', 'js', 'lang.js'), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
      t.eq((lang.match(/[\w.@-]*omajong\.nl[\w/]*/g) || []).filter(x => !/^(support|privacy)@omajong\.nl$/.test(x)), [], 'no omajong.nl in the game\'s texts except the mail addresses');
      for (const f of ['features/circles/share.js', 'features/circles/challenge.js'])
        t.ok(!/[^@]omajong\.nl/.test(fs.readFileSync(path.join(SRC, 'www', 'js', f), 'utf8')), `${f} shares omasmahjong.nl`);
      // release.py waits for the new home before a release (phones follow RULES.move.home right away)
      const py = execFileSync('python3', ['-c', 'import sys, importlib.util as u; s = u.spec_from_file_location("r", sys.argv[1]); m = u.module_from_spec(s); s.loader.exec_module(m); print(m.MOVE_HOME)',
        path.join(SRC, 'release.py')], { encoding: 'utf8' }).trim();
      t.eq(py, 'https://omasmahjong.nl/play/', 'release.py checks omasmahjong.nl/play/version.json before a release');
      // the Mollie return address stays omajong.nl until Mollie approved omasmahjong.nl (omajong.nl forwards to the same page)
      t.ok(/defineString\('SITE', \{ default: 'https:\/\/omajong\.nl' \}\)/.test(fs.readFileSync(path.join(SRC, 'functions', 'index.js'), 'utf8')), 'payments still return through omajong.nl (Mollie approves a new domain first)');
    },
  },
];
