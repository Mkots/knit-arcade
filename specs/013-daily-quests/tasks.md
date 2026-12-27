# Tasks: Daily Quests

**Input**: Design documents from `/specs/013-daily-quests/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task, and every scenario is quoted by the task that tests it.

## Prerequisites

All of them exist. The table says what the feature builds on.

| Feature | What is needed | Kind | Earlier start |
|---|---|---|---|
| 003 player-identity | `lockAccount`, `requireActiveAccount`, `AccountParticipant`, sign-in session at the API | runtime | An account table with the identifier and the state is enough for phases 1 to 3 |
| 007 game-sessions | Settlement, outbox with consumers, `hasPendingEvents`, `game_session.settled`, `settledSessions` with `chargedFrom` and `chargedBefore` | runtime | A table of settled sessions and one of events, filled by the fixtures |
| 008 wallet, 014 daily-rewards | `grantBundle` with stitches | runtime | A function with the same signature that stores the key and the content. Phase 3 is only finished with the real one |
| 011 progression | `awardXp`, `XP_AMOUNTS` | runtime | A function with the same signature |
| 005 game-catalog | `publishedGames`, `gameTitles` | runtime | A list of games in the fixtures |
| 006 game-integration, 014 daily-rewards, 025 app-shell | Result of a session that reads and places the news by its schedule, `/rewards`, states of sections, dialogs, notices | runtime | A route in the tests that shows the components |
| 023 content-management | Path for definitions, start with shipped definitions | runtime | Tests call `applyDefinition` directly |
| 028 platform-quality | `fast-check` in the suites | development | The property test waits |

## Phase 1: Setup

**Purpose**: Shared schemas and data for tests.

- [x] T001 [P] Write the schemas of contracts/http-api.md in packages/contracts/src/daily-quests.ts, and export them from packages/contracts/src/index.ts
- [x] T002 [P] Write functions that create accounts, games and histories of settled sessions with a clock of the test in tests/integration/src/daily-quests-fixtures.ts

## Phase 2: Foundational

**Purpose**: The tables that every story needs.

- [x] T003 Create the three tables of data-model.md with their keys, checks and indexes in packages/database/src/migrations/0020-create-daily-quests.ts, packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T004 Write the queries for days, quests and templates in apps/api/src/modules/daily-quests/store.ts
- [x] T005 Write the six shipped documents and the texts of the fixed trio in apps/api/src/modules/daily-quests/default-templates.ts

## Phase 3: User Story 1 - Complete a quest by playing (P1)

**Goal**: Every player has the fixed trio, and a completed quest pays once. **Independent test**: settle sessions of a new account until all three are completed.

- [x] T006 [P] [US1] Test the pure rules in apps/api/src/modules/daily-quests/rules.test.ts: "A new player gets the fixed trio" as `test:daily-quests/fr-007`, "Progress is a number, a sum or the best result, and never above the target" as `test:daily-quests/fr-011` (`req:daily-quests/fr-007#1`, `req:daily-quests/fr-011#1`) (tag)
- [x] T007 [P] [US1] Test creation and answers of the API in tests/integration/src/daily-quests-day.test.ts: "A day has one easy, one medium and one hard quest of different kinds" as `test:daily-quests/fr-001`, "The quests of a day exist after the first request or the first session" as `test:daily-quests/fr-002`, "20 requests at the same moment ask for the quests of a new day" as `test:daily-quests/fr-002-concurrent`, "The first session of a day is settled after midnight, and nobody opened the quests" as `test:daily-quests/fr-002-late`, "A player gets quests, rewards, reasons and the end of the day" as `test:daily-quests/fr-017` (`req:daily-quests/fr-001#1`, `req:daily-quests/fr-002#1`, `req:daily-quests/fr-017#1`) (tag)
- [x] T008 [P] [US1] Test events through the outbox in tests/integration/src/daily-quests-progress.test.ts: "Refunded, open and demo sessions do not count, and one that was left early does" as `test:daily-quests/fr-010`, "One session fulfils all three quests" as `test:daily-quests/fr-011-together`, "Completed quests pay 60, 90 and 150 stitches and their XP" as `test:daily-quests/fr-012`, "A repeated report changes nothing" as `test:daily-quests/fr-013`, "The XP of a quest is refused after its stitches were granted" as `test:daily-quests/fr-013-rollback` (`req:daily-quests/fr-010#1`, `req:daily-quests/fr-012#1`, `req:daily-quests/fr-013#1`) (tag) (`req:daily-quests/fr-011#1`)
- [x] T009 [P] [US1] Test that the page stops asking for news and shows nothing without one in tests/e2e/src/daily-quests.spec.ts: "The settlement is processed 12 seconds after it was stored" as `test:daily-quests/fr-018-late` (`req:daily-quests/fr-018#1`)
- [x] T010 [P] [US1] Test the pages in both projects, with axe in tests/e2e/src/daily-quests.spec.ts: "A player reads the quests on the page of rewards", "The quests fit a phone without scrolling sideways" as `test:daily-quests/fr-017-page`, "The section waits for its data and then shows it" as `test:daily-quests/fr-017-page-loading`, "A guest sees an explanation and a way to sign in" as `test:daily-quests/fr-017-page-guest`, and "A completed quest is named and announced with the result of the session" as `test:daily-quests/fr-018` in tests/e2e/src/result-time.spec.ts, where a real Game Server runs (`req:daily-quests/fr-018#1`) (tag) (`req:daily-quests/fr-017#1`)
- [x] T011 [US1] Write the fixed trio, the progress and the rewards in apps/api/src/modules/daily-quests/rules.ts (`req:daily-quests/fr-007#1`, `req:daily-quests/fr-011#1`, `req:daily-quests/fr-012#1`) (tag)
- [x] T012 [US1] Write `ensureDay` and `advanceDay` in apps/api/src/modules/daily-quests/quest-day.ts (`req:daily-quests/fr-001#1`, `req:daily-quests/fr-002#1`, `req:daily-quests/fr-013#1`) (tag)
- [x] T013 [US1] Process `game_session.settled` in apps/api/src/modules/daily-quests/consume-event.ts, export the consumer from apps/api/src/modules/daily-quests/index.ts, and register it in apps/api/src/main.ts (`req:daily-quests/fr-010#1`) (tag)
- [x] T014 [US1] Offer GET /v1/quests with its parameter, errors and headers in apps/api/src/modules/daily-quests/routes.ts, and mount it in apps/api/src/main.ts (`req:daily-quests/fr-017#1`) (tag)
- [x] T015 [US1] Write the queries, texts, section and card, with the explanation for guests, in apps/web/src/features/daily-quests/queries.ts, apps/web/src/texts/daily-quests.ts, apps/web/src/features/daily-quests/quest-text.ts, apps/web/src/features/daily-quests/quest-section.tsx and apps/web/src/features/daily-quests/quest-card.tsx (`req:daily-quests/fr-017#1`)
- [x] T016 [US1] Write the news with their live region, which take their quests as props, in apps/web/src/features/daily-quests/quest-news.tsx, and read them after a settlement in apps/web/src/features/play/result-news.tsx (`req:daily-quests/fr-018#1`) (tag)
- [x] T017 [US1] Show the section in apps/web/src/routes/rewards.tsx (`req:daily-quests/fr-017#1`)

