/* Builds the 3D emoji tile sets from Microsoft's Fluent Emoji ("Color" SVGs, MIT license,
   https://github.com/microsoft/fluentui-emoji), picked in emoji-sets.json (36 different subjects per set).
   Dennis 2026-12-06: the hand-drawn sets "still look amateuristic and not 3d ... Redo them all as emoticons", then
   "Make 5 more tile sets in these style".
   The pictures are NOT in the game update: installed apps keep the update in localStorage (about 5 MB), and 7 sets are
   4 MB. So every set is its own file, fetched only when a player uses it (www/tilesets.js, SetLoader):
     www/sets/<key>-<hash>.json      the 36 faces of one set
     www/sets/previews-<hash>.json   3 faces per set for the shop cards
     www/tilesets-files.js           the file names (small; part of the update)
   Usage: FLUENT=<clone of fluentui-emoji> node build_emoji_sets.mjs   (needs svgo 3 on NODE_PATH or next to this file).
   Each face is optimised (svgo, 2 decimals, ids prefixed per face so faces can sit inline side by side) and placed on
   the 60 x 80 tile like the classic faces: 48 x 48 at (6, 16). */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { optimize } from 'svgo';
const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.join(here, '../../www'), dir = path.join(www, 'sets');
const root = path.join(process.env.FLUENT || '', 'assets');
const sets = JSON.parse(fs.readFileSync(path.join(here, 'emoji-sets.json'), 'utf8'));
const license = fs.readFileSync(path.join(process.env.FLUENT, 'LICENSE'), 'utf8').trim();
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const files = {}, previews = {};
for (const [k, set] of Object.entries(sets)) {
  const faces = set.faces.map((name, i) => {
    const d = path.join(root, name, 'Color'), file = fs.readdirSync(d).find(x => x.endsWith('.svg'));
    const svg = optimize(fs.readFileSync(path.join(d, file), 'utf8'), { multipass: true, floatPrecision: 2, plugins: [
      { name: 'preset-default', params: { overrides: { removeViewBox: false } } }, { name: 'prefixIds', params: { prefix: `${k}${i}` } }, 'removeDimensions'] }).data;
    // keep the face's own <svg> (its fill="none" must stay, or some shapes turn black)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 80">' + svg.replace(/^<svg /, '<svg x="6" y="16" width="48" height="48" ') + '</svg>';
  });
  const body = JSON.stringify({ license: 'Microsoft Fluent Emoji, MIT License, Copyright (c) Microsoft Corporation', faces });
  const name = `sets/${k}-${hash(body)}.json`;
  fs.writeFileSync(path.join(www, name), body);
  files[set.id] = { file: name, pv: set.preview };
  previews[set.id] = Object.fromEntries(set.preview.map(i => [i, faces[i]]));
}
const pvBody = JSON.stringify(previews), pvName = `sets/previews-${hash(pvBody)}.json`;
fs.writeFileSync(path.join(www, pvName), pvBody);
fs.writeFileSync(path.join(dir, 'LICENSE-fluent-emoji.txt'), license + '\n');
fs.writeFileSync(path.join(www, 'tilesets-files.js'), `/* The 3D emoji tile sets: where their pictures are (made by tools/tilesets/build_emoji_sets.mjs; do not edit).
   The pictures are Microsoft Fluent Emoji (MIT License, Copyright (c) Microsoft Corporation; full text in
   sets/LICENSE-fluent-emoji.txt). They are fetched when needed (SetLoader in tilesets.js), never part of the update. */
const EMOJI_SET_FILES = ${JSON.stringify({ previews: pvName, sets: files })};
if (typeof module !== 'undefined') module.exports = EMOJI_SET_FILES;
`);
console.log(Object.keys(files).length, 'sets,', fs.readdirSync(dir).map(f => f + ' ' + Math.round(fs.statSync(path.join(dir, f)).size / 1024) + 'k').join(', '));
