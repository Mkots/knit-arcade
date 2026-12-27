#!/usr/bin/env bash
# Adds a table with the duration of each job to the summary of this run. The numbers never decide about the result, so nothing
# here can fail the job.
jobs=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs?per_page=100") || {
  echo "The durations are not available"
  exit 0
}
jq --raw-output '
  def seconds(from; to): (to | fromdateiso8601) - (from | fromdateiso8601);
  def running: .started_at != null and .conclusion != "skipped";
  [.jobs[] | select(running)] as $jobs
  | ($jobs | map(.created_at) | min) as $created
  | ($jobs | map(.started_at) | min) as $start
  | ($jobs | map(.completed_at // (now | floor | todateiso8601))) as $ends
  | ([$jobs, $ends] | transpose | map({name: .[0].name, queue: seconds(.[0].created_at; .[0].started_at),
      begin: seconds($start; .[0].started_at), duration: seconds(.[0].started_at; .[1])})) as $rows
  | "### Durations in seconds", "",
    "From the first job to now: **\(seconds($start; $ends | max))**. Queue before it: \(seconds($created; $start)). "
      + "All runners together: \($rows | map(.duration) | add).", "",
    "| Job | Queue | Begin | Duration |", "|---|---:|---:|---:|",
    ($rows | sort_by(-(.begin + .duration))[] | "| \(.name) | \(.queue) | \(.begin) | \(.duration) |"), ""
' <<<"$jobs" >>"$GITHUB_STEP_SUMMARY" || echo "The durations could not be read"
exit 0
