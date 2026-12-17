#!/usr/bin/env node
// Offline replay analysis. Time runs to the first provably winnable clock
// arrival. Only intervals following a proved losing choice are attributed.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const engine = require('../builder/engine.js');

const MAX_GAP_MS = 60_000;
const DEFAULT_BUDGET = { nodes: 400_000, ms: 1000 };
const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const minutes = ms => ms / 60_000;

function loadReplays(file) {
  const archive = /^(.*):([\w-]+)$/.exec(file);
  if (!archive || !fs.existsSync(path.join(archive[1], 'replays'))) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const dir = path.join(archive[1], 'replays', archive[2]);
  return Object.fromEntries(fs.readdirSync(dir).filter(name => name.endsWith('.json')).map(name => [
    path.basename(name, '.json'), JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')),
  ]));
}

function parseAttempt(record) {
  const chunks = Object.values(record || {}).filter(chunk => chunk?.data).sort((a, b) => a.seq - b.seq);
  const decoded = chunks.map(chunk => {
    try { return JSON.parse(chunk.data); } catch { return null; }
  });
  const init = decoded.find(chunk => chunk?.init)?.init;
  const level = /^L(\d+)$/.exec(init?.key);
  if (!level || init.track || !Number.isInteger(init.at) || init.at < 1) return null;
  let previous = 0;
  let activeMs = 0;
  let gap = !!init.partial;
  let ended = null;
  const events = [];
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i].seq !== i || !Array.isArray(decoded[i]?.events)) {
      gap = true;
      break;
    }
    for (const [t, kind, value] of decoded[i].events) {
      if (!Number.isFinite(t) || t < previous) {
        gap = true;
        break;
      }
      activeMs += Math.min(t - previous, MAX_GAP_MS);
      previous = t;
      events.push({ kind, value, ms: activeMs });
      if (kind === 'end') ended = value?.r || 'unknown';
      if (kind === 'truncated') {
        gap = true;
        break;
      }
    }
    if (gap && !init.partial) break;
  }
  return { lv: +level[1], at: init.at, t: record.createdAt ?? chunks[0]?.t ?? 0, init, events, activeMs, gap, ended };
}

function getDesign(init) {
  const state = init.state;
  const n = init.tiles?.length;
  if (!n || !state || state.f?.length !== n || state.a?.length !== n) return null;
  const { ck, ob } = state;
  if (ck && (!Number.isInteger(ck.i) || ck.i < 0 || ck.i >= n || !Number.isInteger(ck.n) || ck.n < 1)) return null;
  const design = {
    tiles: init.tiles,
    faces: state.f,
    down: (state.d || []).flatMap((d, i) => d ? [i] : []),
    clock: ck || null,
    obst: {},
  };
  if (ob) {
    design.obst.ice = ob.need || {};
    for (const key of ['keys', 'locks', 'keys2', 'locks2']) {
      if (ob[key]?.length) design.obst[key] = ob[key];
    }
  }
  return design;
}

