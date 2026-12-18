'use strict';
/* Help with the alarm clock on the level itself (js/features/clock/clock.js, from 2.01): the start card on a player's
   first clock levels, the sheet after a tap on a clock tile she cannot take, the ring message with "show me where to
   begin" (the hand walks the level's stored solution, only when she asks), and the calm clock (extra moves, offered
   after the third ring on one level, costs the third star). */
const seen = { gold: 1, joker2: 1, ice: 1, lock: 1, trayPair: 1, clock: 1, clockMoves: 1 };
// the help is for grandmas and grandpas only (the oma/opa mark)
const gran = { oma70: true, gp: 'oma' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const drain = async p => { await p.evaluate(() => flushLog()); await p.waitForFunction(() => !flushing && !readQ().length); };
const plain = (p, key, ...a) => p.evaluate(([key, a]) => tx(key, ...a).replace(/<[^>]+>/g, ''), [key, a]);
// the clock rings: one move left, a free tile that is not the clock goes
const ring = async p => {
  await p.evaluate(() => { const i = G.tiles.findIndex((t, i) => i !== G.clock.i && G.alive[i] && !G.down[i] && canTake(i)); if (i < 0) throw Error('no free tile'); G.clock.n = G.mv + 1; onTap(i); });
  await sleep(1000);
};
const sheetOk = p => p.evaluate(() => {
  const b = $('#modalBox').getBoundingClientRect(), c = G.tiles[G.clock.i].el.getBoundingClientRect();
  const apart = c.bottom <= b.top + 6 || c.top >= b.bottom - 6;
  return [$('#modalBox').classList.contains('sheet'), b.left >= 0 && b.right <= innerWidth + 0.5 && b.top >= -0.5 && b.bottom <= innerHeight + 0.5, $('#modalBox').scrollHeight <= $('#modalBox').clientHeight + 1, apart];
});

module.exports = [
  { name: 'clock help: only grandmas and grandpas get it; everyone else on the steep route sees the bare clock with its number (no card, no hand, no rims, no sheet on a tap; the word only on their first five clock levels)', async run(t, { modal }) {
    const look = p => p.evaluate(() => ({ badge: $('#clockBadge').textContent, left: clockLeft(), on: onClock().length, rims: G.tiles.filter(t => t.el.classList.contains('on-clock')).length, hands: document.querySelectorAll('.board-hand').length, intro: !!G.introducing }));
    const tapClock = async p => { await p.evaluate(() => { clockTapped(); }); await sleep(600); };
    // level 90 has a tile on the clock; 81 is a first clock level (ckCards 0: the card would come)
    for (const [who, extra, help] of [['a steep player', {}, false], ['a steep player with the calm clock', { calm: true, calmSeen: true }, false], ['a player who said no to the 70 question', { oma70: false }, false],
      ['a grandma (mark)', { oma70: true, gp: 'oma' }, true], ['a grandpa (mark)', { oma70: true, gp: 'opa' }, true], ['a name that starts with Oma', { name: 'Oma Riet' }, true]]) {
      const p = await t.phone({ state: { name: 'Daan', pid: 'test-clock-who', level: 95, sunSeen: true, ckCards: 0, seenSp: seen, theme: 'sunflower', bg: 'sunfield', ...extra } });
      await p.evaluate(() => { clearCur(); startLevel(81); });
      await p.waitForFunction(() => G && G.key === 'L81' && !$('#buildMsg')); await sleep(700);
      let m = await modal(p);
      t.eq(!!(m && m.buttons.includes('ckGo')), help, `${who}: the start card on a first clock level`, m);
      if (m) { await p.evaluate(() => $('#ckGo').click()); await sleep(200); }
      await p.evaluate(() => { clearCur(); startLevel(90); });
      await p.waitForFunction(() => G && G.key === 'L90' && !$('#buildMsg')); await sleep(700);
      if (await modal(p)) { await p.evaluate(() => $('#ckGo').click()); await sleep(200); }
      const s = await look(p);
      if (!t.ok(s.on > 0, 'level 90: a tile lies on the clock')) return;
      const icon = extra.calm ? '🌤️' : '⏰';
      t.eq([s.badge, s.rims, s.hands], [icon + s.left + (help ? 'zetten' : ''), help ? s.on : 0, 0], `${who}: the counter and the rims`);
      await tapClock(p);
      m = await modal(p);
      t.eq(!!m, help, `${who}: a tap on the covered clock tile`, m);
      if (m) await p.evaluate(() => closeModal());
      // a move later it is still so (the badge is drawn again on every move)
      await p.evaluate(() => onTap(G.tiles.findIndex((t, i) => i !== G.clock.i && G.alive[i] && !G.down[i] && canTake(i)))); await sleep(500);
      const s2 = await look(p);
      t.eq([s2.badge, s2.rims], [icon + s2.left + (help ? (s2.left === 1 ? 'zet' : 'zetten') : ''), help ? s2.on : 0], `${who}: after a move`);
      t.eq(p.errors, [], 'no browser errors');
    }
    // the word alone stays for everyone while the clock is new: the first five clock levels (81-85), then it goes
    for (const [level, word] of [[81, true], [85, true], [86, false]]) {
      const p = await t.phone({ state: { name: 'Daan', pid: 'test-clock-word', level, sunSeen: true, ckCards: 0, seenSp: seen } });
      await p.evaluate(() => { clearCur(); startLevel(81); });
      await p.waitForFunction(() => G && G.key === 'L81' && !$('#buildMsg')); await sleep(700);
      const s = await look(p);
      t.eq([await modal(p), s.badge, s.rims, s.hands], [null, '⏰' + s.left + (word ? 'zetten' : ''), 0, 0], `a steep player at level ${level}: ${word ? 'the word, nothing else' : 'the bare number'}`);
    }
  }},
  { name: 'clock help: the start card shows where the clock lies on a player\'s first five clock levels, once per level, and never covers the clock tile', async run(t, { click, modal }) {
    for (const [lang, size] of [['nl', [320, 568]], ['en', [390, 820]]]) {
      const pid = 'test-clock-card-' + lang;
      const p = await t.phone({ size, state: { name: 'Daan', pid, level: 95, sunSeen: true, lang, theme: 'sunflower', bg: 'sunfield', ckCards: 0, seenSp: seen, ...gran } });
      let shown = 0;
      for (const lv of [81, 82, 83, 84, 85, 86]) {
        await p.evaluate(lv => { clearCur(); startLevel(lv); }, lv);
        await p.waitForFunction(lv => G && G.key === 'L' + lv && !$('#buildMsg'), lv); await sleep(700);
        const m = await modal(p);
        if (lv === 86) { t.eq([m, await p.evaluate(() => G.introducing)], [null, false], 'the sixth clock level starts without the card ' + lang); break; }
        if (!t.ok(m && m.buttons.includes('ckGo'), `level ${lv}: the start card ${lang}`, m)) break;
        shown++;
        const st = await p.evaluate(() => ({ n: onClock().length, st: clockState(), left: clockLeft(), intro: G.introducing, hand: G.handAt === G.clock.i && document.querySelectorAll('.board-hand').length, rims: G.tiles.filter(t => t.el.classList.contains('on-clock')).length }));
        t.eq([st.intro, st.hand, st.rims], [true, 1, st.n], `the level waits, a hand is on the clock tile, the tiles on it have the rim (${lv} ${lang})`);
        t.eq(m.title, '⏰ ' + await plain(p, 'clk_cardTitle'), 'title ' + lang);
        t.ok(m.text.includes(await plain(p, 'clk_' + st.st, st.n)) && m.text.includes(await plain(p, st.st === 'free' ? 'clk_within' : 'clk_have', st.left)), `the sentence says what lies on the clock and the moves (${lv} ${lang})`, m.text);
        t.eq(await sheetOk(p), [true, true, true, true], `a sheet inside the screen, nothing scrolls, the clock tile stays in view (${lv} ${lang})`);
        t.eq(await p.evaluate(() => { handleBack(); return modalFree(); }), false, 'the back button does not skip it');
        await p.evaluate(() => onTap(G.tiles.findIndex((t, i) => canTake(i)))); 
        t.eq(await p.evaluate(() => G.mv), 0, 'nothing can be taken behind the card');
        await click(p, '#ckGo'); await sleep(200);
        t.eq(await p.evaluate(() => [modalFree(), G.introducing, document.querySelectorAll('.board-hand').length, S.ckCards, S.ckCardKey]), [true, false, 0, shown, 'L' + lv], `the button starts the level and the card is counted (${lv} ${lang})`);
        if (lv === 81) {
          await p.evaluate(() => restart()); await sleep(600);
          t.eq(await modal(p), null, 'a new try of the same level: not again');
        }
      }
      await drain(p);
      t.eq(p.db.plays(pid).filter(e => e.k === 'help_msg' && e.topic === 'clockCard').map(e => e.why), Array(5).fill('start'), 'the dashboard sees each card ' + lang);
      t.eq(p.errors, [], 'no browser errors');
    }
  }},
  { name: 'clock help: a tap on a covered clock tile opens the sheet with what it needs; a tap beside it plays on; a free clock tile is simply taken', async run(t, { startLevel, modal }) {
    const p = await t.phone({ state: { name: 'Daan', pid: 'test-clock-tap', level: 95, sunSeen: true, seenSp: seen, ...gran } });
    await startLevel(p, 90);
    const n = await p.evaluate(() => onClock().length);
    if (!t.ok(n > 0, 'level 90: a tile lies on the clock')) return;
    const c = await p.evaluate(() => { const r = G.tiles[G.clock.i].el.getBoundingClientRect(), br = $('#board').getBoundingClientRect();
      // a point of the clock tile that shows (no tile above it under the finger)
      for (let y = r.top + 3; y < r.bottom; y += 4) for (let x = r.left + 3; x < r.right; x += 4) if (pickTile(x, y) === G.clock.i) return [x, y];
      return null; });
    if (t.ok(c, 'a part of the clock tile shows')) await p.mouse.click(c[0], c[1]); else await p.evaluate(() => onTap(G.clock.i));
    await sleep(800);
    const m = await modal(p);
    t.ok(m && m.buttons.includes('ckGo') && m.text.includes(await plain(p, 'clk_on', n)), 'the sheet says how many tiles lie on it', m);
    t.eq(await sheetOk(p), [true, true, true, true], 'the sheet leaves the clock tile in view');
    t.eq(await p.evaluate(() => [G.mv, G.tray.length, G.introducing, G.handAt === G.clock.i]), [0, 0, false, true], 'nothing is taken, no move is counted, the hand shows the tile');
    const beside = await p.evaluate(() => { const b = $('#modalBox').getBoundingClientRect(); return [innerWidth / 2, b.top > innerHeight - b.bottom ? b.top / 2 : (b.bottom + innerHeight) / 2]; });
    await p.mouse.click(beside[0], beside[1]); await sleep(200);
    t.eq(await p.evaluate(() => [modalFree(), document.querySelectorAll('.board-hand').length]), [true, 0], 'a tap beside the sheet closes it');
    // a free clock tile: taken like any tile
    await p.evaluate(() => { for (const j of onClock()) { G.alive[j] = 0; G.tiles[j].el.classList.add('hidden'); } for (const j of [...G.nb.left[G.clock.i], ...G.nb.right[G.clock.i]]) { G.alive[j] = 0; G.tiles[j].el.classList.add('hidden'); } clockBadge(); });
    t.eq(await p.evaluate(() => [clockState(), G.tiles.filter(t => t.el.classList.contains('on-clock')).length]), ['free', 0], 'nothing on it: free, no rims left');
    await p.evaluate(() => { const i = G.clock.i; if (G.down[i]) onTap(i); onTap(i); }); await sleep(600);
    t.eq([await p.evaluate(() => clockOn()), await modal(p)], [false, null], 'the free clock tile is taken, no sheet');
    // "show me where to start" on the sheet, before a single lost try: the hand follows the level's stored solution from where she is
    await p.evaluate(() => clearCur()); await startLevel(p, 90);
    const try0 = await p.evaluate(() => G.attempt);
    await p.evaluate(() => onTap(G.clock.i)); await sleep(800);
    t.ok((await modal(p)).buttons.includes('ckShow'), 'nothing taken yet: the sheet offers to show where to start');
    await p.evaluate(() => $('#ckShow').click()); await sleep(500);
    const g = await p.evaluate(() => [modalFree(), !!G.guide, G.handAt === G.guide.path[0], G.mv, G.attempt, canTake(G.handAt)]);
    t.eq(g, [true, true, true, 0, try0, true], 'the hand points at the first tile of the way, on the same try, nothing restarted');
    await p.evaluate(() => onTap(G.handAt)); await sleep(700);
    t.eq(await p.evaluate(() => [G.mv, !G.guide || G.handAt === G.guide.path[G.guide.k]]), [1, true], 'she takes it: the hand moves on');
    await p.evaluate(() => { G.guide = null; boardHandOff(); if (clockOn()) onTap(G.clock.i); }); await sleep(800);
    const later = await modal(p);
    t.ok(!later || !later.buttons.includes('ckShow'), 'after her first move the sheet no longer offers it (the way is told from the start; the ring message offers it again)', later);
    await p.evaluate(() => { if (!modalFree()) closeModal(); boardHandOff(); });
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'clock help: the ring message says what lay on the clock; "show me where to begin" restarts with a hand on the stored solution up to the clock', async run(t, { startLevel, click, modal }) {
    const pid = 'test-clock-ring';
    const p = await t.phone({ size: [360, 640], state: { name: 'Daan', pid, level: 95, sunSeen: true, seenSp: seen } });
    await startLevel(p, 90);
    const n = await p.evaluate(() => onClock().length);
    await ring(p);
    let m = await modal(p);
    t.eq([m.title, m.buttons], ['⏰ ' + await plain(p, 'clockTitle'), ['sRetry', 'sShow', 'sMenu']], 'the clock rang: try again, show me, menu');
    t.ok(m.text.includes(await plain(p, 'clk_rang_on', n)), 'it says how many tiles still lay on the clock', m.text);
    t.eq((await sheetOk(p)).slice(0, 3), [true, true, true], 'a sheet inside the screen, nothing scrolls');
    t.eq(await p.evaluate(() => [document.querySelectorAll('.board-hand').length, !!G.guide]), [0, false], 'nothing points by itself');
    await click(p, '#sShow'); await sleep(900);
    const g = await p.evaluate(() => ({ path: G.guide && G.guide.path, hand: G.handAt, mv: G.mv, free: modalFree(), ck: G.clock.i, sol: G.o.spec.made.solution }));
    if (!t.ok(g.path && g.free && g.mv === 0, 'the level starts again with a route', g)) return;
    t.eq([g.hand, g.path.includes(g.ck), JSON.stringify(g.sol.slice(0, g.path.length)) === JSON.stringify(g.path)], [g.path[0], true, true], 'the hand is on the first tile of the level\'s own solution, which reaches the clock tile');
    // another free tile first: the hand stays where it was
    const other = await p.evaluate(() => G.tiles.findIndex((t, i) => !G.guide.path.includes(i) && G.alive[i] && !G.down[i] && canTake(i)));
    if (other >= 0) { await p.evaluate(i => onTap(i), other); await sleep(500); t.eq(await p.evaluate(() => [G.handAt, !!G.guide]), [g.path[0], true], 'her own move: the hand waits on its tile'); await p.evaluate(() => restart()); await sleep(600); await p.evaluate(() => clockGuide()); }
    // follow the hand
    const walked = [];
    for (let k = 0; k < 30 && await p.evaluate(() => !!G.guide); k++) { const i = await p.evaluate(() => G.handAt); walked.push(i); await p.evaluate(i => { if (G.down[i] && G.peek !== i) onTap(i); if (G.alive[i]) onTap(i); }, i); await sleep(450); }
    t.eq(walked, g.path, 'the hand walks the route tile by tile');
    t.eq(await p.evaluate(() => [clockOn(), G.tray.length <= 1, document.querySelectorAll('.board-hand').length, G.done, modalFree()]), [false, true, 0, false, true], 'the clock tile is gone in time, the tray is nearly empty, the hand is gone: the rest is hers');
    await drain(p);
    t.eq(p.db.plays(pid).filter(e => e.k === 'guide').length, 2, 'the dashboard sees that she asked the way');
    t.eq(p.db.plays(pid).filter(e => e.k === 'help_msg').length, 0, 'the ring message itself is not logged as an explanation (1.62)');
    t.eq(p.db.plays(pid).filter(e => e.k === 'end' && e.ck).map(e => e.on), [n], 'the lost try says how many tiles lay on the clock');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'clock help: every stored solution leads the hand to the clock tile in time (all clock levels)', async run(t) {
    const p = await t.phone({ state: { name: 'Daan', pid: 'test-clock-routes', level: 400, sunSeen: true, seenSp: seen } });
    const [bad, seenN] = await p.evaluate(async () => {
      const bad = []; let seenN = 0;
      for (let lv = RULES.hard.clockFrom; lv < 350; lv++) {
        clearCur(); startLevel(lv);
        for (let k = 0; k < 200 && (!G || G.key !== 'L' + lv || $('#buildMsg')); k++) await new Promise(r => setTimeout(r, 20));
        if (!G.clock) continue;
        seenN++;
        const r = clockRoute();
        if (!r) { bad.push([lv, 'no route']); continue; }
        // play the route with the game's own rules
        const alive = Uint8Array.from(G.alive), tray = [], at = r.indexOf(G.clock.i);
        let ok = at >= 0 && at < G.clock.n;
        for (const i of r) { if (!ok) break; ok = !!alive[i] && (obRules() ? Layouts.takeable(i, alive, G.nb, obRules(), G.alive) : Layouts.isFree(i, alive, G.nb)); alive[i] = 0; const q = tray.indexOf(faceOf(i)); if (q >= 0) tray.splice(q, 1); else tray.push(faceOf(i)); if (tray.length >= SLOTS) ok = false; }
        if (!ok) bad.push([lv, 'breaks a rule']); else if (tray.length > 1 && r.length < at + 9) bad.push([lv, 'tray ' + tray.length]);
      }
      return [bad, seenN];
    });
    t.ok(seenN >= 250, 'the clock levels were looked at', seenN);
    t.eq(bad, [], 'each route is legal, takes the clock tile before its number, and ends with a nearly empty tray');
  }},
  { name: 'calm clock: offered after the third ring on one level; five moves more, a green counter, no third star; switched in the sheet and in Settings; the ordinary clock is offered back after three first-try wins', async run(t, { startLevel, click, modal }) {
    const pid = 'test-calm';
    const p = await t.phone({ state: { name: 'Daan', pid, level: 95, sunSeen: true, seenSp: seen } });
    await startLevel(p, 83);
    const base = await p.evaluate(() => G.clock.n);
    for (let k = 1; k <= 3; k++) {
      await ring(p);
      const m = await modal(p);
      if (k < 3) { t.eq(m.buttons, ['sRetry', 'sShow', 'sMenu'], `ring ${k}: the ordinary message`); await click(p, '#sRetry'); await sleep(800); }
      else t.eq([m.buttons, m.title], [['calmYes', 'calmNo'], '⏰ ' + await plain(p, 'calmTitle')], 'ring 3: the calm clock is offered');
    }
    t.ok(await p.evaluate(() => !!$('#modalBox .pf .pf-in') && $('#modalBox').scrollHeight <= $('#modalBox').clientHeight + 1), 'the offer shows the PERFECT badge and fits');
    await click(p, '#calmNo'); await sleep(200);
    // (2.02, features/loss/loss.js: from the 3rd loss on a steep level the two quiet ways out sit below its own buttons)
    t.eq([(await modal(p)).buttons, await p.evaluate(() => !!S.calm)], [['sRetry', 'sShow', 'lxSun', 'lxDaily', 'sMenu'], false], 'no: the ordinary message with the ways out, nothing changes');
    await click(p, '#sRetry'); await sleep(800);
    await ring(p);
    t.eq((await modal(p)).buttons, ['sRetry', 'sShow', 'lxSun', 'lxDaily', 'sMenu'], 'ring 4: not offered again on this level');
    await click(p, '#sRetry'); await sleep(800);
    // another level: three rings again, now yes
    await startLevel(p, 84);
    const base84 = await p.evaluate(() => G.clock.n);
    for (let k = 1; k <= 3; k++) { await ring(p); if (k < 3) { await click(p, '#sRetry'); await sleep(800); } }
    await click(p, '#calmYes'); await sleep(900);
    let s = await p.evaluate(() => ({ calm: S.calm, ck: G.clock, mv: G.mv, badge: $('#clockBadge').textContent, cls: $('#clockBadge').classList.contains('calm'), stars: starsFor(G), free: modalFree(), bg: getComputedStyle($('#clockBadge')).backgroundImage }));
    t.eq([s.calm, s.ck.n, s.ck.calm, s.mv, s.free], [true, base84 + 5, 1, 0, true], 'yes: the level starts again with five moves more');
    t.eq([s.badge, s.cls, /69, 210, 138/.test(s.bg), s.stars], ['🌤️' + (base84 + 5), true, true, 2], 'a green counter with the sun; this try gives at most two stars');
    // saved and resumed: still calm
    await p.evaluate(() => { saveCur(); show('home'); startLevel(84); }); await sleep(900);
    t.eq(await p.evaluate(() => [G.clock.n, G.clock.calm]), [base84 + 5, 1], 'a resumed level keeps its calm clock (no second bonus)');
    // Settings: off, a new try has the ordinary clock
    await p.evaluate(() => openSettings());
    t.ok(await p.evaluate(() => !!$('#modalBox .tog[data-k="calm"].on')), 'Settings has the calm clock switch, on');
    await click(p, '#modalBox .tog[data-k="calm"]'); await p.evaluate(() => closeModal());
    await p.evaluate(() => restart()); await sleep(700);
    t.eq(await p.evaluate(() => [S.calm, G.clock.n, !!G.clock.calm, $('#clockBadge').classList.contains('calm'), starsFor(G)]), [false, base84, false, false, 3], 'switched off in Settings: the ordinary clock, three stars possible');
    // the sheet on the clock tile switches it on in the middle of a try
    await p.evaluate(() => { onTap(G.tiles.findIndex((t, i) => i !== G.clock.i && G.alive[i] && !G.down[i] && canTake(i))); }); await sleep(500);
    await p.evaluate(() => clockCard(false));
    t.ok((await modal(p)).buttons.includes('ckCalm'), 'the sheet has the switch');
    await click(p, '#ckCalm'); await sleep(200);
    t.eq(await p.evaluate(() => [S.calm, G.clock.n, G.clock.calm, G.mv, modalFree()]), [true, base84 + 5, 1, 1, true], 'on at once: five moves more in this try');
    // three levels won at the first try: the ordinary clock is offered back before the next clock level
    await p.evaluate(() => { S.calm = true; S.calmWins = 3; clearCur(); startLevel(85); }); await sleep(900);
    let m = await modal(p);
    t.eq([m && m.buttons, await p.evaluate(() => G.introducing)], [['calmBackYes', 'calmBackNo'], true], 'the ordinary clock is offered back before the level');
    await click(p, '#calmBackNo'); await sleep(200);
    t.eq(await p.evaluate(() => [S.calm, S.calmWins, S.calmAsk, !!G.clock.calm, G.introducing, modalFree()]), [true, 0, 6, true, false, true], 'no: she keeps it, and is asked later (after six)');
    await p.evaluate(() => { S.calmWins = 6; clearCur(); startLevel(86); }); await sleep(900);
    const base86 = await p.evaluate(() => G.clock.n - 5);
    await click(p, '#calmBackYes'); await sleep(200);
    t.eq(await p.evaluate(() => [S.calm, G.clock.n, !!G.clock.calm, G.introducing, starsFor(G)]), [false, base86, false, false, 3], 'yes: this level already has the ordinary clock');
    await drain(p);
    t.eq(p.db.plays(pid).filter(e => e.k === 'calm').map(e => [e.on, e.why]), [[1, 'offer'], [0, 'settings'], [1, 'card'], [0, 'nudge']], 'the dashboard sees every switch');
    t.eq(p.errors, [], 'no browser errors');
  }},
  { name: 'calm clock: a level won with it counts, with two stars and the line about the ordinary clock; a first-try win is counted', async run(t, { startLevel, modal }) {
    const p = await t.phone({ state: { name: 'Daan', pid: 'test-calm-win', level: 83, sunSeen: true, calm: true, seenSp: seen } });
    await startLevel(p, 83);
    t.eq(await p.evaluate(() => [G.clock.calm, $('#clockBadge').classList.contains('calm')]), [1, true], 'the calm clock is on from the start');
    const path = await p.evaluate(() => G.o.spec.made.solution);
    await p.evaluate(path => { for (const i of path) { if (!G.alive[i]) continue; if (G.down[i] && G.peek !== i) onTap(i); if (G.alive[i]) onTap(i); } }, path);
    await p.waitForFunction(() => !modalFree() && !!$('#wPerfect'), null, { timeout: 20000 });
    await sleep(2600);
    const w = await p.evaluate(() => ({ level: S.level, stars: mainLevelStars(83), perfect: $('#wPerfect').textContent, text: $('#modalBox').innerText, wins: S.calmWins }));
    t.eq([w.level, w.stars, w.perfect, w.wins], [84, 2, '', 1], 'the level is won with two stars, no PERFECT, and counted as a first-try win');
    t.ok(w.text.includes(await plain(p, 'calmStars')), 'the win screen says how to earn the third star', w.text);
    t.eq(p.errors, [], 'no browser errors');
  }},
];
