// uses: core/*, rules, lang, family/ranking, circles/circles, circles/screen, circles/invite, move/move
/* Oma's Mahjong — the invite as a picture, written for the person (owner, 19 Dec 2026: "Vrienden! We also market to gamers
   who want to compete together. Also the ranking should show the real rankning screen."; the privacy page says so).
   📨 Uitnodigen opens one sheet: "Voor wie is het?" (Vrienden first), the message in the sender's own words for that
   person, and a picture of the REAL ranking screen as the sender sees it (week race and family list) between the
   official logo with the family name and a footer with the code. Versturen hands picture, text and link to the phone:
   the Android app's share bridge (APK 1.0+, Android.shareImage), the browser's share sheet with a file, or text only;
   "Link kopiëren" always works. The picture is made on the phone (snapRanking) and goes nowhere else.
   shareOut() is used by the challenge too (circles/challenge.js). */
'use strict';

Object.assign(TEXT, {
  invWho: ['Voor wie is het?', 'Who is it for?'],
  invFor_friends: ['👫 Vrienden', '👫 Friends'],
  invFor_family: ['👨‍👩‍👧 Familie', '👨‍👩‍👧 Family'],
  invFor_kids: ['🧒 Kleinkinderen', '🧒 Grandchildren'],
  invFor_club: ['🃏 Club', '🃏 Club'],
  invFor_buren: ['🏡 Buren', '🏡 Neighbours'],
  invMsg_friends: [(f, r) => r === 1 ? `Ik sta bovenaan in onze ranglijst deze week. Denk je dat je me kunt inhalen? 😏 Doe mee met ${f}:` : `Ik sta ${r}e in onze ranglijst deze week. Denk je dat je me kunt verslaan? 😏 Doe mee met ${f}:`,
    (f, r) => r === 1 ? `I'm top of our ranking this week. Think you can catch me? 😏 Join ${f}:` : `I'm number ${r} in our ranking this week. Think you can beat me? 😏 Join ${f}:`],
  invMsg_family: [f => `Speel je mee in onze familie-ranglijst? Elke puzzel telt mee voor de week. Doe mee met ${f}:`, f => `Will you play in our family ranking? Every puzzle counts for the week. Join ${f}:`],
  invMsg_kids: [(f, gp) => gp === 'oma' ? `Oma speelt Oma's Mahjong. Kun jij me bijhouden? 😉 Speel mee in ${f}:` : gp === 'opa' ? `Opa speelt Oma's Mahjong. Kun jij me bijhouden? 😉 Speel mee in ${f}:` : `Kun jij ons bijhouden? 😉 Speel mee in ${f}:`,
    (f, gp) => gp === 'oma' ? `Grandma plays Oma's Mahjong. Can you keep up with me? 😉 Play in ${f}:` : gp === 'opa' ? `Grandpa plays Oma's Mahjong. Can you keep up with me? 😉 Play in ${f}:` : `Can you keep up with us? 😉 Play in ${f}:`],
  invMsg_club: [f => `Zin in een potje? Ik speel Oma's Mahjong, een gratis mahjongspel. Doe mee met ${f}, dan zien we wie de beste is:`, f => `Fancy a game? I play Oma's Mahjong, a free mahjong game. Join ${f} and we'll see who's best:`],
  invMsg_buren: [f => `Hoi buur! Ik speel Oma's Mahjong, een gratis mahjongspel. Speel je mee met ${f}?`, f => `Hi neighbour! I play Oma's Mahjong, a free mahjong game. Will you play with ${f}?`],
  invHead: [(n, k) => `${n} nodigt je uit · ${k} ${pl(k, 'speler', 'spelers')}`, (n, k) => `${n} invites you · ${k} ${pl(k, 'player', 'players')}`],
  invFootQ: ['Wie is de beste?', 'Who is the best?'],
  invFootQ_kids: ['Kun jij ons bijhouden?', 'Can you keep up?'],
  invFoot: [c => `Gratis · code ${c} · omasmahjong.nl`, c => `Free · code ${c} · omasmahjong.nl`],
  invSend: ['📨 Versturen', '📨 Send'],
  invCopy: ['Link kopiëren', 'Copy the link'],
  invCodeIs: ['Code', 'Code'],
  invCopied: ['Gekopieerd. Plak het in WhatsApp of een mail.', 'Copied. Paste it into WhatsApp or an e-mail.'],
});

