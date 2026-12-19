// uses: core/*, rules, lang, family/*, win
/* Oma's Mahjong — family/ranking: the ranking list and its screen, rows, the family at a glance, the climb animation. */
'use strict';

// ---------- ranking (real family players) ----------
const LB_CACHE = 'omamj.lb';
// v = my weekly points (week) or my level (all-time); undefined = my current value
// (week: my points as my family sees them, family/lift.js; in 🌐 Iedereen my real points)
function myEntry(v, mode = 'all', src) {
  const all = mode !== 'week', wkNow = () => src === 'world' || typeof famWeekPts !== 'function' ? myWeekPts() : famWeekPts();
  return { id: S.pid, name: S.name || tx('you'), avatar: S.avatar || '😊', fig: typeof figCode === 'function' ? figCode() : '', frame: S.frame || 'none', points: all ? myPoints() : (v ?? wkNow()), level: all ? (v ?? topLevel()) : topLevel(), sun: sunOnTop(), stars: all ? totalStars() : 0, ...myRouteLevels(), me: true, title: S.title || '', perfect: isPerfect() };
}
// src 'world': 🌐 Iedereen (presence.js fetchWorld); people from my own family keep their heart and card there, the rest
// are marked far (no heart, no card: hearts and gifts stay in the family)
const cleanList = a => (a || []).filter(e => e && e.id !== S.pid && !hiddenFromRanking(e.id, e.name));
const readList = key => { try { return cleanList(JSON.parse(localStorage.getItem(key) || '[]')); } catch (e) { return []; } };
function onlineEntries(mode = 'all', weekId, src) {
  // the family on screen, also before its fresh read is back (circles/screen.js circleListNow)
  const own = typeof circleListNow === 'function' ? circleListNow() : null;
  let list = own ? cleanList(own) : readList(LB_CACHE);
  // my family keeps the week points it sees on the family list (a grandma's lift, family/lift.js), so the two lists agree
  if (src === 'world') { const fam = new Map(list.map(e => [e.id, e])); list = readList(LBW_CACHE).map(e => { const f = fam.get(e.id); return f ? { ...e, wk: f.wk, wkPts: f.wkPts, wkV: f.wkV, ...(f.dPts ? { dPts: f.dPts } : {}) } : { ...e, far: true }; }); }
  if (mode === 'week') { const id = weekId || weekInfo().id; list = list.map(e => ({ ...e, points: e.wk === id && e.wkV === 2 ? (e.wkPts || 0) : 0 })); }
  return list;
}
/* Which list the ranking screen shows (the owner 2026-12-19: "I think we want a global ranking as well"): with families on,
   a 🌐 Iedereen chip next to the family chips (S.rankScope). Someone without anyone in a family starts on 🌐 Iedereen,
   so she is not alone at the top of an empty list. Everywhere else (win screen, hearts, passed, race news) stays the family. */
const hasFamilyList = () => onlineEntries('all').some(e => !e.bot);
const rankWorld = () => circlesOn() && (S.rankScope ? S.rankScope === 'world' : !hasFamilyList());
const rankSrc = () => rankWorld() ? 'world' : undefined;
/* Week ranks by points. All-time ranks by level, with main-level stars breaking ties. */
function ranking(v, mode = 'all', src) {
  const list = [...onlineEntries(mode, undefined, src), myEntry(v, mode, src)];
  // on a tie you are placed above the other player
  if (mode === 'week') list.sort((a, b) => b.points - a.points || (b.me ? 1 : 0) - (a.me ? 1 : 0));
  else list.sort((a, b) => b.level - a.level || (b.stars || 0) - (a.stars || 0) || (b.me ? 1 : 0) - (a.me ? 1 : 0));
  return list;
}
const myRank = (v, mode = 'all') => ranking(v, mode).findIndex(e => e.me) + 1;
const isFam = e => !e.bot && !e.me && !e.far;
// value shown on the right of a row
// a player's level: the higher of their two routes, with a 🌻 when that is the sunny one (grandma/grandma.js)
const levelText = e => (e.sun ? '🌻 ' : '') + tx('levelWord', e.level);
const rowVal = (e, mode) => mode === 'week' ? fmtN(e.points) : levelText(e);
/* the family (real players) at a glance: everyone with their place */
// your own row is marked by its lighter background, so it carries no "(you)" tag
// climbFrom (win screen): my place before this win, so the rows I just passed stay in view under mine
function famHTML(mode, list, title = tx('family'), withHearts = false, activity = false, climbFrom = 0) {
  list = list || ranking(undefined, mode);
  const fam = list.map((e, i) => ({ e, r: i + 1 })).filter(x => !x.e.bot);
  if (fam.length < 2) return '';
  const mine = fam.findIndex(x => x.e.me);
  const limit = innerHeight < 740 ? 3 : 6;
  const start = climbFrom ? Math.max(0, mine - 1) : Math.max(0, Math.min(mine - 1, fam.length - limit));
  const visible = activity && fam.length > limit ? fam.slice(start, start + limit) : fam;
  return `<div class="fam-box${activity ? ' win-family' : ''}"><div class="fam-title">${title}</div>${visible.map(({ e, r }) => {
    const presence = presenceOf(e), heart = withHearts && !e.me ? heartBtn(e) : '';
    const avatar = avatarHTML(e, 'ra', presence?.online);
    return `<div class="fam-row${e.me ? ' me' : ''}" data-r="${r}"><span class="fr-rank">${medal(r)}</span>${avatar}<span class="fr-name">${esc(e.name)}${gpMark(e)}<small class="fr-sub">${mode === 'week' ? (e.sun ? levelText(e) : `🧩 ${tx('levelWord', e.level)}`) : tx('points', fmtN(e.points))}${presenceSubHTML(presence)}</small>${!e.me && !activity ? heartState(e.id) : ''}</span><span class="fr-val">${activity ? `${heart}<span class="points">${rowVal(e, mode)}</span>` : `${rowVal(e, mode)}${heart}`}</span></div>`;
  }).join('')}</div>`;
}

