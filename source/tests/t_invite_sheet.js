/* The invite sheet (circles/share.js) opens calm and keeps its size. The owner, 19 Dec 2026 (1.0.5): "When I press
   uitnodigen my phone shows a big screen quick then going to a smaller screen. Looks yellow and green": the picture's box
   was a yellow band on dark green until the picture came (a second or more on a phone), it was taken out when the phone
   could not draw the picture (the sheet got smaller), and the sheet bounced past its size on opening. */
'use strict';
const fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www');

const NOW = Date.parse('2026-10-07T15:00:00'), wk = '2026-10-05';
const card = (name, level, pts) => ({ name, avatar: '😊', points: level * 100, level, j: 3, t: NOW - 5e8, wk, wkPts: pts, wkV: 2 });
const routes = [[/\/js\/rules\.js/, async route => {
  const res = await route.fetch();
  route.fulfill({ response: res, body: (await res.text()) + '\nRULES.circles.on = true;\n' });
}]];
const seed = () => ({
  scores: { 'test-dan': { name: 'Dennis', avatar: '😎', level: 40, points: 4000, t: 1 } },
  founders: { count: 3, of: { 'test-dan': 2 }, free: { 'test-dan': 'cgame' } },
  circles: { cgame: { name: 'Game life', owner: 'test-dan', kind: 'founder', cap: 8, n: 2, t: NOW - 5e8,
    members: { 'test-dan': card('Dennis', 40, 80), 'test-bob': card('Bob', 30, 40) } } },
  myCircles: { 'test-dan': { cgame: NOW - 5e8 } },
});
const STATE = { level: 40, pid: 'test-dan', name: 'Dennis', circleCur: 'cgame', theme: 'sunflower', bg: 'sunfield', seen: { all: 1 } };

async function openSheet(t, FakeDB, sleep, failPicture) {
  const p = await t.phone({ db: new FakeDB(seed()), routes, size: [393, 780], state: STATE, init: () => { window.__familyLaunch = true; } });
  await p.evaluate(() => fetchCircleRanking()); await sleep(300);
  await p.evaluate(() => { closeModal(); show('home'); renderHome(); }); await sleep(300);
  if (failPicture) await p.evaluate(() => { window.snapRanking = async () => ''; });   // a phone that cannot draw the picture
  await p.click('#btnHomeInvite');
  await p.waitForSelector('#ivPic');
  return p;
}
const look = p => p.evaluate(() => {
  const box = $('#modalBox'), pic = $('#ivPic'), ph = pic && pic.querySelector('.inv-ph');
  return { h: Math.round(box.getBoundingClientRect().height), anim: getComputedStyle(box).animationName, pic: !!pic, on: !!pic?.classList.contains('on'),
    bg: pic ? getComputedStyle(pic).backgroundImage : '', name: ph ? ph.querySelector('.inv-ph-head b').textContent.trim() : '', rows: ph ? [...ph.querySelectorAll('.inv-ph-row b')].map(b => b.textContent) : [], phShown: ph ? getComputedStyle(ph).opacity : '' };
});

