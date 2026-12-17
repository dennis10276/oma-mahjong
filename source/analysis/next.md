# What is in `next` (the next release)

The rules: AGENTS.md, "Branches". One line per feature merged into `next`, newest last:
`date | what (in plain words) | branch | stills OK'd by the owner on <date> (or: nothing to see) | rules.json? APK?`

## Since 2.01

- 2026-12-17 | Tests that do not fail for false reasons: workflow "Tests" (whole suite on every push, 4 parts, ~5 min), a
  failed test gets one try alone (FLAKY), Android builds through Google's Maven Central mirror with a cache and retries
  on download errors, Phone check builds the APK once and survives emulator hiccups | claude/project-thread-aro1jk |
  nothing to see | no rules, no new APK needed (Android build settings only)
