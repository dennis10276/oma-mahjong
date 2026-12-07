// Clock-aware feasibility for Oma's Mahjong positions, with the game's own rules (layouts.js).
// A position is winnable when the clock can still be taken within its move limit AND the whole
// board can then be cleared. Exact DFS with memo + an admissible lower bound; null = gave up.
const path = require('path');
module.exports = function make(www) {
  const L = require(path.resolve(www, 'layouts.js'));
  const SLOTS = L.SLOTS;

  function board(init) {
    const tiles = init.tiles.map(([x, y, z]) => ({ x, y, z }));
    const n = tiles.length, nb = L.neighbors(tiles), st = init.state;
    const ob = st.ob || null, ck = st.ck;
    const alive0 = Uint8Array.from(st.a);
    const rules = ob && (Object.keys(ob.need || {}).length || (ob.keys || []).length)
      ? { iceNb: L.iceNeighbors(tiles), ice: ob.need || {}, locks: (ob.keys || []).length ? new Set(ob.locks) : null, keys: ob.keys || [] } : null;
    const faces = st.f.slice();
    const N0 = alive0.reduce((a, b) => a + b, 0);
    return { tiles, n, nb, rules, faces, alive0, ck, N0, down: Uint8Array.from(st.d || new Array(n).fill(0)) };
  }

  function solver(B, opt = {}) {
    const { n, nb, rules, faces, alive0, ck, N0 } = B;
    const memo = new Map(), restMemo = new Map();
    const can = (i, alive) => rules ? L.takeable(i, alive, nb, rules, alive0) : L.isFree(i, alive, nb);
    // tiles that must go before the clock: everything stacked above it (closure)
    const aboveCount = alive => { const seen = new Set(), todo = [ck.i]; while (todo.length) for (const j of nb.above[todo.pop()]) if (alive[j] && !seen.has(j)) { seen.add(j); todo.push(j); } return seen.size; };
    const keyOf = (alive, tray) => { let s = ''; for (let i = 0; i < n; i++) s += alive[i]; return s + '|' + tray.map(t => faces[t]).sort((a, b) => a - b).join(','); };
    let nodes = 0, limit = opt.limit || 300000, gaveUp = false;
    function rest(alive, tray) {
      const k = keyOf(alive, tray);
      if (restMemo.has(k)) return restMemo.get(k);
      // rules after the clock: ice counts from the original board, locks as they are
      const r = L.solve(B.tiles, nb, faces, Uint8Array.from(alive), tray.slice(), opt.restLimit || 60000, rules ? { ...rules, ice: iceLeft(alive) } : null, B.down);
      restMemo.set(k, !!r); return !!r;
    }
    function iceLeft(alive) {
      const ice = {};
      for (const k in rules.ice) { let gone = 0; for (const q of rules.iceNb[k]) if (alive0[q] && !alive[q]) gone++; if (rules.ice[k] - gone > 0) ice[k] = rules.ice[k] - gone; }
      return ice;
    }
    // legal single moves from a position (peek pairs are left out: the analysis is about seen tiles)
    function moves(alive, tray) {
      const out = [];
      for (let i = 0; i < n; i++) {
        if (!alive[i] || !can(i, alive)) continue;
        const q = tray.findIndex(t => faces[t] === faces[i]);
        if (q < 0 && tray.length >= SLOTS - 1) continue;
        out.push({ i, q });
      }
      return out;
    }
    function apply(alive, tray, m) {
      const a = alive.slice(); a[m.i] = 0;
      const t = m.q >= 0 ? tray.filter((_, k) => k !== m.q) : tray.concat(m.i);
      return [a, t];
    }
    function win(alive, tray) {
      if (!alive[ck.i]) return rest(alive, tray);
      let left = 0; for (let i = 0; i < n; i++) left += alive[i];
      const used = N0 - left;
      if (used >= ck.n) return false;
      if (used + aboveCount(alive) + 1 > ck.n) return false;
      const k = keyOf(alive, tray);
      if (memo.has(k)) return memo.get(k);
      if (++nodes > limit) { gaveUp = true; return false; }
      const ms = moves(alive, tray).sort((a, b) => (b.q >= 0) - (a.q >= 0));
      let ok = false;
      for (const m of ms) { const [a, t] = apply(alive, tray, m); if (win(a, t)) { ok = true; break; } }
      memo.set(k, ok); return ok;
    }
    // public: verdict for a position (true / false / null = unknown)
    function verdict(alive, tray) { nodes = 0; gaveUp = false; const r = win(alive, tray); if (!r && gaveUp) { memo.clear(); return null; } return r; }
    return { verdict, moves, apply, can };
  }
  return { L, board, solver };
};
