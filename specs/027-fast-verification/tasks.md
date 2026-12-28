# Tasks: Fast Verification

**Input**: Design documents from `/specs/027-fast-verification/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task.

## Phase 1: Foundational

- [X] T001 Measure the phases of a run and of a server, and write them to specs/027-fast-verification/research.md
- [X] T002 Show the slowest phases in tests/infrastructure/src/phases-reporter.ts, and the durations of the jobs in .github/scripts/timings.sh (`req:fast-verification/fr-006#1`) (tag)

## Phase 2: User Story 1 - Merge small changes quickly (P1)

- [X] T003 [US1] Split tests/infrastructure/src/deploy.test.ts and backup.test.ts into files that each need one server, without a change of what they assert
- [X] T004 [US1] Divide the files by duration in tests/infrastructure/src/schedule.ts, and test it in schedule.test.ts (`req:fast-verification/fr-001#2`) (tag)
- [X] T005 [US1] Start all jobs at once in .github/workflows/ci.yml, and replace only runs of the same pull request (`req:fast-verification/fr-003#2`, `req:fast-verification/fr-007#1`) (tag)
- [X] T006 [P] [US1] Keep the image of the server in tests/infrastructure/src/pier/image.ts, and pull its images first in server.ts
- [X] T007 [P] [US1] Use the installed Google Chrome in tests/browser/src/browser.ts (`req:fast-verification/fr-004#1`) (tag)
- [X] T008 [P] [US1] Show the affected scope in the static checks. Replaced by T018

## Phase 3: User Story 2 - Trust a fast verdict (P1)

- [X] T009 [US2] Judge all reports and jobs in one last job in .github/workflows/ci.yml (`req:fast-verification/fr-002#1`) (tag)
- [X] T010 [US2] Check parts, caches, permissions and verdict in tests/tooling/src/workflows.test.ts (`req:fast-verification/fr-001#2`, `req:fast-verification/fr-002#1`, `req:fast-verification/fr-005#1`) (tag)
- [X] T011 [US2] Break a run in each way that has to fail, and write the results to research.md

## Phase 4: Polish

- [X] T012 Update README.md, CONTRIBUTING.md, AGENTS.md, .specify/memory/stack.md and the decision records
- [X] T013 Repeat the warm run, and write median and range to research.md
- [X] T014 Measure three pull requests at the same time
- [X] T015 Ask the owner about the remote cache of Vercel. Not wanted, see ADR-0038

## Phase 5: User Story 3 - Pay only for what a change needs (P1)

- [X] T016 [US3] Upgrade Specknit to 0.7.0, and give every suite its task and its parts in specknit.toml
- [X] T017 [US3] Divide tests/e2e by domain into tests/browser, tests/e2e and tests/e2e-*, without a change of what they assert
- [X] T018 [US3] Read the plan of Specknit and divide it between runners in tests/tooling/src/plan.ts and plan-run.ts (`req:fast-verification/fr-008#2`, `req:fast-verification/fr-009#1`) (tag)
- [X] T019 [US3] Start the units of a runner without a shell in tests/tooling/src/run-units.ts (`req:fast-verification/fr-010#1`) (tag)
- [X] T020 [US3] Change .github/workflows/ci.yml to the modes draft, ready and main, with a verdict that says which one it is (`req:fast-verification/fr-003#2`, `req:fast-verification/fr-011#1`) (tag)
- [X] T021 [US3] Find the run that has verified the same content in tests/tooling/src/reuse.ts (`req:fast-verification/fr-012#1`) (tag)
- [X] T022 [US3] Test plans on a copy of the repository in tests/tooling/src/plan.test.ts: a document, a specification, one game, a shared package, a global change, no base, an invalid plan, a missing part, outdated evidence

## Phase 6: User Story 4 - Decide about expensive runs (P2)

- [X] T023 [US4] Remove the schedule from .github/workflows/nightly.yml, let every job start only for the owner, and test it with other people, bots and repeated runs in tests/tooling/src/nightly.test.ts (`req:fast-verification/fr-013#1`) (tag)
- [X] T024 [US4] Move long campaigns to nightly.yml, and list each one with what still protects its requirement in moved-checks.md (`req:fast-verification/fr-014#1`) (tag)
- [X] T025 Update AGENTS.md, CONTRIBUTING.md, README.md, docs/quality.md, ADR-0040 and the stack
- [X] T026 Plan the last 22 merged pull requests again, and write suites and minutes of runners to research.md

## Dependencies

T001 comes first. T004 needs T003. T009 needs T004 and T005. T011 and T013 need everything before them. T018 to T021 need T016 and T017.
