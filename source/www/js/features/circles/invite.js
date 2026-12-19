// uses: core/*, rules, lang, family/*, circles/circles, circles/screen, figure/*, welcome/welcome (otherPopup)
/* Omajong — families that grow (owner, 19 Dec 2026: "We need players to want to create their own families and mostly
   invite more people", then "update privacy page and ok" on the proposal of that day):
   - Lege plekken: the family ranking ends with the free places and an invite button ("Wie mist er nog?"); the win
     screen's family box shows the same row while a normal family has room (not a big Familiepas+ family, never grandma mode).
   - Doorgeven: the player who came in through an invite hears that a family of their own gives the family that brought
     them 2 places (the bonus of Circles.bonusWrite, which was real but never told); a week after joining the win screen
     asks once; the family panel says when it happened; a full family is no dead end.
   - The inviter hears it: "Sanne speelt nu mee!" on the next start, with a heart, and the first one ever brings the
     earned piece Welkomstbloemen. The family news says "Sanne doet mee" for everyone.
   - Samen een weekdoel: 300 points per player, up to 4 players; reached, everyone gets a chest on Monday. The bar never
     names who did not play.
   Nothing here locks anything, counts down, or asks after a loss. */
'use strict';

Object.assign(TEXT, {
  seatsFree: [n => `Nog ${n} ${pl(n, 'plek', 'plekken')} vrij`, n => `${n} ${pl(n, 'place', 'places')} free`],
  seatsShort: [n => `${n} ${pl(n, 'plek', 'plekken')} vrij`, n => `${n} ${pl(n, 'place', 'places')} free`],
  seatsWho: ['Wie mist er nog?', 'Who is missing?'],
  seatsInvite: ['📨 Uitnodigen', '📨 Invite'],
  // Doorgeven
  passOnSeat: [(f, by) => by ? `🎁 Maak je er een, dan krijgt <b>${f}</b>, waar ${by} je uitnodigde, er als bedankje 2 plekken bij.` : `🎁 Maak je er een, dan krijgt <b>${f}</b>, die jou uitnodigde, er als bedankje 2 plekken bij.`,
    (f, by) => by ? `🎁 Make one and <b>${f}</b>, where ${by} invited you, gets 2 extra places as a thank-you.` : `🎁 Make one and <b>${f}</b>, who invited you, gets 2 extra places as a thank-you.`],
  passOnTitle: ['Maak ook je eigen familie', 'Make your own family too'],
  passOnSub: [f => `Met wie jij wilt · ${f} krijgt er 2 plekken bij`, f => `With whoever you like · ${f} gets 2 extra places`],
  bonusOne: [n => `🎁 ${n} begon een eigen familie: <b>+2 plekken</b>`, n => `🎁 ${n} started a family of their own: <b>+2 places</b>`],
  bonusMany: [(k, n) => `🎁 ${k} ${pl(k, 'speler begon', 'spelers begonnen')} een eigen familie: <b>+${n} ${pl(n, 'plek', 'plekken')}</b>`, (k, n) => `🎁 ${k} ${pl(k, 'player', 'players')} started a family of their own: <b>+${n} ${pl(n, 'place', 'places')}</b>`],
  fullOwnLater: [n => `Of begin je eigen familie: een jaar gratis zodra je level ${n} haalt.`, n => `Or start your own family: free for a year once you win level ${n}.`],
  fullOwnFree: ['Of begin je eigen familie: een jaar gratis.', 'Or start your own family: free for a year.'],
  fullOwn: ['Of begin je eigen familie.', 'Or start your own family.'],
  fullOwnBtn: ['➕ Eigen familie maken', '➕ Make your own family'],
  // the family panel (owner, 19 Dec 2026: "These buttons and text could use a rework")
  seatYou: [n => `Jij bent speler ${n} van de eerste 250`, n => `You are player ${n} of the first 250`],
  circleCodeShort: ['🔑 Code', '🔑 Code'],
  circleLeaveShort: ['🚪 Familie verlaten', '🚪 Leave family'],
  // the inviter hears it
  joinedTitle: [n => `${n} speelt nu mee!`, n => `${n} is playing now!`],
  joinedText: [(n, f) => `${n} kwam via jouw uitnodiging in <b>${f}</b>.`, (n, f) => `${n} joined <b>${f}</b> through your invite.`],
  joinedMany: [(n, f) => `${n} kwamen via jouw uitnodiging in <b>${f}</b>.`, (n, f) => `${n} joined <b>${f}</b> through your invite.`],
  joinedPiece: ['Nieuw voor je poppetje: Welkomstbloemen', 'New for your figure: Welcome flowers'],
  joinedPieceSub: ['Voor de eerste die via jou meedoet', 'For the first person who joins through you'],
  joinedHeart: [n => `💛 Stuur ${n} een hartje`, n => `💛 Send ${n} a heart`],
  joinedOk: ['Mooi!', 'Lovely!'],
  news_join: [n => `${n} doet mee`, n => `${n} joined`],
  how_invite: ['Iemand doet mee via jouw uitnodiging', 'Someone joins through your invite'],
  figInvite: ['Iemand doet mee via jou', 'Someone joins through you'],
  figWhyInvite: ['Iemand deed mee via jouw uitnodiging', 'Someone joined through your invite'],
  // Samen een weekdoel
  goalTitle: ['👪 Samen deze week', '👪 Together this week'],
  goalShort: ['👪 Samen', '👪 Together'],
  goalOf: [(a, b) => `${a} / ${b} pt`, (a, b) => `${a} / ${b} pt`],
  goalText: [n => `Halen jullie samen ${n} punten, dan krijgt iedereen maandag een kist.`, n => `Reach ${n} points together and everyone gets a chest on Monday.`],
  goalDone: ['Gehaald! Maandag krijgt iedereen een kist.', 'Done! Everyone gets a chest on Monday.'],
  goalChestTitle: ['Samen gehaald!', 'Done together!'],
  goalChestText: [f => `${f} haalde vorige week samen het weekdoel. Dit is jouw kist.`, f => `${f} reached the week goal together last week. This is your chest.`],
});

