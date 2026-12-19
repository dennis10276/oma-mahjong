#!/usr/bin/env bash
# Keeps the branch list short (the owner, 2026-12-19: 36 branches "seems like a lot"; card "Automatic cleanup").
# Only thread branches (claude/...) are looked at; main, next and every other branch are never touched.
#  - A thread branch whose work is all in next or main, and whose last commit is a day old: deleted. Nothing is lost,
#    the commits are in next. A thread that works on simply pushes its branch again.
#  - A thread branch with work that is NOT in next or main, untouched for 7 days: its last commit is first put away
#    on the branch archive/threads (an empty branch whose merge commits each keep one put-away branch alive, with
#    the name and commit in the message), checked on GitHub, then the branch goes. Find it with
#    git log origin/archive/threads --format=%s --grep <name>     and get it back with
#    git push origin <commit>:refs/heads/<name>
#    (Not a tag: GitHub refuses a tag from a workflow when the commit's workflow files differ from today's; tried
#    on 2026-12-19. The archive/<name> tags that exist were made by hand from the owner's PC.)
# Run by the workflow "Branches" (tools/branches.yml) on every push to next or main. DRY=1 only prints.
set -euo pipefail
REMOTE=${REMOTE:-origin}; PREFIX=${PREFIX:-claude/}; DRY=${DRY:-0}
MERGED_HOURS=${MERGED_HOURS:-24}; IDLE_DAYS=${IDLE_DAYS:-7}; NOW=${NOW:-$(date +%s)}; ARCHIVE=${ARCHIVE:-archive/threads}
export GIT_AUTHOR_NAME=${GIT_AUTHOR_NAME:-branches} GIT_AUTHOR_EMAIL=${GIT_AUTHOR_EMAIL:-branches@users.noreply.github.com}
export GIT_COMMITTER_NAME=${GIT_COMMITTER_NAME:-branches} GIT_COMMITTER_EMAIL=${GIT_COMMITTER_EMAIL:-branches@users.noreply.github.com}

git fetch -q --prune "$REMOTE" "+refs/heads/*:refs/remotes/$REMOTE/*"
bases=()
for b in next main; do git rev-parse -q --verify "refs/remotes/$REMOTE/$b" >/dev/null && bases+=("refs/remotes/$REMOTE/$b"); done
[ ${#bases[@]} -gt 0 ] || { echo "no next or main on $REMOTE: nothing done"; exit 1; }

remove() {   # only when the branch still ends at the commit that was judged
  [ "$DRY" = 1 ] && return 0
  git push -q "$REMOTE" --force-with-lease="refs/heads/$1:$2" ":refs/heads/$1"
}
put_away() {   # $1 name, $2 last commit: one more merge commit on the archive branch, with that commit as second parent
  local empty cur new
  empty=$(git hash-object -w -t tree /dev/null)
  cur=$(git ls-remote "$REMOTE" "refs/heads/$ARCHIVE" | cut -f1)
  if [ -n "$cur" ]; then git fetch -q "$REMOTE" "refs/heads/$ARCHIVE"; git merge-base --is-ancestor "$2" "$cur" && return 0
  else cur=$(git commit-tree "$empty" -m "Thread branches that were put away: the second parent of every commit here is one of them"); fi
  new=$(git commit-tree "$empty" -p "$cur" -p "$2" -m "put away $1 $2")
  git push -q "$REMOTE" "$new:refs/heads/$ARCHIVE" || return 1
  [ "$(git ls-remote "$REMOTE" "refs/heads/$ARCHIVE" | cut -f1)" = "$new" ]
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
    if [ "$DRY" != 1 ] && ! put_away "$name" "$tip"; then echo "::warning::kept $name: could not put it away on $ARCHIVE"; kept=$((kept + 1)); continue; fi
    if remove "$name" "$tip"; then echo "put away $name $tip on $ARCHIVE ($(( age / 86400 )) days untouched)"; archived=$((archived + 1)); else echo "::warning::could not delete $name"; fi
  else kept=$((kept + 1)); fi
done < <(git for-each-ref --format='%(refname)' "refs/remotes/$REMOTE/$PREFIX")
echo "thread branches: $deleted deleted, $archived put away, $kept kept$([ "$DRY" = 1 ] && echo ' (dry run, nothing changed)')"
