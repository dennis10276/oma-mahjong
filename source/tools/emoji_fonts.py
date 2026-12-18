#!/usr/bin/env python3
"""Build the two emoji fonts behind the "Plaatjes" choice in Settings (owner, 18 Dec 2026: "I want an option in the
app to switch between ios emotions and android").

  www/fonts/emoji-android.ttf   Google's Noto emoji (the Android look; images Apache 2.0, github.com/googlefonts/noto-emoji)
  www/fonts/emoji-3d.ttf        Microsoft's Fluent 3D emoji (MIT, github.com/microsoft/fluentui-emoji), the round, shaded
                                look closest to the iPhone's. Apple's own emoji may not be shipped in an app: they belong
                                to Apple and are only licensed for Apple's own devices; an iPhone simply keeps them.

Only the emoji the game itself uses go in (scanned from www/ and lang.js), so each font stays small. The pictures sit in
an `sbix` table (PNG per glyph, the format of Apple's own emoji font): Safari, Chrome and Android's WebView all draw it,
also on a canvas. A browser that cannot draws the phone's own emoji instead (the font lists fall back).

  pip install fonttools pillow uharfbuzz imagequant      (and Google's emoji font: apt install fonts-noto-color-emoji)
  python3 source/tools/emoji_fonts.py            # downloads the pictures into build/emoji-src/, writes both fonts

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
FLUENT_NPM = 'https://registry.npmjs.org/@lobehub/fluent-emoji-3d/-/fluent-emoji-3d-1.1.0.tgz'   # Fluent 3D by code point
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


def fluent_pictures(seqs):
    tgz = fetch(FLUENT_NPM, os.path.join(CACHE, 'fluent-3d.tgz'))
    names = {}
    with tarfile.open(tgz) as t:
        for m in t.getmembers():
            n = os.path.basename(m.name)
            if n.endswith('.webp'):
                names[n[:-5].replace('-fe0f', '')] = m
        out = {}
        for s in seqs:
            m = names.get(code(s))
            if m:
                out[s] = Image.open(io.BytesIO(t.extractfile(m).read()))
    return out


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


def build(name, pictures, path):
    UPM = 2048
    order, cmap, pngs, ligs = ['.notdef', 'zwj', 'vs16'], {0x200D: 'zwj', 0xFE0F: 'vs16'}, {}, []
    for s, im in sorted(pictures.items()):
        g = 'u' + code(s, '_')
        im = im.convert('RGBA').resize((PX, PX), Image.LANCZOS)
        # 256 colours, dithered (libimagequant, as pngquant): a third of the bytes, no visible difference at this size
        im = imagequant.quantize_pil_image(im, dithering_level=1.0, min_quality=60, max_quality=90)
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


def main():
    seqs = game_emoji()
    report = {}
    for name, fn, file in [('OmaEmoAndroid', noto_pictures, 'emoji-android.ttf'), ('OmaEmo3D', fluent_pictures, 'emoji-3d.ttf')]:
        pics = fn(seqs)
        n, size = build(name, pics, os.path.join(WWW, 'fonts', file))
        missing = [s for s in seqs if s not in pics]
        report[file] = {'emoji': n, 'kB': round(size / 1024), 'missing': missing}
        print(f'{file}: {n} emoji, {size // 1024} kB; not available (phone\'s own instead): {" ".join(missing) or "-"}')
    json.dump({'all': seqs, 'fonts': report}, open(os.path.join(WWW, 'fonts', 'emoji.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)


if __name__ == '__main__':
    sys.exit(main())
