/* The emoji style in Settings (owner, 2026-12-18: "I want an option in the app to switch between ios emotions and
   android"): the phone's own emoji, Google's (Android) or Microsoft's 3D ones, drawn by two small fonts of the game's own
   emoji (www/fonts/emoji-*.ttf, made by tools/emoji_fonts.py). SHOT=<folder> saves screenshots. */
'use strict';
const fs = require('fs'), path = require('path');
const { WWW } = require('./lib');
const SHOT = process.env.SHOT;

// the same scan as tools/emoji_fonts.py game_emoji(): every emoji the game can show, without U+FE0F
const BMP_EMOJI = new Set([...'⌚⌛⏩⏪⏫⏬⏰⏳◽◾☔☕♈♉♊♋♌♍♎♏♐♑♒♓♿⚓⚡⚪⚫⚽⚾⛄⛅⛎⛔⛪⛲⛳⛵⛺✅✊✋✨❌❎❓❔❕❗➕➖➗➰➿⬛⬜⭐⭕']);
const EMOJI_RE = /(?:[\u{1F1E6}-\u{1F1FF}]{2}|[\u{1F000}-\u{1FAFF}\u2190-\u2BFF\u2300-\u23FF][\uFE0F\u{1F3FB}-\u{1F3FF}]?(?:\u200D[\u{1F000}-\u{1FAFF}\u2600-\u27BF]\uFE0F?)*)/gu;
function gameEmoji() {
  const found = new Set();
  const walk = d => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.(js|css|html)$/.test(f) && f !== 'sw.js') for (const m of fs.readFileSync(p, 'utf8').match(EMOJI_RE) || []) {
      const base = m.replace(/\uFE0F/g, '');
      if (base.codePointAt(0) >= 0x1F000 || m.includes('\uFE0F') || BMP_EMOJI.has(base) || base.includes('\u200D')) found.add(base);
    } } };
  walk(WWW);
  return [...found].sort();
}
// how a 🌻 drawn with this font on a canvas looks (a few numbers), to tell the fonts apart
const pixels = (p, font) => p.evaluate(f => { const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d');
  x.font = '40px ' + f; x.textBaseline = 'middle'; x.fillText('🌻', 2, 26); const d = x.getImageData(0, 0, 48, 48).data; let r = 0, g = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; g += d[i + 1]; n++; } return [n, Math.round(r / (n || 1)), Math.round(g / (n || 1))]; }, font);

