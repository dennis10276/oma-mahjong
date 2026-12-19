/* Times the database checks against its own clock are written with the database's clock, never the phone's.
   The rules take some times only when they are not in the future ("newData.val() <= now", no margin): a family's t,
   an invite's t, a report's t, a free week's start. A phone whose clock runs a few seconds ahead had every
   "Nieuwe familie" refused ("Dat lukte niet. Heb je internet?", the owner's phone, 19 Dec 2026): the family write
   carried Date.now(). Such a time must be { '.sv': 'timestamp' }. Nothing is sent anywhere: rules.json is read and the
   game's own write builders (www/js/features/circles/circles.js) and database calls are checked against it. */
'use strict';
const fs = require('fs'), path = require('path');
const C = require('../www/js/features/circles/circles.js');
const SV = { '.sv': 'timestamp' };

// every rule path whose .validate takes a time only when it is not in the future, without a margin ($x = any key)
function strictPaths() {
  const rules = JSON.parse(fs.readFileSync(path.join(__dirname, '../firebase/rules.json'), 'utf8')).rules;
  const out = [];
  (function walk(node, at) {
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'test') continue;   // the test app's copy of the same rules (firebase/rules_test.js)
      if (k === '.validate' && typeof v === 'string' && /newData\.val\(\) <= now(?!\s*[+-])/.test(v)) out.push(at);
      else if (!k.startsWith('.')) walk(v, [...at, k]);
    }
  })(rules, []);
  return out;
}
const matches = (pattern, leaf) => pattern.length === leaf.length && pattern.every((p, i) => p.startsWith('$') || p === leaf[i]);
// a PATCH body as its leaf values: [['circles','c1','t'], value], ...
function leaves(w) {
  const out = [];
  (function walk(v, at) {
    if (v && typeof v === 'object' && !('.sv' in v)) for (const [k, x] of Object.entries(v)) walk(x, [...at, ...k.split('/')]);
    else out.push([at, v]);
  })(w, []);
  return out;
}

module.exports = [
  {
    name: 'server time: a family, an invite and a join carry the database clock where the rules refuse a future time',
    async run(t) {
      const strict = strictPaths();
      t.ok(strict.some(p => p.join('/') === 'circles/$cid/t') && strict.some(p => p.join('/') === 'invites/$code/t'),
        'the rules still check a family\'s and an invite\'s t against the database clock', strict.map(p => p.join('/')));
      const score = { name: 'Dennis', avatar: '😎', points: 744510, level: 350, frame: 'rainbow', wk: '2026-12-14', wkPts: 156, wkV: 2,
        online: Date.now() + 5000, perfect: true, stars: 1047, daily: '', prevWk: '2026-12-07', prevWkPts: 60, dPts: '2026-12-19:0' };
      const from = { kind: 'extra', owner: 'ann', cap: 8, n: 2, members: { ann: { t: 1 }, den: { t: 2, via: 'ANNKADE2' } } };
      const writes = {
        'new family (extra)': C.createWrite({ cid: 'cgame', name: 'Game life', pid: 'den', score, kind: 'extra', code: 'GAMEKADE', from: 'cann' }),
        'new family (founder)': C.createWrite({ cid: 'cfree', name: 'Familie', pid: 'den', score, kind: 'founder', code: 'FREEKADE' }),
        'join by code': C.joinWrite({ cid: 'cann', c: from, pid: 'eve', score, code: 'ANNKADE2' }),
        'inviter bonus': C.bonusWrite({ from, fromCid: 'cann', pid: 'den', cid: 'cgame' }),
        'leave': C.leaveWrite({ cid: 'cann', c: from, pid: 'den' }),
        'card update': C.cardWrite(['cann', 'cgame'], 'den', score),
        'seat': C.seatWrite({ count: 14 }, 'den'),
        'free family': C.freeWrite('cgame', 'den'),
      };
      let checked = 0;
      for (const [what, w] of Object.entries(writes)) {
        for (const [leaf, v] of leaves(w)) {
          if (!strict.some(p => matches(p, leaf))) continue;
          checked++;
          t.eq(JSON.stringify(v), JSON.stringify(SV), `${what}: ${leaf.join('/')} is the database clock, not the phone's`);
        }
      }
      t.ok(checked >= 4, 'the family\'s t and the invite\'s t were among the checked times', checked);
      // the join time on a card and in my list of families: the database clock as well (one clock for all of a family)
      const made = writes['new family (extra)'];
      t.eq(JSON.stringify(made['circles/cgame/members/den'].t), JSON.stringify(SV), 'my join time in the new family');
      t.eq(JSON.stringify(made['myCircles/den/cgame']), JSON.stringify(SV), 'the new family in my list');
      t.eq(JSON.stringify(writes['join by code']['circles/cann/members/eve'].t), JSON.stringify(SV), 'a join by code');
    },
  },
  {
    name: 'server time: the game\'s own database calls never send the phone clock to a path that refuses a future time',
    async run(t) {
      // the first part of each such path (circles, invites, reports): every dbSend/patch line naming it with a "t:" uses .sv
      const heads = [...new Set(strictPaths().map(p => p[0]))];
      const dir = path.join(__dirname, '../www/js'), bad = [];
      let seen = 0;
      (function walk(d) {
        for (const f of fs.readdirSync(d)) {
          const p = path.join(d, f);
          if (fs.statSync(p).isDirectory()) { walk(p); continue; }
          if (!f.endsWith('.js')) continue;
          fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
            if (!/dbSend\(/.test(line) || !heads.some(h => new RegExp(`['\`]${h}[/'\`]`).test(line))) return;
            seen++;
            if (/\bt: (?!\{ '\.sv')/.test(line) || /trial\/start/.test(line) && !/'\.sv'/.test(line)) bad.push(`${path.relative(dir, p)}:${i + 1}: ${line.trim().slice(0, 140)}`);
          });
        }
      })(dir);
      t.ok(seen >= 3, 'found the invite, report and free-week calls', seen);
      t.eq(bad, [], 'no phone clock on these calls');
    },
  },
];
