/* Omajong — the dressable figure ("poppetje"), drawn as SVG layers (owner approved the art and the reward ladder, 2026-12-16).
   figureSVG(o) -> an <svg> string. o = { base (BASES), skin (SKINS), hair (HAIRS), outfit, hat, glasses, hand, pet, shoes, face }
   encodeFig(o) / decodeFig(code): the short code in scores/<pid>/fig (max 24 characters). The KEYS lists only ever grow at
   the end: a code is a list of positions in them, so changing their order changes everyone's figure.
   viewBox 0 0 120 160; the head sits in the top 80, so headSVG() crops it for the small ranking circle. */
'use strict';
(function (root) {
  const SKINS = {   // a separate choice, never part of the base (owner, 2026-12-15)
    s1: ['#fde0c8', '#efc3a0'], s2: ['#f3caa5', '#e0ab82'], s3: ['#d9a575', '#c18a5a'], s4: ['#a8714b', '#8a5a39'], s5: ['#6e4429', '#55321c'],
  };
  const HAIRS = { brown: '#8a5a2b', dark: '#3a2416', blonde: '#e3b94e', red: '#c8562b', grey: '#b9b4bd', white: '#e6e4ee' };
  const OUTFITS = {
    sun: { nl: 'Zonnig geel', main: '#f6c232', dark: '#d99a17', trim: '#fff3c4' },
    tulip: { nl: 'Tulpenroze', main: '#e9618d', dark: '#c4436d', trim: '#ffd6e4' },
    delft: { nl: 'Delfts blauw', main: '#2f6fbf', dark: '#1f4f8f', trim: '#dcebff' },
    sage: { nl: 'Saliegroen', main: '#6fa77a', dark: '#4f8059', trim: '#e3f2e6' },
    velvet: { nl: 'Bordeaux', main: '#8a2c4d', dark: '#661c36', trim: '#f6d273' },
    sky: { nl: 'Hemelsblauw', main: '#58b4e8', dark: '#3a8fc4', trim: '#e6f6ff' },
    leather: { nl: 'Leren jack', main: '#2e2c33', dark: '#17161b', trim: '#c9c9d4' },
    gold: { nl: 'Gouden pak', main: '#f2c335', dark: '#c9900e', trim: '#fff6c8', shine: true },
    pimp: { nl: 'Pimpjas', main: '#d9a24a', dark: '#5a3418', trim: '#fff6f0', coat: true },   // a long spotted fur coat over the outfit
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
  };
  const INK = '#3b2a14';
  /* The bases: age and woman/man. Skin and hair colour are separate choices.
     top: what is worn on the body; legs: trousers | skirt | shorts | dress; hair: the cut; lines: age lines in the face */
  const BASES = {
    girl: { nl: 'Meisje', en: 'Girl', kid: true, top: 'tee', legs: 'skirt', hair: 'pigtails', hairC: 'brown' },
    boy: { nl: 'Jongen', en: 'Boy', kid: true, top: 'tee', legs: 'shorts', hair: 'kidshort', hairC: 'brown' },
    w20: { nl: 'Vrouw 20+', en: 'Woman 20+', top: 'hoodie', legs: 'jeans', hair: 'ponytail', hairC: 'blonde' },
    m20: { nl: 'Man 20+', en: 'Man 20+', top: 'hoodie', legs: 'jeans', hair: 'quiff', hairC: 'dark' },
    w30: { nl: 'Vrouw 30+', en: 'Woman 30+', top: 'blouse', legs: 'skirt', hair: 'bob', hairC: 'red' },
    m30: { nl: 'Man 30+', en: 'Man 30+', top: 'tee', legs: 'jeans', hair: 'short', hairC: 'brown', beard: true },
    w40: { nl: 'Vrouw 40+', en: 'Woman 40+', top: 'cardigan', legs: 'chinos', hair: 'wavy', hairC: 'brown' },
    m40: { nl: 'Man 40+', en: 'Man 40+', top: 'polo', legs: 'chinos', hair: 'receding', hairC: 'dark' },
    w50: { nl: 'Vrouw 50+', en: 'Woman 50+', top: 'dress', legs: 'dress', hair: 'pixie', hairC: 'grey', lines: 1 },
    m50: { nl: 'Man 50+', en: 'Man 50+', top: 'vest', legs: 'grey', hair: 'temples', hairC: 'grey', lines: 1 },
    oma: { nl: 'Oma', en: 'Grandma', top: 'oma', legs: 'dress', hair: 'bun', hairC: 'white', lines: 2, glasses: 'round' },
    opa: { nl: 'Opa', en: 'Grandpa', top: 'shirt', legs: 'grey', hair: 'opa', hairC: 'white', lines: 2, glasses: 'square', tash: true },
  };

  function body(B, f, sk, shoes) {
    let s = `<ellipse cx="60" cy="153" rx="30" ry="5" fill="rgba(60,40,10,.16)"/>`;
    const pants = { jeans: '#3f6fa8', chinos: '#c9a46a', grey: '#5d5f6b', shorts: '#3f6fa8' }[B.legs];
    // legs and shoes
    if (B.legs === 'jeans' || B.legs === 'chinos' || B.legs === 'grey') s += `<path d="M45 116 h13 v29 h-13 Z M62 116 h13 v29 h-13 Z" fill="${pants}"/>`;
    else s += `<rect x="47" y="118" width="9" height="28" rx="4" fill="${sk[1]}"/><rect x="64" y="118" width="9" height="28" rx="4" fill="${sk[1]}"/>`;
    s += (SHOES[shoes] || SHOES.normal)(B);
    // the garment
    const T = B.top;
    if (T === 'oma' || T === 'dress') {
      s += `<path d="M42 76 Q60 68 78 76 L90 128 Q60 136 30 128 Z" fill="${f.main}"/><path d="M30 128 Q60 136 90 128 L88 120 Q60 128 32 120 Z" fill="${f.dark}"/>`;
      if (T === 'oma') s += `<path d="M52 74 L60 84 L68 74" fill="${f.trim}"/>` + [92, 101, 110].map(y => `<circle cx="60" cy="${y}" r="1.8" fill="${f.trim}"/>`).join('');
      else s += `<rect x="39" y="100" width="42" height="6" rx="3" fill="${f.dark}"/><path d="M54 74 Q60 80 66 74" stroke="${f.trim}" stroke-width="2.5" fill="none"/>`;
    } else {
      if (B.legs === 'skirt') s += `<path d="M42 104 L78 104 L86 126 Q60 131 34 126 Z" fill="${B.kid ? '#3f6fa8' : f.dark}"/>`;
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
    if (f.coat) s += `<path d="M40 78 Q36 110 34 134 L52 134 L56 84 Z M80 78 Q84 110 86 134 L68 134 L64 84 Z" fill="${f.main}"/>`
      + [[42, 96], [38, 118], [46, 126], [78, 96], [82, 116], [74, 126], [44, 108], [80, 106]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="2" fill="${f.dark}"/>`).join('')
      + [38, 44, 50, 56, 64, 70, 76, 82].map((x, i) => `<circle cx="${x}" cy="${76 + (i % 2) * 2 + Math.abs(x - 60) / 6}" r="5" fill="#fff6f0"/>`).join('')
      + `<path d="M34 134 h18 M68 134 h18" stroke="#fff6f0" stroke-width="5" stroke-linecap="round"/>`;
    if (f.shine) s += `<path d="M47 82 l6 -4 M49 92 l9 -6 M48 102 l7 -5" stroke="#fff" stroke-width="2.4" opacity=".55" stroke-linecap="round"/>`;
    // arms
    s += `<path d="M44 80 Q32 92 33 110" stroke="${f.main}" stroke-width="11" stroke-linecap="round" fill="none"/><circle cx="33" cy="113" r="6" fill="${sk[0]}"/>`;
    s += `<path d="M76 80 Q90 88 90 102" stroke="${f.main}" stroke-width="11" stroke-linecap="round" fill="none"/><circle cx="90" cy="105" r="6" fill="${sk[0]}"/>`;
    return s;
  }

  // hair behind the head, and in front of it
  function hairBack(B, c) {
    if (B.hair === 'bun') return `<circle cx="60" cy="18" r="11" fill="${c}"/><circle cx="56" cy="15" r="3" fill="rgba(255,255,255,.35)"/>`;
    if (B.hair === 'pigtails') return `<circle cx="35" cy="30" r="8" fill="${c}"/><circle cx="85" cy="30" r="8" fill="${c}"/>`;
    if (B.hair === 'ponytail') return `<path d="M80 30 Q98 36 92 64 Q86 52 82 44 Z" fill="${c}"/>`;
    if (B.hair === 'bob') return `<path d="M32 44 Q30 64 40 66 L80 66 Q90 64 88 44 Z" fill="${c}"/>`;
    if (B.hair === 'wavy') return `<path d="M31 42 Q26 64 34 74 Q40 70 38 60 L82 60 Q80 70 86 74 Q94 64 89 42 Z" fill="${c}"/>`;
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

  function figureSVG(o = {}, crop = '') {
    const B = BASES[o.base] || BASES.oma;
    const f = OUTFITS[o.outfit] || OUTFITS.tulip;
    const sk = SKINS[o.skin] || SKINS.s1;
    const hairC = o.hair && o.hair[0] === '#' ? o.hair : HAIRS[o.hair] || HAIRS[B.hairC];
    const glasses = o.glasses || B.glasses || 'none';
    const vb = crop === 'head' ? '16 -14 88 88' : '0 -14 120 174';
    let inner = (crop === 'head' ? '' : body(B, f, sk, o.shoes))
      + head(B, sk, o.face || 'smile', hairC)
      + (GLASSES[glasses] || GLASSES.none)()
      + (HATS[o.hat] || HATS.none)()
      + (crop === 'head' ? '' : (HANDS[o.hand] || HANDS.none)());
    if (B.kid && crop !== 'head') inner = `<g transform="translate(60 153) scale(.86) translate(-60 -153)">${inner}</g>`;   // a child is smaller
    if (crop !== 'head') inner += (PETS[o.pet] || PETS.none)();
    return `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" role="img">${inner}</svg>`;
  }
  // ---- the code in scores/<pid>/fig: '1' + one base-36 position per slot ----
  const KEYS = {
    base: ['oma', 'opa', 'girl', 'boy', 'w20', 'm20', 'w30', 'm30', 'w40', 'm40', 'w50', 'm50'],
    skin: ['s1', 's2', 's3', 's4', 's5'],
    hair: ['', 'brown', 'dark', 'blonde', 'red', 'grey', 'white'],   // '' = the base's own colour
    outfit: ['tulip', 'sky', 'sun', 'delft', 'sage', 'velvet', 'leather', 'gold', 'pimp'],
    hat: ['none', 'curlers', 'straw', 'crown', 'beanie', 'chef', 'party', 'flowers', 'headphones'],
    glasses: ['', 'none', 'round', 'square', 'sun', 'star', 'heart'],   // '' = the base's own (oma round, opa square)
    hand: ['none', 'coffee', 'trophy', 'knit', 'flower', 'cookie', 'phone', 'mic', 'tea'],
    pet: ['none', 'cat', 'dog', 'chick'],
    shoes: ['normal', 'sneakers', 'slippers', 'boots', 'clogs', 'gold'],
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
