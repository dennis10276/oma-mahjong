// uses: core/*, lang, shop/*, figure/figure, figure/wardrobe, welcome/welcome (otherPopup)
/* Omajong — earning a piece for the figure is a moment (owner, 2026-12-18: "avatars and the dress-up figure ... now").
   Before, the win that earned a piece said nothing: the piece only showed up for whoever opened Winkel > Avatars and the
   right tab. Now:
   - after a win (the rewards after the win screen) or on the home screen: "Nieuw voor je poppetje!" with my own figure
     wearing the piece, how it was earned, and one button that puts it on (and makes the figure my picture);
   - a player from before this update, who earned pieces without ever being told, gets ONE pop-up for all of them
     (more than FIG_NEWS.show pieces at once), never a row of pop-ups;
   - the win screen says which piece is close ("Nog 2 levels: ...", only within FIG_NEWS.near levels);
   - the wardrobe shows the next piece of each route ("Volgende voor jou") with a bar.
   S.figSeen = the ids of earned pieces the player has been told about. Nothing here is uploaded or needs a rule. */
'use strict';

const FIG_NEWS = { near: 3, show: 4, chips: 7 };   // close = within 3 levels; up to 4 new pieces are named (the dragon set), more = one summary; chips in the summary

const figLevelOf = kind => kind === 'sun' ? (typeof sunLevel === 'function' ? sunLevel() : 1) : S.level;
// the pieces that are mine by playing (route levels, week wins, the Familiepas) and that I was never told about; best first
function figNewsList() {
  if (typeof SHOP_CATALOG === 'undefined' || !S || !S.owned) return [];
  const seen = Array.isArray(S.figSeen) ? S.figSeen : [];
  return SHOP_CATALOG.fig.filter(it => (it.earnOnly || it.pass) && !seen.includes(it.id) && figOwns(it)).sort((a, b) => figPieceRank(b) - figPieceRank(a));
}
const figNewsDue = () => figNewsList().length > 0;
// take them: told from now on (also when the pop-up is closed without a tap)
function figNewsTake() {
  const list = figNewsList();
  if (!list.length) return list;
  syncEarnedFig();
  S.figSeen = (Array.isArray(S.figSeen) ? S.figSeen : []).concat(list.map(it => it.id));
  save();
  return list;
}
// the best new piece per slot, as it would be worn together
const figBestPerSlot = list => { const by = {}; for (const it of list) if (!by[it.slot]) by[it.slot] = it; return Object.values(by); };
const figWearing = pieces => ({ ...myFig(), ...Object.fromEntries(pieces.map(it => [it.slot, it.piece])) });

// the next piece of a route that I do not have yet, and how many levels to go: { it, left, at, now } or null
function figNext(kind) {
  const now = figLevelOf(kind);
  const it = SHOP_CATALOG.fig.filter(x => x[kind] && !figOwns(x) && !figSoon(x)).sort((a, b) => a[kind] - b[kind])[0];   // (not the pieces of levels that are not open yet)
  return it ? { it, kind, at: it[kind], now, left: Math.max(1, it[kind] + 1 - now) } : null;
}
// the wardrobe's strip "Volgende voor jou": one card per route, a tap goes to that piece's own card
function figNextHTML() {
  const list = ['sun', 'steep'].map(figNext).filter(Boolean);
  if (!list.length) return '';
  const f = myFig();
  return `<div class="fig-next"><h4>${tx('figNextLbl')}</h4><div class="fig-next-row">${list.map(n =>
    `<button class="fig-nx ${n.kind}" data-fignext="${n.it.id}"><span class="fig-pv">${figPieceSVG(f, n.it)}</span><span class="fig-nx-tx"><b>${esc(figName(n.it))}</b>
      <small>${n.kind === 'sun' ? '🌻' : '⛰️'} ${tx('figLeft', n.left)}</small><span class="goal-bar"><i style="width:${Math.max(6, Math.min(96, Math.round(100 * n.now / (n.at + 1))))}%"></i></span></span></button>`).join('')}</div></div>`;
}
// one line on the win screen: a piece of the route just played is close (the piece just earned comes as the pop-up after it)
function figNearHTML(kind) {
  if (!kind || typeof SHOP_CATALOG === 'undefined') return '';
  const n = figNext(kind);
  if (!n || n.left > FIG_NEWS.near) return '';
  return `<div class="win-fig" id="wFig"><span class="fig-pv">${figPieceSVG(myFig(), n.it)}</span><span>${tx('figNear', n.left, esc(figName(n.it)))}</span></div>`;
}

/* The pop-up. One to three pieces: each named with how it was earned, the figure wears them, "Aantrekken".
   More (the catch-up of a player from before this update): a count, the best ones as chips, and the wardrobe. */
