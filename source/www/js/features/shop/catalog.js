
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
  }),
  dailyGift: Object.freeze({
    base: 5,
    big: 8,
    bigChance: 0.25,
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
  tiles: Object.freeze(['classic']),
  bg: Object.freeze(['jade']),
  finish: Object.freeze(['fin_ivory']),
  tray: Object.freeze(['tray_honey']),
  fx: Object.freeze(['fx_sun']),
  music: Object.freeze(['mus_piano', 'mus_sunflower']),
  sfx: Object.freeze(['sfx_ivory']),
  frame: Object.freeze(['none']),
  title: Object.freeze([]),
});

const SHOP_CATALOG = Object.freeze({
  tiles: Object.freeze([
    { id: 'classic', price: 0, starter: true, icon: '🀄', nl: 'Klassiek', en: 'Classic', subNl: 'Tijdloze Mahjong-stenen', subEn: 'Timeless Mahjong tiles', swatchBg: '#FFFDF3' },
    { id: 'fruit', price: 80, legacy: true, icon: '🍎', nl: 'Lekkernijen', en: 'Treats', subNl: 'Fruit en lekkers', subEn: 'Fruit and treats', swatchBg: '#FFE8D8' },
    { id: 'animals', price: 80, legacy: true, icon: '🐶', nl: 'Dieren', en: 'Animals', subNl: 'Vrolijke dieren', subEn: 'Cheerful animals', swatchBg: '#E7F4E4' },
    { id: 'happy', price: 85, legacy: true, icon: '🌸', nl: 'Vrolijk', en: 'Cheerful', subNl: 'Kleurrijke symbolen', subEn: 'Colorful symbols', swatchBg: '#FFEBF3' },
    { id: 'sunflower', price: 600, legacy: true, icon: '🌻', nl: 'Zonnebloem', en: 'Sunflower', subNl: 'Geliefd zonnethema', subEn: 'Beloved sunny theme', swatchBg: '#FFF5BE' },
    { id: 'tiles_kitchen', price: 110, icon: '☕', nl: 'Gezellige Keuken', en: 'Cozy Kitchen', subNl: 'Koffie en gebak', subEn: 'Coffee and pastries', swatchBg: '#FFEEDA' },
    { id: 'tiles_dutch', price: 120, icon: '🌷', nl: 'Hollands', en: 'Dutch Icons', subNl: 'Tulp, fiets en molen', subEn: 'Tulip, bike & windmill', swatchBg: '#FFE7E0' },
    // 3D picture sets (tilesets-emoji.js, tilesets.js; Dennis 2026-12-06): the same on every phone, so they cost more than an emoji set
    { id: 'tiles_winter', added: '2026-12-06', price: 250, drawn: true, icon: '⛄', nl: 'Winterpret', en: 'Winter Fun', subNl: 'Sneeuwpop, schaats en slee', subEn: 'Snowman, skates and sled', swatchBg: '#E6F3FB' },
    { id: 'tiles_veluwe', added: '2026-12-06', price: 250, drawn: true, icon: '🦌', nl: 'Veluwe', en: 'Forest Walk', subNl: 'Hert, egel en uil', subEn: 'Deer, hedgehog and owl', swatchBg: '#E7F4E4' },
    { id: 'tiles_treats', added: '2026-12-06', price: 250, drawn: true, icon: '🧁', nl: 'Smullen', en: 'Dutch Treats', subNl: 'Stroopwafel, tompouce en drop', subEn: 'Stroopwafel, pastry and liquorice', swatchBg: '#FFEBF3' },
    { id: 'tiles_sea', added: '2026-12-06', price: 250, drawn: true, icon: '🏖️', nl: 'Zee & Strand', en: 'Seaside', subNl: 'Krab, haai en parasol', subEn: 'Crab, shark and parasol', swatchBg: '#E1F4FD' },
    { id: 'tiles_travel', added: '2026-12-06', price: 250, drawn: true, icon: '✈️', nl: 'Op Reis', en: 'Travel', subNl: 'Vliegtuig, trein en koffer', subEn: 'Plane, train and suitcase', swatchBg: '#EAF0FF' },
    { id: 'tiles_sport', added: '2026-12-06', price: 250, drawn: true, icon: '⚽', nl: 'Sport & Spel', en: 'Sports & Games', subNl: 'Bal, dobbelsteen en beker', subEn: 'Ball, dice and trophy', swatchBg: '#E8F6E4' },
    { id: 'tiles_music', added: '2026-12-06', price: 250, drawn: true, icon: '🎺', nl: 'Muziek & Feest', en: 'Music & Party', subNl: 'Gitaar, trompet en taart', subEn: 'Guitar, trumpet and cake', swatchBg: '#FFF0E0' },
    { id: 'tiles_home', added: '2026-12-06', price: 250, drawn: true, icon: '🧶', nl: 'Hobby & Thuis', en: 'Hobby & Home', subNl: 'Breiwol, kwast en boeken', subEn: 'Yarn, brush and books', swatchBg: '#F4EAFB' },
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
    // more (Dennis 2026-12-06: "way more items in the shop")
    { id: 'tray_delft', added: '2026-12-06', price: 90, icon: '🏺', nl: 'Delfts Bakje', en: 'Delft Tray', subNl: 'Blauw en wit porselein', subEn: 'Blue and white porcelain', trayBg: '#2763B5', trayWell: '#EAF2FF', trayLip: '#173F7A', swatchBg: '#DCE9FF' },
    { id: 'tray_mint', added: '2026-12-06', price: 80, icon: '🍃', nl: 'Pepermunt', en: 'Mint', subNl: 'Fris lichtgroen', subEn: 'Fresh light green', trayBg: '#62C3A0', trayWell: '#43A383', trayLip: '#2A7A5F', swatchBg: '#D6F3E8' },
    { id: 'tray_ice', added: '2026-12-06', price: 95, icon: '🧊', nl: 'IJsblauw', en: 'Ice Blue', subNl: 'Koel als een winterochtend', subEn: 'Cool as a winter morning', trayBg: '#8ECDF0', trayWell: '#5FAFDB', trayLip: '#3A86B5', swatchBg: '#E3F4FD' },
  ]),

  bg: Object.freeze([
    { id: 'jade', price: 0, starter: true, icon: '💚', nl: 'Jade', en: 'Jade', subNl: 'Klassiek speeltafelgroen', subEn: 'Classic jade table', css: 'radial-gradient(circle at 50% 25%, #34b088 0%, #14795d 45%, #0a4a3a 100%)' },
    { id: 'sunrise', price: 60, legacy: true, icon: '🌅', nl: 'Zonsopgang', en: 'Sunrise', subNl: 'Warme ochtendgloed', subEn: 'Warm morning glow', css: 'linear-gradient(170deg, #ffc28f 0%, #ff8a7a 45%, #c4497e 100%)' },
    { id: 'lavender', price: 65, legacy: true, icon: '💜', nl: 'Lavendel', en: 'Lavender', subNl: 'Zacht paars', subEn: 'Soft violet table', css: 'linear-gradient(165deg, #c9adff 0%, #8f6ce8 50%, #5a3fb5 100%)' },
    { id: 'ocean', price: 70, legacy: true, icon: '🌊', nl: 'Oceaan', en: 'Ocean', subNl: 'Fris zeeblauw', subEn: 'Fresh sea blue', css: 'linear-gradient(170deg, #63e6dc 0%, #2b9fd8 50%, #1b56a3 100%)' },
    { id: 'blossom', price: 75, legacy: true, icon: '🌺', nl: 'Bloesem', en: 'Blossom', subNl: 'Zachte lentebloesem', subEn: 'Soft spring blossom', css: 'radial-gradient(circle at 25% 15%, #ffe4ef 0%, #ffaccb 45%, #d9638f 100%)' },
    { id: 'forest', price: 80, legacy: true, icon: '🌲', nl: 'Bos', en: 'Forest', subNl: 'Natuurlijk bosgroen', subEn: 'Deep woodland green', css: 'linear-gradient(170deg, #b3e36d 0%, #56ab2f 50%, #285f1a 100%)' },
    { id: 'night', price: 90, legacy: true, icon: '✨', nl: 'Sterrennacht', en: 'Starry night', subNl: 'Kalm avondblauw', subEn: 'Calm starry sky', css: 'radial-gradient(1.5px 1.5px at 20% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 70% 15%, #fff, transparent), radial-gradient(2px 2px at 85% 60%, #fff, transparent), radial-gradient(1.5px 1.5px at 35% 75%, #fff, transparent), radial-gradient(1px 1px at 55% 45%, #fff, transparent), radial-gradient(circle at 50% 0%, #3d4fa8 0%, #1d2260 55%, #0c0f30 100%)' },
    { id: 'sunfield', price: 475, legacy: true, icon: '🌻', nl: 'Zonnebloemveld', en: 'Sunflower field', subNl: 'Lucht en goud', subEn: 'Sky and gold', css: 'radial-gradient(circle at 84% 9%, #fffbe0 0 5%, #ffe979 6% 9%, rgba(255,233,121,.35) 10% 16%, transparent 17%), linear-gradient(180deg, #74c3f2 0%, #b9e3fb 36%, #fff3b8 60%, #f7cd4f 78%, #d99320 100%)' },
    { id: 'gold', price: 105, legacy: true, icon: '🏆', nl: 'Goud', en: 'Gold', subNl: 'Warme goudgloed', subEn: 'Warm golden sheen', css: 'linear-gradient(160deg, #fff1a8 0%, #f5c043 45%, #b87a0a 100%)' },
    { id: 'rainbow', price: 115, legacy: true, icon: '🌈', nl: 'Regenboog', en: 'Rainbow', subNl: 'Kleurrijk pastel', subEn: 'Soft pastel rainbow', css: 'linear-gradient(165deg, #ff9a9e 0%, #fad0c4 20%, #fbc2eb 40%, #a6c1ee 60%, #84fab0 80%, #8fd3f4 100%)' },
    { id: 'surf_linen', price: 85, icon: '🧵', nl: 'Linnen Tafel', en: 'Linen Table', subNl: 'Zacht warm linnen', subEn: 'Warm soft cloth', css: 'linear-gradient(180deg, #EFE4CF 0%, #DFCCB0 100%)' },
    { id: 'surf_terrace', price: 95, icon: '🌿', nl: 'Zonnig Terras', en: 'Sunny Terrace', subNl: 'Fris tuingroen', subEn: 'Fresh garden green', css: 'linear-gradient(180deg, #A7E4BE 0%, #60B884 100%)' },
    { id: 'surf_dusk', price: 105, icon: '🌙', nl: 'Zomeravond', en: 'Summer Dusk', subNl: 'Rustig donkerblauw', subEn: 'Calm dusk blue', css: 'linear-gradient(180deg, #273E66 0%, #17243D 100%)' },
    { id: 'surf_snow', added: '2026-12-06', price: 100, icon: '❄️', nl: 'Sneeuwlandschap', en: 'Snowy Day', subNl: 'Vlokjes op winterblauw', subEn: 'Flakes on winter blue', css: 'radial-gradient(2px 2px at 12% 18%, #fff, transparent), radial-gradient(2.5px 2.5px at 72% 12%, #fff, transparent), radial-gradient(2px 2px at 40% 40%, #fff, transparent), radial-gradient(3px 3px at 86% 52%, #fff, transparent), radial-gradient(2px 2px at 22% 70%, #fff, transparent), radial-gradient(2.5px 2.5px at 58% 84%, #fff, transparent), linear-gradient(180deg, #8EC5EE 0%, #5C9BD6 60%, #E9F3FB 100%)' },
    { id: 'surf_heath', added: '2026-12-06', price: 95, icon: '💜', nl: 'Heideveld', en: 'Heather Field', subNl: 'Paarse Veluwe', subEn: 'Purple heathland', css: 'linear-gradient(180deg, #BFE2F5 0%, #E8D9F2 38%, #B57BC6 62%, #7E4B95 100%)' },
    { id: 'surf_beach', added: '2026-12-06', price: 90, icon: '🏖️', nl: 'Strand', en: 'Beach', subNl: 'Zee, zand en zon', subEn: 'Sea, sand and sun', css: 'linear-gradient(180deg, #8FD3F5 0%, #4BB0DE 45%, #F3DDA6 62%, #E8C982 100%)' },
    { id: 'surf_cocoa', added: '2026-12-06', price: 85, icon: '☕', nl: 'Warme Chocomel', en: 'Hot Cocoa', subNl: 'Knus bruin', subEn: 'Cozy brown', css: 'radial-gradient(circle at 50% 20%, #A77452 0%, #6E4630 60%, #4A2E1F 100%)' },
  ]),

  fx: Object.freeze([
    // Keep the existing save entitlement for the free win.
    // the free starter is the confetti every win always had (core/fx.js); the others replace it after a win (features/win.js)
    { id: 'fx_sun', style: 'confetti', price: 0, starter: true, icon: '🎉', nl: 'Confetti', en: 'Confetti', subNl: 'Altijd gratis', subEn: 'Always free' },
    { id: 'fx_snow', added: '2026-12-06', style: 'rain', price: 70, icon: '❄️', nl: 'Sneeuwbui', en: 'Snow Shower', subNl: 'Zachte vlokjes', subEn: 'Soft falling flakes', particles: ['❄️', '❄️', '✨'], slow: true },
    { id: 'fx_hearts', added: '2026-12-06', style: 'rain', price: 70, icon: '💖', nl: 'Hartjesregen', en: 'Heart Rain', subNl: 'Van harte!', subEn: 'With love', particles: ['💖', '💕', '❤️'] },
    { id: 'fx_leaves', added: '2026-12-06', style: 'rain', price: 70, icon: '🍂', nl: 'Herfstbladeren', en: 'Autumn Leaves', subNl: 'Dwarrelend blad', subEn: 'Twirling leaves', particles: ['🍂', '🍁', '🍃'], slow: true },
    { id: 'fx_tulips', added: '2026-12-06', style: 'rain', price: 75, icon: '🌷', nl: 'Tulpenregen', en: 'Tulip Rain', subNl: 'Een bos bloemen', subEn: 'A bunch of flowers', particles: ['🌷', '🌸', '🌼'] },
    { id: 'fx_stars', added: '2026-12-06', style: 'rain', price: 75, icon: '⭐', nl: 'Sterrenregen', en: 'Star Shower', subNl: 'Je bent een ster', subEn: 'You are a star', particles: ['⭐', '🌟', '✨'] },
    { id: 'fx_stroop', added: '2026-12-06', style: 'rain', price: 80, icon: '🧇', nl: 'Stroopwafelregen', en: 'Stroopwafel Rain', subNl: 'Echt Hollands feest', subEn: 'A Dutch treat', particles: ['🧇', '🍪', '☕'] },
    { id: 'fx_bubbles', added: '2026-12-06', style: 'up', price: 80, icon: '🫧', nl: 'Zeepbellen', en: 'Bubbles', subNl: 'Bellen stijgen op', subEn: 'Bubbles float up', particles: ['🫧', '🫧', '✨'] },
    { id: 'fx_balloons', added: '2026-12-06', style: 'up', price: 85, icon: '🎈', nl: 'Ballonnen', en: 'Balloons', subNl: 'Een feestje!', subEn: 'Party time!', particles: ['🎈', '🎈', '🎉'] },
    { id: 'fx_fireworks', added: '2026-12-06', style: 'fireworks', price: 90, icon: '🎆', nl: 'Vuurwerk', en: 'Fireworks', subNl: 'Knallend gewonnen', subEn: 'Win with a bang', particles: ['🎆', '🎇', '✨'] },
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
    { id: 'frm_snow', added: '2026-12-06', price: 80, icon: '❄️', nl: 'IJskristal', en: 'Ice Crystal', subNl: 'Koel winterblauw', subEn: 'Cool winter blue', borderCss: '3.5px solid #5FAFDB', ringShadow: '0 0 0 3px #FFFFFF, 0 0 0 5px #9FD3F2' },
    { id: 'frm_heather', added: '2026-12-06', price: 85, icon: '💜', nl: 'Heidepaars', en: 'Heather', subNl: 'Zacht paarse rand', subEn: 'Soft purple ring', borderCss: '3.5px solid #9C5DB5', ringShadow: '0 0 0 4px #E8D2F2' },
    // the frames from before the shop (earned with prizes, family/profile.js): still earned for free, and buyable too.
    // The crown is only won by winning a week (Dennis, 2026-12-06): shown in the shop, never sold or given (`earnOnly`).
    // Earnable items cost 5x (Dennis, 2026-12-06: "Make earnable items X5 as expensive"), like Zonnebloem and Zonnebloemveld.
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
    // earned, not bought (Dennis 2026-12-06): ShopEconomy.earnTitles after a win; the sub says how
    { id: 'ttl_sunday', added: '2026-12-06', price: 0, earnOnly: 'how_sundays', icon: '☀️', nl: 'Zondagsspeler', en: 'Sunday Player', subNl: 'Win op 3 zondagen', subEn: 'Win on 3 Sundays' },
    { id: 'ttl_hiker', added: '2026-12-06', price: 65, icon: '🥾', nl: 'Boswandelaar', en: 'Forest Walker', subNl: 'Eerst even het bos in', subEn: 'A walk in the woods first' },
    { id: 'ttl_owl', added: '2026-12-06', price: 0, earnOnly: 'how_night', icon: '🦉', nl: 'Nachtuil', en: 'Night Owl', subNl: 'Win na 23:00 uur', subEn: 'Win after 11 pm' },
    { id: 'ttl_skater', added: '2026-12-06', price: 75, icon: '⛸️', nl: 'Schaatskampioen', en: 'Skating Champ', subNl: 'Elfstedentocht-klaar', subEn: 'Ready for the big race' },
    { id: 'ttl_whisper', added: '2026-12-06', price: 90, icon: '🀄', nl: 'Stenenfluisteraar', en: 'Tile Whisperer', subNl: 'Ziet elk paar meteen', subEn: 'Spots every pair' },
    { id: 'ttl_king', added: '2026-12-06', price: 110, icon: '👑', nl: 'Mahjongmeester', en: 'Mahjong Master', subNl: 'De allerbeste speler', subEn: 'The very best player' },
  ]),

  postcard: Object.freeze([
    { id: 'pc_free', price: 0, icon: '❤️', nl: 'Gewoon hartje', en: 'Regular Heart', subNl: 'Altijd gratis', subEn: 'Always free' },
    { id: 'pc_coffee', price: 5, icon: '☕', nl: 'Kopje koffie', en: 'Cup of Coffee', subNl: 'Even samen bijkletsen', subEn: 'Warm coffee break' },
    { id: 'pc_cheer', price: 5, icon: '💪', nl: "Zet 'm op!", en: "You've got this!", subNl: 'Voor een pittig level', subEn: 'For a tough level' },
    { id: 'pc_sun', price: 6, icon: '🌻', nl: 'Zonnebloem', en: 'Sunflower', subNl: 'Een straaltje zon', subEn: 'Little ray of sun' },
    { id: 'pc_bouquet', price: 6, icon: '💐', nl: 'Bloemetje', en: 'Flower Bouquet', subNl: 'Zomaar voor jou', subEn: 'Just for you' },
    { id: 'pc_proud', price: 8, icon: '💖', nl: 'Trots op jou', en: 'Proud of you', subNl: 'Speciale familiekaart', subEn: 'Special family card' },
    { id: 'pc_luck', added: '2026-12-06', price: 5, icon: '🍀', nl: 'Succes!', en: 'Good luck!', subNl: 'Voor een moeilijk level', subEn: 'For a hard level' },
    { id: 'pc_hug', added: '2026-12-06', price: 6, icon: '🤗', nl: 'Ik denk aan je', en: 'Thinking of you', subNl: 'Een dikke knuffel', subEn: 'A big hug' },
    { id: 'pc_xmas', added: '2026-12-06', price: 6, icon: '🎄', nl: 'Fijne feestdagen', en: 'Happy holidays', subNl: 'Warme wensen', subEn: 'Warm wishes' },
    { id: 'pc_birthday', added: '2026-12-06', price: 8, icon: '🎂', nl: 'Gefeliciteerd!', en: 'Happy birthday!', subNl: 'Voor een jarige', subEn: 'For a birthday' },
  ]),
});

const ONE_TIME_CATS = Object.freeze(['tiles', 'finish', 'tray', 'bg', 'fx', 'music', 'sfx', 'frame', 'title']);

function findCatalogItem(cat, id) {
  const list = SHOP_CATALOG[cat];
  if (!list) return null;
  return list.find(x => x.id === id) || null;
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
      if (it.earnOnly) {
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
