/* 🌐 Iedereen (2026-12-19, the owner: "I think we want a global ranking as well", "10 okay fix with global ranking"):
   with families on, the ranking has a chip for everyone who said yes. Nobody shows there without her own yes (the privacy
   page promised name, level and points to the family only), hearts and cards stay in the family, a player without family
   starts there, a long list shows the top 50 and the few around me, and the shop's 🎁 only shows with someone to give it to.
   Names are invented. */
'use strict';
const fs = require('fs'), path = require('path');
const RULES_JSON = JSON.parse(fs.readFileSync(path.join(__dirname, '../firebase/rules.json'), 'utf8')).rules;

const score = (name, level, more = {}) => ({ name, avatar: '🌷', frame: 'none', level, points: 1000 + level, wk: '2026-10-05', wkV: 2, wkPts: level, t: 1, online: 0, ...more });
const ON = [[/\/js\/rules\.js/, async route => { const res = await route.fetch(); route.fulfill({ response: res, body: (await res.text()) + '\nRULES.circles.on = true;\n' }); }]];
const ME = { name: 'Oma', pid: 'pOma', level: 12, theme: 'sunflower', bg: 'sunfield', coins: 900, econV: 2 };
const rows = p => p.evaluate(() => [...document.querySelectorAll('#rankList .rrow:not(.gap)')].map(r => ({
  name: r.querySelector('.nmt')?.textContent, card: r.hasAttribute('data-pid'), heart: !!r.querySelector('.heart-btn'), me: r.classList.contains('me'), rank: r.querySelector('.rk')?.textContent })));
async function open(t, FakeDB, sleep, { scores, circles, mine, state = {}, size = [392, 800] }) {
  const db = new FakeDB({ scores: { pOma: score('Oma', 12), ...scores }, ...(circles ? { circles, myCircles: { pOma: mine } } : {}) });
  const p = await t.phone({ db, routes: ON, size, state: { ...ME, ...state } });
  await p.evaluate(() => { try { closeModal(); } catch (e) { } show('ranking'); }); await sleep(1200);
  return p;
}
const strangers = { pAnna: score('Anna', 40, { world: true }), pBert: score('Bert', 30, { world: true }), pCor: score('Cor', 50) };   // Cor never said yes

