// uses: core/*, rules, lang, tiles, screens (setLang, showIntro)
/* Oma's Mahjong — settings/settings: the settings pop-up. Sluiten is the full button right under "Hoe speel je?"; the rarely
   used actions (new phone, Google, ads, delete my data) sit apart in a quiet footer under a line, delete last (the owner
   2026-12-19 on Sluiten between "Nieuwe telefoon" and "Mijn gegevens wissen": "do something"). (No "erase progress" button since 18 Dec 2026, the owner: players
   lost everything with one tap; "delete my data" is a request the owner approves, features/circles/screen.js.) */
'use strict';

// the three-way oma/opa row (2.02 H): the mark the family sees, or off
const omaSetRow = () => { const cur = S.oma70 === true && ['oma', 'opa'].includes(S.gp) ? S.gp : '';
  return `<div class="set-row set-gp">${fx('set_oma70')}<span class="lang-pick gp-pick">${[['oma', 'gpOmaShort'], ['opa', 'gpOpaShort'], ['', 'gpOff']].map(([g, k]) => `<button class="lp${g === cur ? ' on' : ''}" data-gp="${g}">${tx(k)}</button>`).join('')}</span></div>`; };
// the emoji style (owner, 2026-12-18): one line with the set in use; a tap opens the picker (looks/looks.js EMO_SETS)
const emoSetRow = () => `<div class="set-row set-emo">${fx('set_emo')}<button class="lp emo-cur" id="mEmo">${esc(emoName())} ›</button></div>`;
const EMO_PREVIEW = '🌻🐝🐞🍓🧁';
// the picker: the phone's own first, then every set with a strip of five of its emoji (a picture, so no font is fetched to show it)
function openEmojiPicker() {
  const cur = emoStyle();
  openModal(`<h2>${tx('emoTitle')}</h2>
    <div class="emo-list">${emoChoices().map(([v, n]) => `<button class="emo-opt${v === cur ? ' on' : ''}" data-emo="${v}"><b>${esc(n)}</b>` +
      (v ? `<img class="emo-strip" alt="" src="fonts/emoji-${v}.png">` : `<span class="emo-strip own">${[...EMO_PREVIEW].map(c => `<i>${c}</i>`).join('')}</span>`) + `</button>`).join('')}</div>
    <button class="link-btn" id="mEmoBack">${tx('close')}</button>
    <div class="emo-credit">${tx('emoCredit')}</div>`);
  // an Android app from before the strips (2.02.2 and older) has none built in: the website's
  $('#modalBox').querySelectorAll('img.emo-strip').forEach(im => im.addEventListener('error', () => {
    if (!im.dataset.web) { im.dataset.web = 1; im.src = 'https://omajong.nl/play/' + im.getAttribute('src'); } }));
  $('#modalBox').querySelectorAll('[data-emo]').forEach(b => b.onclick = () => { Sound.select(); setEmoji(b.dataset.emo); openEmojiPicker(); });
  $('#mEmoBack').onclick = openSettings;
}
function openSettings() {
  const rows = ['sfx', 'music', 'musicShuffle', 'vibrate', ...(calmRowOn() ? ['calm'] : []), ...(S.oma70 !== undefined ? ['oma70'] : []), ...(circlesOn() && S.world !== undefined ? ['world'] : [])];   // (oma70: "70 or older", once she was asked, features/grandma/grandma.js)   // (calm: the calm clock once she was offered it or switched it, features/clock/clock.js)   // (world: in 🌐 Iedereen, once she answered on the ranking, family/ranking.js)   // no corner-numbers row: the classic tiles never show them (owner, 2026-11-26)
  const cur = langOf(S);
  openModal(`<h2>${tx('settings')}</h2>
    <div class="set-row">${fx('set_lang')}<span class="lang-pick">${Object.entries(LANGS).map(([c, n]) => `<button class="lp${c === cur ? ' on' : ''}" data-lang="${c}">${n}</button>`).join('')}</span></div>
    ${emoSetRow()}
    ${rows.map(k => k === 'oma70' ? omaSetRow() : `<div class="set-row">${fx('set_' + k)}<button class="tog ${S[k] ? 'on' : ''}" data-k="${k}"></button></div>`).join('')}
    ${remindSettingsHTML()}
    <button class="big-btn gold" id="mHow"><span class="bb-text"><b>${tx('howToPlay')}</b></span></button>
    <button class="btn2 set-close" id="mClose">${tx('close')}</button>
    <div class="set-foot">
      ${googleSettingsHTML()}
      <button class="link-btn" id="mRestore">${tx('restoreBtn')}</button>
      ${adPrivacyBtn()}
      ${circlesOn() ? deleteDataRow() : ''}
      <div class="version">${tx('version', shownVersion(APP_VERSION))}</div>
    </div>`);
  $('#modalBox').querySelectorAll('.lp').forEach(b => b.onclick = () => { setLang(b.dataset.lang); openSettings(); });
  $('#modalBox').querySelectorAll('.tog').forEach(t => t.onclick = () => {
    const k = t.dataset.k; S[k] = !S[k]; t.classList.toggle('on', S[k]); save();
    if (k === 'calm') setCalm(S.calm, 'settings');
    if (k === 'sfx') Sound.setSfx(S.sfx);
    if (k === 'music') Sound.setMusic(S.music);
    if (k === 'musicShuffle') Sound.refreshShuffle();
    if (k === 'vibrate' && S.vibrate) buzz(40);
    if (k === 'world') setWorld(S.world);
  });
  // "Ik ben 70 of ouder": 👵 Oma / 👴 Opa / uit (2.02 H; grandma/grandma.js setGp)
  $('#modalBox').querySelectorAll('[data-gp]').forEach(b => b.onclick = () => { setGp(b.dataset.gp); openSettings(); });
  $('#mEmo').onclick = () => { Sound.select(); openEmojiPicker(); };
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
