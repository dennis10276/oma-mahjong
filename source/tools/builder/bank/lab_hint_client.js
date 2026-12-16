'use strict';

(() => {
  const style = document.createElement('style');
  style.textContent = `
    #labHintControls,#labHintStatus{position:fixed;left:8px;z-index:99999;font:600 12px sans-serif}
    #labHintControls{bottom:42px;display:flex;gap:4px}
    #labHintControls button{padding:6px 10px;border:0;border-radius:8px;background:#d1f3ff;color:#102334;cursor:pointer;font:inherit}
    #labHintStatus{bottom:76px;max-width:85vw;padding:8px;border-radius:8px;background:#102334;color:#fff}
    .labHintTile{outline:4px solid #21b7f4!important;outline-offset:-2px}
    .labHintOrder{position:absolute;top:3px;left:3px;z-index:10;padding:2px 6px;border-radius:50%;background:#102334;color:#fff;font:bold 14px sans-serif;pointer-events:none}
  `;
  document.head.appendChild(style);

  const button = document.createElement('button');
  button.id = 'labHintHere';
  button.type = 'button';
  button.textContent = 'Hint from here';
  const solveButton = document.createElement('button');
  solveButton.id = 'labSolveHere';
  solveButton.type = 'button';
  solveButton.textContent = 'Solve from here';
  const controls = document.createElement('div');
  controls.id = 'labHintControls';
  controls.append(button, solveButton);
  const status = document.createElement('div');
  status.id = 'labHintStatus';
  status.setAttribute('role', 'status');
  status.hidden = true;
  document.body.append(controls, status);

  function clear() {
    document.querySelectorAll('.labHintTile').forEach(el => el.classList.remove('labHintTile'));
    document.querySelectorAll('.labHintOrder').forEach(el => el.remove());
    status.hidden = true;
  }

  function say(message) {
    status.textContent = message;
    status.hidden = false;
  }

  function snapshot(game) {
    return JSON.stringify({ id:game.o.lab, alive:Array.from(game.alive), tray:game.tray.slice(),
      faces:game.tiles.map(tile => tile.face), moves:game.mv, peek:game.peek, shuffled:!!game.usedShuffle });
  }

  function solveSnapshot(game) {
    return JSON.stringify({ ...JSON.parse(snapshot(game)), mode:'solve', down:Array.from(game.down),
      tiles:game.tiles.map(({x,y,z}) => [x,y,z]),
      clock:game.clock ?? null, ice:game.ob?.left ?? {}, iceNeed:game.ob?.need ?? {},
      keys:game.ob?.keys ?? [], locks:[...(game.ob?.locks ?? [])], unlocked:!!game.ob?.unlocked,
      parked:game.tiles.flatMap((tile, i) => tile.parked ? [i] : []), over:!!game.overShown });
  }

  let running = null;
  function stopSolve(message) {
    if (!running) return;
    running.abort();
    running = null;
    solveButton.textContent = 'Solve from here';
    button.disabled = false;
    clear();
    if (message) say(message);
  }

  document.addEventListener('pointerdown', event => {
    if (!controls.contains(event.target)) {
      stopSolve();
      clear();
    }
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && running) stopSolve('Stopped.');
  });
  button.addEventListener('click', async () => {
    clear();
    const game = window.__mj?.G;
    if (game?.o?.mode !== 'lab' || game.done) {
      say('Open an unfinished lab level first.');
      return;
    }
    const body = snapshot(game);
    button.disabled = true;
    say('Checking this position…');
    try {
      const request = await fetch('/hint', { method:'POST', headers:{ 'Content-Type':'application/json' }, body });
      const hint = await request.json();
      if (window.__mj.G !== game || snapshot(game) !== body) { clear(); return; }
      if (hint.status === 'lose') { say('No winning route from here. Try Undo or restart.'); return; }
      if (hint.status === 'unknown') { say('The hint could not confirm a winning route from here.'); return; }
      if (hint.status === 'unsupported') { say('This hint is unavailable with a joker or after a shuffle.'); return; }
      if (hint.status !== 'win') { say('This position could not be checked.'); return; }
      if (!hint.taps.length) { say('The board is clear.'); return; }
      game.usedHint = true;
      hint.taps.forEach((tile, order) => {
        const element = game.tiles[tile]?.el;
        if (!element) return;
        element.classList.add('labHintTile');
        if (hint.taps.length > 1) {
          const label = document.createElement('span');
          label.className = 'labHintOrder';
          label.textContent = String(order + 1);
          element.append(label);
        }
      });
      say(hint.taps.length > 1 ? 'Still solvable. Tap 1, then 2.' : 'Still solvable. Try the highlighted tile.');
    } catch {
      if (window.__mj?.G === game) say('The lab could not check this position.');
    } finally {
      button.disabled = false;
    }
  });

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const isPlaying = game => window.__mj?.G === game && !!document.querySelector('#game.active');
  async function waitForBoard(game, signal, includeAutoFinish = false) {
    const deadline = Date.now() + 18000;
    while (!signal.aborted && isPlaying(game) && !game.overShown && !game.done &&
      (game.flights || game.busy || (includeAutoFinish && game.autoFin))) {
      if (Date.now() >= deadline) return false;
      await sleep(60);
    }
    return !signal.aborted && isPlaying(game);
  }

  solveButton.addEventListener('click', async () => {
    if (running) { stopSolve('Stopped.'); return; }
    clear();
    const game = window.__mj?.G;
    if (game?.o?.mode !== 'lab' || !isPlaying(game) || game.done) {
      say('Open an unfinished lab level first.');
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    running = controller;
    solveButton.textContent = 'Stop';
    button.disabled = true;
    say('Finding a full route…');
    try {
      if (!await waitForBoard(game, signal, true)) return;
      if (game.done) { say('The board is clear.'); return; }
      const body = solveSnapshot(game);
      const request = await fetch('/hint', { method:'POST', headers:{ 'Content-Type':'application/json' }, body, signal });
      const solution = await request.json();
      if (signal.aborted) return;
      if (!isPlaying(game) || solveSnapshot(game) !== body) { clear(); return; }
      if (solution.status === 'lose') { say('No winning route from here.'); return; }
      if (solution.status === 'unknown') { say('Couldn’t determine whether this position can win.'); return; }
      if (solution.status !== 'win' || !Array.isArray(solution.route)) { say('This position could not be checked.'); return; }
      if (solution.route.length) game.usedHint = true;
      say('Playing the winning route…');
      for (const step of solution.route) {
        if (signal.aborted || !isPlaying(game) || game.done || game.autoFin || game.overShown) break;
        const element = game.tiles[step.tap]?.el;
        element?.classList.add('labHintTile');
        await sleep(270);
        element?.classList.remove('labHintTile');
        if (signal.aborted || !isPlaying(game) || game.done || game.autoFin || game.overShown) break;
        const before = Array.from(game.alive);
        window.__mj.onTap(step.tap);
        if (!await waitForBoard(game, signal)) return;
        if (game.autoFin || game.done) break;
        const removed = before.flatMap((alive, i) => alive && !game.alive[i] ? [i] : []);
        if (game.overShown || game.mv !== step.moves || game.peek !== step.peek ||
            removed.join() !== step.removed.join() || game.tray.join() !== step.tray.join()) {
          say('The position changed. Use Solve from here again.');
          return;
        }
      }
      if (!await waitForBoard(game, signal, true)) return;
      say(game.done ? 'The board is clear.' : 'The position changed. Use Solve from here again.');
    } catch {
      if (!signal.aborted && isPlaying(game)) say('The lab could not check this position.');
    } finally {
      if (running === controller) {
        running = null;
        solveButton.textContent = 'Solve from here';
        button.disabled = false;
      }
    }
  });
})();
