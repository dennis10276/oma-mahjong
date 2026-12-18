// uses: core/*, rules, lang, tiles
/* Omajong — looks/looks: backgrounds, themes unlocked with stars, applying the equipped look. */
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
const THEME_FX = Object.freeze({
  sunflower: Object.freeze({ pair: ['🌻', '🌼', '✨'], big: '🐝', fly: '🐝', star: ['🌻', '✨'] }),
  classic: Object.freeze({ pair: ['🎋', '🏮', '✨'], big: '🐉', fly: '🐉', star: ['🏮', '✨'] }),
  animals: Object.freeze({ pair: ['🐾', '🍃', '✨'], big: '🦋', fly: '🦋', star: ['🐾', '✨'] }),
  fruit: Object.freeze({ pair: ['🍓', '🍒', '✨'], big: '🐦', fly: '🐦', star: ['🍒', '✨'] }),
  happy: Object.freeze({ pair: ['🌸', '💛', '✨'], big: '🎈', fly: '🎈', star: ['🌸', '✨'] }),
  tiles_kitchen: Object.freeze({ pair: ['☕', '🥐', '✨'], big: '🧁', fly: '🧁', star: ['☕', '✨'] }),
  tiles_dutch: Object.freeze({ pair: ['🌷', '🧀', '✨'], big: '🚲', fly: '🚲', star: ['🌷', '✨'] }),
});
const themeFx = (id = S.theme) => THEME_FX[id] || THEME_FX.classic;

const bgLocked = b => !b.sun && totalStars() < b.need;
// what a player has equipped comes from what she owns (ShopEconomy), not from stars
function applyBg() {
  const id = ShopEconomy.resolveEquippedItem(S, 'bg');
  $('#bg').style.background = (findCatalogItem('bg', id) || BGS[0]).css;
  $('#bg').className = id === 'sunfield' ? 'sunfield' : '';
}
// ---------- the emoji style (owner, 2026-12-18: "I want an option in the app to switch between ios emotions and android") ----------
// '' = the phone's own emoji (an iPhone: Apple's; Android: the phone's, mostly Google's), 'android' = Google's Noto emoji,
// '3d' = Microsoft's Fluent 3D emoji, the round shaded look closest to the iPhone's. Apple's own emoji may not be put in
// the app (they are Apple's, licensed only on Apple's devices): an iPhone keeps them as its '' choice. Both are fonts with
// only the game's own emoji (fonts/emoji-*.ttf, made by tools/emoji_fonts.py), downloaded only when chosen. They draw the
// tiles, the flying emoji, the figure's tiles and every emoji in the texts (style.css --emo, --emo-face).
const EMO_FONTS = { android: 'OmaEmoAndroid', '3d': 'OmaEmo3D' };
const EMO_SYS = "'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif";
const emoStyle = () => EMO_FONTS[S.emo] ? S.emo : '';
const emoFont = () => (EMO_FONTS[emoStyle()] ? EMO_FONTS[emoStyle()] + ',' : '') + EMO_SYS;   // for a canvas
const emoApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const emoAndroid = () => /Android/i.test(navigator.userAgent) || !!window.Android;
// the choices in Settings, [value, name]: the phone's own first, named after the phone
const emoChoices = () => emoApple() ? [['', 'iPhone'], ['android', 'Android'], ['3d', '3D']]
  : emoAndroid() ? [['', 'Android'], ['3d', '3D']] : [['android', 'Android'], ['3d', '3D']];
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