function readPositions(attempt, game) {
  let s = engine.start(game);
  let broken = false;
  const actions = [];
  for (const { kind, value, ms } of attempt.events) {
    if (kind !== 'state') continue;
    if (!value || value.f?.length || ('ck' in value)) {
      broken = true;
      break;
    }
    if (!value.a?.length) {
      if ('m' in value && value.m !== s.moves || 'tr' in value && !equal(value.tr, s.tray)) broken = true;
      if (broken) break;
      continue;
    }

    const alive = s.alive.slice();
    const removed = [];
    let restored = false;
    for (const [i, v] of value.a) {
      if (!Number.isInteger(i) || i < 0 || i >= game.n || (v !== 0 && v !== 1) || alive[i] === v) {
        broken = true;
        break;
      }
      alive[i] = v;
      if (v === 1) restored = true;
      else removed.push(i);
    }
    if (broken) break;
    const moves = value.m ?? s.moves + removed.length - value.a.filter(([, v]) => v === 1).length;
    const tray = value.tr ?? s.tray;
    if (!Number.isInteger(moves) || moves < 0 || !Array.isArray(tray) || tray.some(i => alive[i] !== 0)) {
      broken = true;
      break;
    }
    const next = { alive, tray, moves, clockTaken: !alive[game.clock.i] };
    if (!restored) {
      if (removed.length > 2 || s.moves + removed.length !== moves) {
        broken = true;
        break;
      }
      let modeled;
      try {
        modeled = engine.step(game, s, removed.length === 2 ? { pair: removed } : removed[0]);
      } catch {
        broken = true;
        break;
      }
      if (modeled && !equal(modeled.tray, tray)) {
        broken = true;
        break;
      }
      if (!modeled && s.moves < game.clock.n && tray.length < engine.SLOTS) {
        broken = true;
        break;
      }
    }
    const terminal = tray.length >= engine.SLOTS || (!next.clockTaken && moves >= game.clock.n) ||
      (!restored && !s.clockTaken && s.moves >= game.clock.n);
    actions.push({ before: s, next, removed, restored, terminal, ms, actualWin: false });
    s = next;
  }

  // A verified, uninterrupted winning suffix is itself a proof. This also
  // lets a recorded legal solution disambiguate a position on a small budget.
  let continuationWins = false;
  for (const action of actions.slice().reverse()) {
    action.actualWin = !action.terminal && (continuationWins || engine.won(game, action.next));
    continuationWins = action.actualWin && !action.restored;
  }
  return { actions, broken };
}

function solveAttempt(attempt, game, budget) {
  const { actions, broken } = readPositions(attempt, game);
  const losses = [];
  let loss;
  let arrivalMs = null;
  let unknownArrival = false;
  let undecidedMoves = 0;
  let prior = actions[0]?.actualWin && !actions[0].restored ? 'win' : null;
  const verdict = (state, terminal) => terminal ? 'lose' : engine.winnable(game, state, budget).result;
  for (const action of actions) {
    const { before, next, removed, restored, terminal, ms, actualWin } = action;
    prior ??= verdict(before, false);
    const after = actualWin ? 'win' : !restored && prior === 'lose' ? 'lose' : verdict(next, terminal);
    if (after === 'unknown') undecidedMoves++;
    if (loss && after !== 'lose') {
      loss.ms = ms - loss.startMs;
      loss = null;
    }
    if (!loss && !restored && prior === 'win' && after === 'lose') {
      loss = {
        at: attempt.at, move: before.moves + 1, tiles: removed, ms: 0, removals: 0, startMs: ms,
        before: { alive: Array.from(before.alive), tray: before.tray, moves: before.moves, clockTaken: before.clockTaken },
      };
      losses.push(loss);
    }
    if (loss && !restored) loss.removals += removed.length;
    if (!restored && !before.clockTaken && next.clockTaken) {
      if (after === 'unknown') unknownArrival = true;
      if (after === 'win') {
        arrivalMs = ms;
        break;
      }
    }
    prior = after;
  }
  if (loss) loss.ms = (broken ? actions.at(-1)?.ms ?? 0 : attempt.activeMs) - loss.startMs;
  for (const entry of losses) delete entry.startMs;
  return { arrivalMs, unknownArrival: unknownArrival || arrivalMs === null && broken, undecidedMoves, losses };
}

function firstWin(attempts) {
  let observedMs = 0;
  let incomplete = false;
  let expected = 1;
  for (const attempt of attempts) {
    incomplete ||= attempt.at !== expected || attempt.gap;
    expected = attempt.at + 1;
    observedMs += attempt.activeMs;
    if (attempt.ended === 'win') {
      return {
        firstWinStatus: incomplete ? 'incomplete' : 'cleared',
        firstWinMs: incomplete ? null : observedMs,
        firstWinMinutes: incomplete ? null : minutes(observedMs),
        firstWinOnTry: attempt.at,
      };
    }
  }
  return { firstWinStatus: incomplete || !attempts.length ? 'incomplete' : 'uncleared',
    firstWinMs: null, firstWinMinutes: null, firstWinOnTry: null };
}

