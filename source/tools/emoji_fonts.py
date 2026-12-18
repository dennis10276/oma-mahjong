#!/usr/bin/env python3
"""Build the emoji fonts behind the "Emoji" choice in Settings (owner, 18 Dec 2026: "I want an option in the app to
switch between ios emotions and android", then "I want different Android phones to be able to switch to other brand
emojis"). One font per set whose licence lets an app carry it:

  www/fonts/emoji-android.ttf  Google's Noto emoji (Android's own; Apache 2.0 / OFL, github.com/googlefonts/noto-emoji)
  www/fonts/emoji-3d.ttf       Microsoft Fluent 3D (MIT, github.com/microsoft/fluentui-emoji), round and shaded
  www/fonts/emoji-ms.ttf       Microsoft Fluent flat (MIT; Windows 11 and Teams)
  www/fonts/emoji-tw.ttf       Twemoji (Twitter/X, Discord; pictures CC BY 4.0, jdecked/twemoji: credit required)
  www/fonts/emoji-om.ttf       OpenMoji (CC BY-SA 4.0, openmoji.org: credit required, the font stays CC BY-SA)

NOT allowed, so never added: Apple (licensed only on Apple's devices), Samsung, WhatsApp, Facebook/Meta, LG, HTC and the
like (their own, no licence for other apps), JoyPixels (paid licence). The credits line is `emoCredit` in lang.js.

Only the emoji the game itself uses go in (scanned from www/ and lang.js), so each font stays small. The pictures sit in
an `sbix` table (PNG per glyph, the format of Apple's own emoji font): Safari, Chrome and Android's WebView all draw it,
also on a canvas. A browser that cannot draws the phone's own emoji instead (the font lists fall back). Each set also
gets a preview strip `fonts/emoji-<id>.png` for the picker (so the picker downloads no font).

  pip install fonttools pillow uharfbuzz imagequant resvg-py    (and Google's emoji font: apt install fonts-noto-color-emoji)
  python3 source/tools/emoji_fonts.py            # downloads the pictures into build/emoji-src/, writes every font

Run it again after adding a new emoji to the game; the test t_emoji_style.js fails while one is missing.
"""
import io, json, os, re, sys, tarfile, urllib.request

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import newTable
from fontTools.ttLib.tables import sbixGlyph, sbixStrike
import imagequant
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW = os.path.join(ROOT, 'www')
CACHE = os.path.join(ROOT, 'build', 'emoji-src')
PX = 136                     # picture size: a tile's emoji is ~50 CSS px, sharp up to ~2.7x phones
PPEM = 109                   # Google's own font draws 136 px pictures at 109 per em: same size on the tiles, same place
NPM = {   # the picture packages on npm, by code point
    '3d': 'https://registry.npmjs.org/@lobehub/fluent-emoji-3d/-/fluent-emoji-3d-1.1.0.tgz',
    'ms': 'https://registry.npmjs.org/@lobehub/fluent-emoji-flat/-/fluent-emoji-flat-1.1.0.tgz',
    'tw': 'https://registry.npmjs.org/@twemoji/svg/-/svg-15.0.0.tgz',
    'om': 'https://registry.npmjs.org/openmoji/-/openmoji-17.0.0.tgz',
}
PREVIEW = '🌻🐝🐞🍓🧁'   # the picker's strip of each set
NOTO_TTF = '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'   # Ubuntu/Debian: apt install fonts-noto-color-emoji

# emoji written without U+FE0F that still show as emoji by default (Emoji_Presentation=Yes) in the BMP
BMP_EMOJI = set('⌚⌛⏩⏪⏫⏬⏰⏳◽◾☔☕♈♉♊♋♌♍♎♏♐♑♒♓♿⚓⚡⚪⚫⚽⚾⛄⛅⛎⛔⛪⛲⛳⛵⛺⛽✅✊✋✨❌❎❓❔❕❗➕➖➗➰➿⬛⬜⭐⭕')
EMOJI_RE = re.compile(
    r'(?:[\U0001F1E6-\U0001F1FF]{2}'                                    # flags
    r'|[\U0001F000-\U0001FAFF\u2190-\u2BFF\u2300-\u23FF][\uFE0F\U0001F3FB-\U0001F3FF]?'
    r'(?:\u200D[\U0001F000-\U0001FAFF\u2600-\u27BF][\uFE0F]?)*)')


