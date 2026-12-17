'use strict';

// Rebuild the offline table using the previous pack and its exact trap witnesses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Hard = require('../../../www/hard');
const F = require('../footprint');
const { layouts } = require('./hand');
const { slotIssue } = require('./pack_stacked_range');
const { canonicalBody } = require('./launch_audit');
const { solvePosition } = require('./lab_solver');
const { seen } = require('./parts');
const { layoutStats } = require('./measure_draft_range');
const { outline } = require('./remix');
const {
  prepareBoard, verifyShape, otherPhaseWitness, provedClock, canWinBefore, floorResemblance, variants, pickShapes,
} = require('./diversify_piles');

const first = 350;
const last = 500;
const referenceStart = 250;
const pinned = new Set([364, 385, 386, 387, 415, 421, 430, 463, 490, 494, 499]);

function catalogTemplates() {
  return Object.entries(layouts()).flatMap(([id, layout]) => {
    const { tiles } = layout;
    if (+id < 1000 || tiles?.length < 72 || tiles?.length > 96 || !tiles?.length || tiles.some(tile => tile[2] > 2)) return [];
    if (F.layoutFailure(layout, { targets: { requireSupportedLayout: true } }) ||
      !F.measure(tiles, { rendered: true, minimum: tiles.length === 96 ? 53.5 : 58 }).ok) return [];
    return [{ name: layout.shape ?? layout.name, tiles }];
  });
}

function summarize(rows) {
  const windows = rows.slice(30).map((_, index) => new Set(rows.slice(index, index + 31).map(row => row.floor)).size);
  windows.sort((a, b) => a - b);
  // Keep the published ledger comparison and also count high occupied-area
  // overlap so outlines that differ only by a small shift remain comparable.
  const closeArea = rows.map((row, i) => rows.slice(Math.max(0, i - 12), i)
    .map(other => floorResemblance(row.tiles, other.tiles) > 0.80));
  return {
    ...layoutStats(rows),
    median31: (windows[Math.floor(windows.length / 2)] + windows[Math.floor((windows.length - 1) / 2)]) / 2,
    range31: [windows[0], windows.at(-1)],
    areaNearby: closeArea.filter(values => values.includes(true)).length,
    areaAdjacent: closeArea.filter(values => values.at(-1)).length,
    areaPairs: closeArea.reduce((sum, values) => sum + values.filter(Boolean).length, 0),
  };
}

function selectWithClockProof(rows) {
  // Keep the expensive route search out of shape generation. Cache a winning
  // clock on the reference deal and require a loss below it on each new pile.
  const provedClocks = new Map(), checked = new Set(), rejected = [];
  let selected;
  for (let pass = 0; pass < 4; pass++) {
    selected = pickShapes(rows);
    let rerun = false;
    for (const [index, option] of selected.entries()) {
      if (!option.tiles || checked.has(option)) continue;
      const { level, board } = rows[index];
      if (!provedClocks.has(level)) provedClocks.set(level, provedClock(board));
      const originalClock = provedClocks.get(level);
      const result = originalClock === null ? 'originalClockUnproved' : canWinBefore(board, option.tiles, originalClock);
      if (result === 'lose') {
        checked.add(option);
        continue;
      }
      const options = rows[index].options;
      rows[index].options = originalClock === null ? options.slice(0, 1) : options.filter(candidate => candidate !== option);
      rejected.push({ level, originalClock, result });
      selected[index] = options[0];
      rerun = true;
    }
    if (!rerun) break;
  }
  return { selected, provedClocks, rejected };
}

