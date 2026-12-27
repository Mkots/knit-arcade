# Tasks: Game Sessions

**Input**: Design documents from `/specs/007-game-sessions/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. Tests are written before the code of their story and have to fail first.

## Prerequisites

The owner has to accept the amendment 2.0.0 of the constitution and the records named as proposed in [plan.md](./plan.md) before the first task.

| Feature | What is needed | Kind | Earlier start with |
|---|---|---|---|
| 008 wallet | `post` with the kinds of sessions | At run time | No stand-in for settlements. The outbox and the tickets can start without it |
| 003 player identity | `requireActiveAccount`, `lockAccount`, the gateway, `AccountParticipant` | At run time | A stand-in of the two functions over a table of the test |
| 005 game catalog | `requirePlayableGame` with the limits of results, `gameVersion` | At run time | A stand-in that knows one game |
| 023 content management | `requirePartOpen`, and `AdminOperations` for `sessionsForAdmin` | At run time | A stand-in that is always open, except in its test |
| 026 seasons | `ClosingCondition` | For development | The interface alone. The two conditions are passed when 026 exists |
| 009, 011, 021 | `SettlementParticipant`, `SessionStartGuard` | At run time | Stand-ins that record their calls. The real ones come with their features |
| 022 game server | A running server with one module | For the tests T040, T041, T052 and T057 only | The program of the fixture for everything else |
| 006 game integration | The play page, which shows the result | At run time | The result in Ladle |
| 025 app shell | Catalogs of texts and the frame of the pages | At run time | Texts in the form of the contract of 025 |

Numbers of migrations are given when a task starts, because features share the list.

## Phase 1: Setup

- [x] T001 Add the package packages/game-tickets with packages/game-tickets/package.json, packages/game-tickets/tsconfig.json, packages/game-tickets/vitest.config.ts and an empty packages/game-tickets/src/index.ts, and its source `game-tickets` in specknit.toml
- [x] T002 [P] Add `fast-check`, after the owner accepted ADR-0036, to pnpm-workspace.yaml and tests/integration/package.json
- [x] T003 [P] Add the zone of packages/game-tickets, which only the API, the Game Server and tests may import, to fallow.toml

## Phase 2: Foundational

**Purpose**: Schemas, tables and events that every story uses. The outbox can be released alone, and other features wait for it. 022 needs the package of tickets, so its two tasks come early.

- [x] T004 Write the schemas of the four contracts, with their inferred types, in packages/contracts/src/game-sessions.ts, packages/contracts/src/session-reports.ts and packages/contracts/src/domain-events.ts, and export them in packages/contracts/src/index.ts
- [x] T005 [P] Test "A ticket is used 60 seconds after it was issued" as `test:game-sessions/fr-007-expired`, and forged, changed and wrongly addressed tickets, in packages/game-tickets/src/ticket.test.ts (`req:game-sessions/fr-007#1`)
- [x] T006 [P] Write `signTicket` and `verifyTicket` in packages/game-tickets/src/ticket.ts, export them in packages/game-tickets/src/index.ts, and add the command `tickets:keys` with packages/game-tickets/scripts/create-keys.ts to package.json (depends on T005) (`req:game-sessions/fr-007#1`)
- [x] T007 Create `outbox_event` and `outbox_delivery` as in data-model.md in packages/database/src/migrations/<next>-create-outbox.ts, and update packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T008 Create `game_session`, `game_session_continue` and `game_session_report` with the constraints, indexes and the trigger of data-model.md in packages/database/src/migrations/<next>-create-game-sessions.ts, and update packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T009 Test "A settlement is delivered to each consumer once", "One of two consumers fails ten times" as `test:game-sessions/fr-019-consumer`, "An event ends the process each time a consumer handles it" as `test:game-sessions/fr-019-crash`, "A session is charged at 23:59:59.999 on 31 January and settled on 1 February" with a stand-in for the settlement and two consumers of the test, repeated deliveries, `accountsOf` and `hasPendingEvents` in tests/integration/src/outbox/outbox.test.ts. The first and the last case get their tags with T021, when a real settlement publishes the event (`req:game-sessions/fr-019#1`) (tag)
- [x] T010 [P] Write `publish` and `hasPendingEvents` in apps/api/src/modules/outbox/publish.ts and apps/api/src/modules/outbox/pending.ts (`req:game-sessions/fr-019#1`)
- [x] T011 [P] Write one delivery with order, repetition, attempts counted before `handle` and alarm in apps/api/src/modules/outbox/deliver.ts, the loop with places kept for events with an account in apps/api/src/modules/outbox/loop.ts, and the removal after 90 days in apps/api/src/modules/outbox/retention.ts (`req:game-sessions/fr-019#1`)
- [x] T012 Offer both, `subscribe` and `wake` in apps/api/src/modules/outbox/index.ts, and start and stop the loop in apps/api/src/main.ts
- [x] T013 Add `TICKET_PRIVATE_KEY`, `TICKET_KEY_ID`, `GAME_SERVER_CREDENTIAL`, `INTERNAL_HOST` and `INTERNAL_PORT` to apps/api/src/config.ts with a test in apps/api/src/config.test.ts, to .env.example, turbo.json, infrastructure/stacks/api.yaml and infrastructure/operations/src/inventory.ts
- [x] T014 Create the internal listener for `/internal/v1` in apps/api/src/internal-server.ts, start and stop it in apps/api/src/main.ts, add the network `knit-arcade-internal` to infrastructure/stacks/api.yaml, and test in tests/integration/src/internal-listener.test.ts that the public one answers these paths with 404. If 023 was built first, only check that it is there
- [x] T015 Write the fixture with accounts, a set clock, a game in the catalog (these three exist), stand-ins for guard and participants, and a program that sends reports in tests/integration/src/game-sessions/fixture.ts

