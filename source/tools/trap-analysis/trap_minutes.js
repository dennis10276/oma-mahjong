#!/usr/bin/env node
// Rank live traps by the minutes players spent on them before clearing them (replay.js measurements).
// Score = geometric mean of the players' minutes, so a trap ranks high only when it holds every player up.
// node trap_minutes.js <archiveDir> <from> <to> <name=pid>... --out ranked.json [--md report.md]
'use strict';
const fs = require('node:fs');

const MINUTE = 60000;
const round = x => Math.round(x * 100) / 100;

function cueOf(design, loss) {
  if (!loss.before) return null;
  try { return require('../builder/bank/trap_calibration.js').cueForLoss(design, loss); } catch { return 'unknown'; }
}

function rank({ players }) {
  const names = Object.keys(players), levels = new Map();
  for (const name of names) for (const r of players[name]) {
    if (!levels.has(r.lv)) levels.set(r.lv, {});
    levels.get(r.lv)[name] = r;
  }
  const out = [];
  for (const [lv, byName] of levels) {
    const rows = names.map(n => byName[n]).filter(Boolean);
    const designs = new Set(rows.filter(r => r.design).map(r => JSON.stringify(r.design)));
    const minutes = Object.fromEntries(names.map(n => [n, byName[n]?.status === 'cleared' ? byName[n].minutes : null]));
    const cleared = Object.values(minutes).filter(m => m !== null);
    let score = cleared.length ? Math.exp(cleared.reduce((s, m) => s + Math.log(Math.max(m, 1e-9)), 0) / cleared.length) : null;
    if (score !== null && cleared.every(m => m === 0)) score = 0;
    let flag = cleared.length && cleared.length < names.length ? 'one player' : null;
    if (designs.size > 1) { score = null; flag = 'boards differ'; }
    const fatal = new Map(), decisions = new Map(), cues = {};
    for (const n of names) for (const l of byName[n]?.losses || []) {
      const key = l.tiles.slice().sort((a, b) => a - b).join(',');
      if (!fatal.has(key)) fatal.set(key, { tiles: key.split(',').map(Number), minutes: {} });
      const entry = fatal.get(key), f = entry.minutes;
      // The position the choice was made from lets a remix check that the same choice still loses.
      if (l.before && !entry.before) entry.before = l.before;
      f[n] = round((f[n] || 0) + l.ms / MINUTE);
      if (designs.size===1 && l.before && byName[n].design && byName[n].status==='cleared') {
        const {alive,tray,moves,clockTaken}=l.before;
        const id=JSON.stringify([key,alive,tray,moves,clockTaken]);
        if (!decisions.has(id)) decisions.set(id,{tiles:entry.tiles,before:l.before,ms:{},removals:{},measuredMs:{}});
        const measure = decisions.get(id);
        const times=measure.ms;
        times[n]=(times[n] || 0)+l.ms;
        if (Number.isInteger(l.removals) && l.removals > 0) {
          measure.removals[n] = (measure.removals[n] ?? 0) + l.removals;
          measure.measuredMs[n] = (measure.measuredMs[n] ?? 0) + l.ms;
        }
      }
      const cue = cueOf(byName[n].design, l);
      if (cue) { cues[cue] ??= {}; cues[cue][n] = round((cues[cue][n] || 0) + l.ms / MINUTE); }
    }
    out.push({ lv, score: score === null ? null : round(score), flag, minutes, cues, fatal: designs.size>1 ? [] : [...fatal.values()],
      decisions:[...decisions.values()].map(({tiles,before,ms,removals,measuredMs})=>({tiles,before,removals,
        measuredMs,
        minutesPerMove: Object.fromEntries(Object.entries(removals).map(([name,value])=>[name,
          +(measuredMs[name] / MINUTE / value).toFixed(4)])),
        minutes:Object.fromEntries(Object.entries(ms).map(([name,value])=>[name,round(value/MINUTE)]))})),
      design: rows.find(r => r.design)?.design || null });
  }
  return out.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.lv - b.lv);
}

function markdown(ranked, names) {
  const fmt = m => m === null || m === undefined ? '–' : m.toFixed(1);
  const lines = ['| # | level | ' + names.join(' | ') + ' | score | biggest losing choice | note |', '|' + '---|'.repeat(names.length + 5)];
  ranked.forEach((r, i) => {
    const top = Object.entries(r.cues).map(([c, m]) => [c, Object.values(m).reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1])[0];
    lines.push(`| ${i + 1} | ${r.lv} | ${names.map(n => fmt(r.minutes[n])).join(' | ')} | ${fmt(r.score)} | ${top ? top[0] + ' ' + top[1].toFixed(1) : ''} | ${r.flag || ''} |`);
  });
  return lines.join('\n') + '\n';
}

module.exports = { rank, markdown };

if (require.main === module) {
  const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; };
  const out = opt('--out'), md = opt('--md');
  const [archive, from, to, ...pairs] = args;
  if (!archive || !/^\d+$/.test(from) || !/^\d+$/.test(to) || !pairs.length || !out) {
    console.error('Usage: trap_minutes.js <archiveDir> <from> <to> <name=pid>... --out ranked.json [--md report.md]');
    process.exit(64);
  }
  const { loadReplays } = require('../replay_store.js'), { analyze } = require('./replay.js');
  const players = {};
  for (const p of pairs) { const [name, pid] = p.split('='); players[name] = analyze(loadReplays(archive + ':' + pid), +from, +to); }
  const ranked = rank({ players });
  fs.writeFileSync(out, JSON.stringify(ranked));
  if (md) fs.writeFileSync(md, markdown(ranked, Object.keys(players)));
  console.log(JSON.stringify({ levels: ranked.length, scored: ranked.filter(r => r.score !== null).length }));
}
