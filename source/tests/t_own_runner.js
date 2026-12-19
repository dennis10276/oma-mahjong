/* The workflows also run on a machine of our own (the owner's PC, 2026-12-19: the repo goes private at no cost, and
   GitHub's own machines cost money for a private repo). Two things keep that working:
   1. every job takes its machine from the repo variable RUNS_ON, so a new workflow cannot quietly burn paid minutes;
   2. no job installs system packages (apt): on the PC two jobs run side by side and Ubuntu updates itself at night,
      both hold apt's lock, and the job then fails. That happened on the first run on the PC. */
'use strict';
const fs = require('fs'), path = require('path');
const TOOLS = path.join(__dirname, '..', 'tools'), LIVE = path.join(__dirname, '..', '..', '.github', 'workflows');
const RUNS_ON = `runs-on: \${{ fromJSON(vars.RUNS_ON || '"ubuntu-24.04"') }}`;
const lines = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

module.exports = [
  {
    name: 'own runner: every job takes its machine from RUNS_ON, and no job calls apt on a machine of our own',
    async run(t) {
      const files = fs.readdirSync(TOOLS).filter(f => f.endsWith('.yml'));
      t.ok(files.length >= 10, 'the workflows are found', files);
      for (const [dir, list] of [[TOOLS, files], [LIVE, fs.existsSync(LIVE) ? fs.readdirSync(LIVE).filter(f => f.endsWith('.yml')) : []]]) {
        for (const f of list) {
          const ls = lines(dir, f), where = path.basename(dir) + '/' + f;
          const machines = ls.filter(l => l.startsWith('runs-on:'));
          t.ok(machines.length > 0 && machines.every(l => l === RUNS_ON), where + ': every job takes its machine from RUNS_ON', machines);
          // apt may only run where the line itself looks at the kind of machine (GitHub's own machines are fresh each time)
          const apt = ls.filter(l => /\bapt(-get)?\s+(install|update|upgrade)\b|--with-deps/.test(l) && !/RUNNER_ENVIRONMENT/.test(l));
          t.eq(apt, [], where + ': no apt on a machine of our own');
        }
      }
      const tests = lines(TOOLS, 'tests.yml').join('\n');
      t.ok(/deps=--with-deps; \[ "\$RUNNER_ENVIRONMENT" = github-hosted \] \|\| deps=\n.*playwright install \$deps chromium/.test(tests), "Tests: Chromium's system libraries only on GitHub's own machines");
    },
  },
];
