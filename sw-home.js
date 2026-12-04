/* A home-screen icon made from the download page (iPhone, Dennis 2026-12-03: Rashmi's opened on
   "Speel op iPhone" and only later reached the game): open the game straight away, also offline.
   Only the download page registers this, and only when it runs as a home-screen app, so visitors in
   Safari still see the download page. Everything except the download page itself is left alone
   (the game has its own worker in play/, the dashboard needs none). */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  const home = new URL('./', self.registration.scope), path = new URL(e.request.url).pathname;
  if (path === home.pathname || path === home.pathname + 'index.html') e.respondWith(Response.redirect(new URL('play/', home).href, 302));
});
