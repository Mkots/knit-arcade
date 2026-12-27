# Tasks: Achievements

**Input**: Design documents from `/specs/012-achievements/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task, and every scenario is quoted by the task that tests it.

## Prerequisites

Everything below exists except for 013 and the publisher of 021, `tournament.finalized`. Until 021 is there, the two metrics about tournaments stay at 0. The records that plan.md names are accepted.

| Feature | What is needed | Kind | Earlier start |
|---|---|---|---|
| 003 player-identity | `lockAccount`, `requireActiveAccount`, `AccountParticipant`, sign-in session at the API | runtime | An account table with the identifier and the state is enough for phases 1 to 3 |
| 007 game-sessions | Settlement, outbox with consumers and `accountsOf`, `hasPendingEvents`, `game_session.settled` | runtime | A table of events with the envelope of the contract, filled by the fixtures |
| 008 wallet, 014 daily-rewards | `grantBundle` with stitches and boosters | runtime | A function with the same signature that stores the key and the content. Phase 3 is only finished with the real one |
| 011 progression | `awardXp`, `level.reached` with its cause, `XP_AMOUNTS` | runtime | A function with the same signature |
| 005 game-catalog | `publishedGames`, `gameTitles`, the page of a game | runtime | A list of games in the fixtures. Without the page, only `/rewards` shows the list |
| 021 tournaments | `tournament.finalized` | runtime | Events of the fixtures. The two metrics stay at 0 until then |
| 026 seasons | `seasonOf` | runtime | None needed, it is a pure function |
| 006 game-integration, 014 daily-rewards, 025 app-shell | Result of a session that reads and places the news by its schedule, `/rewards`, states of sections, notices | runtime | A route in the tests that shows the components |
| 023 content-management | Path for definitions, start with shipped definitions | runtime | Tests call `applyDefinition` directly |
| 028 platform-quality | `fast-check` in the suites | development | The property test waits |

## Phase 1: Setup

**Purpose**: Shared schemas and data for tests.

- [x] T001 [P] Write the schemas of contracts/http-api.md in packages/contracts/src/achievements.ts, and export them from packages/contracts/src/index.ts
- [x] T002 [P] Write functions that create accounts, settled sessions, levels, finalized tournaments and stored definitions with a clock of the test in tests/integration/src/achievements-fixtures.ts

## Phase 2: Foundational

**Purpose**: The tables that every story needs.

- [x] T003 Create the four tables of data-model.md with their keys, checks and indexes in packages/database/src/migrations/0019-create-achievements.ts, packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T004 Write the queries for definitions, values, marks and tiers of one account in apps/api/src/modules/achievements/store.ts

## Phase 3: User Story 1 - Unlock a tier by playing (P1)

**Goal**: A settled session changes progress, unlocks tiers and pays them once. **Independent test**: settle 10 paid sessions with one stored achievement, and compare tier and reward.

- [x] T005 [P] [US1] Test the pure rules in apps/api/src/modules/achievements/rules.test.ts: "The thresholds are reached exactly, and one less is not enough" as `test:achievements/fr-001`, "Each of the seven values follows from sessions, levels and tournaments" as `test:achievements/fr-002` (`req:achievements/fr-001#1`, `req:achievements/fr-002#1`) (tag)
- [x] T006 [P] [US1] Test generated causes in random order with repetitions in apps/api/src/modules/achievements/rules.property.test.ts: "Any order and repetition of causes gives the same result" as `test:achievements/sc-001` (`req:achievements/sc-001#1`) (tag)
- [x] T007 [P] [US1] Test events through the outbox in tests/integration/src/achievements-processing.test.ts: "Refunded, open and demo sessions and cancelled tournaments change nothing" as `test:achievements/fr-003`, "A reached tier is unlocked and stays" as `test:achievements/fr-006`, "One session with a performance of 800 for the thresholds 500, 750 and 950" as `test:achievements/fr-006-several`, "Bronze, silver and gold pay their stitches, the booster and their XP" as `test:achievements/fr-007`, "Progress, tiers and rewards of a cause are stored together" as `test:achievements/fr-009` (`req:achievements/fr-003#1`, `req:achievements/fr-006#1`, `req:achievements/fr-007#1`, `req:achievements/fr-009#1`) (tag)
- [x] T008 [US1] Test repetition, failure and simultaneous events in tests/integration/src/achievements-processing.test.ts: "Two settled sessions of a player with 8 of 10 are processed at the same moment" as `test:achievements/fr-006-concurrent`, "Gold of one achievement leads to level 5, the bronze threshold of another one" as `test:achievements/fr-006-chain`, "The settlement of session 10 of 10 is delivered twice" as `test:achievements/fr-009-repeat`, "The XP of a tier is refused after its stitches were granted" as `test:achievements/fr-009-rollback` (`req:achievements/fr-006#1`, `req:achievements/fr-009#1`)
- [x] T009 [US1] Write metrics, tiers, rewards and the function `advance` in apps/api/src/modules/achievements/rules.ts (`req:achievements/fr-001#1`, `req:achievements/fr-002#1`, `req:achievements/fr-007#1`) (tag)
- [x] T010 [US1] Process one event for one account in one transaction, with the order of locks of plan.md, in apps/api/src/modules/achievements/consume-event.ts (`req:achievements/fr-003#1`, `req:achievements/fr-006#1`, `req:achievements/fr-009#1`) (tag)
- [x] T011 [US1] Export the consumer from apps/api/src/modules/achievements/index.ts, and register it for the three events in apps/api/src/main.ts (`req:achievements/fr-003#1`)

