/* Switching the family on screen shows that family at once. The owner, 19 Dec 2026 (1.0.6): "When I have another family
   then the invite is for selected it shows that family ranking in the message and when I click sluiten. That's a bug."
   The ranking reads its players from one saved list (LB_CACHE), which held the family that was on screen before; the
   invite sheet switched the family but not the list (it never read it again), so the message's place, the ranking under
   the sheet and the screen after Sluiten were the other family's. The family chips had the same mix-up until their read
   came back. Every path that changes S.circleCur goes through renderRanking/ranking(), so the last test covers them all. */
'use strict';

const NOW = Date.parse('2026-10-07T15:00:00'), wk = '2026-10-05';
const card = (name, level, pts) => ({ name, avatar: '😊', points: level * 100, level, j: 3, t: NOW - 5e8, wk, wkPts: pts, wkV: 2 });
const routes = [[/\/js\/rules\.js/, async route => {
  const res = await route.fetch();
  route.fulfill({ response: res, body: (await res.text()) + '\nRULES.circles.on = true;\n' });
}]];
// Testers: me (80 points) and five others above me, so I am 6th. Game life: me and Kim (300), so I am 2nd.
function seed() {
  const fam = { 'test-dan': card('Dennis', 40, 80) };
  ['Ann', 'Bob', 'Cas', 'Eva', 'Gus'].forEach((n, i) => { fam['test-' + n.toLowerCase()] = card(n, 30 + i, 200 - i * 20); });
  return {
    scores: { 'test-dan': { name: 'Dennis', avatar: '😎', level: 40, points: 4000, t: 1 } },
    founders: { count: 3, of: { 'test-dan': 2 }, free: { 'test-dan': 'cgame' } },
    circles: {
      cfamily: { name: 'Testers', owner: 'admin', kind: 'legacy', cap: 8, n: 6, t: NOW - 9e8, members: fam },
      cgame: { name: 'Game life', owner: 'test-dan', kind: 'founder', cap: 8, n: 2, t: NOW - 5e8,
        members: { 'test-dan': card('Dennis', 40, 80), 'test-kim': card('Kim', 50, 300) } },
    },
    myCircles: { 'test-dan': { cfamily: NOW - 9e8, cgame: NOW - 5e8 } },
  };
}
const STATE = { level: 40, pid: 'test-dan', name: 'Dennis', circleCur: 'cfamily', rankScope: 'fam', theme: 'sunflower', bg: 'sunfield', seen: { all: 1 } };
const rows = () => [...document.querySelectorAll('#rankList .rrow, #rankList .fam-row')].map(r => r.textContent);
const names = list => ['Ann', 'Kim'].filter(n => list.some(r => r.includes(n)));

async function onTesters(t, FakeDB, sleep) {
  const p = await t.phone({ db: new FakeDB(seed()), routes, size: [393, 800], state: STATE, init: () => { window.__familyLaunch = true; } });
  await p.evaluate(() => fetchCircleRanking()); await sleep(300);
  await p.evaluate(() => { closeModal(); rankMode = 'week'; show('ranking'); }); await sleep(500);
  t.eq(names(await p.evaluate(rows)), ['Ann'], 'start: the Testers family is on screen');
  return p;
}

module.exports = [
  {
    name: 'family switch: an invite for the family that is not on screen shows that family (message, ranking, after Sluiten)',
    async run(t, { FakeDB, sleep }) {
      const p = await onTesters(t, FakeDB, sleep);
      await p.evaluate(() => { shareInvite('cgame', circleData.list.cgame); });
      await p.waitForSelector('#ivText'); await sleep(300);
      const sheet = await p.evaluate(() => ({ text: $('#ivText').textContent, rows: [...document.querySelectorAll('#rankList .rrow, #rankList .fam-row')].map(r => r.textContent) }));
      t.ok(/\b2e\b|\b2nd\b/.test(sheet.text) && !/\b6e\b/.test(sheet.text), 'the message has my place in Game life (2nd), not in Testers (6th)', sheet.text);
      t.eq(names(sheet.rows), ['Kim'], 'the ranking under the sheet is Game life');
      await p.click('#ivClose'); await sleep(400);
      const after = await p.evaluate(() => ({ cur: curCircleId(), rows: [...document.querySelectorAll('#rankList .rrow, #rankList .fam-row')].map(r => r.textContent) }));
      t.eq(after.cur, 'cgame', 'Game life is the family on screen after Sluiten');
      t.eq(names(after.rows), ['Kim'], 'and its own players are the ones shown');
      t.eq(p.errors, [], 'no errors');
    },
  },
  {
    name: 'family switch: tapping a family chip shows that family at once (not the last one until the read comes back)',
    async run(t, { FakeDB, sleep }) {
      const p = await onTesters(t, FakeDB, sleep);
      // the rows right after the tap, before any read can come back
      const now = await p.evaluate(() => { document.querySelector('.cb-chip[data-cid="cgame"]').click(); return [...document.querySelectorAll('#rankList .rrow, #rankList .fam-row')].map(r => r.textContent); });
      t.eq(names(now), ['Kim'], 'Game life right away');
      await sleep(600);
      t.eq(names(await p.evaluate(rows)), ['Kim'], 'and still Game life after the read');
      t.eq(p.errors, [], 'no errors');
    },
  },
  {
    name: 'family switch: any change of the chosen family (home button, family panel, a join, a leave) ranks that family',
    async run(t, { FakeDB, sleep }) {
      const p = await onTesters(t, FakeDB, sleep);
      const r = await p.evaluate(() => {
        S.circleCur = 'cgame'; renderRanking();
        const a = { place: myRank(undefined, 'week'), rows: [...document.querySelectorAll('#rankList .rrow, #rankList .fam-row')].map(r => r.textContent) };
        S.circleCur = 'cfamily'; renderRanking();
        return { a, b: { place: myRank(undefined, 'week'), rows: [...document.querySelectorAll('#rankList .rrow, #rankList .fam-row')].map(r => r.textContent) } };
      });
      t.eq([r.a.place, names(r.a.rows)], [2, ['Kim']], 'Game life: 2nd, with Kim');
      t.eq([r.b.place, names(r.b.rows)], [6, ['Ann']], 'back to Testers: 6th, with Ann');
      t.eq(p.errors, [], 'no errors');
    },
  },
];
