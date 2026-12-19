'use strict';
/* Families that grow (owner, 19 Dec 2026: "We need players to want to create their own families and mostly invite more
   people", then "update privacy page and ok" on the proposal): the free places in the ranking and the win box, the +2
   places told to an invited player and to the family, a full family that is no dead end, the panel's new buttons, the
   inviter hearing who joined (with Welkomstbloemen once), and the family week goal with its Monday chest.
   Names are invented. */
const T = '2026-10-07', WK = '2026-10-05', LAST = '2026-09-28', NOW = Date.parse(T + 'T15:00:00');
const init = () => { window.__familyLaunch = true; };
const line = (name, wkPts, more = {}) => ({ name, avatar: '🌷', frame: 'none', points: 900, level: 40, wk: WK, wkPts, wkV: 2, t: NOW - 7200e3, ...more });
const ME = 'test-daan';
const others = { p1: line('Oma', 310), p2: line('Henk', 255), p3: line('Lisa', 190), p4: line('Tim', 95) };
const meLine = line('Daan', 160, { level: 24 });
function famDB(c = {}, more = {}) {
  const members = Object.fromEntries(Object.entries({ ...others, [ME]: meLine }).map(([pid, m], i) => [pid, { ...m, j: 1, t: NOW - 864e6 + i * 1000 }]));
  return { scores: { ...others, [ME]: meLine }, circles: { c1: { name: 'Familie Jansen', owner: ME, kind: 'founder', cap: 8, n: 5, t: NOW - 864e6, members, ...c } },
    myCircles: { [ME]: { c1: NOW - 864e6 } }, founders: { count: 14, of: { [ME]: 9 }, free: { [ME]: 'c1' } }, ...more };
}
const STATE = { name: 'Daan', pid: ME, level: 24, theme: 'sunflower', bg: 'sunfield', seen: { all: 1 }, circleCur: 'c1', rankScope: 'fam', econV: 2,
  wk: { id: WK, v: 2, pts: 160, day: T, dayWins: 1, dayPts: 25, cups: [] }, prevWk: { id: LAST, pts: 110, v: 2 } };
const ready = p => p.waitForFunction(() => typeof circleData !== 'undefined' && circleData.at > 0, null, { timeout: 10000 });
const quiet = p => p.evaluate(() => { try { closeModal(); } catch (e) { } });
const winScreen = async (p, startLevel, sleep, lv) => {
  await startLevel(p, lv);
  await p.waitForFunction(() => __mj.G && __mj.G.key && !document.querySelector('#buildMsg'), null, { timeout: 30000 });
  await p.evaluate(() => win());
  await p.waitForSelector('#wNext', { timeout: 8000 }); await sleep(400);
};
// click through the game's own pop-ups after a win (new trophies ...) until `done` holds
const rewardsThrough = async (p, done, sleep) => {
  for (let i = 0; i < 20; i++) {
    if (await p.evaluate(done)) return true;
    const b = await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden') ? '' : (document.querySelector('#modalBox #trOk, #modalBox #tlOk, #modalBox #fnLater, #modalBox #hrOk') || {}).id || '');
    if (b) await p.evaluate(id => document.getElementById(id).click(), b);
    await sleep(400);
  }
  return false;
};
const modalText = p => p.evaluate(() => document.querySelector('#modalBox').innerText.replace(/\s+/g, ' '));

