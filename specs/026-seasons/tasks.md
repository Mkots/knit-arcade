---

description: "Tasks of seasons"

---

# Tasks: Seasons

**Input**: Design documents from `specs/026-seasons/`

**Tests**: Written before the code of their story, and they fail first. A tag exists once, at the place marked with `(tag)`.

`[P]` has no order with its neighbours. `(depends on …)` names what the order does not show. Paths marked `<next>` get the next free number of a migration.

## Prerequisites

| Feature | What is needed | Kind | Earlier start with |
|---|---|---|---|
| 003-player-identity | Accounts, `AccountParticipant`, sign-in for the past seasons, `blockedAccounts` for stage B | development for the participant, runtime otherwise | Accounts put into the database, a function that returns blocked accounts |
| 025-app-shell | States of sections, catalog of texts | development of the page | None. User story 4 waits |
| 023-content-management | Endpoint for definitions, proof of the administrator | runtime of user story 5 | Tests call `applyDefinition` directly |
| 024-lobby-content | `cache-policy.ts`, `listing.ts`, `describe-page.ts` | development of the last two tasks of user story 4 | The page works without them, is not stored and not listed |
| 007-game-sessions | `hasOpenSessions`, `publish` and `hasPendingEvents` | stage B, runtime. The table of the outbox for development | Conditions made by the test |
| 011-progression | `SeasonStandings`, `LevelTracks` | stage B, runtime | Standings made by the test. A list of known tracks |
| 016-leaderboards | The pure function `seasonOrder`, which exists, as does the schema of `season.finalized` | stage B, runtime | Not needed any more |
| 021-tournaments | `hasOpenTournaments` | stage B, runtime | A condition made by the test |
| 009, 012, 014, 015 | Their modules, for the composed test | stage B, last test only | None |
| Owner, accepted on 2026-12-27 | Acceptance of ADR-0030, ADR-0033, ADR-0034, ADR-0036 and ADR-0037 | development | None |

## Stages

**Stage A** is phases 1 and 2 and the user stories 1, 3, 4 and 5: T001 to T009 and T025 to T047. It needs neither 011-progression nor 021-tournaments, and both can start with it. It is built.

**Stage B** is user story 2: T010 to T024. T010 to T021 only use the interfaces of this feature. T022 puts it together and waits for 007, 011, 016 and 021. T023 also waits for 009, 012, 014 and 015.

Stage A can be released before stage B, but not over the end of a month: without the closing, every multiplier stays at 1000 and no season gets a result. A closing that comes later makes up for it. T023 also has the main test of FR-003, because it needs real sessions.

## Phase 1: Setup

- [x] T001 [P] Add the Zod schemas of contracts/http-api.md and contracts/season-definition.md in packages/contracts/src/season.ts and export them in packages/contracts/src/index.ts
- [x] T002 [P] Create `season`, `season_definition` and `season_result` with its trigger as in data-model.md in packages/database/src/migrations/<next>-seasons.ts, list it in packages/database/src/migrate.ts, and generate packages/database/src/generated/types.ts (`req:seasons/fr-010#1` (tag)). The tag is still to be set above `protectResults` with T013, which has both tests

## Phase 2: Foundational

The calendar. Everything that has a season needs it.

- [x] T003 Create the fixture with a clock, seasons, standings and conditions in tests/integration/src/season-fixture.ts. Standings and conditions are added to it with T010
- [x] T004 [P] Test "Months of 28, 29, 30 and 31 days start and end at midnight UTC" as `test:seasons/fr-001`, "Charge at 23:59:59.999 and charge at 00:00:00.000 belong to different seasons" as `test:seasons/fr-002`, "Tournament that ends on 1 February at 00:00:00.000" as `test:seasons/fr-002-tournament` in apps/api/src/modules/seasons/calendar.test.ts. With the property that each instant is in exactly one season (`req:seasons/fr-001#1` (tag), `req:seasons/fr-002#1` (tag))
- [x] T005 Implement `seasonOf`, `boundsOf`, `seasonBefore` and `seasonAfter` in apps/api/src/modules/seasons/calendar.ts (`req:seasons/fr-001#1` (tag), `req:seasons/fr-002#1` (tag))
- [x] T006 Return the definition in force or the defaults with `definitionOf` and `runningSeason` in apps/api/src/modules/seasons/definition.ts and export the module in apps/api/src/modules/seasons/index.ts (`req:seasons/fr-017#1` (tag))

**Checkpoint**: 009, 011, 014, 016 and 021 can use the calendar.

## Phase 3: User Story 1 - Start a new season with everybody (Priority: P1)

**Goal**: a season is in force from its first instant.

