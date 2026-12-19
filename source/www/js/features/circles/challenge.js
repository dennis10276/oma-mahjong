// uses: core/*, rules, lang, board, layouts/hard, circles/circles, circles/screen, circles/share (shareOut, snapElement)
/* Oma's Mahjong — Daag iemand uit (owner, 19 Dec 2026, idea 1 of "how do we get players to invite people"; then "if i make it in
   less or more ... or later does Daan know? He should"):
   - After a win with 3 stars or a beaten clock on any level (steep or 🌻 sunny), without helpers, once a day, the win
     screen offers 🎯 Daag iemand uit.
   - The sender shares a picture of the puzzle's start board and a link to it (the website's invite page with u=1,
     the game gets ?kring=<code> like an invite). challenges/<code> = { by, bn, lv, s (seconds), t, b (the board as
     dealt, JSON), z? (1: sunny), ic? (an invite code of the sender's family with room) }.
   - The receiver plays exactly that board as a one-off: their own levels, stars, coins and tries stay as they are
     (G.mode 'chal' in board.js). A win is stored as their result (r/<pid> = { n, s, t }), a loss never.
     They are told so up front ("Daan ziet je naam en tijd als je hem haalt"), and then get "Speel mee in <familie>".
   - The sender's next start shows "Je uitdaging is gespeeld!" with each new or better result, also days later;
     "Ik probeer het nog eens" plays the same challenge to lower their own time. Nobody is ever named for not playing.
   Moves cannot compare (every win takes all the tiles), so the time does: G.elapsed, the game's own clock. */
'use strict';

