// uses: layouts, lang, core/*, board, specials, features/intro
/* Oma's Mahjong — played lessons (from 2.01): the first time a player meets the alarm clock she plays three tiny levels
   herself, on the whole screen, in her own tiles and background. A hand points at the next tile, one short sentence
   shows at a time, and nothing moves until she taps (the owner 2026-12-16: his grandmother stopped at the clock; the
   film before it was watched, not played, and on a toy board).
   The lessons are the game's own board and rules, like the intro film (features/intro.js): the tiny level is G with
   G.film, so nothing of it is saved, logged or counted, and the player's own level waits behind it (introRun) and
   comes back exactly as it was (stopIntroFilm). G.film.lesson tells the two apart.
   LESSONS[kind] = the lessons of that mechanic, in order. A lesson:
     tiles, clock, down, locks, keys, tray: as in INTRO_FILMS
     steps: [{ on, say, sub, look }]  the hand points at tile `on` with the sentence `say` (a text key; a function gets
            the clock's number) and the small line `sub`. Only that tile answers; another one shakes. look: the tap
            only shows she found it, the tile stays.
     free:  no steps, she plays alone: every tap is the game's own. route: the order the hand shows, one tile at a
            time, when she waits LESSON_IDLE_MS (and at once after a lost try). say/sub: the sentence while she plays.
     done:  the sentence when the lesson is finished (the clock tile and its twin are a pair; without a clock: the board
            and the slots are empty).
     steps and free together: first the steps with the hand, then she plays the rest alone (the first lesson, 2.02).
   A lesson that is lost (the alarm goes off, 4 slots full) starts again, without counting anything.
   The first lesson (LESSONS.start, 2.02 part D): a new player's first level opens it instead of the text explanation
   (core/screens.js showIntro); "skip" and the language switch are there from the first card. Finished or skipped, it
   sets S.seenIntro and S.seenTray and logs intro { step, skip }. Settings > How to play > tile tips plays it again. */
'use strict';