## Phase 3: User Story 1 - Play for a stake and get the payout (P1)

**Goal**: A stake is charged, a result is settled and paid. **Independent test**: start with a balance of 1000, report a result, and compare balance and session.

### Tests

- [x] T016 [P] [US1] Test "A player starts a game with a stake of 50 and the balance falls by 50" as `test:game-sessions/fr-001`, "Start with a stake of 30" as `test:game-sessions/fr-001-refused`, "Start with a stake of 50 and a balance of 40" as `test:game-sessions/fr-001-balance`, "The browser repeats a start three times and one session exists" as `test:game-sessions/fr-002`, "The same key with a stake of 10 and then of 20" as `test:game-sessions/fr-002-conflict`, "Two tabs start at the same instant with different keys" as `test:game-sessions/fr-003` in tests/integration/src/game-sessions/start.test.ts (`req:game-sessions/fr-001#1`, `req:game-sessions/fr-002#1`, `req:game-sessions/fr-003#1`) (tag)
- [x] T017 [P] [US1] Test "A guest asks for a paid session and is asked to sign in" as `test:game-sessions/fr-004`, "The tournament ends between the choice of the stake and the start" as `test:game-sessions/fr-004-tournament`, "A player starts for a tournament that is being finalized while others start" as `test:game-sessions/fr-004-finalizing`, "An administrator has switched new paid sessions off" as `test:game-sessions/fr-004-switch`, "The eleventh start within 60 seconds is refused" as `test:game-sessions/fr-005`, "Two players start while 119 sessions are open" as `test:game-sessions/fr-005-capacity` in tests/integration/src/game-sessions/conditions.test.ts (`req:game-sessions/fr-004#1`, `req:game-sessions/fr-005#1`) (tag)
- [x] T018 [P] [US1] Test "A second instance of the Game Server reports the start of a running session" as `test:game-sessions/fr-008`, the end of a lease at 900 seconds, and a wrong credential, in tests/integration/src/game-sessions/lease.test.ts (`req:game-sessions/fr-008#1`) (tag)
- [x] T019 [P] [US1] Test "A performance of 720 with a stake of 50 pays 54 beads" as `test:game-sessions/fr-014` with all stakes and the performances 0, 666, 667 and 1000 in apps/api/src/modules/game-sessions/rules.test.ts (`req:game-sessions/fr-014#1`) (tag)
- [x] T020 [P] [US1] Test "A result with a performance of 1001 is refused" as `test:game-sessions/fr-013`, "A game without a shortest duration is completed after 1 second" as `test:game-sessions/fr-013-short`, and each other rule for results, in tests/integration/src/game-sessions/results.test.ts (`req:game-sessions/fr-013#1`) (tag)
- [x] T021 [P] [US1] Test "A settled session has its payout, stitches, XP and tournament score" as `test:game-sessions/fr-015`, "The account is blocked while its session is active" as `test:game-sessions/fr-015-blocked`, "Granting the XP fails during the settlement" as `test:game-sessions/fr-015-rollback`, and with the real settlement and the outbox "A settlement is delivered to each consumer once" as `test:game-sessions/fr-019` and "A session is charged at 23:59:59.999 on 31 January and settled on 1 February" as `test:game-sessions/fr-019-boundary`, in tests/integration/src/game-sessions/settlement.test.ts (`req:game-sessions/fr-015#1`, `req:game-sessions/fr-019#1`) (tag)