function rowHTML(e, rank, mode) {
  const presence = presenceOf(e);
  const sub = mode === 'week' ? levelText(e) : tx('points', fmtN(e.points));
  const name = esc(e.name) + gpMark(e) + (e.me ? '' : ' <i class="fam-tag">👪</i>'); // your row is yellow: no "(you)" tag
  return `<span class="rk">${medal(rank)}</span>${avatarHTML(e, 'ra', presence?.online)}<span class="rn">${name}<small>${sub + presenceSubHTML(presence, !!sub)}</small></span><span class="rp">${rowVal(e, mode)}</span>`;
}
let rankMode = 'week';
/* ---------- the ranking page: a tile (week cup or the all-time Perfect goal) and the pink block of rows ---------- */
// The completed levels that can still improve toward PERFECT.
function perfectBlockers() {
  const blockers = [];
  for (let l = 1; l < S.level; l++) if (mainLevelStars(l) < 3) blockers.push(l);
  return blockers;
}
/* Who shows PERFECT (RULES.perfect): steep level 85 beaten and every steep level won with 3 stars (no helper, the ordinary
   clock). A grandma-mode player always shows it (part 'perfect', switched per player on the family dashboard). */
const perfectGift = () => part('perfect');
const isPerfect = () => perfectGift() || (S.level > RULES.perfect.from && !perfectBlockers().length);
// The same badge is sized by its context. The badge's inner pill carries the shine.
const perfectSticker = (cls = '') => `<span class="pf${cls ? ' ' + cls : ''}"><span class="pf-in">PERFECT</span></span>`;
function showPerfectPlaque(entry) {
  const blockers = perfectBlockers().length, nudge = blockers > 0 && blockers <= 5;
  openModal(`<div class="perfect-plaque"><div class="plaque-stars">⭐⭐⭐</div>${perfectSticker('pf-hero')}<h2>${esc(entry.name)}${gpMark(entry)}</h2>
    <p>${entry.sun || gpOf(entry) || (entry.me && perfectGift()) ? tx('perfectPlaqueGift') : tx('perfectPlaqueText', entry.level - 1)}</p>
    ${nudge ? `<p class="plaque-nudge"><span>${tx('perfectPlaqueNudge', blockers)}</span>${perfectSticker('pf-nudge')}</p>
      <button class="big-btn play" id="pfReplay"><span class="bb-text"><b>${fx('perfectPlaquePlay', blockers)}</b></span></button>` : ''}
    <button class="link-btn" id="pfClose">${tx('close')}</button></div>`);
  $('#pfClose').onclick = closeModal;
  if (nudge) $('#pfReplay').onclick = () => { closeModal(); show('levels', { missingStars: true }); };
}
const titleOf = e => { const it = e.title && SHOP_CATALOG.title.find(x => x.id === e.title); return it ? `${it.icon} ${isEn() ? it.en : it.nl}` : ''; };
const cupName = c => ['bronze', 'silver', 'gold', 'diamond'].includes(c.id) ? tx('cup_' + c.id) : tx('cup_extra');
/* 2.02: someone to beat when you play alone. When nobody else has points this week, one shadow row of the player:
   last week's points, or (no last week) the best week so far. Own avatar, greyed, no place, no heart; never a made-up name. */
function ghostEntry(list) {
  if (list.some(e => !e.me && !e.bot && e.points > 0)) return null;
  const last = new Date(); last.setDate(last.getDate() - 7);
  const pw = S.prevWk, best = Math.max(0, Number(S.bestWeekPts) || 0);
  const pts = pw && pw.id === weekInfo(last).id && pw.pts > 0 ? pw.pts : 0;
  if (pts) return { name: tx('ghostLastWeek'), points: pts };
  return best > 0 ? { name: tx('ghostBest'), points: best } : null;
}
function ghostRowHTML(g) {
  const me = myEntry(undefined, 'week');
  return `<div class="rrow tight ghost" aria-label="${esc(g.name)}"><span class="rk"></span>${avatarHTML({ ...me, frame: 'none' }, 'ra', false)}<span class="rn"><span class="nm1"><span class="nmt">${esc(g.name)}</span></span><small>&nbsp;</small></span><span class="rp">${fmtN(g.points)}</span><span class="hb"></span></div>`;
}
/* The All-time tile (owner, 2026-12-17: "This should show your avatar with a perfect over it and the card can use updating"):
   your own picture with the PERFECT sticker on it (grey and see-through until it is yours), one headline, one line,
   a thin bar of levels with 3 stars, Speel. */
