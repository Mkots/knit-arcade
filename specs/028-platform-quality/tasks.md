# Tasks: Platform Quality

**Input**: Design documents from `/specs/028-platform-quality/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task.

`(tag)` marks the one task that places the tag of each requirement named in its line.

## Prerequisites

| Feature | Needed | Kind | Earlier start |
|---|---|---|---|
| Owner, accepted on 2026-12-27 | Acceptance of ADR-0036. For stories 2 and 3 also of constitution 2.0.0 and ADR-0026, 0028 and 0032 | Decision | None. Phase 1 waits for ADR-0036 |
| 003 player-identity | Gateway with the address of the sender, accounts and sign-in sessions | Runtime for story 5, development for story 2 | Story 5 can call the Platform API in the process of its tests, with the key and `x-client-address` set by the test. Story 2 has no stand-in |
| 007, 008, 009, 010, 011, 012, 013, 014, 015, 016, 021, 026 | Exported functions, and pure functions of the rules | Development | Each operation and invariant of story 1 is added when its feature exists. Start with 008 and 007 |
| 018, 019, 020 | Server module, and three reference players of different skill in `games/<id>/server/src/reference-players.ts` | Development | A tiny module of the shared tests of 022 stands in |
| 022 game-server | Play protocol, server, image | Development | None for story 2 |
| 005, 024, 025 | Pages with their final routes, and which of them are indexable | Development | Story 4 starts with the pages of today, and each new page adds its type |
| 002 production-infrastructure | Jobs, stacks and inventory. They exist | Runtime for story 5 | |
| Owner | Decision about each proposed number of the economy | Only for T063 | T037 |
| Operator | Reference environment with 4 processors and 5.4 GB | Only for the full load test | Small runs |

T002, T003 and T005 come before the implementation of 008, because every feature with value uses the properties.

## Phase 1: Setup

- [x] T001 Add the packages packages/properties/package.json and tests/evidence/package.json with their settings for TypeScript, for the first one also for Vitest, and `fast-check` to pnpm-workspace.yaml. Each other package comes with its first phase, because the checks refuse dependencies without a use and suites without a result
- [x] T002 Add the zone `properties` to fallow.toml, the source `properties` to specknit.toml, the variables `PROPERTY_CASES`, `PROPERTY_SEED` and `PROPERTY_PATH` to turbo.json, and the command `quality:evidence` to package.json (depends on T001)

## Phase 2: Foundational

- [x] T003 [P] Test that a printed seed, path and instant repeat a failure in packages/properties/src/check-property.test.ts. Main case: "A failed property is repeated with its seed and instant and fails in the same way" (test:platform-quality/fr-002) (`req:platform-quality/fr-002#1`) (tag)
- [x] T004 [P] Test two suites with the same names at the same time, and the refusal of addresses of production, in tests/integration/src/isolation.test.ts. Main case: "Two suites run at the same time with the same names of players and do not see each other" (test:platform-quality/fr-003) (`req:platform-quality/fr-003#1`) (tag)
- [x] T005 [P] Write `checkProperty` with cases, seed, path and clock in packages/properties/src/check-property.ts, packages/properties/src/clock.ts and packages/properties/src/index.ts (depends on T003) (`req:platform-quality/fr-002#1`) (tag)
- [x] T006 [P] Give each suite an own database and Valkey, and refuse production, in tests/services/src/own-services.ts, tests/services/src/refuse-production.ts and tests/services/src/index.ts (depends on T004) (`req:platform-quality/fr-003#1`) (tag)
- [x] T007 [P] Test a release with all layers passed in tests/tooling/src/evidence.test.ts, and the cases "The nightly simulation stopped without a report" (test:platform-quality/fr-001-missing) and "The Game Server changed after the last full load test" (test:platform-quality/fr-001-outdated). Main case: "Every layer that a release needs has a passed result for the commit" (test:platform-quality/fr-001) (`req:platform-quality/fr-001#1`) (tag)
- [x] T008 [P] Write layers, result files as in data-model.md and the command in tests/evidence/src/layers.ts, tests/evidence/src/result.ts, tests/evidence/src/evidence.ts and tests/evidence/src/main.ts (depends on T007) (`req:platform-quality/fr-001#1`) (tag)

**Checkpoint**: A failure can be repeated, suites are separate, and results can be written and judged.

## Phase 3: User Story 1 - Trust everything that moves value (P1)

**Goal**: Sequences of operations never create, lose or double value. **Independent test**: put a repeated payout into a copy of the settlement and see a short failing sequence.

