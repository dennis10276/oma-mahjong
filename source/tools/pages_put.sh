#!/usr/bin/env bash
# Puts one folder on the owner's public pages repo (<owner>.github.io): the folder FOLDER there becomes exactly the
# content of the directory FROM; everything else in the pages repo stays. The pages repo always holds ONE commit
# (no history: it only carries published files and stays small). Used by tools/pages_mirror.sh (the published game,
# workflow "Pages") and by the workflow "Test app" (the test app's update feed).
#   PAGES_URL  git address of the pages repo      PAGES_KEY  private half of its deploy key (empty for a local path)
#   FOLDER     folder in the pages repo           FROM       directory with the new content
#   NOTE       what the commit message says       HOME_URL   where the bare address sends a visitor
set -euo pipefail
: "${PAGES_URL:?}" "${FOLDER:?}" "${FROM:?}"; HOME_URL=${HOME_URL:-https://omajong.nl/}
[ -d "$FROM" ] && [ -n "$(ls -A "$FROM")" ] || { echo "::error::nothing to publish in $FROM"; exit 1; }
case "$FOLDER" in */*|.*|'') echo "::error::FOLDER must be one plain folder name"; exit 1;; esac
work=$(mktemp -d); trap 'rm -rf "$work" "${keyfile:-}"' EXIT
if [ -n "${PAGES_KEY:-}" ]; then
  keyfile=$(mktemp); printf '%s\n' "$PAGES_KEY" > "$keyfile"; chmod 600 "$keyfile"
  export GIT_SSH_COMMAND="ssh -i $keyfile -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
fi
G=(git -c user.name=pages -c user.email=pages@users.noreply.github.com)
for try in 1 2 3 4; do   # another job may publish its own folder at the same moment: take its commit and try again
  rm -rf "$work/repo"; mkdir "$work/repo"; cd "$work/repo"; git init -q -b main
  seen=$(git ls-remote "$PAGES_URL" refs/heads/main | cut -f1)
  if [ -n "$seen" ]; then git fetch -q --depth 1 "$PAGES_URL" main; git checkout -q FETCH_HEAD -- . 2>/dev/null || true; fi
  rm -rf "./$FOLDER"; mkdir "./$FOLDER"; cp -R "$FROM"/. "./$FOLDER/"
  touch .nojekyll
  printf '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=%s"><title>Oma&#39;s Mahjong</title><a href="%s">%s</a>\n' "$HOME_URL" "$HOME_URL" "$HOME_URL" > index.html
  "${G[@]}" add -A
  "${G[@]}" commit -q -m "${NOTE:-$FOLDER}"
  if git push -q --force-with-lease="refs/heads/main:${seen}" "$PAGES_URL" HEAD:main 2>/dev/null; then
    echo "put $(git ls-files -- "$FOLDER" | wc -l) files in folder $FOLDER of the pages repo"; exit 0
  fi
  echo "the pages repo changed meanwhile, try $try"; sleep $(( try * 2 ))
done
echo "::error::could not publish $FOLDER to the pages repo"; exit 1