const FAM_GROW = {
  winSeatsMax: 7,     // the win screen's empty row: up to 7 free places (a family of 8 with only its maker); a big family only on the ranking
  passOnDays: 7,      // the win screen asks an invited player to start a family of their own a week after joining (once)
  joinNewsDays: 3,    // a join older than this (before this update, or while away) is still told, but not older
  goalPer: 300,       // the family week goal: 300 points per player ...
  goalUpTo: 4,        // ... counted up to 4 players (2 players 600, 4 or more 1200)
};

// ---------- Lege plekken ----------
// the free places of the family on screen; 0 = say nothing (no family, the test family, asleep, grandma mode, full)
function freeSeats(c = curCircle()) {
  if (!circlesOn() || !c || c.kind === 'legacy' || careMode() || rankWorld()) return 0;
  if (circleState(c).id === 'sleeping') return 0;
  return Math.max(0, Circles.capOf(c) - Circles.count(c));
}
const seatsRowHTML = () => {
  const n = freeSeats();
  return n ? `<div class="empty-seats"><span class="es-ico" aria-hidden="true">🪑</span><span class="es-t"><b>${tx('seatsFree', n)}</b><small>${tx('seatsWho')}</small></span><button class="go" id="rkSeatsInvite">${tx('seatsInvite')}</button></div>` : '';
};
// the same row in the win screen's family box, smaller; only for a family with few free places
function winSeatsRow(box) {
  const n = freeSeats();
  if (!box || !n || n > FAM_GROW.winSeatsMax) return box;
  const row = `<div class="fam-seat"><span class="fr-rank" aria-hidden="true">🪑</span><span class="fr-name">${tx('seatsShort', n)}<small class="fr-sub">${tx('seatsWho')}</small></span><span class="fr-val"><button class="fs-go" id="wSeatsInvite">${tx('seatsInvite')}</button></span></div>`;
  return box.replace(/<\/div>$/, row + '</div>');
}
function bindSeats(root) {
  const b = root && root.querySelector('#rkSeatsInvite');
  if (b) b.onclick = () => { const cid = curCircleId(); logEvt('seats_invite', { at: 'ranking' }); shareInvite(cid, circleData.list[cid]); };
}

