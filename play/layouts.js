/* Symmetric pile layouts + deals that are always solvable with the 4-slot tray.
   Coordinates are in half-tile units: a tile at (x,y,z) covers x..x+2, y..y+2 on layer z. */
const Layouts = (() => {
  const SLOTS = 4;                                   // the tray: a 4th tile without a partner ends the level
  // new mechanics: ice from level 35 (thick ice from 42), lock & key from 45
  const MECH = { ice: 35, thickIce: 42, lock: 45 };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  function shuffleArr(r, a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const overlaps = (a, b) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;

  // ---------- base shapes ----------
  /* Every shape is mirror-symmetric left/right, like the boards in Vita Mahjong.
     u = -1..1 across, v = -1 (top) .. 1 (bottom); c may be fractional (brick rows). */
  const UV = (c, r, W, H) => [(c - (W - 1) / 2) / (W / 2), (r - (H - 1) / 2) / (H / 2)];
  const SHAPES = {
    block:     () => true,
    diamond:   (u, v) => Math.abs(u) + Math.abs(v) <= 1.05,
    oval:      (u, v) => u * u + v * v <= 1.1,
    octagon:   (u, v) => Math.abs(u) + Math.abs(v) <= 1.42,
    cross:     (u, v) => Math.abs(u) <= 0.38 || Math.abs(v) <= 0.3,
    hourglass: (u, v) => Math.abs(u) <= Math.abs(v) + 0.3,
    bowtie:    (u, v) => Math.abs(v) <= Math.abs(u) * 0.9 + 0.32,
    heart:     (u, v) => { const x = u * 1.25, y = -v * 1.25 + 0.2, q = x * x + y * y - 1; return q * q * q - x * x * y * y * y <= 0.02; },
    pyramid:   (u, v) => Math.abs(u) <= (v + 1) / 2 + 0.2,
    tree:      (u, v) => v < 0.45 ? Math.abs(u) <= (v + 1.1) / 1.55 : Math.abs(u) <= 0.26,
    house:     (u, v) => v >= -0.25 ? Math.abs(u) <= 0.85 : Math.abs(u) <= (v + 1) / 0.75 * 0.95 + 0.05,
    arch:      (u, v) => !(Math.abs(u) < 0.36 && v > 0.15),
    frame:     (u, v) => !(Math.abs(u) < 0.42 && Math.abs(v) < 0.42),
    letterH:   (u, v) => Math.abs(u) >= 0.4 || Math.abs(v) <= 0.26,
    crown:     (u, v) => v > -0.35 || Math.abs(u) > 0.7 || Math.abs(u) < 0.14,
    butterfly: (u, v) => { const a = Math.abs(u); return a <= 0.18 || ((a - 0.15) ** 2 / 0.75 + (Math.abs(v + 0.15) - 0.05) ** 2 / 0.95 <= 0.85 && Math.abs(v) <= 0.95); },
    vase:      (u, v) => Math.abs(u) <= (v < -0.5 ? 0.5 : v < 0 ? 0.35 + Math.abs(v + 0.5) * 0.5 : 0.95 - v * 0.35),
  };
  // early levels get calm, simple shapes; the fancy ones come later
  const EASY = ['block', 'oval', 'diamond', 'octagon', 'cross', 'pyramid'];
  const NAMES = Object.keys(SHAPES);

  function shapeCells(name, W, H, brick) {
    const f = SHAPES[name], cells = [];
    for (let r = 0; r < H; r++) {
      const odd = brick && r % 2 === 1;
      for (let c = 0; c < (odd ? W - 1 : W); c++) {
        const [u, v] = UV(odd ? c + 0.5 : c, r, W, H);
        if (f(u, v)) cells.push({ x: c * 2 + (odd ? 1 : 0), y: r * 2 });
      }
    }
    return cells;
  }
  let BASES = null;
  function bases() {
    if (BASES) return BASES;
    BASES = [];
    for (const name of NAMES)
      for (const brick of [false, true])
        for (let W = 3; W <= 11; W++)
          for (let H = 3; H <= 11; H++) {
            const cells = shapeCells(name, W, H, brick);
            if (cells.length < 4) continue;
            const xs = cells.map(t => t.x), ys = cells.map(t => t.y);
            // real occupied size in tiles (some shapes leave empty rows or columns)
            const w = (Math.max(...xs) - Math.min(...xs)) / 2 + 1, h = (Math.max(...ys) - Math.min(...ys)) / 2 + 1;
            // skip shapes that fall apart into a thin mess at this size
            const rowsUsed = new Set(ys).size;
            if (rowsUsed < Math.min(H, 3)) continue;
            BASES.push({ name, W, H, brick, n: cells.length, w, h });
          }
    return BASES;
  }

  /* Neat, symmetric piles: a base shape, then each higher layer bridges the tiles below it:
     preferably shifted half a tile both ways, so a tile rests on 4 tiles (the stepped "pyramid"
     look, like Vita Mahjong), otherwise half a tile sideways or down so it rests on 2. A tile never
     sits exactly on top of a single tile: taking one off always uncovers part of several.
     Layers shrink towards one hill in the middle, or two mirrored hills.
     aspect = height / width of the free screen area: the pile takes the same shape. */
  // o (the harder levels, hard.js): { baseFrac, keep: [min, max] share of a layer that carries on
  // upwards, noBrick: only straight rows (long rows: only their ends are free) }
  function buildPiles(seed, target, maxLayers, aspect = 1.55, level = 99, o = {}) {
    const layers = Math.max(1, maxLayers);
    const baseFrac = o.baseFrac || (layers === 1 ? 1 : layers === 2 ? 0.6 : layers === 3 ? 0.47 : layers === 4 ? 0.4 : 0.36);
    // upper layers can run out of room on some shapes: then try again with a bigger base, or another
    // shape. A pile that is right in size but too flat (fewer layers than planned) is too easy.
    let bt = Math.round(target * baseFrac), best = null;
    const flat = res => Math.max(0, Math.min(layers, 4) - 1 - Math.max(...res.tiles.map(t => t.z)));
    const score = res => Math.abs(res.tiles.length - target) + 4 * flat(res);
    for (let k = 0; k < 10; k++) {
      const res = buildOnce(rng(seed + k * 101), target, layers, aspect, level, bt, o);
      const n = res.tiles.length;
      if (!best || score(res) < score(best)) best = res;
      if (score(best) <= 2) break;
      if (Math.abs(n - target) > 2) bt = Math.max(4, Math.round(bt + (target - n) * (n < target ? 0.7 : 0.5)));
    }
    return best;
  }
  function buildOnce(r, target, layers, aspect, level, baseTarget, o = {}) {
    const want = aspect / 1.24; // rows per column that fill the area exactly
    const pool0 = (level < 8 ? bases().filter(b => EASY.includes(b.name)) : bases()).filter(b => (!o.noBrick || !b.brick) && (!o.shapes || o.shapes.includes(b.name)));
    // o.maxW / o.maxH: the largest base in tiles (higher layers never stick out past the base); the sunny route's size rule
    const capped = pool0.filter(b => (!o.maxW || b.w <= o.maxW) && (!o.maxH || b.h <= o.maxH));
    const pool = capped.length ? capped : pool0;
    // a base close to the wanted size and roughly the screen's shape; among the good ones a random
    // pick, so the piles look different every level
    const scored = pool.map(b => ({ b, sc: Math.abs(b.n - baseTarget) / 2 + 6 * Math.abs(Math.log((b.h + 0.25) / (b.w + 0.35) / want)) }));
    const bestSc = Math.min(...scored.map(x => x.sc));
    const cands = scored.filter(x => x.sc <= bestSc + 1.2).map(x => x.b);
    const names = [...new Set(cands.map(c => c.name))];
    const nm = pick(r, names);
    const b = pick(r, cands.filter(c => c.name === nm));
    const tiles = shapeCells(b.name, b.W, b.H, b.brick).map(t => ({ ...t, z: 0 }));

    const S = Math.min(...tiles.map(t => t.x)) + Math.max(...tiles.map(t => t.x)); // mirror: x -> S - x
    const key = (x, y) => x + ',' + y;
    const cx = S / 2, cy = tiles.reduce((a, t) => a + t.y, 0) / tiles.length;
    // the top of the pile: one hill in the middle, or two mirrored hills (now and then)
    const spanX = (Math.max(...tiles.map(t => t.x)) - Math.min(...tiles.map(t => t.x))) / 2;
    const twin = layers >= 3 && spanX >= 4 && r() < 0.3;
    const hy = cy + Math.round((r() - 0.5) * 2) * 1;
    const hd = twin ? Math.max(2, Math.round(spanX * 0.55)) : 0;
    const dist = p => {
      const dx = Math.abs(p.x - cx), d = twin ? Math.abs(dx - hd) : dx;
      return Math.hypot(d * 1.0, (p.y - hy) * 0.9);
    };

    let remaining = target - tiles.length;
    let prev = tiles.slice();
    // the planned number of layers; if the top ran out of room, one extra small layer
    const zMax = layers + (layers >= 3 ? 1 : 0);
    for (let z = 1; z < zMax && remaining > 0; z++) {
      const prevSet = new Set(prev.map(t => key(t.x, t.y)));
      const has = (x, y) => prevSet.has(key(x, y));
      const OPS = {
        shiftX: () => prev.filter(t => has(t.x + 2, t.y)).map(t => ({ x: t.x + 1, y: t.y })),
        shiftY: () => prev.filter(t => has(t.x, t.y + 2)).map(t => ({ x: t.x, y: t.y + 1 })),
        shiftXY: () => prev.filter(t => has(t.x + 2, t.y) && has(t.x, t.y + 2) && has(t.x + 2, t.y + 2)).map(t => ({ x: t.x + 1, y: t.y + 1 })),
        stack: () => prev.map(t => ({ x: t.x, y: t.y })),      // (harder levels: right on top, towers)
      };
      const nWant = z >= layers - 1 ? remaining : Math.min(remaining, Math.max(2, Math.round(prev.length * (o.keep ? o.keep[0] + r() * (o.keep[1] - o.keep[0]) : 0.52 + r() * 0.2))));
      // resting on 4 tiles first; when that layer has no room, a bridge over 2 (sideways or down)
      const order = o.stack && r() < o.stack ? ['stack'] : ['shiftXY', ...shuffleArr(r, ['shiftX', 'shiftY'])];
      let cand = null;
      for (const o of order) { const c = OPS[o](); if (c.length >= Math.min(nWant, 2)) { cand = c; break; } }
      if (!cand || !cand.length) break;
      // group mirror twins so the layer stays symmetric, then fill from the hilltop outwards
      const seen = new Set(), groups = [];
      const cset = new Map(cand.map(p => [key(p.x, p.y), p]));
      for (const p of cand) {
        const k = key(p.x, p.y); if (seen.has(k)) continue;
        const mk = key(S - p.x, p.y);
        const g = [p]; seen.add(k);
        if (mk !== k && cset.has(mk)) { g.push(cset.get(mk)); seen.add(mk); }
        else if (mk !== k) continue; // no mirror partner: leave it out
        groups.push({ g, d: dist(p) + r() * 0.35 });
      }
      groups.sort((a, c) => a.d - c.d);
      const placed = [];
      for (const { g } of groups) {
        if (placed.length >= nWant) break;
        if (placed.length + g.length > nWant && placed.length >= nWant - 1 && nWant > 1) continue;
        if (g.some(p => placed.some(q => overlaps(p, q)))) continue;
        g.forEach(p => placed.push({ x: p.x, y: p.y, z }));
      }
      if (!placed.length) break;
      placed.forEach(t => tiles.push(t));
      remaining -= placed.length;
      prev = placed;
    }
    // normalise so coordinates start at 0
    const ox = Math.min(...tiles.map(t => t.x)), oy = Math.min(...tiles.map(t => t.y));
    tiles.forEach(t => { t.x -= ox; t.y -= oy; });
    const S2 = S - 2 * ox;
    if (tiles.length % 2) {
      // an odd count always has a tile on the middle line: take the highest uncovered one off
      const nb = neighbors(tiles);
      const mids = tiles.map((t, i) => i).filter(i => tiles[i].x * 2 === S2 && nb.above[i].length === 0);
      const pool2 = mids.length ? mids : tiles.map((t, i) => i).filter(i => nb.above[i].length === 0);
      const maxZ = Math.max(...pool2.map(i => tiles[i].z));
      tiles.splice(pick(r, pool2.filter(i => tiles[i].z === maxZ)), 1);
    }
    return { tiles, shape: b.name };
  }

  // ---------- difficulty ramp ----------
  /* Like Vita Mahjong: even level 1 is a big, full board, it is just easy to match
     (few different pictures, so almost every free tile has a free twin). */
  /* 2.02 (owner approved the 2.02 package, 2026-12-17): the first win must come within about two minutes, so levels 1-3
     are small piles (FIRST_TARGETS; they were 56, 58, 60). Points stay what they were (oldTarget, ptsScale); level 4 and
     up are exactly as before. The only exception to "levels 1-91 stay fixed" (AGENTS.md). */
  const FIRST_TARGETS = Object.freeze({ 1: 24, 2: 36, 3: 48 });
  function targetFor(level) {
    return FIRST_TARGETS[level] || oldTarget(level);
  }
  // the size rule before 2.02 (and still from level 4 on)
  function oldTarget(level) {
    if (level <= 10) return 56 + Math.round((level - 1) * 2 / 2) * 2;     // 56 .. 74
    if (level <= 26) return 74 + Math.round((level - 10) / 2) * 2;        // .. 90
    if (level % 10 === 0) return 96;                                      // a big "party" board every 10 levels
    const r = rng(level * 31 + 7);
    return 72 + Math.floor(r() * 12) * 2;                                 // 72 .. 94
  }
  function layersFor(level) { return level < 2 ? 2 : level < 14 ? 3 : level < 25 ? 4 : 5; }
  /* cap  = how many slots the intended solution needs at its tightest moment
     open = how eagerly the deal "parks" tiles whose partner is still buried */
  function difficultyFor(level) {
    const t = Math.min(1, Math.max(0, (level - 3) / 17));   // 0 up to level 3, 1 from level 20
    return {
      cap: level < 4 ? 2 : 3,   // never needs more than 3 waiting tiles (the 4th slot ends the level)
      open: 0.15 + 0.75 * t,
      // share of pictures that appear only twice instead of four times (rarer = harder)
      rare: Math.min(0.9, Math.max(0, (level - 4) / 16)),
      // share of tiles lying face down
      down: level < 5 ? 0 : Math.min(0.4, 0.08 + (level - 5) * 0.013),
      // how often a sensible player should clear the board first try
      target: level <= 3 ? 1 : level <= 6 ? 0.95 : level < 10 ? 0.85 : level < 20 ? 0.75 - (level - 10) * 0.015 : Math.max(0.42, 0.6 - (level - 20) * 0.01),
    };
  }
  function kindsFor(pairs, level, diff) {
    // first levels: every picture 6 times (level 1-3) or 4 times (level 4-6): lots of easy matches
    if (level <= 3) return Math.max(4, Math.round(pairs / 3));
    if (level <= 6) return Math.max(4, Math.ceil(pairs / 2));
    // pairs = 2*k4 + k2 ; kinds = k4 + k2 ; k2 share grows with level
    const k = Math.round(pairs / 2 + pairs / 2 * diff.rare);
    return Math.max(3, Math.min(36, k));
  }

  /* Gentler curve: after level 6 the difficulty climbs at half speed
     (level 26 now plays like the old level 16). */
  const effLevel = level => level <= 6 ? level : 6 + (level - 6) / 2;
  function forLevel(level, aspect, scale = 1, track = '', careAt) {
    if (track === 'care') return forCare(level, aspect, scale, careAt);
    const e = effLevel(level);
    let target = targetFor(Math.round(e));
    if (e > 26) target = targetFor(level);           // keep variety in the endless levels
    target = Math.max(8, Math.round(target * scale));
    target -= target % 2;
    const res = buildPiles(level * 7919 + 13, target, layersFor(e), aspect, level);
    const diff = difficultyFor(e);
    // a small first level (FIRST_TARGETS) gives the points of the pile it had before 2.02
    const first = FIRST_TARGETS[level] ? { ptsScale: oldSize(level, scale) / res.tiles.length } : {};
    return { ...res, kinds: kindsFor(res.tiles.length / 2, e, diff), seed: level * 104729 + 1, diff, ...first };
  }
  /* ---------- grandma mode has its own levels (track 'care') ----------
     The difficulty climbs at a quarter of the normal speed (her level 35 plays like a normal level
     13, level 100 like 30), piles of 64-80 tiles (a party pile of 96 every 10 levels) in their own
     shapes, deals that a sensible player clears first time ~88% of the time, and only a few
     face-down tiles: none before level 10, then 2, one more every 15 levels, at most 6; only tiles
     with nothing on top, and never two of the same picture (its twin is always face up).
     Ice and locks come at the same level numbers as for everyone (they are not that hard).
     Points stay the same as a normal level (ptsScale makes up for the smaller pile). */
  const careEff = level => level <= 6 ? level : 6 + (level - 6) / 4;
  const careDownN = level => level < 10 ? 0 : Math.min(6, 2 + Math.floor((level - 10) / 15));
  const careRate = level => level <= 50 ? 0.88 : Math.max(0.75, 0.88 - (level - 50) * 0.0026);
  /* The climb (owner, 2026-12-18: "We want to fix 1-100 and then let the climb adapt like it does now. If the player has
     a higher level on steep route then current sunny then I want it to be made harder and harder without limit if they
     keep winning"; design source/analysis/sun-climb-2026-12-18.md). Levels 1-100 stay as they were. From 101 every level
     has a place on a climb: 0 = 8% face-down (family rule: any tile) and a 75% first-try target, `span` = the family's
     values. One place per level by plan; a level that took 4+ tries puts the next ones `back` places lower, 3 first-try
     wins in a row `up` higher; at most `ahead` ahead of plan and never past the family. When the player's steep level is
     higher (`open`), neither limit holds: past the family the face-down share and the target move evenly over the next
     `span` places to the end point (`endDown`, `endRate`) and stay there. Before 2026-12-18 levels 119-143 caught up with
     the family (1.61) and the climb started at 157 (1.88, "She's struggling too much"). */
  const CARE_CLIMB = { from: 101, span: 100, down0: 0.08, rate0: 0.75, hard: 4, back: 10, run: 3, up: 3, ahead: 20, endDown: 0.70, endRate: 0.15, head: 0.5 };
  // the place of level `level` on the climb, from the tries on the levels before it (att: { 101: 3, ... } or 'L101');
  // o.open: the steep route is ahead (no limits up; o.steep, the steep level, gives the head start); o.from + o.at: a place already stored for level o.from, go on from
  // there (a stored place never changes, so the climb carries on from what the player really played)
  function careFit(level, att = {}, o = {}) {
    const R = CARE_CLIMB;
    if (level < R.from) return null;
    const tries = n => Number(att[n] ?? att['L' + n]) || 0;
    const start = o.from != null && o.from >= R.from && o.from < level ? o.from : R.from;
    // steep ahead: the climb starts `head` places higher per steep level past 101 (owner, 2026-12-18: "start higher and
    // climb from there"; steep 300 = the family level at once), at most the end point
    const head = o.open ? Math.min(2 * R.span, Math.max(0, Math.round(((Number(o.steep) || 0) - R.from) * R.head))) : 0;
    let pos = start === R.from ? head : Number(o.at) || 0, run = 0;
    for (let n = start; n < level; n++) {
      const t = tries(n);
      pos += 1;
      if (t >= R.hard) { pos -= R.back; run = 0; }
      else if (t === 1) { if (++run >= R.run) { pos += R.up; run = 0; } }
      else run = 0;
      pos = Math.max(0, pos);
      if (!o.open) pos = Math.min(pos, R.span, n + 1 - R.from + R.ahead);
    }
    return pos;
  }
  const familyDiff = level => difficultyFor(effLevel(level));
  // the steep route's pile before 2.02 (points are measured against it, so the small first levels keep their points)
  function oldSize(level, scale) {
    const e = effLevel(level);
    let t = oldTarget(Math.round(e)); if (e > 26) t = oldTarget(level);
    t = Math.max(8, Math.round(t * scale)); return t - t % 2;
  }
  /* The sunny route's tile size (owner, 2026-12-18: "the rules we set on with 60px on my phone roughly where only every
     10th level could be a smaller size"): the same rule as the steep route's refit of 251-349. An ordinary board is at
     most 6.5 tiles wide and 8 rows high (58 px or more on the 392 x 730 reference phone), a tenth level's party pile at
     most 7 x 8.5 (52 px or more). Up to 2.02.2 sunny boards had no cap (some 9 wide, 42 px). Test: t_sun_size.js. */
  const CARE_SIZE = { maxW: 6.5, maxH: 8 }, CARE_SIZE_TEN = { maxW: 7, maxH: 8.5 };
  const CARE_BOARD_V = 3;   // the saved sunny boards' version (board.js boardVer): raise it when sunny piles or deals change (2: tile size, 3: climb from 101)
  const careSize = level => level >= 10 && level % 10 === 0 ? CARE_SIZE_TEN : CARE_SIZE;
  /* a sunny level's face-down share and first-try target, without building its pile (the dashboard shows them):
     fixed = levels 1-100 (a few face-down tiles on top, `down` is then only an estimate: downN of a ~70-tile pile) */
  function careDiff(level, at) {
    const R = CARE_CLIMB;
    if (level < R.from) return { fixed: true, place: null, down: careDownN(level) / 70, target: Math.max(difficultyFor(careEff(level)).target, careRate(level)) };
    const fam = familyDiff(level), p = at ?? careFit(level);
    const mix = (a, b, c) => a + (b - a) * Math.max(0, Math.min(1, c));
    return p <= R.span ? { fixed: false, place: p, down: mix(R.down0, fam.down, p / R.span), target: mix(R.rate0, fam.target, p / R.span) }
      : { fixed: false, place: p, down: mix(fam.down, R.endDown, (p - R.span) / R.span), target: mix(fam.target, R.endRate, (p - R.span) / R.span) };
  }
  function forCare(level, aspect, scale, careAt) {
    const e = careEff(level);
    let target = level >= 10 && level % 10 === 0 ? 96 : Math.min(targetFor(Math.round(e)), 64 + Math.floor(rng(level * 53 + 11)() * 9) * 2);
    target = Math.max(8, Math.round(target * scale)); target -= target % 2;
    const res = buildPiles(level * 7919 + 999331, target, layersFor(e), aspect, level, careSize(level));
    const d = difficultyFor(e);
    const fresh = level >= CARE_CLIMB.from;
    const at = fresh ? (careAt ?? careFit(level)) : null;
    const cd = careDiff(level, at);
    const diff = cd.fixed ? { ...d, down: 0, downN: careDownN(level), target: Math.max(d.target, careRate(level)) } : { ...d, down: cd.down, target: cd.target };
    return { ...res, kinds: kindsFor(res.tiles.length / 2, e, diff), seed: level * 104729 + 333, diff, track: 'care',
      ptsScale: oldSize(level, scale) / res.tiles.length, ...(fresh ? { careAt: at } : {}) };
  }
  function forDate(ymd, aspect, scale = 1, track = '') {
    const r0 = rng(ymd);
    let target = Math.round((60 + Math.floor(r0() * 11) * 2) * scale); target -= target % 2; // 60..80
    const res = buildPiles(ymd * 13 + 5, target, 4, aspect);
    const diff = track === 'care' ? { ...difficultyFor(8), target: 0.88, down: 0, downN: 2 } : { ...difficultyFor(10), target: 0.75, down: 0.15 };
    return { ...res, kinds: kindsFor(res.tiles.length / 2, track === 'care' ? 8 : 10, diff), seed: ymd * 7 + 3, diff, track };
  }

  /* Gentler deals (grandma, see HELP in js/rules.js): the same pile, but more matching pictures.
     ez 1 = fewer rare pictures and face-down tiles, an easier deal;
     ez 2 = every picture 4 times, half the face-down tiles;
     ez 3 = every picture about 6 times, no face-down tiles.
     Half steps (0.5, 1.5, 2.5) lie in between. */
  function easeStep(spec, ez) {
    const pairs = spec.tiles.length / 2, d = spec.diff;
    if (ez <= 0) return { kinds: spec.kinds, diff: d };
    const dn = f => d.downN === undefined ? {} : { downN: Math.floor(d.downN * f) };
    if (ez >= 3) return { kinds: Math.max(4, Math.round(pairs / 3)), diff: { ...d, rare: 0, down: 0, ...dn(0), open: 0.15, cap: 2, target: 1 } };
    if (ez === 2) return { kinds: Math.max(4, Math.ceil(pairs / 2)), diff: { ...d, rare: 0, down: d.down / 2, ...dn(0.5), open: d.open * 0.5, target: Math.max(d.target, 0.95) } };
    const rare = d.rare / 2;
    return { kinds: Math.round(pairs / 2 + pairs / 2 * rare), diff: { ...d, rare, down: d.down * 0.6, ...dn(1), open: d.open * 0.75, target: Math.max(d.target, 0.9) } };   // (grandma's few face-down tiles stay)
  }
  function ease(spec, ez) {
    if (!ez) return spec;
    ez = Math.max(0, Math.min(3, ez));
    const lo = Math.floor(ez), hi = Math.ceil(ez), f = ez - lo;
    const a = easeStep(spec, lo), b = easeStep(spec, hi);
    const mix = (x, y) => x + (y - x) * f;
    const diff = { ...b.diff };
    for (const k of ['rare', 'down', 'open', 'target']) diff[k] = mix(a.diff[k] || 0, b.diff[k] || 0);
    diff.cap = Math.round(mix(a.diff.cap, b.diff.cap));
    if (spec.diff.downN !== undefined) diff.downN = Math.round(mix(a.diff.downN, b.diff.downN));
    const kinds = Math.round(mix(Math.min(a.kinds, spec.kinds), Math.min(b.kinds, spec.kinds)));
    return { ...spec, kinds: Math.min(kinds, spec.kinds), diff, seed: spec.seed + Math.round(ez * 7777) };
  }

  // ---------- rules ----------
  function neighbors(tiles) {
    const n = tiles.length;
    const above = [], left = [], right = [];
    for (let i = 0; i < n; i++) { above.push([]); left.push([]); right.push([]); }
    for (let i = 0; i < n; i++) {
      const a = tiles[i];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const b = tiles[j];
        if (Math.abs(a.y - b.y) >= 2) continue;
        if (b.z > a.z && Math.abs(a.x - b.x) < 2) above[i].push(j);
        else if (b.z === a.z) {
          if (b.x === a.x - 2) left[i].push(j);
          else if (b.x === a.x + 2) right[i].push(j);
        }
      }
    }
    return { above, left, right };
  }
  /* Where the clock's number sits on clock tile i (owner, 2026-12-19, level 220: "Wekker logo on tile should be consistent
     top preferably but if not possible don't switch"). Worked out from the board as dealt, so it never moves while the
     level is played: 'tr' above the top right corner, 'tl' above the top left corner when only that shows, 'b' inside
     the lower part of the tile when no top quarter shows. Before, a covered clock's number sat on the tile's lower edge
     and jumped to the top once the last tile on it was taken, so the clock looked like it lay a layer lower. */
  function clockSpot(tiles, i) {
    const c = tiles[i];
    const shows = (qx, qy) => !tiles.some(u => u.z > c.z && qx >= u.x && qx < u.x + 2 && qy >= u.y && qy < u.y + 2);
    return shows(c.x + 1, c.y) ? 'tr' : shows(c.x, c.y) ? 'tl' : 'b';
  }
  function isFree(i, alive, nb) {
    if (!alive[i]) return false;
    for (const j of nb.above[i]) if (alive[j]) return false;
    let l = true;
    for (const j of nb.left[i]) if (alive[j]) { l = false; break; }
    if (l) return true;
    for (const j of nb.right[i]) if (alive[j]) return false;
    return true;
  }

  /* ---------- ice and locks (from MECH.ice / MECH.lock) ----------
     Ice: a frozen tile can only be taken after `h` of the tiles around it (next to it, above or
     below it) have left the board. Lock: a locked tile can only be taken once both tiles of the
     key pair have left the board. rules = { iceNb, ice: {i: hits}, locks: Set|null, keys: [a, b] };
     the ice count starts from alive0 (the board when the rules were made). */
  function iceNeighbors(tiles) {
    return tiles.map((a, i) => tiles.map((b, j) => j).filter(j => {
      if (j === i) return false;
      const b = tiles[j], dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y), dz = Math.abs(a.z - b.z);
      if (dz === 0) return dx <= 2 && dy <= 2 && (dx < 2 || dy < 2);
      return dz === 1 && dx < 2 && dy < 2;
    }));
  }
  function frozenIn(i, alive, rules, alive0) {
    const h = rules.ice && rules.ice[i];
    if (!h) return false;
    let gone = 0;
    for (const j of rules.iceNb[i]) if (alive0[j] && !alive[j]) gone++;
    return gone < h;
  }
  const lockedIn = (i, alive, rules) => !!(rules.locks && rules.locks.has(i) && rules.keys.some(k => alive[k]));
  function takeable(i, alive, nb, rules, alive0) {
    return isFree(i, alive, nb) && !frozenIn(i, alive, rules, alive0) && !lockedIn(i, alive, rules);
  }
  /* Place ice and locks so that a known solution still works: we solve the level first, then only
     freeze tiles whose neighbours are taken earlier in that solution, and only lock tiles that are
     taken after the key pair. */
  function obstacles(tiles, faces, opt) {
    const { level, seed, avoid = new Set(), ez = 0, extra = 0 } = opt;   // extra: more ice and locks (the harder levels)
    const wantIce = level >= MECH.ice, wantLock = level >= MECH.lock;
    const fewer = ez >= 2.5 ? 2 : ez >= 1.5 ? 1 : 0;     // an easier deal: less ice and fewer locks
    if (!wantIce) return null;
    const n = tiles.length, nb = neighbors(tiles), all = new Uint8Array(n).fill(1);
    // opt.path: a known way through (the harder levels know theirs: no need to search one)
    const P = opt.path || solve(tiles, nb, faces, all, [], 60000);
    if (!P) return null;
    const r = rng(seed + 4242);
    const pos = new Array(n).fill(1e9); P.forEach((t, k) => pos[t] = k);
    const ok = i => faces[i] < 100 && !avoid.has(i);
    // tiles you can see from the start come first, so ice and locks are noticed right away
    const visibleFirst = list => { const top = list.filter(i => !nb.above[i].length); return [...shuffleArr(r, top), ...shuffleArr(r, list.filter(i => nb.above[i].length))]; };
    const res = { ice: {}, locks: [], keys: [] };
    const used = new Set();
    if (wantLock && (level <= MECH.lock + 2 || r() < 0.65 || extra > 0)) {
      // the pairs as they are made in the solution, with the moment they are complete
      const tray = [], pairs = [];
      P.forEach((m, k) => { const q = tray.findIndex(t => faces[t] === faces[m]); if (q >= 0) { pairs.push([tray[q], m, k]); tray.splice(q, 1); } else tray.push(m); });
      const cnt = {}; faces.forEach(f => cnt[f] = (cnt[f] || 0) + 1);
      const early = pairs.filter(([a, b, k]) => k < P.length * 0.4 && k > 4 && ok(a) && ok(b));
      const pool = early.filter(([a]) => cnt[faces[a]] === 2).length ? early.filter(([a]) => cnt[faces[a]] === 2) : early;
      if (pool.length) {
        const [a, b, k] = pool[Math.floor(r() * pool.length)];
        const cand = visibleFirst(P.filter(i => pos[i] > k + 6 && ok(i) && i !== a && i !== b));
        const nLock = Math.max(1, (level < 50 ? 2 : 3) - fewer) + Math.floor(extra / 2);
        if (cand.length >= nLock) { res.keys = [a, b]; res.locks = cand.slice(0, nLock); [a, b, ...res.locks].forEach(i => used.add(i)); }
      }
    }
    if (level <= MECH.ice + 2 || r() < 0.75 || extra > 0) {
      const inb = iceNeighbors(tiles);
      const nIce = Math.max(1, (level < 40 ? 2 : level < 50 ? 3 : 4) - fewer) + extra;
      const cand = visibleFirst(P.filter(i => ok(i) && !used.has(i) && pos[i] > 3));
      for (const i of cand) {
        if (Object.keys(res.ice).length >= nIce) break;
        if (inb[i].some(j => res.ice[j])) continue;                 // not two frozen tiles side by side
        const before = inb[i].filter(j => pos[j] < pos[i]).length;
        const h = level >= MECH.thickIce && !fewer && !Object.values(res.ice).includes(2) && r() < 0.5 ? 2 : 1;
        if (before >= h) res.ice[i] = h;
      }
    }
    if (!res.keys.length && !Object.keys(res.ice).length) return null;
    // double-check with the rules switched on
    const rules = { iceNb: iceNeighbors(tiles), ice: res.ice, locks: res.locks.length ? new Set(res.locks) : null, keys: res.keys };
    if (!opt.path && !solve(tiles, nb, faces, all, [], 80000, rules)) {
      if (res.keys.length) { res.keys = []; res.locks = []; rules.locks = null; rules.keys = []; if (Object.keys(res.ice).length && solve(tiles, nb, faces, all, [], 80000, rules)) return res; }
      return null;
    }
    return res;
  }

  /* Deal pictures so that a solution exists with the 4-slot tray.
     We pick a random order in which tiles can be taken off the board, then walk that order:
     a tile either "parks" a new picture in the tray (its partner comes later) or closes a parked one.
     At most `cap` pictures are ever parked, so following that order never needs more than `cap` slots.
     `openFaces` = pictures already sitting in the tray (used when shuffling mid-game). */
  function deal(tiles, nb, pairFaces, r, opts = {}) {
    const n = tiles.length;
    const cap = Math.max(opts.cap || 3, (opts.openFaces || []).length);
    const pOpen = opts.open ?? 0.3;
    const idx = [];
    for (let i = 0; i < n; i++) if (!opts.alive || opts.alive[i]) idx.push(i);
    for (let attempt = 0; attempt < 60; attempt++) {
      const alive = new Uint8Array(n);
      idx.forEach(i => alive[i] = 1);
      const order = [];
      let ok = true;
      for (let k = 0; k < idx.length; k++) {
        const free = idx.filter(i => isFree(i, alive, nb));
        if (!free.length) { ok = false; break; }
        const i = free[Math.floor(r() * free.length)];
        alive[i] = 0; order.push(i);
      }
      if (!ok) continue;
      const faces = new Array(n).fill(-1);
      const open = (opts.openFaces || []).slice();
      const pool = shuffleArr(r, pairFaces.slice());
      for (let k = 0; k < order.length; k++) {
        const i = order[k];
        const after = order.length - k - 1;
        const canOpen = pool.length > 0 && open.length < cap && after >= open.length + 1;
        if (canOpen && (open.length === 0 || r() < pOpen)) {
          let pi = pool.findIndex(f => !open.includes(f));
          if (pi < 0) pi = 0;
          const f = pool.splice(pi, 1)[0];
          faces[i] = f; open.push(f);
        } else if (open.length) {
          const j = Math.floor(r() * open.length);
          faces[i] = open[j]; open.splice(j, 1);
        } else { ok = false; break; }
      }
      if (ok && open.length === 0) return faces;
    }
    // fallback (practically never): random
    const faces = new Array(n).fill(-1);
    const flat = shuffleArr(r, pairFaces.flatMap(f => [f, f]).concat(opts.openFaces || []));
    idx.forEach((i, k) => faces[i] = flat[k]);
    return faces;
  }

  /* A sensible simulated player: takes a tray match, else a visible free pair,
     else digs where it uncovers the most. Returns the share of runs that clear the board. */
  // start (optional): { alive, tray: [faces] } to judge a game halfway (used by Schudden)
  function botWinRate(tiles, nb, faces, runs = 8, seed = 1, start = null) {
    const n = tiles.length;
    const covers = new Array(n).fill(0);
    for (let j = 0; j < n; j++) for (const i of nb.above[j]) covers[i]++;
    let wins = 0;
    for (let k = 0; k < runs; k++) {
      const r = rng(seed * 991 + k * 7919);
      const alive = start ? Uint8Array.from(start.alive) : new Uint8Array(n).fill(1);
      const tray = start ? start.tray.slice() : [];
      let ok = true;
      for (let step = 0; step < n; step++) {
        const fr = [];
        for (let i = 0; i < n; i++) if (isFree(i, alive, nb)) fr.push(i);
        if (!fr.length) break;
        let m = fr.find(i => tray.includes(faces[i]));
        if (m === undefined) {
          if (tray.length >= SLOTS - 1) { ok = false; break; }  // a 4th unmatched tile ends the level
          const cnt = {};
          fr.forEach(i => cnt[faces[i]] = (cnt[faces[i]] || 0) + 1);
          const pr = fr.filter(i => cnt[faces[i]] >= 2);
          if (pr.length) m = pr[Math.floor(r() * pr.length)];
          else {
            let best = -1; let bs = [];
            for (const i of fr) { const c = covers[i] + r() * 0.9; if (c > best) { best = c; bs = [i]; } }
            m = bs[0];
          }
        }
        alive[m] = 0;
        const ti = tray.indexOf(faces[m]);
        if (ti >= 0) tray.splice(ti, 1); else tray.push(faces[m]);
      }
      if (ok && tray.length === 0) wins++;
    }
    return wins / runs;
  }

  /* Try several deals for a level and keep the one whose difficulty is closest to the level's target.
     Every deal is judged on 24 bot games, the best one checked on 400 more (fewer did not rule out a
     lucky streak), and when no deal comes close,
     the dealing itself is tuned: too hard -> fewer tiles "parked" behind their partner, too easy -> more.
     This keeps neighbouring levels about equally hard. */
  // noLimit: no time limit (the time limit lets a slow phone start sooner, but then the deal can
  // depend on the phone; ready-made levels and the daily puzzle are made without it)
  function makeDeal(spec, tries = 24, noLimit = false) {
    const tiles = spec.tiles, nb = neighbors(tiles), target = spec.diff.target;
    let best = null, open = spec.diff.open, cap = spec.diff.cap, kinds = spec.kinds;
    const t0 = Date.now();   // a time limit, so a slow phone never waits long before a level starts
    for (let round = 0; round < 7; round++) {
      const diff = { ...spec.diff, open, cap };
      let roundBest = null;
      for (let k = 0; k < tries; k++) {
        const r = rng(spec.seed + k * 31337 + round * 7777);
        const pf = pairFacesFor(tiles.length / 2, kinds, r);
        const faces = deal(tiles, nb, pf, r, diff);
        const w = botWinRate(tiles, nb, faces, 24, spec.seed + k + round * 101);
        const score = Math.abs(w - target);
        if (!roundBest || score < roundBest.score) roundBest = { faces, w, score };
        if (score < 0.04) break;
      }
      // the best of many noisy estimates is usually a lucky one: measure it properly before trusting it
      roundBest.w = botWinRate(tiles, nb, roundBest.faces, 400, spec.seed + 5555 + round);
      roundBest.score = Math.abs(roundBest.w - target);
      if (!best || roundBest.score < best.score) best = roundBest;
      if (best.score < 0.06 || (!noLimit && Date.now() - t0 > 400)) break;
      // tune the dealing for the next round
      // when the dealing is already at its limit: fewer different pictures (easier) or more (harder)
      const pairs = tiles.length / 2;
      if (roundBest.w < target) { if (open === 0) kinds = Math.max(4, Math.round(kinds * 0.85)); open = Math.max(0, open - 0.22); if (open === 0) cap = Math.max(2, cap - 1); }
      else { if (open === 1) kinds = Math.min(36, pairs, Math.round(kinds * 1.15) + 1); open = Math.min(1, open + 0.22); }
    }
    const r2 = rng(spec.seed + 777);
    if (spec.diff.downN !== undefined) {
      // grandma: a few, only tiles with nothing on top, at most one of each picture
      const used = new Set(); best.down = [];
      for (const i of shuffleArr(r2, tiles.map((t, i) => i).filter(i => nb.above[i].length === 0))) {
        if (best.down.length >= spec.diff.downN) break;
        if (!used.has(best.faces[i])) { used.add(best.faces[i]); best.down.push(i); }
      }
    } else {
      const nDown = Math.round(tiles.length * (spec.diff.down || 0));
      best.down = shuffleArr(r2, tiles.map((t, i) => i)).slice(0, nDown);
    }
    return best;
  }

  function pairFacesFor(pairs, kinds, r) {
    const chosen = shuffleArr(r, [...Array(36).keys()]).slice(0, kinds);
    const out = [];
    const doubles = Math.max(0, pairs - kinds); // pictures that appear 4x
    chosen.forEach((f, i) => { out.push(f); if (i < doubles) out.push(f); });
    while (out.length < pairs) out.push(chosen[out.length % kinds]);
    return out.slice(0, pairs);
  }

  /* Small depth-first solver: finds a next move that still leads to a full clear (used by the hint).
     down (optional, 1 = face-down): with 3 tiles waiting, a free face-down tile and its free twin can still be
     taken together without a tray slot (board.js peekPair: turn the face-down one over, then tap its twin). In the
     path such a pair is written face-down tile first, then its twin. */
  function solve(tiles, nb, faces, alive0, tray0, limit = 25000, rules = null, down = null) {
    // a way without peek pairs when there is one (the hint as it always was); the pair only when nothing else works
    if (down) return solve(tiles, nb, faces, alive0, tray0, limit, rules) || solve1(tiles, nb, faces, alive0, tray0, limit, rules, down);
    return solve1(tiles, nb, faces, alive0, tray0, limit, rules, null);
  }
  function solve1(tiles, nb, faces, alive0, tray0, limit, rules, down) {
    const n = tiles.length;
    const alive = Uint8Array.from(alive0);
    const can = rules ? (i => takeable(i, alive, nb, rules, alive0)) : (i => isFree(i, alive, nb));
    let nodes = 0;
    const dead = new Set();
    const key = (tray) => { let s = ''; for (let i = 0; i < n; i++) s += alive[i]; return s + '|' + tray.map(t => faces[t]).sort((a, b) => a - b).join(','); };
    function moves(tray) {
      const fr = [];
      for (let i = 0; i < n; i++) if (can(i)) fr.push(i);
      const tf = new Set(tray.map(t => faces[t]));
      const match = fr.filter(i => tf.has(faces[i]) || faces[i] === -1);   // -1: a tile that clears itself (a lone joker)
      const cnt = {};
      fr.forEach(i => cnt[faces[i]] = (cnt[faces[i]] || 0) + 1);
      const pair = fr.filter(i => !tf.has(faces[i]) && cnt[faces[i]] >= 2);
      const rest = fr.filter(i => !tf.has(faces[i]) && cnt[faces[i]] < 2);
      if (match.length) return [match[0]];           // taking a match is always safe
      if (tray.length >= SLOTS - 1) {               // only 3 unmatched tiles may wait in the tray
        const peek = [];
        if (down) for (const a of fr) for (const b of fr) if (a !== b && down[a] && faces[a] === faces[b] && faces[a] !== -1 && (!down[b] || a < b)) peek.push([a, b]);
        return peek;
      }
      return [...pair.slice(0, 2), ...rest];
    }
    function rec(tray, left) {
      if (left === 0 && tray.length === 0) return true;
      if (++nodes > limit) return false;
      const k = key(tray);
      if (dead.has(k)) return false;
      for (const m of moves(tray)) {
        if (Array.isArray(m)) {                      // a peek pair: both go, the tray stays as it is
          alive[m[0]] = 0; alive[m[1]] = 0;
          if (rec(tray, left - 2)) { alive[m[0]] = 1; alive[m[1]] = 1; path.unshift(m[0], m[1]); return true; }
          alive[m[0]] = 1; alive[m[1]] = 1;
          continue;
        }
        alive[m] = 0;
        const mi = faces[m] === -1 ? -2 : tray.findIndex(t => faces[t] === faces[m]);
        const nt = mi === -2 ? tray : mi >= 0 ? tray.filter((_, q) => q !== mi) : tray.concat([m]);
        if (rec(nt, left - 1)) { alive[m] = 1; path.unshift(m); return true; }
        alive[m] = 1;
      }
      dead.add(k);
      return false;
    }
    const path = [];
    let left = 0; for (let i = 0; i < n; i++) left += alive[i];
    const ok = rec(tray0.slice(), left);
    return ok ? path : null;
  }

  return { SLOTS, MECH, CARE_BOARD_V, effLevel, careEff, careDownN, CARE_CLIMB, careFit, careDiff, rng, shuffleArr, targetFor, forLevel, forDate, ease, makeDeal, deal, botWinRate, neighbors, isFree, clockSpot, iceNeighbors, takeable, obstacles, solve, buildPiles, difficultyFor, kindsFor, pairFacesFor, layersFor };
})();
if (typeof module !== 'undefined') module.exports = Layouts;
