/* The clock rule (owner, 2026-12-16: "we shouldn't have a deep unseeable clock like this so early. Maybe even at all.
   In 350+ I even made the decision I always want to see a corner and big digging is not wanted"; "81 was doable and
   80 and 82 made [her] give up"). A clock level is fair to a new player when it looks like level 81 did:

     corner   a quarter of the clock tile shows from the start
     few      at most cap(level) tiles lie on it (and on those): 0 on 81-83, 1 on 84-89, 2 on 90-109, 3 from 110
     open     those tiles are face-up and not locked or frozen, and so is the clock tile itself
     pairs    each of them has a twin she can take at the start (or its twin lies on the clock too)
     twin     the clock tile's own twin can be taken at the start, or lies on the clock

   Level 80 has no clock. From 110 only `corner` and `few` are required (the designed boards build their trap on the
   clock; the rest is advice there). facts(d) measures a level of the table (Hard.unpack), check(level, d) lists what
   it breaks. Used by tools/sim/clock_ladder.js (which moves clocks) and tests/t_clock_rule.js. */
'use strict';
const L = require('../../www/layouts');

const FIRST = 81, FULL_UNTIL = 109;
const cap = level => level < 84 ? 0 : level < 90 ? 1 : level < 110 ? 2 : 3;

function facts(d, ci = d.clock && d.clock.i) {
  const t = d.tiles.map(([x, y, z]) => ({ x, y, z })), nb = L.neighbors(t), n = t.length, ob = d.obst || {};
  const locked = new Set(ob.locks || []), frozen = new Set(Object.keys(ob.ice || {}).map(Number)), down = new Set(d.down || []);
  const alive = new Uint8Array(n).fill(1);
  // a quarter of the tile shows when no higher tile lies over that quarter
  const c = t[ci];
  let vis = 0;
  for (const qx of [c.x, c.x + 1]) for (const qy of [c.y, c.y + 1]) if (!t.some(u => u.z > c.z && qx >= u.x && qx < u.x + 2 && qy >= u.y && qy < u.y + 2)) vis++;
  // the tiles on the clock, and on those
  const on = new Set(), todo = [ci];
  while (todo.length) for (const j of nb.above[todo.pop()]) if (!on.has(j)) { on.add(j); todo.push(j); }
  const open = i => L.isFree(i, alive, nb) && !locked.has(i) && !frozen.has(i) && !down.has(i);     // she can take it at the start, and sees what it is
  const twinOk = i => d.faces.some((f, j) => j !== i && f === d.faces[i] && (open(j) || on.has(j)));
  return {
    i: ci, vis, on: on.size, tiles: [...on],
    closed: [...on].filter(i => down.has(i) || locked.has(i) || frozen.has(i)).length + (down.has(ci) || locked.has(ci) || frozen.has(ci) ? 1 : 0),
    lone: [...on].filter(i => !twinOk(i)).length,
    twin: twinOk(ci),
  };
}
// what a level breaks: [] is fine. advice: the parts that are only advice from 110
function check(level, d) {
  if (level < FIRST) return d.clock ? ['clock before ' + FIRST] : [];
  if (!d.clock) return [];
  const f = facts(d), bad = [], full = level <= FULL_UNTIL;
  if (f.vis < 1) bad.push('corner');
  if (f.on > cap(level)) bad.push('few');
  if (full && f.closed) bad.push('open');
  if (full && f.lone) bad.push('pairs');
  if (full && !f.twin) bad.push('twin');
  return bad;
}
module.exports = { FIRST, FULL_UNTIL, cap, facts, check };