## Phase 4: User Story 2 - Get quests that fit (P1)

**Goal**: Kinds, games and targets follow from the last 14 days. **Independent test**: create histories with known medians, and compare the quests with the rules.

- [x] T018 [P] [US2] Test habits, targets, kinds and games in apps/api/src/modules/daily-quests/choice.test.ts: "The same player, day, history and games give the same quests" as `test:daily-quests/fr-003`, "Each possible kind is chosen about equally often" as `test:daily-quests/fr-004`, "Only one game is offered" as `test:daily-quests/fr-004-one-game`, "Every target follows the table" as `test:daily-quests/fr-005`, "Days with 2, 3, 4 and 6 sessions" as `test:daily-quests/fr-005-median`, "40 sessions a day with a performance of 1000 each" as `test:daily-quests/fr-005-limits`, "Favourite, rarely played and named game follow from the history" as `test:daily-quests/fr-006`, "4 and 5 settled sessions in the 14 days before" as `test:daily-quests/fr-007-boundary`, "The only offered game was never played, after 6 sessions of a withdrawn one" as `test:daily-quests/fr-007-fallback` (`req:daily-quests/fr-003#1`, `req:daily-quests/fr-004#1`, `req:daily-quests/fr-005#1`, `req:daily-quests/fr-006#1`) (tag) (`req:daily-quests/fr-007#1`)
- [x] T019 [P] [US2] Test generated histories in apps/api/src/modules/daily-quests/choice.property.test.ts: "Every generated history gives valid quests" as `test:daily-quests/sc-001`, "No quest needs more than 10 sessions of the usual result" as `test:daily-quests/sc-002` (`req:daily-quests/sc-001#1`, `req:daily-quests/sc-002#1`) (tag)
- [x] T020 [P] [US2] Test the choice from stored sessions and games in tests/integration/src/daily-quests-choice.test.ts: "Sessions with the smallest stake complete quests" as `test:daily-quests/fr-008`, "No game is offered" as `test:daily-quests/fr-008-empty`, "The game of an unfinished quest is hidden at noon" as `test:daily-quests/fr-009` (`req:daily-quests/fr-008#1`, `req:daily-quests/fr-009#1`) (tag)
- [x] T021 [US2] Write `habits`, `target`, `choose` and `chooseOne` in apps/api/src/modules/daily-quests/choice.ts (depends on T017) (`req:daily-quests/fr-003#1`, `req:daily-quests/fr-004#1`, `req:daily-quests/fr-005#1`, `req:daily-quests/fr-006#1`) (tag)
- [x] T022 [US2] Use the choice, the offered games and the kinds that are on at the creation, in apps/api/src/modules/daily-quests/quest-day.ts (`req:daily-quests/fr-008#1`) (tag)
- [x] T023 [US2] Exchange unfinished quests of games that are no longer offered in apps/api/src/modules/daily-quests/quest-day.ts and apps/api/src/modules/daily-quests/routes.ts (`req:daily-quests/fr-009#1`) (tag)
- [x] T024 [US2] Show the reason of each quest in apps/web/src/features/daily-quests/quest-card.tsx and apps/web/src/texts/daily-quests.ts (`req:daily-quests/fr-017#1`)

