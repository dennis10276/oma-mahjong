// uses: core/*, rules, lang, tiles
/* Oma's Mahjong — looks/looks: backgrounds, themes unlocked with stars, applying the equipped look. */
'use strict';
// ---------- backgrounds (unlocked with stars) ----------
// (their names are in lang.js: bg_<id>)
const BGS = [
  { id: 'jade', need: 0, css: 'radial-gradient(circle at 50% 25%, #34b088 0%, #14795d 45%, #0a4a3a 100%)' },
  { id: 'sunrise', need: 8, css: 'linear-gradient(170deg, #ffc28f 0%, #ff8a7a 45%, #c4497e 100%)' },
  { id: 'lavender', need: 20, css: 'linear-gradient(165deg, #c9adff 0%, #8f6ce8 50%, #5a3fb5 100%)' },
  { id: 'ocean', need: 40, css: 'linear-gradient(170deg, #63e6dc 0%, #2b9fd8 50%, #1b56a3 100%)' },
  { id: 'blossom', need: 65, css: 'radial-gradient(circle at 25% 15%, #ffe4ef 0%, #ffaccb 45%, #d9638f 100%)' },
  { id: 'forest', need: 95, css: 'linear-gradient(170deg, #b3e36d 0%, #56ab2f 50%, #285f1a 100%)' },
  { id: 'night', need: 130, css: 'radial-gradient(1.5px 1.5px at 20% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 70% 15%, #fff, transparent), radial-gradient(2px 2px at 85% 60%, #fff, transparent), radial-gradient(1.5px 1.5px at 35% 75%, #fff, transparent), radial-gradient(1px 1px at 55% 45%, #fff, transparent), radial-gradient(circle at 50% 0%, #3d4fa8 0%, #1d2260 55%, #0c0f30 100%)' },
  { id: 'gold', need: 180, css: 'linear-gradient(160deg, #fff1a8 0%, #f5c043 45%, #b87a0a 100%)' },
  { id: 'rainbow', need: 250, css: 'linear-gradient(165deg, #ff9a9e 0%, #fad0c4 20%, #fbc2eb 40%, #a6c1ee 60%, #84fab0 80%, #8fd3f4 100%)' },
  // the Zonnebloem look every new player starts with (owner, 2026-12-15: no longer a level-20 prize)
  { id: 'sunfield', sun: true, css: 'radial-gradient(circle at 84% 9%, #fffbe0 0 5%, #ffe979 6% 9%, rgba(255,233,121,.35) 10% 16%, transparent 17%), linear-gradient(180deg, #74c3f2 0%, #b9e3fb 36%, #fff3b8 60%, #f7cd4f 78%, #d99320 100%)' },
];
BGS.forEach(b => Object.defineProperty(b, 'name', { get: () => tx('bg_' + b.id) }));
const numBgs = BGS.filter(b => typeof b.need === 'number');

// ---------- effects per tile theme (2.02; owner, 17 Dec: "if you use other tile theme than sunflower you have no animations anymore?") ----------
// pair: the shower on every pair (board.js onMatch) · big: added on a big combo · fly: flies across the screen (flyBy) ·
// star: the puff on each win star (win.js). Every theme the same counts and timing as sunflower; a theme without an entry
// falls back to classic. Sunflower is exactly as before 2.02 (body.sunny and the sunny music stay sunflower only).
// fly: what crosses the board after a big combo. Only the bee on sunflower tiles (owner, 2026-12-18: a player took the
// Hollands bike and the Keuken cupcake flying over the board for a loose tile, "a flying bike"); other themes fly nothing.
const THEME_FX = Object.freeze({
  sunflower: Object.freeze({ pair: ['🌻', '🌼', '✨'], big: '🐝', fly: '🐝', star: ['🌻', '✨'] }),
  classic: Object.freeze({ pair: ['🎋', '🏮', '✨'], big: '🐉', fly: null, star: ['🏮', '✨'] }),
  animals: Object.freeze({ pair: ['🐾', '🍃', '✨'], big: '🦋', fly: null, star: ['🐾', '✨'] }),
  fruit: Object.freeze({ pair: ['🍓', '🍒', '✨'], big: '🐦', fly: null, star: ['🍒', '✨'] }),
  happy: Object.freeze({ pair: ['🌸', '💛', '✨'], big: '🎈', fly: null, star: ['🌸', '✨'] }),
  tiles_kitchen: Object.freeze({ pair: ['☕', '🥐', '✨'], big: '🧁', fly: null, star: ['☕', '✨'] }),
  tiles_dutch: Object.freeze({ pair: ['🌷', '🧀', '✨'], big: '🚲', fly: null, star: ['🌷', '✨'] }),
});
const themeFx = (id = S.theme) => THEME_FX[id] || THEME_FX.classic;