**Independent Test**: set the clock to both sides of a boundary and compare all data.

- [x] T007 [US1] Test "Backend stopped on 30 January and started on 2 February" as `test:seasons/fr-003-stopped` in tests/integration/src/season-start.test.ts (`req:seasons/fr-003#1`). The tag is still to be set above the first test of the file with T023, which has the main test
- [x] T008 [US1] Add missing seasons, and change nothing else, with `ensureSeasons` in apps/api/src/modules/seasons/ensure-seasons.ts (`req:seasons/fr-003#1` (tag), `req:seasons/fr-004#1` (tag)). Both tags are still to be set above `ensureSeasons` with T023
- [x] T009 [US1] Call `ensureSeasons` before the server listens in apps/api/src/main.ts (`req:seasons/fr-003#1`)

## Phase 4: User Story 2 - Get the result that was earned (Priority: P1)

**Goal**: an ended season is finalized once, with everything that belongs to it. This is stage B.

**Independent Test**: end a month with one open condition after the other and complete them.

- [ ] T010 [US2] Test "Season waits for a session, a tournament and a consequence, one after the other" as `test:seasons/fr-005`, "Closing starts by itself within a minute" as `test:seasons/fr-006`, "Backend stopped from 20 January to 3 March" as `test:seasons/fr-006-order` in tests/integration/src/season-closing.test.ts (`req:seasons/fr-005#1` (tag), `req:seasons/fr-006#1` (tag))
- [ ] T011 [US2] Test "Each player with XP has level, XP and a place of their own" as `test:seasons/fr-007`, "Two players with 500 XP reached one second apart" as `test:seasons/fr-007-equal`, "Blocked player has a result without a place, and the next one moves up" as `test:seasons/fr-008` in tests/integration/src/season-closing.test.ts (`req:seasons/fr-007#1` (tag), `req:seasons/fr-008#1` (tag))
- [ ] T012 [US2] Test "Results, multipliers and announcement take effect together" as `test:seasons/fr-009`, "Two closings of January at the same time" as `test:seasons/fr-009-parallel`, "Season in which nobody got XP" as `test:seasons/fr-009-empty` in tests/integration/src/season-closing.test.ts (`req:seasons/fr-009#1` (tag))
- [ ] T013 [US2] Test "Change of a final result is refused, and the season is reported as finalized" as `test:seasons/fr-010`, "Account on place 2 of 3 deleted after the finalization" as `test:seasons/fr-010-deletion` in tests/integration/src/season-closing.test.ts (`req:seasons/fr-010#1` (tag))
- [ ] T014 [P] [US2] Test "Consequence of January that fails for 61 minutes" as `test:seasons/fr-014` in tests/integration/src/season-alarm.test.ts (`req:seasons/fr-014#1` (tag))
- [ ] T015 [P] [US2] Test "Export has all results, and deletion removes them" as `test:seasons/fr-020`, "Account deleted while January is being closed" as `test:seasons/fr-020-race` in tests/integration/src/season-account.test.ts. Two connections (`req:seasons/fr-020#1` (tag))
- [ ] T016 [P] [US2] Test "Season is finalized 20 minutes after its end at the latest" as `test:seasons/sc-001`, "Season with 10 000 players is finalized within 60 seconds" as `test:seasons/sc-002`, "Closing stopped after each step leads to the same results" as `test:seasons/sc-003` in tests/integration/src/season-closing-limits.test.ts. A clock of the test for the first one, 10 000 rows for the second one, an error after each step for the third one (`req:seasons/sc-001#1` (tag), `req:seasons/sc-002#1` (tag), `req:seasons/sc-003#1` (tag))
- [ ] T017 [US2] Define `ClosingCondition`, `SeasonStandings` and `SeasonOrder` in apps/api/src/modules/seasons/conditions.ts (`req:seasons/fr-005#1`, `req:seasons/fr-007#1`)
- [ ] T018 [P] [US2] Implement the transaction of plan.md#closing in apps/api/src/modules/seasons/close-season.ts (`req:seasons/fr-007#1` (tag), `req:seasons/fr-008#1` (tag), `req:seasons/fr-009#1` (tag))
- [ ] T019 [P] [US2] Decide about the alarm, log it and report it in apps/api/src/modules/seasons/alarm.ts (`req:seasons/fr-014#1` (tag))
- [ ] T020 [P] [US2] Implement the `AccountParticipant` with the shared lock in apps/api/src/modules/seasons/account.ts (`req:seasons/fr-020#1` (tag))
- [ ] T021 [US2] Implement the passes with the order of the conditions and of the seasons in apps/api/src/modules/seasons/closing-loop.ts (`req:seasons/fr-005#1` (tag), `req:seasons/fr-006#1` (tag)). The passes also call `ensureSeasons`, which until then only runs at the start of the backend and before a definition
- [ ] T022 [US2] Pass conditions, standings, order and the participant of the account in apps/api/src/app.ts, and start and stop the loop in apps/api/src/main.ts (depends on T009) (`req:seasons/fr-005#1`, `req:seasons/fr-006#1`, `req:seasons/fr-020#1`)
- [ ] T023 [US2] Test "Player starts and settles a session in February while January is open" as `test:seasons/fr-003`, "Change of the season resets level, XP and place and nothing else" as `test:seasons/fr-004`, "Charge at 23:59:59.900 that is stored at 00:00:00.200" as `test:seasons/fr-005-charge`, "Achievement of January that is noticed at 00:05 on 1 February" as `test:seasons/fr-005-chain` in tests/integration/src/season-composed.test.ts. With the real modules. The second one compares every table of the schema before and after the boundary (`req:seasons/fr-003#1` (tag), `req:seasons/fr-004#1` (tag), `req:seasons/fr-005#1`)
- [ ] T024 [US2] Say how to find and repair the cause of each condition in docs/infrastructure/deployment.md (`req:seasons/fr-014#1`)