function allTileHTML(list) {
  const blockers = S.level > 1 ? perfectBlockers().length : 1, total = Math.max(1, S.level - 1), done = total - blockers;
  const place = list.findIndex(e => e.me) + 1, me = list.find(e => e.me) || myEntry(0);
  const from = RULES.perfect.from, gift = perfectGift(), mine = isPerfect();
  // the word PERFECT is only the badge on the picture (owner, 2026-12-17: "not neccesary to say it with text")
  const goal = gift ? `<b>${tx('tileGift')}</b>`
    : blockers ? `<b>${tx('tileToGo', blockers)}</b><small>${tx('tileWith3')}</small>`
    : S.level <= from ? `<b>${tx('tileBeat', from)}</b><small>${tx('tileUntil', from + 1 - S.level)}</small>`    // (all 3 stars so far: the sign comes once level 85 is beaten)
    : `<b>${tx('tileAll3')}</b>`;
  const sticker = mine ? `<button class="pf-button at-pf" id="rkMyPerfect" aria-label="PERFECT">${perfectSticker()}</button>`
    : `<span class="at-pf ghost" aria-hidden="true">${perfectSticker()}</span>`;
  const pct = Math.max(0, Math.min(100, Math.round(done / total * 100)));
  const st = h => h.replace(/⭐/g, '<i class="st">⭐</i>');   // a gold star on gold needs an edge to be seen
  const f = typeof figOf === 'function' && figOf(me);
  // with a figure (owner, 2026-12-17: "show the new avatars here in a cool way"): the whole figure on its own little stage,
  // my place on a medal at its top, PERFECT at its feet; when PERFECT is mine the stage glows and a glint goes over it
  if (f) return `<div class="week-tile all-tile with-fig"><div class="at-stage${mine ? ' on' : ''}"><span class="at-fig">${Figure.figureSVG({ ...f, face: mine ? 'smug' : 'smile' })}</span>
      <span class="at-rank" aria-label="${tx('rankYouAre', place)}">#${place}</span>${sticker}</div>
    <div class="at-body"><span class="at-title">${st(tx('tileTitle'))}</span><div class="gt">${st(goal)}</div>
      <div class="at-row"><div class="at-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div><span class="at-n">${done}/${total}</span></div>
      <button class="go" id="rkPlay">${tx('tilePlay')}</button></div></div>`;
  return `<div class="week-tile all-tile"><div class="wt-top"><span class="at-title">${st(tx('tileTitle'))}</span><span class="wt-end">${tx('rankYouAre', place)}</span></div>
    <div class="at-main"><span class="at-me${mine ? ' on' : ''}">${avatarHTML({ ...me, frame: 'none' }, 'ra at-av', false)}${sticker}</span><div class="gt">${st(goal)}</div></div>
    <div class="at-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div>
    <div class="foot"><span class="now">${st(tx('tileDone', done, total))}</span><button class="go" id="rkPlay">${tx('tilePlay')}</button></div></div>`;
}
// an earned avatar (never sold) says so under the name, in the same quiet line as a nickname. A nickname wins:
// one label per row at most, so the list stays calm (owner, 2026-12-15: "make sure everything fits and isn't too busy")
const avTagOf = e => {
  const it = !e.title && typeof avatarItemByIcon === 'function' && avatarItemByIcon(e.avatar);
  return it && it.earnOnly ? `🏆 ${isEn() ? it.en : it.nl}` : '';
};
// a ranking row (2.02 H): place · photo with PERFECT on it · name 👵/👴 · ONE line under it · points · heart. The rest is on the card behind a tap.
// week page: the line is about today (family/race.js raceRowLine); a small 🌻 before the points = the sunny route.
// all-time page: the first of nickname, prize avatar, online / last seen.
function rankRowHTML(e, rank, mode, risers = []) {
  const presence = presenceOf(e), week = mode === 'week';
  const sub = week ? raceRowLine(e, rank, risers)
    : titleOf(e) || avTagOf(e) || (presence ? `<span class="${presence.online ? 'presence-text' : 'presence-last'}">${presence.text}</span>` : '');
  const val = week ? `<span class="rp">${e.sun ? '<small class="rsun">🌻</small>' : ''}${fmtN(e.points)}</span>` : `<span class="rp lvl"><small>${e.sun ? '🌻 ' : ''}level</small>${e.level}</span>`;
  // PERFECT sits on the picture itself (owner, 2026-12-17: "make the perfect go on the avatar tile itself and be smaller on the other places")
  const badge = e.perfect ? `<button class="pf-button pf-av" data-perfect="${esc(e.id)}" aria-label="PERFECT · ${esc(e.name)}">${perfectSticker()}</button>` : '';
  return `<div class="rrow tight${e.me ? ' me' : ''}${isFam(e) ? ' fam' : ''}"${isFam(e) || e.me ? ` data-pid="${esc(e.me ? S.pid : e.id)}"` : ''}><span class="rk">${medal(rank)}</span><span class="rav">${avatarHTML(e, 'ra', presence?.online)}${badge}</span><span class="rn"><span class="nm1"><span class="nmt${[...String(e.name)].length > 8 ? ' lg' : ''}">${esc(e.name)}</span>${gpMark(e)}</span><small>${sub || '&nbsp;'}</small></span>${val}<span class="hb">${isFam(e) ? heartBtn(e) : ''}</span></div>`;
}
// 🌐 Iedereen can get long: the top 50, and the few around me when I am further down (a "···" row between)
function worldCut(list) {
  const all = list.map((e, i) => ({ e, r: i + 1 }));
  if (all.length <= 60) return all;
  const mine = all.findIndex(x => x.e.me);
  return all.filter(x => x.r <= 50 || Math.abs(x.r - 1 - mine) <= 3);
}
// 🌐 Iedereen shows nobody who did not say yes (the privacy page: name, level and points are for the family): one
// question until she answers, and a quiet way in at the bottom after a no (Settings has the switch both ways)
const worldAskHTML = () => S.world === undefined
  ? `<div class="world-ask"><b>${tx('worldAsk')}</b><small>${tx('worldAskWhat')}</small><div class="wa-btns"><button class="go" data-world="1">${tx('worldYes')}</button><button class="btn2" data-world="0">${tx('worldNo')}</button></div></div>` : '';
