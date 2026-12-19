'use strict';
/* 2.02 part D, the first lesson (features/lessons.js LESSONS.start): a new player's first level opens three tiny levels she
   plays herself instead of the text explanation (core/screens.js showIntro). A hand points, one sentence at a time:
   1. six free tiles, the hand shows one pair, she takes the other two pairs alone;
   2. a tile lying on two others, tiles waiting in the slots for their twin;
   3. ten tiles with one face-down tile, alone (the hand only when she waits), ending with a cheer and "now the real game".
   "Overslaan" from the first card, the language switch on it, a lost lesson starts again, S.seenIntro when finished or
   skipped (event intro {step, skip}), replayable from Settings, never shown by itself to an existing player. */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fresh = { level: 1, name: undefined, pid: undefined, seenIntro: false, seenTray: false, seenDown: false, stars: {}, lvlPts: {}, theme: 'sunflower', bg: 'sunfield' };
const drain = async p => { await p.evaluate(() => flushLog()); await p.waitForFunction(() => !flushing && !readQ().length); };
const lesson = p => p.evaluate(() => introRun && introRun.lesson && ({ kind: introRun.lesson.kind, n: introRun.lesson.n, step: introRun.lesson.step, over: introRun.lesson.over,
  say: $('#lessonSay').textContent, sub: $('#lessonSub').textContent, title: $('#lessonTitle').textContent, go: $('#ntGo').hidden ? null : $('#ntGo').textContent.trim(),
  skip: !$('#lessonSkip').hidden, hand: document.querySelectorAll('.lesson-hand').length, tray: G.tray.length, left: G.alive.filter(Boolean).length }));
