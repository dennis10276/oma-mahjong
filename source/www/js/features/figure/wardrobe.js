// uses: core/*, rules, lang, shop/*, family/profile, family/ranking, figure/figure
/* Omajong — the dressable figure in the game (route B, owner 2026-12-16; design source/analysis/avatars.md):
   the wardrobe on the shop's Avatars tab, earning pieces on the routes and with week wins, the figure's head in every
   avatar ring, a player's card with the whole figure and a showcase, and the figures on the week podium.
   S.fig = { base, skin, hair, outfit, hat, glasses, hand, pet, shoes, back }; S.figOn = the figure is my picture (else the emoji).
   Others see it through scores/<pid>/fig (Figure.encodeFig). */
'use strict';

const FIG_DEFAULT = { base: 'oma', skin: 's1', hair: '', outfit: 'tulip', hat: 'none', glasses: '', hand: 'none', pet: 'none', shoes: 'normal', back: 'none' };
// the slots in the wardrobe, in order; `free` slots have no shop items (every choice is free)
const FIG_TABS = [
  { slot: 'base', ico: '🧍', free: true }, { slot: 'skin', ico: '✋', free: true }, { slot: 'hair', ico: '💇', free: true },
  { slot: 'outfit', ico: '👕' }, { slot: 'hat', ico: '👒' }, { slot: 'glasses', ico: '👓' },
  { slot: 'hand', ico: '☕' }, { slot: 'shoes', ico: '👟' }, { slot: 'pet', ico: '🐱' }, { slot: 'back', ico: '🎒' },
];
let figSlot = 'base';