Object.assign(TEXT, {
  chalBtn: ['Daag iemand uit', 'Challenge someone'],
  chalBtnSub: [t => `Dezelfde puzzel · lukt het sneller dan ${t}?`, t => `The same puzzle · can they beat ${t}?`],
  chalMaking: ['📸 Het plaatje van de puzzel ...', '📸 Taking the picture of the puzzle ...'],
  chalSheet: ['🎯 Daag iemand uit', '🎯 Challenge someone'],
  chalSheetNote: ['Dit plaatje gaat mee, met een link naar precies deze puzzel.', 'This picture goes along, with a link to exactly this puzzle.'],
  chalCardHead: [n => `${n} daagt je uit!`, n => `${n} challenges you!`],
  chalCardLine: [(lv, t) => `${lv} · gehaald in ${t}`, (lv, t) => `${lv} · done in ${t}`],
  chalCardAsk: ['Lukt het jou sneller? Gratis: omajong.nl', 'Can you be quicker? Free: omajong.nl'],
  chalMsg: [(lv, t) => `Ik haalde ${lv} van Oma's Mahjong in ${t}. Lukt het jou sneller? 😏 Speel gratis precies dezelfde puzzel:`, (lv, t) => `I did ${lv} of Oma's Mahjong in ${t}. Can you be quicker? 😏 Play exactly the same puzzle for free:`],
  chalMsgBack: [(n, lv, t) => `Jouw uitdaging gehaald in ${t}! Nu jij weer, ${n} 😏 ${lv}:`, (n, lv, t) => `Did your challenge in ${t}! Your turn again, ${n} 😏 ${lv}:`],
  chalFrom: [n => `${n} daagt je uit`, n => `${n} challenges you`],
  chalFromText: [(lv, t) => `${lv}, dezelfde puzzel. ${t} om te verslaan.`, (lv, t) => `${lv}, the same puzzle. ${t} to beat.`],
  chalFromNote: [n => `Gratis en zonder hulpjes; je eigen levels blijven zoals ze zijn. ${n} ziet je naam en tijd als je hem haalt.`, n => `Free and without helpers; your own levels stay as they are. ${n} sees your name and time if you make it.`],
  chalOwn: ['Je eigen uitdaging', 'Your own challenge'],
  chalOwnText: [t => `Je tijd om te verslaan: ${t}.`, t => `Your time to beat: ${t}.`],
  chalPlay: ['▶ Speel de uitdaging', '▶ Play the challenge'],
  chalTitle: [lv => `🎯 ${lv}`, lv => `🎯 ${lv}`],
  chalBeat: [n => `Je hebt ${n} verslagen! 🎉`, n => `You beat ${n}! 🎉`],
  chalMade: ['Gehaald! 🎉', 'Done! 🎉'],
  chalVs: [(a, n, b) => `Jij ${a} · ${n} ${b}`, (a, n, b) => `You ${a} · ${n} ${b}`],
  chalToldYou: [n => `${n} ziet je tijd.`, n => `${n} sees your time.`],
  chalJoin: [f => `Speel mee in ${f}`, f => `Play in ${f}`],
  chalJoinSub: [(n, k) => `${n}s familie · ${k} ${pl(k, 'speler', 'spelers')} · meedoen is gratis`, (n, k) => `${n}'s family · ${k} ${pl(k, 'player', 'players')} · joining is free`],
  chalBack: [n => `🎯 Daag ${n} terug uit`, n => `🎯 Challenge ${n} back`],
  chalOn: ['Verder', 'Carry on'],
  chalOwnBetter: ['Sneller dan eerst! 🎉', 'Quicker than before! 🎉'],
  chalOwnVs: [(a, b) => `Nu ${a} · eerst ${b}`, (a, b) => `Now ${a} · before ${b}`],
  chalLostTitle: ['Net niet!', 'Not quite!'],
  chalLostTray: ['Het bakje liep vol. Nog een keer? Niemand ziet dit.', 'The tray filled up. Another go? Nobody sees this.'],
  chalLostBlocked: ['Er was geen steen meer te pakken. Nog een keer? Niemand ziet dit.', 'No tile was left to take. Another go? Nobody sees this.'],
  chalLostClock: ['De wekker ging af. Nog een keer? Niemand ziet dit.', 'The alarm went off. Another go? Nobody sees this.'],
  chalAgain: ['↻ Nog een keer', '↻ Again'],
  chalStop: ['Stoppen', 'Stop'],
  chalNewsTitle: ['Je uitdaging is gespeeld!', 'Your challenge was played!'],
  chalNewsFaster: [(n, t, d) => `${n}: ${t}, ${d} sneller dan jij`, (n, t, d) => `${n}: ${t}, ${d} quicker than you`],
  chalNewsSlower: [(n, t) => `${n}: ${t}`, (n, t) => `${n}: ${t}`],
  chalNewsBest: [t => `jij: ${t}`, t => `you: ${t}`],
  chalNewsLine: [(lv, when) => `${lv} · ${when}`, (lv, when) => `${lv} · ${when}`],
  chalNewsMore: [n => `en nog ${n}`, n => `and ${n} more`],
  chalAgainMine: ['▶ Ik probeer het nog eens', '▶ I will try again'],
  chalAgainSub: [(lv, n) => `${lv} · haal ${n} in`, (lv, n) => `${lv} · catch ${n}`],
  chalHeart: [n => `💛 Hartje voor ${n}`, n => `💛 Heart for ${n}`],
  chalNice: ['Mooi!', 'Lovely!'],
  chalToday: ['vandaag', 'today'],
  chalYesterday: ['gisteren', 'yesterday'],
  chalDaysAgo: [n => `${n} ${pl(n, 'dag', 'dagen')} geleden`, n => `${n} ${pl(n, 'day', 'days')} ago`],
});