## Phase 4: User Story 2 - See goals and progress (P1)

**Goal**: Players and guests see goals, and players see news after a session. **Independent test**: open the list with stored progress and as a guest.

- [x] T012 [P] [US2] Test the answers of the API in tests/integration/src/achievements-list.test.ts: "A player gets values, tiers, rewards and ends, also for one game" as `test:achievements/fr-014`, "No achievement is published" as `test:achievements/fr-014-empty`, "The game of an achievement with an unlocked bronze tier is hidden" as `test:achievements/fr-014-hidden`, "The profile gets only the highest tier of each achievement" as `test:achievements/fr-019` (`req:achievements/fr-014#1`, `req:achievements/fr-019#1`) (tag)
- [x] T013 [P] [US2] Test that the news announce each entry of their props once and show nothing without one in tests/e2e/src/result-time.spec.ts, because components have no unit tests: "The settlement is processed 12 seconds after it was stored" as `test:achievements/fr-016-late` (`req:achievements/fr-016#1`)
- [x] T014 [P] [US2] Test the pages in both projects, with axe in tests/e2e/src/achievements.spec.ts, and the news in tests/e2e/src/result-time.spec.ts: "A player reads the list on the page of rewards" as `test:achievements/fr-014-page`, "The section waits for its data and then shows it" as `test:achievements/fr-014-loading`, "The list is read and narrowed with the keyboard alone" as `test:achievements/fr-014-keyboard`, "The list fits a phone without scrolling sideways" as `test:achievements/fr-014-phone`, "A new tier is named and announced with the result of the session" as `test:achievements/fr-016`, "A guest sees goals without progress and a way to sign in" as `test:achievements/fr-017` (`req:achievements/fr-016#1`, `req:achievements/fr-017#1`) (tag) (`req:achievements/fr-014#1`)
- [x] T015 [US2] Write the list for players and guests, and `highestTiers`, in apps/api/src/modules/achievements/list-achievements.ts and apps/api/src/modules/achievements/index.ts (depends on T011) (`req:achievements/fr-014#1`, `req:achievements/fr-019#1`) (tag)
- [x] T016 [US2] Offer GET /v1/achievements with its parameters, errors and headers in apps/api/src/modules/achievements/routes.ts, and mount it in apps/api/src/main.ts (`req:achievements/fr-014#1`, `req:achievements/fr-017#1`)
- [x] T017 [US2] Write the queries, texts, list and card, with the way to sign in for guests, in apps/web/src/features/achievements/achievement-queries.ts, apps/web/src/texts/achievements.ts, apps/web/src/features/achievements/achievement-list.tsx and apps/web/src/features/achievements/achievement-card.tsx (`req:achievements/fr-017#1`) (tag)
- [x] T018 [US2] Write the news with their live region, which take their entries as props, in apps/web/src/features/achievements/achievement-news.tsx, and read them by the shared schedule in apps/web/src/features/play/result-news.tsx (`req:achievements/fr-016#1`) (tag)
- [x] T019 [US2] Show the list in apps/web/src/routes/rewards.tsx and apps/web/src/features/game-catalog/game-sections.tsx (`req:achievements/fr-014#1`)

## Phase 5: User Story 3 - Earn seasonal and time-limited achievements (P2)

**Goal**: Achievements start again each season or end with their window. **Independent test**: move the clock over both ends, and settle one session on each side.

