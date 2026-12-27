#!/usr/bin/env bash
# Shows what a pull request affects since the revision BASE: the packages of Turborepo, and the requirements and tests of
# Specknit. Both fall back to everything if the scope is not certain. This is advice, because the gate judges everything.
set -euo pipefail
{
  echo "### What this change affects"
  echo '```text'
  TURBO_SCM_BASE="$BASE" pnpm exec turbo ls --affected 2>/dev/null
  pnpm exec specknit tests --base "$BASE" | sed '/^Reports that do not count/,/^$/d' ||
    echo "Specknit cannot compare with $BASE, so every requirement counts as affected"
  echo '```'
} >>"${GITHUB_STEP_SUMMARY:-/dev/stdout}"
