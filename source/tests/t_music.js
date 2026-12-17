/* Music plays: in the game after the first tap, the track equipped in the shop, and the shop's preview
   (1.80-1.82 played none: the shuffle code sat after `return api` in core/audio.js). */
'use strict';

async function counting(p) {
  await p.evaluate(() => { window.__osc = 0; const P = OscillatorNode.prototype, s = P.start; P.start = function (...a) { window.__osc++; return s.apply(this, a); }; });
}
const state = p => p.evaluate(() => ({ ...Sound.getMusicState(), osc: window.__osc }));
// the first tap, then wait (up to 10 s) until the music box has played a few notes: a busy test computer starts its
// audio later than a phone does, and a fixed 1.5 s wait made "the first tap starts the music" fail now and then
async function tap(p, sleep) {
  await p.mouse.click(200, 300); await p.evaluate(() => Sound.init());
  await p.waitForFunction(() => window.__osc > 3, null, { timeout: 10000 }).catch(() => { });
  await sleep(300);
}

module.exports = [
  {
    name: 'music: the first tap starts the music, without errors',
    async run(t, { sleep }) {
      const p = await t.phone({ state: { music: true, sfx: false } });
      await counting(p); await tap(p, sleep);
      const s = await state(p);
      t.eq(s.activeLoopId, 'mus_piano', 'the music box plays');
      t.ok(s.osc > 3, 'notes are played', s.osc);
      t.eq(p.errors, [], 'no page errors');
      await p.evaluate(() => { S.music = false; Sound.setMusic(false); });
      t.eq((await state(p)).activeLoopId, null, 'music off in Instellingen stops it');
      await p.evaluate(() => { S.music = true; Sound.setMusic(true); });
      t.eq((await state(p)).activeLoopId, 'mus_piano', 'and on again plays it');
    },
  },
  {
    name: 'music: the track equipped in the shop plays after a restart; shuffle still works',
    async run(t, { sleep }) {
      const owned = { tiles: ['classic'], bg: ['jade'], music: ['mus_piano', 'mus_waltz', 'mus_harp'], sfx: ['sfx_ivory'], frame: ['none'] };
      const p = await t.phone({ state: { music: true, sfx: false, econV: 2, musicTrack: 'mus_waltz', owned } });
      await counting(p); await tap(p, sleep);
      t.eq((await state(p)).activeLoopId, 'mus_waltz', 'the equipped track');
      await p.evaluate(() => { S.musicShuffle = true; Sound.refreshShuffle(); });
      const next = await p.evaluate(() => Sound.shuffleNext());
      t.ok(next !== 'mus_waltz' && (await state(p)).activeLoopId === next, 'shuffle moves to another owned track', next);
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'music: the shop preview plays and then returns to the equipped track',
    async run(t, { sleep }) {
      const p = await t.phone({ state: { music: true, sfx: false } });
      await counting(p); await tap(p, sleep);
      t.ok(await p.evaluate(() => Sound.previewMusic('mus_harp')), 'preview accepted');
      await sleep(800);
      const s = await state(p);
      t.eq([s.previewId, s.activeLoopId], ['mus_harp', 'mus_harp'], 'the preview plays');
      await p.evaluate(() => Sound.stopPreview()); await sleep(200);
      t.eq((await state(p)).activeLoopId, 'mus_piano', 'back to the equipped track');
      t.eq(p.errors, [], 'no page errors');
    },
  },
  {
    name: 'music: every shop track starts and plays notes, without errors (1.89 composed tracks)',
    async run(t, { sleep }) {
      const p = await t.phone({ state: { music: true, sfx: false } });
      await counting(p); await tap(p, sleep);
      for (const id of await p.evaluate(() => Sound.listMusicTracks())) {
        const before = (await state(p)).osc;
        await p.evaluate(id => Sound.setMusicTrack(id), id);
        await sleep(900);
        await p.waitForFunction(n => window.__osc > n, before, { timeout: 5000 }).catch(() => { });   // (a busy computer plays its first notes later)
        const s = await state(p);
        t.eq(s.activeLoopId, id, id + ' plays');
        t.ok(s.osc > before, id + ' plays notes', s.osc - before);
      }
      t.eq(p.errors, [], 'no page errors');
    },
  },
];
