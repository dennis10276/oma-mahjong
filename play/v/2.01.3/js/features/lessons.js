// uses: layouts, lang, core/*, board, specials, features/intro
/* Omajong — played lessons (from 2.01): the first time a player meets the alarm clock she plays three tiny levels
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
     done:  the sentence when the lesson is finished (the clock tile and its twin are a pair).
   A lesson that is lost (the alarm goes off, 4 slots full) starts again, without counting anything. */
'use strict';

const LESSON_NEXT_MS = 560;      // the hand moves on when the tile has landed (board.js FLY_MS)
const LESSON_IDLE_MS = 4000;     // a free lesson: the hand comes when she waits this long
const LESSON_MAX_TW = 92;        // the lesson's tiles: big, whatever the level behind it
const LESSON_SKIP_LOST = 2;      // "skip the lesson" shows after this many lost tries or LESSON_SKIP_WRONG wrong taps
const LESSON_SKIP_WRONG = 8;
const LESSONS = {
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
    // 3: two tiles on the clock, and she plays alone. A block of five with two tiles across its joins (each lies on a
    // quarter of the clock tile: its left half stays in view), their twins and the clock's twin in a column beside it.
    tiles: [['u', 8, 0, 0, 0], ['u2', 8, 2, 0, 0], ['ck', 12, 0, 2, 0], ['v', 27, 2, 2, 0], ['w', 27, 0, 4, 0],
      ['p1', 20, 6, 0, 0], ['p2', 31, 6, 2, 0], ['k2', 12, 6, 4, 0], ['t1', 20, 1, 1, 1], ['t2', 31, 1, 3, 1]],
    clock: ['ck', 7],
    free: true, route: ['t1', 'p1', 't2', 'p2', 'ck', 'k2'],
    say: 'ls_ck_alone', sub: 'ls_left',
    done: 'ls_ck_done3',
  }],
};

// a lesson was lost (board.js checkClock): it starts again
function lessonLost(key) { if (introRun && introRun.lesson) introRun.lesson.lost(key); }

/* required: the first meeting (no way out but playing, or "skip" after a few failures). after: what comes next.
   why: for the dashboard (intro, manual). from: the lesson to start with (0 = the first). */