## Phase 5: User Story 3 - Replace a quest (P2)

**Goal**: One unfinished quest a day can be replaced. **Independent test**: replace one, then try a second and a completed one.

- [x] T025 [P] [US3] Test the request with its refusals in tests/integration/src/daily-quests-replacement.test.ts: "One replacement a day, and none for a completed quest" as `test:daily-quests/fr-014`, "The replacement is sent twice with the same key" as `test:daily-quests/fr-014-repeat`, "A completing session is settled just before the replacement of its quest" as `test:daily-quests/fr-014-race`, "Every other kind is switched off or impossible" as `test:daily-quests/fr-014-none`, "The new quest has the same difficulty, another kind and no progress" as `test:daily-quests/fr-015`, "A quest is replaced while a paid session is open" as `test:daily-quests/fr-015-open-session` (`req:daily-quests/fr-014#1`, `req:daily-quests/fr-015#1`) (tag)
- [x] T026 [P] [US3] Test the dialog in both projects, with axe in tests/e2e/src/daily-quests-replacement.spec.ts: "A quest is replaced with the keyboard alone" as `test:daily-quests/fr-014-keyboard` (`req:daily-quests/fr-014#1`)
- [x] T027 [US3] Write the replacement with its steps of plan.md in apps/api/src/modules/daily-quests/replace-quest.ts (depends on T024) (`req:daily-quests/fr-014#1`, `req:daily-quests/fr-015#1`) (tag)
- [x] T028 [US3] Offer POST /v1/quests/{id}/replace with the errors of contracts/http-api.md in apps/api/src/modules/daily-quests/routes.ts (`req:daily-quests/fr-014#1`)
- [x] T029 [US3] Write the dialog that names the lost progress, and keep the key for repeated requests, in apps/web/src/features/daily-quests/replace-dialog.tsx, apps/web/src/features/daily-quests/quest-card.tsx and apps/web/src/features/daily-quests/queries.ts, with texts for the refusals in apps/web/src/texts/daily-quests.ts (`req:daily-quests/fr-014#1`)

