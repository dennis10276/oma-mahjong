/* The game is called Oma's Mahjong (owner, 19 Dec 2026: "We are switching from name. We are going for Oma's Mahjong in
   the app and website. Change everything now"). Before, players saw "Omajong" (from 14 Dec). What stays Omajong: the
   web address omajong.nl and its e-mail addresses, the app file Omajong.apk, the business at the KvK ("Omajong
   (eenmanszaak)") and names inside the code (log tags, OmajongTEST). Everything a player, a buyer or a search engine
   reads says Oma's Mahjong. On Google Play the name is "Oma's Mahjong Puzzle" (the owner's pick, same day), but no title on the site says
   Puzzle (owner, same day: "Dont mention Puzzle in titles on the site"). */
'use strict';
const fs = require('fs'), path = require('path');

// "Omajong" as a word, not omajong.nl / @omajong.nl / Omajong.apk, and not the business's own name at the KvK.
const OLD = /\bOmajong\b(?!\.apk)/g;
const LEGAL = /Omajong \((eenmanszaak|sole proprietorship)\)|(bedrijf|business) Omajong/g;

function files(root) {
  const out = [], walk = (d, ok) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') walk(f, ok); } else if (ok(f)) out.push(f);
    }
  };
  const W = path.join(root, 'www'), S = path.join(root, 'website'), A = path.join(root, 'android', 'src');
  walk(path.join(W, 'js'), f => /\.js$/.test(f));
  out.push(path.join(W, 'index.html'), path.join(W, 'manifest.webmanifest'));
  walk(path.join(S, 'pages'), f => /\.html$/.test(f));
  walk(path.join(S, 'assets'), f => /\.js$/.test(f));
  out.push(path.join(S, 'build.js'), path.join(S, 'config.json'), path.join(S, 'editor.html'));
  walk(path.join(root, 'site'), f => /\.html$/.test(f));
  walk(A, f => /strings\.xml$/.test(f));
  out.push(path.join(A, 'main', 'java', 'nl', 'oma', 'mahjong', 'Reminders.java'),
    path.join(A, 'debug', 'java', 'nl', 'oma', 'mahjong', 'TestChannel.java'));
  walk(path.join(root, 'functions', 'lib'), f => /\.js$/.test(f));
  out.push(path.join(root, 'functions', 'index.js'));
  return out.filter(f => fs.existsSync(f));
}

module.exports = [
  {
    name: "brand name: players, buyers and the site see Oma's Mahjong, never the old name Omajong",
    async run(t, lib) {
      const left = [];
      for (const f of files(lib.ROOT)) {
        fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
          if ((line.replace(LEGAL, '').match(OLD) || []).length) left.push(`${path.relative(lib.ROOT, f)}:${i + 1}: ${line.trim().slice(0, 120)}`);
        });
      }
      t.eq(left, [], 'no "Omajong" left where people read it (the web address, Omajong.apk and the KvK business may stay)');
      const xml = f => fs.readFileSync(path.join(lib.ROOT, 'android', 'src', f, 'res', 'values', 'strings.xml'), 'utf8');
      t.ok(/<string name="app_name">Oma\\'s Mahjong<\/string>/.test(xml('main')), "the Android app is called Oma's Mahjong (apostrophe escaped for Android)");
      t.ok(/<string name="app_name">Oma\\'s Mahjong test<\/string>/.test(xml('debug')), "and the test app Oma's Mahjong test");
      const man = JSON.parse(fs.readFileSync(path.join(lib.ROOT, 'www', 'manifest.webmanifest'), 'utf8'));
      t.eq([man.name, man.short_name], ["Oma's Mahjong", "Oma's Mahjong"], 'the home-screen name on iPhone and in browsers');
      const cfg = JSON.parse(fs.readFileSync(path.join(lib.ROOT, 'website', 'config.json'), 'utf8'));
      t.eq([cfg.appName, cfg.playName], ["Oma's Mahjong", "Oma's Mahjong Puzzle"], 'the site shows Oma\'s Mahjong; Puzzle is only the Google Play name');
    },
  },
];
