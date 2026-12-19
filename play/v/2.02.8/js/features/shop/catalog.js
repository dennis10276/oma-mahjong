/* Oma's Mahjong — the coin shop catalog, economy rules and legacy unlock IDs. */
'use strict';

const SHOP_RULES = Object.freeze({
  startCap: 250,
  coins: Object.freeze({
    freshBase: 2,
    fullMainWinsPerWeek: 60,
    perfect: 2,
    bigBoard: 4,
    bigEvery: 10,
    dailyBase: 4,
    upgrade3Star: 4,
    goldPair: 1,
    lucky: 3,
    jokerFinale: 3,
    flow: 1,
    autoFinish: 2,
    task: 2,
  }),
  week: Object.freeze({
    steps: Object.freeze([25, 15, 15, 5, 5, 5]),
    minStep: 2,
    dailyPt: 20,
    epoch: 2,
  }),
  cups: Object.freeze({
    tiers: Object.freeze([
      Object.freeze({ id: 'bronze', pt: 100, coins: 15, ico: '🥉' }),
      Object.freeze({ id: 'silver', pt: 250, coins: 25, ico: '🥈' }),
      Object.freeze({ id: 'gold', pt: 420, coins: 40, ico: '🥇' }),
      Object.freeze({ id: 'diamond', pt: 600, coins: 60, ico: '💎' }),
    ]),
    repeatStep: 180,
    repeatCoins: 30,
    prMin: 100,
    prCoins: 20,
  }),
  grit: Object.freeze({
    minClear: 0.60,
    petals: 5,
    coins: 15,
    perDay: 3,      // petals a day at most (2.02: every lost try at 60%+ gives one; before, one a day)
  }),
  // 2.02: the gift follows the daily-puzzle streak (rewards/streak.js): day 1-7 byDay, then `after`, every 7th day `weekly`;
  // no streak: `base`. Never less than `base`.
  dailyGift: Object.freeze({
    base: 5,
    byDay: Object.freeze([5, 5, 6, 6, 8, 8, 12]),
    after: 8,
    weekly: 12,
  }),
  chest: Object.freeze({
    coins: 15,
  }),
  winStreak: Object.freeze({
    momentumAt: 3,
  }),
  undo: Object.freeze({
    enabled: true,
    price: 600,
    freePerWeek: 1,
    maxBuyPerWeek: 2,
    maxStock: 3,
    maxUsePerLevel: 1,
    giftable: false,
  }),
  peek: Object.freeze({
    enabled: true,
    price: 450,
    freePerWeek: 1,
    maxBuyPerWeek: 2,
    maxStock: 3,
    maxUsePerLevel: 1,
    durationMs: 4000,
    giftable: false,
  }),
});

/** Match `msgKey(pid)` / `isMsgKey(id)` convention in `source/www/js/rules.js`. */
function giftKey(pid) {
  const s = String(pid || '');
  return s.startsWith('test-') ? 'test-gift-' + s.slice(5) : 'gift-' + s;
}

function isGiftKey(id) {
  const s = String(id || '');
  return s.startsWith('gift-') || s.startsWith('test-gift-');
}

/** Legacy `looks.js` star thresholds used once during `omamj.v1` -> `econV: 2` migration. */
const LEGACY_BG_NEEDS = Object.freeze({
  jade: 0,
  sunrise: 8,
  lavender: 20,
  ocean: 40,
  blossom: 65,
  forest: 95,
  night: 130,
  gold: 180,
  rainbow: 250,
});

const EARNED_FRAMES = Object.freeze(['none', 'bronze', 'silver', 'gold', 'sun', 'heart', 'rainbow', 'crown']);

const STARTER_OWNED = Object.freeze({
  tiles: Object.freeze(['sunflower', 'classic']),
  bg: Object.freeze(['sunfield', 'jade']),
  finish: Object.freeze(['fin_ivory']),
  tray: Object.freeze(['tray_honey']),
  fx: Object.freeze(['fx_sun']),
  music: Object.freeze(['mus_piano', 'mus_sunflower']),
  sfx: Object.freeze(['sfx_ivory']),
  frame: Object.freeze(['none']),
  title: Object.freeze([]),
  fig: Object.freeze(['outfit_tulip', 'outfit_sky', 'hat_curlers', 'glasses_round', 'glasses_square', 'hand_coffee', 'shoes_normal']),
  avatar: Object.freeze(['av_oma', 'av_opa', 'av_smile', 'av_sun', 'av_cat', 'av_dog', 'av_tulip', 'av_star', 'av_fly', 'av_clover', 'av_hat', 'av_rocket']),
});

