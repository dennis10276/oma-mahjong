/* Offline support for the web / iPhone version.

   When this file is installed it saves the whole game for its own version on the phone at once
   (the page, every script, the style, the fonts and the icons), so the game opens without
   internet even if it was opened online only once. Before 1.86 only files that happened to pass
   by were saved, and on an iPhone those saves were often cut off, so the game did not open offline.

   - The page: the saved copy at once (1.90, so the game opens right away on the iPhone). Only the
     reload the game does for a new version (?v=<new>) goes to the internet first, and falls back to
     the saved page after a few seconds without an answer or with no connection at all.
   - Files in v/<version>/ never change: the saved copy first.
   - version.json / bundle.json (update checks) and the database are never saved.

   release.py fills in VERSION and FILES (in source/www they are empty, so tests ignore this). */
'use strict';
const VERSION = '2.02.5';
const FILES = ["v/2.02.5/tiles.js", "v/2.02.5/js/core/audio.js", "v/2.02.5/layouts.js", "v/2.02.5/hard.js", "v/2.02.5/levels-hard.js", "v/2.02.5/levels-early.js", "v/2.02.5/js/rules.js", "v/2.02.5/js/lang.js", "v/2.02.5/js/core/util.js", "v/2.02.5/js/features/shop/catalog.js", "v/2.02.5/js/features/figure/figure.js", "v/2.02.5/js/features/shop/shop.js", "v/2.02.5/js/core/save.js", "v/2.02.5/js/core/auth.js", "v/2.02.5/js/features/rewards/streak.js", "v/2.02.5/js/features/grandma/grandma.js", "v/2.02.5/js/features/redo/redo.js", "v/2.02.5/js/features/trophies/trophies.js", "v/2.02.5/js/features/looks/looks.js", "v/2.02.5/js/core/fx.js", "v/2.02.5/js/core/update.js", "v/2.02.5/js/core/screens.js", "v/2.02.5/js/features/looks/screen.js", "v/2.02.5/js/features/shop/screen.js", "v/2.02.5/js/features/trophies/screen.js", "v/2.02.5/js/features/settings/settings.js", "v/2.02.5/js/board.js", "v/2.02.5/js/specials.js", "v/2.02.5/js/features/tips/tips.js", "v/2.02.5/js/features/intro.js", "v/2.02.5/js/features/lessons.js", "v/2.02.5/js/features/clock/clock.js", "v/2.02.5/js/features/loss/loss.js", "v/2.02.5/js/features/rewards/tasks.js", "v/2.02.5/js/features/rewards/chest.js", "v/2.02.5/js/features/rewards/lucky.js", "v/2.02.5/js/features/rewards/gift.js", "v/2.02.5/js/features/rewards/grit.js", "v/2.02.5/js/core/telemetry.js", "v/2.02.5/js/features/family/week.js", "v/2.02.5/js/features/family/ranking.js", "v/2.02.5/js/features/family/race.js", "v/2.02.5/js/features/family/lift.js", "v/2.02.5/js/features/family/card.js", "v/2.02.5/js/features/family/presence.js", "v/2.02.5/js/features/family/passed.js", "v/2.02.5/js/features/family/profile.js", "v/2.02.5/js/features/restore/restore.js", "v/2.02.5/js/features/account/account.js", "v/2.02.5/js/features/move/move.js", "v/2.02.5/js/features/family/hearts.js", "v/2.02.5/js/features/circles/circles.js", "v/2.02.5/js/features/circles/screen.js", "v/2.02.5/js/features/circles/pass.js", "v/2.02.5/js/features/circles/invite.js", "v/2.02.5/js/features/circles/share.js", "v/2.02.5/js/features/circles/challenge.js", "v/2.02.5/js/features/figure/wardrobe.js", "v/2.02.5/js/features/figure/news.js", "v/2.02.5/js/features/ads/ads.js", "v/2.02.5/js/features/ads/web.js", "v/2.02.5/js/features/ads/screen.js", "v/2.02.5/js/features/start/grow.js", "v/2.02.5/js/features/welcome/welcome.js", "v/2.02.5/js/features/win.js", "v/2.02.5/js/features/remind/remind.js", "v/2.02.5/js/main.js", "v/2.02.5/style.css", "v/2.02.5/fonts/EMOJI-LICENSES.md", "v/2.02.5/fonts/emoji-3d.png", "v/2.02.5/fonts/emoji-3d.ttf", "v/2.02.5/fonts/emoji-android.png", "v/2.02.5/fonts/emoji-android.ttf", "v/2.02.5/fonts/emoji-tw.png", "v/2.02.5/fonts/emoji-tw.ttf", "v/2.02.5/fonts/emoji.json", "v/2.02.5/fonts/nunito-latin-700-normal.woff2", "v/2.02.5/fonts/nunito-latin-800-normal.woff2", "v/2.02.5/fonts/nunito-latin-900-normal.woff2", "icons/icon180.png", "icons/icon192.png", "icons/icon512.png", "manifest.webmanifest"];
const CACHE = 'omamj-web';
const PAGE = new URL('./', self.registration.scope).href;   // the page is saved under one address
const WAIT = 4000;                                          // ms before a slow internet loses to the saved page