const bgLocked = b => !b.sun && totalStars() < b.need;
// what a player has equipped comes from what she owns (ShopEconomy), not from stars
function applyBg() {
  const id = ShopEconomy.resolveEquippedItem(S, 'bg');
  $('#bg').style.background = (findCatalogItem('bg', id) || BGS[0]).css;
  $('#bg').className = id === 'sunfield' ? 'sunfield' : '';
}
// ---------- the emoji style (owner, 2026-12-18: "I want an option in the app to switch between ios emotions and android",
// then "I want different Android phones to be able to switch to other brand emojis"; he chose "google, microsoft 3d and
// twitter"; Microsoft flat and OpenMoji were built and left out) ----------
// '' = the phone's own emoji (an iPhone: Apple's; an Android: its maker's, e.g. Samsung's), or one of the sets whose
// licence lets the game carry it (EMO_SETS). Apple, Samsung, WhatsApp, Facebook and the like may not be put in the app
// (their own, no licence for other apps); an iPhone or a Samsung keeps its own as the '' choice. Each set is a font with
// only the game's own emoji (fonts/emoji-<id>.ttf + a preview strip .png, made by tools/emoji_fonts.py), downloaded only
// when chosen. It draws the tiles, the flying emoji, the figure's tiles and every emoji in the texts (style.css --emo, --emo-face).
const EMO_SETS = [
  { id: 'android', font: 'OmaEmoAndroid', name: 'Google' },     // Noto, Android's own
  { id: '3d', font: 'OmaEmo3D', name: 'Microsoft 3D' },         // Fluent 3D, round and shaded
  { id: 'tw', font: 'OmaEmoTw', name: 'Twitter' },              // Twemoji (also Discord)
];
const EMO_FONTS = Object.fromEntries(EMO_SETS.map(e => [e.id, e.font]));
const EMO_SYS = "'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif";
const emoStyle = () => EMO_FONTS[S.emo] ? S.emo : '';
const emoFont = () => (EMO_FONTS[emoStyle()] ? EMO_FONTS[emoStyle()] + ',' : '') + EMO_SYS;   // for a canvas
const emoApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
// the name of the phone's own emoji: iPhone, the maker of an Android phone (newer apps tell it: Android.caps().maker), else "my phone"
function emoOwnName() {
  if (emoApple()) return 'iPhone';
  try { const m = window.Android && window.Android.caps ? String(JSON.parse(window.Android.caps()).maker || '') : '';
    if (/^[a-z][a-z0-9 -]{1,14}$/i.test(m)) return m.charAt(0).toUpperCase() + m.slice(1); } catch (e) { }
  return tx('emoOwn');
}
const emoChoices = () => [['', emoOwnName()], ...EMO_SETS.map(e => [e.id, e.name])];
const emoName = () => (emoChoices().find(c => c[0] === emoStyle()) || [])[1];
let emoReady = Promise.resolve();
function applyEmoji() {
  const st = emoStyle();
  for (const k of Object.keys(EMO_FONTS)) document.body.classList.toggle('emo-' + k, k === st);
  emoReady = st && document.fonts && document.fonts.load ? document.fonts.load(`40px ${EMO_FONTS[st]}`, '🌻').catch(() => {}) : Promise.resolve();
  emoReady.then(() => { if (typeof FX !== 'undefined' && FX.resetSprites) FX.resetSprites(); });
  return emoReady;
}
function setEmoji(st) {
  S.emo = EMO_FONTS[st] ? st : ''; save();   // (recorded with every open and start: lookInfo em)
  return applyEmoji();
}
function applyTheme() {
  S.theme = ShopEconomy.resolveEquippedItem(S, 'tiles');
  const sunny = S.theme === 'sunflower';
  document.body.classList.toggle('sunny', sunny);
  Sound.setMood(sunny ? 'sunny' : 'calm');
  applyFinish(); applyTray();
}
// tile colour and tray: CSS variables on body that the board's .tile and #tray rules read; the starter items set none, so the board keeps today's colours
function setLookVars(vars) { for (const [k, v] of Object.entries(vars)) v ? document.body.style.setProperty(k, v) : document.body.style.removeProperty(k); }
function applyFinish() {
  const it = findCatalogItem('finish', ShopEconomy.resolveEquippedItem(S, 'finish')), own = it && !it.starter;
  setLookVars({ '--tile-face': own && it.tileBg, '--tile-lip': own && it.tileLip, '--tile-rim': own && it.tileBorder });
}
function applyTray() {
  const it = findCatalogItem('tray', ShopEconomy.resolveEquippedItem(S, 'tray')), own = it && !it.starter;
  setLookVars({ '--tray-bg': own && it.trayBg, '--tray-well': own && it.trayWell, '--tray-lip': own && it.trayLip });
}