const SHOP_CATALOG = Object.freeze({
  tiles: Object.freeze([
    { id: 'classic', price: 0, starter: true, icon: '🀄', nl: 'Klassiek', en: 'Classic', subNl: 'Tijdloze Mahjong-stenen', subEn: 'Timeless Mahjong tiles', swatchBg: '#FFFDF3' },
    { id: 'fruit', price: 80, legacy: true, icon: '🍎', nl: 'Lekkernijen', en: 'Treats', subNl: 'Fruit en lekkers', subEn: 'Fruit and treats', swatchBg: '#FFE8D8' },
    { id: 'animals', price: 80, legacy: true, icon: '🐶', nl: 'Dieren', en: 'Animals', subNl: 'Vrolijke dieren', subEn: 'Cheerful animals', swatchBg: '#E7F4E4' },
    { id: 'happy', price: 85, legacy: true, icon: '🌸', nl: 'Vrolijk', en: 'Cheerful', subNl: 'Kleurrijke symbolen', subEn: 'Colorful symbols', swatchBg: '#FFEBF3' },
    { id: 'sunflower', price: 0, starter: true, icon: '🌻', nl: 'Zonnebloem', en: 'Sunflower', subNl: 'Geliefd zonnethema', subEn: 'Beloved sunny theme', swatchBg: '#FFF5BE' },
    { id: 'tiles_kitchen', price: 110, icon: '☕', nl: 'Gezellige Keuken', en: 'Cozy Kitchen', subNl: 'Koffie en gebak', subEn: 'Coffee and pastries', swatchBg: '#FFEEDA' },
    { id: 'tiles_dutch', price: 120, icon: '🌷', nl: 'Hollands', en: 'Dutch Icons', subNl: 'Tulp, fiets en molen', subEn: 'Tulip, bike & windmill', swatchBg: '#FFE7E0' },
  ]),

  finish: Object.freeze([
    { id: 'fin_ivory', price: 0, starter: true, icon: '⬜', nl: 'Klassiek Ivoor', en: 'Classic Ivory', subNl: 'Warm roomwit', subEn: 'Warm ivory', tileBg: '#FFFDF3', tileLip: '#CFC292', tileBorder: '#E8DBB4', tileInk: '#382618', tileInset: 'none', swatchBg: '#FFFDF3' },
    { id: 'fin_bamboo', price: 90, icon: '🎋', nl: 'Bamboe', en: 'Bamboo', subNl: 'Natuurlijk hout', subEn: 'Natural bamboo', tileBg: 'repeating-linear-gradient(0deg, #F3E0AE 0px, #F3E0AE 5px, #EBD295 5px, #EBD295 7px)', tileLip: '#967028', tileBorder: '#C79D4B', tileInk: '#3B2A0E', tileInset: 'none', swatchBg: '#F3E0AE' },
    { id: 'fin_slate', price: 100, icon: '🪨', nl: 'Donker Leisteen', en: 'Dark Slate', subNl: 'Rustig voor de avond', subEn: 'Calm evening look', tileBg: 'linear-gradient(180deg, #434D5C, #28303B)', tileLip: '#141920', tileBorder: '#6C7A8F', tileInk: '#FFFAF0', tileInset: 'none', swatchBg: '#353D49' },
    { id: 'fin_delft', price: 110, icon: '🏺', nl: 'Delfts Blauw', en: 'Delft Blue', subNl: 'Porseleinen randje', subEn: 'Porcelain trim', tileBg: '#F4F9FF', tileLip: '#184482', tileBorder: '#2763B5', tileInk: '#173C6E', tileInset: 'inset 0 0 0 2px #9EC2F0', swatchBg: '#DCEBFF' },
  ]),

  tray: Object.freeze([
    { id: 'tray_honey', price: 0, starter: true, icon: '🍯', nl: 'Honingbakje', en: 'Honey Tray', subNl: 'Warme standaardrand', subEn: 'Warm honey tray', trayBg: '#CF8A1D', trayWell: '#B27012', trayLip: '#8A5409', swatchBg: '#CF8A1D' },
    { id: 'tray_oak', price: 80, icon: '🪵', nl: 'Eikenhout', en: 'Oak Wood', subNl: 'Warm bruin hout', subEn: 'Warm oak timber', trayBg: '#8A562F', trayWell: '#693E1E', trayLip: '#472811', swatchBg: '#8A562F' },
    { id: 'tray_wicker', price: 85, icon: '🧺', nl: 'Rieten Mand', en: 'Woven Basket', subNl: 'Gezellig gevlochten', subEn: 'Cozy woven rim', trayBg: '#D6A45C', trayWell: '#B5843E', trayLip: '#875F25', swatchBg: '#D6A45C' },
    { id: 'tray_sage', price: 90, icon: '🌿', nl: 'Saliegroen', en: 'Sage Wood', subNl: 'Zacht tuingroen', subEn: 'Soft garden sage', trayBg: '#5E8C6A', trayWell: '#456E50', trayLip: '#2E4F37', swatchBg: '#5E8C6A' },
    { id: 'tray_velvet', price: 100, icon: '🟣', nl: 'Fluweel', en: 'Velvet', subNl: 'Diep bordeaux', subEn: 'Deep burgundy', trayBg: '#7D2846', trayWell: '#5C1A31', trayLip: '#3B0D1D', swatchBg: '#7D2846' },
    { id: 'tray_gold', price: 125, icon: '✨', nl: 'Goudrand', en: 'Gold Trim', subNl: 'Luxe gouden rand', subEn: 'Golden rim', trayBg: '#F0C044', trayWell: '#BE8A17', trayLip: '#8A6006', swatchBg: '#F0C044' },
  ]),

  bg: Object.freeze([
    { id: 'jade', price: 0, starter: true, icon: '💚', nl: 'Jade', en: 'Jade', subNl: 'Klassiek speeltafelgroen', subEn: 'Classic jade table', css: 'radial-gradient(circle at 50% 25%, #34b088 0%, #14795d 45%, #0a4a3a 100%)' },
    { id: 'sunrise', price: 60, legacy: true, icon: '🌅', nl: 'Zonsopgang', en: 'Sunrise', subNl: 'Warme ochtendgloed', subEn: 'Warm morning glow', css: 'linear-gradient(170deg, #ffc28f 0%, #ff8a7a 45%, #c4497e 100%)' },
    { id: 'lavender', price: 65, legacy: true, icon: '💜', nl: 'Lavendel', en: 'Lavender', subNl: 'Zacht paars', subEn: 'Soft violet table', css: 'linear-gradient(165deg, #c9adff 0%, #8f6ce8 50%, #5a3fb5 100%)' },
    { id: 'ocean', price: 70, legacy: true, icon: '🌊', nl: 'Oceaan', en: 'Ocean', subNl: 'Fris zeeblauw', subEn: 'Fresh sea blue', css: 'linear-gradient(170deg, #63e6dc 0%, #2b9fd8 50%, #1b56a3 100%)' },
    { id: 'blossom', price: 75, legacy: true, icon: '🌺', nl: 'Bloesem', en: 'Blossom', subNl: 'Zachte lentebloesem', subEn: 'Soft spring blossom', css: 'radial-gradient(circle at 25% 15%, #ffe4ef 0%, #ffaccb 45%, #d9638f 100%)' },
    { id: 'forest', price: 80, legacy: true, icon: '🌲', nl: 'Bos', en: 'Forest', subNl: 'Natuurlijk bosgroen', subEn: 'Deep woodland green', css: 'linear-gradient(170deg, #b3e36d 0%, #56ab2f 50%, #285f1a 100%)' },
    { id: 'night', price: 90, legacy: true, icon: '✨', nl: 'Sterrennacht', en: 'Starry night', subNl: 'Kalm avondblauw', subEn: 'Calm starry sky', css: 'radial-gradient(1.5px 1.5px at 20% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 70% 15%, #fff, transparent), radial-gradient(2px 2px at 85% 60%, #fff, transparent), radial-gradient(1.5px 1.5px at 35% 75%, #fff, transparent), radial-gradient(1px 1px at 55% 45%, #fff, transparent), radial-gradient(circle at 50% 0%, #3d4fa8 0%, #1d2260 55%, #0c0f30 100%)' },
    { id: 'sunfield', price: 0, starter: true, icon: '🌻', nl: 'Zonnebloemveld', en: 'Sunflower field', subNl: 'Lucht en goud', subEn: 'Sky and gold', css: 'radial-gradient(circle at 84% 9%, #fffbe0 0 5%, #ffe979 6% 9%, rgba(255,233,121,.35) 10% 16%, transparent 17%), linear-gradient(180deg, #74c3f2 0%, #b9e3fb 36%, #fff3b8 60%, #f7cd4f 78%, #d99320 100%)' },
    { id: 'gold', price: 105, legacy: true, icon: '🏆', nl: 'Goud', en: 'Gold', subNl: 'Warme goudgloed', subEn: 'Warm golden sheen', css: 'linear-gradient(160deg, #fff1a8 0%, #f5c043 45%, #b87a0a 100%)' },
    { id: 'rainbow', price: 115, legacy: true, icon: '🌈', nl: 'Regenboog', en: 'Rainbow', subNl: 'Kleurrijk pastel', subEn: 'Soft pastel rainbow', css: 'linear-gradient(165deg, #ff9a9e 0%, #fad0c4 20%, #fbc2eb 40%, #a6c1ee 60%, #84fab0 80%, #8fd3f4 100%)' },
    { id: 'surf_linen', price: 85, icon: '🧵', nl: 'Linnen Tafel', en: 'Linen Table', subNl: 'Zacht warm linnen', subEn: 'Warm soft cloth', css: 'linear-gradient(180deg, #EFE4CF 0%, #DFCCB0 100%)' },
    { id: 'surf_terrace', price: 95, icon: '🌿', nl: 'Zonnig Terras', en: 'Sunny Terrace', subNl: 'Fris tuingroen', subEn: 'Fresh garden green', css: 'linear-gradient(180deg, #A7E4BE 0%, #60B884 100%)' },
    { id: 'surf_dusk', price: 105, icon: '🌙', nl: 'Zomeravond', en: 'Summer Dusk', subNl: 'Rustig donkerblauw', subEn: 'Calm dusk blue', css: 'linear-gradient(180deg, #273E66 0%, #17243D 100%)' },
  ]),

  fx: Object.freeze([
    // Keep the existing save entitlement for the free win.
    { id: 'fx_sun', style: 'rain', price: 0, starter: true, icon: '🌻', nl: 'Zonnebloemregen', en: 'Sunflower Rain', subNl: 'Zonnige regen', subEn: 'Gentle sunny rain', particles: ['🌻', '✨', '💛'] },
  ]),

  music: Object.freeze([
    // Free starters (2): mus_piano + mus_sunflower (`audio.js` `startSunny()` preserved)
    { id: 'mus_piano', group: 'cozy', price: 0, starter: true, icon: '🎹', nl: 'Zonnebloem Piano', en: 'Sunflower Piano', subNl: 'Warm en rustig', subEn: 'Warm and gentle', synth: 'piano', notes: [261.6, 329.6, 392.0, 523.3, 493.9, 392.0, 329.6, 293.7], wave: 'sine', tempo: 370, overtone: 2.0, decay: 0.48 },
    { id: 'mus_sunflower', group: 'cozy', price: 0, starter: true, icon: '🌻', nl: 'Zomerwals', en: 'Summer Waltz', subNl: 'Vertrouwde vogelzang', subEn: 'Classic summer waltz', mood: 'sunny', synth: 'sunflower', notes: [392.0, 493.9, 587.3, 784.0, 659.3, 587.3, 493.9, 440.0], wave: 'sine', tempo: 360, overtone: 2.0, decay: 0.50 },
    // Classical (3 ready)
    { id: 'mus_moonlight', group: 'classical', price: 105, icon: '🌕', nl: 'Maanlicht Sonate', en: 'Moonlight Sonata', subNl: 'Beethoven sfeer', subEn: 'Calm evening sonata', notes: [277.2, 329.6, 415.3, 277.2, 329.6, 415.3, 392.0, 329.6], wave: 'sine', tempo: 420, overtone: 2.0, decay: 0.56 },
    { id: 'mus_clair', group: 'classical', price: 115, icon: '🌙', nl: 'Clair de Lune', en: 'Clair de Lune', subNl: 'Debussy dromerig', subEn: 'Dreamy classical keys', notes: [349.2, 440.0, 523.3, 698.5, 659.3, 523.3, 440.0, 392.0], wave: 'sine', tempo: 430, overtone: 2.0, softAttack: 0.04, decay: 0.60 },
    { id: 'mus_waltz', group: 'classical', price: 100, icon: '🩰', nl: 'Weense Wals', en: 'Vienna Waltz', subNl: 'Zachte strijkerswals', subEn: 'Graceful classic waltz', notes: [261.6, 392.0, 392.0, 329.6, 392.0, 392.0, 349.2, 440.0], wave: 'triangle', tempo: 350, overtone: 2.0, softAttack: 0.035, decay: 0.44 },
    // Mahjong & Zen (4 ready: 3 melodic + Waterval)
    { id: 'mus_guzheng', group: 'zen', price: 95, icon: '🎋', nl: 'Bamboetuin', en: 'Bamboo Garden', subNl: 'Zachte Oosterse harp', subEn: 'Peaceful garden pluck', notes: [293.7, 329.6, 440.0, 587.3, 493.9, 440.0, 329.6, 293.7], wave: 'triangle', tempo: 340, overtone: 2.0, decay: 0.50 },
    { id: 'mus_lotus', group: 'zen', price: 100, icon: '🪷', nl: 'Lotusvijver', en: 'Lotus Pond', subNl: 'Drijvende zenklanken', subEn: 'Still water pentatonic', notes: [261.6, 293.7, 392.0, 440.0, 523.3, 440.0, 392.0, 293.7], wave: 'sine', tempo: 420, overtone: 2.0, decay: 0.58 },
    { id: 'mus_teahouse', group: 'zen', price: 90, icon: '🍵', nl: 'Theehuis Melodie', en: 'Teahouse Melody', subNl: 'Snaren bij de thee', subEn: 'Warm Asian tea mood', notes: [329.6, 392.0, 440.0, 523.3, 659.3, 523.3, 440.0, 392.0], wave: 'sine', tempo: 370, overtone: 1.5, decay: 0.48 },
    { id: 'mus_waterfall', group: 'zen', price: 95, icon: '🏞️', nl: 'Waterval', en: 'Waterfall', subNl: 'Stromend water', subEn: 'Gentle flowing cascade', synth: 'waterfall', auditionId: 'aud_waterval' },
    // Cozy & Warm (5 ready buyable: 4 melodic + Zachte regen)
    { id: 'mus_guitar', group: 'cozy', price: 85, icon: '🎸', nl: 'Gitaar', en: 'Acoustic Guitar', subNl: 'Zonnig tokkelspel', subEn: 'Sunny fingerpicking', notes: [293.7, 370.0, 440.0, 587.3, 493.9, 440.0, 370.0, 329.6], wave: 'triangle', tempo: 320, overtone: 2.0, decay: 0.42 },
    { id: 'mus_rain', group: 'cozy', price: 90, icon: '🌧️', nl: 'Zachte regen', en: 'Soft Rain', subNl: 'Regen en piano', subEn: 'Gentle rain and soft piano', synth: 'rain', auditionId: 'aud_zachte_regen' },
    { id: 'mus_box', group: 'cozy', price: 100, icon: '🎼', nl: 'Muziekdoos', en: 'Music Box', subNl: 'Nostalgisch helder', subEn: 'Nostalgic chime', notes: [523.3, 659.3, 784.0, 1046.5, 987.8, 784.0, 659.3, 587.3], wave: 'sine', tempo: 290, overtone: 3.0, decay: 0.36 },
    { id: 'mus_cafe', group: 'cozy', price: 100, icon: '🥐', nl: 'Frans Café', en: 'French Café', subNl: 'Gezellige wals', subEn: 'Cozy cafe waltz', notes: [329.6, 392.0, 493.9, 659.3, 587.3, 493.9, 392.0, 349.2], wave: 'triangle', tempo: 340, overtone: 1.5, decay: 0.42 },
    { id: 'mus_harp', group: 'cozy', price: 110, icon: '🎶', nl: 'Klassieke Harp', en: 'Classical Harp', subNl: 'Heldere snaren', subEn: 'Golden harp arpeggio', notes: [392.0, 493.9, 587.3, 784.0, 987.8, 784.0, 587.3, 493.9], wave: 'sine', tempo: 300, overtone: 2.0, decay: 0.52 },
  ]),

  sfx: Object.freeze([
    // Mahjong & Tiles (1 starter + 7 buyable)
    { id: 'sfx_ivory', group: 'mahjong', price: 0, starter: true, icon: '🀄', nl: 'Klassiek Ivoor', en: 'Classic Ivory', subNl: 'Heldere stenen tik', subEn: 'Crisp tile clack', freq: 540, type: 'triangle', synth: 'clack', clickFreq: 2100, matchRatios: [1.26, 1.5, 2.0] },
    { id: 'sfx_mahjong_clack', group: 'mahjong', price: 80, icon: '🎴', nl: 'Mahjongsteen', en: 'Authentic Tile Clack', subNl: 'Stevige tik op tafel', subEn: 'Snappy ivory tile snap', freq: 460, type: 'triangle', synth: 'clack', clickFreq: 2700, matchRatios: [1.19, 1.5, 1.89] },
    { id: 'sfx_jade', group: 'mahjong', price: 90, icon: '💎', nl: 'Jaden Stenen', en: 'Jade Stones', subNl: 'Koele edelsteenklank', subEn: 'Cool mineral ring', freq: 680, type: 'sine', synth: 'mineral', overtone: 2.58, matchRatios: [1.25, 1.5, 2.0] },
    { id: 'sfx_marimba', group: 'mahjong', price: 85, icon: '🎵', nl: 'Warme Marimba', en: 'Warm Marimba', subNl: 'Zachte houten plop', subEn: 'Warm bouncy wood chime', freq: 490, type: 'sine', synth: 'mallet', matchRatios: [1.25, 1.5, 1.88] },
    { id: 'sfx_felt', group: 'mahjong', price: 75, icon: '🧶', nl: 'Vilt & Ivoor', en: 'Felt & Ivory', subNl: 'Tik op viltkleed', subEn: 'Soft felted table tap', freq: 390, type: 'sine', synth: 'clack', clickFreq: 1350, matchRatios: [1.2, 1.5] },
    { id: 'sfx_wood', group: 'mahjong', price: 70, icon: '🪵', nl: 'Warm Hout', en: 'Warm Wood', subNl: 'Zachte houtblokjes', subEn: 'Soft woodblocks', freq: 330, type: 'sine', synth: 'mallet', matchRatios: [1.25, 1.5] },
    { id: 'sfx_bamboo', group: 'mahjong', price: 75, icon: '🎋', nl: 'Bamboe Tik', en: 'Bamboo Click', subNl: 'Holle bamboeklik', subEn: 'Hollow bamboo knock', freq: 420, type: 'triangle', synth: 'clack', clickFreq: 1850, matchRatios: [1.25, 1.5] },
    { id: 'sfx_kalimba', group: 'mahjong', price: 80, icon: '🪘', nl: 'Zachte Kalimba', en: 'Soft Kalimba', subNl: 'Duimpianootje', subEn: 'Gentle thumb piano', freq: 620, type: 'sine', synth: 'plucked', overtone: 2.0, matchRatios: [1.25, 1.5, 2.0] },
    // Classical Instruments (7 buyable)
    { id: 'sfx_piano', group: 'classical', price: 80, icon: '🎹', nl: 'Klassieke Piano', en: 'Classical Piano', subNl: 'Heldere vleugel', subEn: 'Warm grand piano notes', freq: 523.3, type: 'triangle', synth: 'classical_key', overtone: 2.0, matchRatios: [1.25, 1.5, 2.0] },
    { id: 'sfx_pizzicato', group: 'classical', price: 90, icon: '🎻', nl: 'Pizzicato Viool', en: 'Pizzicato Violin', subNl: 'Getokkelde viool', subEn: 'Playful plucked strings', freq: 587.3, type: 'triangle', synth: 'plucked', overtone: 1.5, matchRatios: [1.25, 1.5, 2.0] },
    { id: 'sfx_celesta', group: 'classical', price: 95, icon: '✨', nl: 'Celesta Klokje', en: 'Celesta Bell', subNl: 'Sprookjesbel', subEn: 'Clockwork fairy chime', freq: 880.0, type: 'sine', synth: 'classical_key', overtone: 2.0, matchRatios: [1.25, 1.5, 2.0] },
    { id: 'sfx_harpsichord', group: 'classical', price: 85, icon: '🎼', nl: 'Klavecimbel', en: 'Harpsichord', subNl: 'Barok getokkeld', subEn: 'Baroque plucked keys', freq: 587.3, type: 'triangle', synth: 'plucked', overtone: 2.0, bright: true, matchRatios: [1.25, 1.5, 1.88] },
    { id: 'sfx_flute', group: 'classical', price: 85, icon: '🌬️', nl: 'Dwarsfluit', en: 'Classical Flute', subNl: 'Luchtig en zacht', subEn: 'Airy soft woodwind', freq: 740.0, type: 'sine', synth: 'classical_key', overtone: 2.0, softAttack: true, matchRatios: [1.25, 1.5, 2.0] },
    { id: 'sfx_cello', group: 'classical', price: 90, icon: '🤎', nl: 'Warme Cello', en: 'Warm Cello', subNl: 'Diep en warm', subEn: 'Deep warm cello pluck', freq: 293.7, type: 'triangle', synth: 'plucked', overtone: 2.0, softAttack: true, matchRatios: [1.25, 1.5, 2.0] },
    { id: 'sfx_harp', group: 'classical', price: 95, icon: '🎶', nl: 'Harp Plukje', en: 'Harp Pluck', subNl: 'Zachte harpsnaar', subEn: 'Gentle harp pluck', freq: 690, type: 'triangle', synth: 'plucked', overtone: 2.0, matchRatios: [1.25, 1.5, 2.0] },
    // Nature & Chimes (5 buyable)
    { id: 'sfx_porcelain', group: 'nature', price: 80, icon: '🏺', nl: 'Porselein', en: 'Porcelain', subNl: 'Kopje-schotel tikje', subEn: 'Delicate ceramic tap', freq: 860, type: 'sine', synth: 'mineral', overtone: 2.76, matchRatios: [1.25, 1.5, 2.0] },
    { id: 'sfx_glass', group: 'nature', price: 85, icon: '🔔', nl: 'Glazen Klokjes', en: 'Glass Chimes', subNl: 'Kristalklokjes', subEn: 'Clear crystal chimes', freq: 980, type: 'triangle', synth: 'mineral', overtone: 2.42, matchRatios: [1.26, 1.5, 2.0] },
    { id: 'sfx_drops', group: 'nature', price: 75, icon: '💧', nl: 'Waterdruppels', en: 'Water Drops', subNl: 'Frisse waterplopjes', subEn: 'Fresh water blips', freq: 760, type: 'sine', synth: 'drop', sweep: 1.48, matchRatios: [1.26, 1.5, 2.0] },
    { id: 'sfx_bubble', group: 'nature', price: 80, icon: '🫧', nl: 'Zeepbel Plop', en: 'Soft Bubble Pop', subNl: 'Zachte bellenplop', subEn: 'Crisp bubbly pop', freq: 520, type: 'sine', synth: 'drop', sweep: 1.75, matchRatios: [1.25, 1.5, 1.88] },
    { id: 'sfx_dew', group: 'nature', price: 90, icon: '🍃', nl: 'Ochtenddauw', en: 'Morning Dew', subNl: 'Helder druppeltje', subEn: 'Sparkling dewdrop', freq: 1040, type: 'sine', synth: 'mineral', overtone: 2.15, matchRatios: [1.25, 1.5, 2.0] },
  ]),

  frame: Object.freeze([
    { id: 'none', price: 0, starter: true, icon: '⚪', nl: 'Geen', en: 'None', subNl: 'Standaard rand', subEn: 'Default ring', borderCss: '3px solid #DFCCA4', ringShadow: 'none' },
    { id: 'frm_sky', price: 75, icon: '🩵', nl: 'Hemelsblauw', en: 'Sky Ribbon', subNl: 'Frisse blauwe ring', subEn: 'Fresh sky border', borderCss: '3.5px solid #3C9AD4', ringShadow: '0 0 0 4px #C2E7FF' },
    { id: 'frm_tulip', price: 85, icon: '🌷', nl: 'Tulpenkrans', en: 'Tulip Wreath', subNl: 'Vrolijke voorjaarsrand', subEn: 'Cheerful spring wreath', borderCss: '3.5px solid #E25B84', ringShadow: '0 0 0 4px #FFD1E1' },
    { id: 'frm_delft', price: 95, icon: '🏺', nl: 'Delfts Blauw', en: 'Delft Blue', subNl: 'Porseleinen sierlijst', subEn: 'Porcelain border', borderCss: '3.5px solid #2763B5', ringShadow: '0 0 0 4px #CBE1FF' },
    { id: 'frm_velvet', price: 110, icon: '🟣', nl: 'Koninklijk Fluweel', en: 'Royal Velvet', subNl: 'Diep bordeaux & goud', subEn: 'Deep velvet & gold', borderCss: '3.5px solid #7D2846', ringShadow: '0 0 0 3px #F6D273, 0 0 0 5px #7D2846' },
    // the frames from before the shop (earned with prizes, family/profile.js): still earned for free, and buyable too.
    // The crown is only won by winning a week (owner, 2026-12-06): shown in the shop, never sold or given (`earnOnly`).
    // Earnable items cost 5x (owner, 2026-12-06: "Make earnable items X5 as expensive"), like Zonnebloem and Zonnebloemveld.
    // Their look is `.fr-<id>` in style.css, so the card draws them with that class (`ownLook`).
    { id: 'bronze', price: 300, legacy: true, ownLook: true, icon: '🥉', nl: 'Brons', en: 'Bronze', subNl: 'Warme bronzen rand', subEn: 'Warm bronze ring' },
    { id: 'silver', price: 350, legacy: true, ownLook: true, icon: '🥈', nl: 'Zilver', en: 'Silver', subNl: 'Glanzend zilver', subEn: 'Shiny silver ring' },
    { id: 'heart', price: 400, legacy: true, ownLook: true, icon: '💗', nl: 'Hartjes', en: 'Hearts', subNl: 'Roze gloed', subEn: 'Pink glow' },
    { id: 'sun', price: 425, legacy: true, ownLook: true, icon: '🌻', nl: 'Zonnebloem', en: 'Sunflower', subNl: 'Zonnig geel en groen', subEn: 'Sunny yellow and green' },
    { id: 'gold', price: 450, legacy: true, ownLook: true, icon: '🥇', nl: 'Goud', en: 'Gold', subNl: 'Gouden gloed', subEn: 'Golden glow' },
    { id: 'rainbow', price: 500, legacy: true, ownLook: true, icon: '🌈', nl: 'Regenboog', en: 'Rainbow', subNl: 'Vier kleurige ringen', subEn: 'Four colourful rings' },
    { id: 'crown', price: 0, earnOnly: 'how_weekWin', legacy: true, ownLook: true, icon: '👑', nl: 'Kroon', en: 'Crown', subNl: 'Met een kroontje erop', subEn: 'With a little crown on top' },
  ]),

  title: Object.freeze([
    { id: 'ttl_sun', price: 55, icon: '🌻', nl: 'Zonnebloem', en: 'Sunflower', subNl: 'Zonnige bijnaam', subEn: 'Sunny nickname' },
    { id: 'ttl_coffee', price: 60, icon: '☕', nl: 'Koffiepauze', en: 'Coffee Break', subNl: 'Even een bakkie erbij', subEn: 'Coffee in the other hand' },
    { id: 'ttl_cheese', price: 65, icon: '🧀', nl: 'Kaaskop', en: 'Cheese Fan', subNl: 'Echt Hollands', subEn: 'Proudly Dutch' },
    { id: 'ttl_cookie', price: 70, icon: '🍪', nl: 'Koekjesmonster', en: 'Cookie Monster', subNl: 'Voor de gezelligheid', subEn: 'Here for snacks and tiles' },
    { id: 'ttl_tea', price: 75, icon: '🫖', nl: 'Theeleut', en: 'Tea Cozy', subNl: 'Met een koekje erbij', subEn: 'With a biscuit on the side' },
    { id: 'ttl_couch', price: 85, icon: '🛋️', nl: 'Bankkoning', en: 'Couch Royalty', subNl: 'Lekker vanaf de bank', subEn: 'Playing from the sofa' },
    // 2.02: earned with the daily-puzzle streak (rewards/streak.js STREAK_RULES), never sold or given
    { id: 'ttl_streak7', price: 0, earnOnly: 'how_streak7', icon: '🔥', nl: 'Volhouder', en: 'Keeps Going', subNl: '7 dagen op rij', subEn: '7 days in a row' },
    { id: 'ttl_streak30', price: 0, earnOnly: 'how_streak30', icon: '🌟', nl: 'Trouwe Puzzelaar', en: 'Faithful Puzzler', subNl: '30 dagen op rij', subEn: '30 days in a row' },
    { id: 'ttl_streak100', price: 0, earnOnly: 'how_streak100', icon: '🏅', nl: 'Dagkampioen', en: 'Daily Champion', subNl: '100 dagen op rij', subEn: '100 days in a row' },
  ]),

  /* Avatars (a player asked for things to show off with, 2026-12-15; design: project files avatars/design.md).
     `icon` is what the player wears: S.avatar and scores/<pid>/avatar keep the emoji itself (max 8 characters),
     so old app versions and the ranking show it as before. Three kinds besides the 12 free ones:
     price = bought with coins; earnOnly = never sold or given, earned in the game (family/profile.js AVATAR_EARN);
     pass = comes with the Familiepas (being in a circle with a pass), never sold for coins or given. */
  avatar: Object.freeze([
    { id: 'av_oma', price: 0, starter: true, icon: '👵', nl: 'Oma', en: 'Grandma' },
    { id: 'av_opa', price: 0, starter: true, icon: '👴', nl: 'Opa', en: 'Grandpa' },
    { id: 'av_smile', price: 0, starter: true, icon: '😊', nl: 'Lach', en: 'Smile' },
    { id: 'av_sun', price: 0, starter: true, icon: '🌻', nl: 'Zonnebloem', en: 'Sunflower' },
    { id: 'av_cat', price: 0, starter: true, icon: '🐱', nl: 'Poes', en: 'Cat' },
    { id: 'av_dog', price: 0, starter: true, icon: '🐶', nl: 'Hond', en: 'Dog' },
    { id: 'av_tulip', price: 0, starter: true, icon: '🌷', nl: 'Tulp', en: 'Tulip' },
    { id: 'av_star', price: 0, starter: true, icon: '⭐', nl: 'Ster', en: 'Star' },
    { id: 'av_fly', price: 0, starter: true, icon: '🦋', nl: 'Vlinder', en: 'Butterfly' },
    { id: 'av_clover', price: 0, starter: true, icon: '🍀', nl: 'Klavertje', en: 'Clover' },
    { id: 'av_hat', price: 0, starter: true, icon: '🎩', nl: 'Hoge hoed', en: 'Top hat' },
    { id: 'av_rocket', price: 0, starter: true, icon: '🚀', nl: 'Raket', en: 'Rocket' },
    { id: 'av_frog', price: 70, icon: '🐸', nl: 'Kikker', en: 'Frog' },
    { id: 'av_dino', price: 80, icon: '🦖', nl: 'Dino', en: 'Dino' },
    { id: 'av_penguin', price: 90, icon: '🐧', nl: 'Pinguïn', en: 'Penguin' },
    { id: 'av_octopus', price: 100, icon: '🐙', nl: 'Octopus', en: 'Octopus' },
    { id: 'av_sloth', price: 110, icon: '🦥', nl: 'Luiaard', en: 'Sloth' },
    { id: 'av_unicorn', price: 120, icon: '🦄', nl: 'Eenhoorn', en: 'Unicorn' },
    { id: 'av_flamingo', price: 150, icon: '🦩', nl: 'Flamingo', en: 'Flamingo' },
    { id: 'av_witch', price: 150, icon: '🧙‍♀️', nl: 'Toverheks', en: 'Witch' },
    { id: 'av_rock', price: 300, rare: true, icon: '🎸', nl: 'Rockoma', en: 'Rock granny' },
    { id: 'av_dragon', price: 400, rare: true, icon: '🐲', nl: 'Draak', en: 'Dragon' },
    { id: 'av_owl', price: 0, earnOnly: 'how_av100', icon: '🦉', nl: 'Wijze uil', en: 'Wise owl' },
    { id: 'av_cool', price: 0, earnOnly: 'how_av300', icon: '😎', nl: 'Level 300-bril', en: 'Level 300 shades' },
    { id: 'av_ninja', price: 0, earnOnly: 'how_av3weeks', icon: '🥷', nl: 'Stille kampioen', en: 'Silent champion' },
    { id: 'av_sweet', price: 0, earnOnly: 'how_avHearts', icon: '🧁', nl: 'Lieverd', en: 'Sweetheart' },
    { id: 'av_family', price: 0, pass: true, icon: '👨‍👩‍👧', nl: 'Familie', en: 'Family' },
    { id: 'av_peacock', price: 0, pass: true, icon: '🦚', nl: 'Pauw', en: 'Peacock' },
    { id: 'av_fairy', price: 0, pass: true, icon: '🧚', nl: 'Fee', en: 'Fairy' },
  ]),

  /* The dressable figure's pieces (route B, owner 2026-12-16; art in features/figure/figure.js). `slot` + `piece` say
     what it puts on. Figures, skin and hair colour are always free and not listed here. The ladder (owner: "It should be
     hard to be fully dressed with cool stuff not buyable but with steil levels"):
       steep = the steep route's levels (S.level passed): the coolest, never sold or given
       sun = the sunny route's levels (sunLevel() passed): nice, less cool
       weeks = week wins (trophy for 1, the bigger crown for 3: "kroon ... mag wel later")
       pass = with the Familiepas; price = coins: only everyday things.
     Themes (owner, 2026-12-17): sunny pieces are garden, sun and little animals; steep pieces are mountain, show, gold
     and fire and get bigger the higher the level. On 2026-12-18 the owner: "We want grandma to earn cool stuff as well on
     the sunny route, just less flamboyant" (the rainbow jumper 145, lantern 225, dragonfly wings 240, sun crown 250, fox
     260 and sun suit 270 are that), and none of these words are shown in the game ("We should stop with saying in the
     app what I want outfits to do"). The same day: "We have a vikinhelm which looks too cool already for level 75 and we
     have a big hole for 75-225": the Viking helmet moved to 150, a climbing helmet is the hat of 75, the microphone moved
     down to 140 (the hand had nothing between 60 and 250).
     The top (owner, 2026-12-18: "The golden wings and golden suite should be from the latest current level on the steep
     rout ... When new levels come out we need cooler things then that for 500 or so. Make sure the max isnt reached yet"):
     the gold suit and the golden wings are the prize of the LAST level there is: they come on reaching level 350 (349
     won; 350 and up are closed, RULES.levels.blockedFrom). The owner then: "Make it 350 and 500 for dragon", and "Spread them": the dragon
     set is spread over the new levels (flame suit 400, dragon wings 450, flame crown 475, the dragon last at 500) and
     waits for them: a tap on its card says it comes with the new levels (figSoon, figure/wardrobe.js). `label: N` is the
     level a piece shows ("level 350") when that is the level reached, one more than the level won (`steep`). When
     levels are added, keep something cooler above the last open level.
     Above the dragon come three whole sets, each a suit, hat, back, hand, pet and shoes (owner, 2026-12-18, on three drawn
     looks: "Make C more themed in my mahjong game. I like B and A as well for 600-800 range but a but tuned down on the A
     one", then "swap A and B on when earned"): the night sky 600-700, diamond 720-800, and at level 999 the grandmaster of Oma's Mahjong, made of the game's own
     tiles, tray and sunflowers. That last one began as "a developer outfit which can be earned in level 999 for normal
     players": `dev` = also worn by whoever has the dashboard's switch "Ontwikkelaar" (figDev, figure/wardrobe.js).
     Nobody has a steep piece before its level: what 1.0 gave lower (gold at 300, the dragon set at 335-349) went back
     on 2026-12-18 (figKeepOld, the owner: "Take them back"), and so did the Viking helmet of a player below 150. `was: 150` on the headphones: whoever had passed that
     level in 1.0 keeps them.
     The headphones are plain and for coins now (owner, same day: "look basic and should just be buyable"). The wardrobe shows a slot as one
     list (figOrder): coins as listed here, then the earned pieces by level, week wins, Familiepas. */
  fig: Object.freeze([
    { id: 'outfit_tulip', slot: 'outfit', piece: 'tulip', price: 0, starter: true, nl: 'Tulpenroze', en: 'Tulip pink' },
    { id: 'outfit_sky', slot: 'outfit', piece: 'sky', price: 0, starter: true, nl: 'Hemelsblauw', en: 'Sky blue' },
    { id: 'outfit_sun', slot: 'outfit', piece: 'sun', price: 60, nl: 'Zonnig geel', en: 'Sunny yellow' },
    { id: 'outfit_delft', slot: 'outfit', piece: 'delft', price: 60, nl: 'Delfts blauw', en: 'Delft blue' },
    { id: 'outfit_sage', slot: 'outfit', piece: 'sage', price: 60, nl: 'Saliegroen', en: 'Sage green' },
    { id: 'outfit_velvet', slot: 'outfit', piece: 'velvet', price: 60, nl: 'Bordeaux', en: 'Burgundy' },
    { id: 'outfit_stripes', slot: 'outfit', piece: 'stripes', price: 80, nl: 'Bretons streepje', en: 'Breton stripes' },
    { id: 'outfit_dots', slot: 'outfit', piece: 'dots', price: 80, nl: 'Stippen', en: 'Polka dots' },
    { id: 'outfit_xmas', slot: 'outfit', piece: 'xmas', price: 90, nl: 'Kersttrui', en: 'Christmas jumper' },
    { id: 'outfit_overall', slot: 'outfit', piece: 'overall', price: 0, earnOnly: 'how_fig', sun: 60, nl: 'Tuinbroek', en: 'Dungarees' },
    { id: 'outfit_bloem', slot: 'outfit', piece: 'bloem', price: 0, earnOnly: 'how_fig', sun: 110, nl: 'Bloemetjes', en: 'Flower print' },
    { id: 'outfit_rainbow', slot: 'outfit', piece: 'rainbow', price: 0, earnOnly: 'how_fig', sun: 145, nl: 'Regenboogtrui', en: 'Rainbow jumper' },
    { id: 'outfit_bee', slot: 'outfit', piece: 'bee', price: 0, earnOnly: 'how_fig', sun: 185, nl: 'Bijenpak', en: 'Bee suit' },
    { id: 'outfit_sunsuit', slot: 'outfit', piece: 'sunsuit', price: 0, earnOnly: 'how_fig', sun: 270, nl: 'Zonnepak', en: 'Sun suit' },
    { id: 'outfit_disco', slot: 'outfit', piece: 'disco', price: 0, earnOnly: 'how_fig', steep: 125, nl: 'Discopak', en: 'Disco suit' },
    { id: 'outfit_leather', slot: 'outfit', piece: 'leather', price: 0, earnOnly: 'how_fig', steep: 200, nl: 'Leren jack', en: 'Leather jacket' },
    { id: 'outfit_gold', slot: 'outfit', piece: 'gold', price: 0, earnOnly: 'how_fig', steep: 349, label: 350, nl: 'Gouden pak', en: 'Gold suit' },
    { id: 'outfit_pimp', slot: 'outfit', piece: 'pimp', price: 0, earnOnly: 'how_fig', steep: 325, nl: 'Pimpjas', en: 'Fur coat' },
    { id: 'outfit_flame', slot: 'outfit', piece: 'flame', price: 0, earnOnly: 'how_fig', steep: 399, label: 400, nl: 'Vlammenpak', en: 'Flame suit' },
    { id: 'outfit_diamond', slot: 'outfit', piece: 'diamond', price: 0, earnOnly: 'how_fig', steep: 799, label: 800, nl: 'Diamanten pak', en: 'Diamond suit' },
    { id: 'outfit_galaxy', slot: 'outfit', piece: 'galaxy', price: 0, earnOnly: 'how_fig', steep: 699, label: 700, nl: 'Sterrenpak', en: 'Star suit' },
    { id: 'outfit_master', slot: 'outfit', piece: 'master', price: 0, earnOnly: 'how_fig', steep: 999, dev: true, nl: 'Grootmeesterpak', en: 'Grandmaster robe' },
    { id: 'hat_curlers', slot: 'hat', piece: 'curlers', price: 0, starter: true, nl: 'Krulspelden', en: 'Curlers' },
    { id: 'hat_santa', slot: 'hat', piece: 'santa', price: 60, nl: 'Kerstmuts', en: 'Santa hat' },
    { id: 'hat_cap', slot: 'hat', piece: 'cap', price: 70, nl: 'Pet', en: 'Cap' },
    { id: 'hat_beret', slot: 'hat', piece: 'beret', price: 80, nl: 'Baret', en: 'Beret' },
    { id: 'hat_beanie', slot: 'hat', piece: 'beanie', price: 90, nl: 'Wollen muts', en: 'Wool hat' },
    { id: 'hat_chef', slot: 'hat', piece: 'chef', price: 110, nl: 'Bakmuts', en: "Baker's hat" },
    { id: 'hat_cowboy', slot: 'hat', piece: 'cowboy', price: 130, nl: 'Cowboyhoed', en: 'Cowboy hat' },
    { id: 'hat_headphones', slot: 'hat', piece: 'headphones', price: 140, was: 150, nl: 'Koptelefoon', en: 'Headphones' },
    { id: 'hat_bow', slot: 'hat', piece: 'bow', price: 0, earnOnly: 'how_fig', sun: 10, nl: 'Strik', en: 'Bow' },
    { id: 'hat_straw', slot: 'hat', piece: 'straw', price: 0, earnOnly: 'how_fig', sun: 25, nl: 'Strohoed', en: 'Straw hat' },
    { id: 'hat_party', slot: 'hat', piece: 'party', price: 0, earnOnly: 'how_fig', sun: 100, nl: 'Feesthoedje', en: 'Party hat' },
    { id: 'hat_antennae', slot: 'hat', piece: 'antennae', price: 0, earnOnly: 'how_fig', sun: 160, nl: 'Bijenvoelsprieten', en: 'Bee antennae' },
    { id: 'hat_sunpin', slot: 'hat', piece: 'sunpin', price: 0, earnOnly: 'how_fig', sun: 215, nl: 'Zonnebloem in het haar', en: 'Sunflower hairpin' },
    { id: 'hat_suncrown', slot: 'hat', piece: 'suncrown', price: 0, earnOnly: 'how_fig', sun: 250, nl: 'Zonnekroon', en: 'Sun crown' },
    { id: 'hat_alpine', slot: 'hat', piece: 'alpine', price: 0, earnOnly: 'how_fig', steep: 25, nl: 'Berghoed met veer', en: 'Alpine hat' },
    { id: 'hat_helmet', slot: 'hat', piece: 'helmet', price: 0, earnOnly: 'how_fig', steep: 75, nl: 'Klimhelm', en: 'Climbing helmet' },
    { id: 'hat_viking', slot: 'hat', piece: 'viking', price: 0, earnOnly: 'how_fig', steep: 150, nl: 'Vikinghelm', en: 'Viking helmet' },
    { id: 'hat_mohawk', slot: 'hat', piece: 'mohawk', price: 0, earnOnly: 'how_fig', steep: 225, nl: 'Vuurkuif', en: 'Fire mohawk' },
    { id: 'hat_feathers', slot: 'hat', piece: 'feathers', price: 0, earnOnly: 'how_fig', steep: 270, nl: 'Carnavalskroon', en: 'Carnival crown' },
    { id: 'hat_flamecrown', slot: 'hat', piece: 'flamecrown', price: 0, earnOnly: 'how_fig', steep: 474, label: 475, nl: 'Vlammenkroon', en: 'Flame crown' },
    { id: 'hat_crystalcrown', slot: 'hat', piece: 'crystalcrown', price: 0, earnOnly: 'how_fig', steep: 774, label: 775, nl: 'Kristallen kroon', en: 'Crystal crown' },
    { id: 'hat_starhalo', slot: 'hat', piece: 'starhalo', price: 0, earnOnly: 'how_fig', steep: 659, label: 660, nl: 'Sterrenkrans', en: 'Star halo' },
    { id: 'hat_tilecrown', slot: 'hat', piece: 'tilecrown', price: 0, earnOnly: 'how_fig', steep: 999, dev: true, nl: 'Tegelkroon', en: 'Tile crown' },
    { id: 'hat_crown', slot: 'hat', piece: 'crown', price: 0, earnOnly: 'how_fig', weeks: 3, nl: 'Kroon', en: 'Crown' },
    { id: 'hat_flowers', slot: 'hat', piece: 'flowers', price: 0, pass: true, nl: 'Bloemenkrans', en: 'Flower crown' },
    { id: 'glasses_round', slot: 'glasses', piece: 'round', price: 0, starter: true, nl: 'Ronde bril', en: 'Round glasses' },
    { id: 'glasses_square', slot: 'glasses', piece: 'square', price: 0, starter: true, nl: 'Hoekige bril', en: 'Square glasses' },
    { id: 'glasses_cateye', slot: 'glasses', piece: 'cateye', price: 60, nl: 'Vlinderbril', en: 'Cat-eye glasses' },
    { id: 'glasses_monocle', slot: 'glasses', piece: 'monocle', price: 70, nl: 'Monocle', en: 'Monocle' },
    { id: 'glasses_star', slot: 'glasses', piece: 'star', price: 0, earnOnly: 'how_fig', sun: 50, nl: 'Sterrenbril', en: 'Star glasses' },
    { id: 'glasses_aviator', slot: 'glasses', piece: 'aviator', price: 0, earnOnly: 'how_fig', sun: 120, nl: 'Pilotenbril', en: 'Aviator glasses' },
    { id: 'glasses_daisy', slot: 'glasses', piece: 'daisy', price: 0, earnOnly: 'how_fig', sun: 175, nl: 'Madeliefjesbril', en: 'Daisy glasses' },
    { id: 'glasses_heart', slot: 'glasses', piece: 'heart', price: 0, earnOnly: 'how_fig', steep: 50, nl: 'Hartjesbril', en: 'Heart glasses' },
    { id: 'glasses_sun', slot: 'glasses', piece: 'sun', price: 0, earnOnly: 'how_fig', steep: 100, nl: 'Zonnebril', en: 'Sunglasses' },
    { id: 'glasses_ski', slot: 'glasses', piece: 'ski', price: 0, earnOnly: 'how_fig', steep: 165, nl: 'Skibril', en: 'Ski goggles' },
    { id: 'glasses_flame', slot: 'glasses', piece: 'flame', price: 0, earnOnly: 'how_fig', steep: 260, nl: 'Vlammenbril', en: 'Flame glasses' },
    { id: 'glasses_diamond', slot: 'glasses', piece: 'diamond', price: 0, earnOnly: 'how_fig', steep: 310, nl: 'Diamanten bril', en: 'Diamond glasses' },
    { id: 'hand_coffee', slot: 'hand', piece: 'coffee', price: 0, starter: true, nl: 'Koffie', en: 'Coffee' },
    { id: 'hand_paper', slot: 'hand', piece: 'paper', price: 40, nl: 'Krant', en: 'Newspaper' },
    { id: 'hand_cookie', slot: 'hand', piece: 'cookie', price: 50, nl: 'Koekje', en: 'Cookie' },
    { id: 'hand_tea', slot: 'hand', piece: 'tea', price: 60, nl: 'Theepot', en: 'Teapot' },
    { id: 'hand_phone', slot: 'hand', piece: 'phone', price: 70, nl: 'Telefoon', en: 'Phone' },
    { id: 'hand_balloon', slot: 'hand', piece: 'balloon', price: 70, nl: 'Ballon', en: 'Balloon' },
    { id: 'hand_tulips', slot: 'hand', piece: 'tulips', price: 80, nl: 'Bosje tulpen', en: 'Tulips' },
    { id: 'hand_cake', slot: 'hand', piece: 'cake', price: 90, nl: 'Taartje', en: 'Cake' },
    // the microphone was a steep piece (level 250) up to 1.0.2; the owner, 2026-12-18: "make it buyable". Whoever had earned it keeps it (`was`, figKeepOld)
    { id: 'hand_mic', slot: 'hand', piece: 'mic', price: 120, was: 250, wasV: 5, nl: 'Microfoon', en: 'Microphone' },
    { id: 'hand_can', slot: 'hand', piece: 'can', price: 0, earnOnly: 'how_fig', sun: 40, nl: 'Gieter', en: 'Watering can' },
    { id: 'hand_flower', slot: 'hand', piece: 'flower', price: 0, earnOnly: 'how_fig', sun: 75, nl: 'Zonnebloem', en: 'Sunflower' },
    { id: 'hand_basket', slot: 'hand', piece: 'basket', price: 0, earnOnly: 'how_fig', sun: 115, nl: 'Mandje appels', en: 'Apple basket' },
    { id: 'hand_knit', slot: 'hand', piece: 'knit', price: 0, earnOnly: 'how_fig', sun: 150, nl: 'Breiwerk', en: 'Knitting' },
    { id: 'hand_icecream', slot: 'hand', piece: 'icecream', price: 0, earnOnly: 'how_fig', sun: 200, nl: 'IJsje', en: 'Ice cream' },
    { id: 'hand_lantern', slot: 'hand', piece: 'lantern', price: 0, earnOnly: 'how_fig', sun: 225, nl: 'Lampion', en: 'Lantern' },
    { id: 'hand_flag', slot: 'hand', piece: 'flag', price: 0, earnOnly: 'how_fig', steep: 60, nl: 'Bergtopvlag', en: 'Summit flag' },
    { id: 'hand_boombox', slot: 'hand', piece: 'boombox', price: 0, earnOnly: 'how_fig', steep: 140, nl: 'Boombox', en: 'Boombox' },
    { id: 'hand_guitar', slot: 'hand', piece: 'guitar', price: 0, earnOnly: 'how_fig', steep: 280, nl: 'Gouden gitaar', en: 'Gold guitar' },
    { id: 'hand_torch', slot: 'hand', piece: 'torch', price: 0, earnOnly: 'how_fig', steep: 330, nl: 'Fakkel', en: 'Torch' },
    { id: 'hand_bigdiamond', slot: 'hand', piece: 'bigdiamond', price: 0, earnOnly: 'how_fig', steep: 759, label: 760, nl: 'Grote diamant', en: 'Big diamond' },
    { id: 'hand_starstaff', slot: 'hand', piece: 'starstaff', price: 0, earnOnly: 'how_fig', steep: 639, label: 640, nl: 'Sterrenstaf', en: 'Star staff' },
    { id: 'hand_goldtile', slot: 'hand', piece: 'goldtile', price: 0, earnOnly: 'how_fig', steep: 999, dev: true, nl: 'Gouden tegel', en: 'Golden tile' },
    { id: 'hand_welcome', slot: 'hand', piece: 'welcome', price: 0, earnOnly: 'how_invite', invite: 1, nl: 'Welkomstbloemen', en: 'Welcome flowers' },   // the first person who joins through my invite (circles/invite.js)
    { id: 'hand_trophy', slot: 'hand', piece: 'trophy', price: 0, earnOnly: 'how_fig', weeks: 1, nl: 'Beker', en: 'Trophy' },
    { id: 'shoes_normal', slot: 'shoes', piece: 'normal', price: 0, starter: true, nl: 'Gewone schoenen', en: 'Plain shoes' },
    { id: 'shoes_slippers', slot: 'shoes', piece: 'slippers', price: 50, nl: 'Pantoffels', en: 'Slippers' },
    { id: 'shoes_sneakers', slot: 'shoes', piece: 'sneakers', price: 60, nl: 'Sneakers', en: 'Sneakers' },
    { id: 'shoes_boots', slot: 'shoes', piece: 'boots', price: 70, nl: 'Regenlaarzen', en: 'Rain boots' },
    { id: 'shoes_pumps', slot: 'shoes', piece: 'pumps', price: 70, nl: 'Rode schoentjes', en: 'Red shoes' },
    { id: 'shoes_hiking', slot: 'shoes', piece: 'hiking', price: 80, nl: 'Wandelschoenen', en: 'Hiking boots' },
    { id: 'shoes_sandals', slot: 'shoes', piece: 'sandals', price: 0, earnOnly: 'how_fig', sun: 15, nl: 'Sandalen', en: 'Sandals' },
    { id: 'shoes_clogs', slot: 'shoes', piece: 'clogs', price: 0, earnOnly: 'how_fig', sun: 125, nl: 'Klompen', en: 'Clogs' },
    { id: 'shoes_flowerboots', slot: 'shoes', piece: 'flowerboots', price: 0, earnOnly: 'how_fig', sun: 165, nl: 'Bloemenlaarsjes', en: 'Flower boots' },
    { id: 'shoes_gold', slot: 'shoes', piece: 'gold', price: 0, earnOnly: 'how_fig', steep: 175, nl: 'Gouden sneakers', en: 'Gold sneakers' },
    { id: 'shoes_platform', slot: 'shoes', piece: 'platform', price: 0, earnOnly: 'how_fig', steep: 240, nl: 'Plateauzolen', en: 'Platform shoes' },
    { id: 'shoes_rocket', slot: 'shoes', piece: 'rocket', price: 0, earnOnly: 'how_fig', steep: 320, nl: 'Raketlaarzen', en: 'Rocket boots' },
    { id: 'shoes_crystal', slot: 'shoes', piece: 'crystal', price: 0, earnOnly: 'how_fig', steep: 719, label: 720, nl: 'Kristallen laarzen', en: 'Crystal boots' },
    { id: 'shoes_star', slot: 'shoes', piece: 'star', price: 0, earnOnly: 'how_fig', steep: 599, label: 600, nl: 'Sterrenlaarzen', en: 'Star boots' },
    { id: 'shoes_goldslip', slot: 'shoes', piece: 'goldslip', price: 0, earnOnly: 'how_fig', steep: 999, dev: true, nl: 'Gouden muiltjes', en: 'Golden slippers' },
    { id: 'pet_cat', slot: 'pet', piece: 'cat', price: 120, nl: 'Kat', en: 'Cat' },
    { id: 'pet_dog', slot: 'pet', piece: 'dog', price: 120, nl: 'Hond', en: 'Dog' },
    { id: 'pet_rabbit', slot: 'pet', piece: 'rabbit', price: 140, nl: 'Konijn', en: 'Rabbit' },
    { id: 'pet_hedgehog', slot: 'pet', piece: 'hedgehog', price: 140, nl: 'Egel', en: 'Hedgehog' },
    { id: 'pet_ladybug', slot: 'pet', piece: 'ladybug', price: 0, earnOnly: 'how_fig', sun: 35, nl: 'Lieveheersbeestje', en: 'Ladybird' },
    { id: 'pet_bee', slot: 'pet', piece: 'bee', price: 0, earnOnly: 'how_fig', sun: 90, nl: 'Bijtje', en: 'Little bee' },
    { id: 'pet_butterfly', slot: 'pet', piece: 'butterfly', price: 0, earnOnly: 'how_fig', sun: 140, nl: 'Vlinder', en: 'Butterfly' },
    { id: 'pet_snail', slot: 'pet', piece: 'snail', price: 0, earnOnly: 'how_fig', sun: 190, nl: 'Slak', en: 'Snail' },
    { id: 'pet_lamb', slot: 'pet', piece: 'lamb', price: 0, earnOnly: 'how_fig', sun: 230, nl: 'Lammetje', en: 'Lamb' },
    { id: 'pet_fox', slot: 'pet', piece: 'fox', price: 0, earnOnly: 'how_fig', sun: 260, nl: 'Vosje', en: 'Little fox' },
    { id: 'pet_goat', slot: 'pet', piece: 'goat', price: 0, earnOnly: 'how_fig', steep: 110, nl: 'Berggeit', en: 'Mountain goat' },
    { id: 'pet_eagle', slot: 'pet', piece: 'eagle', price: 0, earnOnly: 'how_fig', steep: 210, nl: 'Adelaar', en: 'Eagle' },
    { id: 'pet_leopard', slot: 'pet', piece: 'leopard', price: 0, earnOnly: 'how_fig', steep: 290, nl: 'Sneeuwluipaard', en: 'Snow leopard' },
    { id: 'pet_dragon', slot: 'pet', piece: 'dragon', price: 0, earnOnly: 'how_fig', steep: 499, label: 500, nl: 'Draak', en: 'Dragon' },
    { id: 'pet_icewolf', slot: 'pet', piece: 'icewolf', price: 0, earnOnly: 'how_fig', steep: 739, label: 740, nl: 'Witte wolf', en: 'White wolf' },
    { id: 'pet_planet', slot: 'pet', piece: 'planet', price: 0, earnOnly: 'how_fig', steep: 619, label: 620, nl: 'Eigen planeet', en: 'Own planet' },
    { id: 'pet_turtle', slot: 'pet', piece: 'turtle', price: 0, earnOnly: 'how_fig', steep: 999, dev: true, nl: 'Tegelschildpad', en: 'Tile turtle' },
    { id: 'pet_lion', slot: 'pet', piece: 'lion', price: 0, earnOnly: 'how_fig', weeks: 10, nl: 'Leeuw', en: 'Lion' },
    { id: 'pet_chick', slot: 'pet', piece: 'chick', price: 0, pass: true, nl: 'Kuiken', en: 'Chick' },
    { id: 'back_backpack', slot: 'back', piece: 'backpack', price: 80, nl: 'Rugzak', en: 'Backpack' },
    { id: 'back_flutter', slot: 'back', piece: 'flutter', price: 0, earnOnly: 'how_fig', sun: 155, nl: 'Vlindervleugels', en: 'Butterfly wings' },
    { id: 'back_dragonfly', slot: 'back', piece: 'dragonfly', price: 0, earnOnly: 'how_fig', sun: 240, nl: 'Libellenvleugels', en: 'Dragonfly wings' },
    { id: 'back_cape', slot: 'back', piece: 'cape', price: 0, earnOnly: 'how_fig', steep: 90, nl: 'Heldencape', en: 'Hero cape' },
    { id: 'back_peacock', slot: 'back', piece: 'peacock', price: 0, earnOnly: 'how_fig', steep: 190, nl: 'Pauwenstaart', en: 'Peacock tail' },
    { id: 'back_goldwings', slot: 'back', piece: 'goldwings', price: 0, earnOnly: 'how_fig', steep: 349, label: 350, nl: 'Gouden vleugels', en: 'Golden wings' },
    { id: 'back_dragonwings', slot: 'back', piece: 'dragonwings', price: 0, earnOnly: 'how_fig', steep: 449, label: 450, nl: 'Drakenvleugels', en: 'Dragon wings' },
    { id: 'back_crystalwings', slot: 'back', piece: 'crystalwings', price: 0, earnOnly: 'how_fig', steep: 789, label: 790, nl: 'Kristallen vleugels', en: 'Crystal wings' },
    { id: 'back_moon', slot: 'back', piece: 'moon', price: 0, earnOnly: 'how_fig', steep: 679, label: 680, nl: 'Maansikkel', en: 'Crescent moon' },
    { id: 'back_tilefan', slot: 'back', piece: 'tilefan', price: 0, earnOnly: 'how_fig', steep: 999, dev: true, nl: 'Tegelwaaier', en: 'Fan of tiles' },
    { id: 'back_mantle', slot: 'back', piece: 'mantle', price: 0, earnOnly: 'how_fig', weeks: 5, nl: 'Koningsmantel', en: 'Royal mantle' },
    { id: 'back_angel', slot: 'back', piece: 'angel', price: 0, pass: true, nl: 'Engelenvleugels', en: 'Angel wings' },
  ]),

  postcard: Object.freeze([
    { id: 'pc_free', price: 0, icon: '❤️', nl: 'Gewoon hartje', en: 'Regular Heart', subNl: 'Altijd gratis', subEn: 'Always free' },
    { id: 'pc_coffee', price: 5, icon: '☕', nl: 'Kopje koffie', en: 'Cup of Coffee', subNl: 'Even samen bijkletsen', subEn: 'Warm coffee break' },
    { id: 'pc_cheer', price: 5, icon: '💪', nl: "Zet 'm op!", en: "You've got this!", subNl: 'Voor een pittig level', subEn: 'For a tough level' },
    { id: 'pc_sun', price: 6, icon: '🌻', nl: 'Zonnebloem', en: 'Sunflower', subNl: 'Een straaltje zon', subEn: 'Little ray of sun' },
    { id: 'pc_bouquet', price: 6, icon: '💐', nl: 'Bloemetje', en: 'Flower Bouquet', subNl: 'Zomaar voor jou', subEn: 'Just for you' },
    { id: 'pc_proud', price: 8, icon: '💖', nl: 'Trots op jou', en: 'Proud of you', subNl: 'Speciale familiekaart', subEn: 'Special family card' },
  ]),
});

