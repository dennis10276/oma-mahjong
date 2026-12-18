'use strict';
// 2026-12-18: a limit was moved to parts.js and one use of its old name stayed behind in parts_build.js, on a path no test
// reaches (hardening). The night run crashed on its first complete board. Every CAPITAL_NAME a builder file uses must be
// declared in that file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '../tools/builder/bank');
const files = ['parts.js', 'parts_build.js', 'mix_night.js', 'mix_together.js', 'place_together.js', 'new_traps.js', 'separate.js'];

for (const file of files) test(file + ' declares every constant it uses', () => {
  const code = fs.readFileSync(path.join(dir, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, "''");
  const used = new Set(code.match(/(?<![.\w$])[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/g) || []);
  const missing = [...used].filter(name => !new RegExp('(?:const|let|var)\\b[^;]*?\\b' + name + '\\b\\s*=|[{,]\\s*' + name + '\\s*[,}]').test(code));
  assert.deepEqual(missing, []);
});
