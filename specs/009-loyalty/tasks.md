---

description: "Tasks of loyalty"

---

# Tasks: Loyalty

**Input**: Design documents from `specs/009-loyalty/`

**Tests**: Written before the code of their story, and they fail first. A tag exists once, at the place marked with `(tag)`.

`[P]` has no order with its neighbours. `(depends on …)` names what the order does not show.

## Prerequisites

| Feature | What is needed | Kind | Earlier start with |
|---|---|---|---|
| 008-wallet | `post`, `lockWallets` and the four kinds of loyalty | development | Nothing. Grants without a ledger prove nothing |
| 003-player-identity | Accounts, `lockAccount`, `AccountParticipant`, sign-in for the routes | development for the grants, runtime for the page | Accounts put into the database by the fixture |
| 007-game-sessions | `SettlementParticipant`, the outbox with its consumers | development | The interface and the outbox alone. A stand-in of the settlement calls the participant |
| 026-seasons, stage A | `seasonOf`, `loyaltyMultiplier`, `multiplierOfLevel` | development | Rows of `season` and `season_result` made by the fixture |
| 026-seasons, stage B | `season.finalized` | runtime for the correction | The event written by the fixture |
| 014-daily-rewards | `effectiveBooster`, `GET /v1/boosters` | runtime | A function that returns 1000 or 1500 |
| 021-tournaments | `tournament.finalized` with all entries | runtime | The event written by the fixture |
| 011-progression | `levelOf` for the forecast | runtime | A function that returns a level |
| 010-currency-exchange, 015-shop | An exchange and a purchase for the test of the factors | development of one test | The other parts of this test |
| 025-app-shell | States of sections, catalog of texts, navigation | development of the page | None. User story 5 waits |
| Owner | Acceptance of ADR-0031 to ADR-0034, ADR-0036 and ADR-0037 | development | None |

## Phase 1: Setup

- [x] T001 [P] Add the Zod schemas of contracts/http-api.md in packages/contracts/src/loyalty.ts and export them in packages/contracts/src/index.ts
- [x] T002 [P] Create `loyalty_grant` and `loyalty_correction_run` as in data-model.md in packages/database/src/migrations/0014-create-loyalty.ts, list it in packages/database/src/migrate.ts, and generate packages/database/src/generated/types.ts

## Phase 2: Foundational

Calculation and grants. Every story needs them.

- [x] T003 Create the fixture with accounts, seasons, boosters, a clock and events in tests/integration/src/loyalty-fixture.ts
- [x] T004 [P] Test "Spend of 75 with multiplier 1100 and booster 1500 grants 123 stitches" as `test:loyalty/fr-001` in apps/api/src/modules/loyalty/calculate.test.ts. With properties: never negative, never falling with the spend (`req:loyalty/fr-001#1` (tag))
- [x] T005 [P] Test "Repeated settlement returns the first grants" as `test:loyalty/fr-007`, "Amount can be calculated again from the record alone" as `test:loyalty/fr-011` in tests/integration/src/loyalty-grant.test.ts. 20 simultaneous calls with the same cause (`req:loyalty/fr-007#1` (tag), `req:loyalty/fr-011#1` (tag))
- [x] T006 [P] Implement base amounts, the factors of each cause and the rounding of plan.md#calculation in apps/api/src/modules/loyalty/calculate.ts (depends on T004) (`req:loyalty/fr-001#1` (tag), `req:loyalty/fr-010#1` (tag))
- [x] T007 [P] Implement the closed list of causes in apps/api/src/modules/loyalty/causes.ts (`req:loyalty/fr-003#1` (tag))
- [x] T008 [P] Read multiplier and booster at the instant of the cause in apps/api/src/modules/loyalty/factors.ts (`req:loyalty/fr-004#1` (tag))
- [x] T009 [P] Implement `grantStitches` with its row, its posting and the answer for a repetition in apps/api/src/modules/loyalty/grant.ts (depends on T005, T006, T007, T008) (`req:loyalty/fr-007#1` (tag), `req:loyalty/fr-011#1` (tag))

**Checkpoint**: a cause becomes one grant and one posting.

