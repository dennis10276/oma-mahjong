// uses: core/*, rules, lang, family/*, circles/circles, settings
/* Oma's Mahjong — circles on screen: the circle buttons on the ranking, starting and joining a circle, invite links,
   the counter to the first 250, a player's card (heart, block, report, remove) and "delete my data".
   Off until RULES.circles.on (the database rules and the sign-in from the database lock must be live first);
   until then the ranking reads scores/ as before. The logic and every database write are in circles/circles.js. */
'use strict';

const CIRCLE_CACHE = 'omamj.circles';
// familyLaunchOn: this build is the 2.01 family launch (entry points, website links). freeFamilyLaunch: free places among
// the first 250 are left. In 2.01 every new family was then free for good (kind 'launch'); since 17 Dec 2026 (owner) only
// a player's own family is free, with a normal Familiepas for one year (kind 'founder'), and more families need the pass.
// Selling the Familiepas does not end it: before place 250 the pass is for life: room for 24 or 2 more families, and no ads (owner, 16 Dec).
const familyLaunchOn = () => RULES.circles.launchFree === true;
const foundersFull = () => Number.isInteger(circleData.f.count) && circleData.f.count >= Circles.CIRCLES.founders;
const freeFamilyLaunch = () => familyLaunchOn() && !foundersFull();
/* Is the Familiepas on sale? RULES.circles.pass (a release), or the live switch sale/pass that only the admin writes
   (dashboard or Firebase console), so the pass goes on sale the day the payments work, without a new release. */
const passSale = () => !!(RULES.circles && RULES.circles.pass) || circleData.sale === true;
const circleState = c => Circles.state(c);
const circlesOn = () => !!(RULES.circles && RULES.circles.on && DB_URL);
let circleData = (() => { try { return JSON.parse(localStorage.getItem(CIRCLE_CACHE) || 'null') || {}; } catch (e) { return {}; } })();
circleData.list ??= {}; circleData.f ??= { count: 0, of: 0, free: '' };
const saveCircles = () => { try { localStorage.setItem(CIRCLE_CACHE, JSON.stringify(circleData)); } catch (e) { } };
const myCircleIds = () => Object.keys(circleData.list).sort((a, b) => {
  const A = circleData.list[a], B = circleData.list[b];
  return (B.kind === 'legacy') - (A.kind === 'legacy') || (A.t || 0) - (B.t || 0);
});
const curCircleId = () => circleData.list[S.circleCur] ? S.circleCur : myCircleIds()[0] || '';
const curCircle = () => circleData.list[curCircleId()] || null;
const isBlocked = pid => !!(S.blocked && S.blocked[pid]);
// patchFail: why the last write failed (the HTTP status, 0 = no answer), for the event when a family cannot be made
let patchFail = 0;
const patchRoot = async w => { try { const r = await dbSend('', w, 'PATCH'); patchFail = r.ok ? 0 : r.status; return r.ok; } catch (e) { patchFail = 0; return false; } };

// my line in a circle: the same fields as scores/<pid>, without t (in a circle t is when I joined)
function circleScore() {
  const today = todayKey();
  return {
    name: (S.name || '?').slice(0, 24), avatar: (S.avatar || '😊').slice(0, 8), points: myPoints(), level: topLevel(),
    frame: (S.frame || 'none').slice(0, 16), wk: ensureWeek().id, wkPts: S.wk.pts, wkV: S.wk.v, online: document.hidden ? 0 : Date.now(),
    title: (S.title || '').slice(0, 16), perfect: isPerfect(), stars: Math.min(100000, totalStars()),
    daily: S.daily[today] ? today : '', prevWk: S.prevWk?.id || '', prevWkPts: Math.min(100000, S.prevWk?.pts || 0),
    sun: sunOnTop() || null,   // 🌻: the level is a sunny-route one (null removes it)
    fig: (typeof figCode === 'function' && figCode()) || null,   // my dressed figure (null removes it)
    dPts: raceDayCode(),   // today and my week points of today (family/race.js, 2.02)
    gp: gpOf(S) || null,   // 👵/👴 when she said so herself (grandma/grandma.js, 2.02 H; null removes it)
    stLv: myRouteLevels().stLv || null, zLv: myRouteLevels().zLv || null,   // both routes' levels once both are played (2026-12-19)
  };
}

/* One family, for syncCircles: its data; null when it is really gone or I am really out of it (the rules refuse
   the read of a signed-in owner of this player); undefined when that cannot be told (no sign-in yet, no network). */
async function circleRead(cid) {
  try {
    await dbAuthReady();
    const r = await fetch(dbUrl(`circles/${cid}`), { cache: 'no-store' });
    if (r.ok) return await r.json();
    return (r.status === 401 || r.status === 403) && DB_AUTH && typeof Auth === 'object' && Auth.owns(S.pid) ? null : undefined;
  } catch (e) { return undefined; }
}
/* Read my circles and my place among the first 250; take a seat or start a free week when it is due. */
let circleSync = null, founderCountFresh = false;
function syncCircles() {
  if (!circlesOn() || !S.pid) return Promise.resolve(false);
  return circleSync ??= (async () => {
    try {
      const mine = await dbGet(`myCircles/${S.pid}`);
      if (mine === null && !navigator.onLine) return false;
      const list = {};
      await Promise.all(Object.keys(mine || {}).map(async cid => {
        // a read that fails (no sign-in yet, the network) keeps the family as it was: only a family that is really
        // gone, or that I am really no longer in, leaves my list (2.01: a failed read must never cost a family)
        const c = await circleRead(cid);
        if (c === undefined) { if (circleData.list[cid]) list[cid] = circleData.list[cid]; }
        else if (c && c.members && c.members[S.pid]) list[cid] = c;
        else dbSend(`myCircles/${S.pid}/${cid}`, null, 'DELETE').catch(() => { });   // removed by the owner, or closed
      }));
      const [count, of, free, sale, credits] = await Promise.all([dbGet('founders/count', { strict: true }).catch(() => undefined), dbGet(`founders/of/${S.pid}`), dbGet(`founders/free/${S.pid}`),
        dbGet('sale/pass').catch(() => null), dbGet(`lifeCredits/${S.pid}/left`).catch(() => null)]);
      const countKnown = count === null || (Number.isInteger(count) && count >= 0);   // (seats go on past the first 250: they count players for the ads)
      const f = { count: countKnown ? (count ?? 0) : null, known: countKnown, of: Number(of) || 0, free: free || '' };
      // my free circle was closed: I may start it again (the rules allow this only when it is really gone)
      if (f.free && !list[f.free] && (await dbSend(`founders/free/${S.pid}`, null, 'DELETE').catch(() => ({}))).ok) f.free = '';
      if (f.known && S.name && Circles.canTakeSeat(topLevel(), f) && await patchRoot(Circles.seatWrite(f, S.pid))) {
        f.of = f.count + 1; f.count = f.of;
        if (Circles.giftSeat(f)) { S.seatNews = f.of; save(); }   // only the first 250 get something to hear about
        logEvt('seat', { n: f.of });
      }
      // seated, but my first family was started before level 10: that one becomes my free family for life
      const firstOwn = Circles.freeOnSeat(list, S.pid, f);
      if (firstOwn && await patchRoot(Circles.freeWrite(firstOwn, S.pid))) {
        list[firstOwn] = { ...list[firstOwn], kind: 'founder' }; f.free = firstOwn;
        logEvt('circle_free', { cid: firstOwn });
      }
      for (const [cid, c] of Object.entries(list)) {
        if (Circles.trialDue(c) && (await dbSend(`circles/${cid}/trial/start`, { '.sv': 'timestamp' }).catch(() => ({}))).ok) c.trial = { start: Date.now() };
      }
      founderCountFresh = f.known;
      circleData = { list, f, sale: sale === true, credits: Number(credits) || 0, at: Date.now() };
      saveCircles();
      return true;
    } catch (e) { return false; } finally { circleSync = null; }
  })();
}
// the ranking's players: the people in the circle on screen (fetchOnline calls this when circles are on)
/* Last seen of family members. A card's t is when the player joined (the rules keep it fixed) and a card's online is 0
   once the app is put away, so the card cannot tell when someone was last here. Every app, old ones too, writes
   scores/<pid>/t on each visit: that is the last seen (bug 19 Dec 2026: the whole family read "gisteren", the day
   the family was made). One tiny read per member, at most once per 5 minutes each; a failed read keeps the last
   answer, and without any answer the row shows no last seen rather than a wrong one. */