const INV_FOR = ['friends', 'family', 'kids', 'club', 'buren'];   // Vrienden first (owner, 19 Dec 2026)

// ---------- handing things to the phone ----------
// what this Android app can do: Android.caps() = { code, caps: [...], maker } (APK 1.0+; older apps have no caps)
const androidCan = what => { try { return !!(window.Android && window.Android.caps && (JSON.parse(window.Android.caps()).caps || []).includes(what)); } catch (e) { return false; } };
const dataUrlBlob = url => { const [head, b64] = url.split(','), bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: (head.match(/:(.*?);/) || [])[1] || 'image/png' }); };
/* picture (a PNG data URL, or ''), text and link to the phone's own share sheet. Returns 'image' | 'text' | 'copy' | ''. */
async function shareOut({ png = '', text = '', url = '', name = 'omajong.png' }) {
  const all = url ? `${text} ${url}` : text;
  if (png && typeof window.Android === 'object' && window.Android && typeof window.Android.shareImage === 'function' && androidCan('shareImage')) {
    try { window.Android.shareImage(png.split(',')[1], all); return 'image'; } catch (e) { }
  }
  if (typeof window.Android === 'object' && window.Android && typeof window.Android.share === 'function' && androidCan('share')) {
    try { window.Android.share(all); return 'text'; } catch (e) { }
  }
  if (navigator.share) {
    try {
      const file = png && typeof File === 'function' ? new File([dataUrlBlob(png)], name, { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: all }); return 'image'; }
      await navigator.share({ title: 'Oma\'s Mahjong', text, url }); return 'text';
    } catch (e) { if (e && e.name === 'AbortError') return ''; }
  }
  try { await navigator.clipboard.writeText(all); toast(tx('invCopied')); return 'copy'; } catch (e) { return ''; }
}

// ---------- a picture of what is on screen ----------
/* Files of the game for the picture (its styles, the logo, the Nunito fonts). The Android app runs from file://, where the
   page may not read its own files: fetch fails, the style sheet's rules are closed, and a file drawn on a canvas locks it.
   So the picture never came, or came without any styles (bug 19 Dec 2026, the owner: "the picture doesn't look nice").
   There the same file comes from the website, which allows that (website/firebase.json). */