// ---------- Doorgeven ----------
// the family I came into through someone's invite, which gets the +2 places when I start my own (Circles.bonusWrite)
function bonusFrom() {
  const cid = myCircleIds().find(id => { const c = circleData.list[id]; return c && c.kind !== 'legacy' && c.owner !== S.pid && c.members?.[S.pid]?.via && !c.bonus?.[S.pid]; });
  return cid ? { cid, c: circleData.list[cid] } : null;
}
// who invited me there (kept when I joined, circles/screen.js offerInvite); '' when not known
const invitedBy = cid => (S.invitedBy && S.invitedBy[cid]) || '';
// the line in "Jij bent speler 15!" (showSeatNews): only when a family of my own would really give places
function passOnSeatLine() {
  const from = bonusFrom();
  if (!from || ownFamilies().length || (Number(from.c.cap) || Circles.CIRCLES.cap) + Circles.CIRCLES.bonus > Circles.CIRCLES.maxCap) return '';
  return `<p class="bonus-line">${tx('passOnSeat', esc(from.c.name || ''), esc(invitedBy(from.cid)))}</p>`;
}
// after a win: once, a week after joining, "Maak ook je eigen familie" (familyWinPromo asks this first)
function passOnPromo() {
  if (S.passOnAsked || ownFamilies().length) return '';
  const from = bonusFrom();
  const joined = from && Number(from.c.members[S.pid].t) || 0;
  if (!from || !joined || Date.now() - joined < FAM_GROW.passOnDays * 864e5) return '';
  S.passOnAsked = Date.now(); save();
  logEvt('passon_ask', { cid: from.cid });
  return famPromoBtn('new', '🌻', tx('passOnTitle'), tx('passOnSub', esc(from.c.name || '')));
}
// the family panel: the places this family got because players from it started their own
function bonusLineHTML(c) {
  const got = c && c.bonus ? Object.keys(c.bonus) : [];
  const places = c ? Math.max(0, (Number(c.cap) || Circles.CIRCLES.cap) - Circles.CIRCLES.cap) : 0;
  if (!got.length || !places) return '';
  const name = got.length === 1 && c.members?.[got[0]]?.name;
  return `<p class="bonus-line">${got.length === 1 && name ? tx('bonusOne', esc(name)) : tx('bonusMany', got.length, places)}</p>`;
}
// a full family: not a dead end, a family of one's own instead
function fullOwnHTML() {
  if (ownFamilies().length || hasPlus()) return '';
  const note = Circles.giftSeat(circleData.f) && !circleData.f.free ? tx('fullOwnFree')
    : freeFamilyLaunch() && !circleData.f.of ? tx('fullOwnLater', Circles.CIRCLES.seatLevel) : tx('fullOwn');
  return `<p class="note">${note}</p><button class="big-btn play" id="ivOwn"><span class="bb-text"><b>${tx('fullOwnBtn')}</b></span></button>`;
}

// ---------- the inviter hears it ----------
// players who joined one of my families with one of my invite codes and that I was not told about yet
function joinedNews() {
  const codes = new Set(Object.values(S.circleCodes || {}));
  if (!codes.size) return [];
  const told = S.joinTold || {}, since = Date.now() - FAM_GROW.joinNewsDays * 864e5, out = [];
  for (const [cid, c] of Object.entries(circleData.list || {})) {
    if (!c || c.kind === 'legacy') continue;
    for (const [pid, m] of Object.entries(c.members || {})) {
      if (pid === S.pid || told[pid] || !m || !codes.has(m.via) || isBlocked(pid)) continue;
      if ((Number(m.t) || 0) < since) continue;
      out.push({ pid, cid, name: String(m.name || '?').slice(0, 24), fam: c.name || '' });
    }
  }
  return out;
}
const joinNewsDue = () => circlesOn() && joinedNews().length > 0;
function showJoinNews(then) {
  const list = joinedNews();
  if (!list.length) { if (then) then(); return false; }
  const told = { ...(S.joinTold || {}) };
  for (const j of list) told[j.pid] = Date.now();
  const first = !S.invJoined;
  S.joinTold = told; S.invJoined = (Number(S.invJoined) || 0) + list.length; save();
  logEvt('invite_joined_seen', { n: list.length });
  const one = list[0], names = list.map(j => esc(j.name));
  const piece = first && SHOP_CATALOG.fig.find(it => it.invite);
  if (piece) S.figSeen = (Array.isArray(S.figSeen) ? S.figSeen : []).concat(piece.id);   // told here, not again by figure/news.js
  const f = piece && typeof myFig === 'function' && myFig();
  openModal(`<div class="fn-kick">🎉</div><h2>${tx('joinedTitle', list.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1])}</h2>
    <p>${list.length === 1 ? tx('joinedText', names[0], esc(one.fam)) : tx('joinedMany', list.length, esc(one.fam))}</p>
    ${piece && f ? `<div class="fn-stage">${Figure.figureSVG({ ...f, hand: piece.piece, face: 'smile' })}</div>
      <div class="fn-list"><div class="fn-item"><b>${tx('joinedPiece')}</b><small>${tx('joinedPieceSub')}</small></div></div>` : ''}
    ${!isBlocked(one.pid) && !sentToday(one.pid) ? `<button class="big-btn play" id="jnHeart"><span class="bb-text"><b>${tx('joinedHeart', esc(one.name))}</b></span></button>` : ''}
    <div class="win-links"><button class="link-btn" id="jnOk">${tx('joinedOk')}</button></div>`, true, then);
  $('#jnOk').onclick = closeModal;
  if ($('#jnHeart')) $('#jnHeart').onclick = () => { modalOnClose = null; closeModal(); sendHeart(one.pid, one.name); };
  if (piece && f) { Sound.trophy(); FX.confetti(); }
  return true;
}
// the family news (family/race.js raceNote): who joined the family on screen today
function circleJoinNews(today) {
  const c = curCircle();
  if (!c || c.kind === 'legacy' || rankWorld()) return [];
  return Object.entries(c.members || {}).filter(([pid, m]) => pid !== S.pid && m && Number(m.t) > 0 && dkey(new Date(Number(m.t))) === today && Number(m.t) > (Number(c.t) || 0) + 1000)
    .map(([pid, m]) => ({ k: 'join', id: pid, n: String(m.name || '?').slice(0, 24) }));
}

