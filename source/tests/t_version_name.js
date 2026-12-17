/* The name players see: 2.02 is "1.0" (the owner, 2026-12-17). The real number stays for the update check. */
'use strict';
const path = require('path'), { execFileSync } = require('child_process');
const CASES = { '2.02': '1.0', '2.02.1': '1.0.1', '2.03': '1.1', '2.10': '1.8', '2.01.5': '2.01.5', '1.99': '1.99', '99.1': '99.1' };

module.exports = [
  {
    name: 'version name: players see 1.0 for 2.02, the game and release.py use the same rule, phones still compare the real number',
    async run(t, { ROOT }) {
      const p = await t.phone({ state: { level: 4 } });
      const inGame = await p.evaluate(vs => Object.fromEntries(vs.map(v => [v, shownVersion(v)])), Object.keys(CASES));
      t.eq(inGame, CASES, 'the game: 2.02 shows as 1.0, a fix as 1.0.1, the next one as 1.1; older numbers stay');
      const py = `import importlib.util, json, sys
sp = importlib.util.spec_from_file_location('rel', sys.argv[1]); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
print(json.dumps({v: m.shown_version(v) for v in json.loads(sys.argv[2])}))`;
      const inRelease = JSON.parse(execFileSync('python3', ['-c', py, path.join(ROOT, 'release.py'), JSON.stringify(Object.keys(CASES))], { encoding: 'utf8' }));
      t.eq(inRelease, CASES, 'release.py (download page, the name Android and Play show): the same rule');
      await p.evaluate(() => openSettings());
      const line = await p.evaluate(() => [document.querySelector('#modalBox .version').textContent, 'Versie ' + shownVersion(APP_VERSION)]);
      t.eq(line[0], line[1], 'Settings shows the name, not the real number');
      t.ok(await p.evaluate(() => verNewer('2.02', '2.01.5') && !verNewer('1.0', '2.01.5')), 'the update check keeps the real number: 2.02 is newer than 2.01.5, "1.0" would not be');
      await p.ctx.close();
    },
  },
];
