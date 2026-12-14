'use strict';
const path = require('path'), fs = require('fs');
const SITE = fs.existsSync(path.join(__dirname, '..', 'site')) ? path.join(__dirname, '..', 'site') : path.join(__dirname, '..', '..');
const { read } = require(path.join(SITE, 'dash', 'replay-state'));
const Playback = require(path.join(SITE, 'dash', 'playback'));
const clone = v => JSON.parse(JSON.stringify(v));
async function advanceClock(page, key, ms) {
  for (let n = 0; n < ms; n += 50) {
    await page.evaluate(({ key, delta }) => new Promise(resolve => {
      window[key] += delta;
      // Let the viewer consume each clock step before advancing again. A fixed
      // sleep can miss a frame under load and lose time when Pause is clicked.
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }), { key, delta: Math.min(50, ms - n) });
  }
}
function sample(aid = 'attempt-a', now = Date.now()) {
  const state = { a: Array(8).fill(1), d: [0, 0, 0, 1, 0, 0, 0, 0], f: [0, 0, 1, 2, 1, 2, 3, 3], tr: [], p: -1, m: 0,
    ob: { need: { 4: 2 }, left: { 4: 2 }, locks: [5], keys: [6, 7], unlocked: false }, ck: { i: 2, n: 8 } };
  const init = { key: 'L39', at: 2, partial: false, gold: [0, 1], tiles: [[0, 0, 0], [2, 0, 0], [4, 0, 0], [6, 0, 0], [0, 2, 0], [2, 2, 0], [4, 2, 0], [1, 1, 1]], state };
  const chunk = (seq, events, extra = {}) => ({ v: 1, aid, seq, t: now + seq, code: '1.51', data: JSON.stringify({ events, ...extra }) });
  return { createdAt: now, first: chunk(0, [[0, 'begin', null], [0, 'view', [390, 844, 300, 500, 40, 'fruit', true]]], { init }),
    next: chunk(1, [[1000, 'tap', [0, 0, '', null]], [1000, 'state', { a: [[0, 0]], tr: [0], p: 3, m: 1 }]]) };
}
module.exports = [
  {
    name: 'dashboard: saved playback skips overnight app pauses while live playback preserves them',
    async run(t) {
      const aid = 'overnight', born = 100000000, overnight = 16 * 3600000, s = sample(aid, born);
      const data = { createdAt: born, first: s.first, next: { ...s.next, data: JSON.stringify({ events: [
        [1000, 'pause', null], [1000, 'resume', null],
        [2000, 'state', { a: [[0, 0]], tr: [0], m: 1 }], [3000, 'end', { r: 'stuck' }],
      ] }) } };
      const replay = read(data, aid), events = [{ k: 'start', aid, t: born }, { k: 'start', aid, res: true, t: born + 1000 + overnight }];
      const live = Playback.timeline(replay, events, aid), saved = Playback.timeline(replay, events, aid, true);
      t.eq(live.frames.at(-1).wall - live.frames[0].wall, overnight + 3000, 'live follows actual wall time');
      t.eq(saved.frames.at(-1).wall - saved.frames[0].wall, 3000, 'archive contains three seconds of actual play');
      t.eq(saved.frames.at(-1).state, replay.state, 'archive retains every recorded state and ending');
      t.eq(saved.timingMissing, false, 'saved playback uses recorded active time without missing timing');
      t.eq(Playback.timeline(replay, events.slice(0, 1), aid, true).frames.length, replay.frames.length, 'archive can resume even when an old show summary is absent');
      t.eq(Playback.timeline(replay, events.slice(0, 1), aid).timingMissing, true, 'live still detects missing wall-clock resume timing');
    },
  },
  {
    name: 'ui markers: dashboard recording preserves frozen key and lock markers through thaw',
    async run(t, { serve, FakeDB, browser, WWW }) {
      const site = await serve(SITE, { '/play/': WWW }), now = Date.now(), born = now - 3600000;
      const aid = 'frozen-markers', s = sample(aid, born), data = JSON.parse(s.first.data);
      data.init.state.ob.need = { 5: 1, 6: 2 }; data.init.state.ob.left = { 5: 1, 6: 2 };
      s.first.data = JSON.stringify(data);
      const thawed = clone(data.init.state.ob); thawed.left = { 5: 0, 6: 0 };
      s.next.data = JSON.stringify({ events: [[5000, 'state', { ob: thawed }], [10000, 'end', { r: 'win' }]] });
      const db = new FakeDB({ scores: { pA: { name: 'Anna', level: 40 } },
        plays: { pA: { s: { k: 'start', aid, lv: 39, t: born }, e: { k: 'end', aid, lv: 39, r: 'win', t: born + 10000 } } },
        replays: { pA: { [aid]: { createdAt: born, first: s.first, next: s.next } } } });
      const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
      const badges = () => p.locator('#watchBoard .watch-tile').evaluateAll(tiles => [5, 6].map(i => {
        const tile = tiles.find(t => +t.dataset.tile === i);
        return [...tile.querySelectorAll('text')].map(t => t.textContent).filter(s => /❄|🔒|🔑/.test(s));
      }));
      try {
        await p.goto(site.url + 'dash/#pA');
        await p.locator(`#tbl button[data-aid="${aid}"]`).click();
        await p.waitForSelector('#watchBoard .watch-tile');
        await p.locator('#watchPause').click();
        t.eq(await badges(), [['❄️', '🔒'], ['❄️', '🔑']], 'SVG viewer already draws both independent badges');
        await p.locator('#watchSeek').evaluate(bar => { bar.value = '6000'; bar.dispatchEvent(new Event('input', { bubbles: true })); });
        t.eq(await badges(), [['🔒'], ['🔑']], 'reconstructed thaw keeps only lock/key badges');
        t.eq(errors, [], 'viewer has no page errors');
      } finally { await ctx.close(); site.close(); }
    },
  },
  {
    name: 'dashboard: replay decoder reconstructs recorded states and refuses gaps, conflicts and corrupt edits',
    async run(t) {
      const s = sample(), aid = 'attempt-a';
      let r = read({ createdAt: s.createdAt, a: s.first, b: s.next }, aid);
      t.eq(r.state.tr, [0], 'tray reconstructed'); t.eq(r.state.a[0], 0, 'tile removed'); t.eq(r.state.p, 3, 'peek preserved');
      t.eq(r.view[5], 'fruit', 'theme recorded'); t.eq(r.state.ob.left[4], 2, 'ice preserved'); t.eq(r.state.ck.i, 2, 'clock preserved');
      const shuffled = { v: 1, aid, seq: 2, t: Date.now(), code: '1.51', data: JSON.stringify({ events: [[2000, 'state', { f: [[5, 20]], d: [[3, 0]], tr: [], p: -1, m: 2, ob: null, ck: null }], [2000, 'end', { r: 'win' }]] }) };
      r = read({ a: s.first, b: s.next, c: shuffled }, aid);
      t.eq(r.state.f[5], 20, 'shuffle identities restored'); t.eq(r.state.d[3], 0, 'reveal restored'); t.eq(r.state.ob, null, 'removed obstacles restored'); t.eq(r.result, 'win', 'ending restored');
      r = read({ a: s.first, c: shuffled }, aid);
      t.eq(r.gap, true, 'gap flagged'); t.eq(r.state.a[0], 1, 'never applies later state across a missing chunk');
      t.eq(read({ b: s.next }, aid).initial, null, 'no invented initial board');
      const identical = read({ a: s.first, copy: clone(s.first) }, aid); t.ok(identical.initial, 'identical duplicate accepted');
      for (const records of [
        { a: s.first, conflict: { ...s.first, data: s.next.data } },
        { a: { ...s.first, aid: 'different-attempt' } },
        { a: s.first, bad: { ...s.next, data: JSON.stringify({ events: [[1, 'state', { a: [[999, 0]] }]] }) } },
        { a: s.first, bad: { ...s.next, data: JSON.stringify({ events: [[1, 'state', { f: [[0, '<script>']] }]] }) } },
      ]) { let failed = false; try { read(records, aid); } catch (e) { failed = true; } t.ok(failed, 'invalid or conflicting recording rejected'); }
    },
  },
  {
    name: 'dashboard: buffered replay preserves event timing, pauses and upload-independent clocks',
    async run(t) {
      const born = 1000000, s = sample('timed', born), summaries = [{ k: 'start', aid: 'timed', t: born }];
      s.next.t = born + 90000;
      const r = read({ createdAt: born, first: s.first, next: s.next }, 'timed');
      let line = Playback.timeline(r, summaries, 'timed');
      t.eq(line.frames.find(f => f.kind === 'tap').wall, born + 1000, 'move uses recorded milliseconds, not batch arrival');
      t.eq(line.coverage, born + 1000, 'a partial batch cannot advertise unseen moves as idle time');
      t.eq(line.frames[Playback.frameAt(line.frames, born + 999)].state.tr, [], 'move not visible early');
      t.eq(line.frames[Playback.frameAt(line.frames, born + 1000)].state.tr, [0], 'move visible at original timestamp');
      const paused = { ...s.next, seq: 2, data: JSON.stringify({ events: [[2000, 'pause', null], [2000, 'resume', null], [3000, 'tap', [1, 0, '', null]]] }) };
      line = Playback.timeline(read({ createdAt: born, first: s.first, next: s.next, paused }, 'timed'), [...summaries, { k: 'show', scr: 'game', t: born + 22000 }], 'timed');
      t.eq(line.frames.find(f => f.kind === 'resume').wall, born + 22000, 'background pause retains its real twenty-second gap');
      t.eq(line.frames.at(-1).wall, born + 23000, 'subsequent moves keep timing after resume');
      t.eq(line.frames[Playback.frameAt(line.frames, born + 15000)].paused, true, 'pause remains visible during its original interval');
      const missing = Playback.timeline(read({ createdAt: born, first: s.first, next: s.next, paused }, 'timed'), summaries, 'timed');
      t.eq(missing.timingMissing, true, 'missing wall-clock resume is not guessed');
      const clock = new Playback.Clock(); clock.reset(born);
      t.eq(clock.cursor, born - 60000, 'starts a minute behind');
      clock.advance(born + 16); t.eq(clock.cursor, born - 60000 + 16, 'normal speed is one-to-one');
      clock.advance(born + 32, born - 60000 + 20); t.eq(clock.cursor, born - 60000 + 20, 'late data stops playback at its known horizon');
      clock.advance(born + 1032); t.eq(clock.cursor, born - 60000 + 120, 'new data does not seek or fast-forward past recorded actions');
    },
  },
  {
    name: 'dashboard: one-minute stream plays every move and level change instead of painting arriving batches',
    async run(t, { serve, FakeDB, browser, WWW }) {
      const site = await serve(SITE, { '/play/': WWW }), now = Date.now(), born = now - 60000;
      const a = sample('attempt-a', born), b = sample('attempt-b', born + 2000), other = sample('other-player', born);
      b.first = clone(b.first); const bInit = JSON.parse(b.first.data); bInit.init.key = 'L40'; b.first.data = JSON.stringify(bInit);
      const finish = { ...a.next, seq: 2, data: JSON.stringify({ events: [[1500, 'end', { r: 'win' }]] }) };
      const future = { ...b.next, seq: 2, data: JSON.stringify({ events: [[4000, 'state', { a: [[1, 0]], tr: [], m: 2 }]] }) };
      const db = new FakeDB({ scores: { pA: { name: 'Anna', level: 40 }, pB: { name: 'Bram', level: 39 }, pOld: { name: 'Oudere versie', level: 2 } },
        plays: { pA: { s: { k: 'start', aid: 'attempt-a', lv: 39, t: born }, e: { k: 'end', aid: 'attempt-a', r: 'win', lv: 39, t: born + 1500 }, n: { k: 'start', aid: 'attempt-b', lv: 40, t: born + 2000 } }, pB: { s: { k: 'start', aid: 'other-player', lv: 39, t: born } }, pOld: { s: { k: 'start', lv: 2, t: born - 1000 } } } });
      const ctx = await browser.newContext({ viewport: { width: 2546, height: 1200 } });
      await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
      await ctx.addInitScript(value => {
        window.__watchNow = value; Date.now = () => window.__watchNow;
        const Native = window.EventSource; window.__replayStreams = [];
        window.EventSource = class {
          constructor(url) { if (!url.includes('/replays/')) return new Native(url); this.url = url; this.closed = false; this.listeners = {}; window.__replayStreams.push(this); }
          addEventListener(type, callback) { (this.listeners[type] ||= []).push(callback); }
          close() { this.closed = true; }
          emit(type, data) { for (const callback of this.listeners[type] || []) callback({ data: JSON.stringify({ path: '/', data }) }); }
        };
      }, now);
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
      const emit = async (aid, data) => p.evaluate(({ aid, data }) => window.__replayStreams.findLast(s => s.url.endsWith('/' + aid + '.json')).emit('put', data), { aid, data });
      const advance = ms => advanceClock(p, '__watchNow', ms);
      try {
        await p.goto(site.url + 'dash/#pA'); await p.waitForFunction(() => window.__replayStreams.length === 2);
        await emit('attempt-a', { createdAt: born, first: a.first, next: a.next, finish });
        await emit('attempt-b', { createdAt: born + 2000, first: b.first, next: b.next });
        await p.waitForSelector('#watchBoard .watch-tile');
        t.eq(await p.locator('#watchBoard .watch-tile').count(), 8, 'arrival of a finished batch does not jump to its final board');
        t.ok((await p.locator('#watchStats').innerText()).startsWith('Level 39'), 'future level is preloaded but not displayed early');
        t.eq(await p.locator('#watchBoard .back svg').count(), 0, 'unknown tile identity remains hidden');
        t.eq(await p.locator('#watchBoard').getAttribute('viewBox'), '0 0 390 844', 'uses recorded player screen proportions');
        await advance(900); t.eq(await p.locator('#watchBoard .watch-tile').count(), 8, 'no move before its scheduled time');
        await advance(100); t.eq(await p.locator('#watchBoard .watch-tile').count(), 7, 'move played at its original one-second offset');
        t.eq(await p.locator('#watchTray .watch-slot:not(.vacant)').count(), 1, 'tray changes with that move');
        await advance(600); t.ok((await p.locator('#watchStatus').innerText()).startsWith('Level gehaald'), 'ending is broadcast at its delayed time');
        await advance(400); t.ok((await p.locator('#watchStats').innerText()).startsWith('Level 40'), 'next attempt follows at its original delayed start');
        t.eq(await p.locator('#watchBoard .watch-tile').count(), 8, 'next attempt begins at its initial state');
        await advance(1000); t.eq(await p.locator('#watchBoard .watch-tile').count(), 7, 'next level streams its own first move');
        await emit('attempt-b', { createdAt: born + 2000, first: b.first, next: b.next, future });
        await p.waitForTimeout(40); t.eq(await p.locator('#watchBoard .watch-tile').count(), 7, 'newly uploaded future state does not refresh the visible board');
        await advance(3000); t.eq(await p.locator('#watchBoard .watch-tile').count(), 6, 'future move eventually appears at its own timestamp');
        await advance(500); t.ok((await p.locator('#watchStatus').innerText()).startsWith('Bufferen'), 'playback buffers at the last known event instead of inventing progress');
        await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
        t.ok(await p.evaluate(() => window.__replayStreams.every(s => s.closed)), 'background tab closes replay streams');
        await advance(1000);
        await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); });
        await emit('attempt-b', { createdAt: born + 2000, first: b.first, next: b.next, future });
        await p.waitForTimeout(40);
        t.eq(await p.locator('#watchBoard .watch-tile').count(), 6, 'returning to tab preserves playback position');
        await p.locator('#ranking a[href="#pB"]').click();
        t.ok(await p.evaluate(() => window.__replayStreams.filter(s => s.url.includes('/pA/')).every(s => s.closed)), 'old player streams closed');
        await emit('other-player', { createdAt: born, first: other.first, next: other.next });
        await p.waitForFunction(() => document.querySelector('#watchName').textContent === 'Bram' && document.querySelectorAll('#watchBoard .watch-tile').length === 7);
        await emit('attempt-a', { createdAt: born, first: a.first }); await p.waitForTimeout(40);
        t.eq(await p.locator('#watchBoard .watch-tile').count(), 7, 'late old-player callback cannot paint over the stream');
        await p.locator('#ranking a[href="#pOld"]').click(); await p.waitForTimeout(40);
        t.ok(await p.locator('#watchScreen').isHidden(), 'unsupported legacy attempt has no invented video');
        for (const width of [2048, 1500, 1200, 390]) { await p.setViewportSize({ width, height: 1000 }); t.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits viewport ' + width); }
        t.ok(await p.evaluate(() => window.__replayStreams.every(s => /\/replays\/p[AB]\/(attempt-[ab]|other-player)\.json$/.test(s.url))), 'only selected-player attempts are subscribed');
        t.eq(db.log.filter(e => e.m !== 'GET').length, 0, 'broadcast never writes to the game database');
        t.eq(errors, [], 'no dashboard errors');
      } finally { await ctx.close(); site.close(); }
    },
  },
];
module.exports.push({
  name: 'dashboard: overnight recording shows active duration and can seek straight to resumed moves',
  async run(t, { serve, FakeDB, browser, WWW }) {
    const site = await serve(SITE, { '/play/': WWW }), now = Date.now(), born = now - 17 * 3600000;
    const aid = 'overnight-ui', s = sample(aid, born), resumed = born + 16 * 3600000 + 5000;
    const next = { ...s.next, data: JSON.stringify({ events: [
      [5000, 'pause', null], [5000, 'resume', null], [6000, 'tap', [0, 0, '', null]],
      [6000, 'state', { a: [[0, 0]], tr: [0], m: 1 }], [8000, 'end', { r: 'stuck' }],
    ] }) };
    const db = new FakeDB({ scores: { pA: { name: 'Anna', level: 39 } }, plays: { pA: {
      s: { k: 'start', aid, lv: 39, at: 1, t: born },
      r: { k: 'start', aid, lv: 39, at: 1, res: true, t: resumed },
      e: { k: 'end', aid, lv: 39, at: 1, r: 'stuck', dur: 8, t: resumed + 3000 },
    } }, replays: { pA: { [aid]: { createdAt: born, first: s.first, next } } } });
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
    try {
      const p = await ctx.newPage();
      await p.goto(site.url + 'dash/#pA');
      await p.locator('#tbl button[data-aid="overnight-ui"]').click();
      await p.waitForFunction(() => document.querySelector('#watchDuration').textContent === '0:08');
      t.eq(await p.locator('#watchDuration').innerText(), '0:08', 'transport excludes the sixteen-hour background gap');
      await p.locator('#watchPause').click();
      await p.locator('#watchSeek').evaluate(input => { input.value = '7000'; input.dispatchEvent(new Event('input', { bubbles: true })); });
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 7, 'seek reaches the move played after reopening');
      t.eq(await p.locator('#watchPosition').innerText(), '0:07', 'seek uses active time');
      await p.locator('#watchForward').click();
      t.ok((await p.locator('#watchStatus').innerText()).startsWith('Opname afgelopen'), 'recording reaches its real ending');
      t.eq(db.log.filter(e => e.m !== 'GET').length, 0, 'playback preserves stored player records');
    } finally { await ctx.close(); site.close(); }
  },
});
module.exports.push({
  name: 'dashboard: replay asset URLs change whenever their contents change',
  async run(t) {
    const html = fs.readFileSync(path.join(SITE, 'dash', 'index.html'), 'utf8');
    for (const name of ['replay-state.js', 'playback.js', 'watch.js', 'auth.js']) {
      const hash = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(SITE, 'dash', name), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
      t.ok(html.includes(`src="${name}?v=${hash}"`), name + ' reference matches its contents');
    }
  },
});
module.exports.push({
  name: 'dashboard: offline attempts are selectable and replay independently of live updates',
  async run(t, { serve, FakeDB, browser, WWW }) {
    const site = await serve(SITE, { '/play/': WWW }), now = Date.now(), born = now - 3600000;
    const a = sample('recorded-one', born), b = sample('recorded-two', born + 3000);
    for (const [s, at] of [[a, 1], [b, 2]]) { const data = JSON.parse(s.first.data); data.init.at = at; s.first.data = JSON.stringify(data); }
    const finish = s => ({ ...s.next, seq: 2, data: JSON.stringify({ events: [[1500, 'end', { r: 'stuck' }]] }) });
    const db = new FakeDB({ scores: { pA: { name: 'Anna', level: 39 }, pB: { name: 'Bram', level: 2 } },
      plays: { pA: {
        s: { k: 'start', aid: 'recorded-one', lv: 39, at: 1, t: born }, e: { k: 'end', aid: 'recorded-one', lv: 39, at: 1, r: 'stuck', t: born + 1500 },
        n: { k: 'start', aid: 'recorded-two', lv: 39, at: 2, t: born + 3000 }, f: { k: 'end', aid: 'recorded-two', lv: 39, at: 2, r: 'stuck', t: born + 4500 },
        missing: { k: 'end', aid: 'missing-recording', lv: 40, at: 1, r: 'stuck', t: born + 5000 },
        expired: { k: 'end', aid: 'expired-recording', lv: 2, at: 1, r: 'stuck', t: now - 31 * 86400000 },
        legacy: { k: 'end', lv: 3, at: 1, r: 'win', t: born - 5000 },
      } }, replays: { pA: { 'recorded-one': { createdAt: born, first: a.first, next: a.next, finish: finish(a) }, 'recorded-two': { createdAt: born + 3000, first: b.first, next: b.next, finish: finish(b) } } } });
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
    await ctx.addInitScript(value => { window.__archiveNow = value; Date.now = () => window.__archiveNow; }, now);
    // Simulate a browser holding the old unversioned viewer in its HTTP cache.
    // New HTML must request a different URL instead of pairing new buttons with it.
    let staleViewerRequests = 0;
    await ctx.route(u => u.pathname.endsWith('/watch.js') && !u.search, r => {
      staleViewerRequests++;
      return r.fulfill({ contentType: 'application/javascript', body: 'window.DashWatch = { follow() {} };' });
    });
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    const advance = ms => advanceClock(p, '__archiveNow', ms);
    try {
      await p.goto(site.url + 'dash/#pA'); await p.waitForSelector('#tbl button[data-aid="recorded-one"]');
      t.eq(await p.locator('#tbl button[data-aid^="recorded-"]').count(), 2, 'two attempts of one level have separate buttons without duplicate starts');
      t.eq(await p.locator('#tbl button[data-aid="expired-recording"]').count(), 0, 'expired attempts cannot request deleted recordings');
      await p.locator('#tbl button[data-aid="recorded-one"]').click();
      await p.waitForSelector('#watchBoard .watch-tile');
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 8, 'old attempt starts from initial board, without one-minute waiting');
      t.ok((await p.locator('#watchStats').innerText()).includes('poging 1'), 'chosen attempt is identified');
      await advance(900); t.eq(await p.locator('#watchBoard .watch-tile').count(), 8, 'historical move is not early');
      await p.locator('#watchPause').click(); await advance(1000);
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 8, 'manual pause stops the replay clock');
      await p.evaluate(() => render());
      t.ok(await p.locator('#watchControls').isVisible(), 'regular dashboard render preserves archive selection');
      await p.locator('#watchPause').click(); await advance(100);
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 7, 'resume plays move at its original offset');
      await advance(500); t.ok((await p.locator('#watchStatus').innerText()).startsWith('Opname afgelopen'), 'recording stops at its own end');
      await p.locator('#watchRestart').click(); await p.waitForTimeout(40);
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 8, 'restart returns to beginning');
      await p.locator('#tbl button[data-aid="recorded-two"]').click(); await p.waitForFunction(() => document.querySelector('#watchStats').textContent.includes('poging 2'));
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 8, 'another attempt starts independently');
      await advance(1700); await p.evaluate(() => render());
      t.ok((await p.locator('#watchStatus').innerText()).startsWith('Opname afgelopen'), 'completed playback stays selected after data refresh');
      await p.locator('#watchLive').click(); await p.waitForTimeout(40);
      t.ok(await p.locator('#watchControls').isHidden(), 'explicit return restores delayed live mode');
      await p.locator('#tbl button[data-aid="missing-recording"]').click(); await p.waitForFunction(() => document.querySelector('#watchStatus').textContent.includes('geen spelopname'));
      t.ok(await p.locator('#watchScreen').isHidden(), 'missing recording shows a clear unavailable state');
      await p.locator('#ranking a[href="#pB"]').click();
      t.ok(await p.locator('#watchControls').isHidden(), 'switching player clears the old recording');
      t.eq(db.log.filter(e => e.m !== 'GET').length, 0, 'historical playback only reads data');
      t.eq(staleViewerRequests, 0, 'new dashboard bypasses cached old viewer scripts');
      t.eq(errors, [], 'no replay errors');
    } finally { await ctx.close(); site.close(); }
  },
});
module.exports.push({
  name: 'dashboard: video controls seek instantly, preserve paused state and scale playback speed',
  async run(t, { serve, FakeDB, browser, WWW }) {
    const site = await serve(SITE, { '/play/': WWW }), now = Date.now(), born = now - 3600000, aid = 'controlled-attempt', s = sample(aid, born);
    const tail = { ...s.next, seq: 2, data: JSON.stringify({ events: [
      [31000, 'tap', [1, 0, '', null]], [31000, 'state', { a: [[1, 0]], tr: [], p: -1, m: 2 }],
      [61000, 'tap', [2, 0, '', null]], [61000, 'state', { a: [[2, 0]], tr: [2], m: 3 }], [90000, 'end', { r: 'stuck' }],
    ] }) };
    const db = new FakeDB({ scores: { pA: { name: 'Anna', level: 39 } }, plays: { pA: { s: { k: 'start', aid, lv: 39, t: born }, e: { k: 'end', aid, lv: 39, r: 'stuck', t: born + 90000 } } }, replays: { pA: { [aid]: { createdAt: born, first: s.first, next: s.next, tail } } } });
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1100 } });
    await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
    await ctx.addInitScript(value => { window.__transportNow = value; Date.now = () => window.__transportNow; }, now);
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    const advance = ms => advanceClock(p, '__transportNow', ms);
    const seek = async value => p.locator('#watchSeek').evaluate((bar, value) => { bar.value = value; bar.dispatchEvent(new Event('input', { bubbles: true })); }, String(value));
    try {
      await p.goto(site.url + 'dash/#pA'); await p.waitForSelector('#tbl button[data-aid]'); await p.locator('#tbl button[data-aid]').click();
      await p.waitForSelector('#watchBoard .watch-tile');
      t.eq(await p.locator('#watchDuration').innerText(), '1:30', 'timeline covers the whole attempt');
      await p.selectOption('#watchSpeed', '2'); await advance(450);
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 8, '2x does not play the one-second move early');
      await advance(50); t.eq(await p.locator('#watchBoard .watch-tile').count(), 7, '2x reaches one second in half a second');
      t.ok(await p.locator('.watch-flight').count() > 0, 'selected tile visibly flies toward its tray slot');
      t.ok(await p.evaluate(() => { const tile = document.querySelector('.watch-flight').getBoundingClientRect(), screen = document.querySelector('#watchScreen').getBoundingClientRect(); return tile.right >= screen.left && tile.left <= screen.right && tile.bottom >= screen.top && tile.top <= screen.bottom; }), 'flying tile stays within the displayed game');
      t.eq(await p.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map(e => e.id); return ids.length === new Set(ids).size; }), true, 'SVG and transport controls have distinct IDs');
      t.eq(await p.locator('#watchAction, .watch-action').count(), 0, 'animations have no action-message overlay');
      await p.locator('#watchForward').click();
      t.eq(await p.locator('#watchPosition').innerText(), '0:31', 'skip advances exactly thirty seconds');
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 6, 'skip reconstructs all intervening moves');
      t.eq(await p.locator('.watch-flight').count(), 0, 'seeking does not animate skipped moves');
      await p.locator('#watchBack').click();
      t.eq(await p.locator('#watchPosition').innerText(), '0:01', 'back skips thirty seconds');
      t.eq(await p.locator('#watchTray .watch-slot:not(.vacant)').count(), 1, 'backwards seek restores the tray');
      await p.locator('#watchPause').click();
      const box = await p.locator('#watchSeek').boundingBox();
      await p.mouse.move(box.x + box.width * .2, box.y + box.height / 2); await p.mouse.down();
      await p.mouse.move(box.x + box.width * .7, box.y + box.height / 2, { steps: 8 });
      const dragged = Number(await p.locator('#watchSeek').inputValue());
      t.ok(dragged > 60000 && dragged < 66000, 'dragging the native slider scrubs to the pointed time');
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 5, 'board updates while dragging, before release');
      await advance(1000); t.eq(Number(await p.locator('#watchSeek').inputValue()), dragged, 'clock does not fight the pointer while scrubbing');
      await p.mouse.up(); await advance(500);
      t.eq(Number(await p.locator('#watchSeek').inputValue()), dragged, 'scrub preserves manual pause after release');
      await seek(35000); t.eq(await p.locator('#watchBoard .watch-tile').count(), 6, 'keyboard/input seek works while paused');
      t.eq(await p.locator('#watchBoard .back svg').count(), 0, 'seek does not reveal hidden faces');
      await seek(30000); await p.locator('#watchPause').click(); await advance(500);
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 6, 'resume retains 2x speed from the scrubbed point');
      t.ok(await p.locator('.watch-flight').count() >= 2, 'matching tiles have visible removal feedback');
      await p.locator('#watchForward').click(); await p.locator('#watchForward').click();
      t.eq(await p.locator('#watchPosition').innerText(), '1:30', 'skip clamps at recording end');
      t.ok((await p.locator('#watchPause').innerText()).includes('Opnieuw'), 'play control can restart a completed recording');
      await p.locator('#watchPause').click();
      t.eq(await p.locator('#watchPosition').innerText(), '0:00', 'play at the end restarts from the beginning');
      await p.setViewportSize({ width: 390, height: 844 });
      t.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'transport fits a phone screen');
      t.eq(db.log.filter(e => e.m !== 'GET').length, 0, 'video controls never alter player data');
      await p.emulateMedia({ reducedMotion: 'reduce' }); await advance(500);
      t.eq(await p.locator('.watch-flight').count(), 0, 'reduced-motion preference avoids tile flights');
      t.eq(await p.locator('#watchBoard .watch-tile').count(), 7, 'reduced-motion mode still applies the move');
      t.eq(errors, [], 'no transport or animation errors');
    } finally { await ctx.close(); site.close(); }
  },
});
module.exports.push({
  name: 'dashboard: recorded viewport caps the replay; old apps show the coins, from 1.81 the Spieken and Terug cards',
  async run(t, { serve, FakeDB, browser, WWW }) {
    const site = await serve(SITE, { '/play/': WWW }), born = Date.now() - 3600000;
    const recordings = [
      { aid: 'locked', key: 'L14', lv: 14, coins: 0 },
      { aid: 'unlocked', key: 'L15', lv: 15, coins: 2 },
      { aid: 'unearned', key: 'L60', lv: 60, recorded: false, coins: 0 },
      { aid: 'daily-replay', key: 'D2026-10-07', lv: 15, daily: true, coins: 2 },
      { aid: 'helpers', key: 'L16', lv: 16, coins: 0, v: '1.89', cards: ['Spieken', 'Terug'] },   // what players see from 1.81
    ];
    const plays = {}, replays = {};
    for (const [i, { aid, key, lv, recorded, daily, v = '1.79' }] of recordings.entries()) {
      const s = sample(aid, born + 3000 * i);
      const first = JSON.parse(s.first.data);
      first.init.key = key;
      if (recorded === false) first.events[1][2][10] = false;
      s.first.data = JSON.stringify(first);
      replays[aid] = { ...s, finish: { ...s.next, seq: 2, data: JSON.stringify({ events: [[1500, 'end', { r: 'stuck' }]] }) } };
      const day = daily ? { m: 'd', d: '2026-10-07' } : {};
      plays[aid + '-start'] = { ...day, k: 'start', aid, lv, v, t: s.createdAt };
      plays[aid + '-end'] = { ...day, k: 'end', aid, lv, r: 'stuck', t: s.createdAt + 1500 };
    }
    const db = new FakeDB({ scores: { pA: { name: 'Anna', level: 60 } }, plays: { pA: plays }, replays: { pA: replays } });
    const ctx = await browser.newContext({ viewport: { width: 1800, height: 1200 } });
    await ctx.route(u => u.hostname.endsWith('firebasedatabase.app'), r => db.handle(r));
    const p = await ctx.newPage();
    try {
      await p.goto(site.url + 'dash/#pA');
      for (const { aid, key, coins, cards = [] } of recordings) {
        await p.locator(`#tbl button[data-aid="${aid}"]`).click();
        await p.locator('#watchBoard[aria-label$="' + key.slice(1) + '"]').waitFor();
        t.eq(await p.locator('#watchScreen').evaluate(el => el.style.maxWidth), '390px', aid + ' uses the recorded viewport width');
        t.eq(await p.locator('#watchBoard > g:has(> circle[r="22"]) > title').allTextContents(), coins ? ['Hint', 'Schudden'] : [], aid + ' shows coins only if available');
        t.eq(await p.locator('#watchBoard > g.watch-tool > title').allTextContents(), cards, aid + ' shows the helper cards of its app version');
      }
    } finally { await ctx.close(); site.close(); }
  },
});
module.exports.sample = sample;