function levelResult(lv, tries, budget) {
  const row = { lv, design: null, status: 'incomplete', minutes: null, activeMs: 0,
    attributedMs: 0, unassignedMs: 0, clearedOnTry: null, tries: tries.length, missingEnds: 0, losses: [], attempts: [], ...firstWin(tries) };
  let expected = 1;
  let incomplete = !tries.length;
  let unknown = false;
  let game;
  for (const attempt of tries) {
    const design = getDesign(attempt.init);
    incomplete ||= attempt.at !== expected;
    expected = attempt.at + 1;
    row.design ??= design;
    if (design?.clock === null && !row.design?.clock) {
      row.status = 'no-clock';
      return row;
    }
    const state = attempt.init.state;
    const eligible = design?.clock && !attempt.init.partial && state.a.every(v => v === 1) &&
      (state.m ?? 0) === 0 && !state.tr?.length;
    let check = { arrivalMs: null, unknownArrival: false, undecidedMoves: 0, losses: [] };
    const sameDesign = JSON.stringify(row.design) === JSON.stringify(design);
    if (eligible && sameDesign) {
      // The exact engine has no wildcard joker action.
      if (design.faces.includes(101)) check.unknownArrival = true;
      else {
        game ??= engine.game(row.design);
        check = solveAttempt(attempt, game, budget);
      }
    } else {
      incomplete = true;
    }
    unknown ||= check.unknownArrival;
    row.attempts.push({ at: attempt.at, activeMs: attempt.activeMs, clockMs: check.arrivalMs,
      ended: attempt.ended, incomplete: attempt.gap || !eligible || !sameDesign,
      unknownClock: check.unknownArrival, undecidedMoves: check.undecidedMoves });
    row.activeMs += check.arrivalMs ?? attempt.activeMs;
    row.losses.push(...check.losses);
    if (check.arrivalMs !== null) {
      row.clearedOnTry = attempt.at;
      break;
    }
    // A try without an end event (app closed, or restarted before the end was saved) still has its
    // recorded time: it counts as a try that did not reach a winnable clock.
    if (!attempt.ended && !attempt.gap) row.missingEnds++;
    incomplete ||= attempt.gap;
  }
  row.status = incomplete ? 'incomplete' : unknown ? 'unknown' : row.clearedOnTry === null ? 'uncleared' : 'cleared';
  row.minutes = row.status === 'cleared' ? minutes(row.activeMs) : null;
  row.attributedMs = row.losses.reduce((sum, loss) => sum + loss.ms, 0);
  row.unassignedMs = row.activeMs - row.attributedMs;
  return row;
}

function analyze(replays, from, to, budget = {}) {
  const byLevel = new Map();
  for (const record of Object.values(replays)) {
    const attempt = parseAttempt(record);
    if (!attempt || attempt.lv < from || attempt.lv > to) continue;
    if (!byLevel.has(attempt.lv)) byLevel.set(attempt.lv, []);
    byLevel.get(attempt.lv).push(attempt);
  }
  return Array.from({ length: to - from + 1 }, (_, index) => {
    const lv = from + index;
    const attempts = (byLevel.get(lv) || []).sort((a, b) => a.at - b.at || a.t - b.t);
    return levelResult(lv, attempts, { ...DEFAULT_BUDGET, ...budget });
  });
}

module.exports = { analyze };
if (require.main === module) {
  const [file, from, to, output] = process.argv.slice(2);
  if (!file || !/^\d+$/.test(from) || !/^\d+$/.test(to) || +from < 1 || +to < +from) {
    console.error('Usage: replay.js <replays.json|archiveDir:pid> <from> <to> [out.json]');
    process.exitCode = 64;
  } else {
    const result = JSON.stringify(analyze(loadReplays(file), +from, +to)) + '\n';
    if (output) fs.writeFileSync(output, result);
    else process.stdout.write(result);
  }
}