function build(table, evidence, jokers) {
  assert.equal(table.from + table.levels.length - 1, last);
  const jokerByLevel = new Map(jokers.map(entry => [entry.level, entry]));
  assert.deepEqual([...jokerByLevel.keys()], [350, 375, 400, 425, 450, 475, 500]);
  const byLevel = new Map(evidence.slots.map(row => [row.level, row]));
  const templates = catalogTemplates();
  const levels = table.levels.slice();
  const rows = levels.map((packed, i) => {
    const level = i + table.from;
    const board = Hard.unpack(level, packed);
    const floor = outline(board);
    const joker = jokerByLevel.get(level);
    const observed = byLevel.get(level);
    const witnesses = observed?.otherPhase ? [...observed.proved, observed.otherPhase] : observed?.proved;
    const options = level >= first && !joker && !pinned.has(level)
      ? variants(board, witnesses, { seed: level * 1217, templates }) : [{ floor, resemblance: 1 }];
    return { level, board, tiles: board.tiles, floor, joker, witnesses, options };
  });
  const active = rows.slice(referenceStart - table.from);
  const { selected, provedClocks, rejected } = selectWithClockProof(active);
  const bodyKeys = new Set(rows.slice(0, first - table.from).map(row => canonicalBody(row.board)));
  const proof = [];

  for (const [index, row] of active.entries()) {
    const { level, board, joker, witnesses } = row;
    if (level < first) continue;
    const slot = level - table.from;
    const shape = selected[index];
    if (shape.tiles) levels[slot] = Hard.pack({ ...board, tiles: shape.tiles, info: board.info });
    const packed = Hard.unpack(level, levels[slot]);
    assert.equal(slotIssue(level, packed), null, 'Slot size or Joker at ' + level);
    assert.deepEqual(packed.clock, board.clock, 'Displayed clock at ' + level);
    assert.deepEqual(packed.tiles, shape.tiles ?? board.tiles, 'Packed geometry at ' + level);
    assert.deepEqual(packed.faces, board.faces, 'Packed pictures at ' + level);
    assert.ok(seen(packed.tiles, packed.clock.i) >= 2, 'Clock visibility at ' + level);
    const body = canonicalBody(packed);
    assert.ok(!bodyKeys.has(body), 'Repeated exact board at ' + level);
    bodyKeys.add(body);
    if (joker) {
      const result = solvePosition({ ...packed, solution: joker.route.map(step => step.tap) },
        { alive: packed.tiles.map(() => 1), tray: [], moves: 0 }, { nodes: 1, ms: 500 });
      assert.equal(result.status, 'win', 'Joker guide at ' + level);
      assert.deepEqual(result.route, joker.route, 'Joker actions at ' + level);
      proof.push({ level, joker: joker.jokerDraft, reshaped: false, clock: packed.clock.n });
    } else {
      const checked = verifyShape(prepareBoard(board, witnesses), packed.tiles);
      assert.ok(checked, 'Packed pile and both losing choices at ' + level);
      const otherPhase = otherPhaseWitness(packed, checked.proved);
      proof.push({ level, reshaped: Boolean(shape.tiles), alternatives: row.options.length - 1,
        resemblance: Math.round(shape.resemblance * 1000) / 1000, clock: packed.clock.n, ...checked,
        ...(shape.method ? { method: shape.method } : {}),
        ...(shape.tiles ? { originalProvedClock: provedClocks.get(level), earlierClockCannotWin: true } : {}),
        ...(otherPhase ? { otherPhase } : {}) });
    }
  }

  const after = active.map((row, index) => ({ ...row, floor: selected[index].floor, tiles: selected[index].tiles ?? row.tiles }));
  const span = (data, low, high) => summarize(data.slice(low - referenceStart, high - referenceStart + 1));
  return {
    output: { ...table, levels },
    evidence: {
      summary: {
        reference250to349: span(active, 250, 349),
        previous: span(active, 350, 500),
        varied: span(after, 350, 500),
        varied350to449: span(after, 350, 449),
        varied401to500: span(after, 401, 500),
        reshaped: proof.filter(row => row.reshaped).length,
        withAlternatives: proof.filter(row => row.alternatives).length,
        candidates: proof.reduce((sum, row) => sum + (row.alternatives ?? 0), 0),
        recomposedShelves: proof.filter(row => row.method === 'recomposed shelves').length,
        catalogTemplates: templates.length,
        catalogFitted: proof.filter(row => row.method && row.method !== 'recomposed shelves').length,
        ordinary: proof.filter(row => row.proved).length,
        beforeAndAfter: proof.filter(row => row.proved?.some(part => part.afterClock) && row.proved.some(part => !part.afterClock)).length,
        additionalPhase: proof.filter(row => row.otherPhase).length,
        rejectedEarlierClock: rejected.filter(row => row.result === 'win').length,
        rejectedUnprovedClock: rejected.filter(row => row.result !== 'win').length,
        clockMax: Math.max(...proof.map(row => row.clock)),
        pinned: [...pinned],
        jokers: [...jokerByLevel.keys()],
      },
      slots: proof,
      rejectedClockCandidates: rejected,
    },
  };
}

if (require.main === module) {
  const [input, witnesses, guides, output, report] = process.argv.slice(2);
  assert.ok(report, 'Usage: diversify_range.js INPUT WITNESSES JOKER_GUIDES OUTPUT REPORT');
  assert.notEqual(require('node:path').resolve(input), require('node:path').resolve(output), 'Output must be a separate offline draft');
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const table = vm.runInNewContext(fs.readFileSync(input, 'utf8') + ';HARD_LEVELS');
  const result = build(table, read(witnesses), read(guides));
  fs.writeFileSync(output, '/* Offline 350–500 build with rechecked trap choices and varied piles. */\n' +
    'const HARD_LEVELS = ' + JSON.stringify(result.output) + ';\n');
  fs.writeFileSync(report, JSON.stringify(result.evidence, null, 2) + '\n');
  console.log(JSON.stringify(result.evidence.summary));
}

module.exports = { build, summarize };