### Implementation

- [x] T022 [P] [US1] Write stakes, limits, `continuePrice`, `spend` and `payout` as pure functions in apps/api/src/modules/game-sessions/rules.ts (depends on T019) (`req:game-sessions/fr-014#1`) (tag)
- [x] T023 [P] [US1] Define `SessionStartGuard` with `hold` and `check`, `SettlementParticipant` and `SettledSession` in apps/api/src/modules/game-sessions/participants.ts (`req:game-sessions/fr-004#1`, `req:game-sessions/fr-015#1`)
- [x] T024 [US1] Write the start with its conditions, limits, the start lock and the stake in apps/api/src/modules/game-sessions/start.ts, and read the instant of the charge after the locks (`req:game-sessions/fr-001#1`, `req:game-sessions/fr-002#1`, `req:game-sessions/fr-003#1`, `req:game-sessions/fr-004#1`, `req:game-sessions/fr-005#1`) (tag)
- [x] T025 [US1] Write the start and the lease of the reports with the check of the credential in apps/api/src/modules/game-sessions/reports.ts (`req:game-sessions/fr-008#1`) (tag)
- [x] T026 [US1] Write the check of a result in apps/api/src/modules/game-sessions/result-limits.ts (`req:game-sessions/fr-013#1`) (tag)
- [x] T027 [US1] Write the settlement in apps/api/src/modules/game-sessions/settle.ts (`req:game-sessions/fr-015#1`) (tag)
- [x] T028 [US1] Write the routes for reports in apps/api/src/modules/game-sessions/report-routes.ts and those for the start and one session in apps/api/src/modules/game-sessions/routes.ts, and offer the module in apps/api/src/modules/game-sessions/index.ts (`req:game-sessions/fr-001#1`, `req:game-sessions/fr-008#1`, `req:game-sessions/fr-015#1`)
- [x] T029 [US1] Write `settledSessionCount`, `hasOpenSessions`, `settledSessions` and `sessionsForAdmin` in apps/api/src/modules/game-sessions/queries.ts with their test in tests/integration/src/game-sessions/queries.test.ts, including a start that has not committed at midnight (`req:game-sessions/fr-003#1`, `req:game-sessions/fr-019#1`)
- [ ] T030 [US1] Pass wallet, accounts, catalog, switches, guard and participants to the module, mount the public routes, and pass the conditions for the closing of a season and `sessionsForAdmin` to their users, in apps/api/src/app.ts, and mount the reports in apps/api/src/internal-server.ts (`req:game-sessions/fr-004#1`, `req:game-sessions/fr-015#1`)

**Checkpoint**: A program can play a session for a stake.

## Phase 4: User Story 2 - Get the beads back after a failure (P1)

**Goal**: Every technical failure returns the whole price without help. **Independent test**: stop the reports, move the clock, compare the balance.

### Tests

- [x] T031 [P] [US2] Test "A player cancels before the start and gets the stake back" as `test:game-sessions/fr-009`, "The player cancels at the instant when the game starts" as `test:game-sessions/fr-009-race` in tests/integration/src/game-sessions/cancel.test.ts (`req:game-sessions/fr-009#1`) (tag)
- [x] T032 [P] [US2] Test "The connection stays lost and the session is settled with its score" as `test:game-sessions/fr-016`, "The player leaves while a continue is offered" as `test:game-sessions/fr-016-offer` in tests/integration/src/game-sessions/leaving.test.ts (`req:game-sessions/fr-016#1`) (tag)
- [x] T033 [P] [US2] Test "The Game Server gives no sign of life for 60 seconds and everything is returned" as `test:game-sessions/fr-017`, "No game starts within 120 seconds after the charge" as `test:game-sessions/fr-017-start`, "The platform is down for 5 minutes while a game ends" as `test:game-sessions/fr-017-outage`, "The start is accepted and no page waits for it" as `test:game-sessions/fr-017-unused` in tests/integration/src/game-sessions/refund.test.ts (`req:game-sessions/fr-017#1`) (tag)
- [x] T034 [P] [US2] Test "Result and refund arrive at the same instant" as `test:game-sessions/fr-018`, "The result arrives after the refund" as `test:game-sessions/fr-018-late`, and a repeated result, in tests/integration/src/game-sessions/one-end.test.ts (`req:game-sessions/fr-018#1`) (tag)

