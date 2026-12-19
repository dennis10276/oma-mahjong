// uses: rules (RULES.move, RESTORE, dbGet, dbSend, esc), lang, core/* (S, save, Auth, openModal, toast, IS_IOS), board (clearCur), telemetry, family/presence (pushScore), restore/restore (confirm screen texts)
/* Oma's Mahjong — move/move: the game moves from its old web address to its own, RULES.move.home (omasmahjong.nl since
   19 Dec 2026; before that omajong.nl, now RULES.move.prev, which keeps serving the same game).

   Android app: nothing to do here. It runs from its own files and only takes its updates from RULES.move.home
   (core/update.js), so its progress simply stays.

   Browser and iPhone: progress lives in the browser's storage of ONE address, so it cannot follow by itself.
     Old address (RULES.move.on, the page is not under RULES.move.home): every start shows "Oma's Mahjong verhuist".
       The phone makes a one-time handover code: handover/<CODE> = { pid, t, save } (only the owner of pid may
       write it, the rules accept it for an hour). In a browser one tap goes to <home>?overzetten=<CODE>.
       A home-screen app on an iPhone cannot take its storage along (a new home-screen app starts empty, it
       does not share Safari's storage), so it shows the code with the steps: open omasmahjong.nl/play in Safari,
       put it on the home screen, open the new icon and type the code there.
       "Later" plays on at the old address; the screen comes back at the next start.
     New address: ?overzetten=<CODE> (or a code typed in "Ik speel al op een andere telefoon"/settings) takes
       over the player id with Auth.claimWithCode and puts the exact save back (coins, themes, everything).
       A fresh home-screen app on the new address asks once whether the player has a handover code.
   Fallback when the old address cannot write a code (not signed in, the rules refuse): in a browser the save
   travels in the address itself (#verhuis=<save>, never sent to any server); the new address then claims the
   player id the ordinary way. */
'use strict';