const worldOffHTML = () => S.world === false ? `<p class="world-off">${tx('worldOff')} <button class="link-btn" data-world="1">${tx('worldJoin')}</button></p>` : '';
const rankPageHTML = mode => {
  const world = rankWorld(), list = ranking(undefined, mode, world ? 'world' : undefined), week = mode === 'week';
  // someone on the sunny route: a wink at the rest (owner 2026-12-15); on the week page the family news takes its place
  const salt = !week && !world && list.some(e => e.sun && !e.bot) ? `<p class="rk-salt">${tx('sunSalt')}</p>` : '';
  const risers = week && !world ? raceRisers(list) : [];
  const shown = world ? worldCut(list) : list.map((e, i) => ({ e, r: i + 1 }));
  const rows = shown.map(({ e, r }, i) => ({ pts: e.points, me: !!e.me, html: (i && r - shown[i - 1].r > 1 ? '<div class="rrow gap" aria-hidden="true">···</div>' : '') + rankRowHTML(e, r, mode, risers) }));
  const ghost = week && !world && ghostEntry(list);   // the shadow of my own last week: only in my own list
  if (ghost) { const at = rows.findIndex(r => r.pts < ghost.points); rows.splice(at < 0 ? rows.length : at, 0, { html: ghostRowHTML(ghost) }); }
  // the question sits right above my own row: the list glides to me on a visit, so she sees it where she would stand
  if (world) { const at = rows.findIndex(r => r.me); rows.splice(at < 0 ? 0 : at, 0, { html: worldAskHTML() }); }
  const top = !world && week ? raceNewsHTML() : '';
  // the family's free places end the list, the week page has the family's goal under its tile (circles/invite.js)
  const seats = world || typeof seatsRowHTML !== 'function' ? '' : seatsRowHTML();
  const goal = week && !world && typeof famGoalHTML === 'function' ? famGoalHTML() : '';
  return `${week ? raceTileHTML(list) : allTileHTML(list)}${goal}<div class="rank-block${world ? ' world' : ''}"><div class="rl-scroll">${top}${rows.map(r => r.html).join('')}${seats}${salt}${world ? worldOffHTML() : ''}${typeof remindEasyLineHTML === 'function' ? remindEasyLineHTML() : ''}</div></div>`;
};
// her answer to 🌐 Iedereen: saved, sent with her score, and the list read again with her in it (or not)
function setWorld(on) {
  S.world = on; save();
  Promise.resolve(pushScore()).then(() => fetchWorld(true)).then(() => { if (curScreen === 'ranking') renderRanking(); });
  if (curScreen === 'ranking') renderRanking();
}
// the buttons inside a page (hearts, Speel)
function bindRankPage(root) {
  root.querySelectorAll('.heart-btn').forEach(b => b.onclick = ev => { ev.stopPropagation(); sendHeart(b.dataset.pid, b.dataset.name, b); });
  root.querySelectorAll('[data-perfect]').forEach(b => b.onclick = () => {
    const player = ranking(undefined, rankMode, rankSrc()).find(entry => entry.id === b.dataset.perfect);
    if (player?.perfect) showPerfectPlaque(player);
  });
  // a tap on someone (or on my own row): the card with everything (family/card.js; heart, block and report on it)
  root.querySelectorAll('.rrow[data-pid]').forEach(r => r.onclick = ev => { if (!ev.target.closest('button')) openRankCard(r.dataset.pid); });
  const mine = root.querySelector('#rkMyPerfect');
  if (mine) mine.onclick = () => showPerfectPlaque(myEntry(0));
  root.querySelectorAll('.fam-goal[data-say]').forEach(b => b.onclick = () => toast(b.dataset.say, 3200));   // (the week goal explained: circles/invite.js)
  root.querySelectorAll('[data-world]').forEach(b => b.onclick = () => setWorld(b.dataset.world === '1'));   // (both pages carry them: no ids)
  if (typeof bindSeats === 'function') bindSeats(root);
  // seintjes on in one tap (remind/remind.js remindEasyOn): the line goes once they can come
  root.querySelectorAll('[data-remon]').forEach(b => b.onclick = () => remindEasyOn(() => { if (curScreen === 'ranking') renderRanking(); }));
  const play = root.querySelector('#rkPlay');
  if (play) play.onclick = () => show('levels', { missingStars: perfectBlockers().length > 0 });
  bindRace(root);   // the week page: Speel, the figures on the track, the news (family/race.js)
}