module.exports = [
  {
    name: 'invite sheet: opens calm (no bounce, no dark block), the picture comes in place without changing the size',
    async run(t, { FakeDB, sleep }) {
      const p = await openSheet(t, FakeDB, sleep, false);
      const first = await look(p);
      t.ok(!/\bpop\b/.test(first.anim), 'the sheet does not bounce past its size when it opens', first.anim);
      t.ok(!/rgb\(15, 74, 58\)/.test(first.bg), 'no dark green block while the picture is drawn', first.bg);
      t.eq([first.name, [...first.rows].sort()], ['Game life', ['Bob', 'Dennis']], 'the top of the picture waits in the box: the family and its players');
      await sleep(400);
      const open = await look(p);
      await p.waitForFunction(() => $('#ivPic')?.classList.contains('on'), null, { timeout: 8000 });
      await sleep(400);
      const done = await look(p);
      t.ok(done.pic && done.on, 'the picture of the ranking came', done);
      t.eq(done.h, open.h, 'the sheet kept its size when the picture came');
      t.eq(p.errors, [], 'no errors');
    },
  },
  {
    name: 'invite sheet: a phone that cannot draw the picture keeps the box with the logo and name (the sheet never shrinks)',
    async run(t, { FakeDB, sleep }) {
      const p = await openSheet(t, FakeDB, sleep, true);
      await sleep(400);
      const open = await look(p);
      await sleep(1600);   // past the 0.9 s wait and the (failed) drawing
      const later = await look(p);
      t.ok(later.pic && !later.on && later.name === 'Game life' && later.phShown === '1', 'the box stays with the logo and the name', later);
      t.eq(later.h, open.h, 'the sheet kept its size');
      t.ok(await p.evaluate(() => !!$('#ivSend')), 'and it can still be sent (without a picture)');
      t.eq(p.errors, [], 'no errors');
    },
  },
  {
    // The Android app runs the game from file://: there the page may not read its own files, and the logo drawn from a file
    // locked the canvas and the style sheet was closed, so the picture never came or came as bare text (the owner, 19 Dec 2026:
    // "the picture doesn't look nice"). The logo, fonts and styles now come from the website, which allows that (website/firebase.json).
    name: 'invite sheet: the picture of the ranking also comes in the Android app (game from file://)',
    async run(t, { FakeDB, sleep }) {
      const site = [];
      const routes = [
        [/omasmahjong\.nl\/play\/(version|bundle)\.json/, r => r.fulfill({ status: 404, body: '' })],
        [/^https:\/\/omasmahjong\.nl\/play\/(fonts\/nunito-[\w-]+\.woff2|icons\/icon192\.png|style\.css)/, r => {
          const rel = new URL(r.request().url()).pathname.replace('/play/', ''); site.push(rel);
          r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(path.join(WWW, rel)) });
        }],
      ];
      const p = await t.phone({ url: 'file://' + path.join(WWW, 'index.html'), db: new FakeDB(seed()), routes, size: [393, 780], state: STATE, init: () => { window.__familyLaunch = true; } });
      await p.evaluate(() => { RULES.circles.on = true; return fetchCircleRanking(); }); await sleep(300);
      await p.evaluate(() => { closeModal(); show('home'); renderHome(); }); await sleep(300);
      await p.click('#btnHomeInvite');
      await p.waitForSelector('#ivPic');
      const on = await p.waitForFunction(() => $('#ivPic')?.classList.contains('on'), null, { timeout: 8000 }).then(() => true, () => false);
      t.ok(on, 'the picture of the ranking came');
      t.ok(await p.evaluate(() => /^data:image\/png/.test($('#ivPic .inv-shot')?.src || '')), 'and it is a picture that can be sent');
      t.ok(site.includes('icons/icon192.png') && site.includes('style.css') && site.some(f => f.startsWith('fonts/nunito')), 'the logo, the styles and the fonts came from the website', site);
      t.ok(await p.evaluate(async () => /\.rank-block/.test(await pageCSS())), 'the picture has the styles of the game (not a page of bare text)');
      const fb = fs.readFileSync(path.join(__dirname, '..', 'website', 'firebase.json'), 'utf8');
      t.ok(/"\/play\/fonts\/nunito-\*\.woff2",\s*"headers": \[\s*\{\s*"key": "Access-Control-Allow-Origin"/.test(fb)
        && /"\/play\/icons\/icon192\.png",\s*"headers": \[\s*\{\s*"key": "Access-Control-Allow-Origin"/.test(fb)
        && /"\/play\/style\.css",\s*"headers": \[\s*\{\s*"key": "Access-Control-Allow-Origin"/.test(fb), 'the website lets the app read the logo, the fonts and the styles');
      // offline (the website out of reach): no picture rather than one without styles; the box stays
      await p.evaluate(() => closeModal());
      await p.route(/^https:\/\/omasmahjong\.nl\/play\/style\.css/, r => r.abort());
      t.eq(await p.evaluate(async () => [await pageCSS(), await snapRanking({ fam: 'x', sub: 'y', q: 'z', foot: 'w' })]), [null, ''], 'without the styles there is no picture');
      t.eq(p.errors, [], 'no errors');
    },
  },
];