const LESSON_NEXT_MS = 560;      // the hand moves on when the tile has landed (board.js FLY_MS)
const LESSON_IDLE_MS = 4000;     // a free lesson: the hand comes when she waits this long
const LESSON_MAX_TW = 92;        // the lesson's tiles: big, whatever the level behind it
const LESSON_SKIP_LOST = 2;      // "skip the lesson" shows after this many lost tries or LESSON_SKIP_WRONG wrong taps
const LESSON_SKIP_WRONG = 8;
const LESSONS = {
  /* The first lesson (2.02): how to play, before level 1. Each board is a small pile like the game's: tiles side by side in rows, so the side rule shows by itself
     (a tile between two others cannot be taken); every board fits comfortably in the 4 slots.
     A tile on top rests wholly on the tiles under it, half over two of them: never hanging over an edge or a gap, and never
     straight on one tile (the owner, 2026-12-17: no floating tile and no tower, as on every board of the game;
     tests/t_lessons.js checks every lesson board). */
  start: [{
    // 1: one small block of six, as on a real board: rows of three side by side. The outer four are free, the middle two
    // wait until a side opens. The hand shows one pair (the first waits in a slot, its twin takes both away); she takes
    // the other two pairs alone and sees the middle ones come free.
    tiles: [['a1', 4, 0, 0, 0], ['b1', 8, 2, 0, 0], ['c1', 20, 4, 0, 0], ['c2', 20, 0, 2, 0], ['b2', 8, 2, 2, 0], ['a2', 4, 4, 2, 0]],
    steps: [
      { on: 'a1', say: 'ls_st_tap', sub: 'ls_st_tapSub' },
      { on: 'a2', say: 'ls_st_same', sub: 'ls_st_sameSub' },
    ],
    free: true, route: ['c1', 'c2', 'b1', 'b2'],
    say: 'ls_st_alone1', sub: 'ls_st_pairs',
    done: 'ls_st_done1',
  }, {
    // 2: a small pile, as in the game: a block of six with two tiles on top, each over the corners of four. The top ones
    // first (nothing under them can be taken yet). The first waits in a slot; so does the next, until its twin comes.
    // Then the rest alone. However she plays it, the 4 slots never fill without a pair.
    tiles: [['q', 12, 0, 0, 0], ['v', 20, 2, 0, 0], ['r', 31, 4, 0, 0], ['u', 12, 0, 2, 0], ['r2', 20, 2, 2, 0], ['w', 8, 4, 2, 0],
      ['t', 8, 1, 1, 1], ['t2', 31, 3, 1, 1]],
    steps: [
      { on: 't', say: 'ls_st_onTop', sub: 'ls_st_top' },
      { on: 'q', say: 'ls_st_wait', sub: 'ls_st_slots' },
      { on: 'u', say: 'ls_st_twin', sub: 'ls_twin' },
    ],
    free: true, route: ['t2', 'w', 'r', 'v', 'r2'],
    say: 'ls_st_alone2', sub: 'ls_st_free',
    done: 'ls_st_done2',
  }, {
    // 3: alone, ten tiles: a block of eight with two on top, one bottom tile face down (one tap turns it over, the next
    // takes it; one open at a time). Four different tiles in the slots lose it, as in the game.
    tiles: [['a', 27, 0, 0, 0], ['b', 20, 2, 0, 0], ['c', 12, 4, 0, 0], ['h', 4, 6, 0, 0],
      ['d', 20, 0, 2, 0], ['e', 27, 2, 2, 0], ['f', 8, 4, 2, 0], ['i', 12, 6, 2, 0],
      ['g', 4, 1, 1, 1], ['k', 8, 5, 1, 1]],
    down: ['d'],
    free: true, route: ['g', 'k', 'h', 'i', 'c', 'f', 'a', 'd', 'b', 'e'],
    say: 'ls_st_alone3', sub: 'tp_one',
    done: 'ls_st_done3', cheer: true,
  }],
  clock: [{
    // 1: the clock tile lies free. Every tile taken counts 1; take the clock tile in time.
    tiles: [['a1', 4, 0, 0, 0], ['b1', 8, 2, 0, 0], ['c1', 20, 4, 0, 0], ['a2', 4, 6, 0, 0],
      ['ck', 12, 0, 2, 0], ['b2', 8, 2, 2, 0], ['c2', 20, 4, 2, 0], ['k2', 12, 6, 2, 0]],
    clock: ['ck', 6],
    steps: [
      { on: 'ck', look: true, say: 'ls_ck_this', sub: 'ls_tap' },
      { on: 'a1', say: 'ls_ck_cost', sub: 'ls_tap' },
      { on: 'a2', say: 'ls_ck_count', sub: 'ls_twin' },
      { on: 'ck', say: 'ls_ck_now', sub: 'ls_think' },
      { on: 'k2', say: 'ls_ck_stopped', sub: 'ls_twin' },
    ],
    done: 'ls_ck_done1',
  }, {
    // 2: one tile lies on the clock (orange rim): that one first, and its twin is in reach.
    tiles: [['q', 8, 0, 0, 0], ['p', 20, 6, 0, 0], ['a', 8, 0, 2, 0], ['ck', 12, 2, 2, 0], ['k2', 12, 6, 2, 0], ['t', 20, 1, 2, 1]],
    clock: ['ck', 4],
    steps: [
      { on: 't', say: 'ls_ck_buried', sub: 'ls_rim' },
      { on: 'p', say: 'ls_ck_pair', sub: 'ls_twin' },
      { on: 'ck', say: 'ls_ck_free', sub: 'ls_left' },
      { on: 'k2', say: 'ls_ck_stopped', sub: 'ls_twin' },
    ],
    done: 'ls_ck_done2',
  }, {
    // 3: two tiles on the clock, and she plays alone. A block of five in straight rows with two tiles on it: one on the
    // middle of the upper four (a quarter of the clock tile), one half on the clock tile and half on the tile below it.
    // Each rests wholly on the tiles under it and a corner of the clock stays in view; their twins and the clock's twin
    // in a column beside it.
    tiles: [['u', 8, 0, 0, 0], ['u2', 8, 2, 0, 0], ['ck', 12, 0, 2, 0], ['v', 27, 2, 2, 0], ['w', 27, 0, 4, 0],
      ['p1', 20, 6, 0, 0], ['p2', 31, 6, 2, 0], ['k2', 12, 6, 4, 0], ['t1', 20, 1, 1, 1], ['t2', 31, 0, 3, 1]],
    clock: ['ck', 7],
    free: true, route: ['t1', 'p1', 't2', 'p2', 'ck', 'k2'],
    say: 'ls_ck_alone', sub: 'ls_left',
    done: 'ls_ck_done3',
  }],
};

