// uses: core/*, rules, lang, board (clockOn, clockLeft, onClock, clockBadge, free, canTake, restart, retryFlower), specials (frozen, lockedT), screens (openModal), loss (lossLine, lossExtras, lossBindExtras)
/* Oma's Mahjong — clock/clock: help with the alarm clock on the level itself (from 2.01).

   A player who quit at the clock (the owner's test family, levels 80 and 82) never saw where to begin. So:
   - the start card: on her first clock levels a sheet at the edge of the screen says where the clock lies and what
     lies on it, with a hand on the clock tile. The same sheet opens when she taps a clock tile she cannot take yet;
   - the ring message says what still lay on the clock, and "Laat zien waar ik begin" starts the level again with a
     hand that walks the level's own stored solution up to the clock tile. Only when she asks: never by itself;
   - the calm clock: S.calm gives every clock RULES.clockHelp.calmExtra moves more. Offered after the third ring on
     one level, also in Settings. It costs the third star, like a helper (win.js starsFor), so PERFECT needs the
     ordinary clock. After a few levels won at the first try the game asks once whether she wants it back.
   - all of this is for the first clock levels (81-85). From 86 the clock is bare; only a grandma or grandpa gets the
     help back on a level, after the clock rang there three times in a row (clockAid).
   Nothing here runs in a played lesson or film (G.film). */
'use strict';

// ---------- a pointing hand on a tile of the level (the hand of the played lessons) ----------
function boardHandOff() { if (G) G.handAt = -1; document.querySelectorAll('#board .board-hand').forEach(h => h.remove()); }
function boardHand(i) {
  boardHandOff();
  const r = G && G.tiles[i] && G.alive[i] && G.tiles[i].r; if (!r) return;
  G.handAt = i;
  const h = document.createElement('div'); h.className = 'lesson-hand board-hand'; h.textContent = '👆';
  h.style.cssText = `left:${(r.l + r.w * 0.36).toFixed(1)}px;top:${(r.t + r.h * 0.52).toFixed(1)}px;font-size:${Math.max(34, r.w * 0.62).toFixed(0)}px`;
  $('#board').appendChild(h);
}
// the pile was drawn again (the phone was turned): the hand goes back on its tile (board.js renderBoard)
function boardHandSync() { if (G && !G.film && G.handAt >= 0) boardHand(G.handAt); }

// ---------- who gets the help ----------
// Only grandmas and grandpas (the oma/opa mark, or grandma's own phone): the start card with the hand, the sheet on a
// tap, the orange rims and the word after the number. Everyone else on the steep route sees the bare clock with its
// number (owner, 2026-12-18: "I dont want to see this as a good player", "Dont show it to anyone on steep route. Only
// grandma or grandpa's"). The played lessons keep it all: they teach.
const clockHelpOn = () => !!(G && G.film) || gpOf(S) !== '' || isGrandma(S.pid, S.name);
// the first clock levels of the steep route (81-85): the clock is new, the help is there as it was
const clockHelpLast = () => RULES.hard.clockFrom + RULES.clockHelp.cards;
const clockEarly = () => !!(G && (G.film || (G.o.mode === 'level' && !G.o.sun && G.level <= clockHelpLast())));
/* after the first clock levels (owner, 2026-12-18: "make sure that normal players dont get any help after 85"; grandmas
   "Only get it back once they lose a clock level to the clock 3 times in a row"): from level 86 the clock is bare for
   everyone. No word, no rims, no card, no sheet on a tap, no "Laat zien waar ik begin", no calm clock, no "5 zetten"
   warning; the ring message only says after how many moves it rang. A grandma or grandpa gets all of it back on a level
   once the clock rang there RULES.clockHelp.backAfter times in a row (a full tray breaks the row), until she wins it. */
const clockBack = () => !!(G && S.ckRing && S.ckRing.k === G.key && S.ckRing.h);
const clockAid = () => clockEarly() || (clockHelpOn() && clockBack());
// the rims, the card, the sheet on a tap: grandmas and grandpas, on 81-85 or once it came back
const clockHelpNow = () => clockHelpOn() && clockAid();
// the word after the number ("8 zetten"): for them; for everyone else only while the clock is new, until she is past the
// first RULES.clockHelp.cards clock levels of the steep route (owner, 2026-12-18: "keep that for the first 5 clock levels then skip")
const clockWordOn = () => clockHelpNow() || S.level <= clockHelpLast();