/* Swiping between Deze week and All-time (owner, 2026-12-17: "make that feel nice and slick").
   - The other page is drawn ahead while the phone is idle (#rankNext, laid out but not shown), so a swipe never waits for it.
   - The pages move by their own transform, once per frame; nothing above them is restyled while a finger moves.
   - On release the pages glide the rest of the way (a quick flick is enough) and swap roles: the page you swiped to is
     kept as it is, not drawn again, and the one you left becomes the ready other page. The height glides along. */
const RankNav = { stale() { } };
function bindRankingNavigation() {
  const viewport = $('#rankViewport'), tabs = $('#ranking .rk-tabs');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const position = mode => mode === 'week' ? 0 : 1;
  const other = () => rankMode === 'week' ? 'all' : 'week';
  const cur = () => $('#rankList'), nxt = () => $('#rankNext');
  const idleCall = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 500 }) : f => setTimeout(f, 120);
  const idleStop = window.cancelIdleCallback ? id => cancelIdleCallback(id) : id => clearTimeout(id);
  let touch = null, motion = null, frame = 0, idle = 0, missed = false;

  function fill() {
    const next = nxt(), mode = other();
    if (next.dataset.mode === mode) return;
    next.innerHTML = rankPageHTML(mode);
    bindRankPage(next);
    fitRankBlock(next);   // the same whole rows as it will have when shown, so the height does not jump on arrival
    next.dataset.mode = mode;
  }
  RankNav.stale = () => {
    if (motion) { missed = true; return; }
    nxt().dataset.mode = '';
    if (idle) idleStop(idle);
    idle = idleCall(() => { idle = 0; if (!motion && curScreen === 'ranking') fill(); });
  };
  const place = (el, x) => { el.style.transform = `translate3d(${x}px,0,0)`; };
  function paint(progress) {
    motion.progress = progress;
    const x = (position(rankMode) - progress) * motion.stride;
    place(cur(), x); place(nxt(), x + motion.side);
    tabs.style.setProperty('--rank-slide', progress);
    tabs.dataset.spot = progress < .5 ? 'week' : 'all';
  }
  // touchmove can fire faster than the screen draws: keep the last finger position, draw it on the next frame
  function paintSoon(progress) {
    motion.want = progress;
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (motion && !motion.settling) paint(motion.want); });
  }
  function prepare() {
    if (idle) { idleStop(idle); idle = 0; }
    fill();
    const origin = position(rankMode);
    motion = { mode: other(), stride: viewport.clientWidth + 8, settling: false, side: 0, pad: viewport.offsetHeight - cur().offsetHeight };   // pad: the room the viewport keeps under a page
    motion.side = origin === 0 ? motion.stride : -motion.stride;
    viewport.style.height = Math.max(cur().offsetHeight, nxt().offsetHeight) + motion.pad + 'px';   // neither page is cut off while both show
    nxt().hidden = false;
    viewport.classList.add('rank-moving');
    paint(origin);
  }
  function showTabs() {
    tabs.dataset.mode = tabs.dataset.spot = rankMode;
    for (const [id, mode] of [['#rkWeek', 'week'], ['#rkAll', 'all']]) {
      $(id).classList.toggle('on', rankMode === mode);
      $(id).setAttribute('aria-pressed', rankMode === mode);
    }
  }
  function finish(mode) {
    clearTimeout(motion.timer);
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    motion = null;
    const was = cur(), came = nxt();
    if (mode !== rankMode) {   // swap roles: the page shown stays as it is
      was.id = 'rankNext'; came.id = 'rankList';
      was.classList.add('rank-next'); came.classList.remove('rank-next');
      came.inert = false; came.removeAttribute('aria-hidden');
      was.inert = true; was.setAttribute('aria-hidden', 'true');
      came.dataset.mode = ''; was.dataset.mode = rankMode;
      rankMode = mode;
    }
    viewport.classList.remove('rank-moving', 'rank-settling');
    viewport.style.removeProperty('height'); viewport.style.removeProperty('--rank-ms');
    tabs.classList.remove('rank-settling');
    tabs.style.removeProperty('--rank-slide'); tabs.style.removeProperty('--rank-ms');
    cur().style.removeProperty('transform'); nxt().style.removeProperty('transform');
    nxt().hidden = true;
    showTabs();
    if (curScreen === 'ranking') setTimeout(() => { if (!motion && curScreen === 'ranking') rankSpotMe(cur(), rankMode); }, 150);   // the page arrived: its list glides to my row too
    if (missed || nxt().dataset.mode !== other()) { missed = false; if (curScreen === 'ranking') renderRanking(); }
  }
  function settle(commit) {
    if (!motion || motion.settling) return;
    const mode = commit ? motion.mode : rankMode, target = position(mode);
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    if (motion.want !== undefined) paint(motion.want);
    if (reduceMotion.matches || motion.progress === target) { finish(mode); return; }
    motion.settling = true;
    // the rest of the way: shorter when the finger already took most of it
    const ms = Math.round(150 + 170 * Math.abs(target - motion.progress));
    viewport.style.setProperty('--rank-ms', ms + 'ms'); tabs.style.setProperty('--rank-ms', ms + 'ms');
    viewport.getBoundingClientRect();   // the drag position is drawn before the glide starts (also on a direct tab tap)
    viewport.classList.add('rank-settling');
    tabs.classList.add('rank-settling');
    paint(target);
    viewport.style.height = (mode === rankMode ? cur() : nxt()).offsetHeight + motion.pad + 'px';   // ends exactly at the height it has at rest (no jump)
    motion.done = () => finish(mode);
    motion.timer = setTimeout(motion.done, ms + 80);
  }
  viewport.addEventListener('transitionend', e => {
    if (motion?.settling && e.target === cur() && e.propertyName === 'transform') motion.done();
  });
  function switchTab(mode) {
    if (mode === rankMode || motion) return;
    prepare();
    settle(true);
  }
  $('#rkWeek').onclick = () => switchTab('week');
  $('#rkAll').onclick = () => switchTab('all');

  function cancelTouch() { touch = null; settle(false); }
  viewport.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { cancelTouch(); return; }
    if (!motion && modalFree()) {
      const { identifier, clientX, clientY } = e.touches[0];
      touch = { identifier, clientX, clientY, horizontal: false, t: e.timeStamp, lastX: clientX, lastT: e.timeStamp, v: 0 };
    }
  }, { passive: true });
  viewport.addEventListener('touchmove', e => {
    if (!touch) return;
    if (e.touches.length !== 1) { cancelTouch(); return; }
    const moving = e.touches[0];
    if (moving.identifier !== touch.identifier) return;
    const dx = moving.clientX - touch.clientX, dy = moving.clientY - touch.clientY;
    if (!touch.horizontal) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { cancelTouch(); return; }
      if (Math.abs(dx) < 10 || Math.abs(dx) <= 1.5 * Math.abs(dy)) return;
      touch.horizontal = true;
    }
    const dt = e.timeStamp - touch.lastT;   // the finger's speed (px/ms), smoothed, for a flick
    if (dt > 0) touch.v = .7 * ((moving.clientX - touch.lastX) / dt) + .3 * touch.v;
    touch.lastX = moving.clientX; touch.lastT = e.timeStamp;
    const towardOther = rankMode === 'week' ? dx < 0 : dx > 0;
    if (!motion && towardOther) prepare();
    // past the last page the block only gives a little (rubber band) instead of stopping dead
    if (motion) {
      const raw = position(rankMode) - dx / motion.stride, lo = Math.min(0, raw), hi = Math.max(1, raw);
      paintSoon(raw < 0 ? lo / 4 : raw > 1 ? 1 + (hi - 1) / 4 : raw);
    }
  }, { passive: true });
  viewport.addEventListener('touchcancel', cancelTouch);
  viewport.addEventListener('touchend', e => {
    const start = touch;
    touch = null;
    if (e.touches.length) { settle(false); return; }
    if (!start?.horizontal) return;
    if (e.cancelable) e.preventDefault();
    if (!motion) return;
    const dir = position(motion.mode) - position(rankMode);   // +1: toward All-time
    const travel = ((motion.want ?? motion.progress) - position(rankMode)) * dir * motion.stride;
    const fresh = e.timeStamp - start.lastT < 100, speed = fresh ? -start.v * dir : 0;   // px/ms toward the other page
    // far enough, or a quick flick that way; a quick flick back keeps the page
    settle(curScreen === 'ranking' && modalFree() && (speed > .35 || (travel >= 24 && speed > -.35)));
  }, { passive: false });
}

