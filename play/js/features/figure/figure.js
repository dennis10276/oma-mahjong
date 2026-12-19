/* Oma's Mahjong — the dressable figure ("poppetje"), drawn as SVG layers (owner approved the art and the reward ladder, 2026-12-16).
   figureSVG(o) -> an <svg> string. o = { base (BASES), skin (SKINS), hair (HAIRS), outfit, hat, glasses, hand, pet, shoes, back, face }
   encodeFig(o) / decodeFig(code): the short code in scores/<pid>/fig (max 24 characters). The KEYS lists only ever grow at
   the end: a code is a list of positions in them, so changing their order changes everyone's figure.
   viewBox 0 0 120 160; the head sits in the top 80, so headSVG() crops it for the small ranking circle.
   The themes (owner, 2026-12-17/18): sunny-route pieces are garden, sun and little animals, cool but never loud; steep-route
   pieces are mountain, show, fire and gold and may stick out of the viewBox: the whole figure draws with overflow visible. */
'use strict';
(function (root) {
  const SKINS = {   // a separate choice, never part of the base (owner, 2026-12-15)
    s1: ['#fde0c8', '#efc3a0'], s2: ['#f3caa5', '#e0ab82'], s3: ['#d9a575', '#c18a5a'], s4: ['#a8714b', '#8a5a39'], s5: ['#6e4429', '#55321c'],
  };
  const HAIRS = { brown: '#8a5a2b', dark: '#3a2416', blonde: '#e3b94e', red: '#c8562b', grey: '#b9b4bd', white: '#e6e4ee',
    black: '#1d1a1f', chestnut: '#6b3a1e', pink: '#f08ab0', blue: '#4aa3df' };
  // a four-point sparkle
  const SP = (x, y, r, c = '#fff') => `<path d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z" fill="${c}"/>`;
  // a flame with its tip at (0,-h), standing on y = 0, about w wide
  const FLAME = (x, y, w, h, c1 = '#f0541e', c2 = '#ffd23f') => `<g transform="translate(${x} ${y})"><path d="M0 ${-h} Q${w * .9} ${-h * .5} ${w * .5} 0 H${-w * .5} Q${-w * .95} ${-h * .4} ${-w * .3} ${-h * .62} Q${-w * .25} ${-h * .35} ${-w * .05} ${-h * .4} Q${-w * .35} ${-h * .75} 0 ${-h} Z" fill="${c1}"/><path d="M0 ${-h * .55} Q${w * .5} ${-h * .25} ${w * .28} 0 H${-w * .28} Q${-w * .5} ${-h * .25} 0 ${-h * .55} Z" fill="${c2}"/></g>`;
  const OUTFITS = {
    sun: { nl: 'Zonnig geel', main: '#f6c232', dark: '#d99a17', trim: '#fff3c4' },
    tulip: { nl: 'Tulpenroze', main: '#e9618d', dark: '#c4436d', trim: '#ffd6e4' },
    delft: { nl: 'Delfts blauw', main: '#2f6fbf', dark: '#1f4f8f', trim: '#dcebff' },
    sage: { nl: 'Saliegroen', main: '#6fa77a', dark: '#4f8059', trim: '#e3f2e6' },
    velvet: { nl: 'Bordeaux', main: '#8a2c4d', dark: '#661c36', trim: '#f6d273' },
    sky: { nl: 'Hemelsblauw', main: '#58b4e8', dark: '#3a8fc4', trim: '#e6f6ff' },
    leather: { nl: 'Leren jack', main: '#2e2c33', dark: '#17161b', trim: '#c9c9d4' },
    gold: { nl: 'Gouden pak', main: '#f2c335', dark: '#c9900e', trim: '#fff6c8', shine: true, epaul: true, glit: true },
    pimp: { nl: 'Pimpjas', main: '#d9a24a', dark: '#5a3418', trim: '#fff6f0', coat: true },   // a long spotted fur coat over the outfit
    stripes: { nl: 'Bretons streepje', main: '#fdfaf2', dark: '#1f4f8f', trim: '#e2384f', pat: 'stripes' },
    dots: { nl: 'Stippen', main: '#d6332f', dark: '#a81f25', trim: '#fff', pat: 'dots' },
    xmas: { nl: 'Kersttrui', main: '#2f8f5a', dark: '#1f6b41', trim: '#fff', pat: 'xmas' },
    overall: { nl: 'Tuinbroek', main: '#fff3c4', dark: '#d99a17', trim: '#fff', bib: true },                 // sunny
    bloem: { nl: 'Bloemetjes', main: '#8fd0a0', dark: '#5da874', trim: '#fff', pat: 'flowers' },             // sunny
    bee: { nl: 'Bijenpak', main: '#ffcf2e', dark: '#3b2a14', trim: '#fff', pat: 'bee' },                      // sunny
    disco: { nl: 'Discopak', main: '#19b5a5', dark: '#0e8073', trim: '#eafffb', glit: true, collar: true },   // steep
    flame: { nl: 'Vlammenpak', main: '#1d1d24', dark: '#0c0c10', trim: '#ffc531', flames: true },             // steep
    // sunny, later on the route (owner, 2026-12-18: "We want grandma to earn cool stuff as well on the sunny route, just less flamboyant")
    rainbow: { nl: 'Regenboogtrui', main: '#fff8ec', dark: '#3c9ad4', trim: '#e2384f', pat: 'rainbow' },
    sunsuit: { nl: 'Zonnepak', main: '#ffb52e', dark: '#e07a10', trim: '#fff3c4', sunray: true, shine: true },
  };
  // shoes (owner, 2026-12-16: "Schoenen"); normal = the base's own pair
  const SHOE = (fill, stroke = 'none') => `<path d="M41 146 q0 -6 9 -6 h6 v8 h-15 Z M64 140 h6 q9 0 9 6 v2 h-15 Z" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`;
  const SOLE = `<path d="M43 148 h12 M65 148 h12" stroke="rgba(0,0,0,.18)" stroke-width="2" stroke-linecap="round"/>`;
  const SHOES = {
    normal: B => B.kid ? SHOE('#e94b3c') + SOLE : B.top === 'hoodie' ? SHOE('#f4f4f4', '#d9d2c4') + SOLE : SHOE('#7a4a2a') + SOLE,
    sneakers: () => SHOE('#fff', '#d9d2c4') + `<path d="M46 144 l6 -2 M68 142 l6 2" stroke="#3c9ad4" stroke-width="2.4" stroke-linecap="round"/>` + `<path d="M41 148 h15 M64 148 h15" stroke="#e94b3c" stroke-width="2.4"/>`,
    slippers: () => `<path d="M40 147 q0 -7 10 -7 h7 v8 Z M63 140 h7 q10 0 10 7 h-17 Z" fill="#c4436d"/><path d="M44 143 h10 M66 143 h10" stroke="#ffd6e4" stroke-width="2" stroke-dasharray="2 2"/>`,
    boots: () => `<path d="M45 128 h12 v20 h-16 q0 -6 4 -6 Z M63 128 h12 v14 q4 0 4 6 h-16 Z" fill="#f6c232"/><path d="M45 131 h12 M63 131 h12" stroke="#d99a17" stroke-width="2.4"/>`,
    clogs: () => `<path d="M38 147 q2 -8 12 -8 h7 v9 h-19 Z M63 139 h7 q10 0 12 8 h-19 Z" fill="#f2d27a" stroke="#c9900e" stroke-width="1.2"/><path d="M46 143 l3 -1 M71 142 l3 1" stroke="#e9618d" stroke-width="2" stroke-linecap="round"/>`,
    gold: () => SHOE('#f2c335', '#c9900e') + `<path d="M46 143 l5 -2 M69 141 l5 2" stroke="#fff" stroke-width="2" opacity=".7" stroke-linecap="round"/>` + SOLE,
    pumps: () => SHOE('#d6332f') + `<circle cx="50" cy="142" r="2" fill="#fff"/><circle cx="70" cy="142" r="2" fill="#fff"/>` + SOLE,
    hiking: () => SHOE('#8a5a2b', '#5a3418') + `<path d="M46 144 l6 -2 M68 142 l6 2" stroke="#e2384f" stroke-width="2" stroke-linecap="round"/><path d="M41 148 h15 M64 148 h15" stroke="#3b2a14" stroke-width="3"/>`,
    // sunny: small and sweet
    sandals: (B, sk) => SHOE(sk[1]) + `<path d="M41 148 h15 M64 148 h15" stroke="#a86b32" stroke-width="3" stroke-linecap="round"/><path d="M45 147 q3 -8 9 -5 M66 142 q6 -3 9 5" stroke="#a86b32" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
    flowerboots: () => `<path d="M45 128 h12 v20 h-16 q0 -6 4 -6 Z M63 128 h12 v14 q4 0 4 6 h-16 Z" fill="#6fa77a"/><path d="M45 131 h12 M63 131 h12" stroke="#4f8059" stroke-width="2.4"/>`
      + [[51, 139], [69, 139], [47, 145], [74, 146]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#fff"/><circle cx="${x}" cy="${y}" r="1" fill="#ffcf2e"/>`).join(''),
    // steep: big and loud
    platform: () => `<path d="M41 139 q0 -7 9 -7 h6 v9 h-15 Z M64 132 h6 q9 0 9 7 v2 h-15 Z" fill="#e2384f"/><rect x="39" y="139" width="18" height="10" rx="2.5" fill="#ffc531" stroke="#c98c00" stroke-width="1.2"/><rect x="63" y="139" width="18" height="10" rx="2.5" fill="#ffc531" stroke="#c98c00" stroke-width="1.2"/>`
      + SP(45, 144, 3, '#fff') + SP(52, 144, 2.2, '#fff') + SP(69, 144, 3, '#fff') + SP(76, 144, 2.2, '#fff') + SP(48, 135, 2.4, '#fff') + SP(72, 135, 2.4, '#fff'),
    rocket: () => `<path d="M42 149 q4 16 7.5 0 q3.5 12 7 0 Z M64 149 q4 16 7.5 0 q3.5 12 7 0 Z" fill="#f0541e"/><path d="M45 149 q2 8 4 0 q2 6 4 0 Z M67 149 q2 8 4 0 q2 6 4 0 Z" fill="#ffd23f"/>`
      + `<path d="M45 126 h12 v22 h-17 q0 -7 5 -7 Z M63 126 h12 v15 q5 0 5 7 h-17 Z" fill="#c9c9d4" stroke="#8a8a96" stroke-width="1.2"/><path d="M45 130 h12 M63 130 h12" stroke="#e2384f" stroke-width="3"/><path d="M38 140 l-5 6 h6 Z M82 140 l5 6 h-6 Z" fill="#e2384f"/>`,
  };
  const INK = '#3b2a14';
  /* The bases: who you are. They are named after their look, never after an age (owner, 2026-12-17). Skin and hair colour are separate choices.
     top: what is worn on the body; legs: trousers | skirt | shorts | dress; hair: the cut; lines: age lines in the face */
  const BASES = {
    girl: { nl: 'Meisje', en: 'Girl', kid: true, top: 'tee', legs: 'skirt', hair: 'pigtails', hairC: 'brown' },
    boy: { nl: 'Jongen', en: 'Boy', kid: true, top: 'tee', legs: 'shorts', hair: 'kidshort', hairC: 'brown' },
    w20: { nl: 'Paardenstaart', en: 'Ponytail', top: 'hoodie', legs: 'jeans', hair: 'ponytail', hairC: 'blonde' },
    m20: { nl: 'Kuif', en: 'Quiff', top: 'hoodie', legs: 'jeans', hair: 'quiff', hairC: 'dark' },
    w30: { nl: 'Boblijn', en: 'Bob', top: 'blouse', legs: 'skirt', hair: 'bob', hairC: 'red' },
    m30: { nl: 'Baard', en: 'Beard', top: 'tee', legs: 'jeans', hair: 'short', hairC: 'brown', beard: true },
    w40: { nl: 'Golvend', en: 'Wavy', top: 'cardigan', legs: 'chinos', hair: 'wavy', hairC: 'brown' },
    m40: { nl: 'Polo', en: 'Polo', top: 'polo', legs: 'chinos', hair: 'receding', hairC: 'dark' },
    w50: { nl: 'Kort grijs', en: 'Short grey', top: 'dress', legs: 'dress', hair: 'pixie', hairC: 'grey', lines: 1 },
    m50: { nl: 'Gilet', en: 'Waistcoat', top: 'vest', legs: 'grey', hair: 'temples', hairC: 'grey', lines: 1 },
    oma: { nl: 'Oma', en: 'Grandma', top: 'oma', legs: 'dress', hair: 'bun', hairC: 'white', lines: 2, glasses: 'round' },
    opa: { nl: 'Opa', en: 'Grandpa', top: 'shirt', legs: 'grey', hair: 'opa', hairC: 'white', lines: 2, glasses: 'square', tash: true },
    wlong: { nl: 'Lang haar', en: 'Long hair', top: 'blouse', legs: 'jeans', hair: 'long', hairC: 'chestnut' },
    mcurl: { nl: 'Krullen', en: 'Curls', top: 'tee', legs: 'chinos', hair: 'curls', hairC: 'black' },
    wcurl: { nl: 'Krullenbol', en: 'Curly', top: 'hoodie', legs: 'skirt', hair: 'bigcurls', hairC: 'dark' },
    mbald: { nl: 'Kaal', en: 'Bald', top: 'polo', legs: 'jeans', hair: 'bald', hairC: 'brown', beard: true },
  };

  function body(B, f, sk, shoes, legsOnly) {
    let s = `<ellipse cx="60" cy="153" rx="30" ry="5" fill="rgba(60,40,10,.16)"/>`;
    const pants = f.pants || { jeans: '#3f6fa8', chinos: '#c9a46a', grey: '#5d5f6b', shorts: '#3f6fa8' }[B.legs];   // (a set's suit brings its own trousers)
    // legs and shoes
    if (B.legs === 'jeans' || B.legs === 'chinos' || B.legs === 'grey') s += `<path d="M45 116 h13 v29 h-13 Z M62 116 h13 v29 h-13 Z" fill="${pants}"/>`;
    else s += `<rect x="47" y="118" width="9" height="28" rx="4" fill="${sk[1]}"/><rect x="64" y="118" width="9" height="28" rx="4" fill="${sk[1]}"/>`;
    if (f.legline && (B.legs === 'jeans' || B.legs === 'chinos' || B.legs === 'grey')) s += `<path d="M46.5 118 v26 M73.5 118 v26" stroke="${f.legline}" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>`;
    s += (SHOES[shoes] || SHOES.normal)(B, sk);
    if (legsOnly) return s;
    // the garment (`own`: a set's suit has its own front, so the base's collar, print and belt stay off)
    const T = f.own && !['oma', 'dress'].includes(B.top) ? 'plain' : B.top;
    if (T === 'oma' || T === 'dress') {
      s += `<path d="M42 76 Q60 68 78 76 L90 128 Q60 136 30 128 Z" fill="${f.main}"/><path d="M30 128 Q60 136 90 128 L88 120 Q60 128 32 120 Z" fill="${f.dark}"/>`;
      if (f.own) { /* its own front */ }
      else if (T === 'oma') s += `<path d="M52 74 L60 84 L68 74" fill="${f.trim}"/>` + [92, 101, 110].map(y => `<circle cx="60" cy="${y}" r="1.8" fill="${f.trim}"/>`).join('');
      else s += `<rect x="39" y="100" width="42" height="6" rx="3" fill="${f.dark}"/><path d="M54 74 Q60 80 66 74" stroke="${f.trim}" stroke-width="2.5" fill="none"/>`;
    } else {
      if (B.legs === 'skirt') s += `<path d="M42 104 L78 104 L86 126 Q60 131 34 126 Z" fill="${f.pants || (B.kid ? '#3f6fa8' : f.dark)}"/>`;
      if (B.legs === 'shorts') s += `<path d="M41 112 h38 v14 h-16 v-4 h-6 v4 h-16 Z" fill="${pants}"/>`;
      const bottom = B.legs === 'skirt' ? 106 : 118;
      s += `<path d="M42 76 Q60 69 78 76 L80 ${bottom} L40 ${bottom} Z" fill="${f.main}"/>`;
      if (T === 'hoodie') s += `<path d="M46 76 Q60 90 74 76" fill="${f.dark}"/><path d="M56 84 v10 M64 84 v10" stroke="${f.trim}" stroke-width="2" stroke-linecap="round"/><path d="M48 104 h24 v8 h-24 Z" fill="${f.dark}" opacity=".5"/>`;
      if (T === 'tee') s += `<path d="M53 74 Q60 80 67 74" stroke="${f.dark}" stroke-width="3" fill="none"/>` + (B.kid ? `<circle cx="60" cy="94" r="7" fill="${f.trim}"/><path d="M56.5 94 l2.5 2.5 l4.5 -5" stroke="${f.dark}" stroke-width="2.2" fill="none" stroke-linecap="round"/>` : '');
      if (T === 'blouse') s += `<path d="M52 74 L60 82 L68 74 L66 72 L60 77 L54 72 Z" fill="${f.trim}"/><path d="M60 82 v22" stroke="${f.dark}" stroke-width="1.5"/>`;
      if (T === 'cardigan') s += `<path d="M58 78 L60 ${bottom} L62 78 Z" fill="${f.trim}"/><path d="M42 76 L56 76 L58 ${bottom} L40 ${bottom} Z M78 76 L64 76 L62 ${bottom} L80 ${bottom} Z" fill="${f.dark}"/>`;
      if (T === 'polo') s += `<path d="M52 74 L60 80 L68 74 L66 71 L60 75 L54 71 Z" fill="${f.dark}"/><path d="M60 80 v8" stroke="${f.dark}" stroke-width="2"/><circle cx="60" cy="84" r="1.2" fill="${f.trim}"/>`;
      if (T === 'shirt') s += `<path d="M52 74 L60 86 L68 74 L64 72 L60 78 L56 72 Z" fill="${f.trim}"/><path d="M58 80 L62 80 L63 98 L60 102 L57 98 Z" fill="${f.dark}"/>`;
      if (T === 'vest') s += `<path d="M52 74 L60 84 L68 74" fill="#fff"/><path d="M44 78 L58 90 L58 ${bottom} L41 ${bottom} Z M76 78 L62 90 L62 ${bottom} L79 ${bottom} Z" fill="${f.dark}"/>`;
      if (['polo', 'shirt', 'vest'].includes(T)) s += `<rect x="40" y="112" width="40" height="6" rx="2" fill="#4a3a28"/><rect x="57" y="112" width="6" height="6" fill="#d9b44a"/>`;
    }
    s += trimmings(B, f);
    if (f.coat) s += `<path d="M40 78 Q36 110 34 134 L52 134 L56 84 Z M80 78 Q84 110 86 134 L68 134 L64 84 Z" fill="${f.main}"/>`
      + [[42, 96], [38, 118], [46, 126], [78, 96], [82, 116], [74, 126], [44, 108], [80, 106]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="2" fill="${f.dark}"/>`).join('')
      + [38, 44, 50, 56, 64, 70, 76, 82].map((x, i) => `<circle cx="${x}" cy="${76 + (i % 2) * 2 + Math.abs(x - 60) / 6}" r="5" fill="#fff6f0"/>`).join('')
      + `<path d="M34 134 h18 M68 134 h18" stroke="#fff6f0" stroke-width="5" stroke-linecap="round"/>`;
    if (f.shine) s += `<path d="M47 82 l6 -4 M49 92 l9 -6 M48 102 l7 -5" stroke="#fff" stroke-width="2.4" opacity=".55" stroke-linecap="round"/>`;
    // arms
    s += `<path d="M44 80 Q32 92 33 110" stroke="${f.main}" stroke-width="11" stroke-linecap="round" fill="none"/><circle cx="33" cy="113" r="6" fill="${sk[0]}"/>`;
    s += `<path d="M76 80 Q90 88 90 102" stroke="${f.main}" stroke-width="11" stroke-linecap="round" fill="none"/><circle cx="90" cy="105" r="6" fill="${sk[0]}"/>`;
    if (f.arms) s += f.arms;   // on the shoulders and cuffs
    return s;
  }

  // what lies on the garment: a print, a bib, a big collar, glitter, epaulettes, flames
  function trimmings(B, f) {
    const dress = B.top === 'oma' || B.top === 'dress', bot = dress ? 122 : B.legs === 'skirt' ? 106 : 118;
    const span = y => dress ? [42 - (y - 76) * 11 / 52 + 2.5, 78 + (y - 76) * 11 / 52 - 2.5] : [42.5, 77.5];
    let s = '';
    if (f.pat === 'stripes' || f.pat === 'bee') {
      const w = f.pat === 'bee' ? 5 : 2.6;
      for (let y = 86; y <= bot - 3; y += f.pat === 'bee' ? 11 : 7) { const [a, b] = span(y); s += `<path d="M${a} ${y} H${b}" stroke="${f.dark}" stroke-width="${w}"/>`; }
    }
    if (f.pat === 'dots' || f.pat === 'flowers') {
      let row = 0;
      for (let y = 85; y <= bot - 4; y += 9, row++) {
        const [a, b] = span(y);
        for (let x = 60 - 27 + (row % 2) * 4.5; x <= 60 + 27; x += 9) {
          if (x < a + 2.5 || x > b - 2.5) continue;
          s += f.pat === 'dots' ? `<circle cx="${x}" cy="${y}" r="2" fill="${f.trim}"/>`
            : [0, 72, 144, 216, 288].map(r => `<circle cx="${x}" cy="${y - 2}" r="1.5" fill="${row % 2 ? '#ff8db5' : '#fff'}" transform="rotate(${r} ${x} ${y})"/>`).join('') + `<circle cx="${x}" cy="${y}" r="1.1" fill="#ffcf2e"/>`;
        }
      }
    }
    if (f.pat === 'xmas') {
      const [a, b] = span(92), [a2, b2] = span(101);
      s += `<path d="M${a} 90 H${b} V96 H${a} Z" fill="#d6332f"/>`;
      for (let x = a + 3; x <= b - 2; x += 6) s += `<circle cx="${x}" cy="93" r="1.3" fill="#fff"/>`;
      for (let x = a2 + 3; x <= b2 - 2; x += 8) s += SP(x, 103, 2.6, '#fff');
      s += `<circle cx="60" cy="83" r="2.6" fill="#d6332f"/>`;
    }
    if (f.bib) s += `<path d="M49 88 h22 v${bot - 88} h-22 Z" fill="#3f6fa8"/><path d="M50 88 L45 76 M70 88 L75 76" stroke="#3f6fa8" stroke-width="4" stroke-linecap="round"/><circle cx="51" cy="90" r="1.8" fill="#ffcf2e"/><circle cx="69" cy="90" r="1.8" fill="#ffcf2e"/><path d="M55 97 h10 v7 h-10 Z" fill="none" stroke="#2c5282" stroke-width="1.4"/>`
      + (dress ? '' : `<path d="M40 ${bot - 4} h40 v4 h-40 Z" fill="#3f6fa8"/>`);
    if (f.collar) s += `<path d="M60 86 L42 70 L39 88 Z M60 86 L78 70 L81 88 Z" fill="${f.trim}" stroke="${f.dark}" stroke-width="1"/>`;
    if (f.glit) s += [[48, 90, 2.6], [70, 84, 2.2], [66, 100, 3], [52, 104, 2], [58, 94, 1.8], [73, 110, 2.2], [46, 112, 2.4]].filter(p => p[1] < bot - 2).map(([x, y, r]) => SP(x, y, r, '#fff')).join('');
    if (f.epaul) s += [40, 80].map(x => `<ellipse cx="${x}" cy="77" rx="9" ry="4.5" fill="#fff6c8" stroke="#c9900e" stroke-width="1.2"/>` + [-6, -2, 2, 6].map(d => `<path d="M${x + d} 80 v6" stroke="#c9900e" stroke-width="1.6" stroke-linecap="round"/>`).join('')).join('');
    if (f.pat === 'rainbow') {
      ['#e2384f', '#ff9d3c', '#ffcf2e', '#4fb86a', '#3c9ad4'].forEach((c, i) => { const y = 89 + i * 3.4, [a, b] = span(y); if (y < bot - 3) s += `<path d="M${a} ${y + 3} Q60 ${y - 5} ${b} ${y + 3}" stroke="${c}" stroke-width="3.5" fill="none"/>`; });
      s += `<path d="M53 74 Q60 80 67 74" stroke="${f.dark}" stroke-width="3" fill="none"/>`;
    }
    if (f.sunray) {
      const y = Math.min(96, bot - 14);
      s += Array.from({ length: 12 }, (_, i) => `<path d="M60 ${y - 9.5} v-4" stroke="${f.trim}" stroke-width="2.2" stroke-linecap="round" transform="rotate(${i * 30} 60 ${y})"/>`).join('')
        + `<circle cx="60" cy="${y}" r="7" fill="${f.trim}" stroke="${f.dark}" stroke-width="1.2"/><path d="M56.5 ${y + 1} q3.5 3.5 7 0" stroke="${f.dark}" stroke-width="1.4" fill="none" stroke-linecap="round"/><circle cx="57.5" cy="${y - 2}" r="1" fill="${f.dark}"/><circle cx="62.5" cy="${y - 2}" r="1" fill="${f.dark}"/>`
        + (['polo', 'shirt', 'vest'].includes(B.top) ? '' : (([a, b]) => `<path d="M${a} ${bot - 3} H${b}" stroke="${f.trim}" stroke-width="2.2" stroke-dasharray="4 3"/>`)(span(bot - 3)));   // (not on a belt)
    }
    // a set's own front, drawn for a top that ends at 118 and pressed or stretched to this base's hem
    if (f.art) s += `<g transform="translate(0 78) scale(1 ${((bot - 78) / 40).toFixed(3)}) translate(0 -78)">${f.art}</g>`;
    if (f.flames) {
      const [a, b] = span(bot), n = 5, w = (b - a) / n;
      for (let i = 0; i < n; i++) s += FLAME(a + (i + .5) * w, bot + (dress ? 6 : 0), w * 1.25, 16 + (i % 2) * 9 + (i === 2 ? 6 : 0));
      s += FLAME(41, 78, 9, 15) + FLAME(79, 78, 9, 15);
    }
    return s;
  }

  // hair behind the head, and in front of it
  function hairBack(B, c) {
    if (B.hair === 'bun') return `<circle cx="60" cy="18" r="11" fill="${c}"/><circle cx="56" cy="15" r="3" fill="rgba(255,255,255,.35)"/>`;
    if (B.hair === 'pigtails') return `<circle cx="35" cy="30" r="8" fill="${c}"/><circle cx="85" cy="30" r="8" fill="${c}"/>`;
    if (B.hair === 'ponytail') return `<path d="M80 30 Q98 36 92 64 Q86 52 82 44 Z" fill="${c}"/>`;
    if (B.hair === 'bob') return `<path d="M32 44 Q30 64 40 66 L80 66 Q90 64 88 44 Z" fill="${c}"/>`;
    if (B.hair === 'wavy') return `<path d="M31 42 Q26 64 34 74 Q40 70 38 60 L82 60 Q80 70 86 74 Q94 64 89 42 Z" fill="${c}"/>`;
    if (B.hair === 'long') return `<path d="M31 40 Q24 70 30 96 Q38 100 46 94 L46 60 L74 60 L74 94 Q82 100 90 96 Q96 70 89 40 Z" fill="${c}"/>`;
    if (B.hair === 'bigcurls') return [[32, 40], [30, 54], [36, 66], [88, 40], [90, 54], [84, 66], [38, 26], [82, 26], [50, 16], [70, 16], [60, 13]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="${c}"/>`).join('');
    return '';
  }
  function hairFront(B, c) {
    switch (B.hair) {
      case 'bun': return `<path d="M34 44 Q32 20 60 19 Q88 20 86 44 Q84 34 76 31 Q72 37 62 33 Q54 38 44 33 Q37 36 34 44 Z" fill="${c}"/><circle cx="40" cy="34" r="5" fill="${c}"/><circle cx="80" cy="34" r="5" fill="${c}"/>`;
      case 'opa': return `<path d="M34 48 Q32 32 40 28 Q38 38 40 50 Z M86 48 Q88 32 80 28 Q82 38 80 50 Z" fill="${c}"/><path d="M48 22 Q60 17 72 22" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>`;
      case 'pigtails': return `<path d="M34 46 Q31 18 60 18 Q89 18 86 46 Q82 30 70 28 Q66 34 56 31 Q46 30 40 34 Q36 38 34 46 Z" fill="${c}"/>`;
      case 'kidshort': return `<path d="M34 42 Q32 17 60 17 Q88 17 86 42 Q80 28 70 30 Q64 24 58 30 Q50 26 44 31 Q38 32 34 42 Z" fill="${c}"/>`;
      case 'ponytail': return `<path d="M34 44 Q32 18 60 18 Q88 18 86 44 Q82 28 62 27 Q46 28 40 36 Q36 38 34 44 Z" fill="${c}"/><circle cx="82" cy="30" r="4" fill="#e9618d"/>`;
      case 'quiff': return `<path d="M35 40 Q34 22 50 16 Q62 8 76 16 Q88 22 85 40 Q82 28 72 27 Q60 30 48 27 Q40 30 35 40 Z" fill="${c}"/><path d="M50 16 Q60 6 74 14" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
      case 'bob': return `<path d="M32 50 Q30 18 60 18 Q90 18 88 50 Q86 32 74 28 Q60 36 40 30 Q34 36 32 50 Z" fill="${c}"/>`;
      case 'short': return `<path d="M35 40 Q33 18 60 18 Q87 18 85 40 Q82 27 70 27 Q60 24 50 27 Q38 28 35 40 Z" fill="${c}"/>`;
      case 'wavy': return `<path d="M32 50 Q28 18 60 18 Q92 18 88 50 Q86 36 78 32 Q72 38 64 30 Q56 38 48 31 Q38 36 32 50 Z" fill="${c}"/>`;
      case 'receding': return `<path d="M35 42 Q34 24 44 22 Q42 32 40 44 Z M85 42 Q86 24 76 22 Q78 32 80 44 Z" fill="${c}"/><path d="M46 22 Q60 18 74 22 Q66 26 60 24 Q54 26 46 22 Z" fill="${c}"/>`;
      case 'pixie': return `<path d="M34 44 Q32 18 60 18 Q88 18 86 44 Q84 30 74 28 Q64 34 52 28 Q40 30 34 44 Z" fill="${c}"/><path d="M52 22 Q62 20 70 28" stroke="#fff" stroke-width="3" fill="none" opacity=".45" stroke-linecap="round"/>`;
      case 'long': return `<path d="M32 52 Q28 18 60 18 Q92 18 88 52 Q86 34 70 26 Q56 36 40 34 Q34 40 32 52 Z" fill="${c}"/>`;
      case 'curls': return [[38, 32], [46, 23], [56, 19], [66, 19], [75, 23], [82, 32], [60, 26], [50, 28], [70, 28]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5" fill="${c}"/>`).join('');
      case 'bigcurls': return [[40, 30], [50, 23], [60, 21], [70, 23], [80, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8.5" fill="${c}"/>`).join('');
      case 'bald': return `<path d="M46 26 Q54 20 64 22" stroke="#fff" stroke-width="3" fill="none" opacity=".45" stroke-linecap="round"/>`;
      case 'temples': return `<path d="M34 46 Q33 30 40 26 Q39 38 40 48 Z M86 46 Q87 30 80 26 Q81 38 80 48 Z" fill="${c}"/><path d="M42 24 Q60 16 78 24 Q70 27 60 25 Q50 27 42 24 Z" fill="${c}" opacity=".85"/>`;
    }
    return '';
  }

  function head(B, sk, face, hairC) {
    let s = `<rect x="54" y="64" width="12" height="10" rx="4" fill="${sk[1]}"/>`;
    s += hairBack(B, hairC);
    s += `<circle cx="34" cy="46" r="5.5" fill="${sk[1]}"/><circle cx="86" cy="46" r="5.5" fill="${sk[1]}"/><circle cx="60" cy="44" r="26" fill="${sk[0]}"/>`;
    if (B.beard) s += `<path d="M36 46 Q38 70 60 71 Q82 70 84 46 Q80 60 70 61 Q60 64 50 61 Q40 60 36 46 Z" fill="${hairC}" opacity=".9"/>`;
    s += hairFront(B, hairC);
    const browC = B.hairC === 'white' || B.hairC === 'grey' ? '#9a8f86' : hairC;
    s += face === 'smug'
      ? `<path d="M44 36 q5 -3 10 0 M66 35 q5 -2 10 1" stroke="${browC}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
      : `<path d="M44 35 q5 -3 10 -1 M66 34 q5 -2 10 1" stroke="${browC}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    if (face === 'smug') s += `<path d="M45 44 q4 -2 8 0 M67 44 q4 -2 8 0" stroke="${INK}" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
    else s += `<ellipse cx="49" cy="44" rx="3.4" ry="4" fill="${INK}"/><ellipse cx="71" cy="44" rx="3.4" ry="4" fill="${INK}"/><circle cx="50.2" cy="42.6" r="1.2" fill="#fff"/><circle cx="72.2" cy="42.6" r="1.2" fill="#fff"/>`;
    if (B.lines) s += `<path d="M40 47 q-2 2 -1 4 M80 47 q2 2 1 4" stroke="${sk[1]}" stroke-width="1.4" fill="none" stroke-linecap="round"/>` + (B.lines > 1 ? `<path d="M50 28 q10 -2 20 0" stroke="${sk[1]}" stroke-width="1.2" fill="none" opacity=".8"/>` : '');
    s += `<ellipse cx="42" cy="53" rx="5" ry="3.4" fill="#ff9fb2" opacity=".5"/><ellipse cx="78" cy="53" rx="5" ry="3.4" fill="#ff9fb2" opacity=".5"/>`;
    s += `<path d="M58 49 q2 3 4 0" stroke="${sk[1]}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    if (B.tash) s += `<path d="M48 55 Q54 51 60 55 Q66 51 72 55 Q66 60 60 57 Q54 60 48 55 Z" fill="${hairC}"/>`;
    if (face === 'smug') s += `<path d="M53 59 Q61 63 68 56" stroke="#8a3a2a" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    else if (face === 'grin') s += `<path d="M51 57 Q60 67 69 57 Z" fill="#8a3a2a"/><path d="M54 58 Q60 61 66 58" stroke="#fff" stroke-width="2" fill="none"/>`;
    else s += `<path d="M53 58 Q60 64 67 58" stroke="#8a3a2a" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    return s;
  }

  const GLASSES = {
    none: () => '',
    round: () => `<g fill="none" stroke="#b08a3a" stroke-width="2"><circle cx="49" cy="44" r="7.5"/><circle cx="71" cy="44" r="7.5"/><path d="M56.5 44 h7 M41.5 43 l-6 -2 M78.5 43 l6 -2"/></g><g fill="rgba(255,255,255,.25)"><circle cx="49" cy="44" r="6.5"/><circle cx="71" cy="44" r="6.5"/></g>`,
    square: () => `<g fill="rgba(255,255,255,.2)" stroke="#5a4632" stroke-width="2.2"><rect x="41" y="38" width="15" height="11" rx="3"/><rect x="64" y="38" width="15" height="11" rx="3"/></g><path d="M56 43 h8" stroke="#5a4632" stroke-width="2.2"/>`,
    sun: () => `<path d="M39 38 h19 l-2 10 q-8 5 -15 0 Z M62 38 h19 l-2 10 q-8 5 -15 0 Z" fill="#1d1d24"/><path d="M58 40 h4" stroke="#1d1d24" stroke-width="3"/><path d="M42 41 l6 0 M65 41 l6 0" stroke="#fff" stroke-width="2" opacity=".55" stroke-linecap="round"/>`,
    star: () => [49, 71].map(x => `<path d="M${x} 35 l2.6 5.4 l5.9 .8 l-4.3 4.1 l1 5.8 l-5.2 -2.8 l-5.2 2.8 l1 -5.8 l-4.3 -4.1 l5.9 -.8 Z" fill="#ffd23f" stroke="#e0a800" stroke-width="1.2"/>`).join('') + `<path d="M55 44 h10" stroke="#e0a800" stroke-width="2"/>`,
    heart: () => [49, 71].map(x => `<path d="M${x} 50 l-7 -7 a4 4 0 0 1 7 -4 a4 4 0 0 1 7 4 Z" fill="#ff5c8a" stroke="#d1386a" stroke-width="1.2"/>`).join('') + `<path d="M56 43 h8" stroke="#d1386a" stroke-width="2"/>`,
  };

  const HATS = {
    none: () => '',
    straw: () => `<ellipse cx="60" cy="24" rx="40" ry="9" fill="#e8bf55"/><path d="M38 24 Q39 2 60 2 Q81 2 82 24 Z" fill="#f2d27a"/><path d="M39 17 Q60 22 81 17 L81 23 Q60 28 39 23 Z" fill="#e9618d"/>`
      + `<g transform="translate(80 18)"><circle r="7" fill="#ffcf2e"/><circle r="7" fill="none" stroke="#f0a500" stroke-width="2" stroke-dasharray="3 2"/><circle r="3.2" fill="#7a4a1a"/></g>`,
    crown: () => `<path d="M38 22 L41 2 L50 13 L60 -1 L70 13 L79 2 L82 22 Z" fill="#ffc531" stroke="#c98c00" stroke-width="2" stroke-linejoin="round"/><circle cx="60" cy="13" r="3.2" fill="#e2384f"/><circle cx="46" cy="17" r="2.2" fill="#3c9ad4"/><circle cx="74" cy="17" r="2.2" fill="#3c9ad4"/>`,
    beanie: () => `<path d="M33 32 Q34 4 60 4 Q86 4 87 32 Z" fill="#e94b3c"/><path d="M42 10 v20 M52 6 v24 M68 6 v24 M78 10 v20" stroke="rgba(0,0,0,.12)" stroke-width="3"/><rect x="31" y="26" width="58" height="10" rx="5" fill="#fff3c4"/><circle cx="60" cy="3" r="7" fill="#fff"/>`,
    chef: () => `<rect x="41" y="14" width="38" height="12" rx="2" fill="#fff" stroke="#e7dfd2" stroke-width="1.5"/><circle cx="47" cy="9" r="10" fill="#fff"/><circle cx="60" cy="4" r="11" fill="#fff"/><circle cx="73" cy="9" r="10" fill="#fff"/><path d="M48 18 v6 M60 16 v8 M72 18 v6" stroke="#e7dfd2" stroke-width="1.5"/>`,
    party: () => `<path d="M47 24 L60 -6 L73 24 Z" fill="#3c9ad4"/><path d="M51 15 L69 15 M55 6 L65 6" stroke="#ffd23f" stroke-width="3"/><circle cx="60" cy="-6" r="4.5" fill="#ff6fa3"/><path d="M47 24 Q60 28 73 24" stroke="#1f6fa8" stroke-width="2" fill="none"/>`,
    curlers: () => [[40, 22, '#ff8db5'], [52, 16, '#7fd1ff'], [66, 16, '#ffe27a'], [78, 22, '#9be3bd']].map(([x, y, c]) => `<rect x="${x - 6}" y="${y - 4}" width="12" height="8" rx="4" fill="${c}"/><path d="M${x - 3} ${y - 4} v8 M${x + 3} ${y - 4} v8" stroke="rgba(0,0,0,.12)" stroke-width="1.5"/>`).join(''),
    flowers: () => [[38, 26, '#ff6fa3'], [48, 19, '#ffd23f'], [60, 16, '#fff'], [72, 19, '#ffd23f'], [82, 26, '#ff6fa3']].map(([x, y, c]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(a => `<ellipse rx="2.6" ry="4.4" transform="rotate(${a}) translate(0 -3.4)" fill="${c}"/>`).join('')}<circle r="2" fill="#f0a500"/></g>`).join('') + `<path d="M36 28 Q60 12 84 28" stroke="#6fa77a" stroke-width="2.5" fill="none"/>`,
  };

  HATS.headphones = () => `<path d="M33 42 Q33 12 60 12 Q87 12 87 42" stroke="#2e2c33" stroke-width="5" fill="none"/><rect x="27" y="36" width="11" height="17" rx="5" fill="#ff5c8a"/><rect x="82" y="36" width="11" height="17" rx="5" fill="#ff5c8a"/><rect x="29" y="40" width="5" height="9" rx="2" fill="#fff" opacity=".4"/>`;
  const HANDS = {   // held in the right hand at (90,105)
    none: () => '',
    coffee: () => `<g transform="translate(90 102)"><path d="M-7 -6 h14 v10 q0 6 -7 6 q-7 0 -7 -6 Z" fill="#fff" stroke="#d9cba6" stroke-width="1.4"/><path d="M7 -3 q6 0 6 4 q0 4 -6 4" fill="none" stroke="#d9cba6" stroke-width="2.2"/><ellipse cy="-6" rx="7" ry="2" fill="#7a4a2a"/><path d="M-2 -10 q-2 -3 0 -6 M3 -10 q-2 -3 0 -6" stroke="#c8bba0" stroke-width="1.4" fill="none"/></g>`,
    trophy: () => `<g transform="translate(92 96)"><path d="M-8 -10 h16 v6 q0 9 -8 9 q-8 0 -8 -9 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.5"/><path d="M-8 -7 q-5 0 -5 4 q0 4 6 4 M8 -7 q5 0 5 4 q0 4 -6 4" fill="none" stroke="#c98c00" stroke-width="1.8"/><rect x="-2" y="5" width="4" height="5" fill="#c98c00"/><rect x="-6" y="10" width="12" height="4" rx="1" fill="#8a5a1a"/><path d="M-3 -7 v6" stroke="#fff" stroke-width="2" opacity=".6"/></g>`,
    knit: () => `<g transform="translate(92 104)"><circle r="8" fill="#e9618d"/><path d="M-6 -4 q6 4 12 0 M-7 1 q7 4 14 0 M-5 5 q5 3 10 0" stroke="#c4436d" stroke-width="1.5" fill="none"/><path d="M-4 -6 L8 -18 M2 -7 L12 -15" stroke="#b08a3a" stroke-width="2.2" stroke-linecap="round"/></g>`,
    flower: () => `<g transform="translate(92 92)"><path d="M0 4 V22" stroke="#4f8059" stroke-width="2.5"/><path d="M0 14 q6 -6 9 -2 q-4 4 -9 2" fill="#6fa77a"/>${[0, 40, 80, 120, 160, 200, 240, 280, 320].map(a => `<ellipse rx="2.6" ry="5" transform="rotate(${a}) translate(0 -6)" fill="#ffcf2e"/>`).join('')}<circle r="4.2" fill="#7a4a1a"/></g>`,
    cookie: () => `<g transform="translate(92 104)"><circle r="8" fill="#d9a35a"/><circle r="8" fill="none" stroke="#b98236" stroke-width="1.5"/><circle cx="-3" cy="-2" r="1.6" fill="#5a3418"/><circle cx="3" cy="-3" r="1.4" fill="#5a3418"/><circle cx="1" cy="3" r="1.6" fill="#5a3418"/><circle cx="-4" cy="4" r="1.2" fill="#5a3418"/></g>`,
    phone: () => `<g transform="translate(92 100) rotate(12)"><rect x="-5" y="-9" width="10" height="18" rx="2.5" fill="#2b2b33"/><rect x="-3.6" y="-7" width="7.2" height="13" rx="1" fill="#7fd1ff"/></g>`,
    mic: () => `<g transform="translate(92 98) rotate(18)"><rect x="-2.5" y="2" width="5" height="16" rx="2" fill="#2e2c33"/><circle r="6.5" fill="#c9c9d4"/><path d="M-5 -2 h10 M-5 2 h10 M-3 -5 h6" stroke="#8a8a96" stroke-width="1.2"/></g>`,
    tea: () => `<g transform="translate(92 102)"><ellipse cy="2" rx="10" ry="8" fill="#fff" stroke="#2f6fbf" stroke-width="1.6"/><path d="M-4 0 q4 -4 8 0 q-4 4 -8 0" fill="#2f6fbf"/><path d="M10 0 l6 -5" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><path d="M10 0 l6 -5" stroke="#2f6fbf" stroke-width="1.4" fill="none"/><rect x="-3" y="-9" width="6" height="4" rx="1.5" fill="#2f6fbf"/></g>`,
  };

  const PETS = {   // sits by the left foot
    none: () => '',
    cat: () => `<g transform="translate(20 140)"><ellipse cx="0" cy="6" rx="11" ry="8" fill="#f2a65a"/><circle cx="-2" cy="-6" r="8" fill="#f2a65a"/><path d="M-9 -10 l2 -8 l5 5 Z M5 -10 l-2 -8 l-5 5 Z" fill="#f2a65a"/><path d="M-8 -11 l1.5 -4.5 l3 3 Z M4 -11 l-1.5 -4.5 l-3 3 Z" fill="#ffc6a0"/>`
      + `<path d="M-6 -6 q1.5 -1.5 3 0 M0 -6 q1.5 -1.5 3 0" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="-1.5" cy="-3" r="1" fill="#e9618d"/><path d="M10 8 q8 -2 6 -12" stroke="#f2a65a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M-6 2 q3 2 0 4 M-2 3 q3 2 0 4" stroke="#d9873a" stroke-width="1.4" fill="none"/></g>`,
    dog: () => `<g transform="translate(20 140)"><ellipse cx="0" cy="6" rx="11" ry="8" fill="#fff4e0" stroke="#d9b48a" stroke-width="1.4"/><circle cx="-1" cy="-6" r="8.5" fill="#fff4e0" stroke="#d9b48a" stroke-width="1.4"/><ellipse cx="-9" cy="-5" rx="3.5" ry="7" fill="#8a5a39" transform="rotate(15 -9 -5)"/><ellipse cx="7" cy="-5" rx="3.5" ry="7" fill="#8a5a39" transform="rotate(-15 7 -5)"/>`
      + `<circle cx="-4" cy="-7" r="1.6" fill="${INK}"/><circle cx="2" cy="-7" r="1.6" fill="${INK}"/><ellipse cx="-1" cy="-2.5" rx="2.4" ry="1.8" fill="${INK}"/><circle cx="4" cy="4" r="3" fill="#8a5a39"/><path d="M10 6 q6 -2 6 -8" stroke="#fff4e0" stroke-width="4" fill="none" stroke-linecap="round"/></g>`,
    chick: () => `<g transform="translate(20 142)"><ellipse cx="0" cy="3" rx="9" ry="8" fill="#ffd23f"/><circle cx="0" cy="-6" r="6.5" fill="#ffd23f"/><path d="M5 -6 l5 1.5 l-5 1.5 Z" fill="#f08a1a"/><circle cx="2" cy="-8" r="1.3" fill="${INK}"/><path d="M-6 2 q4 4 8 0" stroke="#e0a800" stroke-width="1.6" fill="none"/><path d="M-3 11 v3 M3 11 v3" stroke="#f08a1a" stroke-width="1.6"/></g>`,
  };


  // ---------- more pieces (owner, 2026-12-17: "even more variety", themed per route) ----------
  const PETAL = (n, rx, ry, d, c) => Array.from({ length: n }, (_, i) => `<ellipse rx="${rx}" ry="${ry}" transform="rotate(${i * 360 / n}) translate(0 ${-d})" fill="${c}"/>`).join('');
  Object.assign(HATS, {
    // coins: everyday
    cap: () => `<path d="M35 30 Q35 5 60 5 Q85 5 85 30 Z" fill="#2f6fbf"/><path d="M47 30 Q48 10 60 6 Q72 10 73 30 Z" fill="#fff"/><path d="M36 29 Q14 26 9 35 Q26 40 50 31 Z" fill="#1f4f8f"/><circle cx="60" cy="5" r="3" fill="#1f4f8f"/>`,
    beret: () => `<ellipse cx="57" cy="17" rx="31" ry="13" fill="#d6332f" transform="rotate(-9 57 17)"/><path d="M38 27 Q60 20 84 25" stroke="#a81f25" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M58 5 q1 -6 5 -7" stroke="#a81f25" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    cowboy: () => `<path d="M10 20 Q28 36 60 31 Q92 36 110 20 Q96 27 84 25 L79 6 Q70 0 60 5 Q50 0 41 6 L36 25 Q24 27 10 20 Z" fill="#a86b32" stroke="#7a4a1a" stroke-width="1.5" stroke-linejoin="round"/><path d="M38 19 Q60 25 82 19 L83 24 Q60 30 37 24 Z" fill="#5a3418"/><circle cx="60" cy="24" r="2.6" fill="#ffc531"/>`,
    santa: () => `<path d="M33 30 Q35 0 62 1 Q90 6 100 38 Q90 24 86 30 Z" fill="#d6332f"/><rect x="30" y="24" width="60" height="11" rx="5.5" fill="#fff"/><circle cx="100" cy="40" r="7" fill="#fff"/>`,
    // sunny: small and sweet
    bow: () => `<g transform="translate(77 20) rotate(18)"><path d="M0 0 L-13 -9 V9 Z M0 0 L13 -9 V9 Z" fill="#ff6fa3" stroke="#d1386a" stroke-width="1.2" stroke-linejoin="round"/><circle r="4" fill="#d1386a"/></g>`,
    antennae: () => `<path d="M36 31 Q60 14 84 31" stroke="#3b2a14" stroke-width="3.5" fill="none"/><path d="M48 21 Q44 8 40 2 M72 21 Q76 8 80 2" stroke="#3b2a14" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="40" cy="1" r="4.5" fill="#ffcf2e" stroke="#e0a800"/><circle cx="80" cy="1" r="4.5" fill="#ffcf2e" stroke="#e0a800"/>`,
    sunpin: () => `<g transform="translate(80 22)">${PETAL(12, 3.2, 6.5, 8, '#ffcf2e')}${PETAL(12, 2.4, 5, 6, '#f0a500')}<circle r="5.5" fill="#7a4a1a"/></g>`,
    // steep: big and flamboyant
    alpine: () => `<path d="M77 18 Q100 -4 90 -30 Q74 -12 71 14 Z" fill="#fff" stroke="#d9d2c4" stroke-width="1.2"/><path d="M76 16 Q88 -4 88 -22" stroke="#d9d2c4" stroke-width="1.2" fill="none"/><ellipse cx="60" cy="25" rx="37" ry="7.5" fill="#3f7a4a"/><path d="M40 25 Q42 1 60 1 Q78 1 80 25 Z" fill="#4f9159"/><path d="M40 18 Q60 23 80 18 v6 Q60 29 40 24 Z" fill="#e2384f"/><circle cx="72" cy="20" r="3" fill="#ffc531"/>`,
    viking: () => `<path d="M38 22 Q6 22 2 -18 Q16 2 42 6 Z M82 22 Q114 22 118 -18 Q104 2 78 6 Z" fill="#fff3c4" stroke="#c9b07a" stroke-width="1.6" stroke-linejoin="round"/><path d="M33 32 Q33 2 60 2 Q87 2 87 32 Z" fill="#aeb6c2" stroke="#7d8794" stroke-width="1.5"/><path d="M60 2 V32" stroke="#7d8794" stroke-width="3"/><rect x="31" y="26" width="58" height="8" rx="3" fill="#ffc531" stroke="#c98c00" stroke-width="1.2"/>${[40, 50, 70, 80].map(x => `<circle cx="${x}" cy="30" r="1.6" fill="#c98c00"/>`).join('')}<path d="M57 34 h6 v12 q-3 3 -6 0 Z" fill="#aeb6c2" stroke="#7d8794" stroke-width="1.2"/>`,
    mohawk: () => `<path d="M40 28 L26 -8 L45 8 L41 -28 L55 0 L60 -42 L65 0 L79 -28 L75 8 L94 -8 L80 28 Q60 16 40 28 Z" fill="#e2384f" stroke="#a81f33" stroke-width="1.5" stroke-linejoin="round"/><path d="M46 25 L40 4 L50 13 L51 -10 L58 8 L60 -22 L62 8 L69 -10 L70 13 L80 4 L74 25 Q60 18 46 25 Z" fill="#ffc531"/><path d="M53 23 L52 10 L58 16 L60 0 L62 16 L68 10 L67 23 Q60 20 53 23 Z" fill="#fff6c8"/>`,
    feathers: () => [-72, -54, -36, -18, 0, 18, 36, 54, 72].map((a, i) => { const c = ['#e2384f', '#ffc531', '#19b5a5', '#ff6fa3', '#3c9ad4'][i % 5], L = 44 - Math.abs(a) / 6; return `<g transform="rotate(${a} 60 28)"><path d="M60 28 V${-L + 8}" stroke="#fff" stroke-width="1.6"/><ellipse cx="60" cy="${-L / 2 + 4}" rx="7.5" ry="${L / 2 + 8}" fill="${c}"/><path d="M60 24 V${-L}" stroke="rgba(255,255,255,.55)" stroke-width="1.4"/><circle cx="60" cy="${-L - 2}" r="4" fill="#fff"/></g>`; }).join('')
      + `<path d="M34 31 Q60 9 86 31 L83 37 Q60 18 37 37 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.5" stroke-linejoin="round"/><circle cx="60" cy="21" r="4.5" fill="#e2384f" stroke="#fff" stroke-width="1.2"/><circle cx="46" cy="26" r="2.6" fill="#19b5a5"/><circle cx="74" cy="26" r="2.6" fill="#19b5a5"/>`,
    flamecrown: () => `<path d="M35 24 Q24 2 36 -16 Q37 -2 45 0 Q40 -26 58 -46 Q57 -24 66 -14 Q69 -28 82 -32 Q76 -12 85 0 Q90 -6 88 -16 Q98 6 85 24 Z" fill="#f0541e"/><path d="M42 24 Q36 8 44 2 Q46 10 52 10 Q50 -10 60 -28 Q62 -8 69 0 Q72 -8 77 -12 Q74 2 79 12 Q82 18 78 24 Z" fill="#ffc531"/><path d="M50 24 Q48 14 54 12 Q56 2 61 -8 Q63 4 67 12 Q72 16 70 24 Z" fill="#fff6c8"/>`
      + `<path d="M35 18 L39 8 L47 16 L60 4 L73 16 L81 8 L85 18 V28 Q60 35 35 28 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.8" stroke-linejoin="round"/><circle cx="60" cy="20" r="4" fill="#e2384f"/><circle cx="45" cy="23" r="2.4" fill="#fff"/><circle cx="75" cy="23" r="2.4" fill="#fff"/>`,
  });
  Object.assign(GLASSES, {
    cateye: () => `<path d="M39 41 l-6 -6 l9 2 Q50 35 57 40 Q58 51 49 51 Q40 51 39 41 Z M81 41 l6 -6 l-9 2 Q70 35 63 40 Q62 51 71 51 Q80 51 81 41 Z" fill="rgba(255,255,255,.3)" stroke="#d6332f" stroke-width="2.4" stroke-linejoin="round"/><path d="M57 42 h6" stroke="#d6332f" stroke-width="2"/>`,
    monocle: () => `<circle cx="71" cy="44" r="8.5" fill="rgba(255,255,255,.3)" stroke="#c98c00" stroke-width="2.2"/><path d="M79 47 Q88 60 82 76" stroke="#c98c00" stroke-width="1.3" fill="none" stroke-dasharray="2 1.5"/>`,
    daisy: () => [49, 71].map(x => `<g transform="translate(${x} 44)">${PETAL(9, 3, 4.6, 8, '#fff')}<circle r="6.5" fill="#ffcf2e" stroke="#f0a500" stroke-width="1.2"/><circle r="6.5" fill="rgba(122,74,26,.35)"/></g>`).join('') + `<path d="M56 44 h8" stroke="#f0a500" stroke-width="2"/>`,
    ski: () => `<path d="M30 44 h60" stroke="#1d1d24" stroke-width="5"/><rect x="34" y="33" width="52" height="22" rx="11" fill="#f0541e" stroke="#b83a10" stroke-width="1.5"/><rect x="38" y="37" width="44" height="14" rx="7" fill="#58b4e8"/><path d="M38 47 l10 -10 h8 l-14 14 Z M60 51 l14 -14 h4 l-14 14 Z" fill="#fff" opacity=".5"/><path d="M52 50 l5 -6 l4 4 l5 -8 l7 10 Z" fill="#fff" opacity=".85"/>`,
    flame: () => `<path d="M40 39 Q28 28 33 12 Q37 24 42 26 Q40 18 48 12 Q47 24 55 33 Z M80 39 Q92 28 87 12 Q83 24 78 26 Q80 18 72 12 Q73 24 65 33 Z" fill="#f0541e"/><path d="M42 38 Q36 30 38 24 Q41 30 45 31 Q45 26 48 23 Q49 30 53 35 Z M78 38 Q84 30 82 24 Q79 30 75 31 Q75 26 72 23 Q71 30 67 35 Z" fill="#ffd23f"/>`
      + `<path d="M38 37 h20 l-2 11 q-8 5 -16 0 Z M62 37 h20 l-2 11 q-8 5 -16 0 Z" fill="#1d1d24" stroke="#f0541e" stroke-width="1.6"/><path d="M58 40 h4" stroke="#f0541e" stroke-width="3"/><path d="M42 41 l6 0 M66 41 l6 0" stroke="#ffd23f" stroke-width="2" stroke-linecap="round"/>`,
    diamond: () => [49, 71].map(x => `<path d="M${x - 10} 41 L${x - 5} 34 H${x + 5} L${x + 10} 41 L${x} 55 Z" fill="#bfeaff" stroke="#3c9ad4" stroke-width="1.6" stroke-linejoin="round"/><path d="M${x - 10} 41 H${x + 10} M${x - 5} 34 L${x - 3} 41 L${x} 55 L${x + 3} 41 L${x + 5} 34" stroke="#3c9ad4" stroke-width="1" fill="none"/><path d="M${x - 5} 35 L${x - 8} 40 h4 Z" fill="#fff"/>`).join('')
      + `<path d="M58 40 h4" stroke="#3c9ad4" stroke-width="2.4"/>` + SP(36, 32, 5) + SP(85, 31, 4) + SP(60, 31, 3) + SP(88, 52, 3.5) + SP(33, 52, 3),
  });
  Object.assign(HANDS, {
    paper: () => `<g transform="translate(93 102) rotate(8)"><rect x="-8" y="-11" width="16" height="21" rx="1.5" fill="#f6f2e6" stroke="#b9b4a6" stroke-width="1.2"/><path d="M-5 -7 h10" stroke="#3b2a14" stroke-width="2.4"/><path d="M-5 -2 h10 M-5 1.5 h10 M-5 5 h6" stroke="#9a9488" stroke-width="1.2"/></g>`,
    // Welkomstbloemen (19 Dec 2026): earned once, when the first person joins a family through my invite (circles/invite.js)
    welcome: () => {
      const daisy = (x, y) => [0, 60, 120, 180, 240, 300].map(a => `<circle cx="${(x + 2.6 * Math.cos(a * Math.PI / 180)).toFixed(1)}" cy="${(y + 2.6 * Math.sin(a * Math.PI / 180)).toFixed(1)}" r="1.9" fill="#fff" stroke="#e6e0d0" stroke-width=".5"/>`).join('') + `<circle cx="${x}" cy="${y}" r="1.7" fill="#ffcf2e"/>`;
      const ring = (x, y, r, n) => Array.from({ length: n }, (_, k) => k * 360 / n).map(a => [(x + r * Math.cos(a * Math.PI / 180)).toFixed(1), (y + r * Math.sin(a * Math.PI / 180)).toFixed(1), a]);
      return `<g transform="translate(92 95)"><path d="M0 14 L-8 -6 M0 14 L-2 -11 M0 14 L6 -9 M0 14 L11 -3" stroke="#4f8059" stroke-width="1.8"/>`
        + `<path d="M-5 4 q-7 -1 -9 -7 q6 1 9 7 Z M5 4 q7 -1 9 -7 q-6 1 -9 7 Z" fill="#6fa77a"/>`
        + daisy(-8, -7) + `<circle cx="-2" cy="-12" r="4.2" fill="#ff6fa3"/><path d="M-4 -12 q2 -2.4 4 0 q-2 2.4 -3 -.6" stroke="#c4436d" stroke-width="1" fill="none"/>`
        + ring(6, -9, 3.3, 8).map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="1.8" ry="1.1" transform="rotate(${a} ${x} ${y})" fill="#ffcf2e"/>`).join('') + `<circle cx="6" cy="-9" r="2" fill="#7a4a2a"/>`
        + `<circle cx="11" cy="-3" r="3" fill="#7ab8f0"/><circle cx="11" cy="-3" r="1.1" fill="#fff3c4"/>`
        + `<path d="M-10 2 L10 2 L3 22 L-3 22 Z" fill="#e8c48a" stroke="#c9a061" stroke-width="1"/><path d="M-6 6 L6 6" stroke="#c9a061" stroke-width=".8"/>`
        + `<path d="M0 12 q-7 -5 -7 0 q0 4 7 0 Z M0 12 q7 -5 7 0 q0 4 -7 0 Z" fill="#e2384f"/><path d="M-1 12 l-3 7 M1 12 l3 7" stroke="#e2384f" stroke-width="1.6" stroke-linecap="round"/>`
        + `<path d="M0 14.4 c-1.6 -1.6 -3.2 -.2 -1.6 1.3 l1.6 1.4 l1.6 -1.4 c1.6 -1.5 0 -2.9 -1.6 -1.3 Z" fill="#fff"/></g>`;
    },
    tulips: () => `<g transform="translate(92 96)"><path d="M0 16 L-7 -5 M0 16 L0 -8 M0 16 L7 -5" stroke="#4f8059" stroke-width="2"/>${[[-7, -7, '#e2384f'], [0, -11, '#ffcf2e'], [7, -7, '#ff6fa3']].map(([x, y, c]) => `<path d="M${x - 4} ${y - 4} l2 3 l2 -4 l2 4 l2 -3 v5 q-4 5 -8 0 Z" fill="${c}"/>`).join('')}<path d="M-6 6 L6 6 L3 20 L-3 20 Z" fill="#fff3c4" stroke="#e0c98a" stroke-width="1"/></g>`,
    cake: () => `<g transform="translate(93 104)"><ellipse cy="7" rx="12" ry="3" fill="#fff" stroke="#d9cba6" stroke-width="1.2"/><rect x="-9" y="-6" width="18" height="12" rx="2.5" fill="#fff6f0" stroke="#e7d2c0" stroke-width="1"/><path d="M-9 -4 q0 -3 3 -3 h12 q3 0 3 3 q-1.5 5 -3 0 q-1.5 6 -3 0 q-1.5 5 -3 0 q-1.5 6 -3 0 q-1.5 5 -3 0 Z" fill="#ff8db5"/><circle cy="-9" r="2.8" fill="#e2384f"/></g>`,
    balloon: () => `<path d="M90 104 Q98 86 101 70" stroke="#8a8a96" stroke-width="1.3" fill="none"/><ellipse cx="102" cy="55" rx="12" ry="15" fill="#e2384f"/><path d="M100 69 l2 3 l2 -3 Z" fill="#b8252f"/><path d="M96 48 q3 -6 8 -5" stroke="#fff" stroke-width="2.4" fill="none" opacity=".6" stroke-linecap="round"/>`,
    // sunny
    can: () => `<g transform="translate(94 105)"><path d="M-8 -3 q-8 4 0 10" stroke="#4f8059" stroke-width="2.4" fill="none"/><path d="M-8 -7 h14 v13 h-14 Z" fill="#6fa77a" stroke="#4f8059" stroke-width="1.2"/><path d="M6 1 L15 -9 l3 2.5 L6 5 Z" fill="#6fa77a" stroke="#4f8059" stroke-width="1"/><ellipse cx="17" cy="-8.5" rx="3.2" ry="2" fill="#4f8059" transform="rotate(40 17 -8.500)"/><path d="M19 -4 l2 4 M22 -7 l3 3 M16 -2 l1 4" stroke="#58b4e8" stroke-width="1.3" stroke-linecap="round"/><circle cx="-1" r="2.6" fill="#ffcf2e"/></g>`,
    icecream: () => `<g transform="translate(92 100)"><path d="M-5.5 0 L5.5 0 L0 16 Z" fill="#e8bf55" stroke="#c9900e" stroke-width="1"/><path d="M-3 4 l5 5 M3 4 l-5 5" stroke="#c9900e" stroke-width=".8"/><circle cy="-4" r="6.5" fill="#ff8db5"/><circle cy="-12" r="5.5" fill="#fff3c4"/><circle cx="2" cy="-17" r="2.2" fill="#e2384f"/></g>`,
    basket: () => `<g transform="translate(93 108)"><path d="M-8 -2 Q0 -17 8 -2" stroke="#a8834a" stroke-width="2.4" fill="none"/><circle cx="-4" cy="-4" r="4" fill="#e2384f"/><circle cx="3.5" cy="-5" r="4" fill="#d6332f"/><path d="M3 -9 q2 -3 4 -2" stroke="#4f8059" stroke-width="1.4" fill="none"/><path d="M-10 -2 h20 l-2.5 11 h-15 Z" fill="#c9a46a" stroke="#a8834a" stroke-width="1.2"/><path d="M-9 2 h18 M-8 5.5 h16 M-5 -2 l1.5 11 M0 -2 v11 M5 -2 l-1.5 11" stroke="#a8834a" stroke-width=".9"/></g>`,
    // steep
    flag: () => `<path d="M91 114 V26" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round"/><circle cx="91" cy="25" r="3" fill="#ffc531"/><path d="M92.5 29 Q106 24 120 32 Q108 38 120 52 Q106 46 92.5 53 Z" fill="#e2384f" stroke="#a81f33" stroke-width="1.2" stroke-linejoin="round"/><path d="M97 47 l6 -9 l3 4 l3 -5 l6 10 Z" fill="#fff"/>`,
    guitar: () => `<g transform="translate(86 108) rotate(-42)"><path d="M6 -2.5 H44 l5 -4 v13 l-5 -4 H6 Z" fill="#5a3418"/><path d="M44 -6 l8 -3 v18 l-8 -3 Z" fill="#1d1d24"/>${[46, 50].map(x => `<circle cx="${x}" cy="-7" r="1.3" fill="#c9c9d4"/><circle cx="${x}" cy="7" r="1.3" fill="#c9c9d4"/>`).join('')}<path d="M-22 -17 L10 -5 V5 L-22 17 L-11 0 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.6" stroke-linejoin="round"/><path d="M-12 -9 L6 -3 V3 L-12 9 L-6 0 Z" fill="#e2384f"/><path d="M-4 -1 H44 M-4 1 H44" stroke="#fff" stroke-width=".7"/><circle cx="-14" cy="11" r="1.6" fill="#1d1d24"/></g>` + SP(106, 62, 4, '#ffc531') + SP(70, 124, 3, '#ffc531'),
    // a boombox on its handle, music coming out (steep 140; the microphone it replaced there became a coin piece)
    boombox: () => `<path d="M104 109 L111 92" stroke="#c9c9d4" stroke-width="1.3" stroke-linecap="round"/><circle cx="111" cy="92" r="1.5" fill="#e2384f"/><path d="M83 109 Q83 100 92 100 Q101 100 101 109" stroke="#1d1d24" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="75" y="107.5" width="34" height="21" rx="3.5" fill="#e2384f" stroke="#a81f33" stroke-width="1.3"/><rect x="77.5" y="109.8" width="29" height="4.6" rx="1.4" fill="#2e2c33"/><rect x="87.5" y="110.6" width="9" height="3" rx=".8" fill="#ffc531"/><circle cx="80.5" cy="112.1" r="1.2" fill="#7ee36a"/><circle cx="84" cy="112.1" r="1.2" fill="#ffc531"/><circle cx="100" cy="112.1" r="1.2" fill="#c9c9d4"/><circle cx="103.5" cy="112.1" r="1.2" fill="#c9c9d4"/><circle cx="83.3" cy="121.3" r="5.6" fill="#c9c9d4" stroke="#8d8d99" stroke-width=".8"/><circle cx="83.3" cy="121.3" r="4.1" fill="#1d1d24"/><circle cx="83.3" cy="121.3" r="1.6" fill="#ffc531"/><circle cx="100.7" cy="121.3" r="5.6" fill="#c9c9d4" stroke="#8d8d99" stroke-width=".8"/><circle cx="100.7" cy="121.3" r="4.1" fill="#1d1d24"/><circle cx="100.7" cy="121.3" r="1.6" fill="#ffc531"/><rect x="90.3" y="117.3" width="3.4" height="8" rx="1" fill="#ffc531" stroke="#c98c00" stroke-width=".6"/><g transform="translate(113 104)"><path d="M0 0 V-9 l5 -1.5 V-2" stroke="#ffc531" stroke-width="1.5" fill="none" stroke-linejoin="round"/><ellipse cx="-1.8" cy="0" rx="2.3" ry="1.7" fill="#ffc531"/><ellipse cx="3.2" cy="-1.6" rx="2.3" ry="1.7" fill="#ffc531"/></g><g transform="translate(117 84)"><path d="M0 0 V-9 l5 -1.5 V-2" stroke="#fff" stroke-width="1.5" fill="none" stroke-linejoin="round"/><ellipse cx="-1.8" cy="0" rx="2.3" ry="1.7" fill="#fff"/><ellipse cx="3.2" cy="-1.6" rx="2.3" ry="1.7" fill="#fff"/></g>`,
    torch: () => FLAME(92, 92, 22, 40) + `<g transform="translate(92 100)"><path d="M-8 -9 h16 l-3 7 h-10 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.3"/><path d="M-3.5 -2 L3.5 -2 L1.800 16 L-1.800 16 Z" fill="#8a5a2b" stroke="#5a3418" stroke-width="1"/><path d="M-3 3 h6 M-2.5 8 h5" stroke="#ffc531" stroke-width="1.6"/></g>`,
  });
  Object.assign(PETS, {
    rabbit: () => `<g transform="translate(20 140)"><ellipse cx="-5" cy="-19" rx="3.2" ry="9" fill="#f4f1ea" stroke="#d9d2c4" stroke-width="1.2" transform="rotate(-8 -5 -19)"/><ellipse cx="3" cy="-19" rx="3.2" ry="9" fill="#f4f1ea" stroke="#d9d2c4" stroke-width="1.2" transform="rotate(8 3 -19)"/><ellipse cx="-5" cy="-19" rx="1.3" ry="6" fill="#ffc6d4" transform="rotate(-8 -5 -19)"/><ellipse cx="3" cy="-19" rx="1.3" ry="6" fill="#ffc6d4" transform="rotate(8 3 -19)"/><ellipse cx="1" cy="6" rx="10" ry="8" fill="#f4f1ea" stroke="#d9d2c4" stroke-width="1.2"/><circle cx="-1" cy="-5" r="7.5" fill="#f4f1ea" stroke="#d9d2c4" stroke-width="1.2"/><circle cx="-4" cy="-6" r="1.4" fill="${INK}"/><circle cx="2" cy="-6" r="1.4" fill="${INK}"/><circle cx="-1" cy="-2.5" r="1.2" fill="#e9618d"/><circle cx="11" cy="8" r="3.2" fill="#fff" stroke="#d9d2c4" stroke-width="1"/></g>`,
    hedgehog: () => `<g transform="translate(21 141)"><path d="M-11 9 L-13 1 L-9 3 L-10 -6 L-5 -2 L-4 -11 L1 -5 L4 -12 L7 -5 L12 -9 L11 -1 L15 1 L12 9 Z" fill="#8a5a39" stroke="#5a3418" stroke-width="1.2" stroke-linejoin="round"/><path d="M-11 9 Q-18 8 -20 5 Q-16 -1 -9 1 Q-5 5 -6 9 Z" fill="#f2d2a9" stroke="#d9b48a" stroke-width="1"/><circle cx="-20" cy="5" r="1.6" fill="${INK}"/><circle cx="-13" cy="3.5" r="1.2" fill="${INK}"/></g>`,
    // sunny: little garden friends
    ladybug: () => `<g transform="translate(18 146)"><circle cx="-8" cy="1" r="3.6" fill="${INK}"/><ellipse rx="8.5" ry="6.5" fill="#e2384f" stroke="#a81f33" stroke-width="1"/><path d="M0 -6.5 V6.5" stroke="${INK}" stroke-width="1.2"/>${[[-3, -2], [3.500, -2.500], [-3.500, 3], [4, 2.500]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="${INK}"/>`).join('')}</g>`,
    bee: () => `<path d="M30 124 q-10 6 -4 14 q4 6 -4 10" stroke="#b9b4a6" stroke-width="1.2" fill="none" stroke-dasharray="2 2.5"/><g transform="translate(18 112) rotate(-12)"><ellipse cx="-2" cy="-7" rx="5" ry="6.5" fill="#fff" stroke="#bcd6e6" stroke-width="1" transform="rotate(-20 -2 -7)"/><ellipse cx="4" cy="-7" rx="5" ry="6.5" fill="#fff" stroke="#bcd6e6" stroke-width="1" transform="rotate(20 4 -7)"/><ellipse rx="9" ry="6.5" fill="#ffcf2e" stroke="#e0a800" stroke-width="1"/><path d="M-3 -6 v12 M2 -6.300 v12.6" stroke="${INK}" stroke-width="2.6"/><circle cx="-6.5" cy="-1" r="1.2" fill="${INK}"/><path d="M9 0 l4 0" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/></g>`,
    butterfly: () => `<g transform="translate(17 108) rotate(-14)"><ellipse cx="-6" cy="-5" rx="6.5" ry="8" fill="#ff9d3c" stroke="#d9741a" stroke-width="1" transform="rotate(-25 -6 -5)"/><ellipse cx="6" cy="-5" rx="6.5" ry="8" fill="#ff9d3c" stroke="#d9741a" stroke-width="1" transform="rotate(25 6 -5)"/><ellipse cx="-5" cy="5" rx="4.5" ry="5.5" fill="#ffcf2e" stroke="#e0a800" stroke-width="1"/><ellipse cx="5" cy="5" rx="4.5" ry="5.5" fill="#ffcf2e" stroke="#e0a800" stroke-width="1"/><circle cx="-6" cy="-6" r="1.8" fill="#fff"/><circle cx="6" cy="-6" r="1.8" fill="#fff"/><ellipse rx="1.6" ry="7" fill="${INK}"/><path d="M0 -6 q-3 -5 -5 -5 M0 -6 q3 -5 5 -5" stroke="${INK}" stroke-width="1" fill="none"/></g>`,
    snail: () => `<g transform="translate(21 142)"><path d="M-16 9 Q-17 2 -11 3 L8 3 Q14 5 13 9 Z" fill="#f2d2a9" stroke="#d9b48a" stroke-width="1"/><path d="M-13 3 l-2 -8 M-10 3 l1 -8" stroke="#d9b48a" stroke-width="1.6" stroke-linecap="round"/><circle cx="-15" cy="-6" r="1.5" fill="${INK}"/><circle cx="-9" cy="-6" r="1.5" fill="${INK}"/><circle cx="3" cy="-2" r="9.5" fill="#e8a04a" stroke="#b9742a" stroke-width="1.2"/><path d="M3 -2 m0 -6 a6 6 0 1 1 -6 6 a4 4 0 1 1 4 4 a2 2 0 1 1 2 -2" stroke="#b9742a" stroke-width="1.4" fill="none"/></g>`,
    lamb: () => `<g transform="translate(20 140)"><path d="M-5 9 v6 M5 9 v6" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>${[[-7, 4], [0, 6], [7, 4], [-4, -2], [4, -2], [9, 0], [-9, 0]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#fff" stroke="#e3dccb" stroke-width="1"/>`).join('')}<ellipse cx="-8" cy="-8" rx="5.5" ry="6" fill="#4a3a35"/><ellipse cx="-13" cy="-10" rx="3" ry="1.6" fill="#4a3a35" transform="rotate(-30 -13 -10)"/><ellipse cx="-3" cy="-11" rx="3" ry="1.6" fill="#4a3a35" transform="rotate(30 -3 -11)"/><circle cx="-10" cy="-9" r="1.2" fill="#fff"/><circle cx="-6" cy="-9" r="1.2" fill="#fff"/><circle cx="-8" cy="-14" r="3.5" fill="#fff"/></g>`,
    // steep: big beasts
    goat: () => `<g transform="translate(20 136)"><path d="M-7 8 v9 M-1 8 v9 M6 8 v9 M11 8 v9" stroke="#8a7a6a" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="2" cy="4" rx="13" ry="8.5" fill="#f4f1ea" stroke="#c9c2b4" stroke-width="1.2"/><path d="M-12 -14 Q-20 -34 -4 -38 M-6 -15 Q-8 -34 10 -34" stroke="#8a7a5a" stroke-width="4.2" fill="none" stroke-linecap="round"/><path d="M-12 -14 Q-20 -34 -4 -38 M-6 -15 Q-8 -34 10 -34" stroke="#c9b98a" stroke-width="1.4" fill="none" stroke-dasharray="1.5 3"/><ellipse cx="-9" cy="-8" rx="7" ry="8" fill="#f4f1ea" stroke="#c9c2b4" stroke-width="1.2"/><path d="M-12 -1 q1 8 -2 9 q5 0 6 -8 Z" fill="#fff" stroke="#c9c2b4" stroke-width="1"/><circle cx="-12" cy="-10" r="1.4" fill="${INK}"/><circle cx="-6" cy="-10" r="1.4" fill="${INK}"/><ellipse cx="-9.5" cy="-4.5" rx="2.2" ry="1.4" fill="#e9a0a8"/></g>`,
    eagle: () => `<g transform="translate(19 128)"><path d="M-3 -2 Q-24 -30 -19 2 Q-14 -2 -12 6 Q-8 2 -4 10 Z M5 -2 Q26 -30 21 2 Q16 -2 14 6 Q10 2 6 10 Z" fill="#6b4226" stroke="#3b2a14" stroke-width="1.2" stroke-linejoin="round"/><path d="M-6 -6 Q-18 -18 -16 -4 M8 -6 Q20 -18 18 -4" stroke="#8a5a39" stroke-width="2" fill="none"/><ellipse cx="1" cy="6" rx="7.5" ry="11" fill="#6b4226" stroke="#3b2a14" stroke-width="1.2"/><path d="M-4 16 l-3 5 M-2 17 v5 M4 17 v5 M6 16 l3 5" stroke="#ffc531" stroke-width="1.8" stroke-linecap="round"/><circle cx="1" cy="-8" r="6.5" fill="#fff" stroke="#d9d2c4" stroke-width="1"/><path d="M-1.5 -7 h5 l-2.5 6 Z" fill="#ffc531" stroke="#c98c00" stroke-width=".8"/><circle cx="-2" cy="-10" r="1.2" fill="${INK}"/><circle cx="4" cy="-10" r="1.2" fill="${INK}"/><path d="M-4.5 -12.5 l4 1.5 M6.5 -12.5 l-4 1.5" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/></g>`,
    leopard: () => `<g transform="translate(21 134)"><path d="M12 12 Q30 14 26 -6 Q25 -14 20 -12" stroke="#e6e4ea" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M17 12 l2 -5 M24 6 l-5 -1 M26 -3 l-5 1" stroke="#4a4652" stroke-width="2" stroke-linecap="round"/><ellipse cx="0" cy="8" rx="14" ry="11" fill="#e6e4ea" stroke="#b9b4bd" stroke-width="1.2"/><ellipse cx="0" cy="11" rx="7" ry="7" fill="#fff"/><path d="M-11 -14 l1 -9 l7 5 Z M9 -14 l-1 -9 l-7 5 Z" fill="#e6e4ea" stroke="#b9b4bd" stroke-width="1.2" stroke-linejoin="round"/><circle cx="-1" cy="-9" r="10.5" fill="#e6e4ea" stroke="#b9b4bd" stroke-width="1.2"/>${[[-10, 4], [10, 3], [-12, 12], [11, 12], [-6, -17], [4, -17], [-1, -19]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="none" stroke="#4a4652" stroke-width="1.3"/>`).join('')}<ellipse cx="-5" cy="-10" rx="1.8" ry="2.2" fill="#19b5a5"/><ellipse cx="3" cy="-10" rx="1.8" ry="2.2" fill="#19b5a5"/><ellipse cx="-1" cy="-5" rx="4.5" ry="3.2" fill="#fff"/><path d="M-2.5 -6.5 h3 l-1.5 2 Z" fill="#e9618d"/></g>`,
    dragon: () => `<g transform="translate(22 128)"><path d="M6 0 L30 -30 L27 -12 L36 -14 L28 -2 L34 2 L16 10 Z M-6 0 L-22 -26 L-20 -10 L-26 -10 L-18 2 Z" fill="#f0541e" stroke="#a81f25" stroke-width="1.3" stroke-linejoin="round"/><path d="M8 2 L28 -26 M10 4 L33 -12 M-7 2 L-21 -22" stroke="#a81f25" stroke-width="1"/><path d="M12 16 Q30 22 30 8 Q30 2 25 4" stroke="#d6332f" stroke-width="5.5" fill="none" stroke-linecap="round"/><path d="M25 4 l-5 -5 l8 -1 Z" fill="#ffc531"/><ellipse cx="2" cy="10" rx="13" ry="12" fill="#d6332f" stroke="#a81f25" stroke-width="1.3"/><ellipse cx="1" cy="13" rx="7.5" ry="8.5" fill="#ffc531"/><path d="M-5 9 h12 M-6 13 h14 M-5 17 h12" stroke="#e0a800" stroke-width="1"/><path d="M-9 20 l-3 4 h8 Z M9 20 l3 4 h-8 Z" fill="#a81f25"/>`
      + `<path d="M-9 -20 l-3 -10 l8 6 Z M7 -20 l3 -10 l-8 6 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1" stroke-linejoin="round"/><ellipse cx="-1" cy="-12" rx="11" ry="10" fill="#d6332f" stroke="#a81f25" stroke-width="1.3"/><ellipse cx="-3" cy="-7" rx="8" ry="5" fill="#e2534a"/><circle cx="-6" cy="-8" r="1" fill="#7a1418"/><circle cx="-1" cy="-8" r="1" fill="#7a1418"/><ellipse cx="-6" cy="-15" rx="2.4" ry="3" fill="#ffd23f"/><ellipse cx="3" cy="-15" rx="2.4" ry="3" fill="#ffd23f"/><ellipse cx="-6" cy="-15" rx=".9" ry="2.4" fill="${INK}"/><ellipse cx="3" cy="-15" rx=".9" ry="2.4" fill="${INK}"/><path d="M-8 -3 l1.5 2.5 l1.5 -2.5 M-1 -3 l1.5 2.5 l1.5 -2.5" fill="#fff"/></g>` + FLAME(9, 112, 8, 13),
    lion: () => `<g transform="translate(20 136)"><path d="M12 12 Q24 12 22 0" stroke="#e0a800" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="22" cy="-2" r="3.5" fill="#a86b32"/><ellipse cx="1" cy="9" rx="12" ry="10" fill="#ffc531" stroke="#c98c00" stroke-width="1.2"/><ellipse cx="1" cy="12" rx="6" ry="6.5" fill="#fff3c4"/>${Array.from({ length: 12 }, (_, i) => `<circle cx="${-1 + 12 * Math.cos(i * Math.PI / 6)}" cy="${-9 + 12 * Math.sin(i * Math.PI / 6)}" r="4.8" fill="#a86b32"/>`).join('')}<circle cx="-1" cy="-9" r="11" fill="#c98c00"/><circle cx="-1" cy="-9" r="8.5" fill="#ffc531"/><circle cx="-4.5" cy="-10.5" r="1.4" fill="${INK}"/><circle cx="2.5" cy="-10.5" r="1.4" fill="${INK}"/><ellipse cx="-1" cy="-5.5" rx="3.6" ry="2.6" fill="#fff3c4"/><path d="M-2.5 -7 h3 l-1.5 2 Z" fill="#7a4a1a"/><path d="M-7 -21 l1 -7 l3 4 l2 -6 l2 6 l3 -4 l1 7 Z" fill="#ffd23f" stroke="#c98c00" stroke-width="1" stroke-linejoin="round"/></g>`,
  });

  /* On the back: behind the body ({ b }) and, for a strap or a collar, a little in front ({ f }). */
  const WING = (c, edge, c2) => `<path d="M46 86 Q22 44 -14 8 Q-10 36 -2 50 Q-14 46 -20 40 Q-14 64 0 76 Q-10 76 -16 72 Q-4 92 12 98 Q4 100 0 100 Q18 114 44 106 Z" fill="${c}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/><path d="M42 88 Q24 58 0 34 Q4 54 10 62 Q2 60 -2 58 Q6 76 18 82 Q12 84 8 84 Q22 98 42 98 Z" fill="${c2}"/>`;
  const BOTH = one => one + `<g transform="translate(120 0) scale(-1 1)">${one}</g>`;
  const BACKS = {
    none: () => ({}),
    backpack: () => ({ b: `<rect x="34" y="74" width="52" height="42" rx="12" fill="#e94b3c" stroke="#b8362a" stroke-width="1.5"/><rect x="40" y="66" width="40" height="14" rx="7" fill="#f6c232"/>`, f: `<path d="M48 76 Q45 92 47 110 M72 76 Q75 92 73 110" stroke="#b8362a" stroke-width="3.6" fill="none" stroke-linecap="round"/>` }),
    // sunny
    flutter: () => ({ b: BOTH(`<ellipse cx="27" cy="84" rx="15" ry="19" fill="#ff9d3c" stroke="#d9741a" stroke-width="1.3" transform="rotate(-24 27 84)"/><ellipse cx="31" cy="110" rx="10.5" ry="12" fill="#ffcf2e" stroke="#e0a800" stroke-width="1.3" transform="rotate(18 31 110)"/><circle cx="23" cy="78" r="4" fill="#fff"/><circle cx="29" cy="92" r="2.4" fill="#fff"/><circle cx="30" cy="112" r="2.6" fill="#fff"/>`) }),
    angel: () => ({ b: BOTH(`<path d="M44 84 Q26 62 16 66 Q10 74 16 80 Q10 82 12 90 Q10 96 16 100 Q16 108 24 108 Q34 110 44 100 Z" fill="#fff" stroke="#d9d2c4" stroke-width="1.4" stroke-linejoin="round"/><path d="M20 80 q8 0 14 6 M18 92 q8 -2 16 4 M24 102 q6 -4 12 0" stroke="#e3dccb" stroke-width="1.2" fill="none"/>`) }),
    // steep: big
    cape: () => ({ b: `<path d="M42 76 Q14 100 4 150 Q22 140 34 150 Q48 140 60 150 Q72 140 86 150 Q98 140 116 150 Q106 100 78 76 Z" fill="#d6332f" stroke="#a81f25" stroke-width="1.5" stroke-linejoin="round"/><path d="M34 100 Q28 124 34 148 M86 100 Q92 124 86 148 M22 112 Q14 130 12 144 M98 112 Q106 130 108 144" stroke="#a81f25" stroke-width="1.6" fill="none"/>`, f: `<path d="M46 75 Q60 86 74 75" stroke="#d6332f" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="60" cy="81" r="3.6" fill="#ffc531" stroke="#c98c00" stroke-width="1"/>` }),
    peacock: () => ({ b: [-75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75].map(a => { const r = 80 + 24 * Math.cos(a * Math.PI / 180); return `<g transform="rotate(${a} 60 108)"><path d="M60 108 V${108 - r}" stroke="#2fa36b" stroke-width="2.6"/><path d="M60 ${108 - r * .55} l-7 -8 M60 ${108 - r * .55} l7 -8 M60 ${108 - r * .7} l-7 -8 M60 ${108 - r * .7} l7 -8" stroke="#2fa36b" stroke-width="1.4"/><ellipse cx="60" cy="${108 - r}" rx="9.5" ry="12.5" fill="#2fa36b" stroke="#1f7a4e" stroke-width="1"/><ellipse cx="60" cy="${109 - r}" rx="6" ry="8" fill="#ffc531"/><ellipse cx="60" cy="${110 - r}" rx="3.6" ry="4.8" fill="#1f4f8f"/><circle cx="60" cy="${111 - r}" r="1.6" fill="#19b5a5"/></g>`; }).join('') }),
    goldwings: () => ({ b: BOTH(WING('#ffc531', '#c98c00', '#fff3a8')) + SP(4, 0, 7, '#ffd23f') + SP(116, -2, 7, '#ffd23f') + SP(-12, 62, 5, '#ffd23f') + SP(132, 60, 5, '#ffd23f') + SP(22, 22, 4, '#fff') + SP(98, 22, 4, '#fff') + SP(10, 118, 4, '#ffd23f') + SP(110, 118, 4, '#ffd23f') }),
    dragonwings: () => ({ b: BOTH(`<path d="M46 88 Q30 40 -16 4 Q-8 30 -6 46 L-22 40 Q-12 60 -4 72 L-20 72 Q-6 90 8 96 L-4 104 Q20 118 44 106 Z" fill="#d6332f" stroke="#7a1418" stroke-width="1.8" stroke-linejoin="round"/><path d="M44 92 Q28 50 -10 12 M44 96 Q22 66 -14 46 M44 100 Q22 86 -10 76 M44 104 Q26 104 4 100" stroke="#7a1418" stroke-width="1.4" fill="none"/><path d="M40 96 Q26 64 2 40 Q4 56 6 62 L-4 60 Q4 74 10 80 L0 82 Q14 94 40 100 Z" fill="#f0541e" opacity=".8"/><path d="M-16 4 l-3 -9 l8 5 Z" fill="#ffc531"/>`) + FLAME(-12, 40, 9, 16) + FLAME(132, 40, 9, 16) + FLAME(-14, 72, 8, 13) + FLAME(134, 72, 8, 13) }),
    // week wins
    mantle: () => ({ b: `<path d="M40 76 Q16 104 10 148 Q60 162 110 148 Q104 104 80 76 Z" fill="#b3202a" stroke="#7a1418" stroke-width="1.5"/><path d="M30 104 Q24 128 28 150 M90 104 Q96 128 92 150" stroke="#7a1418" stroke-width="1.6" fill="none"/><path d="M11 146 Q60 160 109 146" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round"/>${[18, 30, 42, 54, 66, 78, 90, 102].map(x => `<path d="M${x} ${147 + 6 * (1 - Math.pow((x - 60) / 49, 2))} v4" stroke="#1d1d24" stroke-width="2.2" stroke-linecap="round"/>`).join('')}`,
      f: [36, 43, 50, 57, 63, 70, 77, 84].map((x, i) => `<circle cx="${x}" cy="${77 + (i % 2) * 2 + Math.abs(x - 60) / 5}" r="6" fill="#fff"/>`).join('') + [40, 54, 66, 80].map(x => `<path d="M${x} ${79 + Math.abs(x - 60) / 5} v3.5" stroke="#1d1d24" stroke-width="2" stroke-linecap="round"/>`).join('') + `<circle cx="60" cy="84" r="4" fill="#ffc531" stroke="#c98c00" stroke-width="1"/>` }),
  };

  // ---------- 2026-12-18: the Viking helmet moved up the steep route, a climbing helmet takes its place; cooler pieces later on the sunny route ----------
  Object.assign(HATS, {
    helmet: () => `<path d="M33 31 Q33 3 60 3 Q87 3 87 31 Z" fill="#f08a1a" stroke="#b8600a" stroke-width="1.5" stroke-linejoin="round"/><path d="M45 9 Q43 20 43 30 M75 9 Q77 20 77 30" stroke="#b8600a" stroke-width="1.8" fill="none" opacity=".55"/><path d="M40 12 q8 -6 14 -6" stroke="#fff" stroke-width="2.4" fill="none" opacity=".5" stroke-linecap="round"/>`
      + `<rect x="31" y="26" width="58" height="7" rx="3" fill="#2e2c33"/><rect x="52" y="17" width="16" height="13" rx="3.5" fill="#c9c9d4" stroke="#8a8a96" stroke-width="1.2"/><circle cx="60" cy="23.5" r="4.4" fill="#fff6c8" stroke="#ffc531" stroke-width="1.6"/>` + SP(60, 23.5, 3, '#fff'),
    suncrown: () => [-72, -48, -24, 0, 24, 48, 72].map(a => `<path d="M56.5 5 L60 -8 L63.5 5 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1" stroke-linejoin="round" transform="rotate(${a} 60 19)"/>`).join('')
      + `<path d="M46 21 A14 14 0 0 1 74 21 Z" fill="#ffcf2e" stroke="#c98c00" stroke-width="1.4"/><path d="M36 28 Q60 16 84 28 L83.5 21.5 Q60 9.5 36.5 21.5 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.4" stroke-linejoin="round"/>`
      + [42, 51, 60, 69, 78].map(x => `<circle cx="${x}" cy="${19.3 + (x - 60) * (x - 60) / 110}" r="1.7" fill="#fff8e6"/>`).join(''),
  });
  Object.assign(GLASSES, {
    aviator: () => `<path d="M39 39 h18 q1 12 -8 13 q-10 0 -10 -13 Z M63 39 h18 q0 13 -10 13 q-9 -1 -8 -13 Z" fill="#2f8f7a" opacity=".88"/><path d="M39 39 h18 q1 12 -8 13 q-10 0 -10 -13 Z M63 39 h18 q0 13 -10 13 q-9 -1 -8 -13 Z" fill="none" stroke="#c98c00" stroke-width="1.8" stroke-linejoin="round"/>`
      + `<path d="M57 39.5 h6 M57 43 q3 -2 6 0" stroke="#c98c00" stroke-width="1.6" fill="none"/><path d="M42.5 42 l5.5 0 M66.5 42 l5.5 0" stroke="#fff" stroke-width="2" opacity=".6" stroke-linecap="round"/>`,
  });
  Object.assign(HANDS, {
    lantern: () => `<circle cx="104" cy="90" r="17" fill="#ffd23f" opacity=".28"/><path d="M88 106 L104 72" stroke="#8a5a2b" stroke-width="2.6" stroke-linecap="round"/><path d="M104 72 V78" stroke="#5a3418" stroke-width="1.2"/>`
      + `<ellipse cx="104" cy="90" rx="9.500" ry="11" fill="#ff8a3c" stroke="#d9641a" stroke-width="1.2"/><path d="M104 79 V101 M99.500 80.500 Q96 90 99.500 99.500 M108.500 80.500 Q112 90 108.500 99.500" stroke="#d9641a" stroke-width="1" fill="none"/><ellipse cx="104" cy="90" rx="4.500" ry="7" fill="#ffe27a" opacity=".8"/>`
      + `<rect x="100" y="77" width="8" height="3" rx="1" fill="#c98c00"/><rect x="100" y="100" width="8" height="3" rx="1" fill="#c98c00"/><path d="M104 103 v6" stroke="#e2384f" stroke-width="2" stroke-linecap="round"/>`,
  });
  Object.assign(PETS, {
    fox: () => `<g transform="translate(20 140)"><path d="M8 10 Q25 10 19 -7" stroke="#c9601a" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M8 10 Q25 10 19 -7" stroke="#f08a3c" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M19.600 -3.500 L19 -7" stroke="#fff6f0" stroke-width="7" stroke-linecap="round"/>`
      + `<ellipse cx="0" cy="6" rx="10.500" ry="8.500" fill="#f08a3c" stroke="#c9601a" stroke-width="1.2"/><ellipse cx="-1" cy="8.500" rx="5" ry="5.500" fill="#fff6f0"/><path d="M-12 -10 L-11 -24 L-3 -15 Z M8 -10 L7 -24 L-1 -15 Z" fill="#f08a3c" stroke="#c9601a" stroke-width="1.2" stroke-linejoin="round"/><path d="M-10.300 -14 L-9.800 -20 L-6 -15.500 Z M6.300 -14 L5.800 -20 L2 -15.500 Z" fill="${INK}"/>`
      + `<path d="M-12.500 -8 Q-12 -17 -2 -17 Q8 -17 8.500 -8 Q5 -2 -2 2 Q-9 -2 -12.500 -8 Z" fill="#f08a3c" stroke="#c9601a" stroke-width="1.2" stroke-linejoin="round"/><path d="M-12 -7.500 Q-7 -6 -2 -2 Q3 -6 8 -7.500 Q5 -2 -2 2 Q-9 -2 -12 -7.500 Z" fill="#fff6f0"/>`
      + `<circle cx="-2" cy="-.500" r="1.500" fill="${INK}"/><circle cx="-6.500" cy="-9.500" r="1.500" fill="${INK}"/><circle cx="2.500" cy="-9.500" r="1.500" fill="${INK}"/><circle cx="-6" cy="-10" r=".5" fill="#fff"/><circle cx="3" cy="-10" r=".5" fill="#fff"/></g>`,
  });
  Object.assign(BACKS, {
    dragonfly: () => ({ b: BOTH(`<ellipse cx="20" cy="78" rx="25" ry="8.500" fill="#c8f3ea" stroke="#3fb8a0" stroke-width="1.2" transform="rotate(24 20 78)" opacity=".92"/><ellipse cx="23" cy="100" rx="21" ry="7" fill="#d9f6ff" stroke="#5fb4e6" stroke-width="1.2" transform="rotate(-16 23 100)" opacity=".92"/>`
      + `<path d="M42 88 L-1 69 M30 86 L16 70 M20 84 L8 68 M42 94 L4 106 M30 99 L20 104" stroke="#3fb8a0" stroke-width=".8" fill="none" opacity=".7"/><path d="M4 70 q8 -2 14 2" stroke="#fff" stroke-width="2" fill="none" opacity=".8" stroke-linecap="round"/>`) + SP(2, 58, 3) + SP(118, 58, 3) + SP(8, 116, 2.4) + SP(112, 116, 2.4) }),
  });

  /* ---------- the three top sets (owner, 2026-12-18) ----------
     "I want a developer outfit which can be earned in level 999 for normal players. Should be very cool", then "everyone should
     want it. And a code themed suite isnt cool for everyone", "not just a suite but a full outfit", and on three drawn looks:
     "Make C more themed in my mahjong game. I like B and A as well for 600-800 range but a bit tuned down on the A one."
     C = the grandmaster of Oma's Mahjong (level 999): the game's own tiles (cream face, yellow rim, green side), its golden tile,
     its wooden tray as the belt, sunflowers. A = diamond (600-700, the calm one), B = the night sky (720-800).
     Each is a whole set: suit, hat, back, hand, pet, shoes. A suit with `own` has its own front (`art`, drawn for a top that
     ends at 118) and its own trousers (`pants`, `legline`); `arms` lies on the shoulders and cuffs. */
  const STAR = (x, y, r, c = '#ffd23f', e = '#e0a800') => `<path d="${Array.from({ length: 10 }, (_, i) => { const a = Math.PI * (i / 5 - .5), q = i % 2 ? r * .45 : r; return (i ? 'L' : 'M') + (x + q * Math.cos(a)).toFixed(1) + ' ' + (y + q * Math.sin(a)).toFixed(1); }).join(' ')} Z" fill="${c}" stroke="${e}" stroke-width="${Math.max(.6, r / 9).toFixed(1)}" stroke-linejoin="round"/>`;
  // a crystal standing on (x,y), h high and w wide, leaning rot degrees
  const CRY = (x, y, w, h, rot = 0, c1 = '#bfeaff', c2 = '#eaf8ff', e = '#5fb4e6') => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M${-w / 2} 0 V${-h + w * .9} L0 ${-h} L${w / 2} ${-h + w * .9} V0 Z" fill="${c1}" stroke="${e}" stroke-width="1.1" stroke-linejoin="round"/><path d="M${-w / 2} 0 V${-h + w * .9} L0 ${-h} V0 Z" fill="${c2}"/><path d="M${-w / 2} ${-h + w * .9} L0 ${-h + w * 1.5} L${w / 2} ${-h + w * .9} M0 ${-h + w * 1.5} V0" stroke="${e}" stroke-width=".7" fill="none" opacity=".8"/></g>`;
  // a cut gem, its point down at (x, y + 8k)
  const GEM = (x, y, k, c = '#7fd1ff', e = '#2f8fd0') => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-10 -7 L-5 -13 H5 L10 -7 L0 8 Z" fill="${c}" stroke="${e}" stroke-width="${(1.4 / k).toFixed(2)}" stroke-linejoin="round"/><path d="M-10 -7 H10 M-5 -13 L-3 -7 L0 8 L3 -7 L5 -13" stroke="${e}" stroke-width="${(.9 / k).toFixed(2)}" fill="none"/><path d="M-5 -13 L-8.4 -8 h4.6 Z M-3 -7 L0 8 L3 -7 Z" fill="#fff" opacity=".75"/></g>`;
  // what is on an Oma's Mahjong tile, drawn small around (0,0): the pictures of the sunflower tiles
  const FLOWER = (r, c = '#ffcf2e', mid = '#7a4a1a') => PETAL(10, r * .36, r * .62, r * .62, c) + `<circle r="${(r * .42).toFixed(2)}" fill="${mid}"/>`;
  // the faces are the game's own: emoji of the Zonnebloem tiles (tiles.js THEMES.sunflower)
  const TILE_FACES = ['🌻', '', '🐝', '🍀', '🍉', '', '🐞'];   // (the owner chose them on the stills, 2026-12-18: sunflower, bee, ladybird, clover, watermelon; "no rainbow in total")
  // (style: the emoji style of Settings on the page, looks/looks.js; a picture made of the SVG has no page fonts: the phone's own)
  const EMO = `font-family="'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif" style="font-family:var(--emo,'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif)" text-anchor="middle" dominant-baseline="central"`;
  /* An Oma's Mahjong tile as the board draws it (owner, 2026-12-18: "The tiles of the grootmeester should be the real tiles"),
     w wide around (x,y); the height follows the board's tile (57 by 71). The numbers are style.css `body.sunny .tile`:
     corners 14%, the cream face (a 160deg gradient), the yellow rim half a depth away, the green side a whole depth, the
     emoji at 68% of the width. gold = the board's golden tile (`.tile.gold`): a gold face with a gold edge, a glow and ✨.
     The gradients are filled in by figureSVG (#OTF, #OTG), with ids of its own for every picture. */
  const TILE = (x, y, w, _h, face, gold) => { const h = w * 1.245, d = w * .0874, bx = -w / 2, by = -h / 2, n = v => +v.toFixed(2);
    const box = (dx, dy, g = 0) => `x="${n(bx + dx - g)}" y="${n(by + dy - g)}" width="${n(w + 2 * g)}" height="${n(h + 2 * g)}" rx="${n(w * .14 + g)}" ry="${n(h * .14 + g)}"`;
    const pic = `<text y="${n(h * .01)}" font-size="${n(w * .677)}" ${EMO}>${face}</text>`;
    return `<g transform="translate(${x} ${y})">` + (gold
      ? `<rect ${box(0, 0, w * .09)} fill="#ffc800" opacity=".3"/><rect ${box(0, 0, w * .045)} fill="#ffc800" opacity=".35"/><rect ${box(0, 0, -w * .0175)} fill="url(#OTG)" stroke="#e0a800" stroke-width="${n(w * .035)}"/>${pic}<text x="${n(w * .37)}" y="${n(-h * .4)}" font-size="${n(w * .23)}" ${EMO}>✨</text>`
      : `<rect ${box(d * 1.1, d * 1.5)} fill="#3c2800" opacity=".16"/><rect ${box(d, d * 1.2)} fill="#5c9e34"/><rect ${box(d * .5, d * .6)} fill="#efd27a"/><rect ${box(0, 0)} fill="url(#OTF)"/>${pic}`) + `</g>`; };
  const TILE_DEFS = k => `<defs><linearGradient id="otf${k}" x1=".24" y1="-.07" x2=".76" y2="1.07"><stop offset="0" stop-color="#fffef4"/><stop offset=".55" stop-color="#fff6d0"/><stop offset="1" stop-color="#f9e39a"/></linearGradient>`
    + `<linearGradient id="otg${k}" x1=".24" y1="-.07" x2=".76" y2="1.07"><stop offset="0" stop-color="#fff8d0"/><stop offset=".55" stop-color="#ffe680"/><stop offset="1" stop-color="#f2c230"/></linearGradient></defs>`;
  let tilePics = 0;   // (an id of its own per picture: a gradient in a hidden screen's picture would not paint another's tiles)

  Object.assign(OUTFITS, {
    diamond: { nl: 'Diamanten pak', main: '#e3f4ff', dark: '#9fd3f2', trim: '#3c9ad4', own: true, pants: '#c4e4f8', legline: '#ffffff',
      art: `<path d="M42.5 78 L56 85 L52 91 L42.5 97 Z" fill="#c4e8ff"/><path d="M77.5 78 L64 85 L68 91 L77.5 97 Z" fill="#a9dcf8"/>`
        + `<path d="M42.5 97 L52 91 L60 105 L52 118 L42.5 118 Z" fill="#f4fbff"/><path d="M77.5 97 L68 91 L60 105 L68 118 L77.5 118 Z" fill="#cfeaff"/><path d="M60 105 L52 118 L68 118 Z" fill="#b3e0fb"/>`
        + `<path d="M42.5 78 L56 85 M77.5 78 L64 85 M42.5 97 L52 91 M77.5 97 L68 91 M60 105 L52 118 M60 105 L68 118" stroke="#fff" stroke-width="1" opacity=".9"/>`
        + `<path d="M50 76 L60 85 L70 76 L66.5 72.5 L60 78 L53.5 72.5 Z" fill="#fff" stroke="#8ecbf0" stroke-width="1" stroke-linejoin="round"/>` + GEM(60, 95.5, .92) + SP(47, 87, 2.4) + SP(72, 101, 2.2),
      arms: `<path d="M27.6 106.5 h10.8 M84.6 98.5 h10.8" stroke="#7fd1ff" stroke-width="3" stroke-linecap="round"/><path d="M29 106.5 h3 M86 98.5 h3" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>` },
    galaxy: { nl: 'Sterrenpak', main: '#17296a', dark: '#0b1640', trim: '#ffd23f', own: true, pants: '#101d4d', legline: '#ffd23f',
      art: `<ellipse cx="50" cy="104" rx="9" ry="6" fill="#35c0d8" opacity=".3"/><ellipse cx="70" cy="87" rx="7" ry="4.5" fill="#5fd0e8" opacity=".22"/><ellipse cx="66" cy="111" rx="7" ry="4" fill="#35c0d8" opacity=".22"/>`
        + `<path d="M49 75.5 L60 88 L71 75.5" fill="#0b1640" stroke="#ffd23f" stroke-width="2.2" stroke-linejoin="round"/><path d="M63.5 90 A8.5 8.5 0 1 0 63.5 106 A6.5 6.5 0 1 1 63.5 90 Z" fill="#ffe27a" stroke="#e0a800" stroke-width=".8"/>`
        + STAR(67, 95, 2.6) + [[46, 84, 1.7], [73, 81, 1.4], [47, 96, 1.2], [74, 103, 1.8], [52, 112, 1.5], [68, 113, 1.2], [45, 108, 1], [57, 84, 1]].map(([x, y, r]) => SP(x, y, r * 1.5, '#fff')).join('')
        + `<path d="M43 116.5 H77" stroke="#ffd23f" stroke-width="2.4" stroke-dasharray="1.5 3.5" stroke-linecap="round"/>`,
      arms: STAR(40, 78, 7) + STAR(80, 78, 7) + `<path d="M27.6 106.5 h10.8 M84.6 98.5 h10.8" stroke="#ffd23f" stroke-width="2.6" stroke-linecap="round"/>` + SP(31, 92, 2, '#fff') + SP(88, 90, 1.8, '#fff') },
    // the grandmaster: the game's green and gold, the wooden tray with a pair in it as the belt, sunflowers along the hem
    master: { nl: 'Grootmeesterpak', main: '#4f9f38', dark: '#2f6f22', trim: '#ffc531', own: true, pants: '#3a7f2a', legline: '#ffc531',
      art: `<path d="M53.5 74 L60 83 L66.5 74 Z" fill="#fffbe6"/><path d="M68 74.5 L56 92" stroke="#ffc531" stroke-width="4" stroke-linecap="round"/><path d="M52 74.5 L66 97" stroke="#c98c00" stroke-width="5.2" stroke-linecap="round"/><path d="M52 74.5 L66 97" stroke="#ffc531" stroke-width="4" stroke-linecap="round"/>`
        + `<rect x="42.5" y="97" width="35" height="10.5" rx="2" fill="#b9772e" stroke="#8a5420" stroke-width="1"/>` + [44.6, 52.8, 61, 69.2].map(x => `<rect x="${x}" y="98.8" width="6.2" height="7" rx="1.2" fill="#96591f"/>`).join('')
        + TILE(47.5, 102.1, 4.6, 0, TILE_FACES[0]) + TILE(55.7, 102.1, 4.6, 0, TILE_FACES[0])
        + [48, 60, 72].map(x => `<g transform="translate(${x} 113.2)">${FLOWER(3.6)}</g>`).join('') + `<path d="M45 86 q3 -3 6 0 M70 88 q3 -3 6 0" stroke="#8fd06a" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
      arms: [40, 80].map(x => `<ellipse cx="${x}" cy="77.5" rx="9.5" ry="5" fill="#ffc531" stroke="#c98c00" stroke-width="1.2"/><g transform="translate(${x} 77.3)">${FLOWER(3.4, '#fff3a8')}</g>`).join('')
        + `<path d="M27.2 105 h11.6 M84.2 97 h11.6" stroke="#ffc531" stroke-width="5" stroke-linecap="round"/><path d="M28 105 h10 M85 97 h10" stroke="#2f6f22" stroke-width="1.4"/>` },
  });
  Object.assign(HATS, {
    crystalcrown: () => CRY(47, 21, 8, 21, -16) + CRY(73, 21, 8, 21, 16) + CRY(60, 20, 10, 31, 0, '#a9e0ff', '#f2fbff')
      + `<path d="M34 28 Q60 16 86 28 L85.5 21 Q60 9 34.5 21 Z" fill="#dff3ff" stroke="#5fb4e6" stroke-width="1.3" stroke-linejoin="round"/>` + GEM(60, 20, .5) + `<circle cx="45" cy="21.5" r="1.8" fill="#7fd1ff"/><circle cx="75" cy="21.5" r="1.8" fill="#7fd1ff"/>` + SP(60, -16, 4) + SP(84, 4, 2.8),
    starhalo: () => `<ellipse cx="60" cy="10" rx="34" ry="8" fill="none" stroke="#ffd23f" stroke-width="3.2"/><ellipse cx="60" cy="10" rx="34" ry="8" fill="none" stroke="#fff6c8" stroke-width="1"/><circle cx="60" cy="-10" r="15" fill="#ffd23f" opacity=".25"/>` + STAR(60, -10, 12.5) + SP(60, -10, 5, '#fff')
      + STAR(26, 8, 5.5) + STAR(94, 8, 5.5) + STAR(40, -8, 3.8) + STAR(80, -8, 3.8) + SP(18, -8, 3, '#fff') + SP(102, -8, 3, '#fff') + SP(50, -24, 2.4, '#fff') + SP(72, -26, 2.4, '#fff'),
    // three of the game's tiles stand in a gold band
    tilecrown: () => `<path d="M40 20 Q22 10 26 -10 Q34 2 48 9 Z M80 20 Q98 10 94 -10 Q86 2 72 9 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.4" stroke-linejoin="round"/><path d="M38 14 Q30 6 29 -3 M82 14 Q90 6 91 -3" stroke="#fff3a8" stroke-width="1.4" fill="none" stroke-linecap="round"/>`
      + `<g transform="rotate(-17 46 22)">${TILE(46, 7, 13, 17, TILE_FACES[2])}</g><g transform="rotate(17 74 22)">${TILE(73, 7, 13, 17, TILE_FACES[6])}</g>` + TILE(59.2, 1, 17, 23, TILE_FACES[0])
      + `<path d="M34 28 Q60 15 86 28 L85.5 20 Q60 7 34.5 20 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.5" stroke-linejoin="round"/>` + [40, 47, 54, 66, 73, 80].map(x => `<circle cx="${x}" cy="${(20.5 + (x - 60) * (x - 60) / 125).toFixed(1)}" r="1.7" fill="#fffbe6"/>`).join('') + `<circle cx="60" cy="18.5" r="2.6" fill="#4fae3a" stroke="#fff3a8" stroke-width=".7"/>`
      + [[35, -1], [85, 1]].map(([x, d]) => `<path d="M${x} 25 q${d * 2} 10 ${d} 22" stroke="#4fae3a" stroke-width="1.8" fill="none"/><circle cx="${x + d}" cy="47.5" r="2.4" fill="#ffc531" stroke="#c98c00" stroke-width=".7"/><path d="M${x + d - 2} 49.5 l-1 9 M${x + d} 50 v9.5 M${x + d + 2} 49.5 l1 9" stroke="#ffc531" stroke-width="1.7" stroke-linecap="round"/>`).join(''),
  });
  Object.assign(HANDS, {
    bigdiamond: () => `<circle cx="92" cy="86" r="13" fill="#bfeaff" opacity=".35"/>` + GEM(92, 90, 1.1) + SP(81, 76, 3.2),
    starstaff: () => `<path d="M91 118 V34" stroke="#c98c00" stroke-width="4.2" stroke-linecap="round"/><path d="M91 118 V34" stroke="#ffd23f" stroke-width="2.6" stroke-linecap="round"/><path d="M86 44 Q91 50 96 44" stroke="#ffd23f" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
      + `<circle cx="91" cy="22" r="19" fill="#ffd23f" opacity=".22"/>` + STAR(91, 22, 15) + SP(91, 22, 6.5, '#fff') + SP(73, 8, 3.2, '#fff') + SP(110, 10, 3, '#fff') + SP(108, 38, 2.4, '#ffd23f') + SP(74, 36, 2.4, '#ffd23f'),
    // the game's golden tile, held up and shining
    goldtile: () => `<circle cx="93" cy="88" r="21" fill="#ffd23f" opacity=".25"/>` + [0, 40, 80, 120, 160, 200, 240, 280, 320].map(a => `<path d="M93 88 l0 -27" stroke="#ffd23f" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="0 20 7 20" transform="rotate(${a} 93 88)"/>`).join('')
      + `<g transform="rotate(9 93 90)">${TILE(92, 88, 21, 28, TILE_FACES[0], true)}</g>` + SP(78, 72, 3.4, '#fff') + SP(109, 80, 3, '#fff'),
  });
  Object.assign(PETS, {
    icewolf: () => `<g transform="translate(20 138)"><path d="M9 11 Q24 12 19 -5" stroke="#9cc3df" stroke-width="8.5" fill="none" stroke-linecap="round"/><path d="M9 11 Q24 12 19 -5" stroke="#f7fbff" stroke-width="6.3" fill="none" stroke-linecap="round"/><path d="M19.5 -2 L19 -5" stroke="#7fd1ff" stroke-width="6.3" stroke-linecap="round"/>`
      + `<path d="M-9 14 Q-12 0 -6 -5 H5 Q11 0 9 14 Z" fill="#f7fbff" stroke="#9cc3df" stroke-width="1.2" stroke-linejoin="round"/><path d="M-5 14 v-7 M4 14 v-7" stroke="#9cc3df" stroke-width="1.2" stroke-linecap="round"/><path d="M-4 -1 l2 4 l2 -3 l2 3 l2 -4" stroke="#bfdff2" stroke-width="1.2" fill="none" stroke-linejoin="round"/>`
      + `<path d="M-10 -12 L-10.5 -26 L-2.5 -17 Z M7 -12 L7.5 -26 L-.5 -17 Z" fill="#f7fbff" stroke="#9cc3df" stroke-width="1.2" stroke-linejoin="round"/><path d="M-8.5 -15 L-8.8 -21.5 L-5 -17 Z M5.5 -15 L5.8 -21.5 L2 -17 Z" fill="#9fd9ff"/>`
      + `<path d="M-11 -11 Q-11 -19 -1.5 -19 Q8 -19 8 -11 Q8 -6 3 -3 L-1.5 0 L-6 -3 Q-11 -6 -11 -11 Z" fill="#f7fbff" stroke="#9cc3df" stroke-width="1.2" stroke-linejoin="round"/><path d="M-4.5 -6.5 L-1.5 -1.5 L1.5 -6.5 Z" fill="#e3f1fb"/><ellipse cx="-1.5" cy="-3" rx="1.8" ry="1.3" fill="${INK}"/>`
      + `<path d="M-8 -12.5 l4 1.8 M5 -12.5 l-4 1.8" stroke="${INK}" stroke-width="1.1" stroke-linecap="round"/><circle cx="-5.5" cy="-10" r="1.7" fill="#2f9be0"/><circle cx="2.5" cy="-10" r="1.7" fill="#2f9be0"/><circle cx="-5.5" cy="-10" r=".7" fill="${INK}"/><circle cx="2.5" cy="-10" r=".7" fill="${INK}"/></g>`,
    planet: () => `<ellipse cx="20" cy="151" rx="9" ry="2.2" fill="rgba(60,40,10,.14)"/><g transform="translate(20 126)"><circle r="16" fill="#35c0d8" opacity=".16"/><g transform="rotate(-18)"><ellipse rx="19" ry="5.5" fill="none" stroke="#e0a800" stroke-width="3.4"/><ellipse rx="19" ry="5.5" fill="none" stroke="#ffe27a" stroke-width="2"/></g>`
      + `<circle r="10.5" fill="#2fa8d8" stroke="#1b6fa8" stroke-width="1.2"/><path d="M-9.5 -4 Q0 -7.5 9.5 -4 M-10.3 1 Q0 -2.5 10.3 1 M-8.5 6 Q0 3 8.5 6" stroke="#8fe0f5" stroke-width="1.8" fill="none" opacity=".85"/><circle cx="-4" cy="-5" r="2.2" fill="#fff" opacity=".5"/>`
      + `<g transform="rotate(-18)"><path d="M-19 0 A19 5.5 0 0 0 19 0" fill="none" stroke="#e0a800" stroke-width="3.4"/><path d="M-19 0 A19 5.5 0 0 0 19 0" fill="none" stroke="#ffe27a" stroke-width="2"/></g><circle cx="15" cy="-14" r="3" fill="#fff3c4" stroke="#e0a800" stroke-width=".8"/></g>` + STAR(4, 108, 2.6) + SP(35, 112, 2.2, '#fff') + SP(6, 142, 2, '#ffd23f'),
    // a golden turtle that carries a little pile of the game's tiles: two side by side, one resting on both
    turtle: () => `<g transform="translate(22 140)"><path d="M12 8 l6 3 l-5 2 Z" fill="#8fcf6a" stroke="#4f9a3a" stroke-width="1" stroke-linejoin="round"/><ellipse cx="-8" cy="12.5" rx="4.4" ry="3" fill="#8fcf6a" stroke="#4f9a3a" stroke-width="1"/><ellipse cx="8" cy="12.5" rx="4.4" ry="3" fill="#8fcf6a" stroke="#4f9a3a" stroke-width="1"/>`
      + `<circle cx="-16.5" cy="3" r="6" fill="#8fcf6a" stroke="#4f9a3a" stroke-width="1.1"/><circle cx="-18.5" cy="1.5" r="1.3" fill="${INK}"/><path d="M-20 5 q2 1.8 4 .500" stroke="${INK}" stroke-width="1" fill="none" stroke-linecap="round"/><ellipse cx="-14" cy="5.5" rx="1.8" ry="1.2" fill="#ff9fb2" opacity=".6"/>`
      + `<path d="M-13 9 Q-13 -7 0 -7 Q13 -7 13 9 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.3" stroke-linejoin="round"/><path d="M-5 -6 L-7 1 L-3 8 M5 -6 L7 1 L3 8 M-7 1 H7 M-12 2 L-7 1 M12 2 L7 1" stroke="#c98c00" stroke-width="1" fill="none"/><path d="M-9 -2 q3 -3 6 -3.5" stroke="#fff3a8" stroke-width="1.4" fill="none" stroke-linecap="round"/><rect x="-14.5" y="8" width="29" height="3.6" rx="1.8" fill="#5c9e34"/>`
      + TILE(-5, -12.5, 9, 11, TILE_FACES[2]) + TILE(5, -12.5, 9, 11, TILE_FACES[6]) + TILE(0, -24.5, 9, 11, TILE_FACES[0]) + `</g>`,
  });
  Object.assign(SHOES, {
    crystal: () => `<path d="M45 128 h12 v20 h-16 q0 -6 4 -6 Z M63 128 h12 v14 q4 0 4 6 h-16 Z" fill="#e3f4ff" stroke="#5fb4e6" stroke-width="1.2" stroke-linejoin="round"/><path d="M45 132 h12 M63 132 h12" stroke="#7fd1ff" stroke-width="3"/>` + SP(46, 144, 2.4) + SP(74, 144, 2.4),
    star: () => `<path d="M45 128 h12 v20 h-16 q0 -6 4 -6 Z M63 128 h12 v14 q4 0 4 6 h-16 Z" fill="#17296a" stroke="#0b1640" stroke-width="1.2" stroke-linejoin="round"/><path d="M45 131 h12 M63 131 h12" stroke="#ffd23f" stroke-width="2.6"/><path d="M41 148 h16 M63 148 h16" stroke="#ffd23f" stroke-width="2"/>`
      + STAR(51, 139.5, 3.4) + STAR(69, 139.5, 3.4) + SP(36, 143, 2.4, '#ffd23f') + SP(34, 135, 1.6, '#fff') + SP(84, 143, 2.4, '#ffd23f') + SP(86, 135, 1.6, '#fff'),
    goldslip: () => `<path d="M57 148 V140 h-6 q-6 0 -8 3 q-2 3 -5 1 q-2 -2 -1 -5 q-5 3 -2 8 q2 3 6 1 Z M63 148 V140 h6 q6 0 8 3 q2 3 5 1 q2 -2 1 -5 q5 3 2 8 q-2 3 -6 1 Z" fill="#ffc531" stroke="#c98c00" stroke-width="1.2" stroke-linejoin="round"/>`
      + `<g transform="translate(51 143.5)">${FLOWER(3, '#fff3a8')}</g><g transform="translate(69 143.5)">${FLOWER(3, '#fff3a8')}</g><path d="M40 148.5 h17 M63 148.5 h17" stroke="#5c9e34" stroke-width="2" stroke-linecap="round"/>`,
  });
  Object.assign(BACKS, {
    crystalwings: () => ({ b: BOTH(CRY(40, 100, 9, 30, -108, '#a9dcf8') + CRY(41, 96, 11, 46, -84, '#bfeaff') + CRY(42, 92, 12, 56, -60, '#cdeeff') + CRY(44, 88, 10, 44, -36, '#bfeaff')) + SP(-6, 56, 3.5) + SP(126, 56, 3.5) }),
    moon: () => { const [x1, y1, r1, x2, y2, r2] = [60, 72, 72, 88, 56, 66], d = Math.hypot(x2 - x1, y2 - y1), q = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(r1 * r1 - q * q), ux = (x2 - x1) / d, uy = (y2 - y1) / d;
      const P = [[x1 + q * ux - h * uy, y1 + q * uy + h * ux], [x1 + q * ux + h * uy, y1 + q * uy - h * ux]].map(p => p.map(v => v.toFixed(1)).join(' '));   // where the two circles of the crescent meet
      return { b: `<circle cx="52" cy="76" r="80" fill="#ffe27a" opacity=".14"/><path d="M${P[0]} A${r1} ${r1} 0 1 1 ${P[1]} A${r2} ${r2} 0 1 0 ${P[0]} Z" fill="#ffe9a0" stroke="#e0a800" stroke-width="1.6" stroke-linejoin="round"/>`
        + [[2, 86, 6], [14, 112, 4], [30, 130, 5], [-2, 60, 3.5], [8, 40, 4.5], [52, 139, 3.5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f3cf6a" opacity=".85"/>`).join('')
        + STAR(118, 20, 7) + STAR(134, 74, 5) + STAR(112, 122, 5.5) + STAR(128, 44, 3.5) + SP(104, 0, 3.5, '#fff') + SP(140, 56, 3, '#fff') + SP(124, 100, 3, '#fff') + SP(100, 138, 2.6, '#fff') }; },
    // a fan of the game's tiles
    tilefan: () => ({ b: `<circle cx="60" cy="70" r="74" fill="#ffd23f" opacity=".14"/>` + [-70, -45, -20, 20, 45, 70].map((a, i) => `<g transform="rotate(${a} 60 112)">${TILE(60, 22, 26, 34, TILE_FACES[[3, 2, 0, 0, 6, 4][i]])}</g>`).join('')
      + SP(-22, 60, 4.5, '#ffd23f') + SP(142, 60, 4.5, '#ffd23f') + SP(24, 4, 3.5, '#fff') + SP(96, 4, 3.5, '#fff') }),
  });

  function figureSVG(o = {}, crop = '') {
    const B = BASES[o.base] || BASES.oma;
    const f = OUTFITS[o.outfit] || OUTFITS.tulip;
    const sk = SKINS[o.skin] || SKINS.s1;
    const hairC = o.hair && o.hair[0] === '#' ? o.hair : HAIRS[o.hair] || HAIRS[B.hairC];
    const glasses = o.glasses || B.glasses || 'none';
    /* The box always fits everything worn (owner, 2026-12-17: "a lot of avatars dont fit"): a big piece widens it (EXT).
       crop: 'head' the small ranking ring: always the same close-up of the face, so a big hat is cut by the ring; for the wardrobe's cards:
       'hat' the head with any hat, 'pet' the pet alone, 'feet' the legs and shoes alone. */
    const headOnly = crop === 'head' || crop === 'hat';
    const back = (BACKS[o.back] || BACKS.none)();
    let inner, box;
    if (crop === 'pet') { inner = (PETS[o.pet] || PETS.none)(); box = [-10, 84, 62, 164]; }
    else if (crop === 'feet') { inner = body(B, f, sk, o.shoes, true); box = [30, 108, 90, 166]; }
    else {
      inner = (headOnly ? '' : (back.b || '') + body(B, f, sk, o.shoes) + (back.f || ''))
        + head(B, sk, o.face || 'smile', hairC)
        + (GLASSES[glasses] || GLASSES.none)()
        + (HATS[o.hat] || HATS.none)()
        + (headOnly ? '' : (HANDS[o.hand] || HANDS.none)());
      if (B.kid && !headOnly) inner = `<g transform="translate(60 153) scale(.86) translate(-60 -153)">${inner}</g>`;   // a child is smaller
      if (!headOnly) inner += (PETS[o.pet] || PETS.none)();
      box = crop === 'hat' ? [-8, -52, 128, 76] : headOnly ? [16, -14, 104, 74] : [0, -14, 120, 160];
      for (const k of headOnly ? [] : ['hat.' + o.hat, 'hand.' + o.hand, 'pet.' + o.pet, 'back.' + o.back, 'shoes.' + o.shoes]) {
        const e = EXT[k];
        if (e) box = [Math.min(box[0], e[0]), Math.min(box[1], e[1]), Math.max(box[2], e[2]), Math.max(box[3], e[3])];
      }
    }
    if (inner.includes('url(#OT')) { const k = ++tilePics; inner = TILE_DEFS(k) + inner.replace(/url\(#OTF\)/g, `url(#otf${k})`).replace(/url\(#OTG\)/g, `url(#otg${k})`); }   // Oma's Mahjong tiles in it (TILE)
    return `<svg viewBox="${box[0]} ${box[1]} ${box[2] - box[0]} ${box[3] - box[1]}" xmlns="http://www.w3.org/2000/svg" role="img">${inner}</svg>`;
  }
  // how far a big piece reaches beyond the plain figure's box (0 -14 120 160): [left, top, right, bottom]. A test checks them.
  const EXT = {
    'hat.viking': [0, -20, 120, 160], 'hat.alpine': [0, -32, 120, 160], 'hat.mohawk': [0, -44, 120, 160], 'hat.feathers': [-8, -52, 128, 160], 'hat.flamecrown': [0, -48, 120, 160],
    'hand.guitar': [0, -14, 139, 160], 'pet.hedgehog': [-3, -14, 120, 160], 'pet.butterfly': [-4, -14, 120, 160], 'pet.eagle': [-3, -14, 120, 160], 'pet.dragon': [-6, -14, 120, 160],
    'shoes.rocket': [0, -14, 120, 166], 'back.dragonfly': [-6, -14, 126, 160], 'hand.lantern': [0, -14, 123, 160], 'hand.boombox': [0, -14, 124, 160],
    'hat.crystalcrown': [0, -22, 120, 160], 'hat.starhalo': [0, -30, 120, 160], 'back.crystalwings': [-11, -14, 131, 160], 'back.moon': [-30, -14, 145, 160], 'back.tilefan': [-46, -14, 167, 160],
    'back.peacock': [-40, -14, 160, 160], 'back.goldwings': [-22, -14, 142, 160], 'back.dragonwings': [-24, -14, 144, 160],
  };
  // ---- the code in scores/<pid>/fig: '1' + one base-36 position per slot ----
  const KEYS = {
    base: ['oma', 'opa', 'girl', 'boy', 'w20', 'm20', 'w30', 'm30', 'w40', 'm40', 'w50', 'm50', 'wlong', 'mcurl', 'wcurl', 'mbald'],
    skin: ['s1', 's2', 's3', 's4', 's5'],
    hair: ['', 'brown', 'dark', 'blonde', 'red', 'grey', 'white', 'black', 'chestnut', 'pink', 'blue'],   // '' = the base's own colour
    outfit: ['tulip', 'sky', 'sun', 'delft', 'sage', 'velvet', 'leather', 'gold', 'pimp', 'stripes', 'dots', 'xmas', 'overall', 'bloem', 'bee', 'disco', 'flame', 'rainbow', 'sunsuit', 'diamond', 'galaxy', 'master'],
    hat: ['none', 'curlers', 'straw', 'crown', 'beanie', 'chef', 'party', 'flowers', 'headphones', 'cap', 'beret', 'cowboy', 'santa', 'bow', 'antennae', 'sunpin', 'alpine', 'viking', 'mohawk', 'feathers', 'flamecrown', 'helmet', 'suncrown', 'crystalcrown', 'starhalo', 'tilecrown'],
    glasses: ['', 'none', 'round', 'square', 'sun', 'star', 'heart', 'cateye', 'monocle', 'daisy', 'ski', 'flame', 'diamond', 'aviator'],   // '' = the base's own (oma round, opa square)
    hand: ['none', 'coffee', 'trophy', 'knit', 'flower', 'cookie', 'phone', 'mic', 'tea', 'paper', 'tulips', 'cake', 'balloon', 'can', 'icecream', 'basket', 'flag', 'guitar', 'torch', 'lantern', 'bigdiamond', 'starstaff', 'goldtile', 'boombox', 'welcome'],
    pet: ['none', 'cat', 'dog', 'chick', 'rabbit', 'hedgehog', 'ladybug', 'bee', 'butterfly', 'snail', 'lamb', 'goat', 'eagle', 'leopard', 'dragon', 'lion', 'fox', 'icewolf', 'planet', 'turtle'],
    shoes: ['normal', 'sneakers', 'slippers', 'boots', 'clogs', 'gold', 'pumps', 'hiking', 'sandals', 'flowerboots', 'platform', 'rocket', 'crystal', 'star', 'goldslip'],
    back: ['none', 'backpack', 'flutter', 'angel', 'cape', 'peacock', 'goldwings', 'dragonwings', 'mantle', 'dragonfly', 'crystalwings', 'moon', 'tilefan'],   // added 2026-12-17: an older code has no 11th character
  };
  const SLOTS = Object.keys(KEYS);
  function encodeFig(o) {
    if (!o) return '';
    return '1' + SLOTS.map(k => Math.max(0, KEYS[k].indexOf(o[k] || KEYS[k][0])).toString(36)).join('');
  }
  function decodeFig(code) {
    const c = String(code || '');
    if (c[0] !== '1' || c.length < 2) return null;   // a code from before a slot was added: the new slots get their first choice
    const o = {};
    SLOTS.forEach((k, i) => { o[k] = KEYS[k][parseInt(c[i + 1] || '0', 36)] || KEYS[k][0]; });
    return o;
  }

  const api = { figureSVG, headSVG: o => figureSVG(o, 'head'), encodeFig, decodeFig, FIG_KEYS: KEYS, FIG_SLOTS: SLOTS, BASES, SKINS, HAIRS, OUTFITS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Figure = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
