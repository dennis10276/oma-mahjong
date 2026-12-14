#!/usr/bin/env node
'use strict';
// Minutes per board from a lab's findings file (lab_server.js writes <lab>-findings.json): the seconds of every
// try added up, with tries, wins, stars, verdict and note. Boards nobody opened are left out.
//   node source/tools/lab/lab_minutes.js <lab>-findings.json [idBase]
function labMinutes(findings, idBase = 0) {
  return Object.entries(findings.ratings || {})
    .map(([id, x]) => ({ id: +id, x }))
    .filter(({ id, x }) => id >= idBase && (x.tries || x.starts || x.verdict || x.note))
    .map(({ id, x }) => ({ level: id - idBase, minutes: Math.round((x.results || []).reduce((s, q) => s + (q.s || 0), 0) / 6) / 10,
      tries: x.tries || 0, wins: x.wins || 0, stars: x.stars || 0, verdict: x.verdict || null, note: x.note || '' }))
    .sort((a, b) => a.level - b.level);
}
module.exports = { labMinutes };
if (require.main === module) {
  const [file, base] = process.argv.slice(2);
  const rows = labMinutes(JSON.parse(require('fs').readFileSync(file, 'utf8')), +base || 0);
  for (const r of rows) console.log(`${r.level}\t${r.minutes} min\t${r.tries} tries\t${r.wins} wins\t${r.stars}*\t${r.verdict || ''}\t${r.note}`);
}