Object.assign(TEXT, {
  ls_start_title: [(n, of) => `Les ${n} van ${of}`, (n, of) => `Lesson ${n} of ${of}`],
  nt_start: ['Zo speel je', 'How to play'],
  ls_st_tap: ['<b>Tik op een steen.</b>', '<b>Tap a tile.</b>'],
  ls_st_tapSub: ['Hij schuift naar een vakje bovenaan', 'It moves into a slot at the top'],
  ls_st_same: ['Tik nu op <b>dezelfde</b> steen.', 'Now tap <b>the same</b> tile.'],
  ls_st_sameSub: ['Twee dezelfde verdwijnen samen', 'Two of the same disappear together'],
  ls_st_alone1: ['<b>Mooi!</b> Haal nu zelf de andere paren weg.', '<b>Lovely!</b> Now clear the other pairs yourself.'],
  ls_st_pairs: ['Zoek steeds twee dezelfde', 'Look for two of the same'],
  ls_st_done1: ['<b>Goed zo!</b> Zo werkt het.', '<b>Well done!</b> That is how it works.'],
  ls_st_onTop: ['Er liggen <b>stenen bovenop</b>. De stenen eronder kun je nog niet pakken.', 'Tiles <b>lie on top</b>. The tiles under them cannot be taken yet.'],
  ls_st_top: ['Pak eerst de bovenste', 'Take the top one first'],
  ls_st_wait: ['Stenen wachten in de <b>vakjes</b> op hun tweeling. Pak deze ook.', 'Tiles wait in the <b>slots</b> for their twin. Take this one too.'],
  ls_st_slots: ['Er zijn 4 vakjes: vol zonder paar is opnieuw proberen', 'There are 4 slots: full without a pair means try again'],
  ls_st_twin: ['Daar is <b>de tweeling</b>!', 'There is <b>its twin</b>!'],
  ls_st_alone2: ['<b>Knap!</b> Maak het nu zelf af.', '<b>Clever!</b> Now finish it yourself.'],
  ls_st_free: ['Vrij = niets erop, en links of rechts open', 'Free = nothing on top, and left or right open'],
  ls_st_done2: ['<b>Prima!</b> Nog één les.', '<b>Great!</b> One more lesson.'],
  ls_st_alone3: ['Nu helemaal zelf! Eén steen ligt <b>omgedraaid</b>: tik om te kijken, nog eens om hem te pakken.', 'All by yourself now! One tile lies <b>face down</b>: tap to look, tap again to take it.'],
  ls_st_done3: ['<b>Geweldig!</b> Nu het echte spel!', '<b>Wonderful!</b> Now the real game!'],
  ls_st_go: ['Spelen ▶', 'Play ▶'],
});

// a new player's first level (core/screens.js showIntro): the first lesson instead of the text. Never for a player who
// has seen the explanation before (S.seenIntro), and only over a level that is on the screen.
const firstLessonDue = () => !S.seenIntro && !!G && !G.film && curScreen === 'game' && !introRun && !introFailed.has('start');

// a lesson was lost (board.js checkClock): it starts again
function lessonLost(key) { if (introRun && introRun.lesson) introRun.lesson.lost(key); }

/* required: the first meeting (no way out but playing, or "skip" after a few failures). after: what comes next.
   why: for the dashboard (intro, manual). from: the lesson to start with (0 = the first). */