- [ ] T009 [P] [US1] Test all properties with generated sequences in tests/integration/src/properties/economy.property.test.ts, and the case "A rule pays twice when a result is repeated" (test:platform-quality/fr-004-defect). Main case: "Every property of value holds for all generated sequences" (test:platform-quality/fr-004) (`req:platform-quality/fr-004#1`) (tag)
- [ ] T010 [P] [US1] Test each operation with 20 simultaneous requests, with one key and with different keys, and compare the list with the routes in tests/integration/src/concurrency.test.ts. Main case: "The same purchase arrives 20 times at once and has one effect" (test:platform-quality/fr-005) (`req:platform-quality/fr-005#1`) (tag)
- [ ] T011 [P] [US1] Write the operations and one invariant for each line of the requirement in tests/integration/src/properties/operations.ts and tests/integration/src/properties/invariants.ts (depends on T009) (`req:platform-quality/fr-004#1`) (tag)
- [ ] T012 [P] [US1] Write the simultaneous requests and the list of operations in tests/integration/src/simultaneously.ts (depends on T010) (`req:platform-quality/fr-005#1`) (tag)

**State**: The files of T009 to T012 exist with the operations and the invariants of 008. FR-004 and FR-005 stay in the list of what is not implemented until the other owners have
added theirs. Then these tags are set: `test:platform-quality/fr-004` and `test:platform-quality/fr-004-defect` above the two cases of economy.property.test.ts,
`impl:platform-quality/fr-004` above `INVARIANTS` in invariants.ts, `test:platform-quality/fr-005` and `impl:platform-quality/fr-005` in concurrency.test.ts. The simultaneous requests are
in concurrency.test.ts until a second suite needs them. The comparison with the routes that demand `Idempotency-Key` is still missing.

**Checkpoint**: This phase starts with 008 and grows. Every later feature with value adds its operations and its invariant here.

## Phase 4: User Story 2 - Know that 100 players fit (P1)

**Goal**: One command says if 100 players fit. **Independent test**: run it against an isolated environment and read the report.

- [ ] T064 [US2] Add the package tests/load/package.json with its settings and `ws`, the source `load`, the task `test:quality` in turbo.json and package.json, and the command `quality:load`
- [ ] T013 [P] [US2] Test a small run of all three games, with rates, waiting times and visitors, in tests/load/src/play.test.ts. Main case: "The players of a small load run play all three games to their end through the interfaces of a browser" (test:platform-quality/fr-006) (`req:platform-quality/fr-006#1`) (tag)
- [ ] T014 [P] [US2] Test percentiles and each limit with prepared samples in tests/load/src/samples.test.ts. Main case: "The report compares every response time with its limit and fails for a slow one" (test:platform-quality/fr-007) (`req:platform-quality/fr-007#1`) (tag)
- [ ] T015 [P] [US2] Test errors, processors, memory and restarts in tests/load/src/resources.test.ts, and the case "A player of the load test has 5 beads left and starts a session" (test:platform-quality/fr-008-refusal). Main case: "A service that restarted or used too much memory makes the load run fail" (test:platform-quality/fr-008) (`req:platform-quality/fr-008#1`) (tag)
- [ ] T016 [P] [US2] Test a burst of three players in tests/load/src/burst.test.ts. Main case: "All players of a burst are charged once and get their first state" (test:platform-quality/fr-009) (`req:platform-quality/fr-009#1`) (tag)
- [ ] T017 [P] [US2] Test the return of play after a kill in tests/load/src/recovery.test.ts, the case "The Game Server is killed 2 seconds after 10 stakes were charged" (test:platform-quality/fr-010-charged), and that sessions, ledger and balances agree afterwards. Main case: "After the Game Server was killed, all sessions are closed and play goes on" (test:platform-quality/fr-010). Main case: "After a load run with burst and kill, sessions, ledger and balances agree" (test:platform-quality/sc-001) (`req:platform-quality/fr-010#1`, `req:platform-quality/sc-001#1`) (tag)
- [ ] T059 [P] [US2] Test refusals without a charge, the time of a refusal and the end of no other session in tests/load/src/overload.test.ts, and the case "A 31st demo asks for a place while 120 paid sessions run" (test:platform-quality/fr-021-demo). Main case: "130 players want a paid session, and those above the limit are refused without a charge" (test:platform-quality/fr-021) (`req:platform-quality/fr-021#1`) (tag)
- [ ] T018 [P] [US2] Test the content of the report and the limits of the environment in tests/load/src/verdict.test.ts, and the cases "The load test gets https://knit-arcade.win as its target" (test:platform-quality/fr-011-production) and "The load generator sends 97 percent of its commands in time" (test:platform-quality/fr-011-slow). Main case: "A load report names commit, seed, environment, limits, measures and verdict" (test:platform-quality/fr-011) (`req:platform-quality/fr-011#1`) (tag)
- [ ] T019 [US2] Define the environment with the limits of production and a random `GATEWAY_KEY` for web and API in tests/load/compose.yaml, and its start, its check and the accounts with sign-in sessions in tests/load/src/environment.ts and tests/load/src/prepare.ts
- [ ] T020 [US2] Write players and visitors, who reach the Platform API only through `/api/v1` of the web application, in tests/load/src/player.ts and tests/load/src/visitors.ts (`req:platform-quality/fr-006#1`) (tag)
- [ ] T021 [US2] Write samples and limits in tests/load/src/samples.ts and tests/load/src/limits.ts (`req:platform-quality/fr-007#1`) (tag)
- [ ] T022 [US2] Count errors and refusals, and read use, memory and restarts from Docker in tests/load/src/resources.ts (`req:platform-quality/fr-008#1`) (tag)
- [ ] T023 [US2] Write ramp, steady time, burst, kill and recovery in tests/load/src/phases.ts (`req:platform-quality/fr-009#1`, `req:platform-quality/fr-010#1`) (tag)
- [ ] T060 [US2] Write the extra players and the guests with their network addresses in tests/load/src/overload.ts and tests/load/src/phases.ts (`req:platform-quality/fr-021#1`) (tag)
- [ ] T024 [US2] Compare sessions, ledger and balances in tests/load/src/reconcile.ts (`req:platform-quality/sc-001#1`)
- [ ] T025 [US2] Write verdict, report and command in tests/load/src/verdict.ts, tests/load/src/report.ts and tests/load/src/main.ts (`req:platform-quality/fr-011#1`) (tag)

