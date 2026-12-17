#!/usr/bin/env node
'use strict';
// Fill a range of new levels from the live traps ranked by minutes on the trap (trap_minutes.js).
// Drafts only: nothing here touches the game's level table.
// node range.js --from 350 --to 374 --minutes trap-minutes.json --out DIR [--wall 60000] [--harden]
const fs = require('node:fs'), path = require('node:path');

const USES = 2, APART = 40, TOP = 10, RECENT = 8;
const spareFor = level => (level - 350) % 3 === 0 ? 1 : 0;
const PERMANENT = new Set(['clockOver25', 'sourceClockUnproven']);
const LEGACY_JOKER_DRAFTS = new Map([
  [399, { jokerDraft: 1001, jokerTiles: 77 }],
  [450, { jokerDraft: 1002, jokerTiles: 85 }],
  [500, { jokerDraft: 1003, jokerTiles: 77 }],
  [549, { jokerDraft: 1004, jokerTiles: 77 }],
]);

const JOKER_DRAFTS = new Map([
  [350, { jokerDraft: 1005, jokerTiles: 96 }],
  [375, LEGACY_JOKER_DRAFTS.get(399)],
  [400, { jokerDraft: 1006, jokerTiles: 96 }],
  [425, { jokerDraft: 1007, jokerTiles: 77 }],
  [450, LEGACY_JOKER_DRAFTS.get(450)],
  [475, LEGACY_JOKER_DRAFTS.get(549)],
  [500, LEGACY_JOKER_DRAFTS.get(500)],
]);

function reservationAt(level, drafts) {
  const draft = drafts.get(level);
  if (!draft) return null;
  return { level, jokerRequired: true, ...draft, tenth: level % 10 === 0, spare: spareFor(level),
    shortage: 'qualified Joker draft pending' };
}
const jokerReservation = level => reservationAt(level, JOKER_DRAFTS);
const legacyJokerReservation = level => reservationAt(level, LEGACY_JOKER_DRAFTS);

function fill({ from, to, ranked, remix, harden, wallMs }) {
  const usable = ranked.filter(r => r.score !== null && r.design?.clock).sort((a, b) => b.score - a.score);
  const top = new Set(usable.slice(0, TOP).map(r => r.lv)), used = new Map(), dead = new Set(), rows = [];
  for (let level = from; level <= to; level++) {
    const reserved = jokerReservation(level);
    if (reserved) { rows.push(reserved); continue; }
    const spare = spareFor(level), tenth = level % 10 === 0, prev = rows.at(-1);
    const avoid = rows.slice(-RECENT).map(r => r.outline).filter(Boolean);
    let row = null;
    for (const s of usable) {
      const uses = used.get(s.lv) || [];
      if (dead.has(s.lv) || s.design.faces?.includes(101) || (s.design.tiles.length === 96) !== tenth || uses.length >= USES) continue;
      if (uses.length && level - uses.at(-1) < APART) continue;
      if (top.has(s.lv) && prev?.top10) continue;
      const r = remix({ level: s.lv, design: s.design, fatal: (s.fatal || []).filter(f => f.before) },
        { seed: uses.length + 1, spare, avoid, wallMs });
      if (!r.design) { if (PERMANENT.has(r.fail)) dead.add(s.lv); continue; }
      // Dennis 2026-12-14: plain copies were too easy. With a hardener every draft must come out harder.
      const h = harden ? harden(r.design, { fatal: (s.fatal || []).filter(f => f.before), spare }) : null;
      if (harden && !h.design) continue;
      used.set(s.lv, [...uses, level]);
      row = { level, spare, source: s.lv, score: s.score, flag: s.flag || null, top10: top.has(s.lv),
        tiles: r.design.tiles.length, clock: h ? h.clock : r.clock, outline: r.outline, restacked: r.restacked,
        ...(h ? { hardened: h.added, sourceClock: r.clock.min } : {}), design: h ? h.design : r.design };
      break;
    }
    rows.push(row || { level, spare, shortage: tenth ? 'no 96-tile trap left' : 'no trap left' });
  }
  return rows;
}

module.exports = { fill, spareFor, jokerReservation, legacyJokerReservation };

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
  const from = +arg('--from'), to = +arg('--to'), out = arg('--out'), minutes = arg('--minutes');
  if (!from || !to || !out || !minutes) { console.error('Usage: range.js --from N --to M --minutes ranked.json --out DIR'); process.exit(64); }
  const { remix } = require('./remix.js');
  const rows = fill({ from, to, ranked: JSON.parse(fs.readFileSync(minutes, 'utf8')), remix, wallMs: +arg('--wall', 60000),
    harden: process.argv.includes('--harden') ? require('./harden.js').harden : null });
  fs.mkdirSync(out, { recursive: true });
  for (const r of rows) if (r.design) fs.writeFileSync(path.join(out, `level-${r.level}.json`), JSON.stringify(r));
  const report = rows.map(({ design, outline, ...r }) => r);
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ levels: rows.length, built: rows.filter(r => r.design).length, shortages: rows.filter(r => r.shortage).length }));
}
