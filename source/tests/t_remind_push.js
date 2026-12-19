/* "Someone passed you" seintjes, the phone's side (remind/remind.js; server: functions/lib/passed.js, its own tests in
   functions/test/passed.test.js). Owner, 2026-12-19: "we want them to be send when someone passes them in any way", and
   "No. Push to have seintjes on in a easy way." The Android app (1.0, PushService) registers for push once it may show
   notifications; the game keeps the address in push/<pid>. A switch "🏃 Iemand haalt je in" in the Seintjes pop-up turns
   it off; the "X ging je voorbij" pop-up and the ranking turn everything on with one tap for whoever does not get them. */
'use strict';

const PID = 'test-push';
// the 1.0 app's bridge, as MainActivity answers: o = { allowed, grant, push: false (an app without pushOn) }
function fakeAndroid(o) {
  window.Android = {
    calls: [], allowed: o.allowed !== false,
    vibrate() { },
    installer() { return ''; },
    remindSupported() { return true; },
    remindAllowed() { return this.allowed; },
    remindCanAsk() { return this.allowed ? 0 : 1; },
    remindAsk() { this.calls.push('ask'); setTimeout(() => { if (o.grant !== false) this.allowed = true; window.remindEvent(JSON.stringify({ type: 'perm', granted: o.grant !== false })); }, 20); },
    remindSet(json) { this.calls.push('set'); this.plan = JSON.parse(json); },
    remindClear() { this.calls.push('clear'); this.plan = []; },
    remindSettings() { this.calls.push('settings'); },
    ...(o.push !== false ? {
      pushOn(app, key, project, sender) { this.calls.push('pushOn'); this.pushArgs = [app, key, project, sender]; setTimeout(() => window.pushEvent(JSON.stringify({ type: 'token', ok: true, value: 'fcm-token-1' })), 20); },
      pushOff() { this.calls.push('pushOff'); },
    } : {}),
  };
}
const st = (extra = {}) => ({ pid: PID, name: 'Rianne', level: 30, since: '2026-10-01', ...extra });
const calls = p => p.evaluate(() => window.Android.calls.slice());
const rec = p => p.db.get(`push/${PID}`);
const LB = [{ id: 'pfamhenk01', name: 'Henk', avatar: '🙂', points: 900, level: 40, wk: '2026-10-05', wkV: 2, wkPts: 40 }];