const SEEN_FRESH = 5 * 60000, seenOf = {};
async function circleLastSeen(ids) {
  const now = Date.now();
  await Promise.all(ids.filter(pid => !(now - (seenOf[pid]?.at || 0) < SEEN_FRESH)).map(async pid => {
    try { seenOf[pid] = { t: Number(await dbGet(`scores/${pid}/t`, { strict: true })) || 0, at: now }; } catch (e) { }
  }));
  return pid => seenOf[pid]?.t || 0;
}
/* The saved ranking list (LB_CACHE) says which family it is of (LB_CID). When the family on screen is another one (a family
   chip, the invite sheet for another family, the home button, a join or a leave), the ranking shows that family as the
   phone has it until the fresh read comes back. Before 19 Dec 2026 it showed the last family's players in the meantime, and
   the invite sheet never read again (owner: "When I have another family then the invite is for selected it shows that
   family ranking in the message and when I click sluiten"; test t_family_switch.js). */
const LB_CID = 'omamj.lbc';
const circleMembers = c => c && circleState(c).id !== 'sleeping' ? Circles.entries(c).filter(e => !e.id.startsWith('test-') || S.pid.startsWith('test-')) : [];
function keepCircleList(cid, list) { localStorage.setItem(LB_CACHE, JSON.stringify(list)); localStorage.setItem(LB_CID, cid || ''); }
function circleListNow() {
  if (!circlesOn()) return null;
  const cid = curCircleId();
  if (!cid || localStorage.getItem(LB_CID) === cid) return null;
  return circleMembers(circleData.list[cid]).map(e => ({ ...e, t: seenOf[e.id]?.t || 0 }));
}
async function fetchCircleRanking() {
  if (!await syncCircles()) return false;
  const cid = curCircleId(), members = circleMembers(circleData.list[cid]);
  const seen = await circleLastSeen(members.filter(e => e.id !== S.pid).map(e => e.id));
  const list = members.map(e => ({ ...e, t: seen(e.id) }));
  keepCircleList(cid, list);
  raceRemember(list);   // the week history for the Stijger (family/race.js)
  S.lbOnlineAt = Date.now(); save();
  return true;
}
// after a win and on the presence beat: my line in every circle I am in
function pushCircleCards(fields = null) {
  if (!circlesOn() || !S.name) return Promise.resolve();
  const cids = myCircleIds().filter(cid => circleData.list[cid].members?.[S.pid]);
  if (!cids.length) return Promise.resolve();
  const score = fields || circleScore();
  // circle rules from before 2.02 refuse the whole write when it has "dPts" or "gp": then again without them
  // (and from before 2026-12-19 "stLv" and "zLv": first without those, then without all four)
  // each family gets its own week points (a grandma's lift, family/lift.js)
  const write = sc => Object.assign({}, ...cids.map(cid => Circles.cardWrite([cid], S.pid, typeof liftCard === 'function' ? liftCard(sc, cid) : sc)));
  return patchRoot(write(score)).then(ok => {
    if (ok || !('stLv' in score)) return ok;
    const { stLv, zLv, ...rest } = score;
    return patchRoot(write(rest));
  }).then(ok => {
    if (ok || !('dPts' in score || 'gp' in score)) return ok;
    const { dPts, gp, stLv, zLv, ...rest } = score;
    return patchRoot(write(rest));
  });
}

// ---------- the circle buttons above the ranking ----------
function circleBarHTML() {
  if (!circlesOn()) return '';
  const ids = myCircleIds(), cur = curCircleId(), world = rankWorld();
  // 🌐 first, only the small globe (Iedereen, family/ranking.js rankWorld; the owner 19 Dec 2026: "to the left in the top
  // and not have text"), then the family chips, then the family button
  const chips = `<button class="cb-chip cb-world${world ? ' on' : ''}" id="cbWorld" aria-label="${tx('worldChip')}" title="${tx('worldChip')}">🌐</button>`
    + ids.map(cid => `<button class="cb-chip${cid === cur && !world ? ' on' : ''}" data-cid="${esc(cid)}">${esc(circleData.list[cid].name || '?')}</button>`).join('');
  const c = curCircle(), st = c ? circleState(c) : null;
  const note = world ? '' : !ids.length ? tx('circleNone')
    : st.id === 'sleeping' ? tx('circleSleeping') : st.id === 'trial' ? tx('circleTrialEnds', dateText(st.ends))
    : st.pass && !Circles.isLife(c) && st.until - Date.now() < 30 * 864e5 && !careMode() ? tx('passEndsSoon', dateText(st.until)) : '';
  return `<div class="circle-bar">${chips}<button class="cb-chip cb-more" id="cbMore" aria-label="${tx('circlesTitle')}">${ids.length ? '⚙️' : '＋'} ${tx(familyLaunchOn() ? 'familyLaunchTitle' : 'circlesBtn')}</button></div>${note ? `<p class="note small circle-note">${note}</p>` : ''}`;
}
function bindCircleBar(root) {
  root.querySelectorAll('.cb-chip[data-cid]').forEach(b => b.onclick = () => {
    S.circleCur = b.dataset.cid; S.rankScope = 'fam'; save();
    fetchCircleRanking().then(() => { if (curScreen === 'ranking') renderRanking(); });
    renderRanking();
  });
  const world = root.querySelector('#cbWorld');
  if (world) world.onclick = () => {
    S.rankScope = 'world'; save();
    fetchWorld().then(ok => { if (ok && curScreen === 'ranking') renderRanking(); });
    renderRanking();
  };
  const more = root.querySelector('#cbMore');
  if (more) more.onclick = () => openCircles();
}
const dateText = t => { const d = new Date(t); return `${d.getDate()} ${tx('months')[d.getMonth()]}`; };
const dateYear = t => `${dateText(t)} ${new Date(t).getFullYear()}`;

