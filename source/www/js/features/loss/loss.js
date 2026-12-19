// uses: core/*, rules, lang, board (G, restart, clearedTiles, startSun, startDaily, startLevel, askHelper, updateTools, retryFlower), grandma (sunLevel, careMode, topLevel), shop/catalog (SHOP_RULES)
/* Oma's Mahjong — loss/loss: a lost try gives something back (2.02, part B).

   In the recordings most tries ended with a full tray and almost half of all visits ended on a loss, while the pop-up
   said the same thing every time. Now:
   - your best try on a level (S.best[key], 0..1): a mark on the progress bar from 20%, "Verder dan ooit!" when you pass it,
     and the pop-up says how far you came (also under 60%) and what your best was;
   - kind titles that rotate, a short pop-up from the second loss in a row on a level (one tap retries);
   - from the 3rd loss in a row on a steep level two quiet ways out: a sunny level or today's daily puzzle, and on their win
     screen "Terug naar level N" (S.exit);
   - at the 5th loss once per level, only on the sunny route and in grandma mode: the helper she already has, ready to use
     (nothing spent until she uses it), or one as a present when she has none (S.lossGift);
   - never a price, a shop link or an ad on a loss pop-up: after a loss the game only gives.
   Petals (one per lost try at 60% or more, at most 3 a day) are counted in rewards/grit.js. Nothing here runs in a film or
   a played lesson (G.film). */
'use strict';

const LOSS_RULES = Object.freeze({
  markFrom: 0.20,      // the best-try mark on the progress bar from this best share
  labelMs: 3000,       // the word "beste" under the mark at the start of a try
  shortFrom: 2,        // from this loss in a row on a level: the short pop-up
  exitFrom: 3,         // from this loss in a row on a steep level: a sunny level or the daily puzzle
  helpAt: 5,           // at this loss in a row (sunny route, grandma mode): the helper she has, or one as a present (once per level)
  lowPct: 0.5,         // under this share the titles are "Volgende keer" rather than "Bijna!"
  nameEvery: 4,        // about one praise in this many carries the player's name
  nameAfter: 3,        // ... never in the first levels
  winSteps: 5,         // the win sound rises one step per first-try win in a row, up to this many
  pctFrom: 10,         // under this share cleared the pop-up leaves the number out (the owner 2026-12-19: "0% weg." reads harsh)
});

Object.assign(TEXT, {
  lossTitlesHi: [['Bijna!', 'Net niet', 'Dat scheelde weinig'], ['So close!', 'Just missed', 'That was close']],
  lossTitlesLo: [['Volgende keer', 'Goed geprobeerd', 'Nog een keer?'], ['Next time', 'Good try', 'One more go?']],
  lossRecord: ['Nieuw record!', 'New record!'],
  lossFull: ['Alle 4 vakjes zaten vol.', 'All 4 slots were full.'],
  lossBlockedIce: ['Geen steen meer te pakken: alles zat in het ijs 🧊.', 'No tile left to take: all were frozen 🧊.'],
  lossBlockedLock: ['Geen steen meer te pakken: alles zat op slot 🔒.', 'No tile left to take: all were locked 🔒.'],
  lossBlocked: ['Geen steen meer te pakken: alles zat in het ijs 🧊 of op slot 🔒.', 'No tile left to take: all were frozen 🧊 or locked 🔒.'],
  lossPct: [n => `<b>${n}%</b> weg.`, n => `<b>${n}%</b> cleared.`],
  lossBest: [n => `Je beste poging: ${n}%.`, n => `Your best try: ${n}%.`],
  lossNewBest: [n => `<b>${n}%</b> weg. Verder dan ooit.`, n => `<b>${n}%</b> cleared. Further than ever.`],
  bestLbl: ['beste', 'best'],
  bestPassed: ['Verder dan ooit!', 'Further than ever!'],
  lossSun: ['🌻 Eerst een zonnige', '🌻 A sunny one first'],   // (the sunflower of the home screen's route button)
  lossSunSub: ['Rustig, zonder wekker. Telt mee voor de week.', 'Calm, no alarm clock. Counts for the week.'],
  lossDaily: ['📅 Dagpuzzel van vandaag', '📅 Today\'s daily puzzle'],
  lossBack: [n => `Terug naar level ${n}`, n => `Back to level ${n}`],
  lossOwn: [(n, name) => `Je hebt nog <b>${n}× ${name}</b> liggen. Zal ik hem klaarzetten?`, (n, name) => `You still have <b>${n}× ${name}</b>. Shall I get it ready?`],
  lossUse: [name => `Ja, met ${name}`, name => `Yes, with ${name}`],
  lossGift: [name => `🎁 Een cadeautje: <b>1× ${name}</b>`, name => `🎁 A present: <b>1× ${name}</b>`],
  lossStars: ['Met hulp haal je 2 sterren.', 'With help you get 2 stars.'],
  lossUndoReady: ['↩️ Klaar! Tik op Terug zodra je een steen terug wilt leggen.', '↩️ Ready! Tap Back when you want to put a tile back.'],
  winsRow: [n => `✨ ${n} op rij`, n => `✨ ${n} in a row`],
  winBestTime: ['persoonlijk record', 'personal best'],
  winHeartQ: [name => `Stuur ${name} een hartje?`, name => `Send ${name} a heart?`],
  luckyCalm: ['🍀 Geluksmoment! Pak de glinsterende steen', '🍀 Lucky moment! Take the sparkling tile'],
});

