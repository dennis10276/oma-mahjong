// uses: core/*, rules, lang, rewards/streak
/* Oma's Mahjong — rewards/gift: the daily gift: the first visit of the day starts with a present.
   2.02: the amount follows the daily-puzzle streak (giftCoinsNow, rewards/streak.js); the welcome card
   (features/welcome) shows it inside the card, then this pop-up stays away. */
'use strict';

const giftDue = () => S.giftDay !== todayKey();
// open today's gift: coins in, logged once. Returns the coins (0 when it was already opened today).
function claimDailyGift() {
  if (!giftDue()) return 0;
  const coins = giftCoinsNow(), day = giftDayNow();
  S.giftDay = todayKey();
  bumpStat('gifts');
  ShopEconomy.addCoins(S, coins, { src: 'gift' });
  renderHomeCoins();
  save();
  logEvt('gift', { coins, d: day });
  return coins;
}
// "Dag 4" on the gift, from the second day of a streak
const giftDayLabel = () => { const d = giftDayNow(); return d >= 2 ? tx('giftDayN', d) : ''; };

// ---------- the daily gift: the first visit of the day starts with a present ----------
function maybeDailyGift() {
  const day = todayKey();
  if (!giftDue() || !S.seenIntro || curScreen !== 'home' || !modalFree()) return;
  if ($('#heartPop') && $('#heartPop').classList.contains('on')) return;
  if (typeof welcomeHolds === 'function' && welcomeHolds()) return;   // the welcome card carries the gift (features/welcome)
  if (topLevel() < 2) return;   // nothing won yet: the growing home has no coins chip (features/start/grow.js); the gift comes with the welcome card after the first win
  // only coins (owner, 2026-11-30: no stars outside levels)
  const label = giftDayLabel();
  openModal(`<div class="gift-box" id="gBox">🎁</div>
    ${label ? `<div class="gift-day">🔥 ${label}</div>` : ''}<h2 id="gTitle">${tx('giftTitle')}</h2>
    <p id="gText">${tx('giftText', S.name ? esc(S.name) : '')}</p>
    <button class="big-btn play" id="gOpen"><span class="bb-text"><b>${tx('giftOpen')}</b></span></button>`, false);
  let opened = false;
  const open = () => {
    if (opened || S.giftDay === day) { closeModal(); renderHome(); return; }
    opened = true;
    const coins = claimDailyGift();
    Sound.trophy(); FX.confetti(); buzz([20, 40, 20, 40, 60]);
    const b = $('#gBox'); b.textContent = '🪙'; b.classList.add('open');
    $('#gTitle').textContent = tx('giftCoins', coins);
    $('#gText').textContent = tx('giftEnjoy');
    $('#gOpen').innerHTML = `<span class="bb-text"><b>${tx('nice')}</b></span>`;
  };
  $('#gOpen').onclick = open; $('#gBox').onclick = () => { if (!opened) open(); };
}