// ---------- my circles: invite, members, leave, start one, type a code ----------
function founderAvailability() {
  const f = circleData.f;
  if (!founderCountFresh) return tx('familyCountUnavailable');
  const left = Circles.placesLeft(f);
  return tx(left === 0 ? 'familyCountZero' : left === 1 ? 'familyCountOne' : 'familyCountMany', left);
}
function founderPlaceLine() {
  const place = Circles.giftSeat(circleData.f);
  // a player with a seat hears only their own number; the places left are for those without one (owner, 19 Dec 2026)
  if (place > 0) return tx('seatYou', place);
  const details = circleData.f.of ? '' : tx('familyFounderRule', Circles.CIRCLES.seatLevel);
  return founderAvailability() + (details ? ' · ' + details : '');
}
function foundersLine() {
  const f = circleData.f, left = Circles.placesLeft(f);
  if (Circles.giftSeat(f)) return tx('seatYou', f.of);
  if (!left) return tx('foundersFull');
  return topLevel() > Circles.CIRCLES.seatLevel ? tx('foundersLeft', left) : tx('foundersWin', left, Circles.CIRCLES.seatLevel);
}
function openCircles() {
  if (gNeeded('circles')) return googleGate('circles', openCircles);   // (features/account: ACCOUNT.need 'circles')
  const c = curCircle(), cid = curCircleId();
  const st = c ? circleState(c) : null, owner = c && c.owner === S.pid;
  const places = c && c.kind !== 'legacy' ? tx('circlePlaces', Circles.count(c), Circles.capOf(c)) : c ? tx('circleMembers', Circles.count(c)) : '';
  const stateLine = !c ? '' : st.id === 'free' ? (st.pass ? (Circles.isLife(c) ? tx('circlePassLife') : st.freeYear ? tx('circleFreeYear', dateYear(st.until)) : tx('circlePassUntil', dateText(st.until))) : tx('circleFree'))
    : st.id === 'launch' ? tx('familyLaunchBadge') : st.id === 'open' ? tx('circleOpen') : st.id === 'trial' ? tx('circleTrialEnds', dateText(st.ends)) : tx('circleSleeping');
  openModal(`<h2>${c ? esc(c.name) : tx(familyLaunchOn() ? 'familyLaunchTitle' : 'circlesTitle')}</h2>
    ${c ? `<p class="note">${places} · ${stateLine}</p>` : `<p>${hasPlus() ? tx('circleNewLife', lifeLeft()) : tx(freeFamilyLaunch() ? 'familyLaunchWhat' : 'circlesWhat')}</p>`}
    <p class="note small founders-line">${familyLaunchOn() ? founderPlaceLine() : foundersLine()}</p>
    ${c && (c.kind === 'legacy' || Circles.isLife(c) && owner) ? testerLine() : ''}
    ${c && c.kind !== 'legacy' ? bonusLineHTML(c) : ''}
    ${c && c.kind !== 'legacy' ? `<button class="big-btn play" id="ciInvite"><span class="bb-text"><b>${tx('circleInvite')}</b></span></button>` : ''}
    ${c && owner && ['extra', 'launch', 'founder'].includes(c.kind) && !Circles.isLife(c) && lifeLeft() > 0 ? `<button class="big-btn gold" id="ciLife"><span class="bb-text"><b>${tx('passLifeUse')}</b><small>${tx('passLifeLeft', lifeLeft())}</small></span></button>` : ''}
    ${c && familyPass.on() && c.kind !== 'legacy' && !['ahead', 'life'].includes(passOption(c).id) ? `<button class="big-btn gold" id="ciPass"><span class="bb-text"><b>${tx(plusOnSale() ? 'passBuyPlus' : 'passBuy')}</b></span></button>` : ''}
    <div class="fp-row"><button class="btn2" id="ciNew">${tx('circleNew')}</button><button class="btn2" id="ciCode">${tx('circleCodeShort')}</button></div>
    <div class="fp-quiet">${c ? `<button class="link-btn" id="ciLeave">${tx('circleLeaveShort')}</button>` : '<span></span>'}<button class="link-btn fp-close" id="ciClose">${tx('close')}</button></div>`, true, null, 'circles-panel');
  $('#ciClose').onclick = closeModal;
  $('#ciNew').onclick = () => startCircle();
  $('#ciCode').onclick = () => askInviteCode();
  if ($('#ciInvite')) $('#ciInvite').onclick = () => shareInvite(cid, c);
  if ($('#ciPass')) $('#ciPass').onclick = () => familyPass.offer(cid, c);
  if ($('#ciLife')) $('#ciLife').onclick = async () => { $('#ciLife').disabled = true; $('#ciLife').querySelector('b').textContent = tx('passBusy'); const r = await passUseLife(cid); if (!r || r.state !== 'granted') toast(tx('circleFail')); closeModal(); };
  if ($('#ciLeave')) $('#ciLeave').onclick = () => confirmLeave(cid, c);
}
/* The Familiepas: circles/pass.js (familyPass). */

// no seat yet, places left and no family of my own: this one becomes my free family once I win level 10 (freeOnSeat)
const firstFamilyLater = () => !circleData.f.of && Circles.placesLeft(circleData.f) > 0
  && !Object.values(circleData.list).some(c => c.owner === S.pid && c.kind !== 'legacy');