### Implementation

- [x] T035 [US2] Write the refund for all reasons with its event in apps/api/src/modules/game-sessions/refund.ts, set the tag `impl:game-sessions/fr-019` now that both ends publish theirs, and the report of a failure in apps/api/src/modules/game-sessions/reports.ts and apps/api/src/modules/game-sessions/report-routes.ts (`req:game-sessions/fr-017#1`, `req:game-sessions/fr-019#1`) (tag)
- [x] T036 [US2] Let every report after the end be refused and recorded once in apps/api/src/modules/game-sessions/closed-reports.ts, use it in apps/api/src/modules/game-sessions/reports.ts and apps/api/src/modules/game-sessions/settle.ts, and remove its rows after 90 days (`req:game-sessions/fr-018#1`) (tag)
- [x] T037 [US2] Write the cancellation in apps/api/src/modules/game-sessions/cancel.ts with its route in apps/api/src/modules/game-sessions/routes.ts (`req:game-sessions/fr-009#1`) (tag)
- [x] T038 [US2] Tell the Game Server the times for leaving in the answer to a start, and settle left sessions, in apps/api/src/modules/game-sessions/reports.ts (`req:game-sessions/fr-016#1`) (tag)
- [x] T039 [US2] Write the sweeper with its pause after an interruption in apps/api/src/modules/game-sessions/sweeper.ts, and start and stop it in apps/api/src/main.ts (`req:game-sessions/fr-017#1`) (tag)
- [x] T040 [US2] Test "The Game Server is killed with 20 running sessions" as `test:game-sessions/sc-001` with the real process of the Game Server in tests/integration/src/game-sessions/server-loss.test.ts (`req:game-sessions/sc-001#1`) (tag)

**Checkpoint**: Stories 1 and 2 together are the smallest useful delivery.

## Phase 5: User Story 3 - Play without an account (P2)

**Goal**: A demo leaves no trace. **Independent test**: count the rows of all tables before and after.

- [ ] T041 [US3] Test "A guest plays a demo session to its end and no record exists" as `test:game-sessions/fr-006` by comparing the number of rows of all tables of the platform in tests/e2e/src/demo-session.spec.ts (`req:game-sessions/fr-006#1`) (tag)

## Phase 6: User Story 4 - Go on after a defeat (P2)

**Goal**: Continues and extra attempts. **Independent test**: report a defeat, buy a continue, settle with and without having applied it.

### Tests

- [x] T042 [P] [US4] Test "A player buys a continue and the same session goes on" as `test:game-sessions/fr-010`, "A continue costs 10 beads and the balance is 9" as `test:game-sessions/fr-010-balance`, "A defeat with an offer is reported 781 seconds after the charge" as `test:game-sessions/fr-010-late`, "A renewal arrives between the purchase of a continue and its ticket" as `test:game-sessions/fr-010-renewal` in tests/integration/src/game-sessions/continue.test.ts (`req:game-sessions/fr-010#1`) (tag)
- [x] T043 [P] [US4] Test "A continue is bought and the offer has ended on the Game Server" as `test:game-sessions/fr-011` in tests/integration/src/game-sessions/unused-continue.test.ts (`req:game-sessions/fr-011#1`) (tag)
- [x] T044 [P] [US4] Test "A player buys an extra attempt in the same tournament" as `test:game-sessions/fr-012`, and an attempt after the tournament has ended, in tests/integration/src/game-sessions/extra-attempt.test.ts (`req:game-sessions/fr-012#1`) (tag)

### Implementation

- [x] T045 [US4] Let a lease begin and end an offer in apps/api/src/modules/game-sessions/offer.ts, and use it in apps/api/src/modules/game-sessions/reports.ts (`req:game-sessions/fr-010#1`)
- [x] T046 [US4] Write the purchase, which keeps the offer until the continue is applied, in apps/api/src/modules/game-sessions/continue.ts with its route in apps/api/src/modules/game-sessions/routes.ts (`req:game-sessions/fr-010#1`) (tag)
- [x] T047 [US4] Return continues that were not applied in apps/api/src/modules/game-sessions/settle.ts (`req:game-sessions/fr-011#1`) (tag)
- [x] T048 [US4] Take game, stake and tournament from the earlier session in apps/api/src/modules/game-sessions/start.ts (`req:game-sessions/fr-012#1`) (tag)

