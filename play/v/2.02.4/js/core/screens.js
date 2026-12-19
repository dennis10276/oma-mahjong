// uses: tiles, core/*, rules, lang, board, specials, tips, looks, trophies, rewards/*, grandma, family/*, win
/* Omajong — the menu screens (home, levels, calendar), pop-ups and the language switch. */
'use strict';

// ---------- screens ----------
let curScreen = 'home';
let onlyMissingStars = false;
let levelsSun = null;   // the levels screen shows the sunny route (null: the player's main route)
function show(id, { missingStars = false } = {}) {
  if (id === 'themes') id = 'shop';   // the old themes screen lives in the shop now
  if (curScreen === 'game' && id !== 'game') pauseClock();
  if (curScreen === 'shop' && id !== 'shop') { stopShopPreview(); shopVisitEnd(id); }
  const from = curScreen;
  curScreen = id;
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  if (id === 'home') renderHome();
  if (id === 'levels') { onlyMissingStars = missingStars; renderLevels(); }
  if (id === 'daily') renderDaily();
  if (id === 'shop') { renderShop(); shopVisitStart(from); if (navigator.onLine && ShopEconomy.hasPendingGiftSpend(S)) resumeShopGift(); }   // a gift left unsent is finished now, not only on boot
  if (id === 'trophies') renderTrophies();
  if (id === 'ranking') renderRanking(from !== 'ranking');   // (a new look: family/race.js compares with the last one)
  fitTexts(document.getElementById(id));
}

function renderHome() {
  if (applyUpdate()) return;
  if (typeof streakMakeGood === 'function') streakMakeGood();   // (once: gold pairs the sunny route was promised, features/win.js)
  setTimeout(maybeDailyGift, 900);
  $('#greet').innerHTML = fx('greet', new Date().getHours(), typeof careMode === 'function' && careMode());
  // (features/remind: reminders that cannot come yet go first; features/welcome: "Morgen: ..." after the day's last thing)
  if (!remindHomeLine() && !homeTomorrow()) homeTip();
  renderHomeCoins();
  const cur = loadCur();
  renderRoutes(cur);
  const today = todayKey(), doneToday = !!S.daily[today];
  const solved = onlineEntries('all').filter(e => e.daily === today).slice(0, 3);
  $('#dailyLabel').innerHTML = solved.length
    ? `${solved.map(e => `<span class="daily-face" aria-label="${esc(e.name)}">${esc(e.avatar)}</span>`).join('')}<span>${tx('dailyFamilyDone')}</span>`
    : fx(doneToday ? 'dailyDone' : 'dailyWaiting');
  const reward = $('#dailyHomeReward');
  reward.hidden = doneToday;
  reward.textContent = tx('dailyHomeReward', SHOP_RULES.week.dailyPt, SHOP_RULES.coins.dailyBase);
  $('#btnDaily').classList.toggle('pulse', !doneToday);
  const lt = document.querySelectorAll('.logo-tiles .lt');
  const faces = S.theme === 'classic' ? [31, 34, 32] : S.theme === 'sunflower' ? [1, 0, 2] : [0, 4, 8];
  lt.forEach((el, i) => el.innerHTML = Tiles.faceHTML(S.theme === 'classic' ? 'classic' : S.theme, faces[i]).replace('class="emo"', 'class="emo" style="font-size:46px;display:grid;place-items:center;height:100%"'));
  renderGoal($('#nextUnlock'));
  $('#trophyCount').textContent = `${trophyCount()}/${TROPHIES.length}`;
  $('#rankBadge').textContent = '#' + myRank(undefined, 'week');
  $('#shopFree').hidden = !freeHelperWaiting();
  renderHomeFamily();   // the family button at the top (circles/screen.js)
  renderTaskChip();
  renderDayLoop();   // the welcome card, the streak on the daily button, the rank badge (features/welcome)
  // (the nudge and the question are "other" pop-ups: at most one per app open, after the welcome card)
  if (S.lastWeek) checkLastWeek();
  else if (typeof figNewsDue === 'function' && figNewsDue()) setTimeout(() => otherPopup('fig'), 700);   // (pieces earned for the figure: figure/news.js)
  else if (sunNudgeDue()) setTimeout(() => otherPopup('sun'), 700);
  else if (omaAskDue()) setTimeout(() => otherPopup('oma'), 700);     // (once: "70 or older?", features/grandma/grandma.js)
  else if (S.pendingHearts.length) setTimeout(() => { if (curScreen === 'home' && modalFree() && !welcomeHolds() && S.pendingHearts.length) { const h = S.pendingHearts; S.pendingHearts = []; save(); showHearts(h, () => renderHome()); } }, 400);
  homeGrow();   // the buttons a new player has reached (features/start/grow.js, 2.02)
  fitTexts($('#home'));
}
/* The two routes on the home screen (grandma/grandma.js): Spelen starts the steep route, the tile beside it the
   sunny one; the other way round in grandma mode or when the sunny level is higher (playSun). */