function showFigNews(list, then) {
  if (!list || !list.length) { if (then) then(); return; }
  const many = list.length > FIG_NEWS.show, wear = figBestPerSlot(list), f = figWearing(wear);
  const steep = list.some(it => it.steep || it.weeks);
  const names = many ? '' : list.map(it => `<div class="fn-item"><b>${esc(figName(it))}</b><small>${figWhy(it)}</small></div>`).join('');
  const chips = many ? `<div class="fn-chips">${list.slice(0, FIG_NEWS.chips).map(it => `<span class="fig-wp${it.weeks ? ' weeks' : it.steep ? ' steep' : it.sun ? ' sun' : ''}"><span class="fig-pv">${figPieceSVG(f, it)}</span></span>`).join('')}</div>` : '';
  // what comes next on the route of the newest piece: the chain goes on
  const kind = list[0].steep ? 'steep' : list[0].sun ? 'sun' : '', nx = !many && kind ? figNext(kind) : null;
  // the last piece there is on the steep route for now: say that more comes with the new levels
  const topNow = !many && kind === 'steep' && !nx && SHOP_CATALOG.fig.some(x => figSoon(x) && !figOwns(x));
  const done = how => { logEvt('fig_new', { n: list.length, a: how, id: list[0].id }); };
  let acted = false;
  Sound.unlock(); FX.confetti(); buzz([20, 40, 20, 40, 40]);
  openModal(`<div class="fn-kick">${many ? '🎁' : '✨'}</div><h2>${many ? tx('figNewsCatch', list.length) : list.length > 1 ? tx('figNewsMany', list.length) : tx('figNewsOne')}</h2>
    <div class="fn-stage${steep ? ' steep' : ''}">${Figure.figureSVG({ ...f, face: 'smile' })}</div>
    ${many ? `<p class="fn-sub">${tx('figNewsCatchSub')}</p>${chips}` : `<div class="fn-list">${names}</div>`}
    ${nx ? `<p class="fn-next">${tx('figNewsNext', esc(figName(nx.it)), nx.left)}</p>` : topNow ? `<p class="fn-next">${tx('figNewsTop')}</p>` : ''}
    <button class="big-btn play" id="fnWear"><span class="bb-text"><b>${tx(many || list.length > 1 ? 'figWearAll' : 'figWear')}</b></span></button>
    <div class="win-links">${many ? `<button class="link-btn" id="fnSee">${tx('figSeeAll')}</button>` : ''}<button class="link-btn" id="fnLater">${tx('notNow')}</button></div>`,
    true, () => { if (!acted) done('close'); if (then) then(); });
  $('#fnWear').onclick = () => {
    acted = true;
    S.fig = figWearing(wear); S.figOn = true;
    save(); pushScore(); done('wear'); Sound.select();
    closeModal(); toast(tx('figWornToast'), 1600);
  };
  $('#fnLater').onclick = () => { acted = true; done('later'); closeModal(); };
  // "Bekijk mijn kast" leaves whatever was to follow (after a win: the next level), like the seat news does
  if ($('#fnSee')) $('#fnSee').onclick = () => { acted = true; done('see'); modalOnClose = null; closeModal(); shopTab = 'avatars'; show('shop'); };
}

Object.assign(TEXT, {
  figNewsOne: ['Nieuw voor je poppetje!', 'New for your figure!'],
  figNewsMany: [n => `${n} nieuwe stukken voor je poppetje!`, n => `${n} new pieces for your figure!`],
  figNewsCatch: [n => `${n} stukken voor je poppetje!`, n => `${n} pieces for your figure!`],
  figNewsCatchSub: ['Verdiend met alles wat je al gehaald hebt. Dit zijn de mooiste.', 'Earned with everything you have won so far. These are the best ones.'],
  figNewsNext: [(name, k) => `Volgende: <b>${name}</b>, nog ${k} ${k === 1 ? 'level' : 'levels'}`, (name, k) => `Next: <b>${name}</b>, ${k} more ${k === 1 ? 'level' : 'levels'}`],
  figNewsTop: ['Het mooiste dat er nu is. Nieuwe levels brengen nog mooiers.', 'The best there is for now. New levels will bring even better.'],
  figWear: ['Aantrekken', 'Put it on'], figWearAll: ['Alles aantrekken', 'Put it all on'],
  figSeeAll: ['Bekijk mijn kast', 'See my wardrobe'],
  figWornToast: ['Staat je goed! 😎', 'Looks good on you! 😎'],
  figNextLbl: ['Volgende voor jou', 'Next for you'],
  figLeft: [k => `nog ${k} ${k === 1 ? 'level' : 'levels'}`, k => `${k} more ${k === 1 ? 'level' : 'levels'}`],
  figNear: [(k, name) => `Nog ${k} ${k === 1 ? 'level' : 'levels'}: <b>${name}</b> voor je poppetje`, (k, name) => `${k} more ${k === 1 ? 'level' : 'levels'}: <b>${name}</b> for your figure`],
});
