'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const H = require('../www/hard'), Honest = require('../tools/sim/honest/hard');
const { game } = require('../tools/sim/reorder_honest');
const load = name => vm.runInNewContext(fs.readFileSync(path.join(__dirname, name), 'utf8') + ';HARD_LEVELS');
const hash = r => crypto.createHash('sha256').update(JSON.stringify(r)).digest('hex');
module.exports = [
  { name: 'reorder honest: unchanged through 91, each existing 92+ board exactly once, clock-safe, large boards every tenth', cpu: true, async run(t) {
    // (levels 80-109 as they were before the clocks moved in 2.01: tools/sim/clock_ladder.js released(); the moved clocks are pinned by t_clock_rule.js)
    const before = load('../analysis/levels-before-reorder-92.js'), now = require('../tools/sim/clock_ladder').released(load('../www/levels-hard.js'));
    const liveTable = global.HARD_LEVELS; global.HARD_LEVELS = now;   // (Hard.designVersion reads the table: the released one here)
    try {
    const report = require('../analysis/reorder-92.json');
    t.eq(report.fingerprint, require('../tools/sim/reorder_honest').fingerprint, 'engine, profiles, baseline and independent sample configuration match the measurements');
    t.eq([now.from, now.aspect, now.cycleFrom], [before.from, before.aspect, before.cycleFrom], 'range and repetition retained');
    // from 250 the table holds hand-designed trap boards (1.69); the re-ordered boards that sat on 250-269 are retired
    const DESIGNED = now.designedFrom || Infinity, last = now.from + now.levels.length - 1;
    t.ok(now.levels.length >= before.levels.length, 'no level lost');
    t.eq([now.designedFrom, now.designedVersion, H.designVersion(249), H.designVersion(250), H.designVersion(last + 1)], [250, 9, now.v, 9, 13], 'designed levels and every repeat past the table use their own saved-game generation');
    t.eq(now.v, H.GENV, 'table and runtime generation agree');
    t.eq(report.moves.length, 178, 'all 92–269 boards covered');
    t.eq(new Set(report.moves.map(m => m.was)).size, 178, 'no reused source board');
    for (let lv = before.from; lv <= 91; lv++) {
      t.eq(now.levels[lv - now.from], before.levels[lv - before.from], 'unchanged level ' + lv);
      t.eq(H.designVersion(lv), before.v, 'unchanged saved-game generation ' + lv);
    }
    const previousBand = { true: -1, false: -1 };
    t.eq(report.moves.map(m => m.lv), Array.from({ length: 178 }, (_, i) => 92 + i), 'every destination present exactly once');
    for (const m of report.moves) {
      const r = now.levels[m.lv - now.from], old = before.levels[m.was - before.from];
      t.ok(m.was >= 92 && m.was <= 269, 'source within authorized range ' + m.lv);
      if (m.lv >= DESIGNED) continue;
      t.eq(hash(r), hash(old), 'whole packed board preserved ' + m.lv);
      t.eq(hash(r), m.hash, 'measurement identifies this board ' + m.lv);
      t.eq(r[0].length / 3 > 88, m.lv % 10 === 0, 'large-board placement ' + m.lv);
      t.ok(m.band >= previousBand[m.big], 'difficulty bands ordered within size class ' + m.lv);
      previousBand[m.big] = m.band;
      t.eq(H.designVersion(m.lv), now.v, 'changed range uses new saved-game generation ' + m.lv);
      t.eq(now.ratingModels[m.lv - now.from], m.was >= 106 ? 'strong' : 'focused', 'legacy rating retains its model ' + m.lv);
      t.eq(H.ratingModel(m.lv), now.ratingModels[m.lv - now.from], 'runtime reports the relocated rating model ' + m.lv);
      const d = Honest.unpack(m.was, old);
      t.ok(Honest.validSolution(game(m.was), d.solution), 'full solution survives reorder ' + m.lv);
      for (const phase of ['primary', 'validation']) for (const p of Object.values(m[phase])) {
        t.ok(0 <= p.first && p.first <= p.two && p.two <= p.four && p.four <= 1, 'valid cumulative chances ' + m.lv + ' ' + phase);
      }
    }
    t.ok(report.phases.primary.seed !== report.phases.validation.seed, 'validation seed independent of ranking');
    t.ok(report.phases.primary.runs >= 1200 && report.phases.validation.runs >= 600, 'sufficient independent chains');
    t.ok(report.comparison.validation.after.totalVariation < report.comparison.validation.before.totalVariation, 'ordering improves progression on independent simulations');
    for (let lv = last + 1; lv < last + 121; lv++) {
      const base = now.cycleFrom + (lv - now.cycleFrom) % (last - now.cycleFrom + 1);
      t.eq(H.ratingModel(lv), now.ratingModels[base - now.from], 'repeated board retains calibration label ' + lv);
    }
    } finally { global.HARD_LEVELS = liveTable; }
  } },
  { name: 'reorder honest: a generation-7 save of 91 or 92 restarts on the board with the moved clock (revision 14); progress and recordings retained', async run(t, { startLevel, sleep }) {
    const p = await t.phone({ state: { name: 'Daan', pid: 'test-reorder-save', level: 106,
      stars: { 91: 3, 92: 2 }, seenSp: { clock: 1, clockMoves: 1, ice: 1, lock: 1, gold: 1, joker: 1 } } });
    await startLevel(p, 91);
    await p.evaluate(() => { G.mv = 2; saveCur(); const c = JSON.parse(localStorage.getItem(CUR)); c.hv = 7; localStorage.setItem(CUR, JSON.stringify(c)); __mj.startLevel(91); });
    // (2.01: the clocks of 80-109 moved, tools/sim/clock_ladder.js; a game saved on the old clock starts again)
    t.eq(await p.evaluate(() => [G.mv, JSON.parse(localStorage.getItem(CUR)).hv]), [0, 14], 'a 91 saved on the old clock starts again on the new one');
    await p.evaluate(() => { localStorage.removeItem(CUR); __mj.startLevel(92); });
    const fresh = await p.evaluate(async () => { await flushReplay(); return { moves: G.mv, id: G.rp.id }; });
    await sleep(400);
    const recording = require('../tools/replays').readReplay(p.db.get('replays/test-reorder-save/' + fresh.id));
    t.eq([fresh.moves, recording.initial && recording.initial.gen], [0, 14], 'new 92 and stored replay identify the board with the moved clock');
    await p.evaluate(() => { G.mv = 2; saveCur(); const c = JSON.parse(localStorage.getItem(CUR)); c.hv = 7; localStorage.setItem(CUR, JSON.stringify(c)); __mj.startLevel(92); });
    t.eq(await p.evaluate(() => G.mv), 0, 'old numbered board cannot resume as new 92');
    await p.evaluate(() => { G.mv = 2; saveCur(); __mj.startLevel(92); });
    t.eq(await p.evaluate(() => G.mv), 2, 'new generation resumes normally');
    t.eq(await p.evaluate(() => [S.level, S.stars[91], S.stars[92]]), [106, 3, 2], 'no reset of level or completed stars');
    t.eq(await p.evaluate(() => Hard.ratingModel(92)), require('../analysis/reorder-92.json').moves[0].was >= 106 ? 'strong' : 'focused', 'correct calibration label after relocation');
    await p.evaluate(() => {
      localStorage.removeItem(CUR); __mj.startLevel(92);
      for (const i of Hard.get(92).solution) { __mj.onTap(i); if (G.alive[i]) __mj.onTap(i); }
    });
    await sleep(5000);
    t.ok(await p.evaluate(() => G.done && S.stars[92] > 0), 'relocated board also wins through the actual game rules and animations');
  } },
];