const tap = async (p, id) => {
  const c = await p.evaluate(id => { const L = LESSONS[introRun.lesson.kind][introRun.lesson.n], r = G.tiles[L.tiles.findIndex(t => t[0] === id)].el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id);
  await p.mouse.click(c[0], c[1]);
};
const play = async (p, ids) => { for (const id of ids) { await tap(p, id); await sleep(700); } };
const events = (p, pid) => p.db.plays(pid).filter(e => e.k === 'intro').map(e => [e.step, e.skip || 0]);
// a fresh player taps Spelen: level 1 starts, the lesson opens over it
async function start(t, extra = {}) {
  const p = await t.phone({ state: { ...fresh, ...extra } });
  await p.click('#btnPlay');
  await p.waitForFunction(() => introRun && introRun.lesson && $('#lessonSay').textContent, null, { timeout: 8000 });
  await sleep(500);
  return p;
}

module.exports = [
  { name: 'first lesson: a new player plays three tiny lessons instead of the text, then level 1', async run(t, { click }) {
    const p = await start(t);
    let s = await lesson(p);
    t.eq([s.kind, s.title, s.n, s.step, s.hand, s.skip, s.go], ['start', 'Les 1 van 3', 0, 0, 1, true, null], 'lesson 1 of 3 with the hand; skip from the first card');
    t.ok(await p.evaluate(() => !!$('#lessonLang') && !$('#lessonLang').hidden && !document.querySelector('#mGo')), 'the language switch is on it; no text explanation');
    t.eq(await p.evaluate(() => [introRun.real.key, introRun.real.introducing, G.film.lesson]), ['L1', true, true], 'level 1 waits behind it');
    t.ok(/Tik op/.test(s.say), 'tap a tile', s.say);
    await tap(p, 'b1'); await sleep(300);
    t.eq(await p.evaluate(() => [G.tray.length, introRun.lesson.step]), [0, 0], 'another tile only shakes');
    await play(p, ['a1']);
    s = await lesson(p);
    t.eq([s.tray, s.step, s.hand], [1, 1, 1], 'the tile waits in a slot, the hand shows the same one');
    t.ok(/dezelfde/.test(s.say), 'and on the same one', s.say);
    await play(p, ['a2']);
    s = await lesson(p);
    t.eq([s.tray, s.left, s.hand, s.over], [0, 4, 0, false], 'the pair is gone; now she plays alone, no hand');
    t.ok(/zelf/.test(s.say), 'the other two pairs alone', s.say);
    await play(p, ['c1', 'c2', 'b1', 'b2']);
    s = await lesson(p);
    t.eq([s.over, s.go, s.left, s.tray], [true, 'Volgende les ▶', 0, 0], 'lesson 1 done');
    await click(p, '#ntGo'); await sleep(400);
    // 2: tiles lying on others; tiles wait in the slots for their twin
    s = await lesson(p);
    t.eq([s.title, s.hand, s.skip], ['Les 2 van 3', 1, true], 'lesson 2');
    t.ok(/op/.test(s.say) && /bovenste/.test(s.sub), 'one tile lies on others: the top one first', [s.say, s.sub]);
    t.eq(await p.evaluate(() => { const L = LESSONS.start[1], ix = id => L.tiles.findIndex(t => t[0] === id); return ['t', 'u', 'r2'].map(id => canTake(ix(id))); }), [true, false, false], 'the tiles under it cannot be taken yet');
    await play(p, ['t']);
    s = await lesson(p);
    t.ok(/vakjes/.test(s.say) && /4 vakjes/.test(s.sub), 'tiles wait in the slots; 4 slots', [s.say, s.sub]);
    await play(p, ['q']);
    t.eq((await lesson(p)).tray, 2, 'two tiles wait for their twin');
    await play(p, ['u']);
    s = await lesson(p);
    t.eq([s.tray, s.hand], [1, 0], 'its twin: gone; the rest alone');
    await play(p, ['t2', 'w', 'r', 'v', 'r2']);
    s = await lesson(p);
    t.eq([s.over, s.left, s.tray], [true, 0, 0], 'lesson 2 done');
    await click(p, '#ntGo'); await sleep(400);
    // 3: alone, one face-down tile, the hand only after a wait
    s = await lesson(p);
    t.eq([s.title, s.hand], ['Les 3 van 3', 0], 'lesson 3: alone');
    t.ok(/omgedraaid/.test(s.say) && /één tegelijk/.test(s.sub), 'the face-down tile: tap to look, one at a time', [s.say, s.sub]);
    await p.waitForFunction(() => document.querySelectorAll('.lesson-hand').length === 1, null, { timeout: 8000 });
    t.eq(await p.evaluate(() => LESSONS.start[2].tiles[introRun.lesson.at][0]), 'g', 'after a wait the hand shows a tile');
    await play(p, ['g', 'k', 'h', 'i', 'c', 'f', 'a', 'd']);
    t.eq(await p.evaluate(() => { const i = LESSONS.start[2].tiles.findIndex(t => t[0] === 'd'); return [G.alive[i], G.peek === i]; }), [1, true], 'one tap turns the face-down tile over');
    await play(p, ['b', 'e']);
    s = await lesson(p);
    t.eq([s.over, s.go, s.left, s.tray], [true, 'Spelen ▶', 0, 0], 'lesson 3 done: on to the game');
    t.ok(/echte spel/.test(s.say), 'now the real game', s.say);
    t.eq(await p.evaluate(() => S.seenIntro), false, 'not remembered before the end');
    await click(p, '#ntGo');
    await p.waitForFunction(() => !introRun && G && !G.film);
    t.eq(await p.evaluate(() => [G.key, G.introducing, G.mv, G.tray.length, modalFree(), S.seenIntro, S.seenTray, JSON.parse(localStorage.getItem(STORE)).seenIntro]),
      ['L1', false, 0, 0, true, true, true, true], 'level 1 is there as it was, remembered');
    await sleep(600);
    t.eq(await p.evaluate(() => modalFree()), true, 'no text explanation after it');
    await p.evaluate(() => { S.name = 'Tester'; S.pid = 'test-first-lesson'; save(); });
    await drain(p);
    t.eq(events(p, 'test-first-lesson'), [[1, 0], [2, 0], [3, 0]], 'intro events: each lesson finished');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'first lesson: skip from the first card; the language switch; a lost lesson starts again', async run(t, { click }) {
    const p = await start(t, { pid: 'test-first-skip', name: 'Tester' });
    await click(p, '#lessonLang'); await sleep(200);
    let s = await lesson(p);
    t.eq([await p.evaluate(() => S.lang), s.title, /Tap/.test(s.say), s.n, s.step], ['en', 'Lesson 1 of 3', true, 0, 0], 'English at once, the same step');
    await click(p, '#lessonLang'); await sleep(200);
    t.eq([await p.evaluate(() => S.lang), (await lesson(p)).title], ['nl', 'Les 1 van 3'], 'and back');
    await click(p, '#lessonSkip');
    await p.waitForFunction(() => !introRun && G && !G.film);
    t.eq(await p.evaluate(() => [G.key, S.seenIntro, S.seenTray, modalFree()]), ['L1', true, true, true], 'skipped: level 1, remembered');
    await drain(p);
    t.eq(events(p, 'test-first-skip'), [[1, 1]], 'intro event: skipped at lesson 1');
    // a lost lesson starts again (lesson 3: four different tiles fill the slots)
    await p.evaluate(() => playLesson('start', { required: true, from: 2 }));
    await sleep(400);
    await play(p, ['g', 'k', 'a', 'i']);   // four different: the two on top, then a corner tile under each
    await p.waitForFunction(() => introRun.lesson.over, null, { timeout: 5000 });
    s = await lesson(p);
    t.eq([s.n, /vol/.test(s.say), s.go], [2, true, '↻ Nog een keer'], 'slots full: once more');
    await click(p, '#ntGo'); await sleep(400);
    s = await lesson(p);
    t.eq([s.n, s.over, s.left, s.tray, s.hand], [2, false, 10, 0, 1], 'the same lesson again, with the hand');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'first lesson: existing players never get it by themselves; replayable from Settings', async run(t, { click }) {
    // an existing player who has not seen the tray text yet (seenIntro true): the text as before
    const a = await t.phone({ state: { level: 1, seenTray: false, seenIntro: true } });
    await a.click('#btnPlay'); await sleep(1200);
    t.eq(await a.evaluate(() => [!!(introRun && introRun.lesson), $('#introPanel') && $('#introPanel').dataset.kind]), [false, 'start'], 'an existing player: the How to play film, no lesson');
    await a.evaluate(() => stopIntroFilm());
    const b = await t.phone({ state: { level: 5 } });
    await b.click('#btnPlay'); await sleep(1200);
    t.eq(await b.evaluate(() => [!!introRun, modalFree()]), [false, true], 'a player on level 5: nothing');
    // Settings > How to play > tile tips: the first lesson is the first one there
    await b.evaluate(() => { show('home'); openSettings(); });
    await click(b, '#mHow'); await click(b, '#mTileHelp'); await sleep(200);
    t.eq(await b.evaluate(() => [...document.querySelectorAll('#modalBox .lesson-pick')].map(x => x.dataset.kind)[0]), 'start', 'the first lesson is in the list');
    await b.evaluate(() => document.querySelector('#modalBox .lesson-pick[data-kind="start"]').click());
    await b.waitForFunction(() => introRun && $('#introPanel') && $('#introPanel').dataset.kind === 'start');
    t.eq(await b.evaluate(() => [!!introRun.lesson, $('#ntGo').disabled]), [false, false], 'replayed from the list: the film, like the other tiles (the owner 19 Dec 2026), closable at once');
    await click(b, '#ntGo');
    await b.waitForFunction(() => !introRun);
    t.eq(await b.evaluate(() => !!document.querySelector('#modalBox .lesson-pick')), true, 'closing goes back to the list');
    t.eq([a.errors, b.errors], [[], []], 'no browser errors');
  }},
];