function playLesson(kind, opts = {}) {
  stopIntroFilm();
  if (G && G.flights) { setTimeout(() => playLesson(kind, opts), 40); return; }   // a tile in the air lands first
  const list = LESSONS[kind], required = !!opts.required, after = opts.after || null, why = opts.why || (required ? 'intro' : 'manual');
  openModal(`<div id="introPanel" class="lesson" data-kind="${kind}">
    <div class="lesson-top"><h2 id="lessonTitle"></h2>${required ? '' : '<button class="icon-btn" id="lessonClose" aria-label="✕">✕</button>'}</div>
    <div class="intro-stage lesson-stage"><div class="title-wrap intro-bar"><div id="gameMsg"></div></div><div id="tray">${'<div class="slot"></div>'.repeat(SLOTS)}</div><div id="boardWrap"><div id="board"></div></div>
      <div hidden><div id="progressBar"></div><div id="toast"></div></div></div>
    <div class="lesson-coach"><div class="ico">🌻</div><div class="txt"><p id="lessonSay"></p><small id="lessonSub"></small></div></div>
    <button class="big-btn play" id="ntGo" hidden><span class="bb-text"><b></b></span></button>
    <button class="link-btn" id="lessonSkip" hidden>${tx('lessonSkip')}</button></div>`, false, null, 'intro-help lesson-full');
  const panel = $('#introPanel'), stage = panel.querySelector('.intro-stage'), go = $('#ntGo'), skip = $('#lessonSkip');
  panel.style.background = (BGS.find(b => b.id === S.bg && !bgLocked(b)) || BGS[0]).css;
  // the player's own level waits: its clock stops (G.introducing), its board stays as it is behind the lesson
  const real = G, L = { kind, n: Math.min(opts.from || 0, list.length - 1), step: 0, hint: false, over: false, saved: false, lostN: 0, wrong: 0 };
  const run = introRun = { real, stage, blockedTaps, introducing: real && real.introducing, ticking: !!(real && real.tStart), timers: [], plays: 0, log: [], lesson: L };
  const later = (ms, fn) => { const id = setTimeout(() => { run.timers = run.timers.filter(x => x !== id); if (introRun === run) fn(); }, ms); run.timers.push(id); };
  const calm = () => { run.timers.forEach(clearTimeout); run.timers = []; };
  const spec = () => list[L.n], ix = id => spec().tiles.findIndex(t => t[0] === id);
  const text = (key, n) => { const v = tx(key, n); return typeof v === 'function' ? v(n) : v; };
  const say = (key, sub) => { $('#lessonSay').innerHTML = text(key, clockLeft()); $('#lessonSub').textContent = sub ? text(sub, clockLeft()) : ''; };
  const handOff = () => stage.querySelectorAll('.lesson-hand').forEach(h => h.remove());
  const hand = i => {
    handOff(); L.at = i;
    const r = i >= 0 && G.tiles[i] && G.tiles[i].r; if (!r) return;
    const h = document.createElement('div'); h.className = 'lesson-hand'; h.textContent = '👆';
    h.style.cssText = `left:${(r.l + r.w * 0.36).toFixed(1)}px;top:${(r.t + r.h * 0.52).toFixed(1)}px;font-size:${Math.max(34, r.w * 0.62).toFixed(0)}px`;
    $('#board').appendChild(h);
  };
  const offerSkip = () => { if (required && (L.lostN >= LESSON_SKIP_LOST || L.wrong >= LESSON_SKIP_WRONG)) skip.hidden = false; };
  const button = (label, fn) => { go.querySelector('b').textContent = label; go.hidden = false; go.onclick = fn; };
  // the free lesson: the next tile of its route that can be taken now
  const hint = () => { L.hint = true; hand(spec().route.map(ix).find(i => G.alive[i] && canTake(i)) ?? -1); };
  const show = () => {
    const s = spec();
    if (!s.free) { const st = s.steps[L.step]; say(st.say, st.sub); hand(ix(st.on)); return; }
    handOff();
    if (L.saved) say('ls_ck_stopped', 'ls_twin'); else say(s.say, s.sub);
    if (L.hint) hint(); else later(LESSON_IDLE_MS, hint);
  };
  const begin = (hinted = false) => {
    calm(); L.step = 0; L.hint = hinted; L.over = false; L.saved = false; blockedTaps = 0;
    introLevel(spec(), real); G.film = { maxTw: LESSON_MAX_TW, lesson: true };
    renderBoard(true); renderTray(); updateProgress(); clearGameMsg();
    $('#lessonTitle').textContent = tx('ls_' + kind + '_title', L.n + 1, list.length);
    go.hidden = true; run.plays++;
    show();
  };
  const end = () => {
    // remembered only once the player has played (or skipped) it
    S.seenSp[kind] = true; if (kind === 'clock') S.seenSp.clockMoves = true;    // (the clock's old note: clockIntro)
    save(); message('ack');
    stopIntroFilm(after);
  };
  const finish = () => {
    calm(); handOff(); L.over = true;
    say(spec().done); Sound.star(2);
    const last = L.n === list.length - 1;
    button(tx(last ? (required ? 'lessonContinue' : 'gotIt') : 'lessonNext'), () => { if (last) end(); else { L.n++; L.lostN = 0; begin(); } });
  };
  L.lost = key => {
    if (introRun !== run || L.over) return;
    calm(); handOff(); L.over = true; L.lostN++;
    say(key); offerSkip();
    button(tx('lessonAgain'), () => begin(true));
  };
  // her own tap: in a step only the tile under the hand answers, in a free lesson the game does
  stage.querySelector('#boardWrap').addEventListener('pointerdown', e => {
    if (e.button > 0 || introRun !== run || L.over || !G || !G.film) return;
    const i = pickTile(e.clientX, e.clientY); if (i < 0) return;
    e.preventDefault();
    const s = spec();
    if (s.free) {
      if (G.busy) return;
      calm(); handOff(); onTap(i, true); run.log.push([s.tiles[i][0], !G.alive[i]]);
      if (G.tray.length >= SLOTS) { later(LESSON_NEXT_MS, () => L.lost('ls_trayFull')); return; }
      later(LESSON_NEXT_MS, () => {
        if (L.over) return;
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
    later(st.look ? 380 : LESSON_NEXT_MS, () => L.step < s.steps.length ? show() : finish());
  });
  if (!required) $('#lessonClose').onclick = () => stopIntroFilm(after);
  skip.onclick = end;
  let message = () => { };
  try {
    if (real) { syncClock(); real.tStart = 0; real.introducing = true; }
    clearGameMsg();                  // (a text of the level waiting to be shown does not come up in the lesson)
    filmRoot = stage;
    begin();
    message = recordHelpMessage(kind, why);
  } catch (e) { logErr(e, 'lesson'); introFailed.add(kind); stopIntroFilm(after); }   // a lesson that fails to start gives the level back
}