## Phase 3: User Story 1 - Get stitches for playing (Priority: P1)

**Goal**: a settled session grants stitches for its spend.

**Independent Test**: settle sessions with known factors and compare ledger and formula.

- [x] T010 [US1] Test "Settlement and stitches appear together" and "Settlement fails after the stitches were posted" as `test:loyalty/fr-002` in tests/integration/src/loyalty-settlement.test.ts. A participant that throws after the posting, and the form of `effects.loyalty` (`req:loyalty/fr-002#1` (tag))
- [x] T011 [US1] Test "Refunded session, demo session and cancelled tournament grant nothing" as `test:loyalty/fr-003`, "Unused continue of 25 with a stake of 50" as `test:loyalty/fr-003-continue` in tests/integration/src/loyalty-settlement.test.ts (`req:loyalty/fr-003#1` (tag))
- [x] T012 [US1] Test "Session charged at 23:59:59 on 31 January and settled at 00:10 on 1 February" as `test:loyalty/fr-004`, "Loyalty booster ends at the instant of the charge" as `test:loyalty/fr-004-end` in tests/integration/src/loyalty-settlement.test.ts (`req:loyalty/fr-004#1` (tag))
- [x] T013 [P] [US1] Test "Booster and multiplier do not change active days, entries, quests, prices or exchanges" as `test:loyalty/fr-010` in tests/integration/src/loyalty-factors.test.ts. The part about bundles, prices and exchanges needs 010, 014 and 015 (`req:loyalty/fr-010#1` (tag))
- [x] T014 [P] [US1] Test "Stitches of 20 players equal the formula after 1000 random events" as `test:loyalty/sc-001` in tests/integration/src/loyalty-properties.test.ts. Generated sequences with `fast-check` (`req:loyalty/sc-001#1` (tag))
- [x] T015 [US1] Implement the `SettlementParticipant` for the spend, with the answer of contracts/http-api.md#part-of-a-session, in apps/api/src/modules/loyalty/settlement.ts (`req:loyalty/fr-002#1` (tag))
- [x] T016 [US1] Export the module in apps/api/src/modules/loyalty/index.ts and pass the participant first in the list of the settlement in apps/api/src/main.ts (`req:loyalty/fr-002#1`)

**Checkpoint**: a paid session grants stitches once, together with its payout.

## Phase 4: User Story 2 - Get stitches for an active day (Priority: P1)

**Goal**: the first settled session of a day grants 50 stitches times the multiplier.

**Independent Test**: settle sessions charged on two days and count the grants.

- [x] T017 [US2] Test "First settled session of a day grants 50 stitches, the second one nothing" as `test:loyalty/fr-005`, "First session of a day is refunded and the second one is settled" as `test:loyalty/fr-005-refund` in tests/integration/src/loyalty-active-day.test.ts (`req:loyalty/fr-005#1` (tag))
- [x] T018 [US2] Add the active day to the participant in apps/api/src/modules/loyalty/settlement.ts (depends on T015) (`req:loyalty/fr-005#1` (tag))

## Phase 5: User Story 3 - Benefit from the last season without waiting (Priority: P1)

**Goal**: grants of a new season are paid at once and corrected later.

**Independent Test**: settle the same session before and after the finalization and compare the totals.

- [x] T019 [US3] Test "Grant at the start of a season is paid at once and marked as provisional" as `test:loyalty/fr-008` in tests/integration/src/loyalty-correction.test.ts (`req:loyalty/fr-008#1` (tag))
- [x] T020 [US3] Test "Grant of 112 gets a correction of 11 after the finalization" as `test:loyalty/fr-009`, "Session settled at the moment of the finalization of the season" as `test:loyalty/fr-009-race`, "Correction stops after the first of three players" as `test:loyalty/fr-009-interrupted`, "Final multiplier of 1000 for a provisional grant" as `test:loyalty/fr-009-zero` in tests/integration/src/loyalty-correction.test.ts. Two connections for the moment of the finalization (`req:loyalty/fr-009#1` (tag))
- [x] T021 [US3] Test "Order of settlement and finalization does not change the total" as `test:loyalty/sc-002` in tests/integration/src/loyalty-properties.test.ts (depends on T014) (`req:loyalty/sc-002#1` (tag))
- [x] T022 [US3] Mark grants without a final multiplier in apps/api/src/modules/loyalty/grant.ts (depends on T009) (`req:loyalty/fr-008#1` (tag))
- [x] T023 [P] [US3] Create the run from `season.finalized` in apps/api/src/modules/loyalty/season-consumer.ts (`req:loyalty/fr-009#1`)
- [x] T024 [P] [US3] Correct one account in each transaction, with `lockAccount` and `lockWallets` first, and with the start, the interval and the alarm of plan.md#correction, in apps/api/src/modules/loyalty/correct.ts (`req:loyalty/fr-009#1` (tag))
- [x] T025 [US3] Register the consumer, start the loop and stop it at the shutdown in apps/api/src/main.ts (depends on T016) (`req:loyalty/fr-009#1`)