// newVisit: the screen was just opened (show), not redrawn
function renderRanking(newVisit = false) {
  if ($('#rankViewport').classList.contains('rank-moving')) { RankNav.stale(); return; }   // drawn once the glide ends
  ensureId(); ensureWeek();
  raceNote(newVisit);   // news since the last look, my place, the week history (family/race.js)
  const tabs = $('#ranking .rk-tabs');
  tabs.dataset.mode = tabs.dataset.spot = rankMode;
  for (const [id, mode] of [['#rkWeek', 'week'], ['#rkAll', 'all']]) {
    $(id).classList.toggle('on', rankMode === mode);
    $(id).setAttribute('aria-pressed', rankMode === mode);
  }

  const bar = $('#circleBar');
  if (bar) { bar.innerHTML = circleBarHTML(); bindCircleBar(bar); }
  const rankList = $('#rankList'), keep = newVisit ? 0 : rankList.querySelector('.rl-scroll')?.scrollTop || 0;   // a new visit starts at the top and glides to my row
  const was = newVisit ? null : raceAt(rankList);   // how far the moves of this visit were (family/race.js)
  rankList.innerHTML = rankPageHTML(rankMode);
  bindRankPage(rankList);
  const rows = rankList.querySelector('.rl-scroll');
  fitRankBlock(rankList);
  if (rows) rows.scrollTop = keep;
  raceIntro(rankList, newVisit, was);   // the moves of a visit: the run along the track, the list gliding to my row (family/race.js)
  RankNav.stale();   // the other page is drawn again ahead, while the phone is idle
  const online = !!DB_URL;
  $('#rankName').innerHTML = avatarHTML(myEntry(0), 'ra small');
  $('#rankName').classList.toggle('framed', myEntry(0).frame !== 'none');
  $('#rankName').setAttribute('aria-label', tx('rankProfile'));
  $('#rankName').title = S.name || tx('pickName');

  if (online && (!S.lbOnlineAt || Date.now() - S.lbOnlineAt > 20000)) fetchOnline().then(ok => { if (ok && curScreen === 'ranking') renderRanking(); });
  if (online && rankWorld()) fetchWorld().then(ok => { if (ok && curScreen === 'ranking') renderRanking(); });   // at most every 5 minutes
  if (online && Date.now() - (sentCheckAt || 0) > 8000) { sentCheckAt = Date.now(); checkSentHearts().then(ch => { if (ch && curScreen === 'ranking') renderRanking(); }); }
}