module.exports = [
  {
    name: 'family grow: the ranking and the win box show the free places with an invite button (not full, not grandma, not Iedereen)',
    async run(t, { FakeDB, sleep, startLevel }) {
      const p = await t.phone({ db: new FakeDB(famDB()), init, day: T, state: STATE });
      await ready(p); await quiet(p);
      await p.evaluate(() => show('ranking')); await sleep(900);
      const row = await p.evaluate(() => { const r = document.querySelector('#rankList .rl-scroll .empty-seats'); return r && r.innerText.replace(/\s+/g, ' '); });
      t.ok(row && /Nog 3 plekken vrij/.test(row) && /Wie mist er nog\?/.test(row), 'the dashed row: 3 of 8 places free', row);
      await p.click('#rankList #rkSeatsInvite'); await sleep(700);
      t.ok(/Uitnodigen|Stuur deze link/.test(await modalText(p)), 'its button sends the invite', await modalText(p));
      await quiet(p);
      // the win box: the same row, smaller, at its end
      await winScreen(p, startLevel, sleep, 24);
      const win = await p.evaluate(() => { const r = document.querySelector('#wFamily .fam-box .fam-seat'); return r && r.innerText.replace(/\s+/g, ' '); });
      t.ok(win && /3 plekken vrij/.test(win), 'the win screen\'s family box ends with the free places', win);
      await p.evaluate(() => document.querySelector('#wSeatsInvite').click());
      await rewardsThrough(p, () => curScreen === 'ranking' && /Uitnodigen|Stuur deze link/.test(document.querySelector('#modalBox').innerText), sleep);
      t.ok(await p.evaluate(() => curScreen === 'ranking') && /Uitnodigen|Stuur deze link/.test(await modalText(p)), 'and its button goes to the invite');
      // Iedereen: nothing about my family's places
      await quiet(p); await p.evaluate(() => { S.rankScope = 'world'; S.world = true; renderRanking(); }); await sleep(400);
      t.eq(await p.evaluate(() => !!document.querySelector('#rankList .empty-seats')), false, 'not on 🌐 Iedereen');
      t.eq(p.errors, [], 'no page errors');

      // a full family: no row
      const full = await t.phone({ db: new FakeDB(famDB({ cap: 5 })), init, day: T, state: STATE });
      await ready(full); await quiet(full); await full.evaluate(() => show('ranking')); await sleep(900);
      t.eq(await full.evaluate(() => !!document.querySelector('#rankList .empty-seats')), false, 'a full family shows no free places');
      // grandma mode: no row
      const oma = await t.phone({ db: new FakeDB(famDB()), init, day: T, state: { ...STATE, name: 'OmaTest' } });
      await ready(oma); await quiet(oma);
      t.ok(await oma.evaluate(() => careMode()), 'OmaTest plays in grandma mode');
      await oma.evaluate(() => show('ranking')); await sleep(900);
      t.eq(await oma.evaluate(() => !!document.querySelector('#rankList .empty-seats')), false, 'never in grandma mode');
    },
  },
  {
    name: 'family grow: the panel says my seat number and the +2 places, with the new buttons; leaving as owner says who takes over',
    async run(t, { FakeDB, sleep }) {
      const p = await t.phone({ db: new FakeDB(famDB({ cap: 10, n: 5, bonus: { p3: 'cx' }, lastBonus: 'p3' })), init, day: T, state: STATE });
      await ready(p); await quiet(p);
      await p.evaluate(() => { show('ranking'); openCircles(); }); await sleep(500);
      const txt = await modalText(p);
      t.ok(txt.includes('Jij bent speler 9 van de eerste 250') && !/Nog \d+ plekken bij de eerste 250/.test(txt), 'a player with a seat hears their number, not the places left', txt);
      t.ok(txt.includes('Lisa begon een eigen familie: +2 plekken'), 'the +2 places, short', txt);
      t.ok(txt.includes('5 van 10 plekken') || /5 .* 10/.test(txt), 'the places count includes them', txt);
      const layout = await p.evaluate(() => ({ row: [...document.querySelectorAll('#modalBox .fp-row button')].map(b => b.textContent.trim()),
        quiet: [...document.querySelectorAll('#modalBox .fp-quiet button')].map(b => b.textContent.trim()) }));
      t.eq(layout.row, ['➕ Nieuwe familie', '🔑 Code'], 'one row: new family, code');
      t.eq(layout.quiet, ['🚪 Familie verlaten', 'Sluiten'], 'a quiet row: leave, close');
      const fits = await p.evaluate(() => [...document.querySelectorAll('#modalBox .fp-row button')].every(b => b.scrollWidth <= b.clientWidth + 1));
      t.ok(fits, 'both buttons fit on one line');
      await p.click('#ciLeave'); await sleep(400);
      t.ok((await modalText(p)).includes('Een ander uit de familie wordt dan eigenaar.'), 'the owner is told someone else takes over');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'family grow: a full family is no dead end for a new player: a family of their own (regression: only "Begrepen!" before)',
    async run(t, { FakeDB, sleep }) {
      const seed = famDB({ n: 8, cap: 8 });
      seed.invites = { KX7P2QRM: { cid: 'c1', by: 'p1', bn: 'Oma', t: NOW } };
      seed.founders = { count: 14 };
      seed.myCircles = {};
      const p = await t.phone({ db: new FakeDB(seed), init, day: T, state: { name: 'Sanne', pid: 'test-sanne', level: 2, theme: 'sunflower', bg: 'sunfield', seen: { all: 1 } } });
      await p.evaluate(() => window.__mjBoot); await quiet(p);
      await p.evaluate(() => offerInvite('KX7P2QRM')); await sleep(900);
      const txt = await modalText(p);
      t.ok(/Deze familie is vol/.test(txt), 'it says the family is full', txt);
      t.ok(/Of begin je eigen familie: een jaar gratis zodra je level 10 haalt\./.test(txt), 'and offers a family of her own, with the true free-year rule', txt);
      t.ok(!!await p.$('#ivOwn'), 'with a button for it');
      await p.click('#ivOwn'); await sleep(600);
      t.ok(!!await p.$('#ciName'), 'the button starts a new family');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'family grow: an invited player hears about the +2 places at their seat, and once a week later after a win',
    async run(t, { FakeDB, sleep, startLevel }) {
      const SAN = 'test-sanne';
      const seed = famDB({}, { founders: { count: 15, of: { [SAN]: 15 } } });
      seed.circles.c1.owner = 'p1';
      seed.circles.c1.members[SAN] = { ...line('Sanne', 40, { level: 11 }), j: 1, t: NOW - 8 * 864e5, via: 'KX7P2QRM' };
      seed.circles.c1.n = 6;
      seed.myCircles = { [SAN]: { c1: NOW - 8 * 864e5 } };
      const st = { ...STATE, name: 'Sanne', pid: SAN, level: 11, invitedBy: { c1: 'Oma' }, seatNews: 15 };
      const p = await t.phone({ db: new FakeDB(seed), init, day: T, state: st });
      await ready(p);
      await p.waitForFunction(() => /Jij bent speler 15/.test(document.querySelector('#modalBox')?.innerText || ''), null, { timeout: 8000 }).catch(() => { });
      const txt = await modalText(p);
      t.ok(/Jij bent speler 15/.test(txt), 'the seat news', txt);
      t.ok(txt.includes('Maak je er een, dan krijgt Familie Jansen, waar Oma je uitnodigde, er als bedankje 2 plekken bij.'), 'with the true +2 places line', txt);
      await quiet(p);
      // a week after joining, after a win: once, "Maak ook je eigen familie"
      await winScreen(p, startLevel, sleep, 11);
      const promo = await p.evaluate(() => document.querySelector('#wFamPromo')?.innerText.replace(/\s+/g, ' ') || '');
      t.ok(/Maak ook je eigen familie/.test(promo) && /Familie Jansen krijgt er 2 plekken bij/.test(promo), 'the win screen asks once', promo);
      t.ok(await p.evaluate(() => S.passOnAsked > 0), 'and remembers it asked');
      await p.evaluate(() => document.querySelector('#wFamPromo').click());
      await rewardsThrough(p, () => !!document.querySelector('#ciName'), sleep);
      t.ok(!!await p.$('#ciName'), 'its tap starts a family of her own');
      await quiet(p);
      await p.evaluate(() => { S.famPromoDay = ''; save(); });
      await winScreen(p, startLevel, sleep, 11);
      t.ok(!/Maak ook je eigen familie/.test(await p.evaluate(() => document.querySelector('#wFamPromo')?.innerText || '')), 'never again');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'family grow: the inviter hears "Lisa speelt nu mee!" once, with a heart and Welkomstbloemen the first time; the news says it',
    async run(t, { FakeDB, sleep }) {
      const seed = famDB();
      seed.circles.c1.members.p3 = { ...seed.circles.c1.members.p3, t: NOW - 3600e3, via: 'KX7P2QRM' };
      const st = { ...STATE, circleCodes: { c1: 'KX7P2QRM' } };
      const p = await t.phone({ db: new FakeDB(seed), init, day: T, state: st });
      await ready(p);
      await p.waitForFunction(() => /speelt nu mee/.test(document.querySelector('#modalBox')?.innerText || ''), null, { timeout: 8000 }).catch(() => { });
      const txt = await modalText(p);
      t.ok(txt.includes('Lisa speelt nu mee!') && txt.includes('Lisa kwam via jouw uitnodiging in Familie Jansen.'), 'the pop-up', txt);
      t.ok(txt.includes('Welkomstbloemen') && txt.includes('Stuur Lisa een hartje'), 'with the earned piece and a heart', txt);
      t.ok(await p.evaluate(() => figOwns(SHOP_CATALOG.fig.find(it => it.id === 'hand_welcome'))), 'Welkomstbloemen is mine now');
      t.eq(await p.evaluate(() => figNewsDue()), false, 'and not told a second time by the figure news');
      await p.click('#jnHeart'); await sleep(500);
      t.ok(/Hartje voor Lisa|Lisa/.test(await modalText(p)) && !!await p.$('#hmNone'), 'the heart button opens the heart for Lisa');
      await quiet(p);
      // the family news on the ranking: "Lisa doet mee" (she joined today)
      await p.evaluate(() => show('ranking')); await sleep(900);
      t.ok(/Lisa doet mee/.test(await p.evaluate(() => (document.querySelector('#rankList .rk-news')?.innerText || '') + JSON.stringify(S.rkNews || []))), 'the family news names the new player');
      // reload: not again
      await p.reload(); await ready(p); await sleep(1500);
      t.ok(!/speelt nu mee/.test(await p.evaluate(() => document.querySelector('#modalBox')?.innerText || '')), 'only once');
      t.eq(p.errors, [], 'no page errors');

      // a join that is not through my code says nothing
      const q = await t.phone({ db: new FakeDB(famDB()), init, day: T, state: { ...st, circleCodes: { c1: 'OTHERCOD' } } });
      await ready(q); await sleep(1500);
      t.ok(!/speelt nu mee/.test(await q.evaluate(() => document.querySelector('#modalBox')?.innerText || '')), 'no pop-up without a join through my invite');
    },
  },
  {
    name: 'family grow: the shared week goal shows the sum without naming anyone; a reached goal gives everyone a chest on Monday, once',
    async run(t, { FakeDB, sleep }) {
      const p = await t.phone({ db: new FakeDB(famDB()), init, day: T, state: STATE });
      await ready(p); await quiet(p);
      await p.evaluate(() => show('ranking')); await sleep(900);
      const goal = await p.evaluate(() => { const g = document.querySelector('#rankList .fam-goal'); return g && { txt: g.innerText.replace(/\s+/g, ' '), marks: g.querySelectorAll('.pp').length }; });
      t.ok(goal && goal.txt.includes('Samen') && goal.txt.includes('1.010/1.200'), '5 players: 1200 to reach, 1010 so far', goal);
      await p.click('#rankList .fam-goal'); await sleep(300);
      t.ok(/Halen jullie samen 1\.200 punten/.test(await p.evaluate(() => document.querySelector('#toast')?.innerText || document.body.innerText)), 'a tap explains it');
      t.ok(goal && !/Henk|Tim|Lisa|Oma/.test(goal.txt), 'no names on it', goal);
      // small, and never touching the week tile above or the list below (the owner on 1.0.6, 19 Dec: "Didnt we fix samen
      // deze week being smaller and not touching other stuff")
      const box = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), g = r('#rankList .fam-goal');
        return { h: Math.round(g.height), above: Math.round(g.top - r('#rankList .week-tile').bottom), below: Math.round(r('#rankList .rank-block').top - g.bottom) }; });
      t.ok(box.h <= 46, 'one slim row', box);
      t.ok(box.above >= 10 && box.below >= 12, 'room above and below (also past its shadow)', box);
      // the same room on the All-time page, where the tile sits right on the list
      await p.click('#rkAll'); await sleep(1200);
      const all = await p.evaluate(() => { const l = document.querySelector('#rankList'); return Math.round(l.querySelector('.rank-block').getBoundingClientRect().top - l.querySelector('.week-tile').getBoundingClientRect().bottom); });
      t.ok(all >= 12, 'All-time: room between the tile and the list', all);
      await p.click('#rkWeek'); await sleep(1200);
      t.eq(await p.evaluate(() => famGoalOf(2)), 600, 'a family of 2 aims for 600');
      t.eq(await p.evaluate(() => famGoalOf(7)), 1200, 'more than 4 counts as 4');

      // Monday after a week where the family made it: one chest
      const seed = famDB();
      for (const [pid, m] of Object.entries(seed.circles.c1.members)) if (pid !== ME) Object.assign(m, { wk: LAST, wkPts: 300 });
      const q = await t.phone({ db: new FakeDB(seed), init, day: T, state: { ...STATE, coins: 100 } });
      await ready(q);
      await q.waitForFunction(() => /Samen gehaald/.test(document.querySelector('#modalBox')?.innerText || ''), null, { timeout: 8000 }).catch(() => { });
      t.ok(/Samen gehaald!/.test(await modalText(q)) && /Familie Jansen haalde vorige week samen het weekdoel/.test(await modalText(q)), 'the chest pop-up', await modalText(q));
      t.eq(await q.evaluate(() => S.coins), 115, '+15 coins, like the task chest');
      await q.reload(); await ready(q); await sleep(1500);
      t.ok(!/Samen gehaald/.test(await q.evaluate(() => document.querySelector('#modalBox')?.innerText || '')), 'only once a week');
      t.eq(await q.evaluate(() => S.coins), 115, 'paid once');
      t.eq(q.errors, [], 'no page errors');
    },
  },
];