function startCircle(voucher = '') {   // voucher: a pass code bought on the website, put on the new family (pass.js)
  const opt = Circles.startOption(S, circleData.f);
  const free = opt.kind === 'founder';
  if (!free && !voucher && !firstFamilyLater() && !familyPass.available() && !RULES.circles.extraBeforePass) { familyPass.offer(); return; }
  openModal(`<h2>${tx('circleNew')}</h2>
    <p class="note">${voucher ? tx('passCodeNew') : lifeLeft() > 0 ? tx('circleNewLife', lifeLeft()) : free ? tx('circleNewFree', opt.seat)
      : firstFamilyLater() ? tx('circleNewFirst', Circles.CIRCLES.seatLevel) : tx('circleNewExtra')}</p>
    <input id="ciName" maxlength="${Circles.CIRCLES.nameMax}" placeholder="${tx('circleNamePh')}" autocomplete="off">
    <div class="heart-error" id="ciErr" role="status" hidden></div>
    <button class="big-btn play" id="ciMake"><span class="bb-text"><b>${tx('circleMake')}</b></span></button>
    <button class="link-btn" id="ciBack">${tx('backPlain')}</button>`, true, null, 'circles-panel');
  $('#ciBack').onclick = closeModal;
  $('#ciMake').onclick = async () => {
    const name = Circles.cleanName($('#ciName').value);
    if (!name) { $('#ciName').focus(); return; }
    $('#ciMake').disabled = true; $('#ciName').disabled = true;
    $('#ciMake').querySelector('b').textContent = tx('circleMaking');   // at once: the tap was seen (owner 19 Dec: "felt a bit slow")
    const cid = Circles.newCid(), code = Circles.newCode();
    // invited from another circle? that circle gets 2 extra places (once)
    const fromCid = myCircleIds().find(id => circleData.list[id].members?.[S.pid]?.via && circleData.list[id].owner !== S.pid && !circleData.list[id].bonus?.[S.pid]);
    const from = fromCid ? circleData.list[fromCid] : null;
    const kind = opt.kind;   // (no new 'launch' families since 17 Dec 2026: see freeFamilyLaunch)
    const w = { ...Circles.createWrite({ cid, name, pid: S.pid, score: circleScore(), kind, from: fromCid, code }),
      ...(from ? Circles.bonusWrite({ from, fromCid, pid: S.pid, cid }) : {}) };
    if (await patchRoot(w)) {
      S.circleCur = cid; S.circleCodes = { ...(S.circleCodes || {}), [cid]: code }; save();
      logEvt('circle_new', { cid, kind, from: fromCid || undefined });
      // the family as just written goes on screen at once and the invite sheet comes straight after; the pass (a server
      // call that can take seconds) and the fresh reads follow behind it. Before 19 Dec 2026 the button waited for both
      // (owner: "Making a family felt a bit slow ... before I got to the invite screen"; test t_pass.js "quick").
      circleData.list[cid] = Circles.madeCircle(w, cid, S.pid); saveCircles();
      keepCircleList(cid, Circles.entries(circleData.list[cid]).map(e => ({ ...e, t: Date.now() })));
      closeModal(); if (curScreen === 'ranking') renderRanking();
      shareInvite(cid, circleData.list[cid]);
      // one of my "2 more families" (lifetime pass), or a tester's lifetime pass; a granted pass reads the families again itself
      (voucher ? passRedeem(voucher, cid) : lifeLeft() > 0 ? passUseLife(cid) : Promise.resolve(null))
        .then(j => j && j.state === 'granted' ? true : fetchCircleRanking().then(ok => { if (ok && curScreen === 'ranking') renderRanking(); }))
        .catch(() => { });
    } else {
      $('#ciName').disabled = false; $('#ciMake').querySelector('b').textContent = tx('circleMake');
      logEvt('circle_fail', { kind, st: patchFail, from: fromCid || undefined, on: navigator.onLine ? 1 : 0 });   // (19 Dec 2026: refused without a trace)
      $('#ciMake').disabled = false; $('#ciErr').textContent = tx('circleFail'); $('#ciErr').hidden = false;
    }
  };
}
async function inviteCode(cid) {
  const known = S.circleCodes?.[cid];
  if (known) return known;
  const code = Circles.newCode();
  const ok = (await dbSend(`invites/${code}`, { cid, by: S.pid, bn: (S.name || '').slice(0, 24), t: { '.sv': 'timestamp' } }).catch(() => ({}))).ok;
  if (!ok) return '';
  S.circleCodes = { ...(S.circleCodes || {}), [cid]: code }; save();
  return code;
}
/* shareInvite(cid, c): the invite sheet, circles/share.js */
function askInviteCode() {
  openModal(`<h2>${tx('circleCode')}</h2><p class="note">${tx('circleCodeAsk')}</p>
    <input id="ivCode" maxlength="9" autocomplete="off" autocapitalize="characters" placeholder="ABCD2345">
    <div class="heart-error" id="ivErr" role="status" hidden></div>
    <button class="big-btn play" id="ivGo"><span class="bb-text"><b>${tx('circleJoin')}</b></span></button>
    <button class="link-btn" id="ivBack">${tx('backPlain')}</button>`, true, null, 'circles-panel');
  $('#ivBack').onclick = closeModal;
  $('#ivGo').onclick = () => { const code = Circles.cleanCode($('#ivCode').value); if (code.length === Circles.CIRCLES.codeLen) offerInvite(code); else { $('#ivErr').textContent = tx('circleCodeBad'); $('#ivErr').hidden = false; } };
}
/* Opened with ?kring=CODE (or the code typed): who invites you, then join. Joining is always free. */
async function offerInvite(code) {
  if (gNeeded('circles')) return googleGate('circles', () => offerInvite(code));   // (code stays in S.inviteCode until then)
  S.inviteCode = ''; save();
  const inv = await dbGet(`invites/${code}`);
  if (!inv || !inv.cid) {
    if (await offerChallenge(code)) return;   // not an invite: a challenge link (circles/challenge.js)?
    // or a Familiepas code bought on the website without a family (pass.js)
    const v = await passCheckCode(code);
    if (v && v.found) { offerPassCode(code, v); return; }
    toast(tx('circleCodeBad')); return;
  }
  if (circleData.list[inv.cid]) { S.circleCur = inv.cid; save(); toast(tx('circleAlready')); return; }
  const [name, n, cap, kind, until, life] = await Promise.all(['name', 'n', 'cap', 'kind', 'pass/until', 'pass/life'].map(k => dbGet(`circles/${inv.cid}/${k}`)));
  const c = { name, n, cap, kind, ...(until ? { pass: { until, ...(life ? { life } : {}) } } : {}) };   // (a lifetime pass 'big' gives room for 24)
  if (!name) { toast(tx('circleCodeBad')); return; }
  if (Circles.isFull(c)) {   // full: a family of one's own instead of a dead end (circles/invite.js fullOwnHTML)
    const own = fullOwnHTML();
    openModal(`<h2>${esc(name)}</h2><p>${tx('circleFull')}${passSale() && !foundersFull() ? ' ' + tx('circleFullLife') : ''}</p>${own}
      ${own ? `<button class="link-btn" id="ivOk">${tx('gotIt')}</button>` : `<button class="big-btn play" id="ivOk"><span class="bb-text"><b>${tx('gotIt')}</b></span></button>`}`);
    $('#ivOk').onclick = closeModal;
    if ($('#ivOwn')) $('#ivOwn').onclick = () => { logEvt('full_own', { cid: inv.cid }); closeModal(); show('ranking'); startCircle(); };
    return;
  }
  openModal(`<div class="heart-big sm">🀄</div><h2>${tx('inviteFrom', esc(inv.bn || tx('someone')), esc(name))}</h2>
    <p>${tx('inviteJoinText')}</p>
    ${Move.iosSafari() && /^https:$/.test(location.protocol) ? `<p class="note small">${tx('inviteIosNote', esc(code))}</p>` : ''}
    <div class="heart-error" id="ivErr" role="status" hidden></div>
    <button class="big-btn play" id="ivJoin"><span class="bb-text"><b>${tx('circleJoin')}</b></span></button>
    <button class="link-btn" id="ivNo">${tx('notNow')}</button>`, true, null, 'circles-panel');
  $('#ivNo').onclick = closeModal;
  $('#ivJoin').onclick = async () => {
    $('#ivJoin').disabled = true; $('#ivJoin').querySelector('b').textContent = tx('passBusy');   // at once: the tap was seen
    if (await patchRoot(Circles.joinWrite({ cid: inv.cid, c, pid: S.pid, score: circleScore(), code }))) {
      S.circleCur = inv.cid; S.invitedBy = { ...(S.invitedBy || {}), [inv.cid]: String(inv.bn || '').slice(0, 24) }; save();   // (who: for "waar Daan je uitnodigde", circles/invite.js)
      logEvt('circle_join', { cid: inv.cid, by: inv.by });
      await fetchCircleRanking(); closeModal(); show('ranking');
    } else {
      logEvt('circle_fail', { join: 1, st: patchFail, on: navigator.onLine ? 1 : 0 });
      $('#ivJoin').querySelector('b').textContent = tx('circleJoin');
      $('#ivJoin').disabled = false; $('#ivErr').textContent = tx('circleFail'); $('#ivErr').hidden = false;
    }
  };
}
// the Android app opened with omajong://join?kring=CODE (the website's invite page) while the game was already running
window.joinInvite = code => {
  code = Circles.cleanCode(code);
  if (code.length !== Circles.CIRCLES.codeLen || !circlesOn()) return;
  S.inviteCode = code; save();
  maybeOfferInvite();
};
/* A waiting invite (from the link) is offered once the player has a name. Another pop-up may be in the way (a new
   player's "did you already play?", the daily gift): then it waits for that one to close instead of getting lost. */
