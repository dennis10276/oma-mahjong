// uses: core/*, rules, lang, looks
/* Oma's Mahjong — looks/screen: the goal on the home screen, the old themes screen. */
'use strict';
// the home goal: the weekly cup (the Zonnebloem look is no longer a prize to work towards, Dennis 2026-12-15)
function renderGoal(el) {
  ensureWeek();
  const g = WeekEconomy.getCupGoalState(S);   // the weekly cup goal, the same week as the Weekbeker tile
  el.innerHTML = `${fx('goalCup', g.ptsToNext, g.nextTier.ico, cupName(g.nextTier), g.nextCoins)}<div class="bar"><i style="width:${Math.max(0, Math.min(100, g.pct))}%"></i></div>`;
}

function renderThemes() {
  $('#thStars').textContent = '⭐ ' + totalStars();
  const sc = $('#sunCard');
  sc.innerHTML = `<button class="suncard${S.theme === 'sunflower' ? ' on' : ''}">
    <span class="sun-ico">🌻</span>
    <span class="sun-txt"><b>${tx('sunName')}</b><small>${tx(S.theme === 'sunflower' ? 'inUse' : 'tapToUse')}</small>
    <small>${tx('sunAbout')}</small></span>
    <span class="sun-pv">${[0, 1, 2].map(k => `<span class="mini">${Tiles.faceHTML('sunflower', k)}</span>`).join('')}</span></button>`;
  sc.firstElementChild.onclick = () => {
    S.theme = 'sunflower'; S.bg = 'sunfield'; save(); applyBg(); applyTheme(); renderThemes(); Sound.sunflower(); FX.emoji(innerWidth / 2, innerHeight / 3, ['🌻', '🌼', '🐝'], 12);
  };
  const tl = $('#tileThemes'); tl.innerHTML = '';
  for (const [id, t] of Object.entries(Tiles.THEMES)) {
    if (t.prize) continue;
    const b = document.createElement('button');
    b.className = 'th' + (S.theme === id ? ' on' : '');
    const sample = id === 'classic' ? [0, 31, 22] : [0, 5, 13];
    b.innerHTML = `<div class="pv">${sample.map(k => `<div class="mini">${Tiles.faceHTML(id, k)}</div>`).join('')}</div>${tx('theme_' + id)}`;
    b.onclick = () => { S.theme = id; save(); applyTheme(); renderThemes(); Sound.select(); };
    tl.appendChild(b);
  }
  const bl = $('#bgThemes'); bl.innerHTML = '';
  const ts = totalStars();
  for (const bg of BGS) {
    const b = document.createElement('button');
    const locked = bgLocked(bg);
    b.className = 'bgc' + (locked ? ' locked' : '') + (S.bg === bg.id ? ' on' : '');
    b.style.background = bg.css;
    b.innerHTML = locked ? `<div class="lock">🔒<br>${bg.need} ⭐</div>` : bg.name;
    b.onclick = () => {
      if (locked) { toast(tx('bgNeedStars', bg.need - ts, bg.name)); Sound.blocked(); return; }
      S.bg = bg.id; save(); applyBg(); renderThemes(); Sound.select();
    };
    bl.appendChild(b);
  }
}