// ---------- what the clock needs now ----------
// 'on' tiles lie on it · 'side' nothing on it, but both its sides are shut · 'ice' / 'lock' · 'free' it can be taken
function clockState() {
  const i = G.clock.i;
  return onClock().length ? 'on' : !free(i) ? 'side' : frozen(i) ? 'ice' : lockedT(i) ? 'lock' : 'free';
}
const clockLine = () => { const st = clockState(); return `${tx('clk_' + st, onClock().length)} ${tx(st === 'free' ? 'clk_within' : 'clk_have', clockLeft())}`; };

// ---------- the sheet: a pop-up at the edge of the screen, the pile stays in view ----------
// (at the bottom; at the top when it would lie over the tile it talks about)
function openSheet(html, closable, onClose, cls, keep = -1) {
  openModal(html, closable, onClose, 'sheet ' + cls);
  return sheetPlace(keep);
}
// at the bottom, or at the top when it would cover tile `keep` there. false: it covers the tile either way
function sheetPlace(keep) {
  const box = $('#modalBox'), el = keep >= 0 && G.tiles[keep] && G.tiles[keep].el;
  if (!el) return true;
  box.classList.remove('top');
  box.style.animation = 'none';                    // (measured where it comes to rest, not where it slides in from)
  // where the tile comes to rest (while the board is still being dealt its own rectangle is on the way there)
  const r = G.tiles[keep].r, br = $('#board').getBoundingClientRect(), now = el.getBoundingClientRect();
  const t = r ? { top: br.top + r.t, bottom: br.top + r.t + r.h } : now;
  let ok = t.bottom <= box.getBoundingClientRect().top + 6;
  if (!ok) { box.classList.add('top'); ok = t.top >= box.getBoundingClientRect().bottom - 6; }
  box.style.animation = '';
  return ok;
}

// ---------- the start card ----------
function clockStartCard(after = null) {
  if (!clockOn() || G.film || !clockHelpNow() || G.mv > 0 || G.ckCard || (S.ckCards || 0) >= RULES.clockHelp.cards || S.ckCardKey === G.key) return false;
  G.ckCard = true;
  clockCard(true, after);
  return true;
}
function clockCard(start, after = null) {
  if (!clockOn() || G.film) return;
  const canCalm = !start && calmOpen() && clockAid(), calmNow = !!G.clock.calm;
  let done = false;
  const close = () => { if (done) return; done = true; $('#modal').removeEventListener('pointerdown', outside); boardHandOff(); };
  const outside = e => { if (!start && e.target.id === 'modal') { e.preventDefault(); closeModal(); } };   // (a tap beside it: play on)
  // "show me where to start", before a single lost try (owner, 2026-12-17: what worked for the player this was made for
  // was someone showing it on her own board; it did not carry over to the next board, so every board can show it)
  const route = G.mv === 0 && !G.guide && clockRoute();
  const fits = openSheet(`<h2>⏰ ${tx('clk_cardTitle')}</h2><p>${clockLine()}</p>
    <button class="big-btn play" id="ckGo"><span class="bb-text"><b>${tx(start ? 'clk_cardGo' : 'clk_cardOk')}</b></span></button>
    ${route ? `<button class="btn2 ck-show" id="ckShow">👆 ${tx('clk_show')}</button>` : ''}
    ${canCalm ? `<button class="link-btn" id="ckCalm">${tx(S.calm ? 'calmOff' : 'calmOn', RULES.clockHelp.calmExtra)}</button>` : ''}`,
    !start, close, 'clock-sheet', G.clock.i);
  if (!fits && route) { $('#ckShow').remove(); sheetPlace(G.clock.i); }   // (no room for the second button beside the clock tile on this screen: the sheet stays small)
  boardHand(G.clock.i);
  $('#modal').addEventListener('pointerdown', outside);
  recordHelpMessage('clockCard', start ? 'start' : 'tap');
  const go = guide => {
    closeModal(); close();
    if (start) { S.ckCards = (S.ckCards || 0) + 1; S.ckCardKey = G.key; save(); }
    if (after) after();
    if (guide) clockGuide();
  };
  $('#ckGo').onclick = () => go(false);
  if ($('#ckShow')) $('#ckShow').onclick = () => go(true);
  if (canCalm) $('#ckCalm').onclick = () => { closeModal(); close(); setCalm(!S.calm, 'card'); toast(tx(S.calm ? 'calmIsOn' : calmNow ? 'calmIsOffNext' : 'calmIsOff', RULES.clockHelp.calmExtra), 3200); };
}
// a tap on a clock tile that cannot be taken yet (board.js tapTile)
function clockTapped() { if (clockOn() && !G.film && clockHelpNow() && modalFree()) setTimeout(() => { if (clockOn() && modalFree() && !G.done) clockCard(false); }, 350); }