let famWait = 0, famWaitUntil = 0;
function maybeOfferInvite() {
  clearTimeout(famWait);
  if (!circlesOn() || (!S.inviteCode && !famDoor)) return;
  if (!modalFree() || Move.freshDue()) {   // (a new player on omasmahjong.nl is first asked whether they played before, move/move.js)
    famWaitUntil ||= Date.now() + 5 * 60000;
    if (Date.now() < famWaitUntil) famWait = setTimeout(maybeOfferInvite, 700);
    return;
  }
  famWaitUntil = 0;
  if (!S.inviteCode) return openFamilyDoor();
  if (!S.name) return askName(() => offerInvite(S.inviteCode));
  offerInvite(S.inviteCode);
}
/* A family link of the website (?familie=nieuw | code | open; in the Android app omajong://family?do=...): straight to
   making a family, typing a code, or my families (owner, 17 Dec 2026: "it should be smarter than to just open the game").
   'nieuw' for someone who already has a family of their own shows that family with its invite button instead of a second one.
   A new iPhone player in Safari gets the home-screen steps first: a family made in Safari would not be in the
   home-screen game (main.js iosHomeTip; the link itself travels along to the home-screen icon). */
let famDoor = '';
async function openFamilyDoor(what = famDoor) {
  famDoor = '';
  if (!circlesOn() || !Circles.DOORS.includes(what)) return;
  if (gNeeded('circles')) return googleGate('circles', () => openFamilyDoor(what));
  if (what === 'nieuw' && typeof iosHomeTip === 'function' && iosHomeTip('family')) return;
  if (!S.name) return askName(() => openFamilyDoor(what));
  await syncCircles();
  if (!modalFree()) { famDoor = what; return maybeOfferInvite(); }
  if (curScreen === 'game') { saveCur(); show('home'); }   // (the Android app was in a level when the link opened it: the level waits, like the back button)
  logEvt('family_door', { what });
  if (what === 'code') return askInviteCode();
  if (what === 'nieuw' && !ownFamilies().length) return startCircle();
  openCircles();
}
// (the Android app calls this, MainActivity.passDoor; a link while the game is open)
window.familyDoor = what => { if (circlesOn() && Circles.DOORS.includes(what)) { famDoor = what; maybeOfferInvite(); } };
// my own families (not the legacy family ranking, which the admin fills)
const ownFamilies = () => myCircleIds().filter(cid => circleData.list[cid].owner === S.pid && circleData.list[cid].kind !== 'legacy');

/* The family button at the top of the home screen (owner, 17 Dec 2026: "more prominently on the top to make a own family
   and send the circle to other people"). What it does follows where the player is:
   'none'   no family yet: Speel met je familie (make one, or type a code), with the free places left
   'alone'  my own family with nobody else in it: one tap shares the invite
   'family' a family with others: its name opens the ranking, and the invite sits beside it. */
function homeFamilyState() {
  const ids = myCircleIds().filter(cid => circleData.list[cid].kind !== 'legacy');
  if (!ids.length) return { id: 'none' };
  const cid = ids.includes(curCircleId()) ? curCircleId() : ids[0], c = circleData.list[cid];
  if (ids.every(id => Circles.count(circleData.list[id]) <= 1)) return { id: 'alone', cid, c };
  const busy = Circles.count(c) > 1 ? cid : ids.find(id => Circles.count(circleData.list[id]) > 1);
  return { id: 'family', cid: busy, c: circleData.list[busy] };
}
function renderHomeFamily() {
  const box = $('#homeFamily');
  if (!box) return;
  box.hidden = !circlesOn() || !familyLaunchOn() || careMode();
  $('#home').classList.toggle('has-fam', !box.hidden);   // (style.css: a short screen makes room for the bar)
  if (box.hidden) return;
  const st = homeFamilyState(), invite = $('#btnHomeInvite');
  // a Familiepas+ holder with a family going (owner, 18 Dec 2026: "for a holder just show how many places still for the
  // first 250 and when filled the button should go for them"): the places left under the family's name, and no button
  // at all once the 250 are taken. (A holder who has yet to make or fill a family keeps the button: it is their way in.)
  const holder = st.id === 'family' && hasPlus();
  if (holder && founderCountFresh && foundersFull()) { box.hidden = true; $('#home').classList.remove('has-fam'); return; }
  // a family with others in it and no Familiepas+ yet: the button offers the Familiepas+ instead of the family's name
  // (owner, 18 Dec 2026: the ranking is full enough; "it can go on the homescreen instead of the play with your family
  // button for non familypass+ players"). The invite button beside it stays, and the ranking has its own tile below.
  const plus = st.id === 'family' && !!plusPromoFamily();
  box.dataset.state = st.id; box.dataset.plus = plus ? '1' : '';
  $('#homeFamilyIcon').textContent = plus ? '⭐' : st.id === 'alone' ? '📨' : '🌻';
  $('#homeFamilyTitle').textContent = plus ? tx('plusPromoTitle') : st.id === 'none' ? tx('familyHomeTitle') : st.id === 'alone' ? tx('familyHomeInvite') : st.c.name || tx('familyLaunchTitle');
  $('#homeFamilyCount').textContent = plus ? tx('plusPromoHome', Circles.placesLeft(circleData.f)) : st.id === 'none' ? (hasPlus() ? tx('familyHomePlus') : founderAvailability()) : st.id === 'alone' ? st.c.name || ''
    : holder && founderCountFresh ? tx('familyHomeLeft', Circles.placesLeft(circleData.f)) : tx('circleMembers', Circles.count(st.c));
  $('#btnHomeFamily').onclick = () => {
    logEvt('family_home', { st: plus ? 'plus' : st.id });
    if (plus) return openPlusPromo('home');
    if (st.id === 'none') return openCircles();
    if (st.id === 'alone') return shareInvite(st.cid, st.c);
    S.circleCur = st.cid; save(); show('ranking');
  };
  invite.hidden = st.id !== 'family';
  $('#homeInviteLabel').textContent = tx('familyHomeInviteShort');
  invite.onclick = () => { logEvt('family_home', { st: 'invite' }); shareInvite(st.cid, st.c); };
}
function confirmLeave(cid, c) {
  const handOver = c.owner === S.pid && Circles.count(c) > 1;   // (the panel's button no longer says it: the owner's "een ander wordt eigenaar" is here)
  openModal(`<h2>${tx('circleLeaveQ', esc(c.name))}</h2><p>${tx('circleLeaveText')}</p>${handOver ? `<p class="note">${tx('circleLeaveHand')}</p>` : ''}
    <button class="big-btn play" id="lvNo"><span class="bb-text"><b>${tx('circleStay')}</b></span></button>
    <button class="reset-btn" id="lvYes">${tx('circleLeave')}</button>`);
  $('#lvNo').onclick = closeModal;
  $('#lvYes').onclick = async () => {
    if (await patchRoot(Circles.leaveWrite({ cid, c, pid: S.pid }))) {
      delete circleData.list[cid]; saveCircles(); logEvt('circle_leave', { cid });
      await fetchCircleRanking(); closeModal(); if (curScreen === 'ranking') renderRanking();
    } else toast(tx('circleFail'));
  };
}