## Phase 7: User Story 5 - Return to a game (P2)

**Goal**: An open session can be played on in another browser. **Independent test**: take the session over with a second sign-in session.

- [x] T049 [US5] Test "A player opens the open session in a second browser and goes on" as `test:game-sessions/fr-007`, the manifest of a game that was hidden meanwhile, and tickets for a session of somebody else, in tests/integration/src/game-sessions/tickets.test.ts (`req:game-sessions/fr-007#1`) (tag)
- [x] T050 [US5] Choose and sign the tickets by the state of the session in apps/api/src/modules/game-sessions/tickets.ts, with the route for tickets, the open session and the manifest of its version in apps/api/src/modules/game-sessions/routes.ts (`req:game-sessions/fr-007#1`) (tag)

## Phase 8: User Story 6 - Look at past sessions (P3)

**Goal**: Each session explains what it cost and returned. **Independent test**: read 45 sessions to the end.

### Tests

- [x] T051 [P] [US6] Test "A player reads the results of 45 past sessions in three pages" as `test:game-sessions/fr-020`, and a session of somebody else, in tests/integration/src/game-sessions/history.test.ts (`req:game-sessions/fr-020#1`) (tag)
- [ ] T052 [P] [US6] Test "A player without a past session is led to the games" as `test:game-sessions/fr-020-empty`, "The result waits for the settlement and shows the numbers of the game meanwhile" as `test:game-sessions/fr-020-loading`, "A session is settled before the last season was closed" as `test:game-sessions/fr-020-provisional`, "A player opens a past session with the keyboard only" as `test:game-sessions/fr-020-keyboard`, "The past sessions fit on a phone with a width of 320 pixels" as `test:game-sessions/fr-020-phone` in tests/e2e/src/game-sessions.spec.ts (`req:game-sessions/fr-020#1`)

### Implementation

- [x] T053 [US6] Write the pages of the list and one session with results, effects and refunds in apps/api/src/modules/game-sessions/read.ts and apps/api/src/modules/game-sessions/routes.ts (`req:game-sessions/fr-020#1`) (tag)
- [x] T054 [US6] Write the queries in apps/web/src/features/game-sessions/session-queries.ts and the component `SessionResult`, which gets its data as props, in apps/web/src/features/game-sessions/session-result.tsx (`req:game-sessions/fr-020#1`)
- [x] T055 [US6] Write the list in apps/web/src/features/game-sessions/session-history.tsx and the pages apps/web/src/routes/sessions.index.tsx and apps/web/src/routes/sessions.$sessionId.tsx, with their texts in the catalog of 025 (`req:game-sessions/fr-020#1`)

## Phase 9: Polish

- [x] T056 [P] Test "1000 generated sequences leave no value unexplained" as `test:game-sessions/sc-002` with fast-check in tests/integration/src/game-sessions/sequences.test.ts (`req:game-sessions/sc-002#1`) (tag)
- [ ] T057 [P] Test "The settled result appears within 3 seconds" as `test:game-sessions/sc-003` with 100 sessions of a bot through the browser API and the Game Server in tests/e2e/src/result-time.spec.ts (`req:game-sessions/sc-003#1`) (tag)
- [x] T058 Test "The export contains all paid sessions of the player" as `test:game-sessions/fr-021`, "The player deletes the account while a session is open" as `test:game-sessions/fr-021-open` in tests/integration/src/game-sessions/account.test.ts (`req:game-sessions/fr-021#1`) (tag)
- [x] T059 Add the export and the refusal of a deletion as an `AccountParticipant` in apps/api/src/modules/game-sessions/account-participant.ts, and pass it in apps/api/src/main.ts (`req:game-sessions/fr-021#1`) (tag)
- [x] T060 Log starts, ends, refused reports and the numbers of the plan without accounts and balances in apps/api/src/modules/game-sessions/observe.ts and apps/api/src/modules/outbox/deliver.ts
- [x] T061 Describe sessions, outbox and the change of the ticket key in docs/architecture/data.md, docs/architecture/overview.md and docs/infrastructure/deployment.md
- [ ] T062 Follow quickstart.md and correct what differs in specs/007-game-sessions/quickstart.md
- [ ] T063 Run `pnpm verify`, `specknit lint` and `specknit trace`, and expect all three to pass

