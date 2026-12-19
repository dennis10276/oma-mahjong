'use strict';
/* How to play (19 Dec 2026). The owner: the old "Zo speel je" text pop-up was "way too big and unclear in the picture",
   and in the help menu "Zo speel je" and "De wekker" opened something else than the other tiles ("should be like the rest
   of the buttons uitleg"). Now How to play (Settings, or the first level of a player who has not seen it) is the game's own
   film of one small pile, in the same pop-up as the ice, lock and tray-pair films, with the way to the other explanations
   and the language switch under its button; every tile of the help menu opens such a film. A new player's first level and
   the first clock level still open the played lessons (t_d_first_lesson.js, t_lessons.js). */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const seen = { gold: 1, joker2: 1, ice: 1, lock: 1, trayPair: 1, clock: 1, clockMoves: 1 };

module.exports = [
  { name: 'how to play: Settings opens the film pop-up of one small pile, not the old text with a tray picture', async run(t, { click }) {
    const p = await t.phone({ size: [392, 785], state: { name: 'Daan', level: 120, sunSeen: true, theme: 'sunflower', bg: 'sunfield', seenSp: seen } });
    await p.evaluate(() => { show('home'); openSettings(); });
    await click(p, '#mHow');
    await p.waitForFunction(() => introRun && $('#introPanel'));
    const look = await p.evaluate(() => ({ kind: $('#introPanel').dataset.kind, lesson: !!introRun.lesson, film: !!G.film, title: $('#introPanel h2').textContent,
      oldTray: !!document.querySelector('#modalBox .how-tray'), go: $('#ntGo').disabled, links: [...document.querySelectorAll('#introPanel .intro-links .link-btn')].map(b => b.id),
      words: $('#modalBox').innerText.split(/\s+/).length }));
    t.eq([look.kind, look.lesson, look.film, look.title, look.oldTray, look.go], ['start', false, true, 'Zo speel je', false, false], 'the How to play film, closable at once, no tray picture');
    t.eq(look.links, ['mTileHelp', 'mLang'], 'under the button: the other explanations and the language');
    t.ok(look.words < 45, 'a few words, not a page of text (the old one had about 80)', look.words);
    t.ok(await p.evaluate(() => { const b = $('#modalBox'); return b.scrollHeight <= b.clientHeight + 1 && !b.classList.contains('snug'); }), 'fits without squeezing');
    await sleep(3200);
    t.eq(await p.evaluate(() => introRun.log.map(x => x.join(':'))), ['v:false', 't:true'], 'it plays the game: a covered tile stays, a free one goes to a slot');
    await click(p, '#ntGo');
    await p.waitForFunction(() => !introRun && modalFree());
    t.eq(await p.evaluate(() => [S.seenIntro, S.seenTray]), [true, true], 'seen');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'how to play: its links open the help menu and switch the language (the film starts again in English)', async run(t, { click }) {
    const p = await t.phone({ state: { name: 'Daan', level: 120, sunSeen: true, theme: 'sunflower', seenSp: seen } });
    await p.evaluate(() => { show('home'); showIntro(); });
    await p.waitForFunction(() => introRun && $('#mLang'));
    await click(p, '#mLang');
    await p.waitForFunction(() => introRun && $('#introPanel') && S.lang === 'en');
    t.eq(await p.evaluate(() => [$('#introPanel').dataset.kind, $('#introPanel h2').textContent, $('#mLang').textContent]), ['start', 'How to play', '🇳🇱 Nederlands?'], 'in English');
    await click(p, '#mTileHelp');
    await p.waitForFunction(() => !introRun && !!document.querySelector('#modalBox .lesson-pick'));
    t.eq(await p.evaluate(() => [...document.querySelectorAll('.lesson-pick')].map(b => b.dataset.kind)), ['start', 'ice', 'lock', 'trayPair', 'clock'], 'the help menu');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'how to play: every tile of the help menu opens the same film pop-up, also Zo speel je and De wekker (no full-screen lesson)', async run(t, { click }) {
    const p = await t.phone({ size: [360, 640], state: { name: 'Daan', level: 120, sunSeen: true, theme: 'sunflower', bg: 'sunfield', seenSp: seen } });
    await p.evaluate(() => show('home'));
    const got = [];
    for (const k of ['start', 'ice', 'lock', 'trayPair', 'clock']) {
      await p.evaluate(() => showLessonMenu());
      await click(p, `.lesson-pick[data-kind="${k}"]`);
      await p.waitForFunction(() => introRun && $('#introPanel'));
      got.push(await p.evaluate(() => [$('#introPanel').dataset.kind, !!introRun.lesson, $('#modalBox').classList.contains('lesson-full'), !!$('#modalBox .intro-line'), $('#ntGo').disabled].join()));
      await click(p, '#ntGo');
      await p.waitForFunction(() => !introRun && !!document.querySelector('#modalBox .lesson-pick'));
    }
    t.eq(got, ['start', 'ice', 'lock', 'trayPair', 'clock'].map(k => [k, false, false, true, false].join()), 'one kind of pop-up for every tile');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'how to play: the clock film counts down per tile taken and ends with the clock tile in a slot, in time', async run(t, { click }) {
    const p = await t.phone({ state: { name: 'Daan', level: 120, sunSeen: true, theme: 'sunflower', seenSp: seen } });
    await p.evaluate(() => { show('home'); showLessonMenu(); });
    await click(p, '.lesson-pick[data-kind="clock"]');
    const counts = await p.evaluate(() => new Promise(done => {
      const seenTx = [], t0 = performance.now(), tick = () => {
        const c = $('#modalBox .intro-count'); if (c && c.classList.contains('on') && seenTx.at(-1) !== c.textContent) seenTx.push(c.textContent);
        if (!introRun || introRun.plays > 1 || performance.now() - t0 > 12000) return done(seenTx);
        requestAnimationFrame(tick);
      };
      tick();
    }));
    t.eq(counts, ['⏰ 5 → 5', '⏰ 5 → 4', '⏰ 3 → 2'], 'a covered clock tile costs nothing, a tile 1, the clock tile stops it');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'how to play: every caption and line of the How to play and clock films fits on one line, Dutch and English, small phones too', async run(t) {
    const bad = [];
    for (const lang of ['nl', 'en']) for (const size of [[320, 568], [360, 640], [392, 785]]) {
      const p = await t.phone({ size, state: { name: 'Daan', lang, level: 120, sunSeen: true, theme: 'sunflower', seenSp: seen } });
      for (const kind of ['start', 'clock']) {
        bad.push(...await p.evaluate(kind => {
          kind === 'start' ? showIntro() : playIntroFilm(kind, { why: 'manual' });
          const cap = $('#modalBox .intro-cap'), b = $('#modalBox'), r = el => el.getBoundingClientRect(), out = [];
          for (const [, , key] of INTRO_FILMS[kind].taps) if (key) {
            cap.textContent = tx(key);
            const c = r(cap), card = r(b);
            if (c.left < card.left || c.right > card.right || cap.scrollWidth > cap.clientWidth + 1) out.push(`${S.lang} ${innerWidth}: ${key} "${cap.textContent}"`);
          }
          if (b.scrollHeight > b.clientHeight + 1) out.push(`${S.lang} ${innerWidth}: ${kind} scrolls`);
          stopIntroFilm();
          return out;
        }, kind));
      }
      await p.ctx.close();
    }
    t.eq(bad, [], 'nothing sticks out of its chip or the pop-up');
  }},
];