// ---------- a player in the ranking: heart, block, report, remove ----------
function openPlayer(pid) {
  const e = onlineEntries('all').find(x => x.id === pid);
  if (!e) return;
  const c = curCircle(), owner = c && c.owner === S.pid && c.kind !== 'legacy', blocked = isBlocked(pid);
  openModal(`${figPlayerHTML(e)}
    ${blocked ? '' : `<button class="big-btn play" id="plHeart"><span class="bb-text"><b>${tx('sendHeartLbl')} 💛</b></span></button>`}
    <div class="btn-row"><button class="btn2" id="plBlock">${tx(blocked ? 'unblock' : 'block')}</button><button class="btn2" id="plReport">${tx('report')}</button></div>
    ${owner ? `<button class="link-btn" id="plRemove">${tx('circleRemove')}</button>` : ''}
    <button class="link-btn" id="plClose">${tx('close')}</button>`, true, null, 'circles-panel');
  $('#plClose').onclick = closeModal;
  if ($('#plHeart')) $('#plHeart').onclick = () => { closeModal(); sendHeart(pid, e.name, null); };
  $('#plBlock').onclick = () => blocked ? setBlocked(pid, false).then(closeModal) : confirmBlock(pid, e.name);
  $('#plReport').onclick = () => openReport(pid, e.name, '');
  if ($('#plRemove')) $('#plRemove').onclick = async () => {
    if (await patchRoot(Circles.leaveWrite({ cid: curCircleId(), c, pid, by: S.pid }))) { await fetchCircleRanking(); closeModal(); renderRanking(); }
    else toast(tx('circleFail'));
  };
}
function confirmBlock(pid, name) {
  openModal(`<h2>${tx('blockQ', esc(name))}</h2><p>${tx('blockText')}</p>
    <button class="big-btn play" id="bkNo"><span class="bb-text"><b>${tx('backPlain')}</b></span></button>
    <button class="reset-btn" id="bkYes">${tx('block')}</button>`);
  $('#bkNo').onclick = closeModal;
  $('#bkYes').onclick = async () => { await setBlocked(pid, true); closeModal(); toast(tx('blocked', name)); if (curScreen === 'ranking') renderRanking(); };
}
async function setBlocked(pid, on) {
  S.blocked = { ...(S.blocked || {}) };
  if (on) S.blocked[pid] = Date.now(); else delete S.blocked[pid];
  save(); logEvt(on ? 'block' : 'unblock', { who: pid });
  if (circlesOn()) await dbSend(`blocks/${S.pid}/${pid}`, on ? S.blocked[pid] : null, on ? 'PUT' : 'DELETE').catch(() => { });
}
/* A report goes to the admin dashboard with a copy of what was shown. The other player is not told. */
function openReport(pid, name, text) {
  const reasons = ['name', 'avatar', 'message', 'other'];
  openModal(`<h2>${tx('reportQ', esc(name))}</h2><p class="note">${tx('reportText')}</p>
    <div class="msg-pick">${reasons.map(r => `<button class="mp" data-r="${r}">${tx('report_' + r)}</button>`).join('')}</div>
    <button class="link-btn" id="rpBack">${tx('backPlain')}</button>`, true, null, 'circles-panel');
  $('#rpBack').onclick = closeModal;
  $('#modalBox').querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    const what = b.dataset.r, e = onlineEntries('all').find(x => x.id === pid) || {};
    const shown = what === 'name' ? e.name : what === 'avatar' ? e.avatar : text;
    const r = { by: S.pid, about: pid, what, text: String(shown || '').slice(0, 300), cid: curCircleId(), t: { '.sv': 'timestamp' } };
    const ok = circlesOn() && (await dbSend('reports', r, 'POST').catch(() => ({}))).ok;
    logEvt('report', { who: pid, what });
    closeModal();
    if (ok) openModal(`<h2>${tx('reported')}</h2><p>${tx('reportedText')}</p><button class="big-btn play" id="rpOk"><span class="bb-text"><b>${tx('gotIt')}</b></span></button>
      ${isBlocked(pid) ? '' : `<button class="link-btn" id="rpBlock">${tx('alsoBlock', esc(name))}</button>`}`);
    else { toast(tx('circleFail')); return; }
    $('#rpOk').onclick = closeModal;
    if ($('#rpBlock')) $('#rpBlock').onclick = () => confirmBlock(pid, name);
  });
}

// ---------- terms, once before the first message typed by hand ----------
function needTerms(then) {
  if (S.termsOk || !circlesOn()) return then();
  openModal(`<h2>${tx('termsTitle')}</h2><p style="text-align:left">${tx('termsText')}</p>
    <p class="note small"><a href="${RULES.move.on || familyLaunchOn() ? Move.siteUrl('terms') : RULES.circles.termsUrl}" target="_blank" rel="noopener">${tx('termsRead')}</a></p>
    <button class="big-btn play" id="tmOk"><span class="bb-text"><b>${tx('termsAgree')}</b></span></button>
    <button class="link-btn" id="tmNo">${tx('backPlain')}</button>`, true, null, 'circles-panel');
  $('#tmNo').onclick = closeModal;
  $('#tmOk').onclick = () => { S.termsOk = Date.now(); save(); logEvt('terms', {}); closeModal(); then(); };
}