**Checkpoint**: a month can end without a person.

## Phase 5: User Story 3 - Benefit from the level reached (Priority: P1)

**Goal**: the multiplier follows from the result of the season before. The tests put results into the database, so the closing is not needed.

**Independent Test**: finalize a season with known levels and ask for the multipliers.

- [x] T025 [P] [US3] Test "Levels 1, 21, 50, 51 and 60 give 1000, 1200, 1490, 1500 and 1500" as `test:seasons/fr-011` in apps/api/src/modules/seasons/multiplier-of-level.test.ts (`req:seasons/fr-011#1` (tag))
- [x] T026 [P] [US3] Test "First season of the platform has final multipliers of 1000" as `test:seasons/fr-012`, "Level 40 in January, no XP in February, session in March" as `test:seasons/fr-012-gap`, "Multiplier is 1000 and not final until the season before is finalized" as `test:seasons/fr-013` in tests/integration/src/season-multiplier.test.ts. One moment for all players, with two connections (`req:seasons/fr-012#1` (tag), `req:seasons/fr-013#1` (tag))
- [x] T027 [P] [US3] Implement `multiplierOfLevel` in apps/api/src/modules/seasons/multiplier-of-level.ts (`req:seasons/fr-011#1` (tag))
- [x] T028 [P] [US3] Implement `seasonResults`, `isFinalized` and `seasonState` in apps/api/src/modules/seasons/results.ts (`req:seasons/fr-010#1`, `req:seasons/fr-011#1`). The list of a player is in apps/api/src/modules/seasons/past-seasons.ts
- [x] T029 [US3] Implement `loyaltyMultiplier` with the shared lock in apps/api/src/modules/seasons/loyalty-multiplier.ts (`req:seasons/fr-012#1` (tag), `req:seasons/fr-013#1` (tag))

## Phase 6: User Story 4 - Know what the season is about (Priority: P2)

**Goal**: a page about the running season and the past ones of a player.

**Independent Test**: open it as a guest and as a player with two past seasons.