function playLesson(kind, opts = {}) {
  stopIntroFilm();
  if (G && G.flights) { setTimeout(() => playLesson(kind, opts), 40); return; }   // a tile in the air lands first
  const list = LESSONS[kind], required = !!opts.required, after = opts.after || null, why = opts.why || (required ? 'intro' : 'manual');
  const first = kind === 'start' && required;   // the first lesson of a new player: skip and the language from the start
  openModal(`<div id="introPanel" class="lesson" data-kind="${kind}">
    <div class="lesson-top"><h2 id="lessonTitle"></h2>${required ? '' : '<button class="icon-btn" id="lessonClose" aria-label="✕">✕</button>'}</div>
    <div class="intro-stage lesson-stage"><div class="title-wrap intro-bar"><div id="gameMsg"></div></div><div id="tray">${'<div class="slot"></div>'.repeat(SLOTS)}</div><div id="boardWrap"><div id="board"></div></div>
      <div hidden><div id="progressBar"></div><div id="toast"></div></div></div>
    <div class="lesson-coach"><div class="ico">🌻</div><div class="txt"><p id="lessonSay"></p><small id="lessonSub"></small></div></div>
    <button class="big-btn play" id="ntGo" hidden><span class="bb-text"><b></b></span></button>
    <div class="lesson-links"><button class="link-btn" id="lessonSkip"${first ? '' : ' hidden'}>${tx('lessonSkip')}</button>${first ? `<button class="link-btn" id="lessonLang">${tx('introLang')}</button>` : ''}</div></div>`, false, null, 'intro-help lesson-full');
  const panel = $('#introPanel'), stage = panel.querySelector('.intro-stage'), go = $('#ntGo'), skip = $('#lessonSkip');
  panel.style.background = (BGS.find(b => b.id === S.bg && !bgLocked(b)) || BGS[0]).css;
  // the player's own level waits: its clock stops (G.introducing), its board stays as it is behind the lesson
  const real = G, L = { kind, n: Math.min(opts.from || 0, list.length - 1), step: 0, hint: false, over: false, saved: false, lostN: 0, wrong: 0 };
  const run = introRun = { real, stage, blockedTaps, introducing: real && real.introducing, ticking: !!(real && real.tStart), timers: [], plays: 0, log: [], lesson: L };
  const later = (ms, fn) => { const id = setTimeout(() => { run.timers = run.timers.filter(x => x !== id); if (introRun === run) fn(); }, ms); run.timers.push(id); };
  const calm = () => { run.timers.forEach(clearTimeout); run.timers = []; };
  const spec = () => list[L.n], ix = id => spec().tiles.findIndex(t => t[0] === id);
  const text = (key, n) => { const v = tx(key, n); return typeof v === 'function' ? v(n) : v; };
  const say = (key, sub) => { L.said = [key, sub]; $('#lessonSay').innerHTML = text(key, clockLeft()); $('#lessonSub').textContent = sub ? text(sub, clockLeft()) : ''; };
  // the steps with the hand (a lesson may have none, or go on alone after them: free)
  const stepping = () => { const st = spec().steps; return !!st && L.step < st.length; };
  const handOff = () => stage.querySelectorAll('.lesson-hand').forEach(h => h.remove());
  const hand = i => {
    handOff(); L.at = i;
    const r = i >= 0 && G.tiles[i] && G.tiles[i].r; if (!r) return;
    const h = document.createElement('div'); h.className = 'lesson-hand'; h.textContent = '👆';
    h.style.cssText = `left:${(r.l + r.w * 0.36).toFixed(1)}px;top:${(r.t + r.h * 0.52).toFixed(1)}px;font-size:${Math.max(34, r.w * 0.62).toFixed(0)}px`;
    $('#board').appendChild(h);
  };
  const offerSkip = () => { if (required && (L.lostN >= LESSON_SKIP_LOST || L.wrong >= LESSON_SKIP_WRONG)) skip.hidden = false; };
  const button = (key, fn) => { L.goKey = key; go.querySelector('b').textContent = tx(key); go.hidden = false; go.onclick = fn; };
  // the free lesson: the next tile of its route that can be taken now
  const hint = () => { L.hint = true; hand(spec().route.map(ix).find(i => G.alive[i] && canTake(i)) ?? -1); };
  const show = () => {
    const s = spec();
    if (stepping()) { const st = s.steps[L.step]; say(st.say, st.sub); hand(ix(st.on)); return; }
    handOff();
    if (L.saved && s.clock) say('ls_ck_stopped', 'ls_twin'); else say(s.say, s.sub);
    if (L.hint) hint(); else later(LESSON_IDLE_MS, hint);
  };
  // The board is sized once per lesson (renderBoard): the sentence card first takes the height of the longest sentence
  // this lesson will say, so a longer one later never lies over the tiles (a compact pile fills the room it gets).
  const roomForWords = () => {
    const s = spec(), card = panel.querySelector('.lesson-coach');
    const all = [...(s.steps || []).map(st => [st.say, st.sub]), [s.say, s.sub], ...(s.clock ? [['ls_ck_stopped', 'ls_twin']] : [])];
    card.style.minHeight = ''; let h = 0;
    for (const [a, b] of all) { say(a, b); h = Math.max(h, card.offsetHeight); }
    card.style.minHeight = h + 'px';
  };
  const begin = (hinted = false) => {
    calm(); L.step = 0; L.hint = hinted; L.over = false; L.saved = false; blockedTaps = 0;
    introLevel(spec(), real); G.film = { maxTw: LESSON_MAX_TW, lesson: true };
    roomForWords(); renderBoard(true); renderTray(); updateProgress(); clearGameMsg();
    $('#lessonTitle').textContent = tx('ls_' + kind + '_title', L.n + 1, list.length);
    go.hidden = true; run.plays++;
    show();
  };
  const end = (skipped = false) => {
    // remembered only once the player has played (or skipped) it
    S.seenSp[kind] = true; if (kind === 'clock') S.seenSp.clockMoves = true;    // (the clock's old note: clockIntro)
    if (kind === 'start') { S.seenIntro = true; S.seenTray = true; }            // (the first lesson replaces the text: showIntro)
    if (first && skipped) logEvt('intro', { step: L.n + 1, skip: 1 });
    save(); message('ack');
    stopIntroFilm(after);
  };
  const finish = () => {
    calm(); handOff(); L.over = true;
    const s = spec();
    say(s.done); Sound.star(2);
    if (s.cheer) FX.confetti();
    if (first) logEvt('intro', { step: L.n + 1 });
    const last = L.n === list.length - 1;
    button(last ? (first ? 'ls_st_go' : required ? 'lessonContinue' : 'gotIt') : 'lessonNext', () => { if (last) end(); else { L.n++; L.lostN = 0; begin(); } });
  };
  L.lost = key => {
    if (introRun !== run || L.over) return;
    calm(); handOff(); L.over = true; L.lostN++;
    say(key); offerSkip();
    button('lessonAgain', () => begin(true));
  };
  // her own tap: in a step only the tile under the hand answers, in a free lesson the game does
  stage.querySelector('#boardWrap').addEventListener('pointerdown', e => {
    if (e.button > 0 || introRun !== run || L.over || !G || !G.film) return;
    const i = pickTile(e.clientX, e.clientY); if (i < 0) return;
    e.preventDefault();
    const s = spec();
    if (!stepping()) {
      if (G.busy) return;
      calm(); handOff(); onTap(i, true); run.log.push([s.tiles[i][0], !G.alive[i]]);
      if (G.tray.length >= SLOTS) { later(LESSON_NEXT_MS, () => L.lost('ls_trayFull')); return; }
      later(LESSON_NEXT_MS, () => {
        if (L.over) return;
        // done: the clock tile and its twin are a pair; without a clock, the board and the slots are empty
        if (!G.clock) { if (!G.alive.some(Boolean) && !G.tray.length) return finish(); return show(); }
        const ck = G.clock.i;
        if (!G.alive[ck] && !G.tray.includes(ck)) return finish();
        L.saved = !G.alive[ck]; show();
      });
      return;
    }
    const st = s.steps[L.step];
    if (i !== ix(st.on)) {
      L.wrong++; offerSkip(); Sound.blocked();
      replay(G.tiles[i].el, 'shake'); const h = stage.querySelector('.lesson-hand'); if (h) replay(h, 'nudge');
      return;
    }
    calm(); handOff();
    if (st.look) { replay(G.tiles[i].el, 'ls-ok'); Sound.land(0); }
    else { onTap(i, true); run.log.push([st.on, !G.alive[i]]); }
    L.step++;
    later(st.look ? 380 : LESSON_NEXT_MS, () => stepping() || s.free ? show() : finish());
  });
  if (!required) $('#lessonClose').onclick = () => stopIntroFilm(after);
  skip.onclick = () => end(true);
  // the first lesson: the language switches right here, the lesson stays where it is
  if (first) $('#lessonLang').onclick = () => {
    S.lang = isEn() ? 'nl' : 'en'; save(); applyLang();
    $('#lessonLang').textContent = tx('introLang'); skip.textContent = tx('lessonSkip');
    $('#lessonTitle').textContent = tx('ls_' + kind + '_title', L.n + 1, list.length);
    if (L.said) { const said = L.said, at = stage.querySelector('.lesson-hand') ? L.at : -1; roomForWords(); renderBoard(true); say(...said); if (at >= 0) hand(at); }   // (the other language may need more room)
    if (!go.hidden) go.querySelector('b').textContent = tx(L.goKey);
  };
  let message = () => { };
  try {
    if (real) { syncClock(); real.tStart = 0; real.introducing = true; }
    clearGameMsg();                  // (a text of the level waiting to be shown does not come up in the lesson)
    filmRoot = stage;
    begin();
    if (first) later(400, clearGameMsg);   // (the level's own greeting, "Level 1", comes 150 ms after it starts: not in the lesson)
    message = recordHelpMessage(kind, why);
  } catch (e) { logErr(e, 'lesson'); introFailed.add(kind); stopIntroFilm(after); }   // a lesson that fails to start gives the level back
}