const CHAL = { keepDays: 30, keep: 8, show: 3 };
const chalTime = s => { s = Math.max(0, Math.round(Number(s) || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const chalDiff = s => s >= 60 ? chalTime(s) : (isEn() ? `${s} sec` : `${s} sec`);
/* The challenge carries the sender's whole board as it was dealt (G.b0, board.js boardSnap): piles, pictures, face-down
   tiles, gold, ice, locks, keys and the clock. So every level can be a challenge, steep or 🌻 sunny (made per player),
   also one made for the sender's screen, and the receiver plays exactly the board the sender played (owner, 19 Dec 2026:
   "Capture the level of that player and let it be the challenge"). */
const chalLevelOk = lv => Number.isInteger(lv) && lv > 0 && lv <= 100000;
const chalBoardOk = b => !!b && Array.isArray(b.t) && b.t.length >= 2 && b.t.length <= 400 && Array.isArray(b.f) && b.f.length === b.t.length
  && b.t.every(t => Array.isArray(t) && t.length === 3 && t.every(Number.isFinite)) && b.f.every(Number.isFinite) && Array.isArray(b.d || []) && Array.isArray(b.g || []);
const chalOn = () => !!DB_URL && !(RULES.challenge && RULES.challenge.on === false);
// "Level 25", or "🌻 Level 25" for a sunny one, as the game names its levels (🌻 marks a sunny level everywhere)
const chalLvName = (lv, z) => `${z ? '🌻 ' : ''}Level ${lv}`;
const chalOpts = (ch, extra = {}) => {
  const b = ch.b, spec = { tiles: b.t.map(([x, y, z]) => ({ x, y, z })), seed: Number(b.s) || 1, ptsScale: Number(b.p) || 1, mechLevel: b.ml };
  return { mode: 'chal', level: ch.lv, key: 'C' + ch.lv, track: '', title: tx('chalTitle', chalLvName(ch.lv, ch.z)), aspect: b.a || 1.5, fixedAspect: b.a || null,
    spec, makeSpec: () => spec, faces: b.f.slice(), down: (b.d || []).slice(), gold: (b.g || []).slice(), obst: b.o || null, clock: b.c || null,
    specials: true, obstDone: true, ez: 0, ...extra };
};

// ---------- the sender: the button on the win screen ----------
// stars and the level just won; '' when there is nothing to offer (once a day at most)
function chalWinBtn({ stars, sun, daily }) {
  if (!chalOn() || !G || G.film || daily || G.mode !== 'level' || !chalLevelOk(G.level) || !chalBoardOk(G.b0) || !S.name) return '';
  // a time without helpers or the calm clock's extra moves: the receiver plays without them (an eased deal is fine: it goes along)
  if (!(stars === 3 || G.clock) || G.peekUsed || G.undoUsed || G.rescued || (G.clock && G.clock.calm)) return '';
  if (careMode() && !myCircleIds().length) return '';   // grandma mode only with a family to send it to
  if (S.chalDay === todayKey()) return '';
  S.chalDay = todayKey(); S.chalPend = { lv: G.level, z: sun ? 1 : 0, b: G.b0, s: Math.max(1, Math.round(G.elapsed)) }; save();
  logEvt('chal_offer', { lv: G.level });
  return `<button class="fam-promo chal" id="wChal" data-go="chal"><span class="fp-ico" aria-hidden="true">🎯</span><span class="fp-text"><b>${tx('chalBtn')}</b><small>${tx('chalBtnSub', chalTime(S.chalPend.s))}</small></span><span class="fp-go" aria-hidden="true">›</span></button>`;
}
// an invite code of a family of mine that has room: the receiver may join it after the puzzle
async function chalInviteCode() {
  const room = cid => { const c = circleData.list[cid]; return c && c.kind !== 'legacy' && circleState(c).id !== 'sleeping' && !Circles.isFull(c); };
  const cid = [curCircleId(), ...ownFamilies(), ...myCircleIds()].find(id => id && room(id));
  return cid ? (await inviteCode(cid).catch(() => '')) || '' : '';
}
// the puzzle's start board, as the receiver will see it, under a gold band: drawn on the game screen behind the sheet
async function chalPicture(ch, name) {
  const lv = ch.lv, s = ch.s;
  begin(chalOpts(ch, { preview: true }));
  await new Promise(r => setTimeout(r, 700));
  const wrap = $('#boardWrap');
  if (!wrap || curScreen !== 'game') return '';
  const b = wrap.getBoundingClientRect();
  const shot = await snapElement($('#game'), { top: b.top, bottom: b.bottom, under: $('#bg') });   // (the player's own background behind the board)
  if (!shot) return '';
  const S2 = 2, W = shot.width, head = 50 * S2, foot = 58 * S2;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = head + shot.height + foot;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, head); grad.addColorStop(0, '#ffd75e'); grad.addColorStop(1, '#f3b62b');
  g.fillStyle = grad; g.fillRect(0, 0, W, head);
  g.drawImage(shot, 0, head);
  g.fillStyle = '#fff6dc'; g.fillRect(0, head + shot.height, W, foot);
  g.textAlign = 'center'; g.fillStyle = '#3b2a10';
  g.font = `900 ${21 * S2}px Nunito, sans-serif`; g.fillText(tx('chalCardHead', name), W / 2, 33 * S2, W - 20 * S2);
  g.font = `900 ${16 * S2}px Nunito, sans-serif`; g.fillText(tx('chalCardLine', chalLvName(lv, ch.z), chalTime(s)), W / 2, head + shot.height + 24 * S2, W - 20 * S2);
  g.font = `800 ${12.5 * S2}px Nunito, sans-serif`; g.fillStyle = '#6a4c12'; g.fillText(tx('chalCardAsk'), W / 2, head + shot.height + 45 * S2, W - 20 * S2);
  try { return cv.toDataURL('image/png'); } catch (e) { return ''; }
}
/* Make the challenge in the database and show the sheet. back: the challenge I answer ({ bn }) when I challenge back. */
async function chalSend(p, back = null) {
  const lv = p && p.lv, s = p && p.s, z = p && p.z ? 1 : 0;
  if (!chalOn() || !chalLevelOk(lv) || !chalBoardOk(p.b)) return;
  if (!S.name) return askName(() => chalSend(p, back));
  toast(tx('chalMaking'), 1800);
  const code = Circles.newCode(), ic = await chalInviteCode();
  const rec = { by: S.pid, bn: (S.name || '').slice(0, 24), lv, s: Math.max(1, Math.min(36000, Math.round(s))), t: { '.sv': 'timestamp' }, b: JSON.stringify(p.b), ...(z ? { z: 1 } : {}), ...(ic ? { ic } : {}) };
  if (rec.b.length > 12000) { toast(tx('circleFail')); return; }
  const ok = (await dbSend(`challenges/${code}`, rec).catch(() => ({}))).ok;
  if (!ok) { toast(tx('circleFail')); return; }
  const sent = { ...(S.chalSent || {}) };
  sent[code] = { lv, z, b: p.b, s: rec.s, t: Date.now(), seen: {} };
  S.chalSent = Object.fromEntries(Object.entries(sent).sort((a, b) => b[1].t - a[1].t).slice(0, CHAL.keep));
  S.chalPend = null; save();
  logEvt('chal_send', { lv, z: z || undefined, back: back ? 1 : undefined });
  const png = await chalPicture({ lv, z, b: p.b, s: rec.s }, S.name);
  const link = Move.inviteLink(code, S.name) + `&u=1&lv=${lv}&s=${rec.s}${z ? '&z=1' : ''}`;
  const text = back ? tx('chalMsgBack', back.bn, chalLvName(lv, z), chalTime(rec.s)) : tx('chalMsg', chalLvName(lv, z).replace('Level', 'level'), chalTime(rec.s));
  const leave = () => { if (G && G.mode === 'chal' && G.done) { G = null; } show('home'); };
  openModal(`<h2>${tx('chalSheet')}</h2><p class="note">${tx('chalSheetNote')}</p>
    ${png ? `<div class="inv-real chal-pic on"><img alt="" src="${png}"></div>` : ''}
    <div class="bubble"><span>${esc(text)} </span><u>${esc(link)}</u></div>
    <button class="big-btn play" id="chSend"><span class="bb-text"><b>${tx('invSend')}</b></span></button>
    <div class="win-links"><button class="link-btn" id="chCopy">${tx('invCopy')}</button><button class="link-btn" id="chClose">${tx('notNow')}</button></div>`, true, leave, 'circles-panel invite-sheet');
  $('#chClose').onclick = closeModal;
  $('#chCopy').onclick = () => { navigator.clipboard?.writeText(`${text} ${link}`).then(() => toast(tx('invCopied'))).catch(() => { }); logEvt('chal_share', { how: 'copy' }); };
  $('#chSend').onclick = async () => {
    $('#chSend').disabled = true;
    const how = await shareOut({ png, text, url: link, name: 'omajong-uitdaging.png' });
    logEvt('chal_share', { how: how || 'none', pic: png ? 1 : 0 });
    if ($('#chSend')) $('#chSend').disabled = false;
  };
}

// ---------- the receiver ----------
async function chalRead(code) {
  // field by field: the results under it are only for the sender (rules: challenges/)
  const [by, bn, lv, sec, ic, bs, z] = await Promise.all(['by', 'bn', 'lv', 's', 'ic', 'b', 'z'].map(k => dbGet(`challenges/${code}/${k}`).catch(() => null)));
  let b = null; try { b = JSON.parse(bs); } catch (e) { }
  return by && chalLevelOk(Number(lv)) && chalBoardOk(b) ? { code, by, bn: String(bn || '').slice(0, 24) || tx('someone'), lv: Number(lv), z: z ? 1 : 0, b, s: Number(sec) || 0, ic: ic || '' } : null;
}
// a code that is not an invite: a challenge? (circles/screen.js offerInvite asks this before a pass code)
async function offerChallenge(code) {
  if (!chalOn()) return false;
  const ch = await chalRead(code);
  if (!ch) return false;
  const own = ch.by === S.pid, best = ch.s;
  logEvt('chal_open', { lv: ch.lv, own: own ? 1 : undefined });
  openModal(`<div class="heart-big sm">🎯</div><h2>${own ? tx('chalOwn') : tx('chalFrom', esc(ch.bn))}</h2>
    <p>${own ? tx('chalOwnText', chalTime(best)) : tx('chalFromText', chalLvName(ch.lv, ch.z), chalTime(best))}</p>
    ${own ? '' : `<p class="note small">${tx('chalFromNote', esc(ch.bn))}</p>`}
    <button class="big-btn play" id="chGo"><span class="bb-text"><b>${tx('chalPlay')}</b></span></button>
    <button class="link-btn" id="chNo">${tx('notNow')}</button>`, true, null, 'circles-panel');
  $('#chNo').onclick = closeModal;
  $('#chGo').onclick = () => { closeModal(); chalStart(ch); };
  return true;
}
function chalStart(ch) {
  if (curScreen === 'game' && G && !G.done && G.mode !== 'chal') saveCur();
  begin(chalOpts(ch, { chal: ch }));
}
// a lost challenge: never counted, never reported
function chalLost(why) {
  if (!G) return;
  G.logged = true;
  logEvt('chal_end', { r: why, lv: G.level });
  Sound.stuck(); buzz([40, 80, 40]);
  openModal(`<div class="nt-ico">${why === 'clock' ? '⏰' : why === 'blocked' ? '🧊' : '🧺'}</div><h2>${tx('chalLostTitle')}</h2><p>${tx(why === 'clock' ? 'chalLostClock' : why === 'blocked' ? 'chalLostBlocked' : 'chalLostTray')}</p>
    <button class="big-btn play" id="clAgain"><span class="bb-text"><b>${tx('chalAgain')}</b></span></button>
    <button class="link-btn" id="clStop">${tx('chalStop')}</button>`, false);
  $('#clAgain').onclick = () => { closeModal(); begin(G.o, true); };
  $('#clStop').onclick = () => { closeModal(); G = null; show('home'); };
}
// a won challenge: the result card; mine lowers my own time, someone else's is reported (only a new best)
async function chalWin() {
  const ch = G.chal || {}, secs = Math.max(1, Math.min(36000, Math.round(G.elapsed)));
  syncClock(); G.tStart = 0; G.logged = true; G.done = true;
  logEvt('chal_end', { r: 'win', lv: G.level, s: secs, own: ch.by === S.pid ? 1 : undefined });
  Sound.win(1); FX.confetti(); buzz([30, 60, 30, 60, 60]);
  if (ch.by === S.pid) {
    const better = secs < ch.s;
    if (better && (await dbSend(`challenges/${ch.code}/s`, secs, 'PUT').catch(() => ({}))).ok && S.chalSent && S.chalSent[ch.code]) { S.chalSent[ch.code].s = secs; save(); }
    openModal(`<h2>${tx(better ? 'chalOwnBetter' : 'chalMade')}</h2><div class="chal-res"><b>${tx('chalOwnVs', chalTime(secs), chalTime(ch.s))}</b></div>
      <button class="big-btn play" id="cwOn"><span class="bb-text"><b>${tx('chalOn')}</b></span></button>`, false);
    $('#cwOn').onclick = () => { closeModal(); G = null; show('home'); };
    return;
  }
  const done = { ...(S.chalDone || {}) }, prev = Number(done[ch.code]) || 0;
  if (!prev || secs < prev) {
    const ok = S.name && (await dbSend(`challenges/${ch.code}/r/${S.pid}`, { n: S.name.slice(0, 24), s: secs, t: { '.sv': 'timestamp' } }).catch(() => ({}))).ok;
    if (ok) { done[ch.code] = secs; S.chalDone = done; save(); }
  }
  // the family behind the challenge, when it has room and I am not in it yet
  let fam = null;
  if (ch.ic && circlesOn()) {
    const inv = await dbGet(`invites/${ch.ic}`).catch(() => null);
    if (inv && inv.cid && !circleData.list[inv.cid]) {
      const [name, n, cap, kind, until, life] = await Promise.all(['name', 'n', 'cap', 'kind', 'pass/until', 'pass/life'].map(k => dbGet(`circles/${inv.cid}/${k}`).catch(() => null)));
      const c = { name, n, cap, kind, ...(until ? { pass: { until, ...(life ? { life } : {}) } } : {}) };
      if (name && !Circles.isFull(c)) fam = { name, n: Number(n) || 1 };
    }
  }
  const beat = secs < ch.s;
  openModal(`<h2>${beat ? tx('chalBeat', esc(ch.bn)) : tx('chalMade')}</h2>
    <div class="chal-res"><b>${tx('chalVs', chalTime(secs), esc(ch.bn), chalTime(ch.s))}</b><small>${tx('chalToldYou', esc(ch.bn))}</small></div>
    ${fam ? famPromoBtn('join', '🌻', tx('chalJoin', esc(fam.name)), tx('chalJoinSub', esc(ch.bn), fam.n)) : ''}
    <button class="link-btn" id="cwBack">${tx('chalBack', esc(ch.bn))}</button>
    <button class="big-btn play" id="cwOn"><span class="bb-text"><b>${tx('chalOn')}</b></span></button>`, false);
  const lv = G.level;
  $('#cwOn').onclick = () => { closeModal(); G = null; show('home'); };
  if ($('#wFamPromo')) $('#wFamPromo').onclick = () => { logEvt('chal_join', { lv }); closeModal(); G = null; show('home'); offerInvite(ch.ic); };
  if ($('#cwBack')) $('#cwBack').onclick = () => { closeModal(); chalSend({ lv, z: ch.z, b: ch.b, s: secs }, ch); };
}

// ---------- the sender hears the results ----------
let chalNews = [];
const chalWhen = t => { const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d <= 0 ? tx('chalToday') : d === 1 ? tx('chalYesterday') : tx('chalDaysAgo', d); };
// read the results of my challenges of the last 30 days: new players, or a better time than I was told
async function chalCheck() {
  chalNews = [];
  if (!chalOn() || !S.chalSent) return false;
  const now = Date.now();
  for (const [code, c] of Object.entries(S.chalSent)) {
    if (now - c.t > CHAL.keepDays * 864e5) continue;
    const r = await dbGet(`challenges/${code}/r`).catch(() => null);
    for (const [pid, x] of Object.entries(r || {})) {
      if (pid === S.pid || !x || !(Number(x.s) > 0) || isBlocked(pid)) continue;
      const told = c.seen && c.seen[pid];
      if (told && Number(told) <= Number(x.s)) continue;
      chalNews.push({ code, pid, n: String(x.n || '?').slice(0, 24), s: Number(x.s), t: Number(x.t) || now, lv: c.lv, z: c.z ? 1 : 0, mine: c.s });
    }
  }
  chalNews.sort((a, b) => b.t - a.t);
  return chalNews.length > 0;
}
const chalNewsDue = () => chalNews.length > 0;
function showChalNews(then) {
  const list = chalNews.slice(); chalNews = [];
  if (!list.length) { if (then) then(); return false; }
  for (const x of list) { const c = S.chalSent[x.code]; if (c) c.seen = { ...(c.seen || {}), [x.pid]: x.s }; }
  save();
  logEvt('chal_news', { n: list.length });
  const rows = list.slice(0, CHAL.show).map(x => {
    const faster = x.s < x.mine;
    return `<div class="chal-res${faster ? '' : ' calm'}"><b>${faster ? tx('chalNewsFaster', esc(x.n), chalTime(x.s), chalDiff(x.mine - x.s)) : tx('chalNewsSlower', esc(x.n), chalTime(x.s))}</b>
      <small>${faster ? '' : tx('chalNewsBest', chalTime(x.mine)) + ' · '}${tx('chalNewsLine', chalLvName(x.lv, x.z), chalWhen(x.t))}</small></div>`;
  }).join('');
  const quick = list.filter(x => x.s < x.mine).sort((a, b) => a.s - b.s)[0];
  const first = list[0], heart = !isBlocked(first.pid) && !sentToday(first.pid) && typeof sharedCircle === 'function' && sharedCircle(first.pid);
  openModal(`<div class="fn-kick">🎯</div><h2>${tx('chalNewsTitle')}</h2>${rows}
    ${list.length > CHAL.show ? `<p class="note small">${tx('chalNewsMore', list.length - CHAL.show)}</p>` : ''}
    ${quick ? `<button class="big-btn play" id="cnAgain"><span class="bb-text"><b>${tx('chalAgainMine')}</b><small>${tx('chalAgainSub', chalLvName(quick.lv, quick.z), esc(quick.n))}</small></span></button>` : ''}
    <div class="win-links">${heart ? `<button class="link-btn" id="cnHeart">${tx('chalHeart', esc(first.n))}</button>` : ''}<button class="link-btn" id="cnOk">${tx('chalNice')}</button></div>`, true, then);
  $('#cnOk').onclick = closeModal;
  if ($('#cnHeart')) $('#cnHeart').onclick = () => { modalOnClose = null; closeModal(); sendHeart(first.pid, first.n); };
  if ($('#cnAgain')) $('#cnAgain').onclick = async () => {
    modalOnClose = null; closeModal();
    const mine = S.chalSent[quick.code] || {}, ch = chalBoardOk(mine.b) ? { code: quick.code, by: S.pid, bn: S.name, lv: quick.lv, z: quick.z, b: mine.b, s: mine.s } : await chalRead(quick.code);
    if (ch) chalStart({ ...ch, s: mine.s || ch.s });
  };
  return true;
}