// ---------- your best try on this level ----------
const bestOf = key => (S.best && S.best[key]) || 0;
const pctOf = x => Math.round(x * 100);
/* a try starts (board.js begin): the best before this try (G.bp, whole percent, also in the end event), the mark on the bar,
   the chip for wins in a row */
function lossBegin() {
  if (!G || G.film) return;
  const best = bestOf(G.key);
  G.bp = pctOf(best);
  G.bpShare = best;
  G.bpPassed = clearedTiles() / G.tiles.length > best;   // (a resumed try that is already past it)
  exitFresh();
  bestMark(best >= LOSS_RULES.markFrom ? best : 0);
  winsChip();
}
function bestMark(best) {
  document.querySelectorAll('.best-mark').forEach(e => e.remove());
  const bar = $('#game .progress'); if (!best || !bar) return;
  const m = document.createElement('div');
  m.className = 'best-mark fresh';
  m.style.left = (best * 100).toFixed(1) + '%';
  m.style.top = (bar.offsetTop - 3) + 'px';
  m.innerHTML = `<i></i><span>${tx('bestLbl')}</span>`;
  bar.parentNode.appendChild(m);
  setTimeout(() => m.classList.remove('fresh'), LOSS_RULES.labelMs);
}
// the bar moved (board.js updateProgress): passing the best once per try
function lossProgress() {
  if (!G || G.film || G.bpPassed || !(G.bpShare >= LOSS_RULES.markFrom) || G.done) return;
  if (clearedTiles() / G.tiles.length <= G.bpShare) return;
  G.bpPassed = true;
  setTimeout(() => praise(tx('bestPassed')), 400);   // (after the pair's own praise)
  const m = $('.best-mark'); if (m) { m.classList.add('passed'); replay(m, 'pop'); }
  const bar = $('#progressBar'); if (bar) { replay(bar, 'shine'); const r = bar.getBoundingClientRect(); FX.burst(r.right, r.top + r.height / 2, 14, true); }
}
/* a try is lost or restarted (board.js noteFail, after the fail is counted): store the best, keep what the pop-up needs */
function lossNote(grit) {
  if (!G || G.film) return null;
  if (!S.best) S.best = {};
  const share = Math.max(0, Math.min(1, clearedTiles() / G.tiles.length)), prev = bestOf(G.key);
  const record = share > prev && pctOf(share) > pctOf(prev);
  if (share > prev) S.best[G.key] = Math.round(share * 1000) / 1000;
  if (record) logEvt('best', { p: pctOf(share) });
  G.loss = { pct: pctOf(share), prev: pctOf(prev), record: record && prev > 0, n: S.fails[G.key] || 1, petal: !!(grit && grit.added) };
  return G.loss;
}
// won (win.js): the level starts clean next time
function lossWon() {
  if (!G || G.film) return;
  if (S.best) delete S.best[G.key];
  if (S.exit && S.exit.k === G.key) delete S.exit;
}

