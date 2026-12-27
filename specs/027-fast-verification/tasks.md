# Tasks: Fast Verification

**Input**: Design documents from `/specs/027-fast-verification/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task.

## Phase 1: Foundational

- [X] T001 Measure the phases of a run and of a server, and write them to specs/027-fast-verification/research.md
- [X] T002 Show the slowest phases in tests/infrastructure/src/phases-reporter.ts, and the durations of the jobs in .github/scripts/timings.sh (`req:fast-verification/fr-006#1`) (tag)

## Phase 2: User Story 1 - Merge small changes quickly (P1)

- [X] T003 [US1] Split tests/infrastructure/src/deploy.test.ts and backup.test.ts into files that each need one server, without a change of what they assert
- [X] T004 [US1] Divide the files by duration in tests/infrastructure/src/schedule.ts, and test it in schedule.test.ts (`req:fast-verification/fr-001#1`) (tag)
- [X] T005 [US1] Start all jobs at once in .github/workflows/ci.yml, and replace only runs of the same pull request (`req:fast-verification/fr-003#1`, `req:fast-verification/fr-007#1`) (tag)
- [X] T006 [P] [US1] Keep the image of the server in tests/infrastructure/src/pier/image.ts, and pull its images first in server.ts
- [X] T007 [P] [US1] Use the installed Google Chrome in tests/e2e/src/browser.ts (`req:fast-verification/fr-004#1`) (tag)
- [X] T008 [P] [US1] Show the affected scope in .github/scripts/affected.sh (`req:fast-verification/fr-008#1`) (tag)

## Phase 3: User Story 2 - Trust a fast verdict (P1)

- [X] T009 [US2] Judge all reports and jobs in one last job in .github/workflows/ci.yml (`req:fast-verification/fr-002#1`) (tag)
- [X] T010 [US2] Check parts, caches, permissions and verdict in tests/tooling/src/workflows.test.ts (`req:fast-verification/fr-001#1`, `req:fast-verification/fr-002#1`, `req:fast-verification/fr-005#1`) (tag)
- [X] T011 [US2] Break a run in each way that has to fail, and write the results to research.md

## Phase 4: Polish

- [X] T012 Update README.md, CONTRIBUTING.md, AGENTS.md, .specify/memory/stack.md and the decision records
- [X] T013 Repeat the warm run, and write median and range to research.md
- [ ] T014 Measure three pull requests at the same time. Needs permission for two more branches
- [ ] T015 Connect the remote cache of Vercel, if the owner wants it. See ADR-0026

## Dependencies

T001 comes first. T004 needs T003. T009 needs T004 and T005. T011 and T013 need everything before them.