const siteCopy = src => location.protocol === 'file:' && (!/^[a-z]+:/i.test(src) || src.startsWith('file:')) ? new URL(src, location.href).href.replace(/^file:.*?\/www\//, RULES.move.home) : '';
async function gameFile(src, as) {
  for (const url of [src, siteCopy(src)]) {
    if (!url) continue;
    try { const r = await fetch(url); if (r.ok) return await r[as](); } catch (e) { }
  }
  return null;
}
const toDataUrl = async src => {
  const b = await gameFile(src, 'blob');
  return b ? await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => ok(''); f.readAsDataURL(b); }) : '';
};
let snapFonts = null;
async function snapFontCSS() {
  return snapFonts ??= (async () => {
    const out = [];
    for (const w of [700, 800, 900]) { const d = await toDataUrl(`fonts/nunito-latin-${w}-normal.woff2`); if (d) out.push(`@font-face{font-family:Nunito;font-weight:${w};src:url(${d}) format('woff2')}`); }
    return out.join('');
  })();
}
async function pageCSS() {
  let css = '';
  for (const sh of document.styleSheets) {
    let rules = null;
    try { rules = sh.cssRules; } catch (e) { }   // (closed in the Android app: then the file itself, see gameFile)
    if (rules) { for (const r of rules) if (!(r instanceof CSSFontFaceRule)) css += r.cssText + '\n'; }
    else if (sh.href) {
      const text = await gameFile(sh.href, 'text');
      if (!text) return null;   // no styles: no picture (a page of bare text is worse than the box)
      css += text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@font-face\s*\{[^}]*\}/g, '') + '\n';
    }
  }
  // the picture has no <html> or <body>: their rules go to the two boxes that stand in for them
  return css.replace(/(^|[\s,>+~(])(html|:root)(?=[\s.#:[,>+~{)]|$)/gm, '$1.snap-html').replace(/(^|[\s,>+~(])body(?=[\s.#:[,>+~{)]|$)/gm, '$1.snap-body');
}
/* The real screen, drawn into a canvas: a copy of the element with the page's own styles in an SVG picture. top/bottom:
   the part of the element to keep (page pixels). Moves are stopped (the picture is one moment). Returns a canvas or null. */
async function snapElement(el, { top, bottom, scale = 2, under = null }) {
  try {
    const box = el.getBoundingClientRect(), W = Math.round(box.width), H = Math.round(bottom - top);
    const clone = el.cloneNode(true), uClone = under && under.cloneNode(true);
    if (uClone) { uClone.style.position = 'absolute'; uClone.style.inset = '0'; }   // (a fixed background lies in its own box here)
    // pictures and backgrounds by address cannot load inside the picture: they go in as data
    const src = [el, ...el.querySelectorAll('*'), ...(under ? [under, ...under.querySelectorAll('*')] : [])],
      dst = [clone, ...clone.querySelectorAll('*'), ...(uClone ? [uClone, ...uClone.querySelectorAll('*')] : [])];
    await Promise.all(src.map(async (s, i) => {
      const d = dst[i];
      if (s.tagName === 'IMG' && s.src && !s.src.startsWith('data:')) d.setAttribute('src', await toDataUrl(s.src));
      const bg = getComputedStyle(s).backgroundImage;
      if (bg && bg.includes('url(')) {
        let v = bg;
        for (const m of bg.matchAll(/url\("?([^")]+)"?\)/g)) if (!m[1].startsWith('data:')) v = v.replace(m[1], await toDataUrl(m[1]));
        d.style.backgroundImage = v;
      }
      if (s.scrollTop && d.style) d.style.marginTop = (-s.scrollTop) + 'px';
    }));
    const rootBg = getComputedStyle(document.body);
    let bodyBg = rootBg.backgroundImage;
    for (const m of (bodyBg || '').matchAll(/url\("?([^")]+)"?\)/g)) if (!m[1].startsWith('data:')) bodyBg = bodyBg.replace(m[1], await toDataUrl(m[1]));
    const page = await pageCSS();
    if (page === null) return null;
    const css = (await snapFontCSS()) + page + '*{animation:none!important;transition:none!important}';
    const html = `<div xmlns="http://www.w3.org/1999/xhtml" class="snap-html ${esc(document.documentElement.className)}" style="width:${W}px;height:${H}px;overflow:hidden">
      <style>${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style>
      <div class="snap-body ${esc(document.body.className)}" style="position:relative;width:${W}px;height:${H}px;overflow:hidden;margin:0;background-color:${rootBg.backgroundColor};background-image:${bodyBg.replace(/"/g, "'")};background-size:${rootBg.backgroundSize};background-position:center ${-(top)}px">
        ${uClone ? (ub => `<div style="position:absolute;left:${Math.round(ub.left - box.left)}px;top:${Math.round(ub.top - top)}px;width:${Math.round(ub.width)}px;height:${Math.round(ub.height)}px">${new XMLSerializer().serializeToString(uClone)}</div>`)(under.getBoundingClientRect()) : ''}
        <div style="position:absolute;left:0;top:${-(top - box.top)}px;width:${W}px;height:${Math.round(box.height)}px">${new XMLSerializer().serializeToString(clone)}</div>
      </div></div>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject x="0" y="0" width="100%" height="100%">${html}</foreignObject></svg>`;
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    const cv = document.createElement('canvas');
    cv.width = W * scale; cv.height = H * scale;
    const g = cv.getContext('2d'); g.scale(scale, scale); g.drawImage(img, 0, 0);
    cv.toDataURL('image/png');   // throws when the browser would not let the picture out
    return cv;
  } catch (e) { return null; }
}
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/* The family ranking screen exactly as the sender sees it on their phone: the whole screen (title, family chips, week tile,
   list) with their own theme and background, framed by a header (the official logo, the family name, "Daan nodigt je
   uit · 5 spelers") and a footer with the code. The owner, 19 Dec 2026: "Show the real ranking fitting for that screen
   and use the theme and background of the player making the invite". A PNG data URL or ''. */
async function snapRanking({ fam, sub, q, foot }) {
  const scr = $('#ranking'), block = scr && scr.querySelector('#rankList .rank-block');
  if (!scr || !block || curScreen !== 'ranking') return '';
  const top = Math.max(0, scr.getBoundingClientRect().top), bottom = Math.min(scr.getBoundingClientRect().bottom, innerHeight);
  const shot = await snapElement(scr, { top, bottom, under: $('#bg') });   // (with the player's own background, as on screen)
  if (!shot) return '';
  const S2 = 2, W = shot.width, head = 64 * S2, footH = 52 * S2;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = head + shot.height + footH;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, head); grad.addColorStop(0, '#ffd75e'); grad.addColorStop(1, '#f3b62b');
  g.fillStyle = grad; g.fillRect(0, 0, W, head);
  g.fillStyle = '#fff6dc'; g.fillRect(0, head + shot.height, W, footH);
  g.drawImage(shot, 0, head);
  const logoSrc = await toDataUrl('icons/icon192.png'), logo = logoSrc ? await loadImg(logoSrc) : null;   // (as data: a file drawn here would lock the canvas on Android)
  if (logo) { g.save(); roundRect(g, 12 * S2, 10 * S2, 44 * S2, 44 * S2, 11 * S2); g.clip(); g.drawImage(logo, 12 * S2, 10 * S2, 44 * S2, 44 * S2); g.restore(); }
  g.fillStyle = '#3b2a10'; g.textBaseline = 'alphabetic';
  g.font = `900 ${19 * S2}px Nunito, sans-serif`; g.fillText(fam, 66 * S2, 30 * S2, W - 78 * S2);
  g.font = `800 ${13 * S2}px Nunito, sans-serif`; g.fillStyle = '#5a4214'; g.fillText(sub, 66 * S2, 49 * S2, W - 78 * S2);
  g.textAlign = 'center'; g.fillStyle = '#3b2a10';
  g.font = `900 ${17 * S2}px Nunito, sans-serif`; g.fillText(q, W / 2, head + shot.height + 23 * S2);
  g.font = `800 ${12.5 * S2}px Nunito, sans-serif`; g.fillStyle = '#6a4c12'; g.fillText(foot, W / 2, head + shot.height + 42 * S2);
  try { return cv.toDataURL('image/png'); } catch (e) { return ''; }
}

// ---------- the sheet ----------
const invFor = () => S.invFor && INV_FOR.includes(S.invFor) ? S.invFor : careMode() || gpOf(S) ? 'kids' : 'friends';
function inviteMessage(who, c) {
  const fam = c?.name || '', rank = ranking(undefined, 'week').findIndex(e => e.me) + 1 || 1;
  return who === 'friends' ? tx('invMsg_friends', fam, rank) : who === 'kids' ? tx('invMsg_kids', fam, gpOf(S) || '') : tx('invMsg_' + who, fam);
}
/* The box until the picture is there (and for good on a phone that cannot draw it): the top of the picture itself, the
   header with the logo and the family and its first players, so the picture fills in over the same thing. The owner
   19 Dec 2026 on the box with only the logo and the name: "the picture doesn't look nice". */
// the picture beside the message, small and whole: as tall as the screen picture is at the box's width (a phone shape)
const INV_PIC_W = 104, invPicH = () => Math.round(Math.min(260, Math.max(170, INV_PIC_W * (innerHeight + 116) / Math.max(1, innerWidth))));
function invitePreview(c, n) {
  const top = ranking(undefined, 'week').filter(e => !e.bot).slice(0, 4);
  return `<div class="inv-ph"><div class="inv-ph-head"><img alt="" src="icons/icon192.png"><span><b>${esc(c?.name || 'Oma\'s Mahjong')}</b><small>${esc(tx('invHead', S.name || '', n))}</small></span></div>`
    + top.map((e, i) => `<div class="inv-ph-row${e.me ? ' me' : ''}"><i>${medal(i + 1)}</i><span>${esc(e.avatar || '😊')}</span><b>${esc(e.name)}</b><em>${fmtN(e.points)}</em></div>`).join('') + `</div>`;
}
async function shareInvite(cid, c) {
  const code = await inviteCode(cid);
  if (!code) { toast(tx('circleFail')); return; }
  c = c || circleData.list[cid];
  const n = c ? Circles.count(c) : 1, free = c && c.kind !== 'legacy' ? Math.max(0, Circles.capOf(c) - n) : 0;
  // the website's invite page: it sends an Android phone to the app (installing it first) and an iPhone to the home-screen game
  const link = familyLaunchOn() || RULES.move.on ? Move.inviteLink(code, S.name, { name: c?.name, n, free }) : Circles.inviteLink(RULES.circles.inviteBase || location.href, code);
  logEvt('invite', { cid });
  // the picture is of the family's own week ranking: that page goes on screen under the sheet first
  if (curScreen !== 'ranking' || rankWorld() || curCircleId() !== cid || rankMode !== 'week') {
    if (curScreen === 'game') saveCur();
    S.circleCur = cid; S.rankScope = 'fam'; save(); rankMode = 'week';
    if (curScreen !== 'ranking') show('ranking'); else renderRanking();
    fetchCircleRanking().then(ok => { if (ok && curScreen === 'ranking') renderRanking(); });   // (fresh last seen and points)
  }
  let who = invFor(), png = '';
  const draw = () => {
    $('#ivText').textContent = `${inviteMessage(who, c)} `;
    $('#ivLink').textContent = link;
    $('#modalBox').querySelectorAll('.pick-row button').forEach(b => { b.classList.toggle('on', b.dataset.who === who); b.setAttribute('aria-pressed', b.dataset.who === who); });
  };
  openModal(`<h2>${tx('circleInvite')}</h2><p class="note inv-who">${tx('invWho')}</p>
    <div class="pick-row">${INV_FOR.map(k => `<button data-who="${k}">${tx('invFor_' + k)}</button>`).join('')}</div>
    <div class="inv-two"><div class="inv-real" id="ivPic" style="height:${invPicH()}px">${invitePreview(c, n)}<img alt="" class="inv-shot"></div>
    <div class="bubble"><span id="ivText"></span><u id="ivLink"></u></div></div>
    <p class="inv-code">${tx('invCodeIs')} <b>${esc(code)}</b></p>
    <button class="big-btn play" id="ivSend"><span class="bb-text"><b>${tx('invSend')}</b></span></button>
    <div class="win-links"><button class="link-btn" id="ivCopy">${tx('invCopy')}</button><button class="link-btn" id="ivClose">${tx('close')}</button></div>`, true, null, 'circles-panel invite-sheet');
  draw();
  $('#ivClose').onclick = closeModal;
  $('#modalBox').querySelectorAll('.pick-row button').forEach(b => b.onclick = () => { who = b.dataset.who; S.invFor = who; save(); draw(); paint(); });
  $('#ivCopy').onclick = () => { navigator.clipboard?.writeText(`${inviteMessage(who, c)} ${link}`).then(() => toast(tx('invCopied'))).catch(() => { }); logEvt('invite_send', { how: 'copy', w: who }); };
  $('#ivSend').onclick = async () => {
    $('#ivSend').disabled = true;
    const how = await shareOut({ png, text: inviteMessage(who, c), url: link, name: 'omajong-familie.png' });
    logEvt('invite_send', { how: how || 'none', w: who, pic: png ? 1 : 0 });
    if ($('#ivSend')) $('#ivSend').disabled = false;
  };
  // the picture: drawn once the ranking under the sheet stands still; its question follows the choice
  let drawn = 0;
  const paint = async () => {
    const mine = ++drawn;
    await new Promise(r => setTimeout(r, drawn === 1 ? 900 : 0));
    const sub = tx('invHead', S.name || '', n), q = tx(who === 'kids' ? 'invFootQ_kids' : 'invFootQ'), foot = tx('invFoot', code);
    const pic = await snapRanking({ fam: c?.name || 'Oma\'s Mahjong', sub, q, foot });
    if (mine !== drawn || !$('#ivPic')) return;
    png = pic;
    // (the preview keeps its size from the start, so the sheet does not grow when the picture comes; it shows the top)
    // (no picture, e.g. a phone that cannot draw it: the logo and the family name stay; the box never goes, so the sheet never
    // jumps to a smaller size: owner 19 Dec 2026, "a big screen quick then going to a smaller screen. Looks yellow and green")
    if (pic) { $('#ivPic .inv-shot').src = pic; $('#ivPic').classList.add('on'); }
  };
  paint();
}
