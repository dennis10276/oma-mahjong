/* Smullen, our own drawn tile set of Dutch treats (Dennis 2026-12-06: "make your own SVG tiles"; Winterpret and Veluwe
   are Microsoft's Fluent Emoji now, loaded on demand by SetLoader below, because these drawings looked flat next to emoji). Drawn pictures look the same on every
   phone; emoji themes do not (each phone draws emoji its own way). 36 faces per set, 60 x 80 like the classic tiles,
   no background of their own: the tile finish shows through. Every face is a different shape AND colour, so a pair
   is easy to find at a glance, also for someone who does not see colour well.
   Tiles.addSet registers a set as a theme (tiles.js); shop items: catalog.js (tiles_winter, tiles_veluwe, tiles_treats). */
const TileSets = (() => {
  const K = '#3b2b22';                                  // eyes and the few dark details
  const W = '#ffffff';
  /* Emoji style (Dennis 2026-12-06: "look like emoticons more neat", no black outline): every filled shape gets a soft
     light-to-dark shading of its own colour; only very light shapes keep a thin edge in a deeper tint of their colour,
     so white still shows on an ivory tile. Lines (fill none) keep their own colour. */
  const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (h, k) => '#' + hex2(h).map(v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0')).join('');
  const toward = (h, t, k) => { const a = hex2(h), b = hex2(t); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  const lum = h => { const [r, g, b] = hex2(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  function emojify(inner) {
    const grads = new Map(), shine = [];
    const num = (a, k) => { const m = a.match(new RegExp(` ${k}="(-?[\\d.]+)"`)); return m ? +m[1] : null; };
    const out = inner.replace(/<(circle|ellipse|rect|path|polygon)\b([^>]*?)\/>/g, (m, tag, a) => {
      const fm = a.match(/ fill="(#[0-9a-fA-F]{6})"/), stroked = / stroke="/.test(a);
      if (fm) {
        const h = fm[1].toLowerCase(), id = 'e' + h.slice(1);
        grads.set(id, h);
        a = a.replace(fm[0], ` fill="url(#${id})"`);
        // a glossy spot on round and boxy shapes, like the light on a 3D emoji (not on shapes that are turned)
        const tf = / transform="/.test(a) ? (a.match(/ transform="[^"]*"/) || [''])[0] : '';
        if (tag === 'circle') { const cx = num(a, 'cx'), cy = num(a, 'cy'), r = num(a, 'r'); if (r >= 5) shine.push(`<ellipse cx="${f(cx - r * 0.34)}" cy="${f(cy - r * 0.4)}" rx="${f(r * 0.34)}" ry="${f(r * 0.2)}" fill="#fff" fill-opacity="0.45" stroke="none" transform="rotate(-35 ${f(cx - r * 0.34)} ${f(cy - r * 0.4)})"/>`); }
        if (tag === 'ellipse') { const cx = num(a, 'cx'), cy = num(a, 'cy'), rx = num(a, 'rx'), ry = num(a, 'ry'); if (Math.min(rx, ry) >= 4.5) shine.push(`<ellipse cx="${f(cx - rx * 0.35)}" cy="${f(cy - ry * 0.42)}" rx="${f(rx * 0.3)}" ry="${f(ry * 0.2)}" fill="#fff" fill-opacity="0.42" stroke="none"${tf}/>`); }
        if (tag === 'rect') { const x = num(a, 'x'), y = num(a, 'y'), w = num(a, 'width'), hh = num(a, 'height'); if (w >= 9 && hh >= 9) shine.push(`<rect x="${f(x + w * 0.12)}" y="${f(y + hh * 0.1)}" width="${f(w * 0.28)}" height="${f(Math.min(4, hh * 0.14))}" rx="${f(Math.min(2, hh * 0.07))}" fill="#fff" fill-opacity="0.38" stroke="none"${tf}/>`); }
        return `<${tag}${a}/>` + (shine.length ? shine.pop() : '');
      } else if (/ fill="none"/.test(a) && !stroked) a += ` stroke="${K}"` + (/ stroke-width="/.test(a) ? '' : ' stroke-width="2"');
      return `<${tag}${a}/>`;
    });
    // round shading: a light spot top-left, the colour itself, a deeper tone underneath (the volume of a 3D emoji)
    // highlights turn warm, shadows lean toward purple; white and pale shapes shade to blue-grey so they still stand out
    const defs = [...grads].map(([id, h]) => {
      const lt = lum(h) > 0.82, top = toward(h, '#fff8e6', lt ? 0.7 : 0.38), bot = lt ? toward(h, '#9aa3c4', 0.5) : toward(mix(h, -0.2), '#5b2a86', 0.22);
      return `<radialGradient id="${id}" cx="0.36" cy="0.3" r="0.9" fx="0.3" fy="0.22"><stop offset="0" stop-color="${top}"/><stop offset="0.45" stop-color="${h}"/><stop offset="1" stop-color="${bot}"/></radialGradient>`;
    }).join('');
    // a soft shadow under the whole picture lifts it off the tile
    const shadow = '<filter id="es" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation="1.3"/><feOffset dy="1.8" result="b"/><feComponentTransfer><feFuncA type="linear" slope="0.18"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
    return `<defs>${defs}${shadow}</defs><g filter="url(#es)">${out}</g>`;
  }
  const svg = inner => `<svg viewBox="0 0 60 80" xmlns="http://www.w3.org/2000/svg"><g stroke-linejoin="round" stroke-linecap="round" transform="translate(30 42) scale(1.1) translate(-30 -42)">${emojify(inner)}</g></svg>`;
  const f = n => +n.toFixed(2);
  const C = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${more}/>`;
  const E = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${more}/>`;
  const R = (x, y, w, h, fill, rx = 0, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${more}/>`;
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
  // a line: its own stroke is the line (a "no outline" asked for here is ignored, it would be a second stroke)
  const L = (d, color, w, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"${more.replace(' stroke="none"', '')}/>`;
  const NS = ' stroke="none"';
  const pts = a => a.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
  function star(cx, cy, R1, r1, fill, n = 5, rot = -90) {
    const a = [];
    for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r1 : R1, t = (rot + i * 180 / n) * Math.PI / 180; a.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
    return `<polygon points="${pts(a)}" fill="${fill}"/>`;
  }
  // a spiky holly leaf from (x0,y0) to (x1,y1)
  function holly(x0, y0, x1, y1, w, fill) {
    const L0 = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0), n = 6, top = [], bot = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, out = Math.sin(Math.PI * t) * w * (i % 2 ? 1.25 : 0.7);
      top.push([t * L0, -out]); bot.unshift([t * L0, out]);
    }
    const tr = ([x, y]) => [x0 + x * Math.cos(ang) - y * Math.sin(ang), y0 + x * Math.sin(ang) + y * Math.cos(ang)];
    const a = [...top, ...bot.slice(1, -1)].map(tr);
    return `<polygon points="${pts(a)}" fill="${fill}"/>` + L(`M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)}`, '#1d6b35', 1.2);
  }
  // a crescent moon: the part of circle A outside circle B
  function crescent(ax, ay, ar, bx, by, br, fill) {
    const d = Math.hypot(bx - ax, by - ay), a = (ar * ar - br * br + d * d) / (2 * d), h = Math.sqrt(ar * ar - a * a);
    const mx = ax + a * (bx - ax) / d, my = ay + a * (by - ay) / d;
    const p1 = [mx + h * (by - ay) / d, my - h * (bx - ax) / d], p2 = [mx - h * (by - ay) / d, my + h * (bx - ax) / d];
    return P(`M${f(p1[0])} ${f(p1[1])} A${ar} ${ar} 0 1 0 ${f(p2[0])} ${f(p2[1])} A${br} ${br} 0 0 1 ${f(p1[0])} ${f(p1[1])} Z`, fill);
  }
  const rays = (cx, cy, r0, r1, n, color, w) => Array.from({ length: n }, (_, i) => { const t = i * 2 * Math.PI / n; return L(`M${f(cx + r0 * Math.cos(t))} ${f(cy + r0 * Math.sin(t))} L${f(cx + r1 * Math.cos(t))} ${f(cy + r1 * Math.sin(t))}`, color, w); }).join('');
  const eye = (x, y, r = 1.6) => C(x, y, r, K, NS);

  // ---------------------------------------------------------------- Smullen (Dutch treats; nothing that is in Hollands)
  const chords = (cx, cy, r, step, rot, color, w) => { let o = ''; for (let d = -r + step; d < r; d += step) { const h = Math.sqrt(r * r - d * d); o += `M${f(cx - h)} ${f(cy + d)} H${f(cx + h)} `; } return `<path d="${o}" fill="none" stroke="${color}" stroke-width="${w}" transform="rotate(${rot} ${cx} ${cy})"/>`; };
  const dots = (list, fill, r) => list.map(([x, y]) => C(x, y, r, fill, NS)).join('');
  const sprinkles = (list, colors) => list.map(([x, y, a], i) => R(x - 2, y - 0.8, 4, 1.6, colors[i % colors.length], 0.8, ` stroke="none" transform="rotate(${a} ${x} ${y})"`)).join('');
  const SPR = [[20, 34, 20], [27, 30, -30], [35, 33, 60], [41, 38, -10], [22, 42, 75], [30, 40, 15], [38, 45, -50], [18, 50, -20], [26, 49, 40], [34, 52, 85], [42, 54, 10], [21, 58, 55], [29, 57, -35], [37, 60, 25], [24, 64, -70], [33, 65, 5], [40, 66, 45], [28, 35, 80], [36, 39, -75], [44, 47, 30]];
  const treats = [
    // 1 stroopwafel
    C(30, 42, 19, '#c9822e') + C(30, 42, 16.5, '#e8ad55', NS) + chords(30, 42, 16.5, 4.6, 45, '#c98a3c', 1.4) + chords(30, 42, 16.5, 4.6, -45, '#c98a3c', 1.4) + E(24, 34, 5, 2.4, '#f6d08e', ' stroke="none" transform="rotate(-35 24 34)"'),
    // 2 tompouce
    R(10, 50, 40, 14, '#efd29a', 3) + R(11, 38, 38, 13, '#ffd84a', 1, NS) + R(10, 33, 40, 7, '#efd29a', 3) + R(9, 25, 42, 10, '#ff7fb3', 5) + R(14, 27, 12, 2.4, '#ffc2dc', 1.2, NS),
    // 3 poffertjes
    E(30, 58, 23, 9, '#e9eef3') + E(20, 50, 9.5, 6, '#e3a04a') + E(40, 50, 9.5, 6, '#e3a04a') + E(30, 41, 9.5, 6, '#e3a04a') +
      E(20, 49, 5, 3, '#f3c27a', NS) + E(40, 49, 5, 3, '#f3c27a', NS) + R(26.5, 35, 7, 4.5, '#fff1a0', 1.5) + dots([[16, 47], [24, 52], [36, 47], [44, 52], [27, 42], [34, 44], [31, 38], [22, 46]], W, 1),
    // 4 drop (licorice)
    P('M30 16 L42 32 L30 48 L18 32 Z', '#2a2a2e') + P('M30 20 L36 28 L30 26 Z', '#6b6b74', NS) + C(19, 57, 9.5, '#2f2f34') + C(19, 57, 6, 'none', ' stroke="#4c4c55" stroke-width="1.4"') + C(42, 59, 7.5, '#36363c') + C(40, 56.5, 2, '#77777f', NS),
    // 5 hagelslag on bread
    P('M13 28 C11 17 49 17 47 28 V66 H13 Z', '#d79a4a') + P('M16.5 29 C15 21 45 21 43.5 29 V63 H16.5 Z', '#f8e6c0', NS) + sprinkles(SPR, ['#4a2614', '#5d3219', '#3a1d0e']),
    // 6 beschuit met muisjes
    C(30, 44, 20, '#dca95a') + C(30, 44, 16.5, '#f6e2b4', NS) +
      sprinkles(Array.from({ length: 64 }, (_, i) => { const r = 14.5 * Math.sqrt((i + 0.5) / 64), a = i * 2.39996; return [f(30 + r * Math.cos(a)), f(44 + r * Math.sin(a)), (i * 47) % 180]; }), ['#ff7fb3', '#ffffff', '#ff9fc6', '#ffffff']),
    // 7 bitterbal with mustard
    L('M28 20 V32', '#d8b98a', 2.6) + C(28, 44, 14, '#c0742a') + dots([[22, 40], [31, 37], [35, 46], [24, 49], [29, 52], [20, 45], [34, 52]], '#93531a', 1.4) + E(23, 38, 4, 2.4, '#e4a25a', ' stroke="none" transform="rotate(-30 23 38)"') +
      E(45, 63, 10, 4.5, '#f2f5f8') + E(45, 61.5, 6, 3, '#f2c21b'),
    // 8 kroket
    `<g transform="rotate(-25 30 44)">${R(9, 34, 42, 19, '#c4702a', 9.5) + dots([[16, 40], [23, 44], [31, 39], [38, 45], [45, 40], [20, 48], [34, 49], [42, 48]], '#9a5218', 1.3) + R(14, 37, 20, 3, '#e3a35e', 1.5, NS)}</g>`,
    // 9 haring with onions and a flag
    P('M30 22 C40 30 42 48 34 64 C32 68 28 68 26 64 C18 48 20 30 30 22 Z', '#a9bfcf') + P('M30 24 C36 32 37 46 32 60 L30 62 Z', '#7f98ad', NS) +
      P('M30 22 L22 12 L30 16 L38 12 Z', '#8aa3b8') + E(26.5, 58, 2, 2.6, K, NS) + dots([[24, 68], [29, 70], [35, 68], [20, 66], [40, 66]], '#f4f1ea', 1.8) +
      L('M44 18 V40', '#a0703f', 1.6) + R(44, 18, 10, 2.6, '#e23b3b', 0, NS) + R(44, 20.6, 10, 2.6, '#ffffff', 0, NS) + R(44, 23.2, 10, 2.6, '#2f5fb3', 0, NS),
    // 10 appeltaart (a tall slice with cream)
    P('M8 66 H52 V34 L8 52 Z', '#c97f32') + P('M11.5 62 H48.5 V39 L11.5 54 Z', '#f4cf6a', NS) +
      dots([[17, 57], [24, 58], [31, 55], [38, 57], [44, 52], [41, 45], [33, 50], [22, 52]], '#e2a83e', 2) + L('M8 52 L52 34', '#a8621f', 4) +
      L('M15 49 L19 53 M24 45.5 L28 49.5 M33 42 L37 46 M42 38.5 L46 42.5', '#e3a456', 2.2) + C(42, 28, 8, W) + C(35, 31, 5.5, W) + C(46, 21, 4.5, W),
    // 11 speculaas (windmill)
    P('M24 70 L27 38 H33 L36 70 Z', '#c98a4b') + `<g transform="rotate(20 30 36)">${R(27.5, 10, 5, 52, '#c98a4b', 2) + R(4, 33.5, 52, 5, '#c98a4b', 2)}</g>` + C(30, 36, 4.5, '#b37637') +
      L('M28 50 H32 M28 58 H32', '#a2672c', 1.6) + R(28.5, 63, 3, 7, '#a2672c', 1, NS),
    // 12 pepernoten (a bag spilling)
    P('M15 32 H45 L48 66 H12 Z', '#d93b3b') + P('M15 32 L19 26 H41 L45 32 Z', '#b52a2a') + R(12, 44, 36, 6, '#ffffff', 0, NS) + star(30, 57, 4, 1.8, '#ffd23f') +
      dots([[24, 24], [31, 21], [37, 24], [28, 18]], '#a8642a', 3.4) + dots([[16, 70], [23, 71], [43, 70], [50, 69]], '#a8642a', 2.8),
    // 13 chocolate letter M (in foil)
    P('M12 64 V20 H21 L30 38 L39 20 H48 V64 H40 V36 L33 50 H27 L20 36 V64 Z', '#6b3a1e') + P('M14 22 H20 L22 26 H14 Z M40 22 H46 V26 H38 Z', '#9a5e36', NS) +
      R(10, 56, 40, 10, '#e23b3b', 2) + R(10, 56, 40, 3, '#ffd23f', 0, NS),
    // 14 zuurstok (striped candy stick)
    L('M17 68 L43 16', '#ffffff', 10) + L('M17 68 L43 16', '#ff5fa2', 10, ' stroke-dasharray="5 5" stroke-linecap="butt"') + L('M17 68 L43 16', '#ffd23f', 3, ' stroke-dasharray="2.5 7.5" stroke-linecap="butt"'),
    // 15 spekje (pink and white twist)
    `<g transform="rotate(-18 30 44)">${R(20, 18, 20, 52, '#ffffff', 10) + [22, 32, 42, 52].map(y => `<polygon points="20.5,${y + 8} 39.5,${y} 39.5,${y + 6} 20.5,${y + 14}" fill="#ff8fc0" stroke="none"/>`).join('')}</g>`,
    // 16 Haagse hopje (coffee candy in its wrapper)
    P('M18 34 L6 28 L8 42 L6 54 L18 48 Z', '#f1e6d2') + P('M42 34 L54 28 L52 42 L54 54 L42 48 Z', '#f1e6d2') + R(16, 30, 28, 22, '#f6eedf', 4) + R(20, 33, 20, 16, '#8a4f22', 3) + R(22, 35, 8, 3, '#b97a45', 1.5, NS),
    // 17 ontbijtkoek
    R(8, 36, 32, 26, '#7e4019', 6) + R(26, 38, 24, 28, '#a85d28', 3) + dots([[31, 46], [38, 50], [44, 45], [33, 57], [42, 60], [36, 63]], '#8a4a1c', 1.3) + R(29, 40, 18, 2.6, '#c27a42', 1.2, NS),
    // 18 slagroomtaart
    E(30, 64, 24, 5, '#e9eef3') + R(8, 40, 44, 23, '#fff8ef', 5) + R(8, 49, 44, 3, '#ffb3c7', 0, NS) + E(30, 40, 22, 6, '#ffffff') +
      [[14, 37], [22, 34], [30, 33], [38, 34], [46, 37]].map(([x, y]) => C(x, y, 3.6, '#ffffff') + P(`M${x - 3} ${y - 3} C${x - 4} ${y - 9} ${x + 4} ${y - 9} ${x + 3} ${y - 3} Z`, '#e8303b', NS)).join(''),
    // 19 Chocomel bottle
    P('M25 14 H35 V24 C42 28 43 34 43 40 V66 C43 69 41 70 38 70 H22 C19 70 17 69 17 66 V40 C17 34 18 28 25 24 Z', '#6b3a1e') + R(24, 11, 12, 5, '#ffd23f', 1.5) +
      R(17, 42, 26, 15, '#ffd23f', 0) + L('M21 49.5 H39', '#6b3a1e', 2.4) + R(20, 28, 3, 30, '#9a5e36', 1.5, NS),
    // 20 ranja (orange squash with a straw)
    L('M34 50 L42 12', '#ff5fa2', 3) + P('M16 26 H44 L40 68 H20 Z', '#eaf6fc') + P('M17.3 36 H42.7 L40 68 H20 Z', '#ff9a1f', ' stroke="none"') + E(30, 36, 12.7, 2.2, '#ffb54d', NS) +
      C(16, 26, 7, '#ffa21f') + C(16, 26, 4.6, '#ffd27a', NS) + L('M16 21.5 V30.5 M11.5 26 H20.5', '#ffa21f', 1, NS),
    // 21 erwtensoep (snert, the spoon stands up in it)
    L('M38 46 L44 12', '#9aa5b1', 4) + E(44.6, 10, 4, 5.5, '#b8c1ca', ' transform="rotate(10 44.6 10)"') +
      P('M8 44 H52 C52 60 42 68 30 68 C18 68 8 60 8 44 Z', '#ffffff') + L('M10 52 H50', '#2f6fd8', 2.4) + E(30, 44, 22, 6.5, '#7f9e2f') +
      dots([[20, 44], [28, 42], [37, 45]], '#d0503a', 3) + dots([[20, 44], [28, 42], [37, 45]], '#e98a72', 1.4),
    // 22 rookworst
    L('M15 24 C9 48 16 66 30 66 C44 66 51 48 45 24', '#8a3320', 12) + L('M15 24 C9 48 16 66 30 66 C44 66 51 48 45 24', '#b9472c', 8.5) + L('M17 30 C14 46 19 58 28 61', '#dc7a5c', 2.4) +
      C(15, 23, 3, '#c9a27a') + C(45, 23, 3, '#c9a27a'),
    // 23 Wilhelmina pepermunt
    C(30, 44, 19, '#ffffff') + C(30, 44, 14.5, 'none', ' stroke="#d9e2ea" stroke-width="1.6"') + P('M22 48 L20 36 L25.5 41 L30 33 L34.5 41 L40 36 L38 48 Z', '#e6edf3', ' stroke="#c7d3de" stroke-width="1.2"') + R(22, 49, 16, 3, '#e6edf3', 1, ' stroke="#c7d3de" stroke-width="1.2"'),
    // 24 suikerspin (candy floss)
    L('M30 70 V44', '#e9d7b8', 3.4) + [[30, 26, 12], [19, 32, 9], [41, 32, 9], [24, 40, 9], [36, 40, 9], [30, 18, 8]].map(([x, y, r]) => C(x, y, r, '#ff9fcf', NS)).join('') + C(26, 22, 4, '#ffd0e6', NS) + C(38, 28, 3, '#ffd0e6', NS),
    // 25 krentenbol
    E(30, 47, 21, 17, '#eab46a') + E(23, 39, 7, 4, '#f6d49a', ' stroke="none" transform="rotate(-20 23 39)"') + [[21, 48], [30, 43], [38, 50], [27, 56], [36, 59], [42, 42], [17, 54], [31, 51]].map(([x, y]) => E(x, y, 2.2, 1.6, '#5a2a3a', NS)).join(''),
    // 26 tosti
    P('M10 64 L30 22 L50 64 Z', '#d58f3a') + P('M14 61 L30 28 L46 61 Z', '#f0bd62', NS) + L('M20 54 L36 38 M26 60 L42 44 M16 46 L26 36', '#a4612a', 1.8) +
      P('M14 61 C18 66 21 61 24 66 C27 70 29 62 33 66 C36 69 38 62 41 66 C44 68 45 63 46 61 Z', '#ffd23f'),
    // 27 moorkop
    E(30, 58, 20, 9, '#e3b46e') + E(30, 50, 21, 7, '#ffffff') + P('M10 48 C10 30 50 30 50 48 C40 52 20 52 10 48 Z', '#4a2614') + E(22, 38, 5, 2.4, '#7a4a30', ' stroke="none" transform="rotate(-25 22 38)"') + C(30, 30, 5, '#ffffff'),
    // 28 ijsje (two scoops in a cone)
    P('M18 40 L30 72 L42 40 Z', '#e2a95a') + L('M21 46 L37 62 M26 42 L40 54 M39 46 L23 62 M34 42 L20 54', '#b97a35', 1.4) + C(24, 34, 9.5, '#ff8fbd') + C(36, 34, 9.5, '#fff3d6') + C(30, 24, 9, '#ff8fbd') + C(27, 21, 2.6, '#ffc2dc', NS),
    // 29 pindakaas (jar)
    R(16, 30, 28, 38, '#c98a3e', 7) + R(14, 21, 32, 11, '#e23b3b', 3) + R(19, 40, 22, 17, '#ffffff', 2) + P('M27 45 C24 44 23 49 26 50 C27 51 27 52 26 53 C24 56 29 57 31 55 C33 53 33 51 34 50 C37 48 35 44 32 45 C30 46 29 46 27 45 Z', '#c98a3e', NS) + R(18, 33, 4, 30, '#dda55a', 2, NS),
    // 30 karnemelk (carton)
    P('M14 30 L22 18 H36 L44 30 Z', '#e8eef5') + R(14, 30, 30, 38, '#ffffff') + P('M44 30 L50 26 V64 L44 68 Z', '#d8e1ea') + R(14, 46, 30, 10, '#2f6fd8', 0) + L('M22 18 V12 H30', '#c7d3de', 2) + P('M29 33 C33 37 33 41 29 42 C25 41 25 37 29 33 Z', '#5aa0e8', NS),
    // 31 snoepketting (candy necklace)
    Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2; return C(f(30 + 16 * Math.cos(a)), f(44 + 20 * Math.sin(a)), 4.2, ['#ff8fbd', '#ffe066', '#8fd3ff', '#a8e6a1', '#d1a8ff', '#ffb37a'][i % 6]); }).join(''),
    // 32 kauwgomballenautomaat
    R(18, 46, 24, 22, '#e23b3b', 3) + R(15, 64, 30, 6, '#b52a2a', 2) + C(30, 32, 15, '#e8f5fb') + R(24, 14, 12, 5, '#e23b3b', 2) +
      [[24, 36, '#ffd23f'], [32, 38, '#3aa35b'], [37, 31, '#2f86d6'], [27, 28, '#e23b3b'], [33, 24, '#8e5bd6'], [22, 30, '#ff8fbd'], [30, 43, '#f59e1b'], [38, 40, '#e23b3b']].map(([x, y, c]) => C(x, y, 3.6, c, NS)).join('') +
      C(30, 55, 4.5, '#c9cdd3') + R(28.5, 53, 3, 4, '#7a828c', 0.8, NS),
    // 33 lolly
    L('M30 70 V44', '#f1e6d2', 3.4) + C(30, 30, 16, '#ff5fa2') + L('M30 30 m0 0 a3 3 0 1 1 3 3 a7 7 0 1 1 -7 -7 a11 11 0 1 1 11 11 a14.5 14.5 0 0 1 -14 -6', '#ffffff', 3.2),
    // 34 eitje (soft-boiled egg in an egg cup)
    P('M18 46 C18 58 42 58 42 46 Z', '#e23b3b') + R(25, 56, 10, 6, '#c22a2a', 0) + E(30, 64, 11, 4, '#e23b3b') + P('M20 46 C19 30 24 20 30 20 C36 20 41 30 40 46 Z', '#fbf3e4') +
      E(30, 26, 8.5, 3, '#ffffff', ' stroke="#e6dccb" stroke-width="1"') + E(30, 26, 4.6, 1.8, '#ffb51f', NS),
    // 35 mergpijpje (marzipan log with chocolate ends)
    `<g transform="rotate(-22 30 44)">${R(8, 35, 44, 18, '#9fd06a', 9) + E(10.5, 44, 4.5, 9, '#4a2614') + E(49.5, 44, 4.5, 9, '#4a2614') + R(14, 38, 30, 3, '#c6e99c', 1.5, NS)}</g>`,
    // 36 Raket (rocket ice lolly)
    L('M30 62 V72', '#d8b98a', 3.6) + P('M21 46 H39 V62 H21 Z', '#3aa35b') + P('M21 32 H39 V46 H21 Z', '#ffd23f') + P('M21 32 C21 20 26 13 30 10 C34 13 39 20 39 32 Z', '#e8303b') +
      P('M21 50 L13 62 H21 Z M39 50 L47 62 H39 Z', '#2e8a49'),
  ].map(svg);

  return { treats };
})();
if (typeof Tiles !== 'undefined' && Tiles.addSet) Tiles.addSet('tiles_treats', TileSets.treats);

/* The 3D emoji sets (Winterpret, Veluwe, Zee & Strand, Op Reis, Sport & Spel, Muziek & Feest, Hobby & Thuis) are 4 MB of
   pictures: too much for the update, which installed apps keep in localStorage (about 5 MB). Each set is its own file
   (tilesets-files.js says which), fetched the first time it is needed and kept in IndexedDB, so it also works offline
   after that. Until a set is here its tiles show as classic; when it arrives the board and the shop are drawn again.
   Wanted: the equipped set (at start and when equipped), and the shop's 3 preview faces per set (when the shop opens). */
const SetLoader = (() => {
  const SITE = 'https://dennis10276.github.io/oma-mahjong/play/';
  const F = typeof EMOJI_SET_FILES !== 'undefined' ? EMOJI_SET_FILES : { previews: '', sets: {} };
  const busy = {};
  let previews = null;
  const isLazy = id => !!F.sets[id];
  const ready = id => !isLazy(id) || !!(typeof Tiles !== 'undefined' && Tiles.THEMES[id]);
  // IndexedDB: one store, the file name is the key (a new build has a new name, so an old copy is never used)
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    try { const r = indexedDB.open('omamj-sets', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); }
  }));
  const dbGet = async name => { const d = await db(); return new Promise(res => { const q = d.transaction('files').objectStore('files').get(name); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); };
  const dbPut = async (name, v) => { const d = await db(); return new Promise(res => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').put(v, name); t.oncomplete = t.onerror = () => res(); }); };
  // the web game asks its own site; the app (file://) asks the website
  const urls = name => /^https?:/.test(location.protocol) ? [name, SITE + name] : [SITE + name];
  async function get(name) {
    let v = null;
    try { v = await dbGet(name); } catch (e) { }
    if (v) return v;
    for (const u of urls(name)) {
      try { const r = await fetch(u, { cache: 'force-cache' }); if (r.ok) { v = await r.json(); break; } } catch (e) { }
    }
    if (v) try { await dbPut(name, v); } catch (e) { }
    return v;
  }
  const changed = what => { try { document.dispatchEvent(new CustomEvent('tilesets', { detail: what })); } catch (e) { } };
  function load(id) {
    if (ready(id)) return Promise.resolve(true);
    if (!busy[id]) busy[id] = get(F.sets[id].file).then(v => {
      const faces = v && v.faces;
      if (!Array.isArray(faces) || faces.length !== 36) { delete busy[id]; return false; }
      Tiles.addSet(id, faces); changed(id); return true;
    });
    return busy[id];
  }
  function loadPreviews() {
    if (previews || !F.previews) return Promise.resolve(!!previews);
    if (!busy.pv) busy.pv = get(F.previews).then(v => { if (v && typeof v === 'object') { previews = v; changed('previews'); return true; } delete busy.pv; return false; });
    return busy.pv;
  }
  // a shop card face: the real set when here, else its preview face, else nothing yet (null)
  const preview = (id, k) => ready(id) ? Tiles.faceHTML(id, k) : previews && previews[id] && previews[id][k] || null;
  const pvKinds = id => isLazy(id) ? F.sets[id].pv : null;
  return { load, loadPreviews, ready, isLazy, preview, pvKinds };
})();

if (typeof module !== 'undefined') module.exports = TileSets;
