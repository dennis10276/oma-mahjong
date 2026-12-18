/* Family dashboard: circles, reports and deletion requests (admin only; these reads and writes need the dashboard's admin sign-in).
   - Kringen: every circle with its owner, players and places; how many new players each player brought in (the
     "oil stain" number from the money plan); the family circle (today's players), where the admin puts players in and out.
   - Meldingen: reports from players (features/circles/screen.js openReport), newest first, with what was shown.
   - Gegevens wissen: "Mijn gegevens wissen" from the app is a request; nothing goes until the admin clicks Wissen here
     (owner, 18 Dec 2026). Wissen = approve ({ t, ok }) and remove everything online now (remove-player.js); the nightly
     job removes the archived recordings, the phone wipes itself next time it opens. Afwijzen = the request goes, nothing
     is removed, and the button comes back in the player's settings.
   Uses the game's own logic for every write (play/js/features/circles/circles.js) and dbGet/dbSend from rules.js.
   Shown when circles are on in the game (RULES.circles.on) or with ?kringen=1. */
'use strict';

const CirclesAdmin = (() => {
  let data = { circles: {}, reports: {}, founders: {}, deletions: {} };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nm = pid => (typeof nameOf === 'function' ? nameOf(pid) : pid);
  const when = t => t ? new Date(t).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  // always: families are live since 2.01 (the game turns them on in the Android app and on omajong.nl, not on this page)
  const shown = () => true;
  const patch = async w => { const r = await dbSend('', w, 'PATCH').catch(() => null); if (!r || !r.ok) alert('Opslaan lukte niet (ben je ingelogd als beheerder?)'); return !!(r && r.ok); };
  const legacyId = () => Object.keys(data.circles).find(cid => data.circles[cid].kind === 'legacy') || '';

  async function load() {
    const [circles, reports, count, seats, deletions] = await Promise.all(['circles', 'reports', 'founders/count', 'founders/seats', 'deletions'].map(p => dbGet(p).catch(() => null)));
    data = { circles: circles || {}, reports: reports || {}, founders: { count: count || 0, seats: seats || {} }, deletions: deletions || {} };
  }

  // who brought whom: a member's invite code belongs to the player who made it (invites/<code>.by is not read here:
  // the circle's owner is taken as the inviter when the code is unknown)
  function oilStain() {
    const brought = {};
    for (const c of Object.values(data.circles)) {
      if (c.kind === 'legacy') continue;
      for (const [pid, m] of Object.entries(c.members || {})) if (m.via && pid !== c.owner && (Number(m.j) || 1) <= Circles.CIRCLES.newPlayerUpTo) brought[c.owner] = (brought[c.owner] || 0) + 1;
    }
    return brought;
  }
  function circlesHTML() {
    const list = Object.entries(data.circles).sort(([, a], [, b]) => (b.kind === 'legacy') - (a.kind === 'legacy') || (a.t || 0) - (b.t || 0));
    const fam = legacyId();
    const brought = oilStain(), owners = Object.keys(brought).length, nNew = Object.values(brought).reduce((a, b) => a + b, 0);
    const rows = list.map(([cid, c]) => {
      const st = Circles.state(c);
      const members = Object.keys(c.members || {}).map(pid => `<span class="ca-m">${esc(c.members[pid].avatar || '')} ${esc(c.members[pid].name || nm(pid))}${cid === fam ? ` <button class="ca-x" data-out="${esc(pid)}" title="Uit de familiekring">✕</button>` : ''}</span>`).join(' ');
      const places = c.kind === 'legacy' ? `${Circles.count(c)} spelers` : `${Circles.count(c)}/${Circles.capOf(c)}`;
      const state = { free: st.pass ? 'Familiepas' : c.kind === 'legacy' ? 'familie' : 'gratis', open: 'gratis week nog niet begonnen', trial: 'gratis week', sleeping: 'slaapt' }[st.id] || '';
      return `<tr><td><b>${esc(c.name)}</b> <button class="ca-x ca-ren" data-rename-c="${esc(cid)}" title="Naam van deze familie veranderen">✏️</button><br><small>${esc(c.kind)} · ${state}</small></td><td>${esc(nm(c.owner))}</td><td>${places}</td><td>${members}</td></tr>`;
    }).join('');
    const others = fam ? Object.keys(SCORES).filter(pid => !data.circles[fam].members?.[pid] && !pid.startsWith('test-') && SCORES[pid]?.name && !hiddenFromRanking(pid, SCORES[pid].name)) : [];
    const famTools = fam ? `<div class="ca-row"><label>Speler in de familiekring zetten <select id="caAdd"><option value="">kies…</option>${others.map(pid => `<option value="${esc(pid)}">${esc(nm(pid))}</option>`).join('')}</select></label><button class="btn" id="caAddGo">Toevoegen</button></div>`
      : `<div class="ca-row"><p>Er is nog geen familiekring. Deze knop maakt hem één keer, met alle spelers van nu, en geeft hen de eerste spelernummers op volgorde van hun eerste spel.</p><button class="btn" id="caMake">Familiekring maken</button></div>`;
    return `<p>${list.length} kringen · ${data.founders.count} van ${Circles.CIRCLES.founders} plekken vergeven · nieuwe spelers via uitnodiging: ${nNew} (door ${owners} spelers, ${owners ? (nNew / owners).toFixed(2) : '0'} per uitnodiger)</p>
      ${famTools}
      <div class="tbl-wrap"><table class="ca-tbl"><tr><th>Kring</th><th>Eigenaar</th><th>Plekken</th><th>Spelers</th></tr>${rows || '<tr><td colspan="4">Nog geen kringen</td></tr>'}</table></div>`;
  }
  function reportsHTML() {
    const list = Object.entries(data.reports).sort(([, a], [, b]) => (a.done === true) - (b.done === true) || (b.t || 0) - (a.t || 0));
    if (!list.length) return '<p>Geen meldingen.</p>';
    const what = { name: 'naam', avatar: 'plaatje', message: 'bericht', other: 'iets anders' };
    return `<div class="tbl-wrap"><table class="ca-tbl"><tr><th>Wanneer</th><th>Over</th><th>Wat</th><th>Door</th><th></th></tr>${list.map(([id, r]) => `<tr class="${r.done ? 'ca-done' : ''}">
      <td>${when(r.t)}</td><td><b>${esc(nm(r.about))}</b><br><small>${esc(data.circles[r.cid]?.name || '')}</small></td>
      <td>${what[r.what] || esc(r.what)}${r.text ? `<br><q>${esc(r.text)}</q>` : ''}</td><td>${esc(nm(r.by))}</td>
      <td>${r.done ? '✓' : `<button class="btn" data-done="${esc(id)}">Afgehandeld</button> <button class="btn" data-rename="${esc(r.about)}">Naam wissen</button> <button class="btn" data-kick="${esc(r.about)}">Uit alle kringen</button>`}</td></tr>`).join('')}</table></div>`;
  }

  // "Mijn gegevens wissen": a number is a request waiting for the admin; { t, ok[, done] } was approved
  const waitingDeletions = () => Object.entries(data.deletions).filter(([, v]) => typeof v === 'number').sort(([, a], [, b]) => a - b);
  function deletionsHTML() {
    const wait = waitingDeletions();
    const done = Object.entries(data.deletions).filter(([, v]) => v && typeof v === 'object' && v.ok).sort(([, a], [, b]) => b.ok - a.ok).slice(0, 5);
    if (!wait.length && !done.length) return '<p>Geen verzoeken.</p>';
    const lvl = pid => SCORES[pid] ? `level ${SCORES[pid].level || 1}` : 'niet meer in de ranglijst';
    return `<p>Niets wordt gewist voordat jij op Wissen klikt. Wij beloven het binnen 30 dagen.</p>
      <div class="tbl-wrap"><table class="ca-tbl"><tr><th>Gevraagd</th><th>Speler</th><th></th></tr>${wait.map(([pid, t]) => `<tr>
      <td>${when(t)}</td><td><b>${esc(nm(pid))}</b><br><small>${esc(lvl(pid))} · ${esc(pid)}</small></td>
      <td><button class="btn" data-del-ok="${esc(pid)}">Wissen…</button> <button class="btn" data-del-no="${esc(pid)}">Afwijzen</button></td></tr>`).join('')}
      ${done.map(([pid, v]) => `<tr class="ca-done"><td>${when(v.t)}</td><td>${nm(pid) === pid ? 'gewiste speler' : esc(nm(pid))}<br><small>${esc(pid)}</small></td><td>gewist ${when(v.ok)}${v.done ? ' · opnames weg ✓' : ' · opnames volgen vannacht'}</td></tr>`).join('')}</table></div>`;
  }
  async function approveDeletion(pid, btn) {
    const t = data.deletions[pid];
    if (typeof t !== 'number') return;
    if (!confirm(`Alles van ${nm(pid)} wissen?\n\nNaam, plaatje, levels en punten, families, hartjes en berichten en de opnames gaan weg. Dit kan niet ongedaan worden.`)) return;
    btn.disabled = true; btn.textContent = 'Bezig…';
    const r = await dbSend(`deletions/${pid}`, { t, ok: { '.sv': 'timestamp' } }).catch(() => null);
    if (!r || !r.ok) { alert('Goedkeuren lukte niet. Ben je ingelogd als beheerder en zijn de nieuwste databaseregels gepubliceerd?'); btn.disabled = false; btn.textContent = 'Wissen…'; return; }
    const res = await RemovePlayer.remove(pid, adminIO());
    if (typeof SCORES !== 'undefined') delete SCORES[pid];
    alert(`${nm(pid)} is gewist${res.failed.length ? ` (${res.failed.length} onderdelen volgen vannacht)` : ''}. De opnames gaan vannacht; de telefoon begint opnieuw zodra het spel weer opent.`);
    render();
  }
  async function refuseDeletion(pid) {
    if (!confirm(`Het verzoek van ${nm(pid)} afwijzen? Er wordt niets gewist; in het spel komt de knop Mijn gegevens wissen terug.`)) return;
    const r = await dbSend(`deletions/${pid}`, null, 'DELETE').catch(() => null);
    if (!r || !r.ok) { alert('Afwijzen lukte niet (ben je ingelogd als beheerder?)'); return; }
    render();
  }

  // the family circle: once, with every current player; seats 1..N by first game
  async function makeFamily() {
    const owner = prompt('Wie is eigenaar van de familiekring? Typ de naam precies zoals in de ranglijst.', '');
    const ownerPid = Object.keys(SCORES).find(pid => SCORES[pid]?.name === owner);
    if (!ownerPid) { alert('Die naam staat niet in de ranglijst.'); return; }
    const pids = Object.keys(SCORES).filter(pid => !pid.startsWith('test-') && SCORES[pid]?.name && !hiddenFromRanking(pid, SCORES[pid].name));
    const first = pid => (events(pid)[0] || {}).t || SCORES[pid].t || Infinity;
    pids.sort((a, b) => first(a) - first(b));
    if (!confirm(`Familiekring maken met ${pids.length} spelers, eigenaar ${owner}? Zij krijgen spelernummer 1 tot ${pids.length}.`)) return;
    const cid = 'cfamily', now = Date.now(), w = {
      [`circles/${cid}/name`]: 'Familie', [`circles/${cid}/owner`]: ownerPid, [`circles/${cid}/kind`]: 'legacy',
      [`circles/${cid}/cap`]: Circles.CIRCLES.cap, [`circles/${cid}/n`]: pids.length, [`circles/${cid}/t`]: now,
    };
    pids.forEach((pid, i) => {
      w[`circles/${cid}/members/${pid}`] = memberCard(pid, now);
      w[`myCircles/${pid}/${cid}`] = now;
      w[`founders/seats/${i + 1}`] = pid; w[`founders/of/${pid}`] = i + 1;
    });
    w['founders/count'] = Math.max(Number(data.founders.count) || 0, pids.length);
    if (await patch(w)) render();
  }
  function memberCard(pid, now) {
    const s = SCORES[pid] || {};
    const card = { name: String(s.name || '?').slice(0, 24), avatar: String(s.avatar || '😊').slice(0, 8), points: Number(s.points) || 0, level: Number(s.level) || 1, j: Number(s.level) || 1, t: now };
    for (const k of ['frame', 'wk', 'wkPts', 'wkV', 'stars', 'perfect', 'title', 'daily', 'prevWk', 'prevWkPts']) if (s[k] !== undefined && s[k] !== '') card[k] = s[k];
    return card;
  }
  async function addToFamily(pid) {
    const cid = legacyId(), c = data.circles[cid]; if (!pid || !c) return;
    const w = { [`circles/${cid}/members/${pid}`]: memberCard(pid, Date.now()), [`circles/${cid}/n`]: Circles.count(c) + 1, [`myCircles/${pid}/${cid}`]: Date.now() };
    // a tester added later also gets a founder seat (one circle free forever, also below level 10; the owner, 2026-12-15)
    const hasSeat = Object.values(data.founders.seats || {}).includes(pid), n = (Number(data.founders.count) || 0) + 1;
    if (!hasSeat && n <= Circles.CIRCLES.founders) Object.assign(w, { [`founders/seats/${n}`]: pid, [`founders/of/${pid}`]: n, 'founders/count': n });
    if (await patch(w)) render();
  }
  async function removeFrom(cid, pid) {
    const c = data.circles[cid]; if (!c?.members?.[pid]) return true;
    return patch({ ...Circles.leaveWrite({ cid, c, pid, by: 'admin' }), [`myCircles/${pid}/${cid}`]: null });
  }
  async function kick(pid) {
    if (!confirm(`${nm(pid)} uit alle kringen halen?`)) return;
    for (const cid of Object.keys(data.circles)) { if (!(await removeFrom(cid, pid))) return; await load(); }
    render();
  }
  async function rename(pid) {
    const w = { [`scores/${pid}/name`]: 'Speler' };
    for (const [cid, c] of Object.entries(data.circles)) if (c.members?.[pid]) w[`circles/${cid}/members/${pid}/name`] = 'Speler';
    if (confirm(`De naam van ${nm(pid)} wordt "Speler".`) && await patch(w)) render();
  }

  async function render() {
    const box = document.getElementById('circlesAdmin');
    if (!box) return;
    box.hidden = !shown();
    if (box.hidden) return;
    await load();
    const open = Object.values(data.reports).filter(r => !r.done).length;
    const asks = waitingDeletions().length;
    box.innerHTML = `<h2>Kringen <button class="btn" id="caRefresh" title="Opnieuw laden">↻</button></h2>${circlesHTML()}
      <h2>Meldingen${open ? ` <span class="ca-badge">${open}</span>` : ''}</h2>${reportsHTML()}
      <h2 id="caDeletions">Gegevens wissen${asks ? ` <span class="ca-badge">${asks}</span>` : ''}</h2>${deletionsHTML()}`;
    box.querySelector('#caRefresh').onclick = render;
    box.querySelector('#caMake')?.addEventListener('click', makeFamily);
    box.querySelector('#caAddGo')?.addEventListener('click', () => addToFamily(box.querySelector('#caAdd').value));
    // the admin renames a family (the rules let the admin write circles/<cid>/name, 1-24 characters)
    box.querySelectorAll('[data-rename-c]').forEach(b => b.onclick = async () => {
      const cid = b.dataset.renameC, c = data.circles[cid]; if (!c) return;
      const name = Circles.cleanName(prompt('Nieuwe naam voor deze familie (hoogstens ' + Circles.CIRCLES.nameMax + ' tekens):', c.name || ''));
      if (!name || name === c.name) return;
      if (await patch({ [`circles/${cid}/name`]: name })) { c.name = name; render(); }
    });
    box.querySelectorAll('[data-out]').forEach(b => b.onclick = async () => { if (confirm(`${nm(b.dataset.out)} uit de familiekring halen?`) && await removeFrom(legacyId(), b.dataset.out)) render(); });
    box.querySelectorAll('[data-done]').forEach(b => b.onclick = async () => { if (await patch({ [`reports/${b.dataset.done}/done`]: true })) render(); });
    box.querySelectorAll('[data-rename]').forEach(b => b.onclick = () => rename(b.dataset.rename));
    box.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => kick(b.dataset.kick));
    box.querySelectorAll('[data-del-ok]').forEach(b => b.onclick = () => approveDeletion(b.dataset.delOk, b));
    box.querySelectorAll('[data-del-no]').forEach(b => b.onclick = () => refuseDeletion(b.dataset.delNo));
  }
  return { render, load, get data() { return data; } };
})();
