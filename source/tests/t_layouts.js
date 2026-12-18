/* The piles and the deals: every level can be cleared, and the easier retries really are easier. */
'use strict';
const path = require('path');
const Layouts = require(path.join(__dirname, '..', 'www', 'layouts.js'));
const solvable = spec => {
  const d = Layouts.makeDeal(spec);
  const nb = Layouts.neighbors(spec.tiles);
  const p = Layouts.solve(spec.tiles, nb, d.faces, new Uint8Array(spec.tiles.length).fill(1), [], 200000);
  return { ok: !!(p && p.length), kinds: new Set(d.faces).size, down: d.down.length, n: spec.tiles.length };
};

module.exports = [
  {
    name: 'levels: every level from 1 to 40 can be cleared',
    async run(t) {
      for (let L = 1; L <= 40; L++) {
        const r = solvable(Layouts.forLevel(L, 1.5));
        t.ok(r.ok, `level ${L} solvable`, r);
        t.ok(r.n % 2 === 0 && r.n >= (L <= 3 ? 20 : 50), `level ${L} has an even, big pile (1-3: small, from 2.02)`, r.n);
      }
      t.eq(Layouts.forLevel(1, 1.6).tiles.length, 24, 'level 1 starts with 24 tiles (2.02; t_d_levels.js)');
    },
  },
  {
    name: 'levels: tiles never sit exactly on one tile; every upper tile bridges 2 or 4 below',
    async run(t) {
      let up = 0, four = 0;
      const bad = [];
      const check = (label, tiles) => {
        for (const a of tiles) if (a.z > 0) {
          up++;
          const below = tiles.filter(b => b.z === a.z - 1 && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2);
          if (below.length < 2 || below.some(b => b.x === a.x && b.y === a.y)) bad.push({ label, tile: a, below: below.length });
          if (below.length === 4) four++;
        }
      };
      for (let L = 1; L <= 80; L++) for (const a of [1.2, 1.9]) check(`level ${L} @${a}`, Layouts.forLevel(L, a).tiles);
      for (const ymd of [20261007, 20261008, 20261225]) check(`daily ${ymd}`, Layouts.forDate(ymd, 1.5).tiles);
      t.eq(bad.slice(0, 3), [], 'no tile on a single tile');
      t.ok(four / up > 0.35, 'many tiles rest on 4 (the pyramid look)', { share: +(four / up).toFixed(2) });
    },
  },
  {
    name: 'levels: phone shapes and big tiles still give clearable piles',
    async run(t) {
      for (const a of [0.9, 1.2, 1.9]) for (const L of [3, 12, 25]) t.ok(solvable(Layouts.forLevel(L, a)).ok, `level ${L} at aspect ${a}`);
      for (const L of [5, 20]) t.ok(solvable(Layouts.forLevel(L, 1.5, 0.7)).ok, `level ${L} with big tiles`);
      for (const ymd of [20261007, 20261008, 20261225]) t.ok(solvable(Layouts.forDate(ymd, 1.5)).ok, `daily ${ymd}`);
    },
  },
  {
    name: 'levels: easier retries keep the pile but have more matching pictures',
    async run(t) {
      for (const L of [8, 12, 20, 30, 45]) {
        const base = Layouts.forLevel(L, 1.5);
        const [r0, r1, r2, r3] = [0, 1, 2, 3].map(ez => solvable(Layouts.ease(base, ez)));
        t.ok(r1.ok && r2.ok && r3.ok, `level ${L} gentle deals solvable`, { r1, r2, r3 });
        t.eq([r1.n, r2.n, r3.n], [r0.n, r0.n, r0.n], `level ${L} same pile size`);
        t.ok(r1.kinds <= r0.kinds && r2.kinds <= r1.kinds && r3.kinds < r0.kinds, `level ${L} fewer different pictures`, { normal: r0.kinds, ez1: r1.kinds, ez2: r2.kinds, ez3: r3.kinds });
        t.ok(r1.down <= r0.down && r2.down <= r0.down && r3.down === 0, `level ${L} fewer face-down tiles`, { normal: r0.down, ez1: r1.down, ez2: r2.down, ez3: r3.down });
      }
      const b = Layouts.forLevel(10, 1.5);
      t.ok(Layouts.ease(b, 0) === b, 'ease 0 changes nothing');
      // grandma's half steps lie neatly between the whole ones
      for (const L of [12, 28, 40]) {
        const base = Layouts.forLevel(L, 1.5);
        const st = [0, 0.5, 1, 1.5, 2, 2.5, 3].map(ez => { const sp = Layouts.ease(base, ez); return { ez, kinds: sp.kinds, down: sp.diff.down, target: sp.diff.target, ok: solvable(sp).ok }; });
        t.ok(st.every(x => x.ok), `level ${L}: every half step solvable`, st);
        t.ok(st.every((x, i) => !i || (x.kinds <= st[i - 1].kinds && x.down <= st[i - 1].down + 1e-9 && x.target >= st[i - 1].target - 1e-9)), `level ${L}: each step a bit easier`, st);
      }
    },
  },
  {
    name: 'levels: ice and locks are placed so every level 35-70 can still be cleared',
    async run(t) {
      let withIce = 0, withLock = 0;
      for (let L = 35; L <= 70; L++) {
        const spec = Layouts.forLevel(L, 1.5), d = Layouts.makeDeal(spec);
        const ob = Layouts.obstacles(spec.tiles, d.faces, { level: L, seed: spec.seed, avoid: new Set(d.down) });
        if (!ob) continue;
        const ice = Object.keys(ob.ice).length; withIce += ice > 0; withLock += ob.keys.length > 0;
        const nb = Layouts.neighbors(spec.tiles), all = new Uint8Array(spec.tiles.length).fill(1);
        const rules = { iceNb: Layouts.iceNeighbors(spec.tiles), ice: ob.ice, locks: ob.locks.length ? new Set(ob.locks) : null, keys: ob.keys };
        t.ok(Layouts.solve(spec.tiles, nb, d.faces, all, [], 120000, rules), `level ${L} solvable with ice/locks`, ob);
        if (ob.keys.length) t.ok(L >= 45 && d.faces[ob.keys[0]] === d.faces[ob.keys[1]], `level ${L}: keys are a pair, only from 45`);
        t.ok(!Object.keys(ob.ice).some(i => d.down.includes(+i)), `level ${L}: no ice on face-down tiles`);
      }
      t.ok(withIce >= 20 && withLock >= 12, 'most levels have them', { withIce, withLock });
      // on grandma's easier steps: less ice and fewer locks
      let n1 = 0, n2 = 0;
      for (let L = 45; L <= 60; L++) {
        const spec = Layouts.forLevel(L, 1.5), d = Layouts.makeDeal(spec);
        const cnt = ez => { const o = Layouts.obstacles(spec.tiles, d.faces, { level: L, seed: spec.seed, avoid: new Set(d.down), ez }); return o ? Object.keys(o.ice).length + o.locks.length : 0; };
        n1 += cnt(1); n2 += cnt(2.5);
      }
      t.ok(n2 < n1 * 0.75, 'easier steps: fewer obstacles', { normal: n1, easier: n2 });
    },
  },
  {
    name: 'levels: neighbouring levels are about equally hard (deal lands near its target)',
    async run(t) {
      for (const ez of [0, 1]) {
        const offs = [];
        for (let lv = 8; lv <= 50; lv += 2) {
          const spec = Layouts.ease(Layouts.forLevel(lv, 2.0), ez);
          // Measure the seeded deal's calibration independently of the phone's startup time limit.
          const d = Layouts.makeDeal(spec, 24, true);
          const w = Layouts.botWinRate(spec.tiles, Layouts.neighbors(spec.tiles), d.faces, 200, 4242);
          offs.push({ lv, w: +w.toFixed(2), target: spec.diff.target, off: Math.abs(w - spec.diff.target) });
        }
        const mean = offs.reduce((a, b) => a + b.off, 0) / offs.length, worst = offs.reduce((a, b) => b.off > a.off ? b : a);
        t.ok(mean < (ez ? 0.05 : 0.08), `ez${ez}: on average close to the target`, { mean: +mean.toFixed(3) });
        t.ok(worst.off < (ez ? 0.15 : 0.22), `ez${ez}: no level far off`, worst);
      }
    },
  },
  {
    name: 'grandma levels: easy first try, few face-down tiles (only on top, never a pair), same points',
    async run(t) {
      const bad = [], winRates = [];
      for (let lv = 1; lv <= 100; lv += 3) {
        const spec = Layouts.ease(Layouts.forLevel(lv, 1.5, 1, 'care'), 1);     // her standard: one step gentler
        const d = Layouts.makeDeal(spec), nb = Layouts.neighbors(spec.tiles);
        const want = Layouts.careDownN(lv);
        if (d.down.length > want) bad.push(`L${lv}: ${d.down.length} face-down (max ${want})`);
        if (d.down.some(i => nb.above[i].length)) bad.push(`L${lv}: a face-down tile under another tile`);
        if (new Set(d.down.map(i => d.faces[i])).size !== d.down.length) bad.push(`L${lv}: two face-down tiles with the same picture`);
        if (lv < 10 && d.down.length) bad.push(`L${lv}: face-down before level 10`);
        const w = Layouts.botWinRate(spec.tiles, nb, d.faces, 200, 3);
        winRates.push(w);
        if (w < 0.72) bad.push(`L${lv}: only ${Math.round(w * 100)}% first try`);
        const normal = Layouts.forLevel(lv, 1.5, 1);
        if (Math.abs(spec.ptsScale * spec.tiles.length - normal.tiles.length * (normal.ptsScale || 1)) > 6) bad.push(`L${lv}: points not like a normal level`);   // (levels 1-3 are scaled too: 2.02)
      }
      t.eq(bad, [], 'every sampled level');
      const avg = winRates.reduce((a, b) => a + b, 0) / winRates.length;
      t.ok(avg >= 0.85, 'about 9 in 10 first tries succeed', Math.round(avg * 100));
      // much gentler than the normal levels: her level 35 plays like a normal level ~13
      t.ok(Layouts.careEff(35) < 14, 'level 35 plays like a normal level 13');
    },
  },
  {
    name: 'sunny climb: 1-100 fixed, from 101 a climb of 100 places to the family values',
    async run(t) {
      const R = Layouts.CARE_CLIMB, at = (lv, cp) => Layouts.forLevel(lv, 1.6, 1, 'care', cp).diff, bad = [];
      t.eq([R.from, R.span], [101, 100], 'the climb starts at 101 and takes 100 places');
      for (let lv = 1; lv <= 100; lv++) {
        const s = Layouts.forLevel(lv, 1.6, 1, 'care'), s2 = Layouts.forLevel(lv, 1.6, 1, 'care', 77);
        if (s.careAt !== undefined || JSON.stringify(s.diff) !== JSON.stringify(s2.diff)) bad.push(`L${lv}: not fixed`);
        if (s.diff.downN === undefined) bad.push(`L${lv}: not the old care rule`);
      }
      t.eq(Layouts.careFit(100, {}), null, 'no place on the climb below 101');
      const d0 = at(101);
      t.ok(Math.abs(d0.down - 0.08) < 1e-9 && Math.abs(d0.target - 0.75) < 1e-9 && d0.downN === undefined, 'level 101: 8% face-down, 75% target', [d0.down, d0.target]);
      let prev = d0;
      for (let lv = 102; lv <= 201; lv++) {
        const d = at(lv), fam = Layouts.difficultyFor(Layouts.effLevel(lv));
        if (d.down < prev.down - 1e-9 || d.target > prev.target + 1e-9) bad.push(`L${lv}: not steadily harder`);
        if (d.down > fam.down + 1e-9 || d.target < fam.target - 1e-9) bad.push(`L${lv}: harder than the family`);
        if (d.down - prev.down > 0.005) bad.push(`L${lv}: too big a step`);
        prev = d;
      }
      for (const lv of [201, 300]) {
        const d = at(lv), fam = Layouts.difficultyFor(Layouts.effLevel(lv));
        if (Math.abs(d.down - fam.down) > 1e-9 || Math.abs(d.target - fam.target) > 1e-9) bad.push(`L${lv}: not the family's values`);
      }
      t.eq(bad, [], 'levels 1-300');
      t.ok(at(200, 0).down < at(200).down, 'a lower place on the climb gives fewer face-down tiles');
      t.eq(Layouts.forLevel(200, 1.6, 1, 'care', 5).tiles.length, Layouts.forLevel(200, 1.6, 1, 'care').tiles.length, 'same pile, only the deal changes');
    },
  },
  {
    name: 'sunny climb follows the player: 4+ tries back, 3 first tries in a row up, capped at the family',
    async run(t) {
      const R = Layouts.CARE_CLIMB, fit = Layouts.careFit, run = (from, list) => Object.fromEntries(list.map((v, i) => ['L' + (from + i), v]));
      t.eq(fit(101, { L101: 50 }), 0, 'the first climb level: the gentle start (its own tries do not count)');
      t.eq(fit(114, run(101, Array(13).fill(2))), 13, 'two tries a level: on plan');
      t.eq(fit(114, run(101, [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 6])), 13 - R.back, 'a level with 4+ tries: the next levels step back');
      t.eq(fit(105, run(101, [9, 9, 9, 9])), 0, 'never below the gentle start');
      t.eq(fit(107, run(101, [1, 1, 1, 2, 1, 1])), 6 + R.up, '3 first tries in a row: a small step up');
      t.eq(fit(144, run(101, Array(43).fill(1))), 43 + R.ahead, 'at most ' + R.ahead + ' levels ahead of plan');
      t.eq(fit(400, run(101, Array(299).fill(1))), R.span, 'never past the family level');
      t.eq(fit(104, { 101: 1, 102: 5, 103: 1 }), 1, 'also takes plain level numbers');
    },
  },
  {
    name: 'sunny climb, steep route ahead: no ceiling while winning, up to the end point',
    async run(t) {
      const R = Layouts.CARE_CLIMB, fit = Layouts.careFit, run = (from, list) => Object.fromEntries(list.map((v, i) => ['L' + (from + i), v]));
      const all1 = run(101, Array(299).fill(1));
      t.ok(fit(400, all1, { open: true }) > R.span + 100, 'past the family and on', fit(400, all1, { open: true }));
      t.ok(fit(144, run(101, Array(43).fill(1)), { open: true }) > 43 + R.ahead, 'no "20 ahead" limit');
      t.eq(fit(105, run(101, [9, 9, 9, 9]), { open: true }), 0, 'still never below the gentle start');
      t.eq(fit(114, run(101, [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 6]), { open: true }), 13 - R.back, 'still steps back after 4+ tries');
      const d = cp => Layouts.forLevel(250, 1.6, 1, 'care', cp).diff, fam = Layouts.difficultyFor(Layouts.effLevel(250));
      t.ok(d(150).down > fam.down + 0.1 && d(150).down < R.endDown - 0.1, 'place 150: between the family and the end point', d(150).down);
      t.ok(d(150).target < fam.target - 0.1 && d(150).target > R.endRate + 0.1, 'place 150: a tighter deal', d(150).target);
      t.eq([d(200).down, d(200).target, d(500).down, d(500).target].map(x => Math.round(x * 1000) / 1000), [R.endDown, R.endRate, R.endDown, R.endRate], 'from place 200: the end point (70% / 15%), no further');
      t.eq([R.endDown, R.endRate], [0.7, 0.15], 'the agreed end point');
    },
  },
  {
    name: 'sunny climb, steep route ahead: a head start of half the gap between the steep level and 101',
    async run(t) {
      const R = Layouts.CARE_CLIMB, fit = Layouts.careFit;
      t.eq(R.head, 0.5, 'half a place per steep level past 101');
      t.eq([150, 300, 500, 1000].map(steep => fit(101, {}, { open: true, steep })), [25, 100, 200, 200], 'steep 150, 300, 500, 1000: the start place (at most the end point)');
      t.eq(fit(101, {}, { steep: 300 }), 0, 'not ahead: no head start');
      t.eq(fit(111, {}, { open: true, steep: 300 }), 110, 'and climbs from there');
      t.eq(fit(105, { L101: 9, L102: 9, L103: 9, L104: 9 }, { open: true, steep: 300 }), 64, 'hard levels still step back from it');
      t.eq(fit(180, {}, { from: 175, at: 30, open: true, steep: 500 }), 35, 'once a place is stored the climb goes on from there');
      t.ok(Math.abs(Layouts.forLevel(101, 1.6, 1, 'care', fit(101, {}, { open: true, steep: 300 })).diff.down - 0.4) < 1e-9, 'steep 300: sunny 101 already at the family face-down share');
    },
  },
  {
    name: 'sunny climb: careDiff gives a level\'s face-down share and target without building its pile (dashboard)',
    async run(t) {
      const bad = [];
      for (const [lv, cp] of [[60, undefined], [101, 0], [140, 35], [200, 100], [250, 150], [300, 200], [300, 260]]) {
        const a = Layouts.careDiff(lv, cp), b = Layouts.forLevel(lv, 1.6, 1, 'care', cp).diff;
        if (lv >= 101 && (Math.abs(a.down - b.down) > 1e-9 || Math.abs(a.target - b.target) > 1e-9)) bad.push(`L${lv}/${cp}: differs from the dealt level`);
      }
      t.eq(bad, [], 'the same numbers the game deals with');
      t.eq(Layouts.careDiff(60).fixed, true, 'levels 1-100: fixed');
      t.eq([Layouts.careDiff(140, 35).fixed, Layouts.careDiff(140, 35).place], [false, 35], 'from 101: its place');
    },
  },
  {
    name: 'sunny climb continues from a stored place (grandma: no jump when the climb moved to 101)',
    async run(t) {
      const fit = Layouts.careFit;
      t.eq(fit(180, { L175: 2, L176: 2, L177: 2, L178: 2, L179: 2 }, { from: 175, at: 30 }), 35, 'on from her last stored place');
      t.eq(fit(180, { L175: 2, L176: 2, L177: 6, L178: 2, L179: 2 }, { from: 175, at: 30 }), 25, 'with a hard level in between: 10 back');
      t.eq(fit(176, {}, { from: 175, at: 30 }), 31, 'one level on');
      t.eq(fit(301, {}, { from: 300, at: 100 }), 100, 'not open: never past the family');
      t.eq(fit(176, {}, { from: 175, at: 100 }), 95, 'not open: at most 20 ahead of plan (176 - 101 + 20)');
      t.eq(fit(301, {}, { from: 300, at: 140, open: true }), 141, 'open: on past the family');
      t.eq(fit(301, {}, { from: 300, at: 140 }), 100, 'no longer ahead on steep: back under the ceiling');
    },
  },
  {
    name: 'grandma\'s own levels never have the alarm clock',
    async run(t) {
      const Hard = require(path.join(__dirname, '..', 'www', 'hard.js'));
      const bad = [];
      for (let lv = 70; lv <= 400; lv++) {
        if (Hard.applies(lv, 'care')) bad.push(`L${lv}: designed level (with clock) on her track`);
        const sp = Layouts.forLevel(lv, 1.6, 1, 'care');
        if (sp.made || sp.clock) bad.push(`L${lv}: clock`);
      }
      t.eq(bad, [], 'levels 70-400');
    },
  },
];