// ---------- heart messages: a private inbox, only between people who share a circle ----------
const inboxPath = pid => circlesOn() ? `msgs/${pid}` : `plays/${msgKey(pid)}`;
// the circle both players are in (messages need it), the one on screen first
const sharedCircle = pid => [curCircleId(), ...myCircleIds()].find(cid => circleData.list[cid]?.members?.[pid]) || '';
const inboxExtra = pid => circlesOn() ? { c: sharedCircle(pid) } : {};

// ---------- delete my data ----------
/* A request, not a wipe (the owner, 18 Dec 2026: "Mijn gegevens wissen can stay but would need a click from me the
   developer"). The phone writes deletions/<pid> = the time; the owner approves it on the family dashboard
   (site/dash/circles-admin.js), which removes everything online and writes deletions/<pid> = { t, ok }. The phone
   then finishes on its own (anything it wrote again meanwhile, its sign-in account) and starts over at level 1.
   Turned down = the request is gone: the button comes back. Until the answer the player plays on as normal. */
const delDay = t => new Date(t).toLocaleDateString(langOf(S) === 'en' ? 'en-GB' : 'nl-NL', { day: 'numeric', month: 'long' });
const deleteDataRow = () => S.delAsked
  ? `<p class="note small" id="mDelAsked">${tx('delAsked', delDay(S.delAsked))}</p>`
  : `<button class="link-btn small" id="mDelete">${tx('delBtn')}</button>`;
function confirmDeleteData() {
  openModal(`<h2>${tx('delTitle')}</h2><p style="text-align:left">${tx('delText')}</p>
    <p style="font-size:17px;color:#a33">${tx('delWarn')}</p>
    <div class="heart-error" id="delErr" role="status" hidden></div>
    <button class="big-btn play" id="delNo"><span class="bb-text"><b>${tx('delNo')}</b></span></button>
    <button class="reset-btn" id="delYes">${tx('delYes')}</button>`, true, null, 'circles-panel');
  $('#delNo').onclick = closeModal;
  $('#delYes').onclick = async () => {
    $('#delYes').disabled = $('#delNo').disabled = true;
    if (!(await requestDeletion())) { $('#delYes').disabled = $('#delNo').disabled = false; $('#delErr').textContent = tx('delFail'); $('#delErr').hidden = false; return; }
    closeModal(); toast(tx('delSent'), 4000);
  };
}
async function requestDeletion() {
  if (!DB_URL || !S.pid) return false;
  const r = await dbSend(`deletions/${S.pid}`, { '.sv': 'timestamp' }).catch(() => null);
  if (!r || !r.ok) return false;
  S.delAsked = Date.now(); save(); logEvt('delAsk', {});
  return true;
}
/* Has the owner answered? 'done' (approved: this phone is wiped now), 'refused' (the request is gone), 'waiting' or
   '' (nothing asked, or no answer from the database). Runs when the game opens and when settings open. */
let delBusy = null;
function checkDeletion() {
  if (!S.delAsked || !DB_URL || !S.pid) return Promise.resolve('');
  return delBusy ??= (async () => {
    let v;
    try { v = await dbGet(`deletions/${S.pid}`, { strict: true }); } catch (e) { return ''; }
    if (v === null) { delete S.delAsked; save(); return 'refused'; }
    if (!(v && typeof v === 'object' && v.ok)) return 'waiting';
    await removeOwnData();
    wipeLocal();
    closeModal(); show('home');
    openModal(`<div class="heart-big sm">🗑️</div><p>${tx('delDone')}</p>
      <button class="big-btn play" id="delOk"><span class="bb-text"><b>${tx('gotIt')}</b></span></button>`, true);
    $('#delOk').onclick = closeModal;
    return 'done';
  })().finally(() => { delBusy = null; });
}
/* After the owner's OK: what the phone may remove itself. The dashboard already removed it all; this catches what the
   phone wrote again after that (a level played before it heard the answer) and the sign-in account, which only the
   phone can delete. Every step may be refused (already gone): that is fine. */
async function removeOwnData() {
  const pid = S.pid, del = path => dbSend(path, null, 'DELETE').then(r => r.ok, () => false);
  for (const cid of myCircleIds()) await patchRoot(Circles.leaveWrite({ cid, c: circleData.list[cid], pid }));
  await Promise.all([`blocks/${pid}`, `myCircles/${pid}`, `msgs/${pid}`, `hearts/${pid}`, `scores/${pid}`, `plays/${pid}`, `plays/${cfgKey(pid)}`, `plays/${msgKey(pid)}`, `replays/${pid}`].map(del));
  await del(`owners/${pid}`);
  await Auth.deleteAccount().catch(() => false);   // the sign-in account itself (and with it a linked Google account's e-mail address)
}
function wipeLocal() {
  const keep = { sfx: S.sfx, music: S.music, vibrate: S.vibrate, lang: S.lang };
  Object.keys(S).forEach(k => delete S[k]);
  Object.assign(S, defaults(), keep);
  circleData = { list: {}, f: { count: 0, of: 0, free: '' } };
  try { localStorage.removeItem(CIRCLE_CACHE); localStorage.removeItem(LB_CACHE); localStorage.removeItem(LB_CID); } catch (e) { }
  save(); clearCur(); G = null;
  applyTheme(); applyBg();
}

// a seat among the first 250 was just taken: say so once
function showSeatNews(then) {
  const n = S.seatNews; S.seatNews = 0; save();
  if (hasPlus()) { if (then) then(); return; }   // the Familiepas+ is for life: "a year free" is not news for its holder
  openModal(`<div class="heart-big sm">🎉</div><h2>${tx('seatTitle', n)}</h2><p>${tx('seatText')}</p>${passOnSeatLine()}
    <button class="big-btn play" id="stGo"><span class="bb-text"><b>${tx('circleNew')}</b></span></button>
    <button class="link-btn" id="stLater">${tx('notNow')}</button>`, true, then);
  $('#stLater').onclick = closeModal;
  // "start one" leaves whatever was to follow (after a win: the next level), so drop it before closing
  $('#stGo').onclick = () => { modalOnClose = null; closeModal(); show('ranking'); startCircle(); };
}

// testers (the members of the legacy family ranking) get a Familiepas+ for life as a thank-you (the owner, 17 Dec 2026:
// "show people from the legacy family that they get a familypass+ for free!"). Shown once it is really theirs:
// on a family of their own (tools/tester-life.js puts it there) or as a lifetime credit for their first family.
const isTester = () => Object.values(circleData.list).some(c => c && c.kind === 'legacy');
const testerLifeFamily = () => ownFamilies().find(cid => Circles.isLife(circleData.list[cid])) || '';
const testerGift = () => isTester() && (!!testerLifeFamily() || lifeLeft() > 0);
const testerLine = () => testerGift() ? `<p class="note tester-gift">🎁 ${tx(testerLifeFamily() ? 'testerHas' : 'testerMake')}</p>` : '';
function maybeTesterThanks() {
  if (S.testerThanks || !circlesOn() || !testerGift() || !modalFree()) return;
  S.testerThanks = Date.now(); save();
  const cid = testerLifeFamily();
  openModal(`<div class="heart-big sm">🎁</div><h2>${tx('testerTitle')}</h2><p>${tx('testerText')}</p>
    <p class="note">${cid ? tx('testerTextHas', esc(circleData.list[cid].name)) : tx('testerTextMake')}</p>
    <button class="big-btn play" id="tgGo"><span class="bb-text"><b>${tx(cid ? 'testerSee' : 'circleNew')}</b></span></button>
    <button class="link-btn" id="tgLater">${tx('notNow')}</button>`, true);
  $('#tgLater').onclick = closeModal;
  $('#tgGo').onclick = () => { closeModal(); show('ranking'); if (cid) { S.circleCur = cid; save(); openCircles(); } else startCircle(); };
}

