// uses: core/*, rules, lang, family/*
/* Oma's Mahjong — family/passed: "someone in the family passed you". */
'use strict';

/* Passed by family: who was below you in the all-time ranking (highest level, then points) the
   last time you had the app open, and is above you now. You hear it the next time you open the
   app (or come back to it after a while), with where they are now. S.famBelow: the players below
   you then; your own wins only add to it (so being passed during a session is still told later). */
const famOrder = () => ranking(undefined, 'all').filter(e => !e.bot);
function famBelowIds() { const l = famOrder(), me = l.findIndex(e => e.me); return me < 0 ? [] : l.slice(me + 1).map(e => e.id); }
function notePassedBaseline(reset) { const now = famBelowIds(); S.famBelow = reset || !Array.isArray(S.famBelow) ? now : [...new Set([...S.famBelow, ...now])]; save(); }
function checkPassed() {
  if (!S.name) return;
  const l = famOrder(), me = l.findIndex(e => e.me);
  if (me < 0) return;
  if (!Array.isArray(S.famBelow)) { notePassedBaseline(true); return; }
  const by = l.slice(0, me).filter(e => S.famBelow.includes(e.id));
  notePassedBaseline(true);
  if (!by.length) return;
  const fam = typeof curCircle === 'function' && circlesOn() ? String((curCircle() || {}).name || '').slice(0, 24) : '';
  S.passedNews = { t: Date.now(), rank: me + 1, fam, mine: S.level, by: by.map(e => ({ id: e.id, name: e.name, avatar: e.avatar, frame: e.frame, title: e.title, fig: e.fig, level: e.level, online: e.online, t: e.t })) };
  save();
  logEvt('passed', { by: by.map(e => e.name).join(', ').slice(0, 40), lv: S.level, rk: me + 1 });
  showPassed();
}
// the news waits for the home screen with no other pop-up open (hearts first)
function showPassed() {
  const n = S.passedNews;
  if (!n) return;
  if (curScreen !== 'home' || !modalFree() || welcomeHolds()) { clearTimeout(showPassed.t); showPassed.t = setTimeout(showPassed, 1500); return; }   // (the welcome card may take it: features/welcome)
  S.passedNews = null; save();
  Sound.pass();
  const latest = new Map(onlineEntries('all').map(e => [e.id, e]));
  const single = n.by.length === 1;
  const sub = player => { const presence = presenceOf(player), title = titleOf(player); return `${esc(title)}${presenceSubHTML(presence, !!title)}`; };
  // one passer (owner, 2026-12-19, on the stills: "this should be the avatar!", "Show me what cool stuff Henk has and how
  // he got it", "Use the screen when you open an avatar from the ranking", then "this is way too tall. use it as
  // inspiration"): the top of their ranking card (family/card.js cardHeadHTML: whole figure, name, pills, what they wear
  // with a tap for how), smaller, with the news above it and one line about the week under it
  const person = single && typeof cardPerson === 'function' ? cardPerson(n.by[0].id) : null;
  let top;
  if (person) {
    const { e, all, week, rank } = person, mine = week.find(x => x.me);
    // where they are now (both routes once both are played, as the card has it)
    const lv = all.stLv && all.zLv ? `⛰️ ${tx('levelWord', all.stLv)} · 🌻 ${tx('levelWord', all.zLv)}` : `${e.sun ? '🌻' : '⛰️'} ${tx('levelWord', all.level || e.level)}`;
    const ahead = mine && e.points > mine.points ? tx('cardAhead', esc(e.name), fmtN(e.points - mine.points)) : '';
    top = `<div class="rank-card ps-card"><div class="rc-passed"><span class="ps-run">🏃</span><span><b>${tx('passedByOne', esc(e.name))}</b><small>${tx('passedPlace', n.rank, esc(n.fam || ''))}</small></span></div>
      ${cardHeadHTML(e, rank, week)}<p class="ps-lv">${lv}</p>${ahead ? `<p class="ps-ahead">${ahead}</p>` : ''}</div>`;
  } else if (single) {
    const e = n.by[0], player = { ...e, ...(latest.get(e.id) || {}) }, f = typeof figOf === 'function' && figOf(player);
    const pic = f ? `<span class="ps-fig">${Figure.figureSVG({ ...f, face: 'smile' })}</span>` : avatarHTML(player, 'ra ps-av', presenceOf(player)?.online);
    top = `<div class="ps-hero${f ? '' : ' none'}">${pic}<span class="ps-run">🏃</span></div>
    <h2>${tx('passedByOne', esc(e.name))}</h2>
    <p class="ps-sub passed-row"><span class="fr-sub">${sub(player)}${sub(player) ? ' · ' : ''}${tx('levelWord', player.level)}</span></p>`;
  } else {
    top = `<div class="nt-ico">🏃</div><h2>${tx('passedTitleMany')}</h2>
    <div class="ps-many">${n.by.map(e => {
      const player = latest.get(e.id) || e;
      return `<div class="ps-one passed-row"><button class="ps-pic" data-pscard="${esc(e.id)}" aria-label="${esc(tx('passedSee', e.name))}">${avatarHTML(e, 'ra', presenceOf(player)?.online)}</button><b class="fr-name">${esc(e.name)}</b><small class="fr-sub">${sub(player) || tx('levelWord', player.level)}</small>${heartBtn(e)}</div>`;
    }).join('')}</div>`;
  }
  openModal(`${top}
    ${person ? '' : `<p class="note">${tx('passedPlace', n.rank, esc(n.fam || ''))}</p>`}
    <div class="btn-row"><button class="big-btn play" id="psOk"><span class="bb-text"><b>${fx('passedPlay', S.level)}</b></span></button>
    ${single ? `<button class="big-btn gold" id="psCheer"><span class="bb-text"><b>${fx('passedCheer')}</b></span></button>` : ''}</div>
    ${typeof remindEasyDue === 'function' && remindEasyDue() ? `<button class="btn2" id="psRemind">${tx('remEasy')}</button>` : ''}
    <button class="link-btn" id="psMenu">${tx('menu')}</button>`, true, null, 'passed-dialog');
  // (owner, 2026-12-19: "Push to have seintjes on in a easy way": one tap, then the next pass comes as a seintje)
  if ($('#psRemind')) $('#psRemind').onclick = ev => { ev.currentTarget.remove(); remindEasyOn(); };
  const cheer = async (e, button) => {
    if (button.disabled || sentToday(e.id)) { toast(tx('heartAlreadyShort')); return; }
    button.disabled = true;
    if (!(await doSendHeart(e.id, e.name, button, '', false))) {
      button.disabled = false;
      toast(tx('heartFail'));
    }
  };
  if (single) $('#psCheer').onclick = ev => cheer(n.by[0], ev.currentTarget);
  if ($('#rcPerfect')) $('#rcPerfect').onclick = () => showPerfectPlaque(person.e);   // (the card's PERFECT sticker: the plaque says why)
  $('#modalBox').querySelectorAll('.heart-btn').forEach(btn => btn.onclick = () => cheer(n.by.find(e => e.id === btn.dataset.pid), btn));
  $('#modalBox').querySelectorAll('[data-pscard]').forEach(b => b.onclick = () => { closeModal(); openRankCard(b.dataset.pscard); });
  $('#psOk').onclick = () => { closeModal(); startLevel(S.level); };
  $('#psMenu').onclick = closeModal;
}