// ---------- the clock rang ----------
// counted per level: the third ring on one level offers the calm clock (board.js checkClock, with the lost try).
// r: rings in a row (a full tray sets it back, clockStuck); h: from level 86 the help came back on this level (clockAid)
function clockRang() {
  const was = S.ckRing && S.ckRing.k === G.key ? S.ckRing : { n: 0, r: 0 };
  S.ckRing = { k: G.key, n: was.n + 1, r: (was.r || 0) + 1 };
  if (was.h || S.ckRing.r >= RULES.clockHelp.backAfter) S.ckRing.h = 1;
  save();
}
// a full tray on a clock level breaks the row of rings (board.js gameOver)
function clockStuck() { if (G && G.clock && !G.film && S.ckRing && S.ckRing.k === G.key && S.ckRing.r) { S.ckRing.r = 0; save(); } }
function clockRing(grit) {
  // 81-85: the third ring on the level; later: the ring that brought a grandma's help back
  const ring = S.ckRing && S.ckRing.k === G.key ? S.ckRing : null;
  const offer = clockAid() && !S.calm && !G.clock.calm && ring && (clockEarly() ? ring.n === RULES.clockHelp.calmAfter : ring.r === RULES.clockHelp.backAfter);
  if (offer) calmOffer(grit); else ringSheet(grit);
}
// the level's stored solution up to the clock tile, and on until the tray is nearly empty again (she is not left with 3 waiting)
function clockRoute() {
  const sol = G.o.spec && G.o.spec.made && G.o.spec.made.solution, at = sol ? sol.indexOf(G.clock.i) : -1;
  if (at < 0) return null;
  const tray = [];
  let end = at;
  for (let k = 0; k < sol.length && k <= at + 8; k++) {
    const f = faceOf(sol[k]), q = tray.indexOf(f);
    if (q >= 0) tray.splice(q, 1); else tray.push(f);
    if (k >= at) { end = k; if (tray.length <= 1) break; }
  }
  return sol.slice(0, end + 1);
}
function ringSheet(grit) {
  // (not logged as a help message: since 1.62 the dashboard counts only real explanations; the lost try's end event has ck and on)
  const aid = clockAid(), st = clockState(), route = aid && clockRoute();
  // (no help from level 86, clockAid: only after how many moves it rang)
  // (2.02: how far she came, and from the 3rd / 5th loss the ways out and the helper: features/loss/loss.js)
  openSheet(`<h2>⏰ ${tx('clockTitle')}</h2><p>${aid ? tx('clk_rang_' + st, onClock().length) : tx('clockText', G.clock.n)}</p>
    ${lossLine()}
    ${retryFlower(grit)}
    <button class="big-btn play" id="sRetry"><span class="bb-text"><b>${tx('tryAgain')}</b></span></button>
    ${route ? `<button class="btn2 ck-show" id="sShow">👆 ${tx('clk_show')}</button>` : ''}
    ${lossExtras()}
    <button class="link-btn" id="sMenu">${tx('menu')}</button>`, false, null, 'clock-help');
  $('#sRetry').onclick = () => { closeModal(); restart(); };
  if (route) $('#sShow').onclick = () => { closeModal(); restart(); clockGuide(); };
  $('#sMenu').onclick = () => { closeModal(); clearCur(); G.done = true; show('home'); };
  lossBindExtras();
}

// ---------- "Laat zien waar ik begin": the hand walks the stored solution up to the clock tile ----------
function clockGuide() {
  const route = clockOn() && !G.film && clockRoute(); if (!route) return;
  G.guide = { path: route, k: 0 };
  logLvl('guide', { n: route.length });
  guideShow();
}
function guideShow() {
  const g = G && G.guide; if (!g) return;
  while (g.k < g.path.length && !G.alive[g.path[g.k]]) g.k++;      // (she took it, or took tiles ahead)
  const i = g.path[g.k];
  // the way is hers again when the route is done, or its next tile cannot be taken any more
  if (i === undefined || !canTake(i) || G.done) { G.guide = null; boardHandOff(); return; }
  boardHand(i);
}
// a tile left the pile (board.js takeOff)
function guideStep() { if (G && G.guide) setTimeout(guideShow, 0); }

