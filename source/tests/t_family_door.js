/* The family door (owner, 17 Dec 2026: "it should be smarter than to just open the game", "the button should be more
   prominently on the top to make a own family and send the circle to other people").
   - The website's family links open the game on the right screen: ?familie=nieuw | code | open, next to ?kring=CODE.
   - The Android app gets the same through window.familyDoor (MainActivity, omajong://family?do=...).
   - On an iPhone the link stays in the address so the home-screen icon carries it, and is acted on once there.
   - The family button sits at the top of the home screen and follows where the player is. */
'use strict';
const HOME = 'https://omasmahjong.nl/play/';
const launch = () => { window.__familyLaunch = true; };
// omasmahjong.nl/play/ played by the test server (as in t_move.js), for what only happens on the real address or on https
const routes = lib => [[HOME + '**', async route => {
  const u = new URL(route.request().url());
  return route.fulfill({ response: await route.fetch({ url: lib.server.url + u.pathname.replace(/^\/play\//, '') }) });
}]];
function atHome(arg) {
  window.__familyLaunch = true;
  window.__move = { on: true, home: arg.home };
  if (location.hostname === 'omasmahjong.nl') try { delete Navigator.prototype.serviceWorker; } catch (e) { }
  if (arg.standalone) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
}
const fam = (FakeDB, extra = {}) => new FakeDB({ founders: { count: 120 }, ...extra });
const withLink = (p, q) => p.goto(new URL(q, p.url()).href).then(() => p.waitForFunction(() => window.__mjReady === true));
const cardOf = name => ({ name, avatar: '🙂', points: 100, level: 5, wk: '', wkPts: 0, wkV: 2, t: 1 });

module.exports = [
  {
    name: 'family door: the website\'s family links open the game on the right screen',
    async run(t, lib) {
      const { FakeDB, modal, click, sleep } = lib;
      // make a family: straight to the name of the new family, and the link leaves the address
      const a = await t.phone({ db: fam(FakeDB), init: launch, state: { level: 5, pid: 'test-door-a', name: 'Famke' } });
      await withLink(a, '?familie=nieuw');
      await a.waitForSelector('#ciName', { timeout: 6000 });
      t.ok(/Nieuwe familie/.test((await modal(a)).title), 'Nieuwe familie is open');
      t.eq(await a.evaluate(() => location.search), '', 'the link is gone from the address (a reload does not ask again)');
      await a.fill('#ciName', 'De Zonnebloemen'); await click(a, '#ciMake');
      await a.waitForSelector('#ivClose');
      t.ok((await modal(a)).text.includes('omasmahjong.nl/uitnodiging/?c='), 'and making it goes on to the invite');
      // the same link for someone who already has a family of their own: that family with its invite, not a second one
      await withLink(a, '?familie=nieuw');
      await a.waitForSelector('#ciInvite', { timeout: 6000 });
      t.ok(!await a.$('#ciName') && /De Zonnebloemen/.test((await modal(a)).title), 'an owner sees the family and Uitnodigen', await modal(a));

      // a new player without a name: the name first, then the new family
      const b = await t.phone({ db: fam(FakeDB), init: launch, state: { level: 1, pid: 'test-door-b', name: '' } });
      await withLink(b, '?familie=nieuw');
      await b.waitForSelector('#nmIn', { timeout: 6000 });
      await b.fill('#nmIn', 'Bram'); await click(b, '#nmOk');
      await b.waitForSelector('#ciName', { timeout: 6000 });
      t.ok(true, 'the name comes first, then Nieuwe familie');

      // type a code, and my families
      const c = await t.phone({ db: fam(FakeDB), init: launch, state: { level: 5, pid: 'test-door-c', name: 'Cor' } });
      await withLink(c, '?familie=code');
      await c.waitForSelector('#ivCode', { timeout: 6000 });
      t.ok(true, 'familie=code opens Code invullen');
      await withLink(c, '?familie=open');
      await c.waitForSelector('#ciNew', { timeout: 6000 });
      t.ok(/Familie/.test((await modal(c)).title), 'familie=open opens the family panel');
      await withLink(c, '?familie=%3Cscript%3E'); await sleep(1500);
      t.ok(!await modal(c), 'an unknown word does nothing');

      // a Familiepas code from the payment page: the same ?kring= link ends on "Je Familiepas"
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
      const voucher = [[/cloudfunctions\.net\/passApi\/voucher/, route => route.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ found: true, used: false, life: 'big' }) })]];
      const d = await t.phone({ db: fam(FakeDB), init: launch, routes: voucher, state: { level: 5, pid: 'test-door-d', name: 'Dien' } });
      await withLink(d, '?kring=PASS2345');
      await d.waitForSelector('#vcNew', { timeout: 6000 });
      t.ok(/Je Familiepas/.test((await modal(d)).title), 'a pass code in the link opens "Je Familiepas"');
      for (const p of [a, b, c, d]) t.eq(p.errors, [], 'no errors');

      // without the family launch (an old build) the links do nothing
      const old = await t.phone({ state: { level: 5, pid: 'test-door-old', name: 'Oud' } });
      await withLink(old, '?familie=nieuw'); await sleep(1500);
      t.ok(!await modal(old), 'families off: the link is ignored');
    },
  },
  {
    name: 'family door: it waits for a pop-up that is in the way, and the Android app passes it on',
    async run(t, lib) {
      const { FakeDB, modal, click, sleep } = lib;
      // a new player on omasmahjong.nl is first asked "did you already play?"; the family link comes after that, not instead of it
      const p = await t.phone({ db: fam(FakeDB), init: atHome, initArg: { home: HOME }, routes: routes(lib), url: HOME + '?familie=nieuw', state: null });
      await p.waitForSelector('#mvNew', { timeout: 8000 });
      await sleep(1600);
      t.ok(await p.$('#mvNew') && !await p.$('#ciName'), 'the first question stays on screen');
      await click(p, '#mvNew');
      await p.waitForSelector('#nmIn', { timeout: 6000 });
      await p.fill('#nmIn', 'Nieuw'); await click(p, '#nmOk');
      await p.waitForSelector('#ciName', { timeout: 6000 });
      t.ok(true, 'then the name, then Nieuwe familie');
      t.eq(p.errors, [], 'no errors');

      // the Android app (MainActivity.passDoor): a link while a level is open. The level is kept and the family opens.
      const app = await t.phone({ db: fam(FakeDB), init: launch, state: { level: 5, pid: 'test-door-app', name: 'Ans' } });
      await app.evaluate(() => window.__mjBoot);
      await lib.startLevel(app, 5);
      await app.evaluate(() => window.familyDoor('nieuw'));
      await app.waitForSelector('#ciName', { timeout: 6000 });
      t.eq(await app.evaluate(() => [curScreen, !!loadCur()]), ['home', true], 'the level is put away like the back button does');
      await app.evaluate(() => closeModal()); await sleep(300);
      await app.evaluate(() => window.familyDoor('<script>')); await sleep(1200);
      t.ok(!await modal(app), 'a bad word from a link is ignored');
      t.eq(app.errors, [], 'no errors');
    },
  },
  {
    name: 'family door on an iPhone: home-screen steps first, the link stays in the address and is used once from the icon',
    async run(t, lib) {
      const { FakeDB, modal, click, sleep } = lib;
      const db = fam(FakeDB);
      // Safari, a new player: the steps instead of a family that would stay behind in Safari; the address keeps the link
      // and the manifest is gone, so "Zet op beginscherm" saves this very address
      const safari = await t.phone({ db, ios: true, init: atHome, initArg: { home: HOME }, routes: routes(lib), url: HOME + '?familie=nieuw', state: { level: 1, pid: 'test-ios-s', name: '', moveAsked: true, iosTip: false } });
      await safari.waitForSelector('#iosOk', { timeout: 8000 });
      const m = await modal(safari);
      t.ok(/beginscherm/.test(m.title) && /Daar maak je je familie/.test(m.text), 'the home-screen steps, with where the family is made', m);
      t.eq(await safari.evaluate(() => [location.search, !!document.querySelector('link[rel="manifest"]')]), ['?familie=nieuw', false], 'the link stays in the address, the manifest link is gone');
      await click(safari, '#iosOk'); await sleep(1200);
      t.ok(!await safari.$('#ciName'), 'no family is started in Safari by the link');

      // the icon made from that address: Nieuwe familie on its first start only
      const icon = await t.phone({ db, ios: true, init: atHome, initArg: { home: HOME, standalone: true }, routes: routes(lib), url: HOME + '?familie=nieuw', state: { level: 1, pid: 'test-ios-a', name: 'Rashmi', moveAsked: true } });
      await icon.waitForSelector('#ciName', { timeout: 8000 });
      t.ok(true, 'the home-screen game opens on Nieuwe familie');
      await icon.reload(); await icon.waitForFunction(() => window.__mjReady === true); await icon.evaluate(() => window.__mjBoot); await sleep(1800);
      t.ok(!await modal(icon), 'the next start from the same icon is a plain start', await modal(icon));

      // an invite: Safari keeps the code in the address, the icon offers it once
      const host = await t.phone({ db, init: launch, state: { level: 5, pid: 'test-ios-host', name: 'Oma' } });
      await host.evaluate(() => window.__mjBoot);
      await host.evaluate(() => startCircle()); await host.fill('#ciName', 'Familie Jansen'); await click(host, '#ciMake'); await host.waitForSelector('#ivClose');
      const code = await host.evaluate(() => S.circleCodes[S.circleCur]);
      const s2 = await t.phone({ db, ios: true, init: atHome, initArg: { home: HOME }, routes: routes(lib), url: HOME + '?kring=' + code, state: { level: 8, pid: 'test-ios-s2', name: 'Tim', moveAsked: true } });
      await s2.waitForSelector('#ivJoin', { timeout: 8000 });
      t.eq(await s2.evaluate(() => [location.search.length > 0, !!document.querySelector('link[rel="manifest"]')]), [true, false], 'Safari: the code stays in the address for the home-screen icon');
      const i2 = await t.phone({ db, ios: true, init: atHome, initArg: { home: HOME, standalone: true }, routes: routes(lib), url: HOME + '?kring=' + code, state: { level: 1, pid: 'test-ios-a2', name: 'Lisa', moveAsked: true } });
      await i2.waitForSelector('#ivJoin', { timeout: 8000 });
      await click(i2, '#ivJoin'); await sleep(1200);
      t.ok(!!db.get('circles/' + await host.evaluate(() => S.circleCur) + '/members/test-ios-a2'), 'the home-screen game joins with the code it was made with');
      await i2.reload(); await i2.waitForFunction(() => window.__mjReady === true); await i2.evaluate(() => window.__mjBoot); await sleep(1800);
      t.ok(!await modal(i2) && !await i2.evaluate(() => S.inviteCode), 'and never asks again on later starts');
      for (const p of [safari, icon, s2, i2]) t.eq(p.errors, [], 'no errors');
    },
  },
  {
    name: 'family button on home: at the top, and it follows where the player is (make, invite, my family)',
    async run(t, lib) {
      const { FakeDB, modal, click, sleep } = lib;
      const db = fam(FakeDB);
      for (const size of [[390, 844], [360, 640], [412, 915]]) {
        const s = await t.phone({ db: fam(FakeDB), init: launch, size, state: { level: 5, pid: 'test-top-' + size[0], name: 'Maat', theme: 'sunflower', bg: 'sunfield' } });
        await s.evaluate(() => window.__mjBoot); await sleep(400);
        const g = await s.evaluate(() => {
          const b = q => document.querySelector(q).getBoundingClientRect();
          return { bar: b('#btnHomeFamily').top >= b('#home .home-top').bottom - 1 && b('#btnHomeFamily').bottom <= b('#btnPlay').top,
            title: b('#home .logo h1').top >= b('#btnHomeFamily').bottom && b('#home .logo h1').bottom <= b('#btnPlay').top,
            fits: document.querySelector('#home').scrollHeight <= innerHeight, wide: b('#btnHomeFamily').width / innerWidth };
        });
        t.ok(g.bar, `${size}: the family button is right under the top row, above Spelen`, g);
        t.ok(g.title && g.fits, `${size}: the name of the game is whole and nothing is cut off`, g);
        t.ok(g.wide > 0.85, `${size}: it spans the screen`, g);
        await s.ctx.close();
      }
      const p = await t.phone({ db, init: launch, state: { level: 5, pid: 'test-top', name: 'Famke' } });
      await p.evaluate(() => window.__mjBoot); await sleep(300);
      const read = () => p.evaluate(() => [document.querySelector('#homeFamily').dataset.state, document.querySelector('#homeFamilyTitle').textContent, document.querySelector('#homeFamilyCount').textContent, !document.querySelector('#btnHomeInvite').hidden]);
      t.eq(await read(), ['none', 'Speel met je familie', 'Nog 130 plekken bij de eerste 250', false], 'no family yet: Speel met je familie with the places left');
      await click(p, '#btnHomeFamily');
      t.ok(await p.$('#ciNew') && await p.$('#ciCode'), 'one tap: Nieuwe familie or Code invullen');
      await click(p, '#ciNew'); await p.fill('#ciName', 'De Zonnebloemen'); await click(p, '#ciMake');
      await p.waitForSelector('#ivClose'); await click(p, '#ivClose');
      await p.evaluate(() => show('home')); await sleep(300);
      t.eq(await read(), ['alone', 'Nodig je familie uit', 'De Zonnebloemen', false], 'my family with nobody in it yet: invite');
      await click(p, '#btnHomeFamily');
      await p.waitForSelector('#ivCopy');
      t.ok((await modal(p)).text.includes('omasmahjong.nl/uitnodiging/?c='), 'one tap shares the invite');
      await click(p, '#ivClose');
      // someone joins
      const cid = await p.evaluate(() => S.circleCur), c = db.get('circles/' + cid);
      c.members['test-top-oma'] = cardOf('Oma'); c.n = 2; db.set('circles/' + cid, c);
      await p.evaluate(() => fetchCircleRanking()); await p.evaluate(() => show('home')); await sleep(300);
      t.eq(await read(), ['family', 'De Zonnebloemen', '2 spelers', true], 'a family with others: its name, and Uitnodigen beside it');
      await click(p, '#btnHomeInvite');
      await p.waitForSelector('#ivCopy');
      t.ok(true, 'Uitnodigen shares the invite');
      await click(p, '#ivClose');
      await click(p, '#btnHomeFamily'); await sleep(300);
      t.eq(await p.evaluate(() => curScreen), 'ranking', 'the name opens the family ranking');
      t.eq(p.errors, [], 'no errors');
      // grandma mode keeps its calm home screen
      const oma = await t.phone({ db: fam(FakeDB), init: launch, state: { level: 5, pid: 'test-top-care', name: 'Oma', ...lib.GRANDMA } });
      await oma.evaluate(() => window.__mjBoot); await sleep(300);
      t.ok(await oma.evaluate(() => document.querySelector('#homeFamily').hidden || !careMode()), 'not shown in grandma mode');
    },
  },
  {
    name: 'family door: the family bar on home sits clear of the coins and the gear above it (2.01.3 hotfix)',
    async run(t, { FakeDB, sleep }) {
      for (const size of [[411, 822], [360, 640], [390, 820]]) {
        const p = await t.phone({ db: fam(FakeDB), init: launch, size, state: { level: 30, pid: 'test-door-gap', name: 'Gap' } });
        await p.evaluate(() => { try { closeModal(); } catch (e) { } show('home'); }); await sleep(400);
        const m = await p.evaluate(() => { const f = document.querySelector('#homeFamily'), r = e => e.getBoundingClientRect();
          return { shown: !f.hidden, famTop: r(f).top, above: Math.max(...[...document.querySelectorAll('.home-top > *')].map(e => r(e).bottom)) }; });
        t.ok(m.shown, 'the family bar shows', m);
        t.ok(m.famTop - m.above >= 8, `${size.join('x')}: at least 8 px under the coins and the gear (their 3D edge is 5 px)`, m);
        await p.ctx.close();
      }
    },
  },
];
