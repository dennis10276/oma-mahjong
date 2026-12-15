# Omajong logo: provenance (the owner chose it 2026-12-15)

Subject:     the home screen's three Zonnebloem tiles (bee, sunflower, ladybug; faces 1, 0, 2), middle tile raised
Style:       the game's own ivory tile (cream face, gold lip, dark-gold edge), Noto Color Emoji faces
Background:  sunflower field, "field2": sky #2f93dd -> #6cbcf0, gold #ffe58a -> #f5b82a -> #c97a0e, sun top right, soft vignette
Why field2:  the game's own sunfield was too pale at small sizes; deeper sky, richer gold and a darker tile edge keep it readable at 48 px
Not Recraft: the Recraft design tool was not connected in that session; drawn with art.html and checked at 48-192 px on light and dark

## Remaking it
1. Copy `art.html` to `source/www/_art/art.html` and serve `source/www` (e.g. `python3 -m http.server 8799 -d source/www`).
2. `node render.js '<jobs json>'` (from this folder; needs Playwright). Jobs used:
   - Play icon / web icons: `{"k":"icon","bg":"field2","full":"1"}` at 512 x 512, deviceScaleFactor 2
   - launcher (smaller tiles inside the adaptive-icon safe zone): `{"k":"icon","bg":"field2"}`
   - adaptive foreground (transparent): `{"k":"icon","bg":"field2","only":"fg"}` with `"alpha":1`; background: `"only":"bg"`
   - feature graphic 1024 x 500: `{"k":"fg","bg":"field2","s":"Versla oma in haar eigen spel!"}` (EN: "Beat grandma at her own game!")
3. Sizes: mipmap ic_bg/ic_fg 108/162/216/324/432, ic_launcher 48/72/96/144/192 (centre two thirds of the launcher, rounded);
   www/icons 180/192 (Play variant) and 512 (launcher variant, it is maskable); site favicon 64 and img/icon 512 (rounded), img/icon180.
Delete `source/www/_art/` afterwards.
