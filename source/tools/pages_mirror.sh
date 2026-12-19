#!/usr/bin/env bash
# Keeps the old web address alive once this repo is private (the owner, 2026-12-19: private, at no cost).
# GitHub Pages is free only for public repos, so the PUBLISHED files (what a browser gets anyway: play/, dash/,
# index.html, the APK and the few files beside them; never source/) are copied to the owner's public pages repo
# <owner>.github.io, into the folder with this repo's name. The address <owner>.github.io/<repo>/... then keeps
# serving: old Android apps still fetch their update there, old web players still get the signpost to the new
# address, and the dashboard stays where it is.
# The pages repo holds ONE commit that is replaced on every run (a mirror needs no history and stays small).
# Run by the workflow "Pages" (tools/pages.yml) after every push to main that changes a published file.
#   PAGES_URL   git address of the pages repo (the workflow: git@github.com:<owner>/<owner>.github.io.git)
#   PAGES_KEY   private half of the deploy key of that repo (secret PAGES_DEPLOY_KEY); empty = nothing to do yet
#   FOLDER      folder in the pages repo, this repo's name
#   HOME_URL    where the bare <owner>.github.io address sends a visitor
set -euo pipefail
ROOT=${ROOT:-$(git rev-parse --show-toplevel)}; FOLDER=${FOLDER:?}; HOME_URL=${HOME_URL:-https://omajong.nl/}
PUBLISHED=(play dash img index.html apk.json OmasMahjong.apk privacy.html terms.html favicon.png sw-home.js)
if [ -z "${PAGES_URL:-}" ] || { [ -z "${PAGES_KEY:-}" ] && [ "${PAGES_URL#git@}" != "$PAGES_URL" ]; }; then
  echo "::notice::no pages repo or key set: nothing mirrored (fine while this repo is public)"; exit 0
fi
out=$(mktemp -d); trap 'rm -rf "$out" "${keyfile:-}"' EXIT
mkdir -p "$out/$FOLDER"
for f in "${PUBLISHED[@]}"; do [ -e "$ROOT/$f" ] && cp -R "$ROOT/$f" "$out/$FOLDER/"; done
[ -f "$out/$FOLDER/index.html" ] && [ -f "$out/$FOLDER/play/index.html" ] || { echo "::error::the published game is not in $ROOT: nothing mirrored"; exit 1; }
[ ! -e "$out/$FOLDER/source" ] || { echo "::error::source/ must never be mirrored"; exit 1; }
touch "$out/.nojekyll"
printf '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=%s"><title>Oma&#39;s Mahjong</title><a href="%s">%s</a>\n' "$HOME_URL" "$HOME_URL" "$HOME_URL" > "$out/index.html"
if [ -n "${PAGES_KEY:-}" ]; then
  keyfile=$(mktemp); printf '%s\n' "$PAGES_KEY" > "$keyfile"; chmod 600 "$keyfile"
  export GIT_SSH_COMMAND="ssh -i $keyfile -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
fi
cd "$out"
git init -q -b main
git -c user.name=pages -c user.email=pages@users.noreply.github.com add -A
git -c user.name=pages -c user.email=pages@users.noreply.github.com commit -q -m "Published files of ${FOLDER} at ${SOURCE_SHA:-$(git -C "$ROOT" rev-parse --short HEAD)}"
git push -q -f "$PAGES_URL" HEAD:main
echo "mirrored $(git ls-files | wc -l) files to the pages repo, folder $FOLDER"