const figItem = id => findCatalogItem('fig', id);
const figItemOf = (slot, piece) => SHOP_CATALOG.fig.find(x => x.slot === slot && x.piece === piece) || null;
const figName = it => isEn() ? it.en : it.nl;
// earned: the steep route (the family levels, S.level), the sunny route, week wins, or the Familiepas
// the developer (the dashboard's switch "Ontwikkelaar", S.cfg.dev): wears the level 999 set (the catalog's `dev` pieces)
// without level 999, and has every coin piece without paying (ShopEconomy.devOwns). Everything else that is earned
// stays earned (owner, 2026-12-18: "only coins items free. Earned still earned"). figEarned is the real rule.
const figDev = () => !!(S.cfg && S.cfg.dev === true);
const figByDev = it => !!(it && it.dev && figDev() && !figEarned(it));
function figEarned(it) {
  if (it.steep) return S.level > it.steep;
  if (it.sun) return (typeof sunLevel === 'function' ? sunLevel() : 1) > it.sun;
  if (it.weeks) return (S.weekWins || 0) >= it.weeks;
  if (it.pass) return hasPass();
  return false;
}
// a steep piece of a level that is not open yet (RULES.levels.blockedFrom): it waits for the new levels; the wardrobe
// shows its card with its level, a tap says it comes with the new levels, and nothing counts down to it (owner, 2026-12-18: "Make sure the max isnt reached yet")
const figSoon = it => !!(it && it.steep && levelBlocked(it.steep));
// once per save (S.figV 4), when the ladder changed on 2026-12-18:
// - the headphones became a coin piece (`was: 150` in the catalog): whoever had passed level 150 in 1.0 keeps them;
// - a steep piece that the ladder does not give (yet) goes back. 1.0 gave the gold set at 300 and the dragon set at
//   335-349, and 1.0.1 let players keep those: the owner, at level 350, had the dragon wings with a tick and "level
//   450" ("How can I already have the 450 stuff?", his choice: "Take them back"). The figure then wears the best steep
//   piece that IS earned in that place, and the piece is told as new on the day it is earned.
//   Later that day the Viking helmet moved from 75 to 150 ("looks too cool already for level 75"): S.figV 4 runs the same
//   take-back once more, so a player below 150 hands it in and wears the climbing helmet of 75.
// - the microphone became a coin piece too (`was: 250`, S.figV 5; the owner: "make it buyable and make the earned things
//   for 140 something a bit cooler"): whoever had passed level 250 keeps it; the boombox is the steep piece of 140 now.
function figKeepOld() {
  if (!S.owned || S.figV >= 5) return;
  const own = Array.isArray(S.owned.fig) ? S.owned.fig : (S.owned.fig = []);
  for (const it of SHOP_CATALOG.fig) if (it.was && !it.steep && !(S.figV >= (it.wasV || 2)) && S.level > it.was && !own.includes(it.id)) own.push(it.id);   // (wasV: the S.figV that made it a coin piece)
  const back = SHOP_CATALOG.fig.filter(it => it.earnOnly && it.steep && !figEarned(it) && own.includes(it.id));
  if (back.length) {
    const gone = back.map(it => it.id);
    S.owned.fig = own.filter(id => !gone.includes(id));
    if (Array.isArray(S.figSeen)) S.figSeen = S.figSeen.filter(id => !gone.includes(id));
    for (const it of back) if (S.fig && S.fig[it.slot] === it.piece) {
      S.fig[it.slot] = figBestSteep(it.slot, S.level);
    }
  }
  S.figV = 5;
}
function syncEarnedFig() {
  if (!S.owned) return;
  figKeepOld();
  const own = Array.isArray(S.owned.fig) ? S.owned.fig : (S.owned.fig = []);
  for (const it of SHOP_CATALOG.fig) if ((it.earnOnly || it.pass) && !own.includes(it.id) && figEarned(it) && !figByDev(it)) own.push(it.id);   // (the developer's set is never stored: it goes with the switch)
}
// owned: bought, given, or earned (also before the shop has stored an earned piece in S.owned)
const figOwns = it => !it || (figKeepOld(), ShopEconomy.ownsItem(S, 'fig', it.id)) || !!((it.earnOnly || it.pass) && (figEarned(it) || figByDev(it)));   // (ownsItem: also the coin pieces of the developer)
// what it takes, in a few words: ⛰️ Level 100 / 🌻 Level 25 / 🏆 1 week winnen / Familiepas
// the level a piece shows: `label` when the catalog gives one (the level reached), else the level that must be won
const figLvl = it => it.label || it.steep || it.sun || 0;
// (mine only by the developer's switch: 💻 before it, so the developer still sees what a piece takes)
const figHow = it => (figByDev(it) ? '💻 ' : '') + (it.steep ? tx('figSteep', figLvl(it)) : it.sun ? tx('figSun', it.sun) : it.weeks ? tx('figWeeks', it.weeks) : it.pass ? tx('shopAvPass') : '');

// my figure, with anything I no longer own taken off (a piece is only worn when it is mine)
function myFig() {
  const f = { ...FIG_DEFAULT, ...(S.fig || {}) };
  for (const slot of Figure.FIG_SLOTS) {
    if (!Figure.FIG_KEYS[slot].includes(f[slot])) f[slot] = FIG_DEFAULT[slot];
    const it = figItemOf(slot, f[slot]);
    if (it && !figOwns(it)) f[slot] = FIG_DEFAULT[slot];
  }
  return f;
}
const figCode = () => S.figOn ? Figure.encodeFig(myFig()) : '';
// the best steep piece of a place that a level has earned, else the plain one
const figBestSteep = (slot, level) => { const b = SHOP_CATALOG.fig.filter(x => x.slot === slot && x.steep && level > x.steep).sort((x, y) => y.steep - x.steep)[0]; return b ? b.piece : FIG_DEFAULT[slot]; };
// someone's figure as their score line gives it. A steep piece above that player's own level is never shown: a line
// written by 1.0.1 can still carry a piece that went back (hotfix 2026-12-18), until that player opens the game again
function figOf(e) {
  const f = e && e.fig ? Figure.decodeFig(e.fig) : null;
  if (f && e.level > 0 && !(figDev() && e.id === S.pid)) for (const slot of Figure.FIG_SLOTS) {   // (the developer sees their own line as they dressed it)
    const it = figItemOf(slot, f[slot]);
    if (it && it.earnOnly && it.steep && !it.dev && !(e.level > it.steep)) f[slot] = figBestSteep(slot, e.level);   // (not the developer's set: its wearer has it by the switch)
  }
  return f;
}