const Move = (() => {
  const M = RULES.move;
  const LAST = 'omamj.move';            // the code this phone made last (so it can throw it away)
  const web = () => /^https?:$/.test(location.protocol);
  const here = () => location.origin + location.pathname;
  const atHome = () => web() && here().startsWith(M.home);
  // omajong.nl/play/ (M.prev, the second move, 19 Dec 2026): a browser hops over by itself (silentMove), a home-screen app
  // there plays on quietly (it would lose its storage without the re-install steps, and the game there is the same)
  const atPrev = () => !!M.prev && web() && here().startsWith(M.prev);
  const isOld = () => !!M.on && web() && !atHome() && !(atPrev() && standalone());
  const standalone = () => !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
  const iosApp = () => IS_IOS && standalone();       // a home-screen app on an iPhone/iPad
  const iosSafari = () => IS_IOS && !standalone();
  const played = s => !!s && ((Number(s.level) || 1) > 1 || Object.keys(s.stars || {}).length > 0 || Object.keys(s.daily || {}).length > 0);
  const isHandover = code => restoreClean(code).length === M.codeLen;

  // ---------- website addresses (after the move the game links to RULES.move.site, not to the old pages) ----------
  const PAGES = { terms: ['voorwaarden/', 'en/terms/'], privacy: ['privacy/', 'en/privacy/'], invite: ['uitnodiging/', 'en/invite/'], help: ['hulp/', 'en/help/'] };
  const siteUrl = key => M.site + (PAGES[key] ? PAGES[key][isEn() ? 1 : 0] : '');
  // the invite link: the website's landing page (it explains the game and opens it with ?kring=<code>)
  // fam (2026-12-19): { name, n, free } of the family, shown on the website's invite page (it cannot read families itself)
  const inviteLink = (code, name, fam) => siteUrl('invite') + '?c=' + encodeURIComponent(code) + (name ? '&van=' + encodeURIComponent(String(name).slice(0, 24)) : '')
    + (fam && fam.name ? '&f=' + encodeURIComponent(String(fam.name).slice(0, 24)) + (fam.n > 0 ? '&n=' + Math.floor(fam.n) : '') + (fam.free > 0 ? '&v=' + Math.floor(fam.free) : '') : '');

  function newCode() {
    const ch = RESTORE.chars, r = new Uint32Array(M.codeLen);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(r) : r.forEach((_, i) => { r[i] = Math.floor(Math.random() * 4294967296); });
    return Array.from(r, n => ch[n % ch.length]).join('');
  }

  // ---------- the old address ----------
  /* A fresh handover code with the save of this moment ('' when the database refuses or cannot be reached). */
  async function makeCode() {
    if (!S.pid || !Auth.on()) return '';
    await Auth.ready();
    if (!Auth.owns(S.pid)) return '';
    try { await flushLog(); } catch (e) { }
    try { await pushScore(); } catch (e) { }
    let last = null;
    try { last = JSON.parse(localStorage.getItem(LAST) || 'null'); } catch (e) { }
    if (last && last.code) dbSend(`handover/${last.code}`, null, 'DELETE').catch(() => { });   // only one code per phone
    for (let i = 0; i < 3; i++) {
      const code = newCode();
      try {
        const r = await dbSend(`handover/${code}`, { pid: S.pid, t: { '.sv': 'timestamp' }, save: JSON.stringify(S) });
        if (r.ok) { try { localStorage.setItem(LAST, JSON.stringify({ code, t: Date.now() })); } catch (e) { } return code; }
      } catch (e) { return ''; }
    }
    return '';
  }
  const target = code => M.home + (code ? '?overzetten=' + code : '');
  // the save in the address itself (browsers only, when no code could be made)
  function hashTarget() {
    try { return M.home + '#verhuis=' + btoa(unescape(encodeURIComponent(JSON.stringify(S)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (e) { return M.home; }
  }
  function go(url) { try { logEvt('move', { lv: S.level, how: /overzetten=/.test(url) ? 'code' : /verhuis=/.test(url) ? 'hash' : 'new' }); flushLog(); } catch (e) { } setTimeout(() => location.assign(url), 250); }

  /* The moving screen. code: undefined = still being made, '' = none could be made, else the code. */
  function oldScreen(code, ios = iosApp()) {
    const fresh = !played(S);
    const hhmm = new Date(Date.now() + M.codeMin * 60000).toLocaleTimeString(isEn() ? 'en-GB' : 'nl-NL', { hour: '2-digit', minute: '2-digit' });
    let body;
    if (fresh) body = `<button class="big-btn play" id="mvGo"><span class="bb-text"><b>${tx('mvGoFresh')}</b></span></button>`;
    else if (code === undefined) body = `<p class="note">${tx('mvBusy')}</p>`;
    else if (ios && !code) body = `<p class="rc-msg" style="color:#a33">${tx('mvNoCode')}</p><button class="big-btn play" id="mvAgain"><span class="bb-text"><b>${tx('mvRetry')}</b></span></button>`;
    else if (ios) body = `<p class="mv-code-box">${tx('mvCodeIs')}<br><b class="mv-code">${code}</b><br><span class="note small">${tx('mvValid', hhmm)}</span></p>
        <ol class="mv-steps">${tx('mvIosSteps')}</ol>
        <a class="big-btn play" id="mvOpen" href="${esc(M.home)}" target="_blank" rel="noopener"><span class="bb-text"><b>${tx('mvOpen')}</b></span></a>`;
    else body = `<p>${tx('mvGoNote')}</p><button class="big-btn play" id="mvGo"><span class="bb-text"><b>${tx('mvGo')}</b></span></button>`;
    openModal(`<div class="sun-big">🏡</div><h2>${tx('mvTitle')}</h2>
      <p>${tx('mvWhy')}</p>
      ${body}
      <button class="link-btn" id="mvLater">${tx('mvLater')}</button>`, true, null, 'move-panel');
    $('#mvLater').onclick = () => { try { logEvt('moveLater', { lv: S.level }); } catch (e) { } closeModal(); };
    if ($('#mvAgain')) $('#mvAgain').onclick = showOld;
    if ($('#mvGo')) $('#mvGo').onclick = () => go(fresh ? target('') : code ? target(code) : hashTarget());
  }
  /* omajong.nl in a browser (RULES.move.prev; owner, 19 Dec 2026: "I want this move to happen without players noticing
     and informing"): no screen. The game hops to omasmahjong.nl with the whole save (a handover code, or the save in the
     address), and an invite she came with travels along: inside the save (S.inviteCode, main.js keeps it there), or for a
     new player as ?kring= / ?familie= (main.js has already taken the link out of this address). The new address takes it
     in without a word. */
  async function silentMove() {
    window.__mjMoving = true;
    const had = played(S);
    const code = had ? await makeCode().catch(() => '') : '';
    const u = new URL(M.home);
    const door = typeof famDoor === 'string' ? famDoor : '';   // (main.js: the family door of this start)
    if (!had && S.inviteCode) u.searchParams.set('kring', S.inviteCode);
    else if (!had && door) u.searchParams.set('familie', door);
    if (code) u.searchParams.set('overzetten', code);
    if (had) u.searchParams.set('stil', '1');
    let url = u.href;
    if (had && !code) { const h = hashTarget(); url += h.slice(h.indexOf('#')); }
    try { logEvt('move', { lv: S.level, how: code ? 'code' : had ? 'hash' : 'new', quiet: 1 }); flushLog(); } catch (e) { }
    setTimeout(() => location.replace(url), 150);
  }
  function showOld() {
    oldScreen(played(S) ? undefined : '');
    if (!played(S)) return;
    makeCode().then(code => { if (!modalFree() && $('#mvLater')) oldScreen(code); });
  }

  // ---------- the new address ----------
  async function fetchHandover(code) {
    const h = await dbGet(`handover/${code}`).catch(() => null);
    if (!h || typeof h.pid !== 'string' || Date.now() - (Number(h.t) || 0) > 3600000) return null;
    return h;
  }
  // the exact save from the old address, through the same migration any stored save goes through
  function movedSave(pid, saveJson) {
    let raw = null;
    try { raw = JSON.parse(saveJson); } catch (e) { }
    if (!raw || typeof raw !== 'object') return null;
    const next = ShopEconomy.loadAndMigrateSave(JSON.stringify({ ...raw, pid: pid || raw.pid })).S;
    return next && next.pid ? next : null;
  }
  /* code -> { next } (claimed: this account owns the player now) or { err: 'none' | 'fail' } */
  async function claim(code) {
    const h = await fetchHandover(code);
    if (!h) return { err: 'none' };
    if (Auth.on() && !(await Auth.claimWithCode(h.pid, code))) return { err: 'fail' };
    const next = h.save ? movedSave(h.pid, h.save) : null;
    if (next) return { next };
    // (a code without a save: rebuild it from the database, like a restore code)
    const score = await dbGet(`scores/${h.pid}`).catch(() => null);
    if (!score) return { err: 'none' };
    const events = Object.values(await dbGet(`plays/${h.pid}`).catch(() => null) || {});
    const cfgEv = Object.values(await dbGet(`plays/${cfgKey(h.pid)}`).catch(() => null) || {});
    return { next: buildRestoredSave(h.pid, score, events, playerCfg(cfgEv), {}) };
  }
  function adopt(next, code, how, quiet = false) {
    Object.keys(S).forEach(k => delete S[k]);
    Object.assign(S, next, { movedIn: { code: code || '', t: Date.now(), how, ...(quiet ? { shown: true, quiet: true } : {}) } });   // (quiet: no welcome)
    clearCur(); G = null;
    if (!save()) { toast(tx('rcFail')); return false; }
    // the code is used up, except in Safari on an iPhone: the home-screen app still needs it (its own storage)
    if (code && !iosSafari()) dbSend(`handover/${code}`, null, 'DELETE').catch(() => { });
    try { logEvt('moved', { lv: S.level, how }); flushLog(); } catch (e) { }
    pushScore().catch(() => { });
    return true;
  }
  // "do you want to replace what you played here?" only when this browser already has its own progress
  function confirmMove(next, code, how, back = null, quiet = false) {
    const mine = played(S) && S.pid !== next.pid;
    // (the address keeps a family link that came along, e.g. ?kring=; __mjMoving: tests wait for the page after it)
    const doIt = () => { if (adopt(next, code, how, quiet)) { window.__mjMoving = true; location.replace(location.pathname + location.search); } };
    if (!mine) return doIt();
    openModal(`<h2>${tx('rcFound', esc(next.name || ''))}</h2>
      <p style="font-size:40px;margin:6px 0">${esc(next.avatar || '😊')}</p>
      <p>${tx('rcWhat', next.level, totalStarsOf(next))}</p>
      <p style="color:#a33">${tx('rcReplace', S.level)}</p>
      <button class="big-btn play" id="mvYes"><span class="bb-text"><b>${tx('mvYes')}</b></span></button>
      <button class="link-btn" id="mvNo">${tx('close')}</button>`, true, back);
    $('#mvNo').onclick = closeModal;
    $('#mvYes').onclick = () => { $('#mvYes').disabled = true; modalOnClose = null; doIt(); };
  }
  // a code typed in the restore screen (restore/restore.js hands 8-character codes over to here)
  async function typed(code, msg, btn, back) {
    btn.disabled = true; msg.style.color = ''; msg.textContent = tx('rcBusy');
    const r = await claim(code).catch(() => ({ err: 'fail' }));
    if (r.err) { btn.disabled = false; msg.style.color = '#a33'; msg.textContent = tx(r.err === 'none' ? 'mvCodeNone' : 'rcFail'); return; }
    confirmMove(r.next, code, 'typed', back);
  }
  // after the reload: welcome, and on an iPhone in Safari how to put the game on the home screen
  function welcome() {
    const m = S.movedIn;
    if (!m || m.shown) return;
    m.shown = true; save();
    const ios = iosSafari() && m.code && Date.now() - m.t < M.codeMin * 60000;
    openModal(`<div class="sun-big">🏡</div><h2>${tx('mvWelcome', esc(S.name || ''))}</h2>
      <p>${tx('mvWelcomeText', S.level)}</p>
      ${ios ? `<p style="text-align:left">${tx('mvIosHome', m.code)}</p>` : `<p class="note">${tx('mvOldIcon')}</p>`}
      <button class="big-btn play" id="mvOk"><span class="bb-text"><b>${tx('gotIt')}</b></span></button>`, true, null, 'move-panel');
    $('#mvOk').onclick = closeModal;
  }
  // A fresh player on the new address (a home-screen app, Safari or any browser): ask once whether they played
  // before. In a browser one tap opens the old address, which sends the progress here (?overzetten=CODE);
  // a home-screen app cannot reach the old icon's storage, so it says where the code is shown.
  // (freshDue: that question is still to come in this start; a waiting invite or family link lets it go first)
  const freshDue = () => web() && atHome() && !played(S) && !S.moveAsked && performance.now() < 1500;
  function askFresh() {
    if (played(S) || S.moveAsked) return;
    S.moveAsked = true; save();
    openModal(`<div class="sun-big">🏡</div><h2>${tx('mvAskTitle')}</h2>
      <p>${tx('mvAskText')}</p>
      ${iosApp() ? '' : `<button class="big-btn play" id="mvOld"><span class="bb-text"><b>${tx('mvOpenOld')}</b></span></button>`}
      ${IS_IOS ? `<p class="note small" style="text-align:left">${tx('mvAskIos')}</p>` : ''}
      <button class="${iosApp() ? 'big-btn play' : 'btn2'}" id="mvHave">${iosApp() ? `<span class="bb-text"><b>${tx('mvHave')}</b></span>` : tx('mvHave')}</button>
      <p class="note small">${tx('mvAskCodes')}</p>
      <button class="link-btn" id="mvNew">${tx('mvNew')}</button>`, true);
    $('#mvNew').onclick = closeModal;
    $('#mvHave').onclick = () => askRestore();
    if ($('#mvOld')) $('#mvOld').onclick = () => { closeModal(); setTimeout(() => location.assign(M.prev || M.old), 150); };   // (omajong.nl: where web players were last)
  }

  async function boot() {
    if (!web()) return;                                   // the Android app: nothing moves
    if (isOld() && atPrev()) return silentMove();
    if (isOld()) {   // as soon as the home screen is free (another pop-up may come first)
      const tryShow = () => { if (curScreen === 'home' && modalFree()) showOld(); else setTimeout(tryShow, 700); };
      setTimeout(tryShow, 600);
      return;
    }
    if (!atHome()) return;
    const q = new URLSearchParams(location.search), code = restoreClean(q.get('overzetten')), quiet = q.get('stil') === '1';
    const hash = /^#verhuis=([\w-]+)$/.exec(location.hash);
    if (code || hash || quiet) {
      q.delete('overzetten'); q.delete('stil');
      try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); } catch (e) { }
    }
    if (code.length === M.codeLen) {
      const r = await claim(code).catch(() => ({ err: 'fail' }));
      if (r.next) return confirmMove(r.next, code, 'link', null, quiet);
      openModal(`<h2>${tx('mvTitleHere')}</h2><p style="color:#a33">${tx(r.err === 'none' ? 'mvCodeNone' : 'rcFail')}</p>
        <button class="big-btn play" id="mvTry"><span class="bb-text"><b>${tx('mvHave')}</b></span></button>
        <button class="link-btn" id="mvNo">${tx('close')}</button>`, true);
      $('#mvTry').onclick = () => askRestore(); $('#mvNo').onclick = closeModal;
      return;
    }
    if (hash) {
      let json = '';
      try { json = decodeURIComponent(escape(atob(hash[1].replace(/-/g, '+').replace(/_/g, '/')))); } catch (e) { }
      const next = movedSave('', json);
      if (next) return confirmMove(next, '', 'hash', null, quiet);
    }
    if (S.movedIn && !S.movedIn.shown) return setTimeout(welcome, 400);
    setTimeout(() => { if (curScreen === 'home' && modalFree()) askFresh(); }, 900);
  }

  return { boot, oldScreen, isOld, atHome, atPrev, isHandover, typed, claim, makeCode, inviteLink, siteUrl, newCode, iosSafari, iosApp, freshDue };
})();
