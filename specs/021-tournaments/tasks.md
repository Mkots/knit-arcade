---

description: "Tasks for tournaments"
---

# Tasks: Tournaments

**Input**: Design documents from `/specs/021-tournaments/`

**Tests**: Each requirement has a test task. Tests are written first and fail before the implementation.

**Format**: `[P]` runs in parallel with its neighbours. A task without it waits for all tasks before it in its phase. `(tag)` marks the task that carries the tag of the requirement.

## Prerequisites

The owner accepted the records that [plan.md](./plan.md#technical-context) names on 2026-12-27.

| Feature | Needed | Kind | Earlier start with |
|---|---|---|---|
| 003 player-identity | `requireActiveAccount`, `lockAccount`, `publicAccounts`, `AccountParticipant`, the sign-in session | Runtime | Rows of accounts written by the tests, and functions with the same signature |
| 008 wallet | `post`, `balances`, `lockWallets`, the account of a pool, the four kinds of tournaments | Runtime | None. Value is not tested against a stand-in |
| 007 game-sessions | `SessionStartGuard`, `SettlementParticipant`, `settledSessionCount`, `hasOpenSessions`, the outbox | Runtime | The interfaces and the table of the outbox. Phases 1 and 2 need nothing of it |
| 005 game-catalog | `publishedGames`, `gameTitles`, the launch panel with `tournamentId` | Runtime | A fixed list of games |
| 004 player-profile | `publicPlayers` | Runtime | Nicknames without pictures |
| 023 content-management | `DefinitionKind`, `AdminOperations`, `requirePartOpen` | Runtime | The tests call the functions of this module directly |
| 025 app-shell | Dialog, states of sections, texts, navigation | Runtime, only for phase 5 | None |
| 024 lobby-content | `describe-page.ts`, `listing.ts` | Runtime, only for search engines | The pages work without them |
| 026 seasons | The interface that asks for open tournaments | Runtime, for the closing of a season only | The function is exported and not connected |
| 018 and 019 | Two real games | Development, for the check by hand | Results sent by the tests as the Game Server does |
| 028 platform-quality | `fast-check` and its settings | Development | Added by the first feature that needs it |

## Phase 1: Setup

- [x] T001 Create the tables, constraints, indexes and rights of data-model.md in packages/database/src/migrations/0017-create-tournaments.ts, list the migration in packages/database/src/migrate.ts, and generate packages/database/src/generated/types.ts
- [x] T002 [P] Write the schemas of contracts/http-api.md in packages/contracts/src/tournaments.ts, and export them in packages/contracts/src/index.ts
- [x] T003 [P] Write the preparation of accounts, balances, settled sessions and tournaments, and the held lock for races, in tests/integration/src/tournament-fixtures.ts

## Phase 2: Foundational

**Purpose**: A tournament exists, and its rules can be computed. Every story needs this.

- [x] T004 [P] Test the validation of definitions in apps/api/src/modules/tournaments/definition.test.ts: "An administrator publishes a tournament with four games and an entry of 75, and every broken rule is named" as `test:tournaments/fr-001` (`req:tournaments/fr-001#1`) (tag)
- [x] T005 Test the windows of the three kinds in apps/api/src/modules/tournaments/definition.test.ts: "Weekly and free tournaments are accepted with the right length only" as `test:tournaments/fr-002` (`req:tournaments/fr-002#1`) (tag)
- [x] T006 Validate a definition with its games and entry, and name every broken rule with the reasons of data-model.md, in packages/contracts/src/tournaments.ts and apps/api/src/modules/tournaments/definition.ts (`req:tournaments/fr-001#1`) (tag)
- [x] T007 Check windows and their beginning in apps/api/src/modules/tournaments/definition.ts (`req:tournaments/fr-002#1`) (tag)
- [x] T008 [P] Derive the shown state from the clock in apps/api/src/modules/tournaments/state.ts, with tests in apps/api/src/modules/tournaments/state.test.ts
- [x] T009 Accept a definition under the lock of the tournament in apps/api/src/modules/tournaments/accept-definition.ts, export it in apps/api/src/modules/tournaments/index.ts, and register the kind `tournament` in apps/api/src/main.ts (`req:tournaments/fr-001#1`, `req:tournaments/fr-002#1`)
- [x] T010 Test in tests/integration/src/tournaments-definitions.test.ts: "Publish at 09:00 a daily tournament that began at 00:00 of the same day" as `test:tournaments/fr-002-past` (`req:tournaments/fr-002#1`)

**Checkpoint**: A definition is accepted or refused, and its state is correct at any instant.

## Phase 3: User Story 1 - Enter and play for a place (Priority: P1)

**Goal**: A player pays an entry, plays, and sees score and place.

**Independent Test**: Let two players enter and settle sessions, and compare scores, places and balances.

### Tests for User Story 1

- [x] T011 [P] [US1] Test the right to enter in tests/integration/src/tournaments-entries.test.ts: "A player with 4 settled paid sessions tries to enter" as `test:tournaments/fr-004` (`req:tournaments/fr-004#1`) (tag)
- [x] T012 [US1] Test the end of the window and the switch in tests/integration/src/tournaments-entries.test.ts: "Enter at the exact instant of the end" as `test:tournaments/fr-004-end`, "Enter while an administrator has switched entries off" as `test:tournaments/fr-004-off` (`req:tournaments/fr-004#1`)
- [x] T013 [US1] Test entry, ledger and repetition in tests/integration/src/tournaments-entries.test.ts: "A player pays the entry and is a participant" as `test:tournaments/fr-005` (`req:tournaments/fr-005#1`) (tag)
- [x] T014 [US1] Test with 20 simultaneous requests in tests/integration/src/tournaments-entries.test.ts: "Confirm the same entry in two tabs at the same time" as `test:tournaments/fr-005-tabs` (`req:tournaments/fr-005#1`)
- [x] T015 [US1] Test in tests/integration/src/tournaments-entries.test.ts: "Confirm an entry of 50 after the price was changed to 100" as `test:tournaments/fr-020-price` (`req:tournaments/fr-020#1`)
- [x] T016 [US1] Test `hold` and `check`, and that a start that waits for a finalization stops no other start, in tests/integration/src/tournaments-attempts.test.ts: "A player without an entry, or with another game, starts an attempt" as `test:tournaments/fr-006` (`req:tournaments/fr-006#1`) (tag)
- [x] T017 [US1] Test the end of the window and the race with the closing in tests/integration/src/tournaments-attempts.test.ts: "Buy an extra attempt one second after the end" as `test:tournaments/fr-006-extra`, "Start an attempt in the instant in which the closing begins" as `test:tournaments/fr-006-race` (`req:tournaments/fr-006#1`)
- [x] T018 [US1] Test which sessions count, and the part of the result, in tests/integration/src/tournaments-attempts.test.ts: "Settled, abandoned and continued attempts count once each" as `test:tournaments/fr-007` (`req:tournaments/fr-007#1`) (tag)
- [x] T019 [US1] Test in tests/integration/src/tournaments-attempts.test.ts: "Settle 300, refund the second attempt, settle 400" as `test:tournaments/fr-007-refund` (`req:tournaments/fr-007#1`)
- [x] T020 [US1] Test the sum of performances in apps/api/src/modules/tournaments/ranking.test.ts: "Attempts in two games are converted and then added" as `test:tournaments/fr-008` (`req:tournaments/fr-008#1`) (tag)
- [x] T021 [US1] Test every criterion of the order, and with `fast-check` that the order of arrival does not matter, in apps/api/src/modules/tournaments/ranking.test.ts: "Participants with equal scores get different places" as `test:tournaments/fr-009` (`req:tournaments/fr-009#1`) (tag)
- [x] T022 [US1] Test places, own place, age, blocked and deleted players, and more than 100 participants, in tests/integration/src/tournaments-standings.test.ts: "A participant sees the first places and their own place" as `test:tournaments/fr-010` (`req:tournaments/fr-010#1`) (tag)
- [x] T023 [US1] Test with an emptied and with a stopped Valkey in tests/integration/src/tournaments-standings.test.ts: "The copy of the standings is removed while a tournament runs" as `test:tournaments/fr-011` (`req:tournaments/fr-011#1`) (tag)

### Implementation for User Story 1

- [x] T024 [US1] Compute the tournament score from attempts in apps/api/src/modules/tournaments/ranking.ts (`req:tournaments/fr-008#1`) (tag)
- [x] T025 [US1] Order participants in apps/api/src/modules/tournaments/ranking.ts (`req:tournaments/fr-009#1`) (tag)
- [x] T026 [US1] Check window, switch, block and settled sessions for an entry in apps/api/src/modules/tournaments/enter.ts (`req:tournaments/fr-004#1`) (tag)
- [x] T027 [US1] Record the entry and move its price in one transaction, with the confirmed price and the key, in apps/api/src/modules/tournaments/enter.ts (`req:tournaments/fr-005#1`) (tag)
- [x] T028 [US1] Implement `hold` and `check` of `SessionStartGuard` in apps/api/src/modules/tournaments/attempts.ts (`req:tournaments/fr-006#1`) (tag)
- [x] T029 [US1] Implement `SettlementParticipant` with its part of `effects` in apps/api/src/modules/tournaments/attempts.ts (`req:tournaments/fr-007#1`) (tag)
- [x] T030 [US1] Compute and show live standings in apps/api/src/modules/tournaments/standings.ts (`req:tournaments/fr-010#1`) (tag)
- [x] T031 [US1] Keep the copy in Valkey for 3 seconds, and answer without it, in apps/api/src/modules/tournaments/standings.ts (`req:tournaments/fr-011#1`) (tag)
- [x] T032 [US1] Read the list in apps/api/src/modules/tournaments/read-list.ts and the page of a tournament in apps/api/src/modules/tournaments/read-page.ts (`req:tournaments/fr-019#1`, `req:tournaments/fr-010#1`)
- [x] T033 [US1] Offer the three requests in apps/api/src/modules/tournaments/routes.ts, and pass guard, participant and routes in apps/api/src/main.ts and apps/api/src/app.ts (`req:tournaments/fr-005#1`, `req:tournaments/fr-006#1`, `req:tournaments/fr-007#1`, `req:tournaments/fr-019#1`)

**Checkpoint**: Entries, attempts and standings work over HTTP.

## Phase 4: User Story 2 - Receive a prize (Priority: P1)

**Goal**: Places become final, and the pool is paid out completely and once.

**Independent Test**: Close the tournament of the example of the economy, and compare places, prizes and ledger.

### Tests for User Story 2

- [x] T034 [P] [US2] Test shares and rounding, and with `fast-check` that prizes add up to the pool, in apps/api/src/modules/tournaments/prizes.test.ts: "A pool of any size is divided without a rest" as `test:tournaments/fr-014` (`req:tournaments/fr-014#1`) (tag)
- [x] T035 [US2] Test begin, waiting, limits and the report after 30 minutes in tests/integration/src/tournaments-closing.test.ts: "A tournament ends without an open attempt" as `test:tournaments/fr-012` (`req:tournaments/fr-012#1`) (tag)
- [x] T036 [US2] Test in tests/integration/src/tournaments-closing.test.ts: "An attempt charged one second before the end is settled 14 minutes later" as `test:tournaments/fr-012-late` (`req:tournaments/fr-012#1`)
- [x] T037 [US2] Test in tests/integration/src/tournaments-closing.test.ts: "The leader is blocked, and the next three get the prizes" as `test:tournaments/fr-013` (depends on T025, T029) (`req:tournaments/fr-013#1`) (tag)
- [x] T038 [US2] Test two finalizations and later changes in tests/integration/src/tournaments-closing.test.ts: "The finalization is started twice at the same time" as `test:tournaments/fr-015` (`req:tournaments/fr-015#1`) (tag)
- [x] T039 [US2] Test with a movement that fails after the first prize in tests/integration/src/tournaments-closing.test.ts: "The platform stops between the first and the second prize" as `test:tournaments/fr-015-interrupted` (`req:tournaments/fr-015#1`)
- [x] T040 [US2] Test the returned entries in tests/integration/src/tournaments-closing.test.ts: "Two ranked participants when the closing is complete" as `test:tournaments/fr-016` (`req:tournaments/fr-016#1`) (tag)
- [x] T041 [US2] Test in tests/integration/src/tournaments-closing.test.ts: "One of three ranked participants is blocked at the finalization" as `test:tournaments/fr-016-block` (`req:tournaments/fr-016#1`)
- [x] T042 [US2] Test the event with its instant and its content, and that a cancelled tournament has none, in tests/integration/src/tournaments-closing.test.ts: "A tournament that ends at 00:00 on the first of a month is finalized" as `test:tournaments/fr-018` (`req:tournaments/fr-018#1`) (tag)
- [x] T043 [US2] Test in tests/integration/src/tournaments-closing.test.ts: "The example of the economy is played and finalized" as `test:tournaments/sc-001` (`req:tournaments/sc-001#1`) (tag)
- [x] T044 [US2] Test with generated rows in tests/integration/src/tournaments-large.test.ts: "1000 participants with 10 000 attempts are finalized" as `test:tournaments/sc-003` (`req:tournaments/sc-003#1`) (tag)

### Implementation for User Story 2

- [x] T045 [US2] Divide the pool in apps/api/src/modules/tournaments/prizes.ts (`req:tournaments/fr-014#1`) (tag)
- [x] T046 [US2] Write the loop, the begin of the closing, the wait for open sessions in a transaction of its own, and the report in apps/api/src/modules/tournaments/closing.ts, and start and stop it in apps/api/src/main.ts (`req:tournaments/fr-012#1`) (tag)
- [x] T047 [US2] Lock the wallets with `lockWallets`, return entries and cancel a tournament with too few participants in apps/api/src/modules/tournaments/return-entries.ts (`req:tournaments/fr-016#1`) (tag)
- [x] T048 [US2] Lock the accounts and leave out blocked and deleted ones in apps/api/src/modules/tournaments/finalize.ts (depends on T025, T029) (`req:tournaments/fr-013#1`) (tag)
- [x] T049 [US2] Lock the wallets with `lockWallets`, and write results, prizes and state in one transaction in apps/api/src/modules/tournaments/finalize.ts (`req:tournaments/fr-015#1`) (tag)
- [x] T050 [US2] Write the event `tournament.finalized` in apps/api/src/modules/tournaments/finalize.ts (`req:tournaments/fr-018#1`) (tag)
- [ ] T051 [US2] Export `hasOpenTournaments` in apps/api/src/modules/tournaments/index.ts, and pass it to the closing of seasons in apps/api/src/main.ts (`req:tournaments/fr-018#1`). The function is exported. The closing comes with stage B of 026, which connects it

**Checkpoint**: A tournament runs from its definition to the prizes without a person.

## Phase 5: User Story 3 - Understand a tournament before paying (Priority: P2)

**Goal**: Guests and players see cost, rules and standings, and confirm an entry.

**Independent Test**: Open list and page as a guest on a phone, and enter with the keyboard only.

### Tests for User Story 3

- [x] T052 [P] [US3] Prepare running, scheduled and ended tournaments for the browser in tests/e2e/src/tournament-data.ts
- [x] T053 [US3] Test list and page with axe in tests/e2e/src/tournaments.spec.ts: "A guest reads the list and the page of a running tournament" as `test:tournaments/fr-019` (`req:tournaments/fr-019#1`) (tag)
- [x] T054 [US3] Test the states in tests/e2e/src/tournaments.spec.ts: "There is no running or scheduled tournament" as `test:tournaments/fr-019-empty`, "The tournaments cannot be loaded, and the page offers to try again" as `test:tournaments/fr-019-failure` (`req:tournaments/fr-019#1`)
- [x] T055 [US3] Test in tests/e2e/src/tournaments.spec.ts: "A tournament whose end has passed with one open attempt is not among the running ones" as `test:tournaments/fr-019-closing`, "A running tournament can be found by search engines, and a finalized one cannot" as `test:tournaments/fr-019-listed` (`req:tournaments/fr-019#1`)
- [x] T056 [US3] Test the entry and the start of an attempt in tests/e2e/src/tournaments.spec.ts: "A player enters with the keyboard only" as `test:tournaments/fr-019-keyboard`, "A player reads and enters at a width of 320 pixels" as `test:tournaments/fr-019-phone` (`req:tournaments/fr-019#1`)
- [x] T057 [US3] Test the dialog, and that closing it charges nothing, in tests/e2e/src/tournaments.spec.ts: "A player sees the price, the balance afterwards and the rules before confirming" as `test:tournaments/fr-020` (`req:tournaments/fr-020#1`) (tag)

### Implementation for User Story 3

- [x] T058 [US3] Load tournaments and send an entry with one key for each opened dialog in apps/web/src/features/tournaments/requests.ts, and add the texts in apps/web/src/texts/tournaments.ts (depends on T002, T033) (`req:tournaments/fr-019#1`, `req:tournaments/fr-020#1`)
- [x] T059 [US3] Render the list with its sections in apps/web/src/features/tournaments/tournament-list.tsx and apps/web/src/routes/tournaments.index.tsx, with the generated apps/web/src/routeTree.gen.ts (`req:tournaments/fr-019#1`)
- [x] T060 [US3] Render the page with standings, own result and launch panel in apps/web/src/features/tournaments/tournament-page.tsx, apps/web/src/features/tournaments/standings-table.tsx and apps/web/src/routes/tournaments.$tournamentId.tsx, with the generated apps/web/src/routeTree.gen.ts (`req:tournaments/fr-019#1`) (tag)
- [x] T061 [US3] Describe both pages with apps/web/src/features/search-engines/describe-page.ts, and set for each route and state in apps/web/src/features/search-engines/listing.ts whether it is listed, in apps/web/src/routes/tournaments.index.tsx and apps/web/src/routes/tournaments.$tournamentId.tsx (`req:tournaments/fr-019#1`)
- [x] T062 [US3] Show price, balance and rules before the entry in apps/web/src/features/tournaments/entry-dialog.tsx (`req:tournaments/fr-020#1`) (tag)
- [x] T063 [US3] Export `tournamentNames` for the history of the wallet and `openTournaments` for the targets of banners in apps/api/src/modules/tournaments/lookups.ts and apps/api/src/modules/tournaments/index.ts, with a test in tests/integration/src/tournaments-definitions.test.ts (depends on T032) (`req:tournaments/fr-019#1`)

**Checkpoint**: The whole way of a player works in the browser.

## Phase 6: User Story 4 - Run a tournament as an administrator (Priority: P2)

**Goal**: Rules are fixed after the first entry, and a tournament can be cancelled without a loss for players.

**Independent Test**: Change and cancel a tournament with entries through the functions for the CMS.

### Tests for User Story 4

- [x] T064 [US4] Test every fixed field, and texts that may change, in tests/integration/src/tournaments-definitions.test.ts: "The end of a tournament with one entry is changed" as `test:tournaments/fr-003` (`req:tournaments/fr-003#1`) (tag)
- [x] T065 [US4] Test both orders in tests/integration/src/tournaments-definitions.test.ts: "The first entry and a change of the end arrive at the same time" as `test:tournaments/fr-003-race` (`req:tournaments/fr-003#1`)
- [x] T066 [US4] Test entries, open sessions, payouts and repetition in tests/integration/src/tournaments-cancel.test.ts: "An administrator cancels a running tournament with 10 entries" as `test:tournaments/fr-017` (`req:tournaments/fr-017#1`) (tag)
- [x] T067 [US4] Test both orders in tests/integration/src/tournaments-cancel.test.ts: "An administrator cancels while the finalization runs" as `test:tournaments/fr-017-race` (`req:tournaments/fr-017#1`)
- [x] T068 [US4] Test in tests/integration/src/tournaments-cancel.test.ts: "A participant deletes the account and the tournament is cancelled" as `test:tournaments/fr-017-deleted` (`req:tournaments/fr-017#1`)

### Implementation for User Story 4

- [x] T069 [US4] Refuse changes of the rules after the first entry in apps/api/src/modules/tournaments/accept-definition.ts (depends on T027) (`req:tournaments/fr-003#1`) (tag)
- [x] T070 [US4] Cancel in one transaction, with the forfeit of closed accounts, and throw after 5 rounds, in apps/api/src/modules/tournaments/cancel.ts and apps/api/src/modules/tournaments/return-entries.ts, and connect the command in apps/api/src/main.ts (depends on T049, T047) (`req:tournaments/fr-017#1`) (tag)

**Checkpoint**: All stories work.

## Phase 7: Polish and evidence

- [x] T071 Test the export and the final places after a deletion in tests/integration/src/tournaments-account.test.ts: "A player deletes the account after a finalized tournament" as `test:tournaments/fr-021` (`req:tournaments/fr-021#1`) (tag)
- [x] T072 Implement `AccountParticipant` in apps/api/src/modules/tournaments/export.ts, and pass it in apps/api/src/account-participants.ts (`req:tournaments/fr-021#1`) (tag)
- [x] T073 Test random sequences of up to 50 operations with `fast-check` in tests/integration/src/tournaments-properties.test.ts: "Any order of operations leaves an empty pool" as `test:tournaments/sc-002` (`req:tournaments/sc-002#1`) (tag)
- [x] T074 Describe the module and the report of an overdue closing in docs/architecture/overview.md and docs/infrastructure/recovery.md
- [ ] T075 Check every step of specs/021-tournaments/quickstart.md
- [ ] T076 Run `pnpm verify`, `specknit lint` and `specknit trace`, and expect all three to pass

## What Is Still Open

- T051: stage B of [026](../026-seasons/tasks.md) passes `hasOpenTournaments` to the closing of a season.
- The CMS has no form for the kind `tournament` yet. Until then a tournament can only be published with the command for definitions. The form belongs to
  FR-012 of [023](../023-content-management/tasks.md).
- T075, and the review of the tests by somebody who did not write them.

## Dependencies and Execution Order

- Phase 1 comes before phase 2, and phase 2 before all stories.
- User story 2 needs entries, attempts and the order of places of user story 1.
- User story 3 needs the requests of user story 1. It can be built at the same time as user story 2.
- User story 4 needs the entries of user story 1 and the return of entries of user story 2.
- Phase 7 comes last.

## Parallel Work

- In phase 1, the schemas and the preparation of the tests run together.
- After user story 1, one person can take the prizes and another one the pages.
- `apps/api/src/main.ts` is shared with other features. Tasks that change it run one after the other.

## Smallest Useful Delivery

Phases 1 to 4. A tournament without prizes would keep the entries of its participants, so user story 1 is not released without user story 2. Pages can follow, but players only
see tournaments after phase 5.
