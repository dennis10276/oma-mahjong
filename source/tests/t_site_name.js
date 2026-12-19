/* The website shows the game by its name (owner, 18 Dec 2026: "The site should show the game name as in play store";
   19 Dec: the game is Oma's Mahjong, on Play "Oma's Mahjong Puzzle", but "Dont mention Puzzle in titles on the site"): the app name and short description, word for word as in Play Console, above the home page's headline,
   as the home page's title and share name, and in the schema.org data search engines read. Both languages.
   Other pages keep their own title; the 404 page is not the app's page. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');

// The name (Play's name without Puzzle) and Play Console's short descriptions word for word (listing.md).
const PLAY = {
  name: "Oma's Mahjong",
  en: 'Cozy & clever mahjong tile puzzles with keys, ice and hidden tiles',
  nl: 'Rustige & slimme Mahjong puzzels met sleutels, ijs en verborgen stenen',
};

module.exports = [
  {
    name: 'site name: the home page shows the Play Store name and short description, in both languages',
    async run(t, lib) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omajong-name-'));
      try {
        execFileSync('node', [path.join(lib.ROOT, 'website', 'build.js'), dir], { stdio: 'pipe' });
        t.ok(PLAY.name.length <= 30 && PLAY.en.length <= 80 && PLAY.nl.length <= 80, 'within Play\'s limits (30 and 80 characters)');
        const srv = await lib.serve(dir);
        const ctx = await lib.browser.newContext({ viewport: { width: 390, height: 820 }, locale: 'nl-NL' });
        try {
          const p = await ctx.newPage();
          for (const [lang, addr] of [['nl', ''], ['en', 'en/']]) {
            await p.goto(srv.url + addr);
            t.eq(await p.title(), PLAY.name, `${lang}: the home page's title is the Play name`);
            const seen = await p.evaluate(() => {
              const n = document.querySelector('.x-hero .x-name');
              const box = n && n.getBoundingClientRect(), h1 = document.querySelector('.x-hero h1').getBoundingClientRect();
              const ld = document.querySelector('script[type="application/ld+json"]');
              return {
                name: n && n.querySelector('b').textContent, short: n && n.querySelector('span').textContent,
                visible: !!box && box.height > 0 && box.bottom <= h1.top + 1,
                site: (document.querySelector('meta[property="og:site_name"]') || {}).content,
                desc: document.querySelector('meta[name="description"]').content,
                ld: ld && JSON.parse(ld.textContent),
              };
            });
            t.eq([seen.name, seen.short], [PLAY.name, PLAY[lang]], `${lang}: name and short description above the headline`);
            t.ok(seen.visible, `${lang}: they are seen, above the headline`);
            t.eq(seen.site, PLAY.name, `${lang}: shared links carry the Play name`);
            t.ok(seen.desc.startsWith(PLAY[lang] + '. '), `${lang}: the search text starts with the short description`, seen.desc);
            t.eq(seen.ld && [seen.ld.name, seen.ld.description, seen.ld.inLanguage], [PLAY.name, PLAY[lang], lang], `${lang}: search engines read the same name`);
          }
          await p.goto(srv.url + 'en/help/');
          t.eq(await p.title(), 'Help · Oma\'s Mahjong', 'other pages keep their own title');
          t.eq(await p.evaluate(() => document.querySelectorAll('script[type="application/ld+json"]').length), 0, 'and no app data');
          t.ok(!/application\/ld\+json/.test(fs.readFileSync(path.join(dir, '404.html'), 'utf8')), 'the 404 page is not the app\'s page');
          // no title on the site says Puzzle (owner, 19 Dec 2026: "Dont mention Puzzle in titles on the site"); it is only the Play name
          const pages = [], walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.html$/.test(e.name) && pages.push(path.join(d, e.name)));
          walk(dir);
          const puzzle = pages.filter(f => /<title>[^<]*Puzzle|<h[1-3][^>]*>[^<]*Puzzle|class="x-name"><b>[^<]*Puzzle|site_name" content="[^"]*Puzzle|"name":"[^"]*Puzzle/.test(fs.readFileSync(f, 'utf8')));
          t.ok(pages.length > 10 && puzzle.length === 0, 'no page title, heading or app name on the site says Puzzle', puzzle.map(f => path.relative(dir, f)));
        } finally { await ctx.close(); srv.close(); }
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    },
  },
];