/* The test family moves to Google Play (RULES.playTest): a card with two taps for a member of the test family on Android
   who does not have the Play app yet. Shown once; after "Niet nu" once more, againDays later; never after both taps. */
const onAndroid = () => (typeof window.Android === 'object' && !!window.Android) || /Android/i.test(navigator.userAgent || '');
const playTestDue = () => {
  const r = RULES.playTest, st = S.playTest || {};
  if (!r.on || !circlesOn() || !isTester() || !onAndroid() || appFromPlay() || careMode()) return false;
  if (st.play || (st.n || 0) >= 2) return false;
  return !st.t || Date.now() - st.t >= r.againDays * 864e5;
};
// the app hands any web address to Android (MainActivity: Play opens in the Play Store); a browser opens a new tab
const openOut = url => { if (typeof window.Android === 'object' && window.Android) location.assign(url); else window.open(url, '_blank', 'noopener'); };
function maybePlayTest() {
  if (!playTestDue() || !modalFree()) return false;
  const st = S.playTest = { ...(S.playTest || {}), n: ((S.playTest || {}).n || 0) + 1, t: Date.now() }; save();
  openModal(`<div class="heart-big sm">📲</div><h2>${tx('playTestTitle')}</h2><p>${tx('playTestText')}</p>
    <button class="big-btn play${st.group ? ' done' : ''}" id="ptGroup"><span class="bb-text"><b>${tx('playTestGroup')}</b><small>${tx('playTestGroupSub')}</small></span></button>
    <button class="big-btn play" id="ptPlay"><span class="bb-text"><b>${tx('playTestPlay')}</b><small>${tx('playTestPlaySub')}</small></span></button>
    <p class="note small">${tx('playTestSafe')}</p>
    <button class="link-btn" id="ptLater">${tx('notNow')}</button>`, true, null, 'play-test');
  $('#ptLater').onclick = closeModal;
  $('#ptGroup').onclick = () => { S.playTest.group = Date.now(); save(); logEvt('playtest', { s: 'group' }); $('#ptGroup').classList.add('done'); openOut(RULES.playTest.group); };
  $('#ptPlay').onclick = () => { S.playTest.play = Date.now(); save(); logEvt('playtest', { s: 'play' }); closeModal(); setTimeout(() => openOut(RULES.playTest.optIn), 150); };
  return true;
}

// I hold a Familiepas+ (for life): on a family of my own, or waiting as a credit for a family I have yet to make
// (a buyer's "2 more families", a tester's gift). Nothing about the free year of the first 250 is for me.
const hasPlus = () => lifeLeft() > 0 || ownFamilies().some(cid => Circles.isLife(circleData.list[cid]));

/* After a win (features/win): while free places among the first 250 are left, a short line that asks to start one, or to
   invite someone into the one you started alone. Once a day at most, from level 3, never in grandma mode,
   and not for a player whose own family already has others in it.
   Never for a Familiepas+ holder, and "start one" never for a player who already plays in a family, the test family
   included (hotfix 18 Dec 2026: the owner, a tester with the Familiepas+, was offered "a year free"). */
function familyWinPromo() {
  if (!circlesOn() || !freeFamilyLaunch() || careMode() || topLevel() < 3 || hasPlus()) return '';
  // invited into someone else's family a week ago: once, a family of their own (circles/invite.js passOnPromo)
  if (S.famPromoDay !== todayKey()) { const passOn = passOnPromo(); if (passOn) { S.famPromoDay = todayKey(); save(); return passOn; } }
  const own = myCircleIds().map(cid => circleData.list[cid]).filter(c => c && c.owner === S.pid && c.kind !== 'legacy');
  const plus = plusPromoFamily(), busy = own.some(c => Circles.count(c) > 1);
  if ((busy || !own.length && myCircleIds().length) && !plus) return '';
  const today = todayKey();
  if (S.famPromoDay === today) return '';
  S.famPromoDay = today; save();
  const left = founderCountFresh ? Circles.placesLeft(circleData.f) : -1;
  // a button, not a line of text (owner, 18 Dec 2026: "make it a nice button"). Alone in my own family the invite comes
  // first; in a family with others, or in somebody else's, it is the Familiepas+ while that is sold.
  if (!busy && own.length || !plus) {
    const count = left > 0 && !circleData.f.of ? ' · ' + tx('familyPromoLeft', left) : '';
    return famPromoBtn('family', '🌻', tx(own.length ? 'familyHomeInvite' : 'familyHomeTitle'), own.length ? tx('familyPromoInviteSub') : tx('familyPromoCreateSub') + count);
  }
  logEvt('plus_promo', { at: 'win' });
  return famPromoBtn('plus', '⭐', tx('plusPromoTitle'), tx('plusPromoSub', left));
}
const famPromoBtn = (go, ico, title, sub) => `<button class="fam-promo${go === 'plus' ? ' plus' : ''}" id="wFamPromo" data-go="${go}"><span class="fp-ico" aria-hidden="true">${ico}</span><span class="fp-text"><b>${title}</b><small>${sub}</small></span><span class="fp-go" aria-hidden="true">›</span></button>`;

/* Where the Familiepas+ may be promoted (owner, 18 Dec 2026: "promote family pass + in other screens (not to holders
   already)"): the family it would go on, or ''. Shown after a win (familyWinPromo) and on the home screen's family button (renderHomeFamily). Only while it is really for sale here (the sale is on, this device can
   pay, places among the first 250 are left), never in grandma mode, never to a holder, and only on a family that has
   no Familiepas+ yet. My own family first, else the one on screen, else any other I play in. Never the test family. */
function plusPromoFamily() {
  if (!circlesOn() || !familyPass.on() || !familyPass.way() || !plusOnSale() || hasPlus()) return '';
  const ok = cid => { const c = circleData.list[cid]; return !!c && c.kind !== 'legacy' && !Circles.isLife(c) && circleState(c).id !== 'sleeping'; };
  return ownFamilies().find(ok) || (ok(curCircleId()) ? curCircleId() : '') || myCircleIds().find(ok) || '';
}
function openPlusPromo(at) {
  const cid = plusPromoFamily();
  if (!cid) return openCircles();
  logEvt('plus_promo_tap', { at });
  familyPass.offer(cid, circleData.list[cid]);
}