- [x] T061 [P] [US2] Test a deployment, a rollback and a restart of the API without Valkey with stand-ins that answer each health address on its own in tests/infrastructure/src/without-store.test.ts and tests/infrastructure/src/stand-ins.ts, and the case "The database is down during a release of the backend" (test:platform-quality/fr-022-database). Main case: "The backend is released and returned while the ephemeral store is down" (test:platform-quality/fr-022) (`req:platform-quality/fr-022#1`) (tag)
- [x] T062 [US2] Add `/health/serving` as in contracts/container-check.md in apps/api/src/modules/health/serving.ts and apps/api/src/modules/health/routes.ts with a test in apps/api/src/modules/health/serving.test.ts, use it in infrastructure/stacks/api.yaml, give each container beside the stores a fixed address in infrastructure/stacks/{api,jobs,migrations,task}.yaml, and describe it in docs/infrastructure/deployment.md (depends on T061) (`req:platform-quality/fr-022#1`) (tag)

**Checkpoint**: Small runs pass. The full run waits for the reference environment.

## Phase 5: User Story 3 - Judge the economy before players do (P2)

**Goal**: A report about seasons of thousands of players. **Independent test**: run it twice with one seed and compare.

- [ ] T065 [US3] Add the package tests/simulation/package.json with its settings, the source `simulation`, its part of `test:quality`, and the command `quality:simulation`
- [ ] T026 [P] [US3] Test shares, habits, achievements and tournaments of the profiles in tests/simulation/src/day.test.ts, and the case "A player with 9 beads and a used refill wants to play" (test:platform-quality/fr-017-broke). Main case: "Simulated players follow the shares and habits of their profiles" (test:platform-quality/fr-017) (`req:platform-quality/fr-017#1`) (tag)
- [ ] T027 [P] [US3] Test that one scripted player has the same values in the simulation and on the platform after each of 35 days in tests/integration/src/simulation-agreement.test.ts. Main case: "A scripted player has the same values in the simulation and on the platform" (test:platform-quality/fr-018) (`req:platform-quality/fr-018#1`) (tag)
- [ ] T028 [P] [US3] Test each limit, and a payout that is ten times too high, in tests/simulation/src/measures.test.ts, and the case "Nine of ten seeds meet a limit" (test:platform-quality/fr-019-seed). Main case: "The report shows every measure with its limit, and a far too high payout fails" (test:platform-quality/fr-019) (`req:platform-quality/fr-019#1`) (tag)
- [ ] T029 [P] [US3] Test that a number that breaks a limit is named and that a paying exploitation fails in tests/simulation/src/variants.test.ts. Main case: "A number whose change breaks a limit is named, and an exploitation that pays fails" (test:platform-quality/fr-020) (`req:platform-quality/fr-020#1`) (tag)
- [ ] T030 [P] [US3] Test equal reports for equal seeds in tests/simulation/src/report.test.ts. Main case: "Two simulations with the same seed have equal reports" (test:platform-quality/sc-002) (`req:platform-quality/sc-002#1`) (tag)
- [ ] T031 [US3] Export the pure functions of the modules in apps/api/src/rules.ts and apps/api/package.json, and keep the book of the simulation in tests/simulation/src/book.ts (`req:platform-quality/fr-018#1`) (tag)
- [ ] T032 [US3] Write profiles, random numbers, days and seasons in tests/simulation/src/profiles.ts, tests/simulation/src/random.ts, tests/simulation/src/day.ts and tests/simulation/src/season.ts (`req:platform-quality/fr-017#1`) (tag)
- [ ] T033 [US3] Play each game with its three reference players in tests/simulation/src/reference-games.ts (`req:platform-quality/fr-019#1`)
- [ ] T034 [US3] Write measures, limits and report in tests/simulation/src/measures.ts, tests/simulation/src/limits.ts and tests/simulation/src/report.ts (`req:platform-quality/fr-019#1`) (tag)
- [ ] T035 [US3] Write changed numbers and exploitations in tests/simulation/src/variants.ts (`req:platform-quality/fr-020#1`) (tag)
- [ ] T036 [US3] Run seeds and variants in worker threads in tests/simulation/src/worker.ts and tests/simulation/src/main.ts
- [ ] T037 [US3] Run the full simulation once, and report each broken limit to the owner without changing a limit or a number

