'use strict';

module.exports = [
  {
    name: 'level gate: the steep route pauses from 350, the sunny route stays open (owner, 2026-12-18), Daily stays available',
    async run(t, { click }) {
      const p = await t.phone({ state: { level: 360, sun: { level: 360 }, sunV: 1, lang: 'en', theme: 'sunflower' } });
      // steep: locked from 350
      await p.evaluate(() => show('home'));
      t.ok((await p.locator('#playLabel').textContent()).includes('🔒'), 'L shows the lock on Home');
      await click(p, '#btnPlay');
      t.eq(await p.evaluate(() => [curScreen, levelsSun, G?.key ?? null]), ['levels', false, null], 'L opens its level picker');
      t.eq(await p.evaluate(() => [349, 350, 360].map(level => $('#levelGrid').children[level - 1].disabled)), [false, true, true], 'L picker locks 350 and up');
      for (const level of [350, 351, 360]) {
        const result = await p.evaluate(level => {
          const key = 'L' + level;
          const saved = JSON.stringify({ v: CUR_V, key });
          localStorage.setItem(CUR, saved);
          const previous = G;
          startRoute(false, level);
          return [curScreen, G === previous, S.att[key] || 0, localStorage.getItem(CUR) === saved];
        }, level);
        t.eq(result, ['levels', true, 0, true], `L${level} cannot start or resume and its saved board stays`);
      }
      await p.evaluate(() => startRoute(false, 349));
      await p.waitForFunction(() => curScreen === 'game' && G?.key === 'L349');
      t.eq(await p.evaluate(() => { begin({ mode: 'level', level: 350 }, true); return [curScreen, G?.key]; }), ['levels', 'L349'], 'a restart cannot bypass the gate');
      // sunny: made on the phone, nothing waits for approval, so no lock
      await p.evaluate(() => show('home'));
      t.ok(!(await p.locator('#routeLabel').textContent()).includes('🔒'), 'Z has no lock on Home');
      await p.evaluate(() => { levelsSun = true; show('levels'); renderLevels(); });
      t.eq(await p.evaluate(() => [349, 350, 360].map(level => $('#levelGrid').children[level - 1].disabled)), [false, false, false], 'Z picker: 350 and up open');
      t.eq(await p.evaluate(() => $('#levelHold').hidden), true, 'no hold message on the sunny picker');
      await p.evaluate(() => startRoute(true, 360));
      await p.waitForFunction(() => curScreen === 'game' && G?.key === 'Z360');
      t.eq(await p.evaluate(() => [G.key, G.o.track]), ['Z360', 'care'], 'sunny 360 starts');
      await p.evaluate(() => startDaily('2026-10-07'));
      t.eq(await p.evaluate(() => [curScreen, G.mode, S.level, sunLevel()]), ['game', 'daily', 360, 360], 'Daily works and both route levels are preserved');
    },
  },
  {
    name: 'level gate: the dashboard moves the steep boundary (not the sunny one), updates its message and remembers an explicit unlock offline',
    async run(t, { FakeDB, click, startLevel }) {
      const path = 'plays/cfg-global';
      const db = new FakeDB({ plays: { 'cfg-global': { a: { k: 'cfg', t: 1, blockedFrom: 348, m0: 'On hold ', m1: '<temporarily>', m2: ' 🔒' } } } });
      const p = await t.phone({ db, state: { level: 350, sun: { level: 350 }, lang: 'en' } });
      await p.evaluate(() => loadCfg());
      t.eq(await p.evaluate(() => [levelBlocked(347), levelBlocked(348), levelBlocked(348, true)]), [false, true, false], 'the steep route uses the live boundary, the sunny route none');
      await click(p, '#btnPlay');
      t.eq(await p.locator('#toast').textContent(), 'On hold <temporarily> 🔒', 'message parts reconnect as plain text in the toast');
      t.eq(await p.locator('#levelHold').textContent(), 'On hold <temporarily> 🔒', 'the levels picker keeps the custom message visible');
      await click(p, '#lvRoute [data-sun="1"]');
      t.eq(await p.evaluate(() => [levelsSun, $('#levelGrid').children[346].disabled, $('#levelGrid').children[347].disabled, $('#levelHold').hidden]), [true, false, false, true], 'the Sunny picker has no boundary and no hold message');
      await click(p, '#lvRoute [data-sun=""]');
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