def game_emoji():
    """Every emoji the game can show (scripts, style, page), as strings without U+FE0F."""
    found = set()
    for d, _, fs in os.walk(WWW):
        for f in fs:
            if f.endswith(('.js', '.css', '.html')) and f != 'sw.js':
                for m in EMOJI_RE.findall(open(os.path.join(d, f), encoding='utf-8').read()):
                    base = m.replace('\uFE0F', '')
                    first = ord(base[0])
                    if first >= 0x1F000 or '\uFE0F' in m or base in BMP_EMOJI or '\u200D' in base:
                        found.add(base)
    return sorted(found)


def fetch(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        try:
            data = urllib.request.urlopen(url, timeout=60).read()
        except Exception:
            return None
        open(path, 'wb').write(data)
    return path


def code(seq, sep='-'):
    return sep.join('%x' % ord(c) for c in seq)


def npm_pictures(kind):
    """Pictures from an npm package: webp (Fluent 3D) or svg (drawn with resvg), found by code points (with or without
    U+FE0F in the name: the packages differ)."""
    def get(seqs):
        import resvg_py
        tgz = fetch(NPM[kind], os.path.join(CACHE, kind + '.tgz'))
        names = {}
        with tarfile.open(tgz) as t:
            for m in t.getmembers():
                n = os.path.basename(m.name).lower()
                if kind == 'om' and '/color/svg/' not in m.name:
                    continue
                stem, ext = os.path.splitext(n)
                if ext in ('.webp', '.svg'):
                    names.setdefault(stem.replace('-fe0f', ''), m)
            out = {}
            for s in seqs:
                m = names.get(code(s))
                if not m:
                    continue
                data = t.extractfile(m).read()
                if m.name.endswith('.svg'):
                    data = bytes(resvg_py.svg_to_bytes(svg_string=data.decode('utf-8'), width=PX * 2, height=PX * 2))
                out[s] = Image.open(io.BytesIO(data))
        return out
    return get


def noto_pictures(seqs):
    """The Android pictures straight out of Google's own emoji font (its PNGs, 136 x 128)."""
    import uharfbuzz as hb
    from fontTools.ttLib import TTFont
    data = open(NOTO_TTF, 'rb').read()
    font = hb.Font(hb.Face(data))
    tt = TTFont(NOTO_TTF)
    order, strike = tt.getGlyphOrder(), tt['CBDT'].strikeData[0]
    out = {}
    for s in seqs:
        buf = hb.Buffer(); buf.add_str(s); buf.guess_segment_properties()
        hb.shape(font, buf, {})
        gids = [i.codepoint for i in buf.glyph_infos if i.codepoint]
        if len(gids) != 1:
            continue
        g = strike.get(order[gids[0]])
        if g is None:
            continue
        g.decompile()
        im = Image.open(io.BytesIO(g.imageData)).convert('RGBA')
        w, h = im.size; side = max(w, h)
        sq = Image.new('RGBA', (side, side)); sq.paste(im, ((side - w) // 2, (side - h) // 2))
        out[s] = sq
    return out


def content_size(im):
    """How much of its square a picture fills: the larger side of what is drawn, as a share of the side."""
    a = im.convert('RGBA').getchannel('A').point(lambda v: 255 if v > 24 else 0)
    box = a.getbbox()
    return max(box[2] - box[0], box[3] - box[1]) / max(im.size) if box else 1


def square(im):
    im = im.convert('RGBA'); w, h = im.size; side = max(w, h)
    sq = Image.new('RGBA', (side, side)); sq.paste(im, ((side - w) // 2, (side - h) // 2)); return sq


def same_size(pictures, target):
    """Scale a whole set so its pictures fill their square as much as Google's do (Twemoji fills it to the edge,
    OpenMoji leaves a wide margin); every picture of a set by the same factor, so the set keeps its own proportions."""
    sizes = sorted(content_size(im) for im in pictures.values())
    k = target / sizes[len(sizes) // 2] if sizes else 1
    out = {}
    for s, im in pictures.items():
        im = square(im); side = im.size[0]; n = max(1, round(side * k))
        big = im.resize((n, n), Image.LANCZOS); c = Image.new('RGBA', (side, side))
        c.paste(big, ((side - n) // 2, (side - n) // 2), big) if n <= side else c.paste(big.crop(((n - side) // 2,) * 2 + ((n + side) // 2,) * 2))
        out[s] = c
    return out, k


def build(name, pictures, path):
    UPM = 2048
    order, cmap, pngs, ligs = ['.notdef', 'zwj', 'vs16'], {0x200D: 'zwj', 0xFE0F: 'vs16'}, {}, []
    for s, im in sorted(pictures.items()):
        g = 'u' + code(s, '_')
        im = im.convert('RGBA').resize((PX, PX), Image.LANCZOS)
        # 256 colours, dithered (libimagequant, as pngquant): a third of the bytes, no visible difference at this size
        im = imagequant.quantize_pil_image(im, dithering_level=1.0, min_quality=0, max_quality=90)
        b = io.BytesIO(); im.save(b, 'PNG', optimize=True); pngs[g] = b.getvalue()
        order.append(g)
        if len(s) == 1:
            cmap[ord(s)] = g
        else:
            ligs.append((s, g))
    # the parts of a sequence need a glyph of their own, else the browser takes the whole sequence from another font
    for s, _ in ligs:
        for c in s:
            if ord(c) not in cmap:
                g = 'u' + code(c); order.append(g); cmap[ord(c)] = g
    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf({g: TTGlyphPen(None).glyph() for g in order})
    zero = {'zwj', 'vs16'}
    fb.setupHorizontalMetrics({g: (0 if g in zero else 2550, 0) for g in order})   # (Noto Color Emoji's numbers)
    asc, desc = 1900, 500
    fb.setupHorizontalHeader(ascent=asc, descent=-desc)
    fb.setupNameTable({'familyName': name, 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=asc, sTypoDescender=-desc, usWinAscent=asc, usWinDescent=desc, sTypoLineGap=0)
    fb.setupPost()
    fb.setupHead(unitsPerEm=UPM)
    if ligs:
        rules = '\n'.join('  sub %s by %s;' % (' '.join(cmap[ord(c)] for c in s), g)
                          for s, g in sorted(ligs, key=lambda x: -len(x[0])))
        addOpenTypeFeaturesFromString(fb.font, 'languagesystem DFLT dflt;\nfeature ccmp {\n%s\n} ccmp;\n' % rules)
    sb = newTable('sbix'); sb.version = 1; sb.flags = 1
    st = sbixStrike.Strike(ppem=PPEM, resolution=72)
    # the square picture 1.25 em wide, its middle where the middle of Noto's 136 x 128 picture is (0.34 em up)
    for g, data in pngs.items():
        st.glyphs[g] = sbixGlyph.Glyph(glyphName=g, graphicType='png ', imageData=data,
                                        originOffsetX=0, originOffsetY=-31)
    sb.strikes = {PPEM: st}
    fb.font['sbix'] = sb
    fb.save(path)
    return len(pngs), os.path.getsize(path)


SETS = [   # id, font family (style.css), pictures
    ('android', 'OmaEmoAndroid', None),
    ('3d', 'OmaEmo3D', npm_pictures('3d')),
    ('ms', 'OmaEmoMs', npm_pictures('ms')),
    ('tw', 'OmaEmoTw', npm_pictures('tw')),
    ('om', 'OmaEmoOm', npm_pictures('om')),
]


def preview(pics, path):
    """The picker's strip: five emoji of the set side by side, 64 px each (shown at 32 CSS px)."""
    strip = Image.new('RGBA', (64 * len(PREVIEW), 64))
    for i, ch in enumerate(PREVIEW):
        im = pics.get(ch)
        if im:
            im = square(im).resize((64, 64), Image.LANCZOS); strip.paste(im, (i * 64, 0), im)
    imagequant.quantize_pil_image(strip, dithering_level=1.0, min_quality=0, max_quality=95).save(path, 'PNG', optimize=True)


def main():
    seqs = game_emoji()
    report = {}
    only = sys.argv[1:]
    noto = noto_pictures(seqs)
    target = sorted(content_size(im) for im in noto.values())[len(noto) // 2]
    for sid, name, fn in SETS:
        if only and sid not in only:
            continue
        file = f'emoji-{sid}.ttf'
        pics = noto if fn is None else same_size(fn(seqs), target)[0]
        n, size = build(name, pics, os.path.join(WWW, 'fonts', file))
        preview(pics, os.path.join(WWW, 'fonts', f'emoji-{sid}.png'))
        missing = [s for s in seqs if s not in pics]
        report[file] = {'emoji': n, 'kB': round(size / 1024), 'missing': missing}
        print(f'{file}: {n} emoji, {size // 1024} kB; not available (phone\'s own instead): {" ".join(missing) or "-"}')
    path = os.path.join(WWW, 'fonts', 'emoji.json')
    old = json.load(open(path, encoding='utf-8'))['fonts'] if only and os.path.exists(path) else {}
    json.dump({'all': seqs, 'fonts': {**old, **report}}, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    sys.exit(main())