**Checkpoint**: the turn of a month costs a player nothing.

## Phase 6: User Story 4 - Get stitches for a tournament entry (Priority: P2)

**Goal**: every paid entry of a finalized tournament grants stitches.

**Independent Test**: finalize one tournament, cancel another one, and compare the grants.

- [x] T026 [US4] Test "Entry of 100 with multiplier 1200 grants 120 stitches after the finalization" as `test:loyalty/fr-006`, "Entry of 100 by a participant without an attempt" as `test:loyalty/fr-006-idle`, "Account deleted between its entry and the finalization" as `test:loyalty/fr-006-deleted` in tests/integration/src/loyalty-tournament.test.ts (`req:loyalty/fr-006#1` (tag))
- [x] T027 [US4] Test "Report of a finalized tournament delivered twice at the same time" as `test:loyalty/fr-007-event` in tests/integration/src/loyalty-tournament.test.ts (`req:loyalty/fr-007#1`)
- [x] T028 [US4] Implement the consumer with `accountsOf` and one grant for each delivery, after `lockAccount` and `lockWallets`, in apps/api/src/modules/loyalty/tournament-consumer.ts (`req:loyalty/fr-006#1` (tag))
- [x] T029 [US4] Register the consumer of `tournament.finalized` in apps/api/src/main.ts (depends on T016) (`req:loyalty/fr-006#1`)

## Phase 7: User Story 5 - Understand the stitches (Priority: P2)

**Goal**: the page explains every grant and shows the forecast.

**Independent Test**: create grants of each kind and compare the page with them.