## Phase 6: User Story 4 - Start a new day (P2)

**Goal**: Quests end at midnight, and a running session is not lost. **Independent test**: charge before midnight, settle after it, and open the quests.

- [x] T030 [P] [US4] Test both sides of midnight, and the removal of old days in tests/integration/src/daily-quests-midnight.test.ts: "At midnight unfinished quests end and new ones are there" as `test:daily-quests/fr-016`, "A session charged at 23:55 is settled at 00:05" as `test:daily-quests/fr-016-late`, "A report waits for 36 days, and its quests were completed meanwhile" as `test:daily-quests/fr-013-retention` (`req:daily-quests/fr-016#1`) (tag) (`req:daily-quests/fr-013#1`)
- [x] T031 [P] [US4] Test the countdown and the change of the day with fake timers in apps/web/src/features/daily-quests/countdown.test.ts (`req:daily-quests/fr-016#1`)
- [x] T032 [US4] Process the day of the charge and refuse changes of past days in apps/api/src/modules/daily-quests/quest-day.ts and apps/api/src/modules/daily-quests/replace-quest.ts (depends on T029) (`req:daily-quests/fr-016#1`) (tag)
- [x] T033 [US4] Count down with the clock of the backend and read the quests again at the end in apps/web/src/features/daily-quests/countdown.ts and apps/web/src/features/daily-quests/quest-section.tsx (`req:daily-quests/fr-016#1`, `req:daily-quests/fr-017#1`)
- [x] T034 [US4] Remove days older than 35 days, but nothing while `hasPendingEvents` is true for them, in apps/api/src/modules/daily-quests/remove-old-days.ts, and start it once an hour in apps/api/src/main.ts (`req:daily-quests/fr-013#1`)

## Phase 7: Texts of administrators and data of an account

**Purpose**: Templates, export and deletion.

- [x] T035 [P] Test accepted and refused templates in tests/integration/src/daily-quests-templates.test.ts: "A text without its target and too few kinds are refused" as `test:daily-quests/fr-019`, "The six built-in definitions are accepted one after the other at the first start" as `test:daily-quests/fr-019-shipped` (`req:daily-quests/fr-019#1`) (tag)
- [x] T036 [P] Test export, deletion and late events in tests/integration/src/daily-quests-account.test.ts: "Export and deletion of the account include quests" as `test:daily-quests/fr-020` (`req:daily-quests/fr-020#1`) (tag)
- [x] T037 Write the document, its checks and `applyDefinition` for the kind `quest-template` in apps/api/src/modules/daily-quests/template.ts, and register it with the shipped documents in apps/api/src/definition-modules.ts (`req:daily-quests/fr-019#1`) (tag)
- [x] T038 Write the participant for export and deletion in apps/api/src/modules/daily-quests/account-participant.ts, and add it in apps/api/src/account-participants.ts (`req:daily-quests/fr-020#1`) (tag)

## Phase 8: Polish

**Purpose**: Documents and the complete check.

- [x] T039 Describe the module as built in docs/architecture/overview.md, and its tables in docs/architecture/data.md
- [ ] T040 Go through quickstart.md, and correct it where it differs
- [ ] T041 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature daily-quests`, and expect all three to pass

## Dependencies and order

- Phase 1 and 2 come first. Story 1 needs nothing else.
- Story 2 replaces the fixed trio of story 1 where there is a history. Story 3 uses the choice of story 2. Story 4 completes the files of story 3.
- Phases 7 and 8 wait for all stories.

**In parallel**: T006 to T010. T018, T019 and T020. T025 and T026. T035 and T036.

**Smallest useful delivery**: story 1. Every player then gets the fixed trio each day.