// ---------- the wardrobe (shop, Avatars tab) ----------
function figOptions(slot) {
  const K = Figure.FIG_KEYS[slot];
  if (slot === 'base') return K.map(k => ({ val: k, name: isEn() ? Figure.BASES[k].en || Figure.BASES[k].nl : Figure.BASES[k].nl }));
  if (slot === 'skin') return K.map((k, i) => ({ val: k, name: tx('figSkinN', i + 1) }));
  if (slot === 'hair') return K.map(k => ({ val: k, name: tx('figHair_' + (k || 'own')) }));
  const none = slot === 'glasses' ? [{ val: '', name: tx('figOwnGlasses') }, { val: 'none', name: tx('figNone') }]
    : slot === 'outfit' || slot === 'shoes' ? [] : [{ val: 'none', name: tx('figNone') }];
  const passOn = RULES.circles.on && familyPass.on();   // the pass looks follow the live sale switch too (circles/pass.js)
  return none.concat(SHOP_CATALOG.fig.filter(it => it.slot === slot && (!it.pass || passOn || figOwns(it))).map(it => ({ val: it.piece, it, name: figName(it) })));
}
// the choices of a slot as ONE list (owner, 2026-12-18: "we can just show in the card how to earn so we can stack it all
// under eachother", and no words in the app about what a group of pieces is meant to be): free and coin pieces first, as
// the catalog has them, then the earned ones by level, both routes together (the card says which route), then the week
// wins, then the Familiepas
function figOrder(opts) {
  const rank = o => { const it = o.it; return !it ? 0 : it.sun ? 1e3 + it.sun * 2 : it.steep ? 1e3 + it.steep * 2 + 1 : it.weeks ? 1e4 + it.weeks : it.pass ? 2e4 : 0; };
  return opts.map((o, i) => [rank(o), i, o]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]);
}
function figCellHTML(slot, o, cur) {
  // the card shows the piece alone, whole and close up (a pet or shoes without the figure); the stage above shows all I wear
  const it = o.it, own = figOwns(it), wear = { ...FIG_DEFAULT, base: cur.base, skin: cur.skin, hair: cur.hair, outfit: cur.outfit, [slot]: o.val };
  const crop = { base: 'head', skin: 'head', hair: 'head', glasses: 'head', hat: 'hat', pet: 'pet', shoes: 'feet' }[slot] || '';
  const big = Figure.figureSVG(wear, crop), nmCls = o.name.length >= 14 ? ' xl' : o.name.length >= 11 ? ' long' : '';
  // not earned yet: the whole card is grey with a lock (owner, 2026-12-17), and says what it takes
  const locked = !own && !it.price;
  // an earned piece keeps saying how it was earned (owner, 2026-12-17: "show how you earned it on it also")
  const bit = own ? (it && !it.price && !it.starter && figHow(it) ? `<span class="buy"><span class="earn-only got">✓ ${figHow(it)}</span></span>` : '') : it.price ? `<span class="buy"><span class="price${S.coins < it.price ? ' off' : ''}">${it.price} 🪙</span></span>`
    : `<span class="buy"><span class="earn-only">${figHow(it)}</span></span>`;
  const won = own && it && (it.earnOnly || it.pass);   // earned, not bought: the card is gold
  return `<button class="th fig-cell${cur[slot] === o.val ? ' on' : ''}${locked ? ' locked' : ''}${won ? ' won' : ''}" data-fslot="${slot}" data-fval="${o.val}"${it ? ` data-fid="${it.id}"` : ''}>
    ${locked ? '<span class="fig-lock">🔒</span>' : ''}<span class="fig-pv">${big}</span><span class="nm${nmCls}">${esc(o.name)}</span>${bit}</button>`;
}
// which picture the family sees in the ranking: the figure's head or the emoji (owner asked twice what "Veranderen" did:
// it switched back to the emoji without saying so; now both choices are on the stage, the one in use with a tick)
function figPicHTML(cur) {
  const pick = (on, val, pic, lbl) => `<button class="${on ? 'on' : ''}" data-figpic="${val}" aria-pressed="${on}"><span class="fig-pic-ico">${pic}</span><small>${tx(lbl)}</small></button>`;
  return `<div class="fig-pic"><b>${tx('figPicLbl')}</b><div class="fig-pick">${pick(!!S.figOn, 'fig', Figure.headSVG(cur), 'figPicFig')}${pick(!S.figOn, 'emo', esc(S.avatar || '😊'), 'figPicEmo')}</div></div>`;
}
function figWardrobeHTML() {
  syncEarnedFig();
  const cur = myFig();
  return `<h3 class="sec">${tx('figTitle')}</h3>
    <div class="fig-stage">${Figure.figureSVG({ ...cur, face: 'smile' })}${figPicHTML(cur)}</div>
    ${typeof figNextHTML === 'function' ? figNextHTML() : ''}
    <div class="fig-tabs">${FIG_TABS.map(t => `<button class="${t.slot === figSlot ? 'on' : ''}" data-ftab="${t.slot}"><span>${t.ico}</span>${tx('figSlot_' + t.slot)}</button>`).join('')}</div>
    <div class="theme-list av-list fig-list${FIG_TABS.find(t => t.slot === figSlot).free ? '' : ' tall'}">${figOrder(figOptions(figSlot)).map(o => figCellHTML(figSlot, o, cur)).join('')}</div>`;
}
// the parts (Wie, Huid, Haar ...) are one row that swipes sideways (was a block of 2 x 5 buttons, "In de hand" on two
// lines; the owner 2026-12-19: "make the menu smarter and slicker"): the open part stands in the middle of the row
function figTabsCenter() {
  const row = document.querySelector('#shop .fig-tabs'), on = row && row.querySelector('.on');
  if (on) row.scrollLeft = Math.max(0, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2);
}
// a tap in the wardrobe: put it on (free or mine), buy it (coins), or say how to earn it
function figTap(el) {
  if (el.dataset.figpic) {
    const on = el.dataset.figpic === 'fig';
    if (on === !!S.figOn) return;
    S.figOn = on; if (on && !S.fig) S.fig = { ...FIG_DEFAULT };
    save(); pushScore(); logEvt('fig', { slot: 'pic', v: on ? 'fig' : 'emo' }); Sound.select(); refreshShop(); return;
  }
  if (el.dataset.fignext) {   // "Volgende voor jou": to that piece's own card in the wardrobe
    const it = figItem(el.dataset.fignext);
    if (!it) return;
    figSlot = it.slot; Sound.select(); refreshShop();
    requestAnimationFrame(() => { const c = document.querySelector(`#shop [data-fid="${it.id}"]`); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    return;
  }
  if (el.dataset.ftab) { figSlot = el.dataset.ftab; refreshShop(); return; }
  const slot = el.dataset.fslot, val = el.dataset.fval, it = el.dataset.fid ? figItem(el.dataset.fid) : null;
  if (it && !figOwns(it)) {
    if (it.price) { buyPopup('fig', it.id); return; }
    toast(it.pass ? tx('avatarPassHow') : figSoon(it) ? tx('figSoonToast', figLvl(it)) : tx('figHowToast', figHow(it))); Sound.blocked(); return;
  }
  S.fig = { ...myFig(), [slot]: val }; S.figOn = true;
  save(); pushScore(); logEvt('fig', { slot, v: val || '-' }); Sound.select(); refreshShop();
}

// ---------- a player: the whole figure (or the big emoji), a showcase of three things, a heart ----------
function figShowcase(e) {
  const f = figOf(e), best = f ? SHOP_CATALOG.fig.filter(it => (it.steep || it.weeks) && f[it.slot] === it.piece)
    .sort((a, b) => (b.weeks ? 1000 + b.weeks : b.steep) - (a.weeks ? 1000 + a.weeks : a.steep))[0] : null;
  const box = (ico, txt) => `<div><span>${ico}</span>${txt}</div>`;
  return `<div class="fig-vit">${box(e.sun ? '🌻' : '⛰️', tx('levelWord', e.level))}${box('⭐', fmtN(e.stars || 0))}${best ? `<div class="fig-best"><span class="fig-pv">${figPieceSVG(f, best)}</span>${esc(figName(best))}</div>` : e.perfect ? box('💯', 'PERFECT') : box('💛', tx('figHeartsBox'))}</div>`;
}
function figPlayerHTML(e) {
  const f = figOf(e);
  return `${f ? `<div class="fig-card">${Figure.figureSVG({ ...f, face: 'smug' })}</div>` : avatarHTML(e, 'ra big')}<h2>${esc(e.name)}</h2>${figShowcase(e)}`;
}
// ---------- what a player wears, piece by piece (owner, 2026-12-17: "all the stuff they have ... and why if you tick on it
// you see a pop up small"). Only from the fig code in the score line: what is worn now. ----------
const FIG_CROP = { base: 'head', skin: 'head', hair: 'head', glasses: 'head', hat: 'hat', pet: 'pet', shoes: 'feet' };
const figPieceRank = it => it.weeks ? 4000 + it.weeks : it.steep ? 3000 + it.steep : it.sun ? 2000 + it.sun : it.pass ? 1500 : it.price ? 1000 + it.price : 0;
// the piece alone and close up, on that player's own figure in their own clothes
function figPieceSVG(f, it) {
  return Figure.figureSVG({ ...FIG_DEFAULT, base: f.base, skin: f.skin, hair: f.hair, outfit: f.outfit, [it.slot]: it.piece }, FIG_CROP[it.slot] || '');
}
const figWornBy = {};   // pid -> the score line whose row is on screen (for the tap)
// the row "Wat <name> draagt": ONE line of square chips with the piece alone (its name is in the pop-up), so the card
// stays short; the special pieces first; '' without a figure
function figWornHTML(e, mine) {
  const f = figOf(e);
  if (!f) return '';
  const worn = Figure.FIG_SLOTS.map(slot => figItemOf(slot, f[slot])).filter(it => it && it.id !== 'shoes_normal').sort((a, b) => figPieceRank(b) - figPieceRank(a));
  if (!worn.length) return '';
  figWornBy[e.id] = e;
  const kind = it => it.weeks ? ' weeks' : it.steep ? ' steep' : it.sun ? ' sun' : '';
  return `<div class="fig-worn"><h4>${mine ? tx('figWornMine') : tx('figWornOf')} <span>· ${tx('figWornTap')}</span></h4><div class="fig-worn-row">${worn.map(it =>
    `<button class="fig-wp${kind(it)}" data-figpiece="${it.id}" data-figpid="${esc(e.id)}" aria-label="${esc(figName(it))}"><span class="fig-pv">${figPieceSVG(f, it)}</span></button>`).join('')}</div></div>`;
}
// why they have it, and on someone else's card my own distance to it as a goal (never a shop offer)
function figWhy(it, e) {
  if (it.dev && !((e ? e.level : S.level) > it.steep)) return tx('figWhyDev', figLvl(it));   // worn below its level: the developer
  if ((!e || e.id === S.pid) && figByDev(it)) return tx('figDevHow');   // my own, by the switch
  return it.weeks ? tx('figWhyWeeks', it.weeks) : it.steep ? tx('figWhySteep', figLvl(it)) : it.sun ? tx('figWhySun', it.sun) : it.pass ? tx('figWhyPass') : it.price ? tx('figWhyBought') : tx('figWhyFree');
}
// my own distance to a piece (owner: "let this window show how far away you are"): the big line, a bar, and where I am
function figGoal(it) {
  if (!(it.weeks || it.steep || it.sun)) return '';
  if (figOwns(it)) return `<p class="goal have">${tx('figGoalHave')}</p>`;
  if (figSoon(it)) return `<p class="goal have">${tx('figGoalSoon')}</p>`;
  const at = it.weeks || it.steep || it.sun, need = it.weeks ? at : at + 1;   // a level piece: that level passed
  const now = it.weeks ? (S.weekWins || 0) : it.steep ? S.level : (typeof sunLevel === 'function' ? sunLevel() : 1);
  const left = Math.max(1, need - now), pct = Math.max(4, Math.min(96, Math.round(100 * now / need)));
  return `<div class="goal"><b>${tx(it.weeks ? 'figGoalWeeks' : 'figGoalLevels', left)}</b><span class="goal-bar"><i style="width:${pct}%"></i></span>
    <small>${tx(it.weeks ? 'figGoalNowWeeks' : it.steep ? 'figGoalNowSteep' : 'figGoalNowSun', now, it.weeks ? at : figLvl(it))}</small></div>`;
}
// ---------- someone else's figure as the wardrobe shows mine (owner, 2026-12-19, on the "Ingehaald" pop-up: "Show me what
// cool stuff Henk has and how he got it if i click on it", then "Why not use the avatar screen where you see the route and
// the stuff underneath also!"): the stage with their whole figure, one row per route with their level and the next piece
// there (and where I am), and underneath every piece they wear as a wardrobe card that says how they got it. A tap on a
// card: the piece pop-up (how, and my own distance to it). Only from their score line: no new reads. ----------
function figVisitHTML(e, all) {
  const f = figOf(e);
  const worn = f ? Figure.FIG_SLOTS.map(slot => figItemOf(slot, f[slot])).filter(it => it && it.id !== 'shoes_normal').sort((a, b) => figPieceRank(b) - figPieceRank(a)) : [];
  if (f) figWornBy[e.id] = e;
  const lv = { steep: Number(all.stLv) || (e.sun ? 0 : Number(e.level) || 1), sun: Number(all.zLv) || (e.sun ? Number(e.level) || 1 : 0) };
  const mine = { steep: S.level, sun: typeof sunLevel === 'function' ? sunLevel() : 1 };
  const route = kind => {
    if (!lv[kind]) return '';
    const next = SHOP_CATALOG.fig.filter(x => x[kind] && x[kind] >= lv[kind] && !figSoon(x)).sort((a, b) => a[kind] - b[kind])[0];
    const goal = next ? next[kind] + 1 : Math.max(lv[kind], mine[kind]);
    const pct = v => Math.max(4, Math.min(100, Math.round(100 * v / goal)));
    return `<div class="fig-nx fv-route ${kind}"><span class="fv-ico">${kind === 'sun' ? '🌻' : '⛰️'}</span><span class="fig-nx-tx"><b>${tx(kind === 'sun' ? 'fvSun' : 'fvSteep')}</b><small>${tx('levelWord', lv[kind])}</small>
      <span class="goal-bar fv-bar"><i style="width:${pct(lv[kind])}%"></i><em class="fv-me" style="left:${pct(mine[kind])}%">${tx('fvMe')}</em></span>
      ${next ? `<small class="fv-next">${tx('fvNext', esc(figName(next)), next[kind])}</small>` : ''}</span></div>`;
  };
  const cards = worn.map(it => `<button class="th fig-cell${it.earnOnly || it.pass ? ' won' : ''}" data-figpiece="${it.id}" data-figpid="${esc(e.id)}"><span class="fig-pv">${figPieceSVG(f, it)}</span><span class="nm${figName(it).length >= 14 ? ' xl' : figName(it).length >= 11 ? ' long' : ''}">${esc(figName(it))}</span>
    <span class="buy"><span class="earn-only got">${it.price ? `🪙 ${tx('fvBought')}` : figHow(it) || '✓'}</span></span></button>`).join('');
  return `<div class="fig-visit">
    <div class="fig-stage">${f ? Figure.figureSVG({ ...f, face: 'smug' }) : avatarHTML(e, 'ra big')}<div class="fv-who"><h2>${esc(e.name)}</h2>${figShowcase(e)}</div></div>
    <div class="fig-next"><h4>${tx('fvRoute')}</h4><div class="fig-next-row">${route('steep')}${route('sun')}</div></div>
    ${cards ? `<div class="fig-next"><h4>${tx('fvStuff', esc(e.name))} <span>· ${tx('figWornTap')}</span></h4></div><div class="theme-list av-list fig-list">${cards}</div>` : ''}</div>`;
}
function openFigVisit(pid) {
  const p = typeof cardPerson === 'function' ? cardPerson(pid) : null;
  if (!p) return false;
  const { e, all } = p;
  openModal(`${figVisitHTML(e, all)}<div class="rc-foot"><button class="big-btn play" id="fvHeart"><span class="bb-text"><b>${tx('sendHeartLbl')} 💛</b></span></button>
    <div class="rc-links"><button class="link-btn" id="fvCard">${tx('fvCard')}</button><button class="link-btn" id="fvClose">${tx('close')}</button></div></div>`, true, null, 'fig-visit-box');
  logEvt('card', { w: 'fig' });
  $('#fvHeart').onclick = () => { closeModal(); sendHeart(pid, e.name, null); };
  $('#fvCard').onclick = () => { closeModal(); openRankCard(pid); };
  $('#fvClose').onclick = closeModal;
  return true;
}
Object.assign(TEXT, {
  fvRoute: ['Route', 'Route'],
  fvSteep: ['Steile route', 'Steep route'], fvSun: ['Zonnige route', 'Sunny route'],
  fvMe: ['jij', 'you'],
  fvNext: [(name, n) => `Volgende: ${name} bij level ${n}`, (name, n) => `Next: ${name} at level ${n}`],
  fvStuff: [n => `Wat ${n} heeft`, n => `What ${n} has`],
  fvBought: ['gekocht', 'bought'],
  fvCard: ['Punten en meer', 'Points and more'],
});

// the small pop-up about one piece, on top of whatever is open (the card stays under it)
function openPiece(piece, e) {
  const it = typeof piece === 'string' ? figItem(piece) : piece, f = figOf(e);
  if (!it || !f) return;
  closePiece();
  const mine = !!e.me || e.id === S.pid, goal = mine ? '' : figGoal(it);
  const d = document.createElement('div');
  d.id = 'figPiece'; d.className = 'fig-piece';
  d.innerHTML = `<div class="fig-piece-box${it.steep ? ' steep' : ''}"><div class="fig-pv">${figPieceSVG(f, it)}</div><h3>${esc(figName(it))}</h3>
    <p class="why">${figWhy(it, e)}</p>${goal}<button class="link-btn" id="figPieceClose">${tx('close')}</button></div>`;
  d.onclick = ev => { if (ev.target === d || ev.target.id === 'figPieceClose') closePiece(); };
  document.body.appendChild(d);
  if (typeof Sound !== 'undefined') Sound.select();
}
function closePiece() { const d = document.getElementById('figPiece'); if (d) d.remove(); }
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-figpiece]');
  if (b && figWornBy[b.dataset.figpid]) { ev.stopPropagation(); openPiece(b.dataset.figpiece, figWornBy[b.dataset.figpid]); }
});

// ---------- the week podium: the top three figures on blocks, the winner smug ----------
function figPodiumHTML(roster) {
  const top = roster.slice(0, 3);
  if (!top.some(e => e.fig)) return '';
  const spot = (e, place) => {
    if (!e) return '<div class="fp"></div>';
    const f = figOf(e);
    const pic = f ? Figure.figureSVG({ ...f, face: place === 1 ? 'smug' : 'smile' }) : `<span class="fp-emo">${esc(e.avatar || '😊')}</span>`;
    return `<div class="fp p${place}"><div class="fp-fig">${pic}</div><b>${esc(e.name)}</b><div class="fp-blk">${place}</div></div>`;
  };
  return `<div class="fig-podium">${spot(top[1], 2)}${spot(top[0], 1)}${spot(top[2], 3)}</div>${top[0] && top[0].me ? '' : `<p class="fig-salt">${tx('figSalt')}</p>`}`;
}
