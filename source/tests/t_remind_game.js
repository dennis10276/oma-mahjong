/* Reminders in the game (2.02 part E, features/remind/remind.js) with a fake window.Android that answers like
   MainActivity / Reminders.java: the question appears after a daily win from the second day only, "Nee" is final,
   "Ja" asks Android for the permission and hands over the plan, the Settings section switches call remindSet /
   remindClear, a tap on a reminder opens the daily screen, Google's review box after a PERFECT level comes once and
   only in a Play install. Without the bridge (web, iPhone, an older app) nothing of it shows. */
'use strict';

const PID = 'test-rem';
// the fake bridge: o = { installer, allowed, grant }
function fakeAndroid(o) {
  if (o.by) window.__remindLookBy = o.by;   // a look per phone maker (REMIND_RULES.lookBy)
  if (o.rules) window.__remindLook = o.rules;   // another look in the game's rules (REMIND_RULES.look)
  window.Android = {
    calls: [], allowed: o.allowed !== false,
    vibrate() { },
    installer() { return o.installer || ''; },
    remindSupported() { return true; },
    remindAllowed() { return this.allowed; },
    // o.canAsk: Android would (true) or would no longer (false) show its own question; left out = an app without the check
    ...(o.canAsk !== undefined ? { remindCanAsk() { return o.canAsk ? 1 : 0; } } : {}),
    remindAsk() { this.calls.push('ask'); setTimeout(() => window.remindEvent(JSON.stringify({ type: 'perm', granted: o.grant !== false })), 20); },
    remindSet(json) { this.calls.push('set'); this.plan = JSON.parse(json); },
    remindClear() { this.calls.push('clear'); this.plan = []; },
    remindSettings() { this.calls.push('settings'); },
    ...(o.look ? { remindLook(json) { this.calls.push('look:' + json); return true; } } : {}),
    // "Autostart" on phones that stop closed apps: o.auto = what the phone says (1 on, 0 off, -1 it does not say), o.maker = who made it
    ...(o.auto !== undefined ? { auto: o.auto, autostart() { return this.auto; }, autostartOpen() { this.calls.push('autostart'); } } : {}),
    ...(o.auto !== undefined || o.maker ? { caps() { return JSON.stringify({ code: 123, caps: [], maker: o.maker || 'google' }); } } : {}),
    reviewAsk() { this.calls.push('review'); setTimeout(() => window.remindEvent(JSON.stringify({ type: 'review' })), 20); },
  };
}
const calls = p => p.evaluate(() => window.Android.calls.slice());
const events = async p => {
  const queued = await p.evaluate(() => JSON.parse(localStorage.getItem('omamj.logq') || '[]'));
  return [...(p.db.plays(PID) || []), ...queued].filter(e => e.k === 'remind');
};
const st = (extra = {}) => ({ pid: PID, name: 'Rianne', level: 30, ...extra });
// win the daily puzzle of a day, then leave the win screen by "Menu" and wait for the next pop-up (or none)
async function winDaily(p, sleep, date = '2026-10-07') {
  await p.evaluate(d => __mj.startDaily(d), date);
  await p.waitForFunction(() => __mj.G && __mj.G.mode === 'daily' && !document.querySelector('#buildMsg'), null, { timeout: 30000 });
  await sleep(600);
  await p.evaluate(() => { const m = document.querySelector('#mGo'); if (m) m.click(); });
  await p.evaluate(() => win());
  await p.waitForSelector('#wMenu', { timeout: 8000 });
  await sleep(300);
  await p.evaluate(() => document.querySelector('#wMenu').click());
  await sleep(3000);   // (the win screen waits up to 2.5 s for hearts before the rewards)
  await through(p, sleep);
}
// past the game's own reward pop-ups (new trophies, the helpers) until ours shows or none is left
async function through(p, sleep) {
  for (let i = 0; i < 8; i++) {
    const id = await p.evaluate(() => document.querySelector('#modal:not(.hidden) #remYes') ? 'remYes' : (document.querySelector('#modal:not(.hidden) #trOk, #modal:not(.hidden) #tlOk') || {}).id || '');
    if (!id || id === 'remYes') return;
    await p.evaluate(id => document.getElementById(id).click(), id);
    await sleep(400);
  }
}
const asked = p => p.evaluate(() => !!document.querySelector('#modal:not(.hidden) #remYes'));