function renderRoutes(cur = loadCur()) {
  const first = playSun(), zl = sunLevel();
  function label(sun, n) {
    if (levelBlocked(n, sun)) return fx('levelOnHold', n);
    if (sun) return cur?.key === 'Z' + n ? tx('routeContinue', '🌻', n) : tx('routeLevel', '🌻', n);
    return cur?.key === 'L' + n ? fx('continueLevel', n) : fx('levelN', n);
  }
  $('#btnPlay').classList.toggle('sun', first);
  $('#playLabel').innerHTML = first ? label(true, zl) : label(false, S.level);   // (gold + 🌻 already say sunny: short enough for one line)
  const btn = $('#btnRoute');
  btn.className = 'route-btn ' + (first ? 'steep' : 'sun');
  $('#routeIcon').textContent = first ? '⛰️' : '🌻';
  $('#routeName').textContent = tx(first ? 'routeSteepShort' : 'routeSunShort');
  const otherLevel = first ? S.level : zl;
  $('#routeLabel').textContent = (levelBlocked(otherLevel, !first) ? '🔒' : '') + otherLevel;
  btn.setAttribute('aria-label', `${tx(first ? 'routeSteep' : 'routeSun')} · ${(first ? label(false, S.level) : label(true, zl)).replace(/^🌻 /, '').replace(/<[^>]+>/g, '')}`);
}
// grandma mode, doing well on the sunny route: once in a while, a nudge to try the steep route
function maybeSunNudge() {
  const m = sunNudgeDue();
  if (!m || curScreen !== 'home' || !modalFree()) return false;
  S.sunNudge = m; save();
  openModal(`<h2>${tx('sunNudgeTitle', esc(S.name || ''))}</h2><p>${tx('sunNudgeText', sunLevel() - 1)}</p><p class="note">${tx('sunNudgeWeek')}</p>
    <button class="big-btn play" id="snYes"><span class="bb-text"><b>${tx('sunNudgeYes')}</b></span></button>
    <button class="link-btn" id="snNo">${tx('sunNudgeNo')}</button>`, false);
  $('#snYes').onclick = () => { closeModal(); logEvt('sunNudge', { r: 'yes', zl: sunLevel() }); startLevel(S.level); };
  $('#snNo').onclick = () => { closeModal(); logEvt('sunNudge', { r: 'no', zl: sunLevel() }); };
  return true;
}
function renderHomeCoins() { $('#homeCoins').textContent = '🪙 ' + S.coins; }
function starsStr(n) { return '★'.repeat(n) + `<span class="off">${'★'.repeat(3 - n)}</span>`; }
function renderLevels() {
  $('#lvStars').textContent = '⭐ ' + totalStars();
  // two routes: a switch above the grid once the sunny route has been played (grandma/grandma.js)
  const sun = levelsSun ?? playSun(), routes = $('#lvRoute'), both = sunLevel() > 1 || sun;
  routes.hidden = !both;
  routes.innerHTML = both ? [[false, '⛰️', 'routeSteep'], [true, '🌻', 'routeSun']].map(([z, ico, k]) =>
    `<button type="button" data-sun="${z ? 1 : ''}" class="${z === sun ? 'on' : ''}" aria-pressed="${z === sun}">${ico} ${tx(k)}</button>`).join('') : '';
  routes.querySelectorAll('button').forEach(b => b.onclick = () => { levelsSun = !!b.dataset.sun; renderLevels(); });
  $('#levelsFilter').hidden = sun;
  const N = Math.max(24, Math.ceil(((sun ? sunLevel() : S.level) + 8) / 12) * 12);
  const hold = $('#levelHold');
  hold.hidden = !levelBlocked(N, sun);
  hold.textContent = hold.hidden ? '' : blockedMessage();
  holdPointers(hold, sun);
  if (sun) return renderSunLevels(N);
  const blockers = new Set(perfectBlockers());
  const filter = $('#levelsFilter'), jump = $('#lvReplay');
  const all = $('#lvAll'), missing = $('#lvMissing');
  all.classList.toggle('on', !onlyMissingStars);
  missing.classList.toggle('on', onlyMissingStars);
  all.setAttribute('aria-pressed', !onlyMissingStars);
  missing.setAttribute('aria-pressed', onlyMissingStars);
  missing.textContent = tx('levelsMissing', blockers.size);
  filter.style.setProperty('--slide', onlyMissingStars ? '1' : '0');
  const select = next => {
    if (onlyMissingStars === next) return;
    onlyMissingStars = next;
    renderLevels();
  };
  all.onclick = () => select(false);
  missing.onclick = () => select(true);
  const replay = onlyMissingStars && [...blockers].find(level => !levelBlocked(level));
  jump.innerHTML = replay
    ? `<button class="big-btn play" id="lvPlayMissing"><span class="bb-text"><b>${tx('levelsPlay', replay)}</b></span></button>`
    : onlyMissingStars && !blockers.size ? `<div class="card levels-ready">${tx('levelsReady')}</div>` : '';
  if (replay) $('#lvPlayMissing').onclick = () => startLevel(replay);
  const area = $('#levels .scroll');
  area.scrollTop = 0;
  const grid = $('#levelGrid'); grid.innerHTML = '';
  for (let i = 1; i <= N; i++) {
    if (onlyMissingStars && !blockers.has(i)) continue;
    const b = document.createElement('button');
    const st = mainLevelStars(i);
    const locked = i > S.level || levelBlocked(i);
    b.className = 'lv' + (i === S.level ? ' current' : '') + (locked ? ' locked' : '');
    b.innerHTML = locked ? `🔒<small style="color:rgba(255,255,255,.6)">${i}</small>` : `${i}<small>${i === S.level && !st ? '▶' : starsStr(st)}</small>`;
    b.disabled = locked;
    if (blockers.has(i) && !locked) {
      b.classList.add('lv-replay');
      b.insertAdjacentHTML('beforeend', '<span class="replay-mark" aria-hidden="true">↻</span>');
    }
    if (!locked) b.onclick = () => startLevel(i);
    grid.appendChild(b);
  }
  levelsShowCurrent();
}

