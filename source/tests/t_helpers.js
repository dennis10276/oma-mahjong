/* The two board helpers beside the tray: Spieken (peek) and Steen terugleggen (undo). */
'use strict';
const STATE = { name: 'Daan', pid: 'test-helpers', level: 84, sunSeen: true, econV: 2, peekStock: 2, undoStock: 2 };
const LEVEL = 84;   // has face-down tiles
// take one free face-up tile into the tray (not the twin of a tray tile) and wait until it has landed
async function trayOne(p, sleep) {
  const i = await p.evaluate(() => { const G = __mj.G; return G.tiles.findIndex((_, i) => G.alive[i] && !G.down[i] && __mj.G && document.querySelector(`#board .tile[data-i="${i}"]`) && !document.querySelector(`#board .tile[data-i="${i}"]`).classList.contains('blocked') && !G.tray.some(t => G.tiles[t].face === G.tiles[i].face)); });
  await p.evaluate(i => __mj.onTap(i), i); await sleep(900);
  return i;
}
const backs = p => p.evaluate(() => document.querySelectorAll('#board .tile.back').length);
// Tiles on the board that hang in the air: alive, in the pile (not put beside it) and not carried over their whole face by
// tiles of the layer below. A real pile has none (rule: every upper tile rests wholly on tiles below).
const floating = p => p.evaluate(() => {
  const G = __mj.G, on = (t, cx, cy) => cx >= t.x && cx < t.x + 2 && cy >= t.y && cy < t.y + 2;
  return G.tiles.map((u, i) => i).filter(i => {
    const u = G.tiles[i];
    if (!G.alive[i] || u.parked || !u.z) return false;
    return ![[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => G.tiles.some((t, j) => G.alive[j] && !t.parked && t.z === u.z - 1 && on(t, u.x + dx, u.y + dy)));
  });
});
// Levels 124 and 125 (a player saw a floating bicycle there, 2026-12-18): a free, face-up, plain tile on top of others goes
// to the tray, then the tiles under it that carry nothing else leave the board (as if taken in the next moves). The tile
// with the most such carriers is picked (two of its four on both levels). Returns [tile, carriers gone].
async function upperToTray(p, sleep) {
  const [a, gone] = await p.evaluate(() => {
    const G = __mj.G, ob = G.ob || {}, has = (x, i) => [...(x || [])].includes(i);
    const special = i => G.gold.has(i) || (G.clock && G.clock.i === i) || has(ob.locks, i) || has(ob.keys, i) || (ob.need || ob.left || {})[i];
    let best = [-1, []];
    G.tiles.forEach((A, a) => {
      if (!A.z || !G.alive[a] || G.down[a] || special(a) || !__mj.Layouts.isFree(a, G.alive, G.nb)) return;
      const lone = G.tiles.map((t, j) => j).filter(j => G.tiles[j].z === A.z - 1 && Math.abs(G.tiles[j].x - A.x) < 2 && Math.abs(G.tiles[j].y - A.y) < 2
        && G.nb.above[j].every(k => k === a || !G.alive[k]) && !special(j));
      if (lone.length > best[1].length) best = [a, lone];
    });
    return best;
  });
  await p.evaluate(a => __mj.onTap(a), a); await sleep(900);
  await p.evaluate(gone => { for (const j of gone) { __mj.G.alive[j] = 0; __mj.G.tiles[j].el.classList.add('hidden'); } }, gone);
  return [a, gone];
}
async function putBack(p, click, sleep, i) {
  await click(p, '#btnUndo'); await click(p, '#hYes'); await sleep(200);
  await p.evaluate(i => document.querySelectorAll('#tray .slot')[__mj.G.tray.indexOf(i)].querySelector('.tmini').click(), i); await sleep(400);
}
// the tile lies on the table beside the pile: its picture overlaps no other tile on the board
const besidePile = (p, i) => p.evaluate(i => {
  const G = __mj.G, R = el => el.getBoundingClientRect(), a = R(G.tiles[i].el);
  return G.tiles.every((t, j) => j === i || !G.alive[j] || (b => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)(R(t.el)));
}, i);
module.exports = [
  {
    name: 'Spieken turns every face-down tile for 4 s and back',
    async run(t, { startLevel, click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: STATE });
      await startLevel(p, LEVEL); await sleep(1800);
      const before = await p.evaluate(() => ({ back: document.querySelectorAll('#board .tile.back').length, down: [...__mj.G.down].join('') }));
      t.ok(before.back > 0, 'the level has face-down tiles', before);
      await click(p, '#btnPeek'); await sleep(150);
      t.ok(await p.evaluate(() => /Spieken\?/.test(document.querySelector('#modalBox h2').textContent)), 'the ask popup says Spieken?');
      t.eq(await p.evaluate(() => __mj.S.peekStock), 2, 'asking spends nothing');
      await click(p, '#hYes'); await sleep(300);
      t.eq(await backs(p), 0, 'no face-down tile is shown face-down');
      t.eq(await p.evaluate(() => [document.querySelectorAll('#board .tile.peeked').length, __mj.S.peekStock, __mj.G.rescued, document.querySelector('#btnPeek span').textContent, document.querySelector('#btnPeek').classList.contains('armed')]), [before.back, 1, true, '4', true], 'peeked, one token spent, no Perfect, countdown 4 with the armed look');
      await sleep(4300);
      t.eq(await backs(p), before.back, 'face-down again after 4 s');
      t.eq(await p.evaluate(() => [[...__mj.G.down].join(''), document.querySelector('#btnPeek span').textContent, document.querySelectorAll('#board .tile.peeked').length]), [before.down, '👁️', 0], 'G.down unchanged, icon back, nothing peeked');
      await p.evaluate(() => flushLog());
      t.ok(p.db.plays('test-helpers').some(e => e.k === 'peek_use'), 'peek_use reaches the play log');
      t.eq(p.errors, [], 'no page error');
    },
  },
  {
    name: 'second Spieken in the same try shows the toast and spends nothing; after restart it works again',
    async run(t, { startLevel, click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: STATE });
      await startLevel(p, LEVEL); await sleep(1800);
      await click(p, '#btnPeek'); await click(p, '#hYes'); await sleep(4400);
      await click(p, '#btnPeek'); await sleep(150);
      t.ok(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden')), 'no popup');
      t.ok(await p.evaluate(() => /1 keer per poging/.test(document.querySelector('#gameMsg').innerText)), 'the toast says once per try');
      t.eq(await p.evaluate(() => [__mj.S.peekStock, document.querySelector('#btnPeek').classList.contains('used')]), [1, true], 'nothing spent, button marked used');
      await p.evaluate(() => __mj.restart()); await sleep(1800);
      await click(p, '#btnPeek'); await sleep(150);
      t.ok(await p.evaluate(() => /Spieken\?/.test(document.querySelector('#modalBox h2').textContent)), 'after restart the ask popup shows again');
      await click(p, '#hYes'); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.peekStock, document.querySelectorAll('#board .tile.peeked').length > 0]), [0, true], 'the second try peeks');
      await sleep(4400);
      // stock 0 and this week's free one already taken: a popup says Monday, its button opens the shop on Hulpen
      await p.evaluate(() => { ensureWeek(); __mj.S.wk.freePeek = true; });
      await p.evaluate(() => __mj.restart()); await sleep(1800);
      await click(p, '#btnPeek'); await sleep(300);
      t.ok(await p.evaluate(() => /maandag/.test(document.querySelector('#modalBox').innerText) && !!document.querySelector('#hShop')), 'no stock, free one taken: the popup says every Monday 1 free');
      await click(p, '#hShop'); await sleep(300);
      t.eq(await p.evaluate(() => [document.querySelector('#shop').classList.contains('active'), document.querySelector('#shop .shop-tabs button.on').textContent]), [true, 'Hulpen'], 'its button opens the shop on Hulpen');
      t.eq(p.errors, [], 'no page error');
    },
  },
  {
    name: 'helper used up with the weekly free one still waiting: the popup says so and takes it right there',
    async run(t, { startLevel, click, sleep }) {
      // Gerda (2026-11-28): after her last Spieken a second tap only said "once per attempt"
      const p = await t.phone({ size: [392, 785], state: { ...STATE, peekStock: 1 } });
      await startLevel(p, LEVEL); await sleep(1800);
      t.ok(await p.evaluate(() => ShopEconomy.peekStatus(__mj.S).canClaimFree), 'this week\'s free one is not taken yet');
      await click(p, '#btnPeek'); await click(p, '#hYes'); await sleep(4400);
      await click(p, '#btnPeek'); await sleep(200);
      const m = await p.evaluate(() => ({ h: document.querySelector('#modalBox h2').textContent, txt: document.querySelector('#modalBox').innerText, take: !!document.querySelector('#hTake') }));
      t.ok(/op/.test(m.h) && /laatste/.test(m.txt) && /1 gratis/.test(m.txt) && m.take, 'says it is used up, that this try used the last one, and that 1 free waits', m);
      await click(p, '#hTake'); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.peekStock, __mj.G.peekUsed, ShopEconomy.peekStatus(__mj.S).canClaimFree, document.querySelector('#modal').classList.contains('hidden')]), [1, 1, false, true], 'the free one is taken, this try still used its one');
      t.ok(await p.evaluate(() => /volgende poging/.test(document.querySelector('#gameMsg').innerText)), 'the toast says: use it in the next try');
      // a new try with no stock and the free one waiting: take it, then the normal ask popup
      await p.evaluate(() => { __mj.S.peekStock = 0; __mj.S.wk.freePeek = false; });
      await p.evaluate(() => __mj.restart()); await sleep(1800);
      await click(p, '#btnPeek'); await sleep(200);
      t.ok(await p.evaluate(() => !!document.querySelector('#hTake') && !/laatste/.test(document.querySelector('#modalBox').innerText)), 'new try, no stock: offers the free one (no "last one" line)');
      await click(p, '#hTake'); await sleep(300);
      t.ok(await p.evaluate(() => /Spieken\?/.test(document.querySelector('#modalBox h2').textContent)), 'after taking it, the normal Spieken? question');
      t.eq(await p.evaluate(() => __mj.S.peekStock), 1, 'stock 1, nothing spent yet');
      t.eq(p.errors, [], 'no page error');
    },
  },
  {
    name: 'Steen terugleggen puts the tapped tray tile back and spends one',
    async run(t, { startLevel, click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: STATE });
      await startLevel(p, LEVEL); await sleep(1800);
      const i = await trayOne(p, sleep);
      const mv = await p.evaluate(() => __mj.G.mv);
      await click(p, '#btnUndo'); await sleep(150);
      t.ok(await p.evaluate(() => /Steen terugleggen\?/.test(document.querySelector('#modalBox h2').textContent)), 'the ask popup');
      await click(p, '#hYes'); await sleep(200);
      t.eq(await p.evaluate(() => [document.querySelector('#btnUndo').classList.contains('armed'), document.querySelectorAll('#tray .tmini.pulse').length, __mj.S.undoStock]), [true, 1, 2], 'waiting for the tile: armed, the tray tile pulses, nothing spent yet');
      await p.evaluate(() => document.querySelector('#tray .slot .tmini').click()); await sleep(300);
      t.eq(await p.evaluate(i => { const G = __mj.G; return [G.tray.length, !!G.alive[i], document.querySelector(`#board .tile[data-i="${i}"]`).classList.contains('hidden'), __mj.S.undoStock, G.rescued, G.undoUsed, G.mv, document.querySelector('#btnUndo').classList.contains('armed'), document.querySelector('#btnUndo').classList.contains('used')]; }, i), [0, true, false, 1, true, 1, mv, false, true], 'tile back on the board, one token spent, no Perfect, moves unchanged, button used');
      t.eq(p.errors, [], 'no page error');
      // cancel: a tap outside the tray spends nothing
      const q = await t.phone({ size: [392, 785], state: { ...STATE, pid: 'test-helpers2' } });
      await startLevel(q, LEVEL); await sleep(1800);
      await trayOne(q, sleep);
      await click(q, '#btnUndo'); await click(q, '#hYes'); await sleep(150);
      await q.evaluate(() => document.querySelector('#gameTitle').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await sleep(150);
      t.eq(await q.evaluate(() => [document.querySelector('#btnUndo').classList.contains('armed'), __mj.S.undoStock, __mj.G.tray.length]), [false, 2, 1], 'a tap outside cancels, nothing spent');
    },
  },
  {
    name: 'Steen terugleggen: if the tile cannot go back the token is not spent; the tile goes first, then the token',
    async run(t, { startLevel, click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: { ...STATE, pid: 'test-helpers3' } });
      await startLevel(p, LEVEL); await sleep(1800);
      await trayOne(p, sleep);
      await p.evaluate(() => { const real = PrepBoard.applyTileReturn; window.__real = real; PrepBoard.applyTileReturn = () => ({ ok: false, reason: 'no_placement' }); });
      await click(p, '#btnUndo'); await click(p, '#hYes'); await sleep(150);
      await p.evaluate(() => document.querySelector('#tray .slot .tmini').click()); await sleep(1400);
      t.eq(await p.evaluate(() => [__mj.S.undoStock, __mj.G.undoUsed | 0, __mj.G.tray.length, !!__mj.G.rescued]), [2, 0, 1, false], 'applyTileReturn refused: token, tray and Perfect untouched');
      t.ok(await p.evaluate(() => /geen plek/.test(document.querySelector('#gameMsg').innerText)), 'the no-spot toast');
      await p.evaluate(() => { PrepBoard.applyTileReturn = window.__real; });
      await p.evaluate(() => document.querySelector('#tray .slot .tmini').click()); await sleep(300);
      t.eq(await p.evaluate(() => [__mj.S.undoStock, __mj.G.undoUsed | 0, __mj.G.tray.length, !!__mj.G.rescued]), [1, 1, 0, true], 'then it works: one token spent, tray empty');
      t.eq(p.errors, [], 'no page error');
    },
  },
  {
    name: 'Steen terugleggen never leaves a tile floating: a tile whose carriers left the board goes beside the pile, also in a saved game',
    async run(t, { startLevel, click, sleep }) {
      // 2026-12-18, level 124/125: "a flying bike" (a cupcake in the Keuken tiles). The tile went back to its old spot
      // although tiles under it had left the board, so it hung in the air.
      for (const lv of [124, 125]) {
        const p = await t.phone({ size: [392, 785], state: { ...STATE, pid: 'test-helpers-fl-' + lv, level: lv, theme: 'sunflower', bg: 'sunfield' } });
        await startLevel(p, lv); await sleep(1800);
        const [a, gone] = await upperToTray(p, sleep);
        t.ok(gone.length >= 2, `${lv}: two or more of the tiles under it left the board`, gone);
        await putBack(p, click, sleep, a);
        t.eq(await p.evaluate(a => [!!__mj.G.alive[a], __mj.S.undoStock, __mj.G.tray.includes(a)], a), [true, 1, false], `${lv}: the tile is back and one token spent`);
        t.eq(await floating(p), [], `${lv}: no tile hangs in the air`);
        t.ok(await p.evaluate(a => !!__mj.G.tiles[a].parked, a), `${lv}: the tile went beside the pile`);
        t.ok(await besidePile(p, a), `${lv}: it lies clear of every tile on the board`);
        t.ok(await p.evaluate(a => __mj.Layouts.isFree(a, __mj.G.alive, __mj.G.nb), a), `${lv}: it can be taken again`);
        t.eq(p.errors, [], 'no page error');
      }
      // a saved game from 1.0.2 with a tile already hanging in the air: opening it again puts that tile beside the pile
      const p = await t.phone({ size: [392, 785], state: { ...STATE, pid: 'test-helpers-fl-save', level: 124, theme: 'sunflower', bg: 'sunfield' } });
      await startLevel(p, 124); await sleep(1800);
      const [a] = await upperToTray(p, sleep);
      await p.evaluate(a => { const G = __mj.G; G.tray.splice(G.tray.indexOf(a), 1); G.alive[a] = 1; saveCur(); }, a);   // (what 1.0.2 saved: back on its old spot, not beside the pile)
      t.eq(await p.evaluate(() => JSON.parse(localStorage.getItem('omamj.cur')).pk || []), [], 'the saved game has the tile on its old spot');
      t.ok((await floating(p)).includes(a), 'and there it hangs in the air');
      await startLevel(p, 124, false); await sleep(600);
      t.ok(await p.evaluate(a => !!__mj.G.alive[a] && !!__mj.G.tiles[a].parked, a), 'opened again: the hanging tile is beside the pile now');
      t.eq(await floating(p), [], 'no tile hangs in the air');
      t.ok(await besidePile(p, a), 'it lies clear of every tile on the board');
      t.eq(p.errors, [], 'no page error');
    },
  },
  {
    name: 'empty tray: Steen terugleggen spends nothing',
    async run(t, { startLevel, click, sleep }) {
      const p = await t.phone({ size: [392, 785], state: STATE });
      await startLevel(p, LEVEL); await sleep(1800);
      await click(p, '#btnUndo'); await sleep(150);
      t.ok(await p.evaluate(() => document.querySelector('#modal').classList.contains('hidden')), 'no popup');
      t.ok(await p.evaluate(() => document.querySelector('#gameMsg').innerText.length > 0), 'a toast says why');
      t.eq(await p.evaluate(() => [__mj.S.undoStock, !!__mj.G.undoUsed, document.querySelector('#btnUndo').classList.contains('used')]), [2, false, false], 'nothing spent, not marked used');
    },
  },
  {
    name: 'helper buttons stay inside the tray line and under home, also while pressed',
    async run(t, { startLevel, sleep }) {
      for (const size of [[392, 785], [360, 740], [412, 915], [375, 667], [338, 654]]) {
        const p = await t.phone({ size, state: STATE });
        await startLevel(p, LEVEL); await sleep(1800);
        const geo = () => p.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(), tray = R('#tray'), home = R('#btnHome'), rest = R('#btnRestart'), pk = R('#btnPeek'), un = R('#btnUndo'), cx = r => r.left + r.width / 2;
          return { lip: tray.bottom + 4, pkEdge: pk.bottom + 5, unEdge: un.bottom + 5, dHome: Math.abs(cx(pk) - cx(home)), dRest: Math.abs(cx(un) - cx(rest)), homeW: home.width, pkW: pk.width, pkH: pk.height, gap: pk.top - (home.bottom + 5), homeEdge: home.bottom + 5, cntGap: document.querySelector('#btnPeek .cnt').getBoundingClientRect().top - (home.bottom + 5) }; });
        const g = await geo();
        t.ok(Math.abs(g.pkEdge - g.lip) <= 0.5 && Math.abs(g.unEdge - g.lip) <= 0.5, `${size}: the card edge ends on the tray line`, g);
        t.ok(g.dHome <= 1.5 && g.dRest <= 1.5, `${size}: centred under home and restart`, g);
        t.ok(g.homeW === 52 && Math.round(g.pkW) === 58 && g.pkH <= 56.5 && g.pkH >= 36, `${size}: sizes (width 58, height 56 or less on a short tray row)`, g);
        t.ok(g.gap >= 1, `${size}: at rest at least 1 px below home's edge`, g);
        // pressed: sinks 4 px, bottom stays within the tray line, away from home
        await p.evaluate(() => { document.querySelector('#btnPeek').classList.add('pressed'); document.querySelector('#btnUndo').classList.add('pressed'); }); await sleep(250);
        const d = await geo();
        t.ok(d.pkEdge - 5 + 1 <= d.lip + 0.5 && d.unEdge - 5 + 1 <= d.lip + 0.5, `${size}: pressed stays above the tray line`, d);
        t.ok(d.gap > g.gap + 3 && d.gap >= 1, `${size}: pressed moves away from home`, [g.gap, d.gap]);
        await p.evaluate(() => { for (const s of ['#btnPeek', '#btnUndo']) document.querySelector(s).classList.remove('pressed'); });
        // armed (countdown look): the solid card and its ring stay clear of home
        await p.evaluate(() => document.querySelector('#btnPeek').classList.add('armed', 'count')); await sleep(250);
        for (let k = 0; k < 6; k++) { const a = await p.evaluate(() => { const home = document.querySelector('#btnHome').getBoundingClientRect(), pk = document.querySelector('#btnPeek').getBoundingClientRect(); return { ring: (pk.top - 3) - (home.bottom + 5), z: getComputedStyle(document.querySelector('#game .topbar')).zIndex }; });
          t.ok(a.ring >= 1 && a.z === '3', `${size}: armed card and ring stay >= 1 px below home`, a); await sleep(170); }
        t.eq(p.errors, [], 'no page error');
      }
    },
  },
];
