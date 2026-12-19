'use strict';
module.exports = {
  name: 'family launch: create a private circle, join by invite, no trial or checkout yet',
  async run(t, { FakeDB, sleep, modal, click }) {
    const db = new FakeDB({ founders: { count: 120 } });
    const init = () => { window.__familyLaunch = true; };
    const host = await t.phone({ db, init, state: { level: 5, pid: 'test-host', name: 'Famke' } });
    await host.evaluate(() => window.__mjBoot);
    await host.waitForSelector('#btnHomeFamily');
    t.ok((await host.locator('#homeFamilyCount').textContent()).includes('Nog 130 '), 'home shows how many lifetime spots are left');
    await click(host, '#btnHomeFamily');
    t.ok(/Familie/.test((await modal(host) || {}).title || ''), 'Family Pass is the circle entry point');
    await click(host, '#ciNew');
    t.ok(/een jaar gratis de Familiepas/.test((await modal(host) || {}).text || ''), 'a player can start immediately without a founder seat; it becomes the free one at level 10');
    await host.fill('#ciName', 'De Zonnebloemen');
    await click(host, '#ciMake');
    await host.waitForSelector('#ivClose');
    const [cid, code] = await host.evaluate(() => [S.circleCur, S.circleCodes[S.circleCur]]);
    const circle = db.get('circles/' + cid);
    t.ok(circle && circle.name === 'De Zonnebloemen' && circle.owner === 'test-host', 'the named circle is persisted');
    t.eq(circle.kind, 'extra', 'no more free-for-good launch families (owner, 17 Dec 2026): it becomes her free one when she takes a seat');
    t.eq(await host.evaluate(c => Circles.state(c).id, { ...circle, kind: 'launch' }), 'free', 'a launch family from 2.01 stays free for good');
    t.ok((await modal(host) || {}).text.includes('omasmahjong.nl/uitnodiging/?c=' + code), 'the invite points to the website invite page, not the old game');
    t.eq(db.get('invites/' + code + '/cid'), cid, 'invite resolves to the correct circle');
    const guest = await t.phone({ db, init, state: { level: 3, pid: 'test-guest', name: 'Sam' } });
    await guest.goto(new URL('?kring=' + code, guest.url()).href);
    await guest.waitForSelector('#ivJoin');
    await click(guest, '#ivJoin');
    await sleep(900);
    t.ok(!!db.get('circles/' + cid + '/members/test-guest'), 'Sam joined from the invite');
    t.eq(await guest.evaluate(() => Circles.entries(curCircle()).map(x => x.name).sort()), ['Famke', 'Sam'], 'only the two members are ranked');
    t.ok(await guest.evaluate(() => !familyPass.on() && !RULES.ads.on), 'payments and advertising are off');
    t.ok(!db.get('circles/' + cid + '/trial'), 'the trial timer does not run during the free launch');
    // the Android app opened from the website's invite page (omajong://join?kring=CODE) while it was already running
    const app = await t.phone({ db, init, state: { level: 4, pid: 'test-app', name: 'Ans' } });
    await app.evaluate(() => window.__mjBoot);
    await app.evaluate(c => window.joinInvite(c.toLowerCase()), code);
    await app.waitForSelector('#ivJoin');
    t.ok(true, 'the running app offers the invite it was opened with');
    await app.evaluate(() => window.joinInvite('<script>'));
    t.ok(await app.evaluate(() => !S.inviteCode || S.inviteCode.length === 8), 'a bad code is ignored');
    // all 500 lifetime places taken: new families are no longer free (the pass, once on sale), joining stays free
    const full = await t.phone({ db: new FakeDB({ founders: { count: 250 } }), init, state: { level: 5, pid: 'test-late', name: 'Bas' } });
    await full.evaluate(() => window.__mjBoot);
    await full.waitForSelector('#btnHomeFamily');
    t.ok((await full.locator('#homeFamilyCount').textContent()).includes('vergeven'), 'home says the lifetime spots are gone');
    await click(full, '#btnHomeFamily');
    await click(full, '#ciNew'); await sleep(300);
    t.ok(!await full.$('#ciName'), 'after 500 a new family is not free any more');
    t.ok(await full.evaluate(() => !freeFamilyLaunch() && familyLaunchOn()), 'the free launch ended by itself, the family entry stays');
    const priority = await t.phone({ db: new FakeDB({ founders: { count: 248 } }), init, state: { level: 11, pid: 'test-priority', name: 'Noor' } });
    await priority.evaluate(() => window.__mjBoot);
    t.ok((await priority.locator('#homeFamilyCount').textContent()).includes('Nog 1 '), 'claiming a lifetime place updates the remaining counter');
    const old = await t.phone({ state: { level: 5, pid: 'test-old' } });
    t.ok(await old.evaluate(() => !circlesOn()), 'legacy and Android builds without the web flag are unchanged');
  },
};