/* The levels page opens with the current level about in the middle, and always with WHOLE rows at the top: never a row
   half under the header (the owner 2026-12-19, "fix level scroll as a whole as well"). Near the end of the list it stops
   at the last whole-row start that still fits. */
function levelsShowCurrent() {
  const area = $('#levels .scroll'), cur = $('#levelGrid .current');
  if (!cur) return;
  setTimeout(() => {
    if (!cur.isConnected || curScreen !== 'levels') return;
    const top = el => el.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop;
    const first = $('#levelGrid').firstElementChild, step = first.nextElementSibling && [...$('#levelGrid').children].find(b => top(b) > top(first) + 1);
    const rowH = step ? top(step) - top(first) : first.offsetHeight + 14;
    const pad = parseFloat(getComputedStyle(area).paddingTop) || 0;
    const shown = Math.max(1, Math.floor((area.clientHeight - pad) / rowH));
    const curRow = Math.round((top(cur) - top(first)) / rowH), maxScroll = area.scrollHeight - area.clientHeight;
    let r = curRow - Math.floor((shown - 1) / 2);
    r = Math.min(r, Math.floor((maxScroll + pad - top(first)) / rowH));
    area.scrollTop = r <= 0 ? 0 : top(first) + r * rowH - pad;
  }, 30);
}