/* The pink block scrolls its own rows. Its height (at most RL_MAX, whole rows) is what is left of the screen under the
   tile, so its rounded bottom always shows above the phone's bottom edge (2.01.3 on the owner's phone: the family
   buttons above it pushed it under the edge, and the last rows could not be reached without scrolling the page). */
const RL_MAX = 390, RL_ROW = 66, RL_GAP = 6;
function fitRankBlock(root) {   // root: the page to fit (#rankList, or the other page drawn ahead for the swipe); without it, both
  if (!root) { for (const id of ['#rankList', '#rankNext']) if ($(id)) fitRankBlock($(id)); return; }
  const page = $('#ranking > .scroll'), block = page && root.querySelector('.rank-block'), rows = block && block.querySelector('.rl-scroll');
  if (!rows || !page.clientHeight) return;
  const top = block.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop;
  const room = page.clientHeight - top - 16 - 14;   // 16: the block's padding and border, 14: its 3D edge and some air
  const n = Math.max(2, Math.floor((Math.min(room, RL_MAX) + RL_GAP) / RL_ROW));
  rows.style.maxHeight = Math.min(RL_MAX, n * RL_ROW - RL_GAP) + 'px';
  block.style.maxHeight = 'none';
}
addEventListener('resize', () => { if (typeof curScreen !== 'undefined' && curScreen === 'ranking') fitRankBlock(); });

/* The win screen's family box: your row starts where you stood before this win and climbs past
   the people you just overtook, while your points count up (owner, 2026-12-15: "I want the rising
   to show after the level in the popup"). The box is already drawn in its final order; this only
   moves the rows from their old places to their new ones. Calls done() when it has finished. */
// ready(go): the old places are set now, the climb waits until go() is called.
function animateFamClimb(box, { oldRank, newRank, oldPts, newPts, mode = 'week' }, done = () => { }, ready = null) {
  const rows = [...box.querySelectorAll('.fam-row')], me = box.querySelector('.fam-row.me');
  const mi = rows.indexOf(me);
  if (mi < 0) return done();
  const shown = v => mode === 'week' ? fmtN(v) : tx('levelWord', v);
  const meVal = me.querySelector('.points') || me.querySelector('.fr-val');
  const meRank = me.querySelector('.fr-rank');
  // the rows I passed that are on screen: right under mine now, one place higher before this win
  const victims = [];
  for (let j = mi + 1; j < rows.length && +rows[j].dataset.r <= oldRank; j++) victims.push(rows[j]);
  const v = victims.length, hidden = Math.max(0, oldRank - newRank - v);   // passed, but above the box
  const tops = rows.map(r => r.offsetTop), last = rows[rows.length - 1];
  tops.push(last.offsetTop + last.offsetHeight);
  const meH = tops[mi + 1] - tops[mi];
  const meAt = n => tops[mi + n + 1] - tops[mi + 1];   // my offset with n passed rows still above me (rows differ in height)
  const at = (el, y, glide = true) => { el.style.transition = glide ? 'transform .45s cubic-bezier(.3,1.3,.5,1)' : 'none'; el.style.transform = y ? `translateY(${y}px)` : ''; };
  // the old order: every passed row one slot up, mine under them
  victims.forEach((row, j) => { at(row, -meH, false); row.querySelector('.fr-rank').textContent = medal(+row.dataset.r - 1); });
  at(me, meAt(v), false);
  me.style.position = 'relative'; me.style.zIndex = 2;
  meRank.textContent = medal(oldRank);
  if (meVal) meVal.textContent = shown(oldPts);
  void box.offsetHeight;   // the old places are drawn before anything glides
  let k = 0, stopped = false;
  const stepTime = v ? Math.max(380, Math.min(650, 2000 / v)) : 0;
  const finish = () => {
    if (stopped) return;
    at(me, 0); me.style.transform = '';
    meRank.textContent = medal(newRank);
    if (meVal) { meVal.textContent = shown(newPts); meVal.classList.add('climb-pts'); }
    if (newRank < oldRank) { me.classList.add('glow'); Sound.rankUp(); buzz([30, 50, 30, 50, 60]); }
    done();
  };
  const step = () => {
    if (stopped) return;
    if (k >= v) return finish();
    k++;
    const victim = victims[v - k];                        // the row right above mine
    at(victim, 0); victim.querySelector('.fr-rank').textContent = medal(+victim.dataset.r);
    at(me, meAt(v - k));
    me.style.transform += ' scale(1.04)';
    meRank.textContent = medal(oldRank - hidden - k);
    if (meVal) meVal.textContent = shown(Math.round(oldPts + (newPts - oldPts) * k / v));
    Sound.pass(k); buzz(15);
    const r = me.getBoundingClientRect(); FX.burst(r.left + r.width * 0.15, r.top + r.height / 2, 10);
    setTimeout(step, stepTime);
  };
  // no one passed on screen: the points still count up on my row
  const go = () => { if (!v && meVal && newPts !== oldPts) {
    const t0 = performance.now(), dur = 700;
    const tick = now => {
      if (stopped) return;
      const f = Math.min(1, (now - t0) / dur);
      meVal.textContent = shown(Math.round(oldPts + (newPts - oldPts) * f));
      if (f < 1) requestAnimationFrame(tick); else finish();
    };
    requestAnimationFrame(tick);
  } else step(); };
  if (ready) ready(go); else go();
  return () => { stopped = true; };
}