- [ ] T063 [US3] Propose one changed number with its effect for each broken limit or paying exploitation in docs/design/economy.md. After the decision of the owner, change the requirement of the feature that owns the number with its revision, its code and its tests, let docs/design/economy.md follow, and run the full simulation again until every limit is met or accepted by the owner (depends on T037) (`req:platform-quality/fr-019#1`, `req:platform-quality/fr-020#1`)

**Checkpoint**: Every limit of the economy is met, or the owner accepted it in writing.

## Phase 6: User Story 4 - Keep pages fast (P2)

**Goal**: A page above its budget is noticed before a release. **Independent test**: add a large script and read the failure.

- [x] T066 [US4] Add the package tests/pages/package.json with its settings and `lighthouse`, the source `pages`, its part of `test:quality`, and the commands `quality:pages` and `quality:scripts`
- [x] T038 [P] [US4] Test each budget with prepared results in tests/pages/src/verdict.test.ts, and the case "One of five runs of the lobby takes 6 seconds" (test:platform-quality/fr-012-median). Main case: "A page above one of its budgets fails with page, measure, budget and value" (test:platform-quality/fr-012) (`req:platform-quality/fr-012#1`) (tag)
- [x] T039 [P] [US4] Test the case "A new page has no type" (test:platform-quality/fr-012-unassigned) with the generated routes in apps/web/src/features/web-vitals/page-type.test.ts (`req:platform-quality/fr-012#1`)
- [x] T040 [P] [US4] Test a page above its script budget with a prepared build in tests/pages/src/scripts.test.ts. Main case: "A page with too many scripts fails with page, budget and size" (test:platform-quality/fr-013) (`req:platform-quality/fr-013#1`) (tag)
- [x] T041 [P] [US4] Give each route its type in apps/web/src/features/web-vitals/page-type.ts (depends on T039)
- [x] T042 [US4] Prepare content, measure five times and judge in tests/pages/src/content.ts, tests/pages/src/measure.ts, tests/pages/src/budgets.ts, tests/pages/src/verdict.ts and tests/pages/src/main.ts (`req:platform-quality/fr-012#1`) (tag)
- [x] T043 [US4] Add up the scripts of each page in tests/pages/src/scripts.ts, and run it after the build in .github/workflows/ci.yml (`req:platform-quality/fr-013#1`) (tag)

**Checkpoint**: Script budgets stop a pull request, and the laboratory runs on demand.

## Phase 7: User Story 5 - See how real visitors experience pages (P3)

**Goal**: Values of real visits without data about visitors. **Independent test**: send known values and compare the report.