/* 2.02: at the closed levels (RULES.levels.blockedFrom), not only "closed": what is open meanwhile (levels with fewer than
   three stars, the sunny route, the daily puzzle), each a button */
function holdPointers(hold, sun) {
  let box = $('#levelHoldOpen');
  if (!box) { box = document.createElement('div'); box.id = 'levelHoldOpen'; box.className = 'card level-hold-open'; hold.after(box); }
  box.innerHTML = ''; box.hidden = true;
  if (hold.hidden) return;
  const missing = perfectBlockers().filter(l => !levelBlocked(l)), zl = sunLevel(), daily = !S.daily[todayKey()];
  const items = [
    !sun && missing.length ? ['hpStars', tx('holdStars', missing.length), () => { onlyMissingStars = true; renderLevels(); }] : null,
    ['hpSun', tx('holdSun', zl), () => startSun(zl)],
    daily ? ['hpDaily', tx('holdDaily'), () => startDaily(todayKey())] : null,
  ].filter(Boolean);
  if (!items.length) return;
  box.hidden = false;
  box.innerHTML = `<span class="hold-open">${tx('holdOpen')}</span>${items.map(([id, t]) => `<button class="hold-go" id="${id}">${t}</button>`).join('')}`;
  items.forEach(([id, , go]) => { $('#' + id).onclick = go; });
}
// the sunny route's levels: the same grid, without the PERFECT filter (that is for the steep route only)
function renderSunLevels(N) {
  $('#lvReplay').innerHTML = '';
  const area = $('#levels .scroll'), zl = sunLevel();
  area.scrollTop = 0;
  const grid = $('#levelGrid'); grid.innerHTML = '';
  for (let i = 1; i <= N; i++) {
    const b = document.createElement('button'), st = sunStars(i), locked = i > zl;
    b.className = 'lv' + (i === zl ? ' current' : '') + (locked ? ' locked' : '');
    b.innerHTML = locked ? `🔒<small style="color:rgba(255,255,255,.6)">${i}</small>` : `${i}<small>${i === zl && !st ? '▶' : starsStr(st)}</small>`;
    b.disabled = locked;
    if (!locked) b.onclick = () => startSun(i);
    grid.appendChild(b);
  }
  levelsShowCurrent();
}