// ---------- the calm clock ----------
// who can switch it: everyone who has met the clock on the steep route
const calmOpen = () => !!(S.seenSp && S.seenSp.clock) && S.level >= RULES.hard.clockFrom;
// the Settings row: only where it can still do something (from level 86 the calm clock is for grandmas and grandpas, clockAid)
const calmRowOn = () => !!(S.calm || S.calmSeen) && (S.level <= clockHelpLast() || gpOf(S) !== '' || isGrandma(S.pid, S.name));
// a new try: the calm clock gives its extra moves (board.js begin; a resumed level keeps what it had)
function calmApply() { if (G.clock && S.calm && !G.film && G.mode !== 'chal' && !G.clock.calm && clockAid()) { G.clock.n += RULES.clockHelp.calmExtra; G.clock.calm = 1; } }
function setCalm(on, why) {
  S.calm = !!on; S.calmWins = 0; S.calmSeen = true; save();   // (calmSeen: Settings shows the switch from now on)
  logEvt('calm', { on: S.calm ? 1 : 0, why, lv: G && !G.film && curScreen === 'game' ? G.level : undefined });
  // switched on while she plays: this try gets the extra moves at once (off: from her next try, the star is gone anyway)
  if (S.calm && curScreen === 'game' && G && !G.film && !G.done && clockOn()) { calmApply(); clockBadge(); saveCur(); }
}
function calmOffer(grit) {
  const x = RULES.clockHelp;
  openModal(`<h2>⏰ ${tx('calmTitle')}</h2>
    <p>${tx('calmText', x.calmAfter, x.calmExtra)}</p>
    <p class="note">${tx('calmNote1')} ${perfectSticker()} ${tx('calmNote2')}</p>
    <button class="big-btn play" id="calmYes"><span class="bb-text"><b>🌤️ ${tx('calmYes')}</b></span></button>
    <button class="link-btn" id="calmNo">${tx('calmNo')}</button>`, false, null, 'snug calm-offer');
  S.calmSeen = true; save();
  recordHelpMessage('calm', 'offer');
  $('#calmYes').onclick = () => { closeModal(); setCalm(true, 'offer'); restart(); };
  $('#calmNo').onclick = () => { closeModal(); ringSheet(grit); };
}
// a level with a clock is won (win.js): the rings are forgotten; first-try wins with the calm clock are counted
function clockWon() {
  if (!G.clock || G.film) return;
  if (S.ckRing && S.ckRing.k === G.key) delete S.ckRing;
  if (G.clock.calm && S.calm) S.calmWins = G.attempt === 1 ? (S.calmWins || 0) + 1 : 0;
}
// before a clock level: after some levels won at the first try, ask once whether the ordinary clock may come back
function calmNudge(after = null) {
  const need = S.calmAsk || RULES.clockHelp.calmBack;
  if (!clockOn() || G.film || G.mv > 0 || !S.calm || !G.clock.calm || (S.calmWins || 0) < need) return false;
  openModal(`<h2>🌤️ ${tx('calmBackTitle')}</h2>
    <p>${tx('calmBackText', S.calmWins)} ${perfectSticker()}</p>
    <button class="big-btn play" id="calmBackYes"><span class="bb-text"><b>⏰ ${tx('calmBackYes')}</b></span></button>
    <button class="link-btn" id="calmBackNo">${tx('calmBackNo')}</button>`, false, null, 'snug calm-offer');
  recordHelpMessage('calm', 'back');
  $('#calmBackYes').onclick = () => {
    closeModal(); S.calmAsk = 0; setCalm(false, 'nudge');
    G.clock.n -= RULES.clockHelp.calmExtra; delete G.clock.calm; clockBadge(); saveCur();   // (no move made yet: this level is the ordinary clock again)
    if (after) after();
  };
  $('#calmBackNo').onclick = () => { closeModal(); S.calmAsk = need * 2; S.calmWins = 0; save(); if (after) after(); };
  return true;
}
