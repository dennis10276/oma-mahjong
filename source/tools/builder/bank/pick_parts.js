'use strict';
// Which live level gives which part of a mix, by measured minutes (Dennis 2026-12-14: "really base on facts").
// trap_minutes.js tags every losing choice with what tempted the player; a part is taken from the level whose
// players lost the most minutes on that kind (mean of Dennis and Blind, missing = 0):
//   layout = wrong singles, visible pairs, tray matches, clock covers (they live in the layout and pictures)
//   ice    = wrong melting choices (thaw)            keys = key and clock choices (key spots and locks)
const KINDS = { layout: ['single', 'visible pair', 'tray match', 'clock cover'], ice: ['thaw'], keys: ['key', 'clock'] };

function partMinutes(row) {
  const c = row.cues || {}, out = {};
  for (const [part, kinds] of Object.entries(KINDS))
    out[part] = Math.round(kinds.reduce((s, k) => s + ((c[k] || {}).Dennis || 0) / 2 + ((c[k] || {}).Blind || 0) / 2, 0) * 100) / 100;
  return out;
}

// n trials; trial i takes the i-th best level for each part, never two parts from one level and never a level twice.
function pickParts(rows, n) {
  const live = rows.filter(r => r.design).map(r => ({ r, m: partMinutes(r) })), used = new Set(), out = [];
  for (let i = 0; i < n; i++) {
    const t = {};
    for (const part of Object.keys(KINDS)) {
      const best = live.filter(x => !used.has(x.r.lv) && x.m[part] > 0).sort((a, b) => b.m[part] - a.m[part])[0];
      if (!best) return out;
      used.add(best.r.lv);
      t[part] = { lv: best.r.lv, minutes: best.m[part], row: best.r };
    }
    out.push(t);
  }
  return out;
}

module.exports = { partMinutes, pickParts, KINDS };