// daily calendar
let calY, calM, selDate;
function renderDaily() {
  const now = new Date();
  if (calY === undefined) { calY = now.getFullYear(); calM = now.getMonth(); }
  if (!selDate) selDate = todayKey();
  const st = streakState(), s = st.n, open = new Set(st.open);   // (rewards/streak.js: open = still to catch up)
  if (s > S.bestStreak) { S.bestStreak = s; save(); }
  $('#dStreak').textContent = '🔥 ' + s;
  $('#streakText').textContent = tx('daysInRow', s);
  $('#bestText').textContent = tx('record', tx('days', S.bestStreak));
  $('#calTitle').textContent = `${monthName(calM)} ${calY}`;
  $('#calNext').style.visibility = (calY > now.getFullYear() || (calY === now.getFullYear() && calM >= now.getMonth())) ? 'hidden' : 'visible';
  const grid = $('#calGrid'); grid.innerHTML = '';
  const first = new Date(calY, calM, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(calY, calM + 1, 0).getDate();
  for (let i = 0; i < offset; i++) grid.appendChild(document.createElement('span'));
  let doneCount = 0;
  const tk = todayKey();
  for (let d = 1; d <= days; d++) {
    const k = `${calY}-${pad(calM + 1)}-${pad(d)}`;
    const el = document.createElement('button');
    el.className = 'cd';
    el.textContent = d;
    if (S.daily[k]) { el.classList.add('done'); doneCount++; }
    else if (open.has(k)) { el.classList.add('catch'); el.setAttribute('aria-label', `${d} · ${tx('catchUpDay')}`); }
    if (k === tk) el.classList.add('today');
    if (k > tk) el.classList.add('future');
    else el.onclick = () => { selDate = k; renderDaily(); };
    if (k === selDate) el.classList.add('sel');
    grid.appendChild(el);
  }
  $('#calCount').innerHTML = esc(tx('calCount', doneCount, days)) + (st.open.length ? `<span class="cal-catch">◌ ${tx('catchUpDay')}</span>` : '');
  // a day of the streak that can still be caught up: one button under the play button (the newest such day)
  const cu = $('#btnCatchUp'), day = st.open[0];
  cu.hidden = !day || selDate === day;
  if (day) {
    const d = parseKey(day), yesterday = StreakCalc.addDays(tk, -1) === day;
    cu.textContent = '🔥 ' + (yesterday ? tx('catchUpYesterday') : tx('catchUpDate', d.getDate(), monthName(d.getMonth())));
    cu.onclick = () => { selDate = day; startDaily(day); };
  }
  const sd = parseKey(selDate);
  // a Daily of this week not yet solved still adds week points (WeekEconomy.dailyCounts)
  const weekPts = !S.daily[selDate] && WeekEconomy.dailyCounts(WeekEconomy.ensureWeek(S), selDate) ? ` · +${SHOP_RULES.week.dailyPt} pt` : '';
  $('#dailyDateLabel').textContent = (selDate === tk ? tx('puzzleToday') : tx('puzzleOf', sd.getDate(), monthName(sd.getMonth()))) + (S.daily[selDate] ? tx('playAgain') : '') + weekPts;
}

// ---------- language ----------
function setLang(code) {
  S.lang = code; save();
  applyLang();
  // redraw what is on screen in the new language (the classic winds get other letters too)
  if (curScreen === 'game' && G) { renderBoard(false); renderTray(); $('#gameTitle').textContent = G.mode === 'level' ? tx('levelN', G.level) : $('#gameTitle').textContent; }
  else document.querySelectorAll('.screen.active').forEach(sc => show(sc.id, { missingStars: onlyMissingStars }));
}

// ---------- modal ----------
/* Every pop-up fits on the screen, nothing scrolls (owner, 2026-12-07). One that is too tall first gets less air and
   a little smaller letters (.snug in style.css); if that is not enough the whole box is made smaller (--fit). */
const FIT_MIN = 0.5;      // smaller cannot be read: only then the pop-up scrolls after all
const OWN_FIT = /\b(compact|heart-compose|heart-confirm|clock-help)\b/;   // these already have their own tight look
const tooTall = box => box.scrollHeight > box.clientHeight + 1;
function fitBox(box) {
  const size = f => { if (f < 1) box.style.setProperty('--fit', f.toFixed(3)); else box.style.removeProperty('--fit'); };
  box.classList.remove('snug'); size(1);
  fitTexts(box);
  if (tooTall(box) && !OWN_FIT.test(box.className)) { box.classList.add('snug'); fitTexts(box); }
  if (!tooTall(box)) return;
  let lo = FIT_MIN, hi = 1;
  for (let i = 0; i < 7; i++) { const f = (lo + hi) / 2; size(f); if (tooTall(box)) hi = f; else lo = f; }
  size(lo);
}
function fitModal() { const box = $('#modalBox'); fitBox(box); box.scrollTop = 0; modalGrew.takeRecords(); }   // (fitting changes texts too: not again for that)
// while someone types, the keyboard takes half the screen: the pop-up keeps its size then
const typingInModal = () => !!document.activeElement?.closest?.('#modalBox input, #modalBox textarea');
// a pop-up that gets longer while it is open (hearts on the win screen, an error line); not the film, it moves all the time
const refitModal = () => {
  const box = $('#modalBox');
  if (!modalFree() && !box.classList.contains('intro-help') && !typingInModal() && tooTall(box)) fitModal();
};
const modalGrew = new MutationObserver(refitModal);
for (const ev of ['transitionend', 'animationend']) $('#modalBox').addEventListener(ev, refitModal);   // grown by an animation (PERFECT on the win screen)
document.fonts?.addEventListener?.('loadingdone', refitModal);   // opened before the game's letters were loaded
modalGrew.observe($('#modalBox'), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
addEventListener('resize', () => { if (!modalFree() && !typingInModal()) fitModal(); });

let modalClosable = true, modalOnClose = null;
function openModal(html, closable = true, onClose = null, cls = '') {
  const box = $('#modalBox');
  box.style.removeProperty('--heart-dialog-height');
  box.className = 'modal-box' + (cls ? ' ' + cls : '');   // 'compact': the after-level screens, they must fit without scrolling
  box.innerHTML = html; $('#modal').classList.remove('hidden');
  fitModal();
  modalClosable = closable; modalOnClose = onClose;
}
function closeModal() {
  $('#modal').classList.add('hidden');
  const f = modalOnClose; modalOnClose = null; if (f) f();
  if (curScreen === 'home' && S.lastWeek) queueMicrotask(checkLastWeek);
}
// Keep the actual nodes and their handlers, so a heart picker can return to a completed level.
function keepModal() {
  const box = $('#modalBox'), nodes = [...box.childNodes], cls = box.className.replace(/^modal-box\s*/, ''),
    style = box.getAttribute('style'), scroll = box.scrollTop, closable = modalClosable, onClose = modalOnClose;
  return () => {
    openModal('', closable, onClose, cls);
    box.replaceChildren(...nodes);
    if (style == null) box.removeAttribute('style'); else box.setAttribute('style', style);
    fitModal();
    box.scrollTop = scroll;
  };
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && modalClosable) closeModal(); });

function showIntro(after) {
  if (firstLessonDue()) return playLesson('start', { required: true, after });   // a new player plays it instead (features/lessons.js, 2.02)
  const f = Tiles.faceHTML(S.theme, 31), g = Tiles.faceHTML(S.theme, 4);
  openModal(`<h2>${fx('introTitle')}</h2>
    <p>${fx('intro1')}</p>
    <div class="how-tray"><div class="hm">${g}</div><div class="hm">${f}</div><div class="hm glow">${f}</div><div class="hm empty"></div></div>
    <p>${fx('intro2')}</p>
    <p>${fx('intro3', RULES.tools.fromLevel)}</p>
    <button class="big-btn play" id="mGo"><span class="bb-text"><b>${tx('gotIt')}</b></span></button>
    <button class="link-btn" id="mTileHelp">${tx('lessonMenu')}</button>
    <button class="link-btn" id="mLang">${tx('introLang')}</button>`, true, after);
  $('#mGo').onclick = closeModal;
  $('#mTileHelp').onclick = showLessonMenu;
  // switch the language right here (the explanation is shown again in the other language)
  $('#mLang').onclick = () => { setLang(isEn() ? 'nl' : 'en'); showIntro(after); };
  S.seenTray = true; S.seenIntro = true; save();
}