module.exports = [
  {
    name: 'push: a phone that allows notifications registers once, with the usual play time and its clock; nothing twice',
    async run(t, { sleep }) {
      const p = await t.phone({ state: st({ remind: { asked: true, plays: [['2026-10-05', 19 * 60 + 20], ['2026-10-06', 19 * 60 + 25]] } }), init: fakeAndroid, initArg: {} });
      await p.waitForFunction(() => !!(__mj.S.remind && __mj.S.remind.pushSent), null, { timeout: 5000 });
      t.eq(await p.evaluate(() => window.Android.pushArgs), ['1:397009585733:android:1031e1da13928f2423852c', 'AIzaSyDLUySxPAmdO0mFl33PIiDjXTKEYwIaT7k', 'oma-mahjong', '397009585733'], 'the Firebase Android app\'s settings');
      const r = rec(p);
      t.eq([r.tok, r.lang, r.min, typeof r.tz, typeof r.t], ['fcm-token-1', 'nl', 19 * 60 + 15, 'number', 'number'], 'push/<pid>: the address, language, usual play time (19:15) and clock', r);
      t.ok(!(await p.evaluate(() => __mj.S.remind.on)), 'the daily ones stay as they were (off): passes come to everyone whose phone allows them');
      // a server field (today's count) is never reset by the phone: it sends only its own fields
      p.db.set(`push/${PID}/n`, 2);
      const writes = () => p.db.log.filter(e => e.p === `/push/${PID}` && e.m !== 'GET').length;
      const before = writes();
      t.ok(before >= 1, 'the first registration was a write', before);
      await p.evaluate(() => pushSync()); await sleep(300);
      t.eq(writes(), before, 'the same address again: no write');
      t.eq(rec(p).n, 2, 'the server\'s count stays');
      t.ok((p.db.log.filter(e => e.p === `/push/${PID}` && e.m !== 'GET')).every(e => e.m === 'PATCH'), 'only PATCH (never a PUT that wipes the server\'s fields)');
      await p.ctx.close();
    },
  },
  {
    name: 'push: notifications not allowed, an older app, the web: no registration',
    async run(t, { sleep }) {
      let p = await t.phone({ state: st(), init: fakeAndroid, initArg: { allowed: false } });
      await sleep(500);
      t.ok(!(await calls(p)).includes('pushOn'), 'not allowed: no pushOn');
      t.eq(rec(p), null, 'nothing stored');
      await p.ctx.close();
      p = await t.phone({ state: st(), init: fakeAndroid, initArg: { push: false } });
      await sleep(500);
      t.eq(rec(p), null, 'an app without push: nothing');
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.ok(!(await p.evaluate(() => !!document.querySelector('[data-rk="remPass"]'))), 'and no switch for it');
      await p.ctx.close();
      p = await t.phone({ state: st() });
      await sleep(500);
      t.eq(rec(p), null, 'web/iPhone: nothing');
      t.eq(p.errors, [], 'no errors');
      await p.ctx.close();
    },
  },
  {
    name: 'push: the Seintjes pop-up switch "Iemand haalt je in" takes the address away and puts it back',
    async run(t, { sleep }) {
      const p = await t.phone({ state: st({ remind: { asked: true, on: true, daily: true } }), init: fakeAndroid, initArg: {} });
      await p.waitForFunction(() => !!(__mj.S.remind && __mj.S.remind.pushSent), null, { timeout: 5000 });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.eq(await p.evaluate(() => document.querySelector('[data-rk="remPass"]').parentElement.innerText.trim()), '🏃 Iemand haalt je in', 'its own row');
      t.ok(await p.evaluate(() => document.querySelector('[data-rk="remPass"]').classList.contains('on')), 'on by default');
      await p.evaluate(() => document.querySelector('[data-rk="remPass"]').click()); await sleep(500);
      t.eq(rec(p), null, 'off: the address is gone from the database');
      t.eq(await p.evaluate(() => [__mj.S.remind.pass, __mj.S.remind.on, __mj.S.remind.daily]), [false, true, true], 'the daily ones stay on');
      await p.evaluate(() => { window.Android.calls.length = 0; pushSync(); }); await sleep(300);
      t.ok(!(await calls(p)).includes('pushOn'), 'and it does not come back by itself');
      await p.evaluate(() => document.querySelector('[data-rk="remPass"]').click()); await sleep(600);
      t.eq(rec(p) && rec(p).tok, 'fcm-token-1', 'on again: stored again');
      await p.ctx.close();
    },
  },
  {
    name: 'push: "X ging je voorbij" and the ranking turn seintjes on in one tap when they cannot come yet',
    async run(t, { sleep, FakeDB }) {
      const db = () => new FakeDB({ scores: { pfamhenk01: { ...LB[0], t: Date.parse('2026-10-07T10:00:00') } } });
      const p = await t.phone({ state: st(), db: db(), init: fakeAndroid, initArg: { allowed: false } });
      await sleep(400);
      await p.evaluate(() => { S.passedNews = { by: onlineEntries('all').slice(0, 1), rank: 2 }; showPassed(); }); await sleep(400);
      t.eq(await p.evaluate(() => document.querySelector('#modal:not(.hidden) h2').innerText), 'Henk haalde je in', 'Henk passed');
      t.eq(await p.evaluate(() => document.querySelector('#psRemind') && document.querySelector('#psRemind').innerText.trim()), '🔔 Zeg het me meteen', 'the passed pop-up has the button');
      // (owner on the stills: "the pink looks weird we should use the avatar here")
      t.eq(await p.evaluate(() => [!!document.querySelector('#modal:not(.hidden) .ps-hero .ps-av'), !!document.querySelector('#modal:not(.hidden) .fam-box')]), [true, false], 'who passed: their own picture large, no pink list');
      await p.evaluate(() => document.querySelector('#psRemind').click()); await sleep(800);
      const c = await calls(p);
      t.ok(c.includes('ask') && c.includes('set') && c.includes('pushOn'), 'Android\'s question, the daily plan and push', c);
      t.eq(await p.evaluate(() => [__mj.S.remind.on, __mj.S.remind.daily, __mj.S.remind.pass]), [true, true, true], 'all on');
      t.eq(rec(p) && rec(p).tok, 'fcm-token-1', 'the address is stored');
      t.ok(!(await p.evaluate(() => !!document.querySelector('#psRemind'))), 'the button is gone');
      // now everything is on: no button, no ranking line
      await p.evaluate(() => { closeModal(); S.passedNews = { by: onlineEntries('all').slice(0, 1), rank: 2 }; showPassed(); }); await sleep(400);
      t.ok(!(await p.evaluate(() => !!document.querySelector('#psRemind'))), 'next time: no button');
      // (owner: "Show me what cool stuff Henk has and how he got it if i click on it"): a tap on the picture opens their card
      t.ok(await p.evaluate(() => /Kijk wat .+ heeft/.test(document.querySelector('[data-pscard]').innerText)), 'the picture says it can be tapped');
      await p.evaluate(() => document.querySelector('[data-pscard]').click()); await sleep(500);
      // ("use the avatar screen where you see the route and the stuff underneath"): their figure as the wardrobe shows mine
      const visit = await p.evaluate(() => { const v = document.querySelector('#modal:not(.hidden) .fig-visit'); return v && { name: v.querySelector('h2').textContent, routes: v.querySelectorAll('.fv-route').length, me: v.querySelectorAll('.fv-me').length }; });
      t.eq(visit && [visit.name, visit.routes >= 1, visit.me === visit.routes], [await p.evaluate(() => onlineEntries('all')[0].name), true, true], 'their figure, their route(s) with where I am', visit);
      await p.evaluate(() => document.querySelector('#fvCard').click()); await sleep(400);
      t.ok(await p.evaluate(() => !!document.querySelector('#modal:not(.hidden) .rank-card')), '"Punten en meer": their ranking card');
      // several passers: one tile each, the name readable under the picture (the row grid once squeezed it to 36px)
      await p.evaluate(() => { closeModal(); S.passedNews = { by: [1, 2, 3].map(i => ({ ...onlineEntries('all')[0], name: 'Mama' + i, pid: 'pz' + i })), rank: 4 }; showPassed(); }); await sleep(400);
      const names = await p.evaluate(() => [...document.querySelectorAll('#modal:not(.hidden) .ps-one .fr-name')].map(b => [b.scrollWidth <= b.clientWidth + 1, b.getBoundingClientRect().width > 50]));
      t.eq(names, [[true, true], [true, true], [true, true]], 'three passers, each name in full', names);
      await p.evaluate(() => { closeModal(); show('ranking'); }); await sleep(600);
      t.ok(!(await p.evaluate(() => !!document.querySelector('.rem-easy'))), 'the ranking has no line');
      t.eq(p.errors, [], 'no errors');
      await p.ctx.close();
      // a player who has them off: the ranking's quiet line, one tap
      const q = await t.phone({ state: st(), db: db(), init: fakeAndroid, initArg: { allowed: false } });
      await q.evaluate(() => show('ranking')); await sleep(600);
      t.eq(await q.evaluate(() => document.querySelector('.rem-easy') && document.querySelector('.rem-easy').innerText.replace(/\s+/g, ' ').trim()), '🔔 Hoor wie je inhaalt', 'the ranking line');
      // (owner: "This is too prominent. Im vetoing it herein this big way": one small grey line, no box, lower than a row)
      const look = await q.evaluate(() => { const l = document.querySelector('.rem-easy'), b = l.querySelector('button'), cs = getComputedStyle(b);
        return { h: l.offsetHeight, row: document.querySelector('.rrow.tight').offsetHeight, bg: getComputedStyle(l).backgroundColor, shadow: getComputedStyle(l).boxShadow, size: parseFloat(cs.fontSize) }; });
      t.ok(look.h < look.row && look.bg === 'rgba(0, 0, 0, 0)' && look.shadow === 'none' && look.size <= 16, 'a quiet line, not a row', look);
      await q.evaluate(() => document.querySelector('[data-remon]').click()); await sleep(800);
      t.ok((await calls(q)).includes('pushOn'), 'one tap: on');
      t.ok(!(await q.evaluate(() => !!document.querySelector('.rem-easy'))), 'the line is gone');
      await q.ctx.close();
    },
  },
];