- [x] T020 [P] [US3] Test the keys of periods in apps/api/src/modules/achievements/periods.test.ts: "A seasonal achievement starts again, a permanent one goes on" as `test:achievements/fr-004` (`req:achievements/fr-004#1`) (tag)
- [x] T021 [P] [US3] Test causes around the ends of seasons and windows in tests/integration/src/achievements-periods.test.ts: "Session, level and tournament count for the period of their cause" as `test:achievements/fr-005`, "A session charged on 31 January at 23:58 is settled on 1 February at 00:05" as `test:achievements/fr-005-season`, "A tournament ends on 1 February at 00:00, together with a window" as `test:achievements/fr-005-tournament`, "A window without a tier ended 30 days and one second ago" as `test:achievements/fr-015` (`req:achievements/fr-005#1`, `req:achievements/fr-015#1`) (tag)
- [x] T022 [US3] Add `periodOf` for seasons and windows, and use the instant of the cause, in apps/api/src/modules/achievements/rules.ts (depends on T011) (`req:achievements/fr-004#1`, `req:achievements/fr-005#1`) (tag)
- [x] T023 [US3] Add ended seasons and windows to apps/api/src/modules/achievements/list-achievements.ts, and mark them in apps/web/src/features/achievements/achievement-card.tsx (depends on T019) (`req:achievements/fr-015#1`) (tag)
- [x] T024 [US3] Remove values and marks 62 days after the end of their period, but not while `hasPendingEvents` is true for it, in apps/api/src/modules/achievements/remove-old-progress.ts, start it hourly in apps/api/src/main.ts, and test it in tests/integration/src/achievements-periods.test.ts (`req:achievements/fr-015#1`)

## Phase 6: User Story 4 - Publish an achievement safely (P2)

**Goal**: Definitions are checked, limited and fixed, and the first set is there. **Independent test**: send valid and invalid definitions, and compare answers and list.

- [x] T025 [P] [US4] Test documents and reasons of refusal in tests/integration/src/achievements-definitions.test.ts, with the real database behind the checks: "The thresholds are 10, 10 and 20" as `test:achievements/fr-010`, "Gold in all achievements of a season gives 8400 stitches and 6 boosters" as `test:achievements/sc-002` (`req:achievements/fr-010#1`, `req:achievements/sc-002#1`) (tag)
- [x] T026 [P] [US4] Test versions, limits, withdrawal, the start of counting and the first set in tests/integration/src/achievements-definitions.test.ts: "Counting starts with the first acceptance, and a new text does not start it again" as `test:achievements/fr-008`, "A session charged one second before the acceptance is settled after it" as `test:achievements/fr-008-before`, "The 31st permanent and the seventh other achievement of a season are refused" as `test:achievements/fr-011`, "A seventh achievement for a season in which one of six was withdrawn" as `test:achievements/fr-011-withdrawn`, "A new text is accepted, and a new threshold is refused" as `test:achievements/fr-012`, "A withdrawn achievement disappears, and its unlocked tiers stay" as `test:achievements/fr-013`, "An achievement is withdrawn while a session is open" as `test:achievements/fr-013-open`, "The ten first achievements are there after the start" as `test:achievements/fr-020` (`req:achievements/fr-008#1`, `req:achievements/fr-011#1`, `req:achievements/fr-012#1`, `req:achievements/fr-013#1`, `req:achievements/fr-020#1`) (tag)
- [x] T027 [US4] Write the document, its checks and `applyDefinition` for the kind `achievement` in apps/api/src/modules/achievements/definition.ts, and register it in apps/api/src/definition-modules.ts (depends on T022) (`req:achievements/fr-010#1`, `req:achievements/fr-011#1`, `req:achievements/fr-012#1`, `req:achievements/fr-013#1`) (tag)
- [x] T028 [US4] Leave out causes before `counts_from` and settlements after `withdrawn_at` in apps/api/src/modules/achievements/rules.ts (`req:achievements/fr-008#1`) (tag) (`req:achievements/fr-013#1`)
- [x] T029 [US4] Write the ten achievements with fixed identifiers as shipped definitions in apps/api/src/modules/achievements/first-set.ts, and pass them with the kind in apps/api/src/modules/achievements/definition.ts (`req:achievements/fr-020#1`) (tag)

## Phase 7: Data of an account

**Purpose**: Export and deletion.

- [x] T030 Test export, deletion and late events in tests/integration/src/achievements-account.test.ts: "Export and deletion of the account include achievements" as `test:achievements/fr-018`, "The account is deleted before its place in a tournament is processed" as `test:achievements/fr-018-late` (`req:achievements/fr-018#1`) (tag)
- [x] T031 Write the participant for export and deletion in apps/api/src/modules/achievements/account-participant.ts, and add it in apps/api/src/account-participants.ts (`req:achievements/fr-018#1`) (tag)

## Phase 8: Polish

**Purpose**: Documents and the complete check.

- [x] T032 Describe the module as built in docs/architecture/overview.md, and its tables in docs/architecture/data.md
- [ ] T033 Go through quickstart.md, and correct it where it differs
- [x] T034 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature achievements`, and expect all three to pass

## Dependencies and order

- Phase 1 and 2 come first. Story 1 needs nothing else.
- Story 2 reads what story 1 writes. Story 3 extends the rules of story 1 and the list of story 2. Story 4 extends the processing after story 3.
- Phases 7 and 8 wait for all stories.

**In parallel**: T005, T006 and T007. T012, T013 and T014. T025 and T026.

**Smallest useful delivery**: stories 1 and 2 with the permanent achievements of the first set. T029 belongs to story 4, so until then the definitions come from the fixtures and nothing is released.
