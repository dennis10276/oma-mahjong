/* Family dashboard: global level lock (admin only).
   Writes { k: 'cfg', t, blockedFrom, m0, m1, m2 } to plays/cfg-global using the existing Firebase rules
   (admins may write plays/cfg-*; every signed-in phone may read plays/cfg-*; string fields <= 40 chars,
   so the optional message is split into m0/m1/m2 via msgParts/msgText from play/js/rules.js).
   blockedFrom >= 1 locks that level and all above; blockedFrom === 0 explicitly opens all levels. */
'use strict';

const LevelLock = (() => {
  const KEY = 'cfg-global';
  const MAX_LEN = 114;   // 3 × 38 UTF-16 code units (msgParts in rules.js; Firebase rule max is 40/field)
  const localEvents = [];
  let dirty = false, busy = false, statusNote = '';

  const canUse = () => !FIREBASE_KEY || (typeof DashAuth !== 'undefined' && DashAuth.admin());
  const fmtWhen = t => t ? new Date(t).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

  function state() {
    const list = [...(typeof events === 'function' ? events(KEY) : []), ...localEvents]
      .filter(e => e && e.k === 'cfg')
      .sort((a, b) => (a.t || 0) - (b.t || 0));
    const cfg = typeof playerCfg === 'function' ? playerCfg(list) : {};
    const hasRemote = 'blockedFrom' in cfg;
    const remoteFrom = Number(cfg.blockedFrom) || 0;
    const ruleFrom = (typeof RULES !== 'undefined' && RULES.levels && RULES.levels.blockedFrom) || null;
    const effectiveFrom = hasRemote ? (remoteFrom > 0 ? remoteFrom : null) : ruleFrom;
    const msg = typeof msgText === 'function' ? msgText(cfg) : [cfg.m0, cfg.m1, cfg.m2].filter(Boolean).join('');
    const lastEvt = list.filter(e => 'blockedFrom' in e).pop() || null;
    return { hasRemote, remoteFrom, ruleFrom, effectiveFrom, msg, lastT: lastEvt ? lastEvt.t : 0 };
  }

  function packMessage(raw) {
    const clean = String(raw || '').trim();
    const parts = typeof msgParts === 'function' ? msgParts(clean) : { m0: clean.slice(0, 38), m1: clean.slice(38, 76), m2: clean.slice(76, 114) };
    const m0 = parts.m0 || '', m1 = parts.m1 || '', m2 = parts.m2 || '';
    const fits = (m0 + m1 + m2) === clean;
    return { m0, m1, m2, fits, len: clean.length };
  }

  async function savePayload(body, okText) {
    if (FIREBASE_KEY && (!DashAuth || !DashAuth.admin())) {
      alert('Log eerst in met Google als beheerder.');
      return false;
    }
    busy = true;
    statusNote = 'Opslaan…';
    setBusyUI(true);
    try {
      const r = await dbSend(`plays/${KEY}`, body, 'POST');
      if (!r || !r.ok) throw new Error('HTTP ' + (r ? r.status : '?'));
      localEvents.push(body);
      dirty = false;
      statusNote = okText;
      if (typeof refetch === 'function') refetch(KEY);
      busy = false;
      render(true);
      return true;
    } catch (e) {
      statusNote = 'Opslaan lukte niet (' + (e && e.message || 'fout') + '). Controleer verbinding en beheerder-login.';
      busy = false;
      setBusyUI(false);
      return false;
    }
  }

  function setBusyUI(isBusy) {
    const el = document.getElementById('levelLockBox');
    if (!el) return;
    el.querySelectorAll('input, button').forEach(n => { n.disabled = isBusy; });
    const st = el.querySelector('#llStatus');
    if (st) st.textContent = statusNote;
  }

  function render(force = false) {
    const el = document.getElementById('levelLockBox');
    if (!el) return;
    if (!canUse()) { el.hidden = true; return; }
    if (!force && (busy || dirty || (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT'))) return;

    const st = state();
    const open = lsGet('dash.levelLockOpen', null) ?? true;
    const sum = st.effectiveFrom
      ? `vanaf level ${st.effectiveFrom} gesloten${st.msg ? ` · “${esc(st.msg)}”` : ''}`
      : 'alle levels open';
    const liveInfo = st.hasRemote
      ? (st.effectiveFrom
          ? `Opgeslagen in database: <b>level ${st.effectiveFrom}+ gesloten</b>${st.msg ? ` met bericht “${esc(st.msg)}”` : ' (standaardtekst)'}${st.lastT ? ` · ${fmtWhen(st.lastT)}` : ''}.`
          : `Opgeslagen in database: <b>alle levels open</b>${st.lastT ? ` · ${fmtWhen(st.lastT)}` : ''}.`)
      : `Nog niet via dashboard ingesteld (app-standaard: <b>${st.ruleFrom ? `level ${st.ruleFrom}+ gesloten` : 'alle levels open'}</b>).`;

    const html = `<details class="cfg-box"${open ? ' open' : ''}>
      <summary><h2>🔒 Levels blokkeren (alle spelers)</h2><span class="cfg-sum">${sum}</span></summary>
      <div class="ll-form">
        <label class="ll-field ll-num">
          <span>Blokkeer vanaf level</span>
          <div class="ll-num-row">
            <input type="number" id="llFrom" min="1" max="100000" step="1" placeholder="bijv. 350" value="${st.effectiveFrom || ''}"${busy ? ' disabled' : ''}>
            <button type="button" class="btn ll-quick" data-ll-preset="350"${busy ? ' disabled' : ''}>350+</button>
          </div>
        </label>
        <label class="ll-field ll-msg">
          <span>Bericht op het level <small id="llCount">(${st.msg.length}/${MAX_LEN})</small></span>
          <input type="text" id="llMsg" maxlength="${MAX_LEN}" list="llMsgIdeas" placeholder="Optioneel, bijv. Locked until further notice" value="${esc(st.msg)}"${busy ? ' disabled' : ''}>
          <datalist id="llMsgIdeas">
            <option value="Locked until further notice">
            <option value="Tijdelijk gesloten — nieuwe levels komen eraan!">
            <option value="Levels vanaf hier zijn tijdelijk op slot. Speel gerust eerdere levels of de dagpuzzel.">
          </datalist>
        </label>
        <div class="ll-actions">
          <button type="button" class="rc-btn ll-save" id="llSave"${busy ? ' disabled' : ''}>🔒 Blokkeren opslaan</button>
          <button type="button" class="rc-btn" id="llUnlock"${busy || (!st.effectiveFrom && st.hasRemote) ? ' disabled' : ''}>🔓 Alles openen</button>
        </div>
      </div>
      <p class="cfg-note">${liveInfo} <span class="ll-status" id="llStatus">${esc(statusNote)}</span></p>
      <p class="cfg-note">Geldt voor alle spelers en beide routes (dagpuzzel en eerdere levels blijven open). Telefoons nemen dit over zodra de app <code>plays/cfg-global</code> ondersteunt.</p>
    </details>`;

    if (el.dataset.html !== html || force) {
      el.innerHTML = html;
      el.dataset.html = html;
      const details = el.querySelector('details');
      details.addEventListener('toggle', e => { lsSet('dash.levelLockOpen', e.target.open); el.dataset.html = ''; });

      const fromInp = el.querySelector('#llFrom');
      const msgInp = el.querySelector('#llMsg');
      const countEl = el.querySelector('#llCount');
      const updateCount = () => {
        const p = packMessage(msgInp.value);
        countEl.textContent = p.fits ? `(${p.len}/${MAX_LEN})` : `(${p.len}/${MAX_LEN} — te lang door emoji)`;
        countEl.style.color = p.fits ? '' : 'var(--bad, #c0392b)';
      };
      fromInp.addEventListener('input', () => { dirty = true; statusNote = ''; });
      msgInp.addEventListener('input', () => { dirty = true; statusNote = ''; updateCount(); });
      el.querySelectorAll('[data-ll-preset]').forEach(btn => btn.onclick = () => {
        fromInp.value = btn.dataset.llPreset;
        dirty = true;
        statusNote = '';
        msgInp.focus();
      });

      el.querySelector('#llSave').onclick = () => {
        const n = Math.floor(Number(fromInp.value));
        if (!Number.isFinite(n) || n < 1) {
          alert('Vul een geldig levelnummer in (bijv. 350), of klik op "Alles openen" om de blokkade op te heffen.');
          fromInp.focus();
          return;
        }
        const p = packMessage(msgInp.value);
        if (!p.fits) {
          alert('Het bericht is iets te lang (emoji tellen dubbel). Maak het een paar tekens korter.');
          msgInp.focus();
          return;
        }
        savePayload({ k: 'cfg', t: Date.now(), blockedFrom: n, m0: p.m0, m1: p.m1, m2: p.m2 }, `✓ Opgeslagen (level ${n}+ gesloten).`);
      };

      el.querySelector('#llUnlock').onclick = () => {
        savePayload({ k: 'cfg', t: Date.now(), blockedFrom: 0, m0: '', m1: '', m2: '' }, '✓ Opgeslagen (alle levels open).');
      };
    }
    el.hidden = false;
  }

  return { render, state, packMessage };
})();
