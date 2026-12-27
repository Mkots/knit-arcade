# Implementation Plan: Fast Verification

**Branch**: `claude/project-thread-g7qb6s` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary

The infrastructure tests took 9.5 of the 10 minutes, because one runner started one server after the other. They are now divided between
six runners and the end-to-end tests between eight (three until Meteor Rush and Dungeon Run came with whole games), every suite starts at once, and one small job judges all reports. The browser and the operating system of the test server are
no longer installed in each run.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26, workflows of GitHub Actions, Bash for the summaries

**Primary Dependencies**: Turborepo, Vitest, Playwright, Testcontainers, Specknit 0.6. No new one

**Storage**: The cache of GitHub Actions

**Testing**: `tests/tooling` for the workflows, `tests/infrastructure` for the division, `tests/e2e` for the browser

**Target Platform**: The free runners of GitHub for public repositories

**Project Type**: Tooling of the workspace

**Performance Goals**: 3 minutes on a warm run, 5 minutes on a cold one

**Constraints**: No weaker check, no cached result of a test, no write permission, no paid service

**Stack and decisions**: [testing](../../.specify/memory/stack.md#testing), [quality](../../.specify/memory/stack.md#quality).
Accepted: [ADR-0001](../../.specify/memory/adr/0001-use-one-pnpm-and-turborepo-monorepo-with-narrow-source.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0012](../../.specify/memory/adr/0012-develop-from-specifications-with-specknit.md).
Decided with this feature: [ADR-0038](../../.specify/memory/adr/0038-verify-each-pull-request-completely-on-parallel-runners.md)

**Scale/Scope**: 13 jobs, 13 files with infrastructure tests that take more than 5 seconds

## Constitution Check

| Principle | Result |
|---|---|
| I. Specification First | Pass |
| II. Verification Is Evidence | Pass. Every run executes every test. The parts of the divided suite must be complete and of one run, or the gate fails |
| III. Modular by Capability | Pass. No new package |
| VI. Strict and Explicit TypeScript | Pass |
| IV, V, VII | Not touched |

## Design

### Jobs

| Job | What it does | Waits for |
|---|---|---|
| Static checks | Types, lint, format, architecture, secrets, definitions, `specknit lint` and `trace`, affected scope | nothing |
| Tests (unit), (contract), (integration) | One layer each. Contract includes the tooling tests | nothing |
| Tests (infrastructure 1 to 6 of 6) | A part of the infrastructure tests each | nothing |
| Build and end-to-end tests (1 to 8 of 8) | Production builds, and a part of the tests in Google Chrome each | nothing |
| Specification and gate | The gate over all reports, the durations, and the result of every job | all of them |

`Specification and gate` fails if any other job did not succeed. It is the only check that a rule for the branch has to require, so
the number of parts can change without a change of settings.

### Division of the infrastructure tests

`tests/infrastructure/src/schedule.ts` knows roughly how long each file takes, and gives the longest one to the runner with the least work.
Within a runner, files run at the same time, each with a server of its own. A file that is not in the list still runs. If a file grows,
copy its duration from the summary of a run.

The integration tests run on five runners. Their files are many and mostly short, so the division of Vitest by the names of the files is even
enough.

### Preparation of a server

1. The image with Pier and Docker is built once and kept in the cache of GitHub under the hash of its sources. It has no state.
2. It loads while the dependencies are installed.
3. A server pulls all images before the first test uses it, up to three times. A hiccup of a registry then does not look like a defect.
4. The network `pier-net` exists before Pier starts, as on a server that has run for a while. Pier refuses a stack without it, and creates it
   only some time after it answers.

### What a cache may hold

Dependencies, builds, type checks, and the image from above. The tasks `test:*` have `cache: false` in `turbo.json`, and no path of a cache
contains a report.