- [x] T044 [P] [US5] Test the message of a visit in tests/e2e/src/web-vitals.spec.ts, and the cases "A visitor leaves before any interaction" (test:platform-quality/fr-014-partial) and "The collection answers with an error" (test:platform-quality/fr-014-failure). Main case: "A visit is measured, and its values are counted once" (test:platform-quality/fr-014) (`req:platform-quality/fr-014#1`) (tag)
- [x] T045 [P] [US5] Test counting, columns, refused messages and the deletion after 90 days in tests/integration/src/web-vitals.test.ts, and the case "A sender sends 61 messages in a minute" (test:platform-quality/fr-014-rate). Main case: "A stored measurement has nothing about the visitor and is gone after 90 days" (test:platform-quality/fr-015) (`req:platform-quality/fr-015#1`) (tag)
- [x] T046 [P] [US5] Test ranges, 28 complete days and exact verdicts in tests/integration/src/web-vitals-report.test.ts, and the case "A type of page has 199 values in 28 days" (test:platform-quality/fr-016-few). Main case: "The operator gets the 75th percentile and an exact verdict" (test:platform-quality/fr-016) (`req:platform-quality/fr-016#1`) (tag)
- [x] T047 [P] [US5] Write the schema and the ranges in packages/contracts/src/web-vitals.ts and packages/contracts/src/index.ts
- [x] T048 [US5] Create the table `web_vital_count` as in data-model.md in packages/database/src/migrations/<next>-web-vitals.ts, packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T049 [US5] Count values and delete old ones in apps/api/src/modules/web-vitals/count-values.ts and apps/api/src/modules/web-vitals/delete-old.ts (`req:platform-quality/fr-015#1`) (tag)
- [x] T050 [US5] Accept, limit and refuse messages in apps/api/src/modules/web-vitals/routes.ts and apps/api/src/modules/web-vitals/message-rate.ts, and connect the module in apps/api/src/app.ts and apps/api/src/main.ts (`req:platform-quality/fr-014#1`)
- [x] T051 [US5] Add `web-vitals` to pnpm-workspace.yaml, measure and send in apps/web/src/features/web-vitals/measure.ts and apps/web/src/features/web-vitals/collect-visit.ts, and start it in apps/web/src/client.tsx (depends on T041) (`req:platform-quality/fr-014#1`) (tag)
- [x] T052 [US5] Write the report in infrastructure/jobs/src/web-vitals.ts and infrastructure/jobs/src/main.ts, and the operation in infrastructure/operations/src/web-vitals.ts, infrastructure/operations/src/commands.ts and package.json (`req:platform-quality/fr-016#1`) (tag)

**Checkpoint**: Real visits are counted, and an operator can read them.

## Phase 8: Polish

- [ ] T053 [P] Run everything at night in .github/workflows/nightly.yml, write the result `property` of the run with 5000 cases, add `test:quality` to .github/workflows/ci.yml, and test triggers, permissions and the missing secrets in tests/tooling/src/workflows.test.ts (`req:platform-quality/fr-001#1`)
- [ ] T054 [P] Describe layers, commands, evidence before a release and the correction of the model in docs/quality.md, and link it from AGENTS.md, CONTRIBUTING.md and docs/infrastructure/deployment.md
- [ ] T055 [P] Add the new technologies to .specify/memory/stack.md, and the packages to docs/architecture/overview.md
- [ ] T056 Follow quickstart.md, and measure how much longer the checks of a pull request take
- [ ] T057 Run the full load test on the reference environment, and keep its report with the release
- [ ] T058 Run `pnpm verify`, `specknit lint` and `specknit trace` until each exits 0

## Dependencies

- Phase 1 and 2 come first. T064, T065 and T066 come first in their phases. The five stories do not wait for each other, except that T051 uses the types of pages from T041.
- Story 1 starts with 008 and grows with every feature that moves value. T039 and T041 start with the pages of 005, and each later page adds its type.
- T061 and T062 need no other feature and can come before the first release with 003. T059 needs the limits of 007 and 022. Story 2 needs the Game Server and three games. Story 3 needs all rules of the economy.
- T037, T063 and T057 need finished features, T063 also a decision of the owner, and T057 also the reference environment.

## Parallel work

- T003, T004 and T007 are in different packages. So are the tests at the start of each story.
- Stories 4 and 5 need no game and can be built while the economy is under construction.

## Smallest useful delivery

Phases 1 and 2 with story 1 for the wallet and the game sessions. After that, each rule of value is checked from its first day.

## Tags that are still to be set

The evidence for a release exists, but nothing runs at night yet, and the layers for load, simulation and pages have no runs. The tags of FR-001 follow with T053:

| Tag | Place |
|---|---|
| `impl:platform-quality/fr-001` | `judgeLayers` in tests/evidence/src/evidence.ts |
| `test:platform-quality/fr-001` | "is complete if each layer has a passed result for the commit" in tests/tooling/src/evidence.test.ts |
| `test:platform-quality/fr-001-missing` | "fails if a run stopped without a report, or never began" in tests/tooling/src/evidence.test.ts |
| `test:platform-quality/fr-001-outdated` | "does not count a result after something that it checked has changed" in tests/tooling/src/evidence.test.ts |
