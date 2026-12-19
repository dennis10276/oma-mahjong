// uses: core/*, rules, lang, family/presence, family/hearts, restore/restore
/* Oma's Mahjong — family/profile: avatar frames, avatars, asking for the name. */
'use strict';

// ---- avatar frames, earned through prizes ----
// (names in lang.js: fr_<id>; how = how you earn it)
const FRAMES = [
  { id: 'none', earned: () => true, how: () => '' },
  { id: 'bronze', earned: () => trophyCount() >= 4, how: () => tx('how_prizes', 4) },
  { id: 'silver', earned: () => trophyCount() >= 8, how: () => tx('how_prizes', 8) },
  { id: 'gold', earned: () => trophyCount() >= 12, how: () => tx('how_prizes', 12) },
  { id: 'sun', earned: () => topLevel() > RULES.sunflower.level, how: () => tx('how_level', RULES.sunflower.level) },
  { id: 'heart', earned: () => (S.stats.hearts || 0) >= 3, how: () => tx('how_hearts') },
  { id: 'rainbow', earned: () => !!S.trophies.c5, how: () => tx('how_combo') },
  { id: 'crown', earned: () => S.weekWins >= 1, how: () => tx('how_week') },
];
// the old frames are also in the shop (owner, 2026-12-06): earned for free, or bought
const owns = id => ShopEconomy.ownsItem(S, 'frame', id);
owns.avatar = id => ShopEconomy.ownsItem(S, 'avatar', id);
for (const f of FRAMES) {
  const how = f.how;
  f.ok = () => f.earned() || owns(f.id);
  const it = SHOP_CATALOG.frame.find(x => x.id === f.id);
  if (it && !it.earnOnly) f.how = () => tx('how_orShop', how());
}
// the shop's photo frames (frm_*): yours once you bought them; the look is `.ra.fr-<id>` in style.css
for (const it of SHOP_CATALOG.frame) if (!it.starter && !FRAMES.some(f => f.id === it.id)) FRAMES.push({ id: it.id, shop: it, ok: () => owns(it.id), how: () => tx('how_shopFrame') });
// an old frame earned with prizes counts as owned in the shop too (so it shows no price there and can be put on)
function syncEarnedFrames() {
  if (!S.owned) return;
  const own = Array.isArray(S.owned.frame) ? S.owned.frame : (S.owned.frame = []);
  for (const f of FRAMES) if (f.earned && f.id !== 'none' && !own.includes(f.id) && f.earned()) own.push(f.id);
}
FRAMES.forEach(f => Object.defineProperty(f, 'name', { get: () => f.shop ? (isEn() ? f.shop.en : f.shop.nl) : tx('fr_' + f.id) }));
const frameOk = id => (FRAMES.find(f => f.id === id) || FRAMES[0]).ok();
// with a dressed figure (figure/wardrobe.js) the ring shows its head instead of the emoji
const ringPic = e => { const f = e.fig && typeof Figure !== 'undefined' ? (typeof figOf === 'function' ? figOf(e) : Figure.decodeFig(e.fig)) : null; return f ? Figure.headSVG(f) : e.avatar; };
const avatarHTML = (e, cls = 'ra', online = false) => `<span class="${cls} fr-${e.frame && e.frame !== 'none' ? e.frame : 'none'}${e.fig ? ' has-fig' : ''}">${ringPic(e)}${online ? '<span class="presence-dot" aria-hidden="true"></span>' : ''}</span>`;

// a player who won level 1 must choose a name before anything else: then the dashboard sees them
// (the play log waits on the phone until there is a name, core/telemetry.js)
const needsName = () => !S.name && topLevel() >= 2;
// the avatars I can pick: the 12 free ones plus those bought, earned or from the Familiepas (shop/catalog.js `avatar`)
const AVATARS_FREE = SHOP_CATALOG.avatar.filter(a => a.starter).map(a => a.icon);
const myAvatars = () => { syncEarnedAvatars(); return SHOP_CATALOG.avatar.filter(a => owns.avatar(a.id)).map(a => a.icon); };
// avatars that are never sold: earned in the game, or with the Familiepas (being in a circle that has the pass).
// Once earned they stay yours, also when the pass ends.
const inPassCircle = () => typeof circleData !== 'undefined' && typeof circlesOn === 'function' && circlesOn()
  && Object.values(circleData.list || {}).some(c => Circles.state(c).pass);