module.exports = [
  {
    name: 'world: the rules take "world" as true/false on a score line (and nothing else)',
    async run(t) {
      for (const at of [RULES_JSON.scores.$id, RULES_JSON.test.scores.$id]) t.eq(at.world, { '.validate': 'newData.isBoolean()' }, 'world is a yes/no');
    },
  },
  {
    name: 'world: without family she starts on 🌐 Iedereen, sees only who said yes, no hearts or cards for strangers; her yes puts her in',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { scores: strangers });
      const bar = await p.evaluate(() => [...document.querySelectorAll('#circleBar .cb-chip')].map(b => b.textContent.trim() + (b.classList.contains('on') ? ' *' : '')));
      t.ok(bar.includes('🌐 *'), 'the everyone chip is on', bar);
      await p.evaluate(() => document.querySelector('#rkAll').click()); await sleep(700);
      const list = await rows(p);
      t.eq(list.map(r => r.name), ['Anna', 'Bert', 'Oma'], 'Anna and Bert said yes; Cor did not and is not there', list);
      t.ok(list.filter(r => !r.me).every(r => !r.heart && !r.card), 'no heart, no card for strangers', list);
      t.ok(await p.evaluate(() => !!document.querySelector('#rankList .world-ask [data-world="1"]')), 'the one question is on top');
      t.eq(p.db.get('scores/pOma').world, undefined, 'not in it before her yes');
      await p.click('#rankList .world-ask [data-world="1"]'); await sleep(900);
      t.eq(await p.evaluate(() => S.world), true, 'her answer is kept');
      t.eq(p.db.get('scores/pOma').world, true, 'her line says so');
      t.eq(await p.evaluate(() => !!document.querySelector('#rankList .world-ask')), false, 'the question is gone');
      // Settings has the switch; off takes her out again
      await p.evaluate(() => openSettings()); await sleep(300);
      await p.click('.tog[data-k="world"]'); await sleep(900);
      t.eq(await p.evaluate(() => S.world), false, 'switched off');
      t.eq(p.db.get('scores/pOma').world, undefined, 'her line no longer says world');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'world: after a no she still sees the list, a quiet "Toch meedoen" at the bottom; English too',
    async run(t, { FakeDB, sleep }) {
      const p = await open(t, FakeDB, sleep, { scores: strangers, state: { world: false, lang: 'en' } });
      const txt = await p.evaluate(() => document.querySelector('#rankList .rank-block').innerText.replace(/\s+/g, ' '));
      t.ok(/Others do not see you here\. Join after all/.test(txt) && !/Join the list/.test(txt), 'the quiet line, not the question', txt);
      t.eq(await p.evaluate(() => document.querySelector('#cbWorld').getAttribute('aria-label')), 'Everyone', 'the chip is named in English');
      await p.click('#rankList .world-off [data-world="1"]'); await sleep(900);
      t.eq(p.db.get('scores/pOma').world, true, 'in after all');
    },
  },
  {
    name: 'world: in a family the family list comes first; 🌐 shows everyone who said yes, family members keep heart and card there',
    async run(t, { FakeDB, sleep }) {
      const fam = { pTom: score('Tom', 20, { world: true }), pIna: score('Ina', 8) };
      const members = { pOma: { ...score('Oma', 12), j: 1 }, pTom: { ...fam.pTom, j: 1 }, pIna: { ...fam.pIna, j: 1 } };
      const p = await open(t, FakeDB, sleep, { scores: { ...strangers, ...fam }, circles: { cfam: { name: 'De Jansens', owner: 'pOma', kind: 'legacy', n: 3, t: 1, members } }, mine: { cfam: 1 }, state: { world: true } });
      await p.evaluate(() => document.querySelector('#rkAll').click()); await sleep(700);
      t.eq((await rows(p)).map(r => r.name), ['Tom', 'Oma', 'Ina'], 'the family first');
      // the owner 19 Dec 2026: the 🌐 sits top left, before the families, as a small globe without text
      const chips = await p.evaluate(() => [...document.querySelectorAll('#circleBar .cb-chip')].map(b => ({ id: b.id, text: b.textContent.trim(), label: b.getAttribute('aria-label'), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, top: b.getBoundingClientRect().top })));
      t.eq(chips[0].id, 'cbWorld', 'the globe is the first chip', chips);
      t.eq(chips[0].text, '🌐', 'only the globe, no word', chips[0]);
      t.eq(chips[0].label, 'Iedereen', 'still named for screen readers', chips[0]);
      t.ok(chips[0].w <= 40 && Math.abs(chips[0].w - chips[0].h) < 2, 'a small round button', chips[0]);
      t.ok(chips[1].text === 'De Jansens' && Math.abs(chips[1].top + chips[1].h / 2 - chips[0].top - chips[0].h / 2) < 2, 'the family chip right next to it, on one line', chips);
      await p.evaluate(() => document.querySelector('#cbWorld').click()); await sleep(900);
      const list = await rows(p);
      t.eq(list.map(r => r.name), ['Anna', 'Bert', 'Tom', 'Oma'], 'everyone who said yes (Ina and Cor did not)', list);
      const tom = list.find(r => r.name === 'Tom'), anna = list.find(r => r.name === 'Anna');
      t.ok(tom.heart && tom.card, 'Tom is family: heart and card', tom);
      t.ok(!anna.heart && !anna.card, 'Anna is not', anna);
      await p.evaluate(() => document.querySelector('#circleBar .cb-chip[data-cid]').click()); await sleep(900);
      t.eq((await rows(p)).map(r => r.name), ['Tom', 'Oma', 'Ina'], 'back to the family');
      // the win screen, hearts and the rest never see the world list
      t.eq(await p.evaluate(() => ranking(undefined, 'all').map(e => e.name)), ['Tom', 'Oma', 'Ina'], 'ranking() without a source is the family');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'world: a long list shows the top 50 and the few around me, with a "···" between',
    async run(t, { FakeDB, sleep }) {
      const many = {};
      for (let i = 0; i < 80; i++) many['p' + i] = score('Speler ' + i, 200 - i, { world: true });
      const p = await open(t, FakeDB, sleep, { scores: many, state: { world: true, level: 130 } });   // place 71
      await p.evaluate(() => document.querySelector('#rkAll').click()); await sleep(700);
      const list = await rows(p), gaps = await p.evaluate(() => document.querySelectorAll('#rankList .rrow.gap').length);
      t.eq(list.length, 57, '50 + me and three on each side', list.length);
      t.eq(list[50].rank, '#68', 'the first after the gap is place 68');
      t.ok(list[53].me && list[53].rank === '#71', 'me at 71', list[53]);
      t.eq(gaps, 1, 'one gap row');
    },
  },
  {
    name: 'shop: Avatars is the first tab, each tab a picture over a word that fits at 360 wide; 🎁 only with family',
    async run(t, { FakeDB, sleep }) {
      for (const lang of ['nl', 'en']) {
        const p = await open(t, FakeDB, sleep, { scores: {}, size: [360, 760], state: { lang } });
        await p.evaluate(() => show('shop')); await sleep(800);
        const tabs = await p.evaluate(() => [...document.querySelectorAll('#shopTabs button')].map(b => {
          return { id: b.dataset.tab, ico: !!b.dataset.ico && getComputedStyle(b, '::before').content.length > 2, fits: b.scrollWidth <= b.clientWidth + 1, on: b.classList.contains('on') }; }));
        t.eq(tabs.map(x => x.id), ['avatars', 'bord', 'muziek', 'familie', 'hulpen'], 'Avatars first');
        t.ok(tabs[0].on, 'the shop opens on Avatars');
        t.ok(tabs.every(x => x.ico && x.fits), 'picture + word, nothing cut (' + lang + ')', tabs);
        const parts = await p.evaluate(() => { const r = document.querySelector('#shop .fig-tabs'), b = [...r.querySelectorAll('button')]; return { one: new Set(b.map(x => Math.round(x.getBoundingClientRect().top))).size, swipes: r.scrollWidth > r.clientWidth, h: Math.min(...b.map(x => x.offsetHeight)) }; });
        t.ok(parts.one === 1 && parts.swipes && parts.h >= 44, 'the wardrobe parts: one row that swipes, buttons 44 px or more', parts);
        await p.evaluate(() => document.querySelector('#shopTabs [data-tab="bord"]').click()); await sleep(600);
        t.eq(await p.evaluate(() => document.querySelectorAll('#shop .gift').length), 0, 'no 🎁 without family (' + lang + ')');
      }
      const members = { pOma: { ...score('Oma', 12), j: 1 }, pTom: { ...score('Tom', 20), j: 1 } };
      const p = await open(t, FakeDB, sleep, { scores: { pTom: score('Tom', 20) }, circles: { cfam: { name: 'De Jansens', owner: 'pOma', kind: 'legacy', n: 2, t: 1, members } }, mine: { cfam: 1 } });
      await p.evaluate(() => show('shop')); await sleep(600);
      await p.evaluate(() => document.querySelector('#shopTabs [data-tab="bord"]').click()); await sleep(600);
      t.ok(await p.evaluate(() => document.querySelectorAll('#shop .gift').length) > 0, 'with family the 🎁 is there');
    },
  },
];