// ---------- Samen een weekdoel ----------
const famGoalOf = n => FAM_GROW.goalPer * Math.min(Math.max(n, 1), FAM_GROW.goalUpTo);
function famGoalOn(c = curCircle()) {
  return !!c && circlesOn() && !rankWorld() && Circles.count(c) >= 2 && circleState(c).id !== 'sleeping';
}
function famGoalHTML() {
  const c = curCircle();
  if (!famGoalOn(c)) return '';
  const list = ranking(undefined, 'week').filter(e => !e.bot);
  if (list.length < 2) return '';
  const goal = famGoalOf(list.length), sum = list.reduce((s, e) => s + (Number(e.points) || 0), 0), done = sum >= goal;
  // a marker for each player where their points end, most points first; someone without points has no marker (never named)
  let run = 0;
  const marks = list.filter(e => e.points > 0).sort((a, b) => b.points - a.points).map(e => {
    run += e.points;
    return `<span class="pp" style="left:${Math.min(100, run / goal * 100).toFixed(1)}%">${esc(e.avatar || '🙂')}</span>`;
  }).join('');
  // one slim row (owner, 19 Dec 2026: "The weekdoel is taking too much space"): the word, the bar with the family on it,
  // the sum; what it gives is said when it is tapped (famGoalTell), not in a line of its own
  const of = tx('goalOf', fmtN(Math.min(sum, goal * 9)), fmtN(goal));
  return `<button class="fam-goal${done ? ' done' : ''}" id="rkGoal" data-goal="${goal}" aria-label="${tx('goalTitle')} · ${of}"><span class="fg-h">${tx('goalShort')}</span>
    <span class="fg-bar"><i style="width:${Math.min(100, sum / goal * 100).toFixed(1)}%"></i>${marks}<span class="end" aria-hidden="true">🎁</span></span><small>${of}</small></button>`;
}
// a tap on the goal says what it is for (the line that used to sit under the bar)
function famGoalTell(b) {
  if (!b) return;
  b.onclick = () => toast(b.classList.contains('done') ? tx('goalDone') : tx('goalText', fmtN(Number(b.dataset.goal) || 0)), 3200);
}
// last week's goal of each of my families, from the cards: a card not played this week still holds last week (wk),
// one that was holds it in prevWk
function lastWeekGoal() {
  const last = new Date(); last.setDate(last.getDate() - 7);
  const lw = weekInfo(last).id;
  if (S.famGoalPaid === lw) return null;
  for (const [cid, c] of Object.entries(circleData.list || {})) {
    if (!c || Circles.count(c) < 2 || circleState(c).id === 'sleeping') continue;
    const ms = Object.entries(c.members || {}).filter(([pid]) => !pid.startsWith('test-') || S.pid.startsWith('test-'));
    if (ms.length < 2) continue;
    const pts = ms.reduce((s, [pid, m]) => s + (pid === S.pid ? (S.prevWk && S.prevWk.id === lw ? Number(S.prevWk.pts) || 0 : S.wk && S.wk.id === lw ? Number(S.wk.pts) || 0 : 0)
      : m.wk === lw ? Number(m.wkPts) || 0 : m.prevWk === lw ? Number(m.prevWkPts) || 0 : 0), 0);
    if (pts >= famGoalOf(ms.length)) return { cid, name: c.name || '', week: lw };
  }
  return null;
}
const famGoalChestDue = () => circlesOn() && !!lastWeekGoal();
function showFamGoalChest(then) {
  const g = lastWeekGoal();
  if (!g) { if (then) then(); return false; }
  S.famGoalPaid = g.week;
  const coins = SHOP_RULES.chest.coins;
  ShopEconomy.addCoins(S, coins, { src: 'famgoal' });
  save(); pushScore();
  logEvt('famgoal_chest', { cid: g.cid, coins });
  Sound.trophy(); FX.confetti();
  openModal(`<div class="chest-open"><span class="lid">🎁</span></div><h2>${tx('goalChestTitle')}</h2><p>${tx('goalChestText', esc(g.name))}</p>
    <div class="chest-loot"><div>🪙<b>+${coins}</b><small>${tx('coinsWord')}</small></div></div>
    <button class="big-btn play" id="fgOk"><span class="bb-text"><b>${tx('hooray')}</b></span></button>`, true, then);
  $('#fgOk').onclick = closeModal;
  return true;
}
