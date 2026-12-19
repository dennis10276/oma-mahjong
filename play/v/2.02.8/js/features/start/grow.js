// uses: core/*, lang, rules, grandma (topLevel), circles/screen (myCircleIds, famDoor), telemetry
/* Oma's Mahjong — a home screen that grows (2.02 part D, owner approved the 2.02 package on 2026-12-17). A new player, often a
   grandmother handed the phone by a grandchild, sees one thing to do: Spelen. The other buttons come when she reaches
   them (GROW_RULES.from, by the higher of her two routes: grandma/grandma.js topLevel), each with a "Nieuw" badge until
   she taps it once. Nothing is locked: a button that is not reached yet is simply not there. grow.js only hides and
   shows; what a button does stays where it was (core/screens.js renderHome, main.js, grandma mode's own Spelen).
   S.seen: { <button id>: 0 = shown with its badge, 1 = tapped (no badge) } and all: 1 = the whole home at once (a player
   from before 2.02, a restored player, or after wiping progress: they all have S.seenIntro). fam: 1 = came by an invite or
   a family link, or has a family: the family button from the start. Event: home_new { id } when a button first appears. */
'use strict';

const GROW_RULES = Object.freeze({
  // from which level each part of the home screen shows (Spelen, the greeting and the settings always)
  from: Object.freeze({
    homeCoins: 2, btnDaily: 2, btnLevels: 2, homeTip: 2,
    btnShop: 3, btnTrophies: 3, btnTasks: 3, nextUnlock: 3, homeFamily: 3, btnCalendar: 3,
    btnRanking: 4,
    btnRoute: 5,
  }),
  routeAfterLosses: 3,   // the route button (the sunny route, easier) comes earlier after this many lost tries in a row on a level
  // these get a "Nieuw" badge when they first appear (the coins, the tip, the goal and the family bar just appear)
  badge: Object.freeze(['btnDaily', 'btnLevels', 'btnShop', 'btnTrophies', 'btnTasks', 'btnCalendar', 'btnRanking', 'btnRoute']),
});

Object.assign(TEXT, {
  growNew: ['Nieuw', 'New'],
});

// the first time: a player who has seen the explanation (from before 2.02, restored, wiped) gets everything at once
function growInit() {
  if (S.seen && typeof S.seen === 'object') return;
  S.seen = S.seenIntro || topLevel() > 1 ? { all: 1 } : {};
  save();
}
// came by an invite or a family link of the website, or has a family (circles/screen.js)
const growFamily = () => !!(S.inviteCode || (typeof famDoor === 'string' && famDoor) || (typeof myCircleIds === 'function' && myCircleIds().length));

function growDue(id, reach) {
  if (id === 'homeFamily' && S.seen.fam) return true;
  if (id === 'btnRoute' && (Number(S.fails && S.fails['L' + S.level]) || 0) >= GROW_RULES.routeAfterLosses) return true;
  return reach >= GROW_RULES.from[id];
}

function homeGrow() {
  growInit();
  const seen = S.seen, all = !!seen.all, reach = topLevel();
  if (!all && !seen.fam && growFamily()) { seen.fam = 1; save(); }
  let changed = false;
  for (const id of Object.keys(GROW_RULES.from)) {
    const el = document.getElementById(id); if (!el) continue;
    let on = all || seen[id] !== undefined;
    if (!on && growDue(id, reach)) {
      on = true; changed = true;
      // a button she has not had before: a badge until she taps it (not for what a family player gets at the start)
      const badge = GROW_RULES.badge.includes(id);
      seen[id] = badge ? 0 : 1;
      if (badge) logEvt('home_new', { id });
    }
    el.classList.toggle('grow-off', !on);
    growBadge(el, on && seen[id] === 0);
  }
  if (changed) save();
  growLayout();
}
function growBadge(el, on) {
  let b = el.querySelector(':scope > .grow-new');
  if (!on) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('i'); b.className = 'grow-new'; el.appendChild(b); }
  b.textContent = tx('growNew');
}
// few buttons, no holes: a lone button spans its row, an empty row goes, the settings stay on the right
function growLayout() {
  const shown = el => el && !el.classList.contains('grow-off') && !el.hidden;
  const home = $('#home');
  $('#home .play-row').classList.toggle('grow-one', !shown($('#btnRoute')));
  const daily = $('#home .daily-shortcuts');
  daily.classList.toggle('grow-off', !shown($('#btnDaily')) && !shown($('#btnCalendar')));
  daily.classList.toggle('grow-one', !shown($('#btnDaily')) || !shown($('#btnCalendar')));
  const row = $('#home .row2'), mids = [...row.children].filter(shown);
  row.classList.toggle('grow-off', !mids.length);
  [...row.children].forEach(el => el.classList.toggle('grow-wide', mids.length % 2 === 1 && el === mids[mids.length - 1]));
  $('#home .home-top').classList.toggle('grow-few', !shown($('#homeCoins')));
  home.classList.toggle('has-fam', shown($('#homeFamily')));
  home.classList.toggle('grow-nogoal', !shown($('#nextUnlock')));   // (renderHomeFamily set it before the bar was hidden here)
}
// a tap on a button with a badge: seen (the button then does what it always does)
$('#home').addEventListener('click', e => {
  const b = e.target.closest(GROW_RULES.badge.map(id => '#' + id).join(', ')), id = b && b.id;   // (also a tap on a text inside it)
  if (!id || !S.seen || S.seen[id] !== 0) return;
  S.seen[id] = 1; save();
  growBadge(b, false);
}, true);
