'use strict';
/* Played lessons (js/features/lessons.js, from 2.01): the first time a player meets the alarm clock she plays three
   tiny levels herself on the whole screen, in her own tiles. A hand points at the next tile, one sentence shows at a
   time, nothing moves until she taps; only the tile under the hand answers. The third lesson she plays alone, with
   the hand only when she waits. A lost lesson starts again. The player's own level waits behind it and comes back
   exactly as it was; nothing of a lesson is saved, logged or counted. */
const seenBut = { gold: 1, joker2: 1, ice: 1, lock: 1, trayPair: 1 };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const drain = async p => { await p.evaluate(() => flushLog()); await p.waitForFunction(() => !flushing && !readQ().length); };
const state = p => p.evaluate(() => ({ n: introRun.lesson.n, step: introRun.lesson.step, over: introRun.lesson.over, at: introRun.lesson.at, left: clockLeft(),
  say: $('#lessonSay').textContent, sub: $('#lessonSub').textContent, title: $('#lessonTitle').textContent, go: $('#ntGo').hidden ? null : $('#ntGo').textContent.trim(),
  hand: document.querySelectorAll('.lesson-hand').length, tray: G.tray.length, rim: G.tiles.filter(t => t.el.classList.contains('on-clock')).length }));
// a finger on a tile of the lesson, by its name in LESSONS (the real pointer event, not the game's function)
const tap = async (p, id) => {
  const c = await p.evaluate(id => { const L = LESSONS[introRun.lesson.kind][introRun.lesson.n], r = G.tiles[L.tiles.findIndex(t => t[0] === id)].el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id);
  await p.mouse.click(c[0], c[1]);
};
const tapHand = async p => { const id = await p.evaluate(() => LESSONS[introRun.lesson.kind][introRun.lesson.n].tiles[introRun.lesson.at][0]); await tap(p, id); return id; };
const levelOf = () => JSON.stringify({ alive: [...G.alive], down: [...G.down], tray: G.tray, mv: G.mv, clock: G.clock, score: G.score, st: G.st, ob: G.ob && { ...G.ob, locks: [...G.ob.locks] } });

module.exports = [
  { name: 'lessons: on every lesson board a tile on top rests wholly on two or more tiles (no floating tile, no tower)', async run(t) {
    // the owner, 2026-12-17: "a tile always lies on another, and no towers". A tile is 2 by 2; one on top lies half over its carriers.
    const p = await t.phone({ state: { name: 'Daan', level: 5 } });
    const bad = await p.evaluate(() => {
      const out = [];
      for (const [kind, list] of Object.entries(LESSONS)) list.forEach((L, n) => {
        const at = (x, y, z) => L.tiles.find(u => u[4] === z && x >= u[2] && x < u[2] + 2 && y >= u[3] && y < u[3] + 2);
        for (const u of L.tiles) {
          if (!u[4]) continue;
          const under = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => at(u[2] + dx, u[3] + dy, u[4] - 1));
          if (under.some(c => !c)) out.push(`${kind} ${n + 1}: ${u[0]} floats`);
          else if (new Set(under).size < 2) out.push(`${kind} ${n + 1}: ${u[0]} is a tower`);
        }
      });
      return out;
    });
    t.eq(bad, [], 'every tile on top is carried over its whole face, by two or more tiles');
    await p.ctx.close();
  } },
  { name: 'lessons: the first clock level opens three played clock lessons; only the tile under the hand answers and each sentence comes with its step', async run(t, { click }) {
    const pid = 'test-lesson-clock';
    const p = await t.phone({ size: [360, 640], state: { name: 'Daan', pid, level: 81, sunSeen: true, theme: 'sunflower', bg: 'sunfield', seenSp: { ...seenBut } } });
    await p.evaluate(() => startLevel(81));
    await p.waitForFunction(() => introRun && introRun.lesson && $('#lessonSay').textContent);
    let s = await state(p);
    t.eq([s.title, s.n, s.step, s.left, s.hand, s.go], ['Wekkerles 1 van 3', 0, 0, 6, 1, null], 'lesson 1 of 3, the hand is out, no button yet');
    t.eq(await p.evaluate(() => [!!G.film.lesson, introRun.real.introducing, introRun.real.tStart, !!$('#lessonClose'), $('#lessonSkip').hidden]), [true, true, 0, false, true], 'the level waits behind it; a first meeting has no close button and no skip');
    await sleep(600);   // (it opens with a short fade and zoom)
    t.ok(await p.evaluate(() => { const b = $('#modalBox').getBoundingClientRect(); return b.width === innerWidth && b.height === innerHeight && $('#modalBox').scrollHeight <= $('#modalBox').clientHeight + 1; }), 'the lesson fills the screen and nothing scrolls');
    // a tap beside the hand: nothing is taken
    await tap(p, 'a2'); await sleep(200);
    t.eq(await p.evaluate(() => [G.mv, G.tray.length, introRun.lesson.step, introRun.lesson.wrong]), [0, 0, 0, 1], 'another tile only shakes');
    // lesson 1: look at the clock tile, a pair counts 6 -> 4, the clock tile in time, its twin
    const walked = [];
    for (let k = 0; k < 5; k++) { s = await state(p); walked.push([await tapHand(p), s.left]); await sleep(750); }
    t.eq(walked, [['ck', 6], ['a1', 6], ['a2', 5], ['ck', 4], ['k2', 3]], 'the hand walks: the clock tile (a look costs nothing), a pair, the clock tile, its twin');
    s = await state(p);
    t.eq([s.over, s.go, s.hand, s.tray], [true, 'Volgende les ▶', 0, 0], 'lesson 1 done: the button to the next lesson');
    t.eq(await p.evaluate(() => !!S.seenSp.clock), false, 'nothing is remembered before the last lesson');
    await click(p, '#ntGo'); await sleep(300);
    // lesson 2: the tile on the clock has the orange rim and goes first
    s = await state(p);
    t.eq([s.title, s.rim, s.left], ['Wekkerles 2 van 3', 1, 4], 'lesson 2: one tile lies on the clock, with a rim');
    t.ok(/oranje rand/.test(s.sub), 'the small line says what the rim means');
    const walked2 = [];
    for (let k = 0; k < 4; k++) { walked2.push(await tapHand(p)); await sleep(750); }
    t.eq(walked2, ['t', 'p', 'ck', 'k2'], 'first the tile on the clock, its twin, then the clock tile and its twin');
    await click(p, '#ntGo'); await sleep(300);
    // lesson 3: alone; the hand comes only after a wait
    s = await state(p);
    t.eq([s.title, s.rim, s.left, s.hand], ['Wekkerles 3 van 3', 2, 7, 0], 'lesson 3: two tiles on the clock, no hand');
    t.ok(await p.evaluate(() => { const c = G.tiles[G.clock.i], n = G.tiles.filter((u, j) => G.alive[j] && u.z > c.z && Math.abs(u.x - c.x) < 2 && Math.abs(u.y - c.y) < 2); const open = [[0, 0], [1, 0], [0, 1], [1, 1]].filter(([dx, dy]) => !n.some(u => c.x + dx >= u.x && c.x + dx < u.x + 2 && c.y + dy >= u.y && c.y + dy < u.y + 2)); return n.length === 2 && open.length >= 1; }), 'a corner of the clock tile stays in view under them');
    await p.waitForFunction(() => document.querySelectorAll('.lesson-hand').length === 1, null, { timeout: 8000 });
    t.eq(await p.evaluate(() => LESSONS.clock[2].tiles[introRun.lesson.at][0]), 't1', 'after a wait the hand shows the first tile on the clock');
    for (const id of ['t1', 'p1', 't2', 'p2', 'ck', 'k2']) { await tap(p, id); await sleep(750); }
    s = await state(p);
    t.eq([s.over, s.go], [true, 'Begrepen, verder!'], 'lesson 3 done: on to the level');
    await click(p, '#ntGo');
    await p.waitForFunction(() => !G.film && !introRun);
    t.eq(await p.evaluate(() => [!!S.seenSp.clock, !!S.seenSp.clockMoves, !!JSON.parse(localStorage.getItem(STORE)).seenSp.clock, G.introducing, modalFree(), G.level, G.mv, G.tray.length]), [true, true, true, false, true, 81, 0, 0], 'saved after the last lesson; the level starts untouched');
    await drain(p);
    t.eq(p.db.plays(pid).filter(e => e.k === 'help_msg').map(e => [e.topic, e.why, e.action]), [['clock', 'intro', 'shown'], ['clock', 'intro', 'ack']], 'the dashboard sees the lesson');
    t.eq(p.db.plays(pid).filter(e => ['win', 'lose', 'stuck', 'clock', 'coin'].includes(e.k)).length, 0, 'nothing of the lessons is logged as play');
    await p.evaluate(() => { clearCur(); startLevel(81); });
    t.eq(await p.evaluate(() => [modalFree(), !!$('#introPanel')]), [true, false], 'not again');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'lessons: a lost lesson starts again with the hand; skip shows after two lost tries; the level behind it is exactly as it was', async run(t, { click, startLevel }) {
    const p = await t.phone({ state: { name: 'Daan', pid: 'test-lesson-lost', level: 81, sunSeen: true, seenSp: { ...seenBut, clock: 1, clockMoves: 1 } } });
    await startLevel(p, 81);
    await p.evaluate(() => { const i = G.tiles.findIndex((_, i) => G.alive[i] && canTake(i)); onTap(i); }); await sleep(600);
    const before = await p.evaluate(`(${levelOf})()`);
    const lost = () => p.evaluate(() => [S.losses, JSON.stringify(S.fails), JSON.stringify(S.att)].join('|'));
    const counted = await lost();
    // straight to lesson 3, lost once before (the hand is out at once)
    await p.evaluate(() => playLesson('clock', { required: true, from: 2 }));
    await p.evaluate(() => introRun.lesson.lost('ls_ck_rang'));
    await click(p, '#ntGo'); await sleep(300);
    await p.evaluate(() => { introRun.lesson.lostN = 0; });
    t.eq(await p.evaluate(() => [introRun.lesson.n, introRun.lesson.over, clockLeft(), document.querySelectorAll('.lesson-hand').length]), [2, false, 7, 1], 'lesson 3 starts, with the hand after a lost try');
    // every other tile first: the alarm goes off in the lesson
    for (const id of ['p1', 'p2', 'k2', 't1', 't2', 'u', 'u2']) { await tap(p, id); await sleep(650); }
    await p.waitForFunction(() => introRun.lesson.over, null, { timeout: 5000 });
    t.eq(await p.evaluate(() => [/wekker ging af/.test($('#lessonSay').textContent), $('#ntGo').textContent.trim(), $('#lessonSkip').hidden, modalFree(), !!document.querySelector('#sRetry')]), [true, '↻ Nog een keer', true, false, false], 'the lesson says so itself: no lost-level window');
    await click(p, '#ntGo'); await sleep(300);
    // four different tiles: the slots are full
    for (const id of ['t1', 't2', 'ck', 'u']) { await tap(p, id); await sleep(650); }
    await p.waitForFunction(() => introRun.lesson.over, null, { timeout: 5000 });
    t.eq(await p.evaluate(() => [/vakjes zijn vol/.test($('#lessonSay').textContent), $('#lessonSkip').hidden]), [true, false], 'slots full: once more, and after two lost tries she may skip');
    await click(p, '#lessonSkip');
    await p.waitForFunction(() => !G.film && !introRun);
    t.eq(await p.evaluate(`(${levelOf})()`), before, 'the level is exactly as it was: tiles, tray, moves, clock');
    t.eq(await lost(), counted, 'lost lessons count for nothing');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'lessons: every lesson can be finished by following only the hand, in Dutch and English, on a small and a large screen', async run(t, { click }) {
    for (const [lang, size] of [['nl', [320, 568]], ['en', [768, 1004]]]) {
      const p = await t.phone({ size, state: { name: 'Daan', lang, level: 30, sunSeen: true, seenSp: {} } });
      for (const kind of await p.evaluate(() => Object.keys(LESSONS))) {
        await p.evaluate(k => playLesson(k, { required: true }), kind);
        const n = await p.evaluate(k => LESSONS[k].length, kind);
        for (let l = 0; l < n; l++) {
          for (let k = 0; k < 30 && !(await p.evaluate(() => introRun.lesson.over)); k++) {
            if (await p.evaluate(() => LESSONS[introRun.lesson.kind][introRun.lesson.n].free && !introRun.lesson.hint)) await p.evaluate(() => { introRun.timers.forEach(clearTimeout); introRun.timers = []; introRun.lesson.hint = true; });   // (the robot does not wait 4 s: it asks for the hand)
            if (!(await p.evaluate(() => document.querySelectorAll('.lesson-hand').length))) await p.evaluate(() => { const L = introRun.lesson, s = LESSONS[L.kind][L.n]; L.at = s.route.map(id => s.tiles.findIndex(x => x[0] === id)).find(i => G.alive[i] && canTake(i)); });
            t.ok(await p.evaluate(() => { const b = $('#modalBox'), c = document.querySelector('.lesson-coach').getBoundingClientRect(), w = $('#boardWrap').getBoundingClientRect(); return b.scrollHeight <= b.clientHeight + 1 && c.bottom <= innerHeight && w.height > 120 && G.tiles.every((x, i) => !G.alive[i] || (x.el.getBoundingClientRect().bottom <= c.top + 1)); }), `${kind} ${l + 1} (${lang}, ${size[0]} px): the sentence fits under the board`);
            await tapHand(p); await sleep(700);
          }
          t.eq(await p.evaluate(() => [introRun.lesson.over, G.clock ? G.alive[G.clock.i] : 0, G.tray.length]), [true, 0, 0], `${kind} ${l + 1} (${lang}): finished by following the hand`);
          await click(p, '#ntGo'); await sleep(250);
        }
        await p.waitForFunction(() => !introRun);
        t.eq(await p.evaluate(k => !!S.seenSp[k], kind), true, kind + ': remembered');
      }
      t.eq(p.errors, [], 'no browser errors');
    }
  }},
];
