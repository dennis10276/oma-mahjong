'use strict';

const fs = require('node:fs');
const path = require('node:path');

const tip = [
  'De joker kiest de meest linkse steen waarvan de tweeling vastzit. Anders kiest hij de meest linkse steen.',
  'The joker picks the leftmost tile whose twin is blocked. Otherwise it picks the leftmost tile.',
];

function withJokerTip({ tips, lang }) {
  const pool = 'const HOME_TIPS = [';
  if (!tips.includes(pool) || !lang.includes('  tip_clock:')) throw new Error('Home tip pool is missing');
  const eol = tips.includes('\r\n') ? '\r\n' : '\n';
  if (!tips.includes("'joker',")) {
    tips = tips.replace(pool, `${pool}${eol}  ['🃏', 'joker', () => S.seenSp.joker2 || S.stats?.jokers > 0 || (S.level >= RULES.specials.jokerFrom && (!help().jokersGoneFrom || S.level < help().jokersGoneFrom))],`);
    tips = tips.replace('gold and the joker are not explained, and there are no tips in a level and none about the joker:', 'gold is not explained, and there are no tips in a level:');
  }
  const langEol = lang.includes('\r\n') ? '\r\n' : '\n';
  if (!lang.includes('  tip_joker:')) lang = lang.replace('  tip_clock:', `  tip_joker: ${JSON.stringify(tip)},${langEol}  tip_clock:`);
  return { tips, lang };
}

if (require.main === module) {
  const root = process.argv[2];
  if (!root) throw new Error('Pass the split game or lab directory');
  const files = { tips: path.join(root, 'js/features/tips/tips.js'), lang: path.join(root, 'js/lang.js') };
  const updated = withJokerTip({ tips: fs.readFileSync(files.tips, 'utf8'), lang: fs.readFileSync(files.lang, 'utf8') });
  for (const key of ['lang', 'tips']) {
    const file = files[key];
    const pending = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(pending, updated[key], { flag: 'wx' });
    fs.renameSync(pending, file);
  }
}

module.exports = { withJokerTip };