// ---------- the pop-up after a full tray (board.js gameOver) ----------
let lossTitleWas = '';
function lossTitle(l) {
  if (l.record) return tx('lossRecord');
  const list = tx(l.pct / 100 < LOSS_RULES.lowPct ? 'lossTitlesLo' : 'lossTitlesHi').filter(x => x !== lossTitleWas);
  return (lossTitleWas = list[Math.floor(Math.random() * list.length)]);
}
// "67% weg. Je beste poging: 74%." or "74% weg. Verder dan ooit."
function lossLine(l = G.loss) {
  if (!l) return '';
  if (l.pct < LOSS_RULES.pctFrom) return l.prev >= LOSS_RULES.pctFrom ? `<p class="loss-pct">${tx('lossBest', l.prev)}</p>` : '';
  return `<p class="loss-pct">${l.record ? tx('lossNewBest', l.pct) : tx('lossPct', l.pct) + (l.prev > 0 ? ' ' + tx('lossBest', l.prev) : '')}</p>`;
}
function lossPopup(grit) {
  const l = G.loss || lossNote(grit), short = l.n >= LOSS_RULES.shortFrom;
  const flower = short ? (grit && grit.added ? retryFlower(grit) : '') : retryFlower(grit);
  const help = lossHelp();
  openModal(`<h2>${lossTitle(l)}</h2>
    ${short && !G.blocked ? '' : `<p class="loss-why">${tx(G.blocked ? { both: 'lossBlocked', ice: 'lossBlockedIce', lock: 'lossBlockedLock' }[G.blocked] : 'lossFull')}</p>`}
    ${lossLine(l)}
    ${flower}${help ? help.html : ''}
    <button class="big-btn play" id="sRetry"><span class="bb-text"><b>${tx('tryAgain')}</b></span></button>
    ${help && help.own ? help.btn : ''}
    ${lossExitsHTML()}
    <button class="link-btn" id="sMenu">${tx('menu')}</button>`, false, null, 'loss-pop');
  $('#sRetry').onclick = () => { closeModal(); restart(); if (help && !help.own) helperPulse(help.kind); };
  $('#sMenu').onclick = () => { closeModal(); clearCur(); G.done = true; show('home'); };
  lossBind(help);
}
// the clock ring sheet (features/clock/clock.js ringSheet) gets the same extras below its own buttons
function lossExtras() {
  const help = lossHelp();
  G.lossExtra = help;
  return `${help ? help.html + (help.own ? help.btn : '') : ''}${lossExitsHTML()}`;
}
function lossBindExtras() {
  const help = G && G.lossExtra;
  if (help && !help.own) { const r = $('#sRetry'), was = r && r.onclick; if (r) r.onclick = () => { was && was(); helperPulse(help.kind); }; }
  lossBind(help);
}
function lossBind(help) {
  if ($('#lxSun')) $('#lxSun').onclick = () => lossExit('sun');
  if ($('#lxDaily')) $('#lxDaily').onclick = () => lossExit('daily');
  if (help && help.own && $('#lgUse')) $('#lgUse').onclick = () => { closeModal(); restart(); helperReady(help.kind); };
}

// ---------- a kind way out before the wall (steep route only) ----------
const exitsDue = () => !!G && !G.film && G.mode === 'level' && !G.o.sun && (S.fails[G.key] || 0) >= LOSS_RULES.exitFrom;
const dailyOpen = () => !S.daily[todayKey()];
function lossExitsHTML() {
  if (!exitsDue()) return '';
  return `<div class="loss-exits">
    <button class="btn2 lx-sun" id="lxSun"><b>${tx('lossSun')}</b><small>${tx('lossSunSub')}</small></button>
    ${dailyOpen() ? `<button class="btn2 lx-daily" id="lxDaily"><b>${tx('lossDaily')}</b></button>` : ''}
  </div>`;
}
function lossExit(to) {
  S.exit = { k: G.key, m: 'steep', lv: G.level, d: todayKey() };
  save();
  logEvt('loss_exit', { to });
  closeModal(); clearCur(); G.done = true;
  if (to === 'sun') startSun(sunLevel()); else startDaily(todayKey());
}
// S.exit holds for today only
function exitFresh() { if (S.exit && S.exit.d !== todayKey()) { delete S.exit; save(); } }
// the win screen of a sunny level or the daily puzzle that she went to from a hard level: "Terug naar level N" (win.js)
function exitBackLevel() {
  exitFresh();
  if (!S.exit || !G || G.film || !(G.mode === 'daily' || G.o.sun)) return 0;
  return S.exit.lv || +String(S.exit.k).slice(1) || 0;
}
function exitBackUsed() { if (S.exit) { delete S.exit; save(); logEvt('loss_exit', { to: 'back' }); } }