module.exports = [
  {
    name: 'emoji style: every set carries the emoji the game uses (run tools/emoji_fonts.py after adding one)',
    async run(t) {
      const info = JSON.parse(fs.readFileSync(path.join(WWW, 'fonts', 'emoji.json'), 'utf8'));
      const now = gameEmoji(), built = new Set(info.all);
      const missing = now.filter(e => !built.has(e));
      t.eq(missing.join(' '), '', 'every emoji in the game is in the fonts');
      for (const id of ['android', '3d', 'ms', 'tw', 'om']) {
        const f = `emoji-${id}.ttf`;
        t.ok(info.fonts[f], f + ' is built');
        // (a set may lack a few, e.g. Fluent flat has no family emoji: the phone's own draws those)
        t.ok(info.fonts[f].missing.length <= 3 && info.fonts[f].emoji >= now.length - 3, f + ': (nearly) every emoji', info.fonts[f].missing);
        t.ok(fs.existsSync(path.join(WWW, 'fonts', `emoji-${id}.png`)), f + ': its preview strip');
        const kb = fs.statSync(path.join(WWW, 'fonts', f)).size / 1024;
        t.ok(kb < 2500, f + ' stays small (only downloaded when chosen)', Math.round(kb));
      }
    },
  },
  {
    name: 'emoji style: the picker in Settings switches the tiles, the texts and the flying emoji; the choice is kept; nothing is fetched by default',
    async run(t, { phone, sleep, closeModal, startLevel }) {
      const fetched = [];
      const p = await phone({ size: [392, 800], state: { level: 40, theme: 'sunflower', bg: 'sunfield', owned: { tiles: ['sunflower'], bg: ['sunfield'] } },
        init: () => { if (!/Android/.test(navigator.userAgent)) Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile' }); } });
      p.on('request', r => { if (/emoji-.*\.ttf/.test(r.url())) fetched.push(r.url()); });
      await closeModal(p); await sleep(200);
      // default: the phone's own, no font downloaded
      t.eq(await p.evaluate(() => document.body.className.includes('emo-')), false, 'no emoji class by default');
      await p.evaluate(() => openSettings()); await sleep(250);
      t.eq(await p.evaluate(() => document.querySelector('#mEmo').textContent), 'Mijn telefoon ›', 'Settings names the style in use');
      await p.click('#mEmo'); await sleep(300);
      const row = await p.evaluate(() => [...document.querySelectorAll('#modalBox [data-emo]')].map(b => [b.dataset.emo, b.querySelector('b').textContent, b.classList.contains('on')]));
      t.eq(JSON.stringify(row), JSON.stringify([['', 'Mijn telefoon', true], ['android', 'Google', false], ['3d', 'Microsoft 3D', false], ['ms', 'Microsoft', false], ['tw', 'Twitter', false], ['om', 'OpenMoji', false]]),
        'the picker: the phone\'s own first and lit, then every set');
      t.ok(await p.evaluate(() => [...document.querySelectorAll('#modalBox img.emo-strip')].every(i => i.complete && i.naturalWidth === 320)), 'every set shows its strip');
      t.ok(await p.evaluate(() => /Twemoji.*CC BY 4\.0.*OpenMoji.*CC BY-SA/.test(document.querySelector('.emo-credit').textContent)), 'the credits the licences ask for');
      t.ok(await p.evaluate(() => { const b = document.querySelector('#modalBox').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight + 1; }), 'the picker fits on the screen');
      await sleep(300);
      t.eq(fetched.length, 0, 'opening Settings and the picker fetches no emoji font');
      const own = await pixels(p, "'Noto Color Emoji',sans-serif");
      // 3D
      await p.click('#modalBox [data-emo="3d"]'); await sleep(200);
      await p.evaluate(() => emoReady);
      t.eq(await p.evaluate(() => [__mj.S.emo, document.body.classList.contains('emo-3d'), document.querySelector('#modalBox [data-emo="3d"]').classList.contains('on')]), ['3d', true, true], 'saved, on the page and lit');
      t.ok(!fetched.some(u => /emoji-(android|ms|tw|om)\.ttf/.test(u)), 'only the chosen font is fetched', fetched);
      t.ok(await p.evaluate(() => document.fonts.check('40px OmaEmo3D', '🌻')), 'the 3D font is in');
      t.ok(fetched.some(u => u.endsWith('fonts/emoji-3d.ttf')), 'the 3D font is fetched', fetched);
      const d3 = await pixels(p, 'OmaEmo3D');
      t.ok(d3[0] > 200 && (Math.abs(d3[1] - own[1]) + Math.abs(d3[2] - own[2]) > 6 || Math.abs(d3[0] - own[0]) > 40), 'a 3D sunflower is drawn, not the phone\'s own', [own, d3]);
      t.ok(await p.evaluate(() => getComputedStyle(document.body).fontFamily.includes('OmaEmo3D')), 'texts take their emoji from it');
      if (SHOT) await p.screenshot({ path: SHOT + '/picker-3d.png' });
      await closeModal(p); await sleep(200);
      // the board
      await startLevel(p, 40); await sleep(900); await closeModal(p);
      t.ok(await p.evaluate(() => getComputedStyle(document.querySelector('.tile .emo')).fontFamily.startsWith('OmaEmo3D')), 'tiles use the 3D font');
      t.ok(await p.evaluate(() => { FX.emoji(100, 100, ['🌻'], 1); return emoFont().startsWith('OmaEmo3D'); }), 'flying emoji use the 3D font');
      if (SHOT) await p.screenshot({ path: SHOT + '/level-3d.png' });
      // kept after a restart
      await p.reload(); await p.waitForFunction(() => window.__mjReady === true); await sleep(300);
      t.ok(await p.evaluate(() => document.body.classList.contains('emo-3d')), 'kept after a restart');
      t.eq(await p.evaluate(() => lookInfo().em), '3d', 'recorded with the look (open/start events)');
      // back to the phone's own
      await closeModal(p); await p.evaluate(() => openSettings()); await sleep(200);
      t.eq(await p.evaluate(() => document.querySelector('#mEmo').textContent), 'Microsoft 3D ›', 'Settings names the set');
      await p.click('#mEmo'); await sleep(200);
      await p.click('#modalBox [data-emo=""]'); await sleep(200);
      t.eq(await p.evaluate(() => [__mj.S.emo, document.body.className.includes('emo-'), lookInfo().em]), ['', false, undefined], 'the phone\'s own again');
      t.eq(p.errors, [], 'no errors');
    },
  },
  {
    name: 'emoji style: an iPhone names its own iPhone; every set draws its own emoji; a Samsung names its own Samsung',
    async run(t, { phone, sleep, closeModal }) {
      const p = await phone({ size: [390, 844], ios: true, state: { level: 12 } });
      await closeModal(p); await p.evaluate(() => openEmojiPicker()); await sleep(250);
      const row = await p.evaluate(() => [...document.querySelectorAll('#modalBox [data-emo] b')].map(b => b.textContent));
      t.eq(row, ['iPhone', 'Google', 'Microsoft 3D', 'Microsoft', 'Twitter', 'OpenMoji'], 'an iPhone names its own iPhone');
      t.ok(await p.evaluate(() => document.querySelector('#modalBox [data-emo=""]').classList.contains('on')), 'its own lit by default');
      await p.click('#modalBox [data-emo="android"]'); await sleep(200); await p.evaluate(() => emoReady);
      t.ok(await p.evaluate(() => document.body.classList.contains('emo-android') && document.fonts.check('40px OmaEmoAndroid', '🌻')), 'Android font in use');
      const a = await pixels(p, 'OmaEmoAndroid'), sys = await pixels(p, "'Noto Color Emoji',sans-serif");
      t.ok(a[0] > 200 && Math.abs(a[0] - sys[0]) < 0.15 * sys[0], 'the Android font draws Google\'s sunflower, as big as the system one', [a, sys]);
      // every set draws its own sunflower, and none is the phone's own
      const seen = [sys.join()];
      for (const f of ['OmaEmo3D', 'OmaEmoMs', 'OmaEmoTw', 'OmaEmoOm']) {
        await p.evaluate(f => document.fonts.load('40px ' + f, '🌻'), f);
        const px = await pixels(p, f); t.ok(px[0] > 150 && !seen.includes(px.join()), f + ' draws a sunflower of its own', px); seen.push(px.join());
      }
      // a phone that tells its maker names its own emoji after it
      t.eq(await p.evaluate(() => { const ua = Object.getOwnPropertyDescriptor(Navigator.prototype, 'userAgent');
        Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 14; SM-S921B) Chrome/131 Mobile' });
        window.Android = { caps: () => JSON.stringify({ maker: 'samsung' }) }; const n = emoOwnName(); delete window.Android; return n; }), 'Samsung', 'a Samsung: "Samsung"');
      t.eq(p.errors, [], 'no errors');
    },
  },
];
