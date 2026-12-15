'use strict';

(() => {
  const style = document.createElement('style');
  style.textContent = `
    #labHintHere,#labHintStatus{position:fixed;left:8px;z-index:99999;font:600 12px sans-serif}
    #labHintHere{bottom:42px;padding:6px 10px;border:0;border-radius:8px;background:#d1f3ff;color:#102334;cursor:pointer}
    #labHintStatus{bottom:76px;max-width:85vw;padding:8px;border-radius:8px;background:#102334;color:#fff}
    .labHintTile{outline:4px solid #21b7f4!important;outline-offset:-2px}
    .labHintOrder{position:absolute;top:3px;left:3px;z-index:10;padding:2px 6px;border-radius:50%;background:#102334;color:#fff;font:bold 14px sans-serif;pointer-events:none}
  `;
  document.head.appendChild(style);

  const button = document.createElement('button');
  button.id = 'labHintHere';
  button.type = 'button';
  button.textContent = 'Hint from here';
  const status = document.createElement('div');
  status.id = 'labHintStatus';
  status.setAttribute('role', 'status');
  status.hidden = true;
  document.body.append(button, status);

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

  document.addEventListener('pointerdown', event => { if (!button.contains(event.target)) clear(); });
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
})();