module.exports = [
  {
    name: 'remind: no bridge (web, iPhone, older app): no question, no settings section',
    async run(t, { sleep }) {
      const p = await t.phone({ state: st({ since: '2026-10-01' }) });
      await winDaily(p, sleep);
      t.ok(!(await asked(p)), 'no question after a daily win');
      await p.evaluate(() => { closeModal(); openSettings(); }); await sleep(300);
      t.ok(!(await p.evaluate(() => !!document.querySelector('#mRemind'))), 'no Seintjes in Settings');
      t.eq(await p.evaluate(() => __mj.S.remind), undefined, 'nothing saved');
    },
  },
  {
    name: 'remind: never asked on the first day; on day two; "Niet nu" only waits: again at a streak of 3 and of 7, then never',
    async run(t, { sleep }) {
      let p = await t.phone({ state: st({ since: '2026-10-07' }), init: fakeAndroid, initArg: {} });
      t.eq(await calls(p), ['clear'], 'at start the plan is emptied (nothing switched on)');
      await winDaily(p, sleep);
      t.ok(!(await asked(p)), 'first day: no question');
      p = await t.phone({ state: st({ since: '2026-10-01' }), init: fakeAndroid, initArg: {} });
      await winDaily(p, sleep);
      t.ok(await asked(p), 'day two: the question after the daily win');
      const text = await p.evaluate(() => document.querySelector('#modalBox').innerText);
      t.ok(/Zal ik je een seintje geven als de nieuwe dagpuzzel klaarstaat\?/.test(text) && /Hooguit één per dag/.test(text), 'the calm text', text);
      t.ok(/Niet nu/.test(text) && !/Nee, dank je/.test(text), 'the other button says "Niet nu"', text);
      await p.evaluate(() => document.querySelector('#remNo').click()); await sleep(400);
      t.ok(!(await calls(p)).includes('ask'), '"Niet nu": no Android permission question');
      t.eq(await p.evaluate(() => [__mj.S.remind.asked, __mj.S.remind.asks, __mj.S.remind.askDay, __mj.S.remind.on]), [true, 1, '2026-10-07', false], 'asked once today, not on');
      t.ok((await events(p)).some(e => e.a === 'ask' && e.n === 1) && (await events(p)).some(e => e.a === 'no' && e.rk === 'daily'), 'ask and no logged');
      await winDaily(p, sleep, '2026-10-06');
      t.ok(!(await asked(p)), 'not again without a streak, and not on the same day');
      t.ok(!(await calls(p)).includes('set'), 'nothing planned');
      // a streak of 3, two days after the first question: the second one, about the streak
      p = await t.phone({ state: st({ since: '2026-10-01', daily: { '2026-10-05': 3, '2026-10-06': 3 }, dailyAt: { '2026-10-05': '2026-10-05', '2026-10-06': '2026-10-06' }, remind: { asked: true, asks: 1, askDay: '2026-10-05' } }), init: fakeAndroid, initArg: {} });
      await winDaily(p, sleep);
      t.ok(await asked(p), 'streak of 3: asked again');
      const t2 = await p.evaluate(() => document.querySelector('#modalBox').innerText);
      t.ok(/3 dagen op rij/.test(t2) && /zodat je je reeks niet kwijtraakt/.test(t2) && /Hooguit één per dag/.test(t2), 'about the streak', t2);
      await p.evaluate(() => document.querySelector('#remNo').click()); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.remind.asks, __mj.S.remind.askDay]), [2, '2026-10-07'], 'counted');
      // a streak of 7: the third and last one says so
      const week = Object.fromEntries([30, 1, 2, 3, 4, 5, 6].map(d => [d === 30 ? '2026-09-30' : '2026-10-0' + d, 3]));
      p = await t.phone({ state: st({ since: '2026-09-01', daily: week, dailyAt: Object.fromEntries(Object.keys(week).map(k => [k, k])), remind: { asked: true, asks: 2, askDay: '2026-10-03' } }), init: fakeAndroid, initArg: {} });
      await winDaily(p, sleep);
      t.ok(await asked(p), 'streak of 7: the third question');
      const t3 = await p.evaluate(() => document.querySelector('#modalBox').innerText);
      t.ok(/dagen op rij/.test(t3) && /Ik vraag het hierna niet meer/.test(t3), 'it says it is the last time', t3);
      await p.evaluate(() => document.querySelector('#remNo').click()); await sleep(300);
      t.eq(await p.evaluate(() => __mj.S.remind.asks), 3, 'three asks');
      await p.evaluate(() => { __mj.S.remind.askDay = '2026-09-01'; });
      await winDaily(p, sleep, '2026-09-29');
      t.ok(!(await asked(p)), 'never a fourth time');
      // she switched the reminders off herself in the Seintjes pop-up: the question never comes back
      p = await t.phone({ state: st({ since: '2026-10-01', daily: { '2026-10-05': 3, '2026-10-06': 3 }, dailyAt: { '2026-10-05': '2026-10-05', '2026-10-06': '2026-10-06' }, remind: { asked: true, asks: 1, askDay: '2026-10-01', on: true, daily: true } }), init: fakeAndroid, initArg: {} });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      await p.evaluate(() => document.querySelector('.rem-tog[data-rk="remDaily"]').click()); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.remind.on, __mj.S.remind.quit]), [false, 1], 'off by her own hand');
      await p.evaluate(() => closeModal());
      await winDaily(p, sleep);
      t.ok(!(await asked(p)), 'not asked again after her own switch-off');
    },
  },
  {
    // the owner, 2026-12-17: "Can we softforce to turn on permissions as much as possible?"
    name: 'remind: yes while the phone holds them back: one step to the phone\'s settings; Android\'s question only while it still shows',
    async run(t, { sleep }) {
      // Android still asks, she refuses there: the step follows
      let p = await t.phone({ state: st({ since: '2026-10-01' }), init: fakeAndroid, initArg: { allowed: false, grant: false, canAsk: true } });
      await winDaily(p, sleep);
      await p.evaluate(() => document.querySelector('#remYes').click()); await sleep(600);
      t.ok((await calls(p)).includes('ask'), 'Android\'s own question first');
      let step = await p.evaluate(() => { const b = document.querySelector('#modal:not(.hidden) #remStepGo'); return b && document.querySelector('#modalBox').innerText; });
      t.ok(step && /Nog één stap/.test(step) && /Seintjes staan nog uit op je telefoon/.test(step) && /Niet nu/.test(step), 'refused there: "Nog één stap"', step);
      await p.evaluate(() => document.querySelector('#remStepGo').click()); await sleep(200);
      t.eq((await calls(p)).pop(), 'settings', 'the button opens the phone\'s notification settings');
      // back in the game with them switched on: it says so and the step is gone
      await p.evaluate(() => { window.Android.allowed = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
      await sleep(400);
      t.ok(!(await p.evaluate(() => !!document.querySelector('#modal:not(.hidden) #remStepGo'))), 'the step closes by itself');
      t.ok((await events(p)).some(e => e.a === 'step') && (await events(p)).some(e => e.a === 'step_ok'), 'step and step_ok logged');
      t.ok((await calls(p)).includes('set'), 'and the reminders are planned');
      // Android no longer asks (refused for good): no question, the step at once
      p = await t.phone({ state: st({ since: '2026-10-01' }), init: fakeAndroid, initArg: { allowed: false, grant: false, canAsk: false } });
      await winDaily(p, sleep);
      await p.evaluate(() => document.querySelector('#remYes').click()); await sleep(400);
      t.ok(!(await calls(p)).includes('ask'), 'no Android question when it would not show');
      t.ok(await p.evaluate(() => !!document.querySelector('#modal:not(.hidden) #remStepGo')), 'the step at once');
      await p.evaluate(() => document.querySelector('#remStepNo').click()); await sleep(300);
      t.ok(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden')), '"Niet nu" closes it');
      t.eq(await p.evaluate(() => __mj.S.remind.on), true, 'her yes stays: the home line reminds her');
    },
  },
  {
    name: 'remind: the home screen has one line while reminders cannot come (switched off on the phone, or Autostart off); none otherwise',
    async run(t, { sleep }) {
      const line = p => p.evaluate(() => { __mj.renderHome(); const e = document.querySelector('#homeTip'); return e && !e.hidden && e.classList.contains('home-remind') ? e.innerText.trim() : ''; });
      const on = { asked: true, asks: 1, on: true, daily: true };
      let p = await t.phone({ state: st({ since: '2026-10-01', remind: on }), init: fakeAndroid, initArg: { allowed: false } });
      await sleep(600);
      t.ok(/Je seintjes komen nog niet aan/.test(await line(p)), 'switched off on the phone: the line', await line(p));
      await p.evaluate(() => document.querySelector('#homeTip').click()); await sleep(300);
      t.ok(await p.evaluate(() => !!document.querySelector('#modal:not(.hidden) #remSys')), 'a tap opens the Seintjes pop-up with its button to the phone\'s settings');
      t.ok((await events(p)).some(e => e.a === 'home'), 'the tap is logged');
      await p.evaluate(() => { window.Android.allowed = true; document.querySelector('#remDone').click(); }); await sleep(300);
      t.eq(await line(p), '', 'allowed again: the line is gone');
      // a Xiaomi with Autostart off: the line stays until it is on
      p = await t.phone({ state: st({ since: '2026-10-01', remind: on }), init: fakeAndroid, initArg: { auto: 0, maker: 'xiaomi' } });
      await sleep(600);
      t.ok(/Je seintjes komen nog niet aan/.test(await line(p)), 'Autostart off: the line', await line(p));
      await p.evaluate(() => document.querySelector('#homeTip').click()); await sleep(300);
      t.ok(await p.evaluate(() => !!document.querySelector('#modal:not(.hidden) #remAuto')), 'a tap opens the Seintjes pop-up with the Autostart button');
      await p.evaluate(() => { window.Android.auto = 1; closeModal(); });
      t.eq(await line(p), '', 'Autostart on: gone');
      // nothing for a player who never said yes, nor on a phone where they just come
      p = await t.phone({ state: st({ since: '2026-10-01' }), init: fakeAndroid, initArg: { allowed: false } });
      await sleep(600);
      t.eq(await line(p), '', 'never said yes: no line');
      p = await t.phone({ state: st({ since: '2026-10-01', remind: on }), init: fakeAndroid, initArg: { auto: -1, maker: 'google' } });
      await sleep(600);
      t.eq(await line(p), '', 'reminders can come: no line');
    },
  },
  {
    name: 'remind: "Ja, graag" asks Android, then plans 3 daily and 3 weekly reminders',
    async run(t, { sleep }) {
      const p = await t.phone({ state: st({ since: '2026-10-01' }), init: fakeAndroid, initArg: {} });
      await winDaily(p, sleep);
      await p.evaluate(() => document.querySelector('#remYes').click()); await sleep(600);
      const c = await calls(p);
      t.ok(c.indexOf('ask') >= 0 && c.indexOf('set') > c.indexOf('ask'), 'permission first, then the plan', c);
      const plan = await p.evaluate(() => window.Android.plan);
      t.eq(plan.map(x => x.kind), ['daily', 'daily', 'daily', 'weekly', 'weekly', 'weekly'], 'the chain');
      t.eq(new Date(plan[0].at).getDate(), 8, 'today is done: tomorrow first');
      t.ok(plan.every(x => new Date(x.at).getHours() === 15 || new Date(x.at).getHours() === 10), 'at the usual hour', plan.map(x => new Date(x.at).getHours()));
      t.eq(await p.evaluate(() => [__mj.S.remind.on, __mj.S.remind.daily]), [true, true], 'on');
      t.ok((await events(p)).some(e => e.a === 'yes'), 'yes logged');
      t.ok((await events(p)).some(e => e.a === 'sched' && e.n === 6), 'sched logged with the count');
      t.ok(!(await asked(p)), 'the card is gone');
    },
  },
  {
    // owner 2026-12-19: "The seintjes should be pushed more on their normal play time not when they decide"
    name: 'remind: the reminder comes at the time she starts playing, not at an hour she picked or the reminder\'s own time',
    async run(t, { sleep }) {
      // an old save: Later pressed to 12:00 in 2.02, opens at 10, and two evenings of play at 19:20
      const on = { asked: true, on: true, daily: true, week: false, hour: 12, opens: [10, 10, 10], plays: [['2026-10-05', 19 * 60 + 20], ['2026-10-06', 19 * 60 + 25]] };
      const p = await t.phone({ state: st({ since: '2026-10-01', remind: on }), init: fakeAndroid, initArg: {} });
      await sleep(500);
      const hm = () => p.evaluate(() => window.Android.plan.map(x => new Date(x.at).toTimeString().slice(0, 5)));
      t.ok((await hm()).every(x => x === '19:15'), 'planned at 19:15 (not 12:00 she picked, not 10:00 or 15:00 of the opens)', await hm());
      // a tap on a reminder, then a game right after: that day teaches nothing
      await p.evaluate(() => window.remindOpen('daily', '')); await sleep(300);
      await p.evaluate(() => __mj.startLevel(30)); await sleep(800);
      t.eq(await p.evaluate(() => __mj.S.remind.plays.slice(-1)[0]), ['2026-10-07', null, 1 << 15], 'a game right after a tap on a reminder: no time');
      // a day without a tap: the first game sets the time
      const p2 = await t.phone({ state: st({ since: '2026-10-01', remind: { ...on, plays: [] } }), init: fakeAndroid, initArg: {} });
      await sleep(400);
      await p2.evaluate(() => __mj.startLevel(30)); await sleep(800);
      t.eq(await p2.evaluate(() => __mj.S.remind.plays), [['2026-10-07', 15 * 60, 1 << 15]], 'her first game today at 15:00');
      await p2.evaluate(() => __mj.startLevel(30)); await sleep(500);
      t.eq(await p2.evaluate(() => __mj.S.remind.plays.length), 1, 'a second game the same day changes nothing');
      await p.ctx.close(); await p2.ctx.close();
    },
  },
  {
    name: 'remind: the test app has a "Proefseintje" button that plans one reminder ten seconds ahead; the real app has none',
    async run(t, { sleep }) {
      const on = { asked: true, on: true, daily: true, week: false, hour: null };
      let p = await t.phone({ state: st({ since: '2026-10-01', remind: on }), init: fakeAndroid, initArg: {} });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.eq(await p.evaluate(() => !!document.querySelector('#remTest')), false, 'the real app: no test button');
      await p.ctx.close();
      p = await t.phone({ state: st({ since: '2026-10-01', remind: on }), init: o => { window.__remindTestBtn = true; }, initArg: {} });
      await p.evaluate(fakeAndroid, { look: true });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      const t0 = await p.evaluate(() => Date.now());   // (the phone's own clock)
      await p.evaluate(() => document.querySelector('#remTest').click()); await sleep(500);
      const plan = await p.evaluate(() => window.Android.plan || []);
      t.ok(plan.length >= 1 && plan[0].id === 1 && plan[0].kind === 'daily' && plan[0].open === 'daily', 'a daily reminder is first in the plan', plan[0]);
      t.ok(plan[0].at - t0 > 5000 && plan[0].at - t0 < 15000, 'about ten seconds ahead', plan[0] && plan[0].at - t0);
      t.ok(/dagpuzzel/i.test(plan[0].title) && plan[0].text === 'Er staat een nieuwe klaar.' && plan[0].go === 'Nu spelen', 'with a real reminder\'s words', plan[0]);
      t.eq(new Set(plan.map(x => x.id)).size, plan.length, 'every planned reminder keeps its own number');
      // button B: the same, in the chat style with my avatar
      await p.evaluate(() => { window.Android.calls.length = 0; openRemindSettings(); }); await sleep(300);
      await p.evaluate(() => document.querySelector('#remTestB').click()); await sleep(600);
      const lk = (await calls(p)).filter(c => String(c).startsWith('look:')).map(c => JSON.parse(c.slice(5) || '{}'));
      t.ok(lk.length === 1 && lk[0].style === 'chat' && lk[0].large && lk[0].pic && lk[0].chat, 'B hands over the chat style with my avatar and my tiles first', lk.map(x => Object.keys(x)));
      await p.evaluate(() => { window.Android.calls.length = 0; openRemindSettings(); }); await sleep(300);
      await p.evaluate(() => document.querySelector('#remTest').click()); await sleep(700);
      const la = (await calls(p)).filter(c => String(c).startsWith('look:')).map(c => JSON.parse(c.slice(5) || '{}'));
      t.ok(la.length === 1 && !la[0].style && la[0].large && la[0].pic, 'A hands over the card with my avatar and my tiles first', la.map(x => Object.keys(x)));
      // button C: the plain look without the logo on the right (one logo on phones that show the app icon themselves)
      await p.evaluate(() => { window.Android.calls.length = 0; openRemindSettings(); }); await sleep(300);
      await p.evaluate(() => document.querySelector('#remTestC').click()); await sleep(700);
      const lc = (await calls(p)).filter(c => String(c).startsWith('look:')).map(c => JSON.parse(c.slice(5) || '{}'));
      t.ok(lc.length === 1 && lc[0].style === 'bare' && !lc[0].large && lc[0].pic && lc[0].chat, 'C hands over the bare look with my tiles first', lc.map(x => Object.keys(x)));
      await p.evaluate(() => { window.Android.calls.length = 0; openRemindSettings(); }); await sleep(300);
      await p.evaluate(() => document.querySelector('#remTestD').click()); await sleep(700);
      const ld = (await calls(p)).filter(c => String(c).startsWith('look:')).map(c => JSON.parse(c.slice(5) || '{}'));
      t.ok(ld.length === 1 && ld[0].style === 'chat-bare' && ld[0].pic && !ld[0].large, 'D hands over the message without a chat picture first', ld.map(x => Object.keys(x)));
      // button E: that message with my own avatar as the sender (the phone's app icon stays on top, apart from it)
      await p.evaluate(() => { window.Android.calls.length = 0; openRemindSettings(); }); await sleep(300);
      await p.evaluate(() => document.querySelector('#remTestE').click()); await sleep(700);
      const le = (await calls(p)).filter(c => String(c).startsWith('look:')).map(c => JSON.parse(c.slice(5) || '{}'));
      t.ok(le.length === 1 && le[0].style === 'chat-bare' && le[0].large && le[0].chat, 'E hands over the message with my avatar as the sender first', le.map(x => Object.keys(x)));
      // button F: the chat style with my avatar and no picture in the message (nothing beside the words when folded)
      await p.evaluate(() => { window.Android.calls.length = 0; openRemindSettings(); }); await sleep(300);
      await p.evaluate(() => document.querySelector('#remTestF').click()); await sleep(700);
      const lf = (await calls(p)).filter(c => String(c).startsWith('look:')).map(c => JSON.parse(c.slice(5) || '{}'));
      t.ok(lf.length === 1 && lf[0].style === 'chat-text' && lf[0].large && !lf[0].chat && !lf[0].pic, 'F hands over the chat style without a picture first', lf.map(x => Object.keys(x)));
      await p.ctx.close();
    },
  },
  {
    name: 'remind: Settings section switches call remindSet / remindClear; family week only in a family; the time she plays',
    async run(t, { sleep, FakeDB }) {
      const lb = [{ id: 'pfamhenk01', name: 'Henk', avatar: '🙂', points: 900, level: 40, wk: '2026-10-05', wkV: 2, wkPts: 40 }];
      const on = { asked: true, on: true, daily: true, week: false, hour: null };
      let p = await t.phone({ state: st({ since: '2026-10-01', remind: on }), init: fakeAndroid, initArg: {} });
      await p.evaluate(() => openSettings()); await sleep(300);
      t.eq(await p.evaluate(() => document.querySelector('#mRemind').innerText.trim()), '🔔 Seintjes: aan', 'one line in Settings');
      await p.evaluate(() => document.querySelector('#mRemind').click()); await sleep(300);
      t.ok(await p.evaluate(() => !!document.querySelector('.rem-set [data-rk="remDaily"].on')), 'Dagpuzzel shown, on');
      t.ok(!(await p.evaluate(() => !!document.querySelector('[data-rk="remWeek"]'))), 'no Familieweek without a family');
      // owner 2026-12-19: "pushed more on their normal play time not when they decide": no hour of her own to pick,
      // and on the stills: "dont show the time"
      t.ok(!(await p.evaluate(() => !!document.querySelector('.rem-hour, #remEarly, #remLate'))), 'no time and no Eerder/Later buttons');
      await p.evaluate(() => document.querySelector('[data-rk="remDaily"]').click()); await sleep(300);
      t.eq((await calls(p)).pop(), 'clear', 'off: everything planned is cleared');
      t.ok((await events(p)).some(e => e.a === 'off'), 'off logged');
      await p.evaluate(() => document.querySelector('#remDone').click()); await sleep(300);
      t.eq(await p.evaluate(() => document.querySelector('#mRemind') && document.querySelector('#mRemind').innerText.trim()), '🔔 Seintjes: uit', 'Klaar: back to Settings, now off');
      // a family: Familieweek can be switched on
      const db = new FakeDB({ scores: { pfamhenk01: { name: 'Henk', avatar: '🙂', points: 900, level: 40, wk: '2026-10-05', wkV: 2, wkPts: 40, t: Date.parse('2026-10-07T10:00:00') } } });
      p = await t.phone({ state: st({ since: '2026-10-01', remind: on }), lb, db, init: fakeAndroid, initArg: {} });
      await sleep(500);
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.ok(await p.evaluate(() => !!document.querySelector('[data-rk="remWeek"]:not(.on)')), 'Familieweek shown in a family, off');
      await p.evaluate(() => document.querySelector('[data-rk="remWeek"]').click()); await sleep(500);
      const plan = await p.evaluate(() => window.Android.plan);
      const w = plan.find(x => x.kind === 'week');
      t.ok(w && new Date(w.at).getDay() === 0 && new Date(w.at).getHours() === 18, 'Sunday 18:00', plan);
      t.ok(w && /stond je \d+ punten achter Henk\./.test(w.text), 'what the app knew', w && w.text);
      // each daily reminder brings its own picture: the orange button with the calendar leaf of ITS day in the middle
      // (the middle is what a folded reminder shows); the family week none
      const days = plan.filter(x => x.kind !== 'week');
      t.ok(days.length >= 2 && days.every(x => /^iVBOR/.test(x.chat || '') && !x.fold) && new Set(days.map(x => x.chat)).size === days.length, 'every daily reminder has its own picture', days.map(x => (x.chat || '').length));
      t.ok(w && !w.chat && !w.fold, 'the family week has none');
      const pic = await p.evaluate(b64 => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const px = (x, y) => [...g.getImageData(x, y, 1, 1).data];
        // white (the words) outside the leaf: where it starts on the left and ends on the right
        const d = g.getImageData(0, 84, i.width, 1).data; let leftEnd = 0, rightStart = i.width; for (let x = 0; x < i.width; x++) if (d[x * 4] > 250 && d[x * 4 + 1] > 250 && d[x * 4 + 2] > 250) { if (x < 380) leftEnd = x; if (x > 520) rightStart = Math.min(rightStart, x); }
        r({ size: [i.width, i.height], corner: px(2, 2), red: px(450, 26), leaf: px(400, 120), orange: px(20, 84), lip: px(450, 180), leftEnd, rightStart }); }; i.onerror = () => r(null); i.src = 'data:image/png;base64,' + b64; }), days[0].chat);
      t.ok(pic && pic.size[0] === 900 && pic.size[1] === 186 && pic.corner[3] === 0, 'a wide button with nothing around it', pic);
      t.ok(pic && pic.orange[0] > 240 && pic.orange[1] > 110 && pic.orange[1] < 190 && pic.orange[2] < 130 && pic.lip[0] > 180 && pic.lip[1] < 130, 'in the Dagpuzzel button\'s orange, with its darker edge', pic);
      t.ok(pic && pic.red[0] > 200 && pic.red[1] < 110 && pic.leaf[0] > 250 && pic.leaf[1] > 250 && pic.leaf[2] > 250, 'the calendar leaf (red top, white under it) in the middle', pic);
      // a folded reminder shows the middle of the picture, a little wider than a square: only the leaf is in it
      const half = Math.round(186 * 0.58);
      t.ok(pic && pic.leftEnd > 100 && pic.leftEnd < 450 - half && pic.rightStart < 800 && pic.rightStart > 450 + half, 'the words left and right stay out of the middle (nothing cut on a folded reminder)', pic);
      // the same day again gives the same picture (the plan is not sent twice), and the day is the reminder's own
      const same = await p.evaluate(at => [remindDayPng(at, 'Nu spelen') === remindDayPng(at + 60000, 'Nu spelen'), remindDayPng(at, 'Nu spelen') === remindDayPng(at + 86400000, 'Nu spelen')], days[0].at);
      t.eq(same, [true, false], 'one picture per day');
    },
  },
  {
    name: 'remind: the look of the reminders goes to an app that can take one, once, and again when it changed',
    async run(t, { sleep }) {
      const start = async look => {
        const p = await t.phone({ state: st({ theme: 'sunflower', bg: 'sunfield' }), init: fakeAndroid, initArg: { look: true, rules: look } });
        await p.waitForFunction(() => typeof Remind !== 'undefined' && !!window.Android.calls.length, null, { timeout: 15000 });
        await sleep(400);
        return p;
      };
      const looks = async p => (await calls(p)).filter(c => String(c).startsWith('look:')).map(c => JSON.parse(c.slice(5) || '{}'));
      let p = await start(null);
      let l = await looks(p);
      t.eq(l.map(x => Object.keys(x).sort().join()), ['chat,chatWeek,large,pic,style'], 'a fresh phone: the chat style with my avatar, a picture of my tiles, the whole message picture and the race picture, said once');
      t.eq(l[0].style, 'chat', 'the chat style');
      // the race picture of "Ingehaald!" and the week seintje (owner: the tiles were "not in theme for whats meant"):
      // folded, the phone shows its middle square; me (pink rim) and the runner (orange rim) both stand in it
      const race = await p.evaluate(b64 => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
        const sq = i.height, x0 = (i.width - sq) / 2, d = g.getImageData(0, 0, i.width, i.height).data; let pin = 0, pout = 0, oin = 0, oout = 0;
        for (let y = 0; y < i.height; y++) for (let x = 0; x < i.width; x++) { const k = (y * i.width + x) * 4, inSq = x >= x0 && x < x0 + sq;
          if (Math.abs(d[k] - 232) < 12 && Math.abs(d[k + 1] - 93) < 14 && Math.abs(d[k + 2] - 154) < 14) inSq ? pin++ : pout++;
          if (d[k] > 245 && Math.abs(d[k + 1] - 138) < 14 && d[k + 2] < 60) inSq ? oin++ : oout++; }
        r({ w: i.width, h: i.height, pin, pout, oin, oout }); }; i.onerror = () => r(null); i.src = 'data:image/png;base64,' + b64; }), l[0].chatWeek);
      t.eq(race && [race.w, race.h], [900, 312], 'the race picture: the week tile, 300 by 104, three times as fine', race);
      t.ok(race.pin > 2000 && race.pin > race.pout * 4 && race.oin > 1000 && race.oin > race.oout * 4, 'me and the runner both in the middle square', race);
      const size = b64 => p.evaluate(b64 => new Promise(r => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.onerror = () => r(null); i.src = 'data:image/jpeg;base64,' + b64; }), b64);
      t.eq(await size(l[0].pic), [784, 392], 'the tiles picture is a real picture, twice as wide as high (like the app\'s own)');
      t.ok(l[0].pic.length < 800000, 'small enough for the app', l[0].pic.length);
      // what is in it: the sky of the sunflower field at the top, the cream of a tile in the middle
      const px = (b64, x, y) => p.evaluate(([b64, x, y]) => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); r([...g.getImageData(x, y, 1, 1).data].slice(0, 3)); }; i.src = 'data:image/jpeg;base64,' + b64; }), [b64, x, y]);
      const sky = await px(l[0].pic, 60, 20), tile = await px(l[0].pic, 56, 150);
      t.ok(sky[2] > 200 && sky[2] > sky[0] + 40, 'the sunflower field\'s blue sky is the background', sky);
      t.ok(tile[0] > 235 && tile[1] > 225 && tile[2] > 170, 'a tile lies on it', tile);
      // the picture of the message: one button (the home screen's Dagpuzzel button with a play sign), nothing around it
      const mime = b64 => 'data:image/' + (b64.startsWith('iVBOR') ? 'png' : 'jpeg') + ';base64,' + b64;
      const whole = await p.evaluate(src => new Promise(r => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.onerror = () => r(null); i.src = src; }), mime(l[0].chat));
      t.eq(whole, [784, 240], 'the message picture is one drawing for every phone (196 by 60, four times as fine)');
      const rgba = (x, y) => p.evaluate(([src, x, y]) => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); r([...g.getImageData(x, y, 1, 1).data]); }; i.src = src; }), [mime(l[0].chat), x, y]);
      const isOrange = c => c[3] === 255 && c[0] > 240 && c[1] > 110 && c[1] < 190 && c[2] < 130;
      const orange = await rgba(740, 110), corner = await rgba(2, 2), below = await rgba(4, 236), lip = await rgba(392, 228);
      t.ok(isOrange(orange), 'it is the Dagpuzzel button\'s orange', orange);
      t.ok(corner[3] === 0 && below[3] === 0, 'with nothing around the button (the phone\'s own message shows through)', [corner, below]);
      t.ok(lip[3] === 255 && lip[0] > 180 && lip[1] < 130, 'and the button\'s darker edge under it', lip);
      // the words are on it in white ("Dagpuzzel" and the line under it), and stay clear of the right edge
      const white = await p.evaluate(src => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
        let lo = i.width, hi = 0, n = 0; for (let y = 20; y < 200; y += 2) { const d = g.getImageData(0, y, i.width, 1).data; for (let x = 0; x < i.width; x++) if (d[x * 4] > 250 && d[x * 4 + 1] > 250 && d[x * 4 + 2] > 250) { lo = Math.min(lo, x); hi = Math.max(hi, x); n++; } } r([lo, hi, n]); }; i.src = src; }), mime(l[0].chat));
      t.ok(white[2] > 3000 && white[0] >= 50 && white[1] <= 784 - 50, 'with its two lines in white, whole', white);
      const first = l[0].pic, firstChat = l[0].chat;
      await p.reload(); await sleep(1200);
      t.eq(await looks(p), [], 'the next start: not again');
      // other tiles and another background: the picture goes again when the game is put away
      await p.evaluate(() => { __mj.S.theme = 'classic'; __mj.S.bg = 'jade'; applyBg(); applyTheme(); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      await sleep(700);
      l = await looks(p);
      t.ok(l.length === 1 && l[0].pic && l[0].pic !== first && l[0].chat === firstChat, 'my new tiles are handed over when the game is put away (the button stays the button)', l.map(x => Object.keys(x)));
      const green = await px(l[0].pic, 60, 20);
      t.ok(green[1] > green[0] + 40 && green[1] > green[2], 'now on the jade table', green);
      await p.ctx.close();
      // the rule { me: true }: the card with my avatar as the large picture
      p = await start({ me: true });
      l = await looks(p);
      t.eq(l.map(x => Object.keys(x).sort().join()), ['large'], 'me: my avatar is drawn and handed over as the large picture, no style');
      const png = await p.evaluate(b64 => new Promise(r => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.onerror = () => r(null); i.src = 'data:image/png;base64,' + b64; }), l[0].large);
      t.eq(png, [192, 192], 'the avatar is a real square picture');
      await p.reload(); await sleep(1200);
      t.eq(await looks(p), [], 'the next start: not again');
      // another avatar: the look goes again when the game is put away
      await p.evaluate(() => { __mj.S.avatar = '🐱'; Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      await sleep(500);
      l = await looks(p);
      t.ok(l.length === 1 && l[0].large, 'a new avatar is handed over when the game is put away', l.map(x => Object.keys(x)));
      // the figure as my picture: its head is drawn
      await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); window.Android.calls.length = 0; __mj.S.fig = { base: 'opa' }; __mj.S.figOn = true; Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      await sleep(700);
      l = await looks(p);
      t.ok(l.length === 1 && l[0].large && l[0].large.length > 2000, 'the head of my figure is the picture', l.map(x => (x.large || '').length));
      await p.ctx.close();
      // a look for the phones of one maker (REMIND_RULES.lookBy; none in the rules now)
      p = await t.phone({ state: st({ theme: 'sunflower', bg: 'sunfield' }), init: fakeAndroid, initArg: { look: true, maker: 'xiaomi', by: { xiaomi: { style: 'chat-bare', tiles: true } } } });
      await p.waitForFunction(() => typeof Remind !== 'undefined' && !!window.Android.calls.length, null, { timeout: 15000 });
      await sleep(400);
      l = await looks(p);
      t.ok(l.length === 1 && l[0].style === 'chat-bare' && l[0].pic && l[0].chat && !l[0].large, 'a rule for one maker: a Xiaomi gets that look', l.map(x => [x.style, Object.keys(x)]));
      await p.ctx.close();
      p = await start({ style: 'chat', daily: '#14804B' });
      t.eq((await calls(p)).filter(c => c.startsWith('look:')), ['look:{"style":"chat","daily":"#14804B"}'], 'another look in the rules: handed over as it is');
      await p.ctx.close();
      p = await t.phone({ state: st(), init: fakeAndroid, initArg: {} });
      await sleep(1200);
      t.eq((await calls(p)).filter(c => String(c).startsWith('look:')), [], 'an app without remindLook: nothing is called');
      t.eq(p.errors, [], 'and no errors');
    },
  },
  {
    name: 'remind: switched off in Android: one line with a button to the phone settings',
    async run(t, { sleep }) {
      const p = await t.phone({ state: st({ remind: { asked: true, on: true, daily: true } }), init: fakeAndroid, initArg: { allowed: false } });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.ok(/Seintjes staan uit/.test(await p.evaluate(() => document.querySelector('.rem-set').innerText)), 'the line');
      await p.evaluate(() => document.querySelector('#remSys').click());
      t.eq((await calls(p)).pop(), 'settings', 'opens the system setting');
    },
  },
  {
    name: 'remind: a phone that stops closed apps (Xiaomi and the like) gets one line with a button to "Autostart"; other phones none',
    async run(t, { sleep }) {
      const on = { asked: true, on: true, daily: true };
      const line = p => p.evaluate(() => { const e = document.querySelector('.rem-auto'); return e ? e.innerText : ''; });
      // a Xiaomi that says the switch is off
      let p = await t.phone({ state: st({ remind: on }), init: fakeAndroid, initArg: { auto: 0, maker: 'xiaomi' } });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.ok(/Automatisch starten/.test(await line(p)), 'switch off: the line', await line(p));
      const fit = await p.evaluate(() => { const b = document.querySelector('#modalBox'), r = b.getBoundingClientRect(); return [r.bottom <= innerHeight, b.scrollHeight <= b.clientHeight + 1]; });
      t.eq(fit, [true, true], 'the pop-up still fits on the screen, nothing scrolls');
      await p.evaluate(() => document.querySelector('#remAuto').click()); await sleep(200);
      t.eq((await calls(p)).pop(), 'autostart', 'the button opens the phone\'s screen');
      t.ok((await events(p)).some(e => e.a === 'auto'), 'counted');
      // back in the game with the switch on: the line is gone
      await p.evaluate(() => { window.Android.auto = 1; Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      await sleep(400);
      t.eq(await line(p), '', 'switched on: no line any more');
      t.ok(await p.evaluate(() => !!document.querySelector('#remDone')), 'the pop-up is still there');
      await p.ctx.close();
      // a phone of such a maker that does not say: the line, until the player has been sent to the screen once
      p = await t.phone({ state: st({ remind: on }), init: fakeAndroid, initArg: { auto: -1, maker: 'oppo' } });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.ok(/Automatisch starten/.test(await line(p)), 'a maker that stops closed apps: the line');
      await p.evaluate(() => document.querySelector('#remAuto').click()); await sleep(200);
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.eq(await line(p), '', 'sent there once: not again');
      await p.ctx.close();
      // other phones, reminders off, or an app without the switch: nothing
      p = await t.phone({ state: st({ remind: on }), init: fakeAndroid, initArg: { auto: -1, maker: 'google' } });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.eq(await line(p), '', 'a Pixel: no line');
      await p.ctx.close();
      p = await t.phone({ state: st({ remind: { asked: true, on: false } }), init: fakeAndroid, initArg: { auto: 0, maker: 'xiaomi' } });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.eq(await line(p), '', 'reminders off: no line');
      await p.ctx.close();
      p = await t.phone({ state: st({ remind: on }), init: fakeAndroid, initArg: {} });
      await p.evaluate(() => openRemindSettings()); await sleep(300);
      t.eq(await line(p), '', 'an older app: no line');
      t.eq(p.errors, [], 'and no errors');
    },
  },
  {
    name: 'remind: a tap on a reminder opens the daily screen and is counted; never out of a level',
    async run(t, { sleep, server }) {
      let p = await t.phone({ state: st({ remind: { asked: true, on: true, daily: true } }), init: fakeAndroid, initArg: {}, url: server.url + '?remind=daily&open=daily' });
      await sleep(400);
      t.eq(await p.evaluate(() => curScreen), 'daily', 'cold start: the daily screen');
      t.ok(!/remind=/.test(await p.evaluate(() => location.search)), 'the address is cleaned');
      t.ok((await events(p)).some(e => e.a === 'open' && e.rk === 'daily'), 'open logged');
      await p.evaluate(() => { show('home'); window.remindOpen('week', 'ranking'); }); await sleep(400);
      t.eq(await p.evaluate(() => curScreen), 'ranking', 'the family week one opens the ranking');
      p = await t.phone({ state: st(), init: fakeAndroid, initArg: {} });
      await p.evaluate(() => __mj.startLevel(12));
      await p.waitForFunction(() => __mj.G && __mj.G.key === 'L12', null, { timeout: 30000 });
      await p.evaluate(() => window.remindOpen('daily', 'daily')); await sleep(300);
      t.eq(await p.evaluate(() => curScreen), 'game', 'a level in play stays');
    },
  },
  {
    name: 'remind: Google review box once after a PERFECT level past 10, only from Play',
    async run(t, { sleep }) {
      const perfectWin = async (p, L) => {
        await p.evaluate(L => { localStorage.removeItem('omamj.cur'); __mj.startLevel(L); }, L);
        await p.waitForFunction(L => __mj.G && __mj.G.key === 'L' + L && !document.querySelector('#buildMsg'), L, { timeout: 30000 });
        await sleep(600);
        await p.evaluate(() => { const m = document.querySelector('#mGo'); if (m) m.click(); win(); });
        await p.waitForSelector('#wMenu', { timeout: 8000 }); await sleep(300);
        await p.evaluate(() => document.querySelector('#wMenu').click()); await sleep(3000);
        await through(p, sleep); await sleep(200);
      };
      let p = await t.phone({ state: st({ level: 30 }), init: fakeAndroid, initArg: { installer: 'com.android.vending' } });
      await perfectWin(p, 9);
      t.ok(!(await calls(p)).includes('review'), 'not on level 9');
      await perfectWin(p, 12);
      t.eq((await calls(p)).filter(c => c === 'review').length, 1, 'asked after a PERFECT 12');
      await perfectWin(p, 13);
      t.eq((await calls(p)).filter(c => c === 'review').length, 1, 'once ever');
      p = await t.phone({ state: st({ level: 30 }), init: fakeAndroid, initArg: { installer: '' } });
      await perfectWin(p, 12);
      t.ok(!(await calls(p)).includes('review'), 'never in a sideloaded app');
    },
  },
];