// ---------- at the 5th loss: the helper she has, or one as a present ----------
const helperName = kind => tx(kind === 'peek' ? 'peekBtn' : 'undoBtn');
function lossHelp() {
  if (G && 'lossHelpRes' in G) return G.lossHelpRes;   // (the ring sheet can show twice after the calm-clock offer)
  const res = G && lossHelpNow();
  if (G) G.lossHelpRes = res;
  return res;
}
// Only on the sunny route and in grandma mode (the owner, 2026-12-17, on the helper at the 5th loss on every route:
// "This is only for sunny route right?" ... "Make them only on sunny"): the steep route and the daily puzzle stay
// a challenge of their own, nothing is set ready or given there.
const lossHelpHere = () => !!G && (!!G.o.sun || careMode());
function lossHelpNow() {
  if (!G || G.film || !lossHelpHere() || (S.fails[G.key] || 0) < LOSS_RULES.helpAt || (S.lossGift && S.lossGift.k === G.key)) return null;
  const down = !!(G.o.down && G.o.down.length), on = k => SHOP_RULES[k].enabled;
  if (!on('peek') && !on('undo')) return null;
  const has = k => on(k) && (S[k + 'Stock'] | 0) > 0;
  // Terug first (the owner, 17 Dec: Spieken is of little use to most players); Spieken only when she has no Terug, has a
  // Spieken and the board has face-down tiles. The present is always one Terug.
  const ownKind = has('undo') ? 'undo' : down && has('peek') ? 'peek' : null;
  const kind = ownKind || (on('undo') ? 'undo' : 'peek');
  S.lossGift = { k: G.key };
  if (!ownKind) S[kind + 'Stock'] = (S[kind + 'Stock'] | 0) + 1;   // (stock 0: a present of one)
  save(); updateTools();
  logEvt('loss_gift', { tool: kind, own: ownKind ? 1 : 0 });
  const name = helperName(kind), stars = `<p class="note loss-stars">${tx('lossStars')}</p>`;
  return ownKind
    ? { kind, own: true, html: `<p class="loss-help">${tx('lossOwn', S[kind + 'Stock'] | 0, name)}</p>${stars}`,
      btn: `<button class="btn2 lg-use" id="lgUse">${kind === 'peek' ? '👁️' : '↩️'} ${tx('lossUse', name)}</button>` }
    : { kind, own: false, html: `<div class="loss-gift">${tx('lossGift', name)}</div>${stars}` };
}
// after "Probeer opnieuw": the helper button pulses twice
function helperPulse(kind) {
  const b = $(kind === 'peek' ? '#btnPeek' : '#btnUndo'); if (!b) return;
  b.classList.remove('gift-pulse'); void b.offsetWidth; b.classList.add('gift-pulse');
  setTimeout(() => b.classList.remove('gift-pulse'), 2600);
}
// "Ja, met Spieken": the new try opens the helper's own question once the level is ready (nothing is spent before she uses it)
function helperReady(kind) {
  helperPulse(kind);
  if (kind === 'undo') { toast(tx('lossUndoReady'), 3600); return; }
  const g = G;
  const ask = k => {
    if (G !== g || G.done) return;
    if (!G.introducing && modalFree()) askHelper(kind);
    else if (k < 40) setTimeout(() => ask(k + 1), 250);
  };
  setTimeout(() => ask(0), 600);
}

// ---------- small things on the level ----------
// "✨ 2 op rij" in the top bar from 2 first-try wins in a row (the gold pair comes at SHOP_RULES.winStreak.momentumAt)
function winsChip() {
  document.querySelectorAll('.rows-chip').forEach(e => e.remove());
  const n = S.winStreak | 0;
  if (n < 2 || G.mode !== 'level' || G.o.sun || !freshBoardRewards()) return;
  const c = document.createElement('span'); c.className = 'rows-chip'; c.textContent = tx('winsRow', n);
  $('#gameTitle').appendChild(c);
}
// praise, about one time in four with her name ("Knap hoor, Lotte!"), never in the first levels
function cheer(text) {
  const lv = G && G.mode === 'level' ? G.level : S.level;
  if (S.name && lv > LOSS_RULES.nameAfter && Math.random() * LOSS_RULES.nameEvery < 1) {
    const name = String(S.name).trim();
    text = /!/.test(text) ? text.replace(/!(?=[^!]*$)/, `, ${name}!`) : `${text}, ${name}!`;
  }
  praise(text);
}
// the lucky tile: no time limit on the sunny route and in grandma mode (rewards/lucky.js)
const luckyCalm = () => !!G && (!!G.o.sun || careMode());
// the win sound: one step up per first-try win in a row (0 .. winSteps - 1)
const winStep = fresh => fresh ? Math.max(0, Math.min(LOSS_RULES.winSteps, S.winStreak | 0) - 1) : 0;
// the time on the win screen: only a personal best on a level won before (S.bestT[key], whole seconds)
function bestTime(replayed) {
  if (!G || G.film) return false;
  if (!S.bestT) S.bestT = {};
  const secs = Math.round(G.elapsed), was = S.bestT[G.key];
  if (!(was <= secs)) S.bestT[G.key] = secs;
  return !!replayed && was > 0 && secs < was;
}