- [x] T030 [US4] Test "Season without a definition has its month as name and the default theme" as `test:seasons/fr-017`, "Guest gets no list, and nobody reads that of another player" as `test:seasons/fr-019-guest` in tests/integration/src/season-api.test.ts (`req:seasons/fr-017#1` (tag), `req:seasons/fr-019#1`)
- [x] T031 [US4] Test "Guest sees name, end, time left, and what starts again and what stays" as `test:seasons/fr-018`, "Page shows placeholders while it waits" as `test:seasons/fr-018-loading`, "Page works with the keyboard alone" as `test:seasons/fr-018-keyboard`, "Page fits a phone and a width of 320 pixels" as `test:seasons/fr-018-phone` in tests/e2e/src/season-page.spec.ts. With axe, and a width of 320 pixels (`req:seasons/fr-018#1` (tag))
- [x] T032 [US4] Test "Player sees two past seasons with level, XP, place and multiplier" as `test:seasons/fr-019`, "Player without a past season, or while the last one is counted, is told so" as `test:seasons/fr-019-empty`, "Failed list offers a repeat, and the running season stays" as `test:seasons/fr-019-failure` in tests/e2e/src/season-page.spec.ts (`req:seasons/fr-019#1` (tag))
- [x] T033 [P] [US4] Test "Guest opens the page 10 seconds before the end of the season" as `test:seasons/fr-021-end` in apps/web/src/features/season/page-age.test.ts. Ends in 65, 64, 10, 5 and 0 seconds (`req:seasons/fr-021#1`). Follows with T041
- [x] T034 [US4] Test "Page has title, description and canonical address of the running season before any script" as `test:seasons/fr-021`, "Page from a copy that is 40 seconds old" as `test:seasons/fr-021-copy`, "Running season cannot be read" as `test:seasons/fr-021-failure` in tests/e2e/src/season-page.spec.ts. The first one reads the answer without a browser. The second one replaces the answer of `/api/v1/season` with a later clock (`req:seasons/fr-021#1` (tag)). Follows with T042
- [x] T035 [US4] Serve the running season and the results of the signed-in player, with the texts for `locale`, in apps/api/src/modules/seasons/routes.ts, and add them in apps/api/src/main.ts (depends on T027, T028) (`req:seasons/fr-019#1` (tag), `req:seasons/fr-017#1`, `req:seasons/fr-018#1`)
- [x] T036 [US4] Add the texts of the page to the catalog in apps/web/src/texts/season.ts (`req:seasons/fr-018#1`)
- [x] T037 [P] [US4] Show name, theme, end, time left and both lists in apps/web/src/features/season/running-season.tsx (`req:seasons/fr-018#1` (tag))
- [x] T038 [P] [US4] Show the past seasons with their states in apps/web/src/features/season/past-seasons.tsx (`req:seasons/fr-019#1`)
- [x] T039 [US4] Put both together, and read the season again when the page has started, in apps/web/src/routes/season.tsx (`req:seasons/fr-018#1`, `req:seasons/fr-019#1`)
- [x] T040 [US4] Link `/season` from the rankings in apps/web/src/routes/rankings.tsx (`req:seasons/fr-018#1`)
- [x] T041 [US4] Calculate how long a page may be stored in apps/web/src/features/season/page-age.ts, and mark the route as shareable with this number in apps/web/src/routes/season.tsx (`req:seasons/fr-021#1`)
- [x] T042 [US4] Build title, description and canonical address with apps/web/src/features/search-engines/describe-page.ts, list the route in apps/web/src/features/search-engines/listing.ts, and answer 503 without a season, in apps/web/src/routes/season.tsx (`req:seasons/fr-021#1` (tag))

## Phase 7: User Story 5 - Give a season its character (Priority: P3)

**Goal**: administrators prepare name, description, theme and level track.

**Independent Test**: publish a definition for the next season and leave out the one after it.

- [x] T043 [P] [US5] Test "Administrator publishes a definition, and an unknown field is refused" as `test:seasons/fr-015` in tests/contract/src/season-definition.test.ts (`req:seasons/fr-015#1` (tag))
- [x] T044 [P] [US5] Test "Second definition for 2027-02" as `test:seasons/fr-015-second`, "Name and theme change during the season" as `test:seasons/fr-016`, "Level track changed 59 seconds before the start" as `test:seasons/fr-016-minute`, "First definition of a running season with a level track" as `test:seasons/fr-016-late` in tests/integration/src/season-definition.test.ts (`req:seasons/fr-016#1` (tag), `req:seasons/fr-015#1`)
- [x] T045 [US5] Check what the schema cannot, with every reason of the module in contracts/season-definition.md and with `LevelTracks` as an argument, in apps/api/src/modules/seasons/check-definition.ts (`req:seasons/fr-015#1` (tag))
- [x] T046 [US5] Implement `applyDefinition` with `withdrawable: false` and `levelTrackInUse` in apps/api/src/modules/seasons/definition.ts (`req:seasons/fr-016#1` (tag))
- [x] T047 [US5] Register the kind `season` for definitions in apps/api/src/main.ts (`req:seasons/fr-015#1`)

## Phase 8: Polish

- [x] T048 [P] Describe the module and its state in docs/architecture/overview.md and docs/roadmap.md
- [ ] T049 [P] Follow quickstart.md and correct specs/026-seasons/quickstart.md where it differs. It is up to date for stage A, but was not followed by hand
- [ ] T050 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature seasons`, and expect all three to pass

## Dependencies and order

Setup, then Foundational, then the stories. The stories do not wait for each other, except for the changes in `apps/api/src/main.ts`, which follow the one of story 1, and for the results of story 3 that the page needs.

**In parallel**: T001 and T002. Stories 1, 3 and 5 by different people. In story 2: T014, T015 and T016, then T018, T019 and T020.

**Smallest useful delivery**: phases 1 and 2 with user stories 1 and 3. With it, sessions can be settled and stitches granted. Story 2 has to follow before the end of the first month.
