// uses: core/*, rules, board, redo
/* Oma's Mahjong — grandma/grandma: Super-omamodus (care mode), its parts, and the settings from the dashboard. */
'use strict';

// 👵 Super-omamodus (grandma, or switched on the dashboard); each part of it can also be on by itself
const careMode = () => isCarePlayer(S.pid, S.name, S.cfg || {});
const part = id => partOn(id, S.pid, S.name, S.cfg || {}, S.oma70 === true && gpOf(S) !== '');
/* The oma tag (owner, 2026-12-17): one quick question, once, on the home screen: "70 or older?". Since 2.02 (design H,
   the owner: "should also give a grandma mark or something to show its a grandma or grandpa (so that players dont just
   do that to get a perfect sticker)") the answers are "👵 Ja, ik ben oma", "👴 Ja, ik ben opa", "Nee". Yes gives the tag
   (S.oma70 = true, S.gp = 'oma' | 'opa'), with it the PERFECT sign for good (part 'perfect', family/ranking.js isPerfect)
   and the mark 👵 / 👴 beside the name, which the family sees (scores/ and circle cards field `gp`; never logged). No mark,
   no gift: a yes from before 2.02 (no S.gp) is asked once "Oma of opa?" / "Toch niet". Changed in Settings. Not asked
   before a player has a name, and not asked of grandma herself. */
const GP = { oma: '👵', opa: '👴' };
const gpOf = e => e && (e.me || e === S ? S.oma70 === true && GP[S.gp] && S.gp : GP[e.gp] && e.gp) || '';
// the mark beside a name (rows, the climb, the family box, the plaque); '' when there is none
const gpMark = e => { const g = gpOf(e); return g ? `<i class="gp-mark" title="${tx('gp_' + g)}">${GP[g]}</i>` : ''; };
const omaAskDue = () => (S.oma70 === undefined || (S.oma70 === true && !GP[S.gp])) && !!S.name && topLevel() >= 2 && !GRANDMA.pids.includes(S.pid) && !GRANDMA.like.includes(S.pid);
// gp: 'oma' | 'opa' = yes, with that mark; anything else = no
function setGp(gp) {
  S.oma70 = !!GP[gp];
  if (GP[gp]) S.gp = gp; else delete S.gp;
  save();
  if (typeof pushScore === 'function') pushScore();     // (the ranking of the others follows)
}
const setOma70 = yes => setGp(yes ? (GP[S.gp] ? S.gp : 'oma') : '');
function askOma() {
  if (!omaAskDue() || curScreen !== 'home' || !modalFree()) return;
  const again = S.oma70 === true;   // a yes from before the mark: which one, or not after all
  openModal(`<h2>${tx(again ? 'omaAgainTitle' : 'omaAskTitle')}</h2><p class="oma-q">${tx(again ? 'omaAgainText' : 'omaAskText')}</p>
    <button class="big-btn play" id="omaOma"><span class="bb-text"><b>${tx(again ? 'gpOmaShort' : 'omaYesOma')}</b></span></button>
    <button class="big-btn play" id="omaOpa"><span class="bb-text"><b>${tx(again ? 'gpOpaShort' : 'omaYesOpa')}</b></span></button>
    <button class="btn2" id="omaNo">${tx(again ? 'omaNotAfterAll' : 'omaNo')}</button>
    ${again ? '' : `<p class="small-note">${tx('omaAskNote')}</p>`}`, false);
  $('#omaNo').onclick = () => { closeModal(); setGp(''); };
  const yes = gp => { closeModal(); setGp(gp); if (!again && part('perfect')) omaTagShow(); };
  $('#omaOma').onclick = () => yes('oma');
  $('#omaOpa').onclick = () => yes('opa');
}
function omaTagShow() {
  openModal(`<div class="perfect-plaque"><div class="plaque-stars">${GP[S.gp] || '🌻'}</div><p class="oma-q">${tx('omaTagTitle')}</p>${perfectSticker('pf-hero')}
    <p>${tx('omaTagText')}</p>
    <button class="big-btn play" id="omaOk"><span class="bb-text"><b>${tx('omaTagOk')}</b></span></button></div>`, false);
  $('#omaOk').onclick = () => { closeModal(); if (curScreen === 'home') renderHome(); };
}
// this player's settings from the family dashboard (grandma mode); kept on the phone for offline starts
async function loadCfg() {
  if (!DB_URL) return;
  await Promise.all([loadLevelLock(), loadPlayerCfg()]);
}
async function loadPlayerCfg() {
  if (!S.pid) return;
  try {
    const get = async pid => playerCfg(Object.values(await dbGet(`plays/${cfgKey(pid)}`) || {}));
    // (a player who follows grandma's settings: her parts, but the solo switches of their own record, rules.js withOwnSolo)
    const c = cfgPid(S.pid) === S.pid ? await get(S.pid) : withOwnSolo(...await Promise.all([get(cfgPid(S.pid)), get(S.pid)]));
    if (JSON.stringify(c) === JSON.stringify(S.cfg || {})) return;
    S.cfg = c; save();
    if (typeof G !== 'undefined' && G && G.rp) replayMark('help', help());
    applyRedo(c);
    if (typeof curScreen !== 'undefined' && curScreen === 'home') renderHome();
  } catch (e) { }
}
const help = () => helpFor(S.pid, S.name, S.cfg || {});