const plain = res => res.redirected ? res.blob().then(b => new Response(b, { status: res.status, statusText: res.statusText, headers: res.headers })) : res;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    if (VERSION === 'dev' || !FILES.length) return self.skipWaiting();
    const page = await fetch(PAGE, { cache: 'reload' });
    // GitHub can hand out the previous page for a few minutes after a release: then try again later
    if (!page.ok || !(await page.clone().text()).includes(`v/${VERSION}/`)) throw new Error('page not updated yet');
    const c = await caches.open(CACHE);
    await Promise.all(FILES.map(async f => {
      const r = await fetch(f, { cache: 'reload' });
      if (!r.ok) throw new Error('missing ' + f);
      await c.put(new URL(f, self.registration.scope).href, r);
    }));
    await c.put(PAGE, await plain(page));   // last: the page only once all its files are there
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);   // omamj-web-v1 (before 1.86)
    if (VERSION !== 'dev') {
      // keep the files of this version only (older pages reload into this one)
      const c = await caches.open(CACHE);
      for (const r of await c.keys()) {
        const m = new URL(r.url).pathname.match(/\/v\/([\d.]+)\//);
        if (m && m[1] !== VERSION) await c.delete(r);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;     // the database etc. go straight to the network
  if (/\/(version|bundle)\.json$/.test(url.pathname)) return;           // update checks are never saved

  if (req.mode === 'navigate') {
    // the saved page opens at once (owner, 2026-12-03: on the iPhone it should open right away). It is
    // always complete: installing a new version saves its page last. Updates still arrive: the game
    // checks version.json and then reloads with ?v=<new>, and that reload goes to the internet first.
    if (!url.searchParams.has('v')) {
      e.respondWith(caches.match(PAGE).then(saved => saved || fetch(req)));
      return;
    }
    const net = fetch(req.url, { cache: 'no-cache' }).then(async res => {
      if (res && res.ok) { const copy = await plain(res.clone()); await (await caches.open(CACHE)).put(PAGE, copy); }
      return res;
    });
    e.waitUntil(net.catch(() => { }));   // a slow answer still updates the saved page
    const timer = new Promise(ok => setTimeout(ok, WAIT));
    e.respondWith((async () => {
      const saved = () => caches.match(PAGE);
      try {
        const res = await Promise.race([net, timer.then(saved)]);
        if (res) return res.redirected ? plain(res) : res;
        return await net;
      } catch (err) {
        return (await saved()) || Response.error();
      }
    })());
    return;
  }

  if (/\/v\/[\d.]+\//.test(url.pathname)) {
    // a version's files never change: the saved copy first
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); }
      return res;
    })));
    return;
  }

  // everything else (icons, manifest, the old root files): the internet first, the saved copy without it
  e.respondWith(fetch(req).then(res => {
    if (res && res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || Response.error())));
});
