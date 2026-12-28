# Implementation Plan: Fast Verification

**Branch**: `claude/project-thread-g7qb6s` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

Four things keep the time and the minutes of a run low. Suites are divided between runners by their duration or their domain. A draft runs only what Specknit plans for its change. A ready pull request runs everything once for
each candidate, and main does not repeat it for the same content. What takes hours waits for the owner.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26, workflows of GitHub Actions, Bash for the summaries

**Primary Dependencies**: Turborepo, Vitest, Playwright, Testcontainers, Specknit 0.7. No new one

**Storage**: The cache of GitHub Actions

**Testing**: `tests/tooling` for the workflows, `tests/infrastructure` for the division, `tests/e2e` for the browser

**Target Platform**: The free runners of GitHub for public repositories

**Project Type**: Tooling of the workspace

**Performance Goals**: 60 percent fewer minutes of runners for a merged change, less than 10 minutes for a draft that changes one game

**Constraints**: No weaker check, no cached result of a test, no write permission, no paid service

**Stack and decisions**: [testing](../../.specify/memory/stack.md#testing), [quality](../../.specify/memory/stack.md#quality).
Accepted: [ADR-0001](../../.specify/memory/adr/0001-use-one-pnpm-and-turborepo-monorepo-with-narrow-source.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0012](../../.specify/memory/adr/0012-develop-from-specifications-with-specknit.md).
Decided with this feature: [ADR-0038](../../.specify/memory/adr/0038-verify-each-pull-request-completely-on-parallel-runners.md),
[ADR-0040](../../.specify/memory/adr/0040-verify-drafts-by-impact-and-merges-completely.md)

**Scale/Scope**: 39 units on 16 runners in a complete run

## Constitution Check

| Principle | Result |
|---|---|
| I. Specification First | Pass |
| II. Verification Is Evidence | Pass. Each unit runs as a whole and leaves a fresh report. The gate finds the affected requirements by itself. Main takes over no report |
| III. Modular by Capability | Pass. `tests/browser` has the shared support of five suites, and none of their tests |
| VI. Strict and Explicit TypeScript | Pass |
| IV, V, VII | Not touched |

## Design

### Modes

| Event | Mode | Base | Name of the verdict |
|---|---|---|---|
| Push to a draft | Affected | First parent of the merge that Actions tests | `Affected tests only (draft)` |
| Push to a ready pull request, or a draft becomes ready | Complete, or a reference to the run of this pull request that has verified the same content | none | `Specification and gate` |
| Push to main | Complete, or a reference to the run that has verified the same content | none | `Specification and gate` |

### Jobs

| Job | What it does | Waits for |
|---|---|---|
| Plan | Decides about the mode, asks Specknit, and divides the units between runners | nothing |
| Static checks | Types, lint, format, architecture, secrets, definitions, `specknit lint` and `trace`, builds, budgets of scripts | nothing |
| Tests (…) | The units of one runner, one after the other or, for unit and contract tests, side by side | the plan |
| Specification and gate | The gate over all reports, the durations, and the result of every job | all of them |

The verdict is the only check that a rule for the branch has to require, so the plan can change without a change of settings.

### Plan

`tests/tooling/src/plan-run.ts` starts `specknit tests --base <base> --json`, and `plan.ts` reads its field `execution`. Another version, the state `unresolved`, a missing part or a contradiction ends the run.

Specknit only plans for a comparison. For the complete run, the base is the first commit of the history, so every requirement is new, and `readPlan` insists on the scope `full` with all suites.

`run-units.ts` gets the units of its runner as JSON in a variable, and starts each program with its arguments as they are. The workflow never puts a value into a script.

A draft that needs more than half of the suites gets all of them. It uses nearly all runners anyway, and then nothing has to run again when it becomes ready.

Small suites share a runner, because its preparation takes 35 seconds. Suites with a browser never run side by side, because they use the same ports.

### Verdict

The gate gets a base only in a draft, from the event of GitHub itself. It selects the affected requirements again, and asks for the report of each suite that proves one of them. So it notices a unit that the plan or a job lost. The setting
`require_fingerprint` makes it refuse a report that does not say which sources it is about.

### The same content

After everything has passed, the verdict on a pull request leaves an artifact named `full-verification-<tree>-<image>`. The run of a draft leaves it too if everything ran, because then its gate has no base and judges everything. The plans of a ready pull request and of main look for it in successful runs
for the second parent of the merge. The tree is the hash
of all files, so the workflow, the tests and all versions are the same. A change of the image of the test server always runs everything on main, because only main can store the image for all branches.

A squash or a rebase has no second parent, so main verifies everything.

### Nightly

Every job has a condition of its own with `github.actor` and `github.triggering_actor`, because GitHub does not start a passed job again when somebody repeats another one. Refused runs have a group of their own, so they never displace a
waiting run of the owner. Campaigns have their own configurations without the reporter of Specknit, so their results can never count as evidence. [What moved](moved-checks.md) lists them.

### Division of the suites

`tests/infrastructure/src/schedule.ts` knows roughly how long each file takes, and gives the longest one to the runner with the least work.
Within a runner, files run at the same time, each with a server of its own. A file that is not in the list still runs. If a file grows,
copy its duration from the summary of a run.

The integration tests run on three runners. Their files are many and mostly short, so the division of Vitest by the names of the files is even
enough.

The tests in a browser are divided by domain into `tests/e2e` for the platform, `tests/e2e-cms`, and one suite for each game. Each has its own reports and starts only the games that it needs. `tests/browser` has what they share.

### Preparation of a server

1. The image with Pier and Docker is built once and kept in the cache of GitHub under the hash of its sources. It has no state.
2. It loads while the dependencies are installed.
3. A server pulls all images before the first test uses it, up to three times. A hiccup of a registry then does not look like a defect.
4. The network `pier-net` exists before Pier starts, as on a server that has run for a while. Pier refuses a stack without it, and creates it
   only some time after it answers.

### What a cache may hold

Dependencies, builds, type checks, and the image from above. The tasks `test:*` have `cache: false` in `turbo.json`, and no path of a cache
contains a report.
