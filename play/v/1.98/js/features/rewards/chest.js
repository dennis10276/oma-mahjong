// uses: core/*, rules, lang, tasks
/* Oma's Mahjong — rewards/chest: the chest that opens when the three daily tasks are done. */
'use strict';

// only coins (Dennis 2026-11-30: no stars outside levels, no points for now)
function openChest() {
  const T = ensureTasks();
  if (T.chest) return;
  T.chest = true;
  const coins = SHOP_RULES.chest.coins;
  ShopEconomy.addCoins(S, coins, { src: 'chest' });
  bumpStat('chests'); save(); pushScore();
  logEvt('chest', { coins });
  Sound.trophy(); FX.confetti(); buzz([30, 60, 30, 60, 80]);
  openModal(`<div class="chest-open"><span class="lid">🎁</span></div><h2>${tx('chestTitle')}</h2>
    <div class="chest-loot"><div>🪙<b>+${coins}</b><small>${tx('coinsWord')}</small></div></div>
    <p class="note">${tx('newTasksTomorrow')}</p>
    <button class="big-btn play" id="chOk"><span class="bb-text"><b>${tx('hooray')}</b></span></button>`, false);
  setTimeout(() => FX.emoji(innerWidth / 2, innerHeight * 0.35, ['🪙', '✨', '🎉'], 16), 250);
  $('#chOk').onclick = () => { closeModal(); renderHome(); };
}
