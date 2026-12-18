/* How hard a sunny level was for a player (owner, 2026-12-18: "Make it clear for me on the dash on what difficulty a
   sunny level is played by a player"). Sunny levels 1-100 are fixed; from 101 each level has a place on the climb
   (start event `cp`, play/layouts.js CARE_CLIMB): 0 = gentle, 100 = the family's level, up to 200 = the hardest, which
   only a player whose steep route is ahead reaches (start event `sa`). Uses Layouts.careDiff from the game. */
'use strict';
const DashSun = (() => {
  const WORDS = [[33, '🟢', 'makkelijk'], [66, '🟡', 'gemiddeld'], [99, '🟠', 'pittig'], [100, '🔵', 'familie-niveau'], [199, '🔴', 'zwaarder dan familie'], [Infinity, '🔥', 'maximaal']];
  // (the dashboard can be published before the game: an older play/layouts.js has no CARE_CLIMB / careDiff)
  const L = () => typeof Layouts !== 'undefined' ? Layouts : {};
  const FROM = () => (L().CARE_CLIMB || {}).from || 101;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // the facts of one sunny level from its start events: place (cp), steep ahead (sa), most tries (at)
  function facts(ev, lv) {
    const starts = ev.filter(e => e.k === 'start' && e.z && e.lv === lv);
    const withCp = starts.filter(e => Number.isFinite(e.cp));
    const last = withCp[withCp.length - 1];
    return { cp: last ? last.cp : null, sa: !!(last && last.sa), tries: Math.max(0, ...starts.map(e => e.at || 1)) };
  }
  // { fixed, place, icon, word, down } for a level and its place
  function info(lv, cp) {
    if (lv < FROM()) return { fixed: true };
    if (!Number.isFinite(cp)) return { unknown: true };
    const [, icon, word] = WORDS.find(([max]) => cp <= max);
    return { place: cp, icon, word, down: L().careDiff ? Math.round(L().careDiff(lv, cp).down * 100) : null };
  }
  // the change since the previous sunny level, when it is not the plan's one step, with its reason
  function move(ev, lv, cp, sa) {
    if (!Number.isFinite(cp)) return '';
    if (lv === FROM()) return cp > 0 && sa ? 'voorsprong steile route' : '';
    const prev = facts(ev, lv - 1);
    if (!Number.isFinite(prev.cp)) return '';
    const d = cp - prev.cp;
    if (d === 1) return '';
    if (d < 1) return `▼${1 - d} (${prev.tries >= 4 ? 'na 4+ pogingen' : 'grens van de klim'})`;
    return `▲${d - 1} (3× achter elkaar in één keer)`;
  }
  // the line under a sunny level's name in Alle levels
  function line(ev, lv) {
    const f = facts(ev, lv), i = info(lv, f.cp);
    const txt = i.fixed ? 'vast · oma-niveau' : i.unknown ? 'moeilijkheid onbekend' : [`${i.icon} ${i.word}`, `${i.place}/100`, i.down != null && `${i.down}% omgedraaid`, move(ev, lv, f.cp, f.sa)].filter(Boolean).join(' · ');
    return `<div class="sun-diff" title="Plek op de klim: 0 = zacht begin, 100 = familie-niveau, 200 = het zwaarst">${esc(txt)}</div>`;
  }
  // the card "🌻 Zonnig nu": the latest sunny level and its difficulty (null when the player has no sunny levels)
  function now(ev) {
    const sun = ev.filter(e => e.k === 'start' && e.z && e.lv);
    if (!sun.length) return null;
    const lv = Math.max(...sun.map(e => e.lv)), f = facts(ev, lv), i = info(lv, f.cp);
    const note = i.fixed ? 'vast · oma-niveau' : i.unknown ? 'moeilijkheid onbekend' : `${i.icon} ${i.word} · ${i.place}/100${i.down != null ? ` · ${i.down}% omgedraaid` : ''}${f.sa ? ' · steile route voor (geen plafond)' : ''}`;
    return { val: 'Level ' + lv, note };
  }
  return { WORDS, facts, info, move, line, now };
})();
if (typeof module !== 'undefined') module.exports = DashSun;
