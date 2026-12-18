// uses: core/*, rules, lang, tiles, screens (setLang, showIntro)
/* Omajong — settings/settings: the settings pop-up. (No "erase progress" button since 18 Dec 2026, the owner: players
   lost everything with one tap; "delete my data" is a request the owner approves, features/circles/screen.js.) */
'use strict';

// the three-way oma/opa row (2.02 H): the mark the family sees, or off
const omaSetRow = () => { const cur = S.oma70 === true && ['oma', 'opa'].includes(S.gp) ? S.gp : '';
  return `<div class="set-row set-gp">${fx('set_oma70')}<span class="lang-pick gp-pick">${[['oma', 'gpOmaShort'], ['opa', 'gpOpaShort'], ['', 'gpOff']].map(([g, k]) => `<button class="lp${g === cur ? ' on' : ''}" data-gp="${g}">${tx(k)}</button>`).join('')}</span></div>`; };
// the emoji style (owner, 2026-12-18): the phone's own, Google's (Android) or Microsoft's 3D; looks/looks.js applyEmoji
const emoSetRow = () => `<div class="set-row set-emo">${fx('set_emo')}<span class="lang-pick emo-pick">${emoChoices().map(([v, n]) =>
  `<button class="lp${v === emoStyle() ? ' on' : ''}" data-emo="${v}">${n}</button>`).join('')}</span></div>`;
function openSettings() {
  const rows = ['sfx', 'music', 'musicShuffle', 'vibrate', ...(S.calm || S.calmSeen ? ['calm'] : []), ...(S.oma70 !== undefined ? ['oma70'] : [])];   // (oma70: "70 or older", once she was asked, features/grandma/grandma.js)   // (calm: the calm clock once she was offered it or switched it, features/clock/clock.js)   // no corner-numbers row: the classic tiles never show them (owner, 2026-11-26)
  const cur = langOf(S);
  openModal(`<h2>${tx('settings')}</h2>
    <div class="set-row">${fx('set_lang')}<span class="lang-pick">${Object.entries(LANGS).map(([c, n]) => `<button class="lp${c === cur ? ' on' : ''}" data-lang="${c}">${n}</button>`).join('')}</span></div>
    ${emoSetRow()}
    ${rows.map(k => k === 'oma70' ? omaSetRow() : `<div class="set-row">${fx('set_' + k)}<button class="tog ${S[k] ? 'on' : ''}" data-k="${k}"></button></div>`).join('')}
    ${remindSettingsHTML()}
    <button class="big-btn gold" id="mHow"><span class="bb-text"><b>${tx('howToPlay')}</b></span></button>
    ${googleSettingsHTML()}
    <button class="link-btn" id="mRestore">${tx('restoreBtn')}</button>
    <button class="link-btn" id="mClose">${tx('close')}</button>
    ${circlesOn() ? deleteDataRow() : ''}
    ${adPrivacyBtn()}
    <div class="version">${tx('version', shownVersion(APP_VERSION))}</div>`);
  $('#modalBox').querySelectorAll('.lp').forEach(b => b.onclick = () => { setLang(b.dataset.lang); openSettings(); });
  $('#modalBox').querySelectorAll('.tog').forEach(t => t.onclick = () => {
    const k = t.dataset.k; S[k] = !S[k]; t.classList.toggle('on', S[k]); save();
    if (k === 'calm') setCalm(S.calm, 'settings');
    if (k === 'sfx') Sound.setSfx(S.sfx);
    if (k === 'music') Sound.setMusic(S.music);
    if (k === 'musicShuffle') Sound.refreshShuffle();
    if (k === 'vibrate' && S.vibrate) buzz(40);
  });
  // "Ik ben 70 of ouder": 👵 Oma / 👴 Opa / uit (2.02 H; grandma/grandma.js setGp)
  $('#modalBox').querySelectorAll('[data-gp]').forEach(b => b.onclick = () => { setGp(b.dataset.gp); openSettings(); });
  $('#modalBox').querySelectorAll('[data-emo]').forEach(b => b.onclick = () => { Sound.select(); setEmoji(b.dataset.emo); openSettings(); });
  $('#mHow').onclick = () => showIntro();
  // "delete my data" goes on with circles: only then are the deletions/ queue and the owner's deletes in the
  // published rules, so everything really goes (before that the phone would reset while the data stayed online)
  if ($('#mDelete')) $('#mDelete').onclick = confirmDeleteData;
  if (S.delAsked) checkDeletion().then(st => { if (st === 'refused' && !modalFree() && $('#mDelAsked')) openSettings(); });   // (the owner may have answered meanwhile)
  $('#mRestore').onclick = () => askRestore();
  bindGoogleSettings();
  bindRemindSettings(openSettings);   // (features/remind: the Seintjes section, Android app only)
  $('#mClose').onclick = closeModal;
  adPrivacyBind();
}
