#!/usr/bin/env node
/* Checks the old address omajong.nl (Firebase Hosting site "omajong") after a deploy, from the Website workflow.
   Since 19 Dec 2026 the public address is omasmahjong.nl (owner: "Can we make omasmahjong.nl the public facing site?").
   The old address must:
     - forward every website page to the same page on omasmahjong.nl, query included (invite links carry ?c=CODE),
     - keep serving what older apps and home-screen games read there: /play/ (the game, bundle.json, version.json),
       /apk.json and /Omajong.apk, and the editor at /edit/.
   node source/tools/check_old_site.js <base url> [--game] [--live]
     --game: the build carries the game at /play/ (previews always, live once config.json gameOnSite is true)
     --live: the live address (only warns when a step fails, the deploy itself already happened) */
'use strict';

const base = String(process.argv[2] || '').replace(/\/+$/, '');
const game = process.argv.includes('--game');
const live = process.argv.includes('--live');
const NEW = 'https://omasmahjong.nl';

const FORWARD = [
  ['/', '/'],
  ['/uitnodiging/?c=TEST2345&van=Ria', '/uitnodiging/?c=TEST2345&van=Ria'],
  ['/en/invite/?c=TEST2345', '/en/invite/?c=TEST2345'],
  ['/familiepas/', '/familiepas/'],
  ['/familiepas/klaar/?ref=abc123', '/familiepas/klaar/?ref=abc123'],
  ['/en/family-pass/done/?ref=abc123', '/en/family-pass/done/?ref=abc123'],
  ['/privacy/', '/privacy/'],
  ['/en/privacy/', '/en/privacy/'],
  ['/verwijderen/', '/verwijderen/'],
  ['/voorwaarden/', '/voorwaarden/'],
  ['/hulp/', '/hulp/'],
  ['/en/', '/en/'],
];
const STAYS = ['/apk.json', '/Omajong.apk', '/edit/'].concat(game ? ['/play/', '/play/version.json', '/play/bundle.json'] : []);

async function main() {
  if (!/^https?:\/\//.test(base)) { console.log('no address for the old site, nothing to check'); return 0; }
  let bad = 0;
  for (const [from, to] of FORWARD) {
    const r = await fetch(base + from, { redirect: 'manual' });
    const loc = r.headers.get('location') || '';
    const ok = (r.status === 301 || r.status === 302) && loc === NEW + to;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${from} -> ${r.status} ${loc}`);
    if (!ok) bad++;
  }
  for (const path of STAYS) {
    const r = await fetch(base + path, { method: path.endsWith('.apk') ? 'HEAD' : 'GET', redirect: 'manual' });
    let ok = r.status === 200;
    if (ok && /\.json$/.test(path)) try { JSON.parse(await r.text()); } catch (e) { ok = false; }
    if (ok && /\/play\/(version|bundle)\.json$/.test(path)) ok = r.headers.get('access-control-allow-origin') === '*';
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${path} stays (${r.status})`);
    if (!ok) bad++;
  }
  if (bad) {
    const msg = `${bad} check(s) on the old address failed`;
    if (live) { console.log(`::warning::${msg}`); return 0; }
    console.log(`::error::${msg}`); return 1;
  }
  console.log('the old address forwards its pages and keeps what older apps read');
  return 0;
}

main().then(code => process.exit(code), e => { console.error(e); process.exit(live ? 0 : 1); });