const ONE_TIME_CATS = Object.freeze(['tiles', 'finish', 'tray', 'bg', 'fx', 'music', 'sfx', 'frame', 'title', 'avatar', 'fig']);

function findCatalogItem(cat, id) {
  const list = SHOP_CATALOG[cat];
  if (!list) return null;
  return list.find(x => x.id === id) || null;
}

/** The avatar item a player wears (S.avatar / scores avatar hold the emoji itself). */
function avatarItemByIcon(icon) {
  return SHOP_CATALOG.avatar.find(x => x.icon === icon) || null;
}

function isStarterItem(cat, id) {
  const item = findCatalogItem(cat, id);
  return Boolean(item && item.starter && item.price === 0);
}

function catalogSummary() {
  let newCount = 0;
  let newCoins = 0;
  let legacyCount = 0;
  let legacyCoins = 0;
  let starterCount = 0;
  const byCat = {};

  for (const cat of ONE_TIME_CATS) {
    const items = SHOP_CATALOG[cat];
    let cNew = 0, cNewCoins = 0, cLeg = 0, cLegCoins = 0;
    for (const it of items) {
      if (it.earnOnly || it.pass) {
        continue;
      } else if (it.price === 0) {
        starterCount += 1;
      } else if (it.legacy) {
        legacyCount += 1;
        legacyCoins += it.price;
        cLeg += 1;
        cLegCoins += it.price;
      } else {
        newCount += 1;
        newCoins += it.price;
        cNew += 1;
        cNewCoins += it.price;
      }
    }
    byCat[cat] = { total: items.length, newCount: cNew, newCoins: cNewCoins, legacyCount: cLeg, legacyCoins: cLegCoins };
  }

  return {
    starterCount,
    newCount,
    newCoins,
    legacyCount,
    legacyCoins,
    totalBuyableCount: newCount + legacyCount,
    totalBuyableCoins: newCoins + legacyCoins,
    byCat,
  };
}

const catalogExports = {
  SHOP_RULES,
  SHOP_CATALOG,
  ONE_TIME_CATS,
  LEGACY_BG_NEEDS,
  EARNED_FRAMES,
  STARTER_OWNED,
  giftKey,
  isGiftKey,
  findCatalogItem,
  avatarItemByIcon,
  isStarterItem,
  catalogSummary,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = catalogExports;
} else if (typeof globalThis !== 'undefined') {
  Object.assign(globalThis, catalogExports);
} else if (typeof window !== 'undefined') {
  Object.assign(window, catalogExports);
}
