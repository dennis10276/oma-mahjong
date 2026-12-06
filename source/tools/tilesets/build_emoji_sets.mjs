/* Builds www/tilesets-emoji.js: the Winterpret and Veluwe tile sets from Microsoft's Fluent Emoji ("Color" SVGs, MIT
   license, https://github.com/microsoft/fluentui-emoji), picked in emoji-sets.json (36 different subjects per set).
   Dennis 2026-12-06: the hand-drawn sets "still look amateuristic and not 3d ... Redo them all as emoticons".
   Usage: FLUENT=<clone of fluentui-emoji> node build_emoji_sets.mjs   (needs svgo 3: npm i svgo@3 next to this file or
   on NODE_PATH). Each face is optimised (svgo, 2 decimals, ids prefixed per face so faces can sit inline side by side)
   and placed on the 60 x 80 tile like the classic faces: 48 x 48 at (6, 16). */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { optimize } from 'svgo';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(process.env.FLUENT || '', 'assets');
const sets = JSON.parse(fs.readFileSync(path.join(here, 'emoji-sets.json'), 'utf8'));
const out = {};
for (const [k, list] of Object.entries(sets)) {
  out[k] = list.map((name, i) => {
    const dir = path.join(root, name, 'Color'), file = fs.readdirSync(dir).find(x => x.endsWith('.svg'));
    const svg = optimize(fs.readFileSync(path.join(dir, file), 'utf8'), { multipass: true, floatPrecision: 2, plugins: [
      { name: 'preset-default', params: { overrides: { removeViewBox: false } } }, { name: 'prefixIds', params: { prefix: `${k}${i}` } }, 'removeDimensions'] }).data;
    // keep the face's own <svg> (its fill="none" must stay, or some shapes turn black)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 80">' + svg.replace(/^<svg /, '<svg x="6" y="16" width="48" height="48" ') + '</svg>';
  });
}
const license = fs.readFileSync(path.join(process.env.FLUENT, 'LICENSE'), 'utf8').trim().split('\n').map(l => ' * ' + l.trim()).join('\n');
fs.writeFileSync(path.join(here, '../../www/tilesets-emoji.js'), `/* Winterpret and Veluwe tile faces: Microsoft Fluent Emoji (made by tools/tilesets/build_emoji_sets.mjs; do not edit).
 * Subjects: tools/tilesets/emoji-sets.json. Fluent Emoji license:
 *
${license}
 */
const EmojiSets = ${JSON.stringify(out)};
if (typeof module !== 'undefined') module.exports = EmojiSets;
`);
console.log('www/tilesets-emoji.js', Object.entries(out).map(([k, v]) => k + ' ' + v.length).join(', '));