// the Familiepas things are for everyone who has a pass (owner, 2026-12-18: "should be unlocked for poeple with familypass
// and familypass+"): a family of mine has it, or I hold a Familiepas+ that is not on a family yet (a lifetime credit)
const hasPass = () => inPassCircle() || (typeof circleData !== 'undefined' && typeof circlesOn === 'function' && circlesOn() && Number(circleData.credits) > 0);
const AVATAR_EARN = {
  av_owl: () => S.level > 100,
  av_cool: () => S.level > 300,
  av_ninja: () => (S.weekWins || 0) >= 3,
  av_sweet: () => (S.stats.hearts || 0) >= 50,
  av_family: hasPass, av_peacock: hasPass, av_fairy: hasPass,
};
function syncEarnedAvatars() {
  if (!S.owned) return;
  const own = Array.isArray(S.owned.avatar) ? S.owned.avatar : (S.owned.avatar = []);
  for (const [id, ok] of Object.entries(AVATAR_EARN)) if (!own.includes(id) && ok()) own.push(id);
}
// the line under the frames: the name of the one you tapped, or how to get it
const frameNote = id => { const f = FRAMES.find(x => x.id === id) || FRAMES[0]; return f.ok() ? f.name : `🔒 ${f.name}: ${f.how()}`; };
function askName(then) {
  const cur = S.name || '';
  let av = S.avatar || '👵', fr = frameOk(S.frame || 'none') ? (S.frame || 'none') : 'none';
  openModal(`<h2>${tx(cur ? 'profile' : 'whatName')}</h2>
    <p>${fx('nameWhy')}</p>
    <input id="nmIn" class="name-in" maxlength="20" value="${cur.replace(/"/g, '')}" placeholder="${tx('namePh')}" autocomplete="off">
    <div class="quick-names fit-row">${tx('quickNames').map(n => `<button class="qn">${n}</button>`).join('')}</div>
    <div class="avatars">${myAvatars().map(a => `<button class="av${av === a ? ' on' : ''}">${a}</button>`).join('')}${cur ? `<button class="av av-more" id="avMore" aria-label="${tx('avatarMore')}">➕</button>` : ''}</div>
    ${cur ? `<h3 class="fr-title">${fx('frameTitle')}</h3>
    <div class="frames">${FRAMES.map(f => `<button class="frm${fr === f.id ? ' on' : ''}${f.ok() ? '' : ' locked'}" data-f="${f.id}" aria-label="${esc(f.name)}"><span class="ra fr-${f.id}">${av}</span>${f.ok() ? '' : '<i aria-hidden="true">🔒</i>'}</button>`).join('')}</div>
    <div class="fr-note" id="frNote">${frameNote(fr)}</div>` : ''}
    <button class="big-btn play" id="nmOk"><span class="bb-text"><b>${tx('save')}</b></span></button>
    ${cur ? '' : `${googleNameHTML()}<button class="link-btn" id="nmRestore">${tx('nameRestore')}</button>`}`, false);
  // a new player who already plays on another phone takes over that player instead (features/restore)
  if (!cur) $('#nmRestore').onclick = () => askRestore(() => askName(then));
  // or with Google (features/account): a player saved with Google comes back by itself; a new Google account just goes on here
  if (!cur && $('#nmGoogle')) $('#nmGoogle').onclick = () => googleLogin(ok => { if (ok !== true) askName(then); else if (S.name) { closeModal(); if (then) then(); } else askName(then); });
  document.querySelectorAll('.qn').forEach(b => b.onclick = () => { $('#nmIn').value = b.textContent; });
  // ➕ more avatars: the shop's Avatars tab (what was picked here is kept first)
  if ($('#avMore')) $('#avMore').onclick = () => {
    const v = $('#nmIn').value.trim().replace(/[<>]/g, '').slice(0, 20);
    if (v) { S.name = v; S.avatar = av; S.frame = fr; save(); pushScore(); }
    closeModal(); shopTab = 'avatars'; show('shop');
  };
  document.querySelectorAll('.av:not(.av-more)').forEach(b => b.onclick = () => { av = b.textContent; document.querySelectorAll('.av').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('.frm .ra').forEach(x => x.textContent = av); });
  document.querySelectorAll('.frm').forEach(b => b.onclick = () => {
    const f = FRAMES.find(x => x.id === b.dataset.f);
    $('#frNote').textContent = frameNote(f.id);
    if (!f.ok()) { toast(tx('frameHow', f.how())); Sound.blocked(); return; }
    fr = f.id; document.querySelectorAll('.frm').forEach(x => x.classList.toggle('on', x === b));
  });
  $('#nmOk').onclick = () => {
    const v = $('#nmIn').value.trim().replace(/[<>]/g, '').slice(0, 20);
    if (!v) { $('#nmIn').focus(); toast(tx('nameFirst')); return; }
    S.name = v; S.avatar = av; S.frame = fr; ensureId(); save(); closeModal(); pushScore(); startHeartStream(); if (then) then();
  };
}
