#!/usr/bin/env bash
# Merge the revision reported by propose_polls.sh after its required check passes.
set -euo pipefail

report=${1:?Pass the validation report}
proposal=${2:?Pass the proposal JSON}
base=${3:?Pass the tested main commit}

if ! jq -e '.status == "validated change" and .changed == true
  and .corrections == [] and .reviewFlags == [] and (has("error") | not)' "$report" >/dev/null; then
  echo 'Manual review required. The validation report does not qualify for automatic merge.'
  exit 0
fi

url=$(jq -er '.url' <<< "$proposal")
head=$(jq -er '.head' <<< "$proposal")
expected_author="app/${POLLS_APP_SLUG:?Pass the polling App slug}"
check='Usability Contract (full suite)'
for attempt in {1..30}; do
  pr=$(gh pr view "$url" --json number,state,isDraft,author,baseRefName,headRefName,isCrossRepository,headRefOid,files,statusCheckRollup)
  if jq -e --arg head "$head" '.state == "MERGED" and .headRefOid == $head' <<< "$pr" >/dev/null; then
    echo 'The data pull request has already merged.'
    exit 0
  fi
  if ! jq -e --arg head "$head" --arg author "$expected_author" '
      .state == "OPEN" and (.isDraft | not) and (.isCrossRepository | not)
      and .author.is_bot and .author.login == $author
      and .baseRefName == "main" and .headRefName == "automation/polls-data"
      and .headRefOid == $head and [.files[].path] == ["data/polls.json"]
    ' <<< "$pr" >/dev/null; then
    echo 'Manual review required. The pull request no longer matches the validated proposal.'
    exit 0
  fi
  conclusion=$(jq -r --arg check "$check" '
    [.statusCheckRollup[] | select(.workflowName == "Usability Contract" and .name == $check)]
    | sort_by(.startedAt) | last | .conclusion // empty' <<< "$pr")
  case $conclusion in
    SUCCESS) break ;;
    '') if [[ $attempt != 30 ]]; then sleep 10; fi ;;
    *) echo "Manual review required. $check concluded $conclusion."; exit 0 ;;
  esac
done

if [[ $conclusion != SUCCESS ]]; then
  echo "Manual review required. $check did not finish within the polling workflow."
  exit 0
fi

remote_main=$(git ls-remote --heads origin refs/heads/main)
if [[ ${remote_main%%[[:space:]]*} != "$base" ]]; then
  echo 'Manual review required. Main advanced while the checks ran.'
  exit 0
fi

number=$(jq -er '.number' <<< "$pr")
# GitHub enforces the rules on main and rejects a merge if the PR head changed.
if merged=$(GH_TOKEN="${POLLS_APP_TOKEN:?Pass the installation token}" gh api --method PUT \
    "repos/$GITHUB_REPOSITORY/pulls/$number/merge" -f sha="$head" -f merge_method=merge \
    --jq '.merged') && [[ $merged == true ]]; then
  printf 'Automatically merged %s after the required check passed.\n' "$url"
else
  echo 'GitHub rejected the automatic merge. Check the pull request before retrying.'
  exit 1
fi