- [x] T030 [US5] Test "Player sees each grant with its calculation, 20 at a time" as `test:loyalty/fr-014`, "New grant between the first and the second page" and "Damaged cursor of the list is refused" as `test:loyalty/fr-014-paging` in tests/integration/src/loyalty-api.test.ts (`req:loyalty/fr-014#1` (tag))
- [x] T031 [US5] Test "Level 60 in the running season" as `test:loyalty/fr-013-largest`, "Level cannot be read" as `test:loyalty/fr-016-partial` in tests/integration/src/loyalty-api.test.ts (`req:loyalty/fr-013#1`, `req:loyalty/fr-016#1`)
- [x] T032 [US5] Test "Guest is asked to sign in, and nobody reads the grants of another player" as `test:loyalty/fr-017` in tests/integration/src/loyalty-api.test.ts (`req:loyalty/fr-017#1` (tag))
- [x] T033 [US5] Test "Export has all grants, deletion removes them, and none comes later" as `test:loyalty/fr-019` in tests/integration/src/loyalty-account.test.ts (`req:loyalty/fr-019#1` (tag))
- [x] T034 [US5] Test "Player sees balance, multiplier with its reason, booster and active day" as `test:loyalty/fr-012`, "Player sees the forecast for the present level" as `test:loyalty/fr-013` in tests/e2e/src/loyalty-page.spec.ts (`req:loyalty/fr-012#1` (tag), `req:loyalty/fr-013#1` (tag))
- [x] T035 [US5] Test "Player reads what earns stitches and where to use them" as `test:loyalty/fr-015`, "Failed list offers a repeat, and the overview stays" as `test:loyalty/fr-016`, "Player without a grant is led to the games" as `test:loyalty/fr-016-empty`, "Sections show placeholders while they wait" as `test:loyalty/fr-016-loading` in tests/e2e/src/loyalty-page.spec.ts (`req:loyalty/fr-015#1` (tag), `req:loyalty/fr-016#1` (tag))
- [x] T036 [US5] Test "Page works with the keyboard alone, and a provisional grant is named in words" as `test:loyalty/fr-018`, "Page fits a phone and a width of 320 pixels" as `test:loyalty/fr-018-phone` in tests/e2e/src/loyalty-page.spec.ts. With axe, and a width of 320 pixels (`req:loyalty/fr-018#1` (tag))
- [x] T037 [P] [US5] Read multiplier, active day and forecast in apps/api/src/modules/loyalty/overview.ts (`req:loyalty/fr-013#1` (tag))
- [x] T038 [P] [US5] Read the grants of a player in pages in apps/api/src/modules/loyalty/list.ts (`req:loyalty/fr-014#1` (tag))
- [x] T039 [P] [US5] Implement the `AccountParticipant` for export and deletion in apps/api/src/modules/loyalty/account.ts (`req:loyalty/fr-019#1` (tag))
- [x] T040 [US5] Serve both answers to the signed-in player only in apps/api/src/modules/loyalty/routes.ts, and add them and the participant of the account in apps/api/src/main.ts (depends on T016) (`req:loyalty/fr-017#1` (tag))
- [x] T041 [US5] Add the texts of the page to the catalog in apps/web/src/texts/loyalty.ts (`req:loyalty/fr-015#1`)
- [x] T042 [P] [US5] Show stitches, multiplier, booster and active day in apps/web/src/features/loyalty/overview.tsx, and the forecast in apps/web/src/features/loyalty/forecast.tsx (`req:loyalty/fr-012#1` (tag), `req:loyalty/fr-013#1`)
- [x] T043 [P] [US5] Show the grants with their calculation as text in apps/web/src/features/loyalty/grants.tsx (`req:loyalty/fr-018#1` (tag), `req:loyalty/fr-014#1`)
- [x] T044 [P] [US5] Show the rules and the links in apps/web/src/features/loyalty/rules.tsx (`req:loyalty/fr-015#1` (tag))
- [x] T045 [US5] Put the sections together, each with loading, empty and error, in apps/web/src/features/loyalty/loyalty-page.tsx and apps/web/src/routes/loyalty.tsx (`req:loyalty/fr-016#1` (tag))
- [x] T046 [US5] Link `/loyalty` from the wallet in apps/web/src/features/wallet/wallet-page.tsx (`req:loyalty/fr-012#1`)

**Checkpoint**: a player can follow every amount.

## Phase 8: Polish

- [x] T047 [P] Describe the module and its state in docs/architecture/overview.md and docs/roadmap.md
- [ ] T048 [P] Follow quickstart.md and correct specs/009-loyalty/quickstart.md where it differs
- [ ] T049 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature loyalty`, and expect all three to pass

## Dependencies and order

Setup, then Foundational, then the stories. Story 2 changes the file of story 1, and the changes of stories 3 to 5 in `apps/api/src/main.ts` follow the one of story 1. Otherwise the stories do not wait for each other.

**In parallel**: T001 and T002. After T003: T004 and T005, then T007 and T008. In story 5: T037, T038 and T039, later T042, T043 and T044.

**Smallest useful delivery**: user stories 1 to 3. Without story 3, sessions at the turn of a month would be worth less, so the three belong together. Stories 4 and 5 follow separately.

## What waits for other features

Everything of this feature is built. These parts have nothing to do until another feature connects them:

| Part | Waits for | What connects it |
|---|---|---|
| Forecast | 011-progression | `levelOf` of the call of `createLoyalty` in apps/api/src/main.ts. Until then every player is on level 1, which is true without levels |
| Correction after a season | 026-seasons, stage B | Publishes `season.finalized`, whose schema is in packages/contracts/src/domain-events.ts |
| Stitches for tournament entries | 021-tournaments | Publishes `tournament.finalized` with all paid entries. The list can link to the tournament as soon as it has a page |