## Dependencies and order

- Phase 1, then phase 2. The outbox (T009 to T012) needs only its migration and can be released first, because 004, 009, 011, 012, 013 and 016 wait for it.
- T001, T004, T005 and T006 come before the work of 022 on tickets. They need no other feature and no table.
- Story 1 comes before all others: they need its start and its settlement. Story 2 follows. Without it nobody should pay for a game.
- Story 3 needs only 006 and 022. Stories 4, 5 and 6 are independent of each other, but share `routes.ts`, and stories 2 and 4 share `reports.ts` and `settle.ts`, so one person at a time changes these files.
- Phase 9 needs all stories.

## Parallel work

- In phase 3, the six test files T016 to T021, then rules and interfaces.
- In phase 4, the four test files, and in phase 6 the three.
- The pages of story 6 can be built while the reports are written, with answers of the test.

## Smallest useful delivery

Phases 1 to 4. A player can play for a stake, gets the payout, and loses nothing through a failure. Continues, extra attempts and the history follow alone.

## What waits for other features

T030 is done except for three neighbours: the condition for the closing of a season goes to 026, `sessionsForAdmin` to 023, and guard, switch and participants come
from the features below. `hasOpenSessions`, `settledSessions` and `sessionsForAdmin` are ready in apps/api/src/modules/game-sessions/queries.ts.

## Tags that are still to be set

FR-004, FR-012, FR-015 and FR-020 are built and tested, but the running platform does not have their neighbours yet. Their tags follow, and the
requirement leaves the list in spec.md, as soon as apps/api/src/main.ts passes the real ones:

| Requirement | Waits for |
|---|---|
| FR-004 | `requirePartOpen` of 023 (T049), and the `SessionStartGuard` of 021. Until then every part is open, and a start for a tournament is refused with `not_running` |
| FR-012 | The guard of 021, because an extra attempt belongs to the tournament of its session |
| FR-015 | The participants of 009, 011 and 021. Until then a settlement grants no stitches, XP or tournament score |
| FR-020 | The stitches and XP of 009 and 011, and the loyalty page of 009, to which the note about provisional stitches leads |

| Tag | Place |
|---|---|
| `impl:game-sessions/fr-004` | `start` in apps/api/src/modules/game-sessions/start.ts |
| `test:game-sessions/fr-004` | "is only started for a player who may act, and for a published game" in tests/integration/src/game-sessions/conditions.test.ts |
| `test:game-sessions/fr-004-tournament` | "needs an entry, a game of the tournament, …" in the same file |
| `test:game-sessions/fr-004-finalizing` | "waits for a tournament that is being finalized …" in the same file |
| `test:game-sessions/fr-004-switch` | "is not started while an administrator has switched them off, …" in the same file |
| `impl:game-sessions/fr-012` | `readAttempt` in apps/api/src/modules/game-sessions/start.ts |
| `test:game-sessions/fr-012` | "is a new session with the game, stake and tournament of the ended one, …" in tests/integration/src/game-sessions/extra-attempt.test.ts |
| `impl:game-sessions/fr-015` | `settle` in apps/api/src/modules/game-sessions/settle.ts |
| `test:game-sessions/fr-015` | "records the result, pays, and grants stitches, XP and tournament score together" in tests/integration/src/game-sessions/settlement.test.ts |
| `test:game-sessions/fr-015-blocked` | "does not depend on a block of the account or a withdrawal of the game" in the same file |
| `test:game-sessions/fr-015-rollback` | The `it.each` about loyalty, progression and tournament in the same file |
| `impl:game-sessions/fr-020` | `readEndedSessions` in apps/api/src/modules/game-sessions/read.ts |
| `test:game-sessions/fr-020` | "are read in pages of 20, newest first, …" in tests/integration/src/game-sessions/history.test.ts |
| `test:game-sessions/fr-020-empty`, `-loading`, `-provisional`, `-keyboard`, `-phone` | The tests with the names of the scenarios in tests/e2e/src/game-sessions.spec.ts. The third one is "The stitches of a session before the closing of the last season are provisional" |