/* ---------- the two routes (owner decision 2026-12-15) ----------
   ⛰️ Steile route: the levels everyone had until now (S.level, S.stars, S.lvlPts; saved boards 'L<n>').
   🌻 Zonnige route: the gentler levels made on the phone (Layouts track 'care': slower climb, few face-down
   tiles, never the alarm clock), with its own progress in S.sun = { level, stars, pts, careAt } and saved
   boards 'Z<n>'. Anyone can play both from the home screen; grandma mode (the part 'levels', switched on the
   family dashboard) only makes the sunny route the big Spelen button. PERFECT (all levels 3 stars) counts
   the steep route only; points of both routes count; the ranking shows the higher of the two levels. */
function sunState() {
  let z = S.sun;
  if (!z || typeof z !== 'object') z = S.sun = {};
  z.level = Math.max(1, Math.floor(Number(z.level) || 1));
  for (const k of ['stars', 'pts', 'careAt']) if (!z[k] || typeof z[k] !== 'object') z[k] = {};
  return z;
}
const sunLevel = () => sunState().level;
const topLevel = (s = S) => Math.max(Number(s.level) || 1, Number(s.sun?.level) || 1);
// the level shown in the ranking is a sunny one (🌻 next to it)
const sunOnTop = () => sunLevel() > (Number(S.level) || 1);
const sunStars = level => Math.min(3, Math.floor(Number(sunState().stars[level]) || 0));
const sunPts = () => sum(sunState().pts);
// grandma mode: the sunny route is her big Spelen button
const sunFirst = () => part('levels');
// the big Spelen button: the sunny route in grandma mode, and for anyone whose sunny level is past their steep one (owner 15 Dec)
const playSun = () => sunFirst() || sunLevel() > S.level;
// tries per sunny level, in the shape Layouts.careFit reads ({ 157: 3, ... })
function sunAtt() {
  const a = {};
  for (const [k, v] of Object.entries(S.att || {})) if (/^Z\d+$/.test(k)) a[k.slice(1)] = v;
  return a;
}
/* Once per phone: a grandma-mode player's levels were her own (care) levels all along, so they become her
   sunny route at the same level, with their stars, points, tries and saved board; her steep route starts at 1. */
function moveCareToSun() {
  if (S.sunV) return;
  S.sunV = 1;
  const was = Number(S.level) || 1;
  let c;
  try { c = JSON.parse(localStorage.getItem(CUR) || 'null'); } catch (e) { }
  // The old board or its saved difficulty also identifies the care route when settings are missing.
  const wasCare = sunFirst() || (c?.key === 'L' + was && c.tr === 'care') || S.careAt?.[was] != null;
  if (!wasCare || was <= 1 || (S.sun && S.sun.level > 1)) { sunState(); save(); return; }
  const z = sunState(), lv = k => Number(String(k).replace(/^L/, ''));
  z.level = was;
  for (const [k, v] of Object.entries(S.stars || {})) if (/^L?\d+$/.test(k)) { z.stars[lv(k)] = Math.max(z.stars[lv(k)] || 0, v); delete S.stars[k]; }
  for (const [k, v] of Object.entries(S.lvlPts || {})) if (/^\d+$/.test(k)) { z.pts[k] = v; delete S.lvlPts[k]; }
  for (const [k, v] of Object.entries(S.careAt || {})) z.careAt[k] = v;
  S.careAt = {};
  for (const o of [S.att, S.fails]) for (const k of Object.keys(o || {})) if (/^L\d+$/.test(k)) { o['Z' + k.slice(1)] = o[k]; delete o[k]; }
  delete S.momentumLevel;
  S.level = 1;
  try {
    if (c && /^L\d+$/.test(c.key) && c.tr === 'care') { c.key = 'Z' + c.key.slice(1); localStorage.setItem(CUR, JSON.stringify(c)); }
  } catch (e) { }
  save();
}
moveCareToSun();
/* A nudge for a grandma-mode player who does well on the sunny route: at sunny levels 50, 75, 100, ...
   (once each) she is asked if she dares the steep route, while that one is still far behind. */
const SUN_NUDGE = { from: 50, every: 25 };
function sunNudgeDue() {
  if (!sunFirst()) return 0;
  const done = sunLevel() - 1;
  if (done < SUN_NUDGE.from || (Number(S.level) || 1) * 2 > done) return 0;
  const m = SUN_NUDGE.from + Math.floor((done - SUN_NUDGE.from) / SUN_NUDGE.every) * SUN_NUDGE.every;
  return (S.sunNudge || 0) >= m ? 0 : m;
}
