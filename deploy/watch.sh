#!/bin/bash
# Looks at the game from outside, and opens an issue on GitHub when something is wrong.
# GitHub mails the people the issue is assigned to. It closes when all is well again.
# .github/workflows/watch.yml runs this. Needs SITE, GITHUB_REPOSITORY and GH_TOKEN.
set -euo pipefail
title="The game server needs attention"
problems=()
# An update takes the game away for a few seconds, so one missed answer means nothing.
if ! curl -fsS --max-time 15 --retry "${TRIES:-6}" --retry-delay "${WAIT:-25}" --retry-all-errors "$SITE/healthz" -o /dev/null; then
  problems+=("The game does not answer.")
fi
if status=$(curl -fsS --max-time 15 --retry 2 --retry-delay 5 "$SITE/status.json") && at=$(jq -er .at <<< "$status"); then
  if (( $(date +%s) - at > 1200 )); then problems+=("The server stopped checking itself."); fi
  while IFS= read -r p; do problems+=("$p"); done < <(jq -r '.problems[]' <<< "$status")
elif (( ${#problems[@]} == 0 )); then problems+=("The server's own report can't be read."); fi
host=${SITE#https://}
if [[ $SITE == https://* ]] && cert=$(openssl s_client -connect "$host:443" -servername "$host" </dev/null 2>/dev/null) && ! openssl x509 -noout -checkend 1209600 <<< "$cert" >/dev/null; then
  problems+=("The HTTPS certificate runs out within 14 days.")
fi

open=$(gh api "repos/$GITHUB_REPOSITORY/issues?state=open&per_page=100" | jq --arg t "$title" 'map(select(.title == $t and .pull_request == null and .user.login == "github-actions[bot]"))[0] // empty')
number=$(jq -r '.number // empty' <<< "$open")
if (( ${#problems[@]} == 0 )); then
  echo "All is well."
  [[ -z $number ]] || { gh api "repos/$GITHUB_REPOSITORY/issues/$number/comments" -f body="All is well again." >/dev/null; gh api -X PATCH "repos/$GITHUB_REPOSITORY/issues/$number" -f state=closed >/dev/null; }
  exit
fi
list=$(printf -- '- %s\n' "${problems[@]}"); echo "$list"
body="$list

On the server, \`sudo journalctl -t cubicworld\` says more. DEPLOY.md has a section about this. This issue closes by itself."
if [[ -z $number ]]; then
  gh api "repos/$GITHUB_REPOSITORY/issues" -f title="$title" -f body="$body" -f "assignees[]=${GITHUB_REPOSITORY%%/*}" >/dev/null
elif [[ $(jq -r .body <<< "$open" | tr -d '\r') != "$body" ]]; then
  gh api -X PATCH "repos/$GITHUB_REPOSITORY/issues/$number" -f body="$body" >/dev/null
  gh api "repos/$GITHUB_REPOSITORY/issues/$number/comments" -f body="Now:
$list" >/dev/null
fi
