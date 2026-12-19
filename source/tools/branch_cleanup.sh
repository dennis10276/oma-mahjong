#!/usr/bin/env bash
# Keeps the branch list short (the owner, 2026-12-19: 36 branches "seems like a lot"; card "Automatic cleanup").
# Only thread branches (claude/...) are looked at; main, next and every other branch are never touched.
#  - A thread branch whose work is all in next or main, and whose last commit is a day old: deleted. Nothing is lost,
#    the commits are in next. A thread that works on simply pushes its branch again.
#  - A thread branch with work that is NOT in next or main, untouched for 7 days: first the tag archive/<branch name>
#    on its last commit, checked on GitHub, then the branch goes. Get it back with
#    git fetch origin tag archive/<name> && git push origin refs/tags/archive/<name>:refs/heads/<name>
# Run by the workflow "Branches" (tools/branches.yml) on every push to next or main. DRY=1 only prints.
set -euo pipefail
REMOTE=${REMOTE:-origin}; PREFIX=${PREFIX:-claude/}; DRY=${DRY:-0}
MERGED_HOURS=${MERGED_HOURS:-24}; IDLE_DAYS=${IDLE_DAYS:-7}; NOW=${NOW:-$(date +%s)}

git fetch -q --prune "$REMOTE" "+refs/heads/*:refs/remotes/$REMOTE/*"
bases=()
for b in next main; do git rev-parse -q --verify "refs/remotes/$REMOTE/$b" >/dev/null && bases+=("refs/remotes/$REMOTE/$b"); done
[ ${#bases[@]} -gt 0 ] || { echo "no next or main on $REMOTE: nothing done"; exit 1; }

remove() {   # only when the branch still ends at the commit that was judged
  [ "$DRY" = 1 ] && return 0
  git push -q "$REMOTE" --force-with-lease="refs/heads/$1:$2" ":refs/heads/$1"
}
deleted=0; archived=0; kept=0
while read -r ref; do
  [ -n "$ref" ] || continue
  name=${ref#refs/remotes/$REMOTE/}; tip=$(git rev-parse "$ref"); age=$(( NOW - $(git log -1 --format=%ct "$ref") ))
  merged=0
  for base in "${bases[@]}"; do git merge-base --is-ancestor "$tip" "$base" && merged=1 && break; done
  if [ $merged = 1 ]; then
    if [ $age -ge $(( MERGED_HOURS * 3600 )) ]; then
      if remove "$name" "$tip"; then echo "deleted  $name (all of it is in next or main)"; deleted=$((deleted + 1)); else echo "::warning::could not delete $name"; fi
    else kept=$((kept + 1)); fi
  elif [ $age -ge $(( IDLE_DAYS * 86400 )) ]; then
    tag="archive/$name"
    have=$(git ls-remote "$REMOTE" "refs/tags/$tag" | cut -f1)
    if [ -n "$have" ] && [ "$have" != "$tip" ]; then echo "::warning::kept $name: tag $tag already marks another commit"; kept=$((kept + 1)); continue; fi
    if [ -z "$have" ] && [ "$DRY" != 1 ]; then
      git push -q "$REMOTE" "$tip:refs/tags/$tag" || { echo "::warning::kept $name: could not make tag $tag"; kept=$((kept + 1)); continue; }
      have=$(git ls-remote "$REMOTE" "refs/tags/$tag" | cut -f1)
      [ "$have" = "$tip" ] || { echo "::warning::kept $name: tag $tag is not on GitHub"; kept=$((kept + 1)); continue; }
    fi
    if remove "$name" "$tip"; then echo "archived $name as tag $tag ($(( age / 86400 )) days untouched)"; archived=$((archived + 1)); else echo "::warning::could not delete $name"; fi
  else kept=$((kept + 1)); fi
done < <(git for-each-ref --format='%(refname)' "refs/remotes/$REMOTE/$PREFIX")
echo "thread branches: $deleted deleted, $archived archived, $kept kept$([ "$DRY" = 1 ] && echo ' (dry run, nothing changed)')"