/* The dopamine moment: your row climbs past the people you just overtook. */
function showClimb(oldPts, newPts, then, mode = 'all') {
  const before = ranking(oldPts, mode), after = ranking(newPts, mode);
  const oldRank = before.findIndex(e => e.me) + 1, newRank = after.findIndex(e => e.me) + 1;
  const passed = after.slice(newRank, oldRank);          // the people you overtook (closest last)
  const above = after[newRank - 2];                       // the next target
  const show = passed.slice(-3);                          // animate at most 3 overtakes (fits on the screen)
  const rows = [...(above ? [above] : []), ...show];
  const RH = 46;
  const startIdx = (above ? 1 : 0) + show.length;         // where your row starts (below the others)
  const offset = passed.length - show.length;             // overtakes too far up to animate
  // rank shown on a row: before being overtaken it is one place higher than at the end
  const rankOf = (k, done) => {
    if (above && k === 0) return newRank - 1;
    const j = k - (above ? 1 : 0);
    const finalRank = newRank + offset + j + 1;
    return done ? finalRank : finalRank - 1;
  };
  openModal(`<h2>${tx(mode === 'week' ? 'climbWeek' : 'climbAll')}</h2>
    <div class="climb" style="height:${(rows.length + 1) * RH}px">
      ${rows.map((e, k) => `<div class="rrow crow${isFam(e) ? ' fam' : ''}" data-k="${k}" style="transform:translateY(${k * RH}px)">${rowHTML(e, rankOf(k, false), mode)}</div>`).join('')}
      <div class="rrow me crow" id="meRow" style="transform:translateY(${startIdx * RH}px)">${rowHTML(myEntry(oldPts, mode), oldRank, mode)}</div>
    </div>
    <div class="climb-msg" id="climbMsg">&nbsp;</div>
    <button class="big-btn play" id="clOk"><span class="bb-text"><b>${tx('next')}</b></span></button>`, false, null, 'compact');
  let stopped = false;   // tapping "Verder" early stops the animation cleanly
  $('#clOk').onclick = () => { stopped = true; closeModal(); then(); };
  const me = $('#meRow');
  const rowsEls = [...document.querySelectorAll('.crow[data-k]')];
  let pos = startIdx, k = 0;
  const steps = show.length;
  const stepTime = Math.max(380, Math.min(650, 2400 / Math.max(1, steps)));
  function step() {
    if (stopped) return;
    if (k >= steps) return finish();
    const victimIdx = startIdx - 1 - k;                  // the row right above you
    const victim = rowsEls[victimIdx];
    pos--; k++;
    me.style.transform = `translateY(${pos * RH}px) scale(1.04)`;
    victim.style.transform = `translateY(${(victimIdx + 1) * RH}px)`;
    victim.querySelector('.rk').textContent = medal(rankOf(victimIdx, true));
    const rank = oldRank - (passed.length - show.length) - k;
    me.querySelector('.rk').textContent = medal(rank);
    const pts = Math.round(oldPts + (newPts - oldPts) * k / steps);
    me.querySelector('.rp').textContent = mode === 'week' ? fmtN(pts) : tx('levelWord', pts);
    Sound.pass(k); buzz(15);
    const r = me.getBoundingClientRect(); FX.burst(r.left + r.width * 0.15, r.top + r.height / 2, 10);
    setTimeout(step, stepTime);
  }
  function finish() {
    if (stopped || !$('#climbMsg')) return;
    me.style.transform = `translateY(${pos * RH}px)`;
    me.querySelector('.rp').textContent = mode === 'week' ? fmtN(newPts) : tx('levelWord', newPts);
    me.querySelector('.rk').textContent = medal(newRank);
    me.classList.add('glow');
    Sound.rankUp(); FX.confetti(); buzz([30, 50, 30, 50, 60]);
    const n = passed.length;
    const who = n === 1 ? tx('passedOne', esc(passed[0].name)) : tx('passedMany', n);
    const gap = mode === 'week' ? tx('points', fmtN(above ? above.points - newPts + 1 : 0)) : (above ? tx('levelsN', above.level - newPts + 1) : '');
    const nxt = above ? `<br><small>${tx('gapTo', gap, above.avatar + ' ' + esc(above.name))}</small>` : `<br><small>${tx('onTop')}</small>`;
    const wk = mode === 'week' ? `<br><small>${tx('weekEnds', weekLeftText())}</small>` : '';
    $('#climbMsg').innerHTML = `<span class="climb-up">#${oldRank} → #${newRank} ⬆</span><br>${who}${nxt}${wk}`;
  }
  setTimeout(() => { if (!stopped) step(); }, 650);
}
