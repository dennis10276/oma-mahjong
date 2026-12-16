'use strict';

module.exports = [
  {
    name: 'level gate: both routes pause from 350 while earlier levels and Daily stay available',
    async run(t, { click }) {
      const p = await t.phone({ state: { level: 360, sun: { level: 360 }, sunV: 1, lang: 'en', theme: 'sunflower' } });
      for (const [prefix, button, label] of [['L', '#btnPlay', '#playLabel'], ['Z', '#btnRoute', '#routeLabel']]) {
        await p.evaluate(() => show('home'));
        t.ok((await p.locator(label).textContent()).includes('🔒'), `${prefix} shows the lock on Home`);
        await click(p, button);
        t.eq(await p.evaluate(() => [curScreen, levelsSun, G?.key ?? null]), ['levels', prefix === 'Z', null], `${prefix} opens its level picker`);
        t.eq(await p.evaluate(() => [349, 350, 360].map(level => $('#levelGrid').children[level - 1].disabled)), [false, true, true], `${prefix} picker locks 350 and up`);
        for (const level of [350, 351, 360]) {
          const result = await p.evaluate(([prefix, level]) => {
            const key = prefix + level;
            const saved = JSON.stringify({ v: CUR_V, key });
            localStorage.setItem(CUR, saved);
            const previous = G;
            startRoute(prefix === 'Z', level);
            return [curScreen, G === previous, S.att[key] || 0, localStorage.getItem(CUR) === saved];
          }, [prefix, level]);
          t.eq(result, ['levels', true, 0, true], `${prefix}${level} cannot start or resume and its saved board stays`);
        }
      }
      for (const sunny of [false, true]) {
        await p.evaluate(sunny => startRoute(sunny, 349), sunny);
        const key = sunny ? 'Z349' : 'L349';
        await p.waitForFunction(key => curScreen === 'game' && G?.key === key, key);
        t.eq(await p.evaluate(sunny => {
          begin({ mode: 'level', sun: sunny, level: 350 }, true);
          return [curScreen, G?.key];
        }, sunny), ['levels', key], 'a restart cannot bypass the gate');
      }
      await p.evaluate(() => startDaily('2026-10-07'));
      t.eq(await p.evaluate(() => [curScreen, G.mode, S.level, sunLevel()]), ['game', 'daily', 360, 360], 'Daily works and both route levels are preserved');
    },
  },
  {
    name: 'level gate: the dashboard overrides both routes, updates its message and remembers an explicit unlock offline',
    async run(t, { FakeDB, click, startLevel }) {
      const path = 'plays/cfg-global';
      const db = new FakeDB({ plays: { 'cfg-global': { a: { k: 'cfg', t: 1, blockedFrom: 348, m0: 'On hold ', m1: '<temporarily>', m2: ' 🔒' } } } });
      const p = await t.phone({ db, state: { level: 350, sun: { level: 350 }, lang: 'en' } });
      await p.evaluate(() => loadCfg());
      t.eq(await p.evaluate(() => [levelBlocked(347), levelBlocked(348)]), [false, true], 'both routes use the live boundary');
      await click(p, '#btnPlay');
      t.eq(await p.locator('#toast').textContent(), 'On hold <temporarily> 🔒', 'message parts reconnect as plain text in the toast');
      t.eq(await p.locator('#levelHold').textContent(), 'On hold <temporarily> 🔒', 'the levels picker keeps the custom message visible');
      await click(p, '#lvRoute [data-sun="1"]');
      t.eq(await p.evaluate(() => [levelsSun, $('#levelGrid').children[346].disabled, $('#levelGrid').children[347].disabled]), [true, false, true], 'the Sunny picker respects the same boundary');
      db.set(path + '/b', { k: 'cfg', t: 2, blockedFrom: 349, m0: 'Please wait', m1: '', m2: '' });
      await p.evaluate(() => loadCfg());
      t.eq(await p.locator('#levelHold').textContent(), 'Please wait', 'a shorter message replaces every old segment');
      db.set(path + '/c', { k: 'cfg', t: 3, blockedFrom: 0, m0: '', m1: '', m2: '' });
      await p.evaluate(() => loadCfg());
      t.eq(await p.locator('#levelHold').isVisible(), false, 'unlock hides the message');
      await p.ctx.route('**/plays/cfg-global.json*', r => r.abort());
      await p.reload();
      await p.waitForFunction(() => window.__mjReady === true);
      await startLevel(p, 350);
      t.eq(await p.evaluate(() => G.key), 'L350', 'the explicit unlock survives a reload with no dashboard connection');
    },
  },
  {
    name: 'level gate: clearing the temporary hold makes level 350 playable again',
    async run(t, { startLevel }) {
      const p = await t.phone({ state: { level: 350 }, tune: { RULES: { levels: { blockedFrom: null } } } });
      await startLevel(p, 350);
      t.eq(await p.evaluate(() => [curScreen, G.level]), ['game', 350], 'level 350 starts after reopening');
    },
  },
];
