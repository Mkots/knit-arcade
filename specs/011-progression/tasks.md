# Tasks: XP and levels of a season with their rewards

**Input**: Design documents from `/specs/011-progression/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. Tests come before the code that they check.

## Prerequisites

The records 0030, 0032, 0033, 0034, 0036 and 0037 are accepted by the owner. From other features:

| Feature | What is needed | Kind | What allows an earlier start |
|---|---|---|---|
| 003 player identity | Table `account`, `lockAccount`, `AccountParticipant`, sign-in | Runtime | The table with its identifier, and `lockAccount` |
| 026 seasons, stage A | `seasonOf`, `definitionOf`, `levelTrackInUse` | Runtime | `seasonOf` alone is enough for the stories 1 to 3 |
| 026 seasons, stage B | `isFinalized` | Runtime | A stand-in that the test sets |
| 007 game sessions | `SettlementParticipant`, outbox with its consumers, `effects` in the result | Runtime | The interface, and the table of the outbox |
| 008 wallet | `lockWallets`, ledger with `level_reward` | Runtime | Nothing. Value needs the real ledger |
| 014 daily rewards | `effectiveBooster`, `grantBundle` | Runtime | A stand-in that records calls, and a factor of 1000 |
| 015 shop | `itemsById` with the origin, the 12 items with the origin `level` | Runtime | Twelve invented identifiers |
| 021 tournaments | `tournament.finalized` | Runtime | An event written by the test |
| 023 content management | Path for definitions with its assertion | Runtime, only story 4 | Direct call of `applyDefinition` |
| 025 app shell | Layout, states, catalogs | Development, only story 3 | A plain page |

Quests (013), achievements (012), rankings (016), the profile (004) and the closing of seasons need this feature, and not the other way round.

## Phase 1: Setup

- [x] T001 Add `fast-check` to pnpm-workspace.yaml and tests/integration/package.json, unless 008 has done it
- [x] T002 Write the schemas of the [HTTP contract](contracts/http-api.md) in packages/contracts/src/progression.ts, and export them in packages/contracts/src/index.ts

## Phase 2: Foundational

- [x] T003 Create the four tables of [data-model.md](data-model.md) with their checks, keys, indexes and rights in packages/database/src/migrations/0014-create-progression.ts, packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T004 [P] Define the types of the functions that other modules offer in apps/api/src/modules/progression/dependencies.ts
- [x] T005 [P] Prepare accounts, a clock, a barrier and stand-ins for modules that do not exist yet in tests/integration/src/progression-setup.ts (depends on T003, T004)

## Phase 3: User Story 1 - Gain XP by playing (P1)

**Goal**: Every source of XP counts once and in the right season. **Independent test**: settle sessions with known stakes and compare the XP.

- [x] T006 [P] [US1] Test the XP of sessions and active days in tests/integration/src/progression-sessions.test.ts: "A session with a spend of 75 and a booster gives 112 XP, and without one 75" (`test:progression/fr-001`); "A level grants a booster while a session charged before is open" (`test:progression/fr-001-open`); "The first settled session of a day gives 50 XP more, and the second one does not" (`test:progression/fr-002`); "The first session of a day is refunded and the second one settled" (`test:progression/fr-002-refund`); "A session charged at 23:59:59.999 on 31 January and settled at 00:10 on 1 February" (`test:progression/fr-007`) (`req:progression/fr-001#1`, `req:progression/fr-002#1`, `req:progression/fr-007#1`) (tag)
- [x] T007 [P] [US1] Test fixed amounts, repetitions, final seasons and reports in tests/integration/src/progression-awards.test.ts: "An easy and a hard quest give 50 XP each" (`test:progression/fr-003`); "Bronze, silver and gold unlocked together give 850 XP" (`test:progression/fr-004`); "The settlement of the same session arrives twice" (`test:progression/fr-006`); "The same session is awarded with 50 XP and then with 60" (`test:progression/fr-006-conflict`); "XP for a season that is already final" (`test:progression/fr-014`); "One award with two new levels leads to one report of XP and two of levels, and its repetition to none" (`test:progression/fr-017`) (`req:progression/fr-003#1`, `req:progression/fr-004#1`, `req:progression/fr-006#1`, `req:progression/fr-014#1`, `req:progression/fr-017#1`) (tag)
- [x] T008 [P] [US1] Test the XP of tournaments in tests/integration/src/progression-tournaments.test.ts: "The first four of a tournament get 1100, 700, 500 and 100 XP" (`test:progression/fr-005`); "The awards of a tournament are interrupted after half of the players" (`test:progression/fr-005-interrupted`); "A tournament that ends at 00:00 on 1 February" (`test:progression/fr-007-tournament`) (`req:progression/fr-005#1`) (tag)
- [x] T009 [P] [US1] Test export and deletion in tests/integration/src/progression-account.test.ts: "An export contains XP and awards, and a deletion removes them" (`test:progression/fr-018`); "The XP of an achievement arrives after the account was deleted" (`test:progression/fr-018-late`) (`req:progression/fr-018#1`) (tag)
- [x] T010 [US1] Write `XP_AMOUNTS`, the fixed amounts of all sources, in apps/api/src/modules/progression/xp-amounts.ts (`req:progression/fr-003#1`, `req:progression/fr-004#1`) (tag)
- [x] T011 [US1] Write `awardXp` with the locks of account and wallet, repetition, season, booster, progress and events, still without rewards of levels, in apps/api/src/modules/progression/award-xp.ts (`req:progression/fr-006#1`, `req:progression/fr-007#1`, `req:progression/fr-014#1`, `req:progression/fr-017#1`) (tag)
- [x] T012 [P] [US1] Award the spend and the active day as a participant of the settlement in apps/api/src/modules/progression/settlement.ts (`req:progression/fr-001#1`, `req:progression/fr-002#1`) (tag)
- [x] T013 [P] [US1] Award participation and places for each delivery of `tournament.finalized` in apps/api/src/modules/progression/tournament-awards.ts (`req:progression/fr-005#1`) (tag)
- [x] T014 [P] [US1] Export and delete the data of an account as a participant in apps/api/src/modules/progression/account-participant.ts (`req:progression/fr-018#1`) (tag)
- [x] T015 [US1] Pass the participants, the consumer and the dependencies in apps/api/src/main.ts (`req:progression/fr-001#1`, `req:progression/fr-005#1`, `req:progression/fr-018#1`)

## Phase 4: User Story 2 - Reach levels and get their rewards (P1)

**Goal**: Each level pays once in a season. **Independent test**: award XP across one and several thresholds and compare balance, items and boosters.

- [x] T016 [P] [US2] Test all 60 thresholds and the values directly below them in apps/api/src/modules/progression/levels.test.ts: "200 XP in one award at level 1" (`test:progression/fr-008`); "97 350 XP and then 1000 more" (`test:progression/fr-008-top`) (`req:progression/fr-008#1`) (tag)
- [x] T017 [P] [US2] Test rewards, failures and simultaneous awards in tests/integration/src/progression-levels.test.ts: "Level 2 grants 50 beads without a claim" (`test:progression/fr-009`); "Level 10 grants its item, also if it was withdrawn from sale, and an XP booster" (`test:progression/fr-010`); "Level 5 is reached in two seasons and rewarded in both" (`test:progression/fr-011`); "1100 XP in one award at level 1" (`test:progression/fr-011-several`); "Two awards of 150 XP at the same moment" (`test:progression/fr-012`); "The item cannot be granted after the beads were posted" (`test:progression/fr-013`); "A reference month ends at level 19 with 900 beads, 3 items and 3 boosters" (`test:progression/sc-001`) (`req:progression/fr-009#1`, `req:progression/fr-010#1`, `req:progression/fr-011#1`, `req:progression/fr-012#1`, `req:progression/fr-013#1`, `req:progression/sc-001#1`) (tag)
- [x] T018 [P] [US2] Test generated sequences against a model in tests/integration/src/progression-properties.test.ts: "1000 generated sequences of awards end with the sum of the distinct ones and one reward for each level" (`test:progression/sc-002`) (`req:progression/sc-002#1`) (tag)
- [x] T019 [P] [US2] Write `xpForLevel` and `levelForXp` in apps/api/src/modules/progression/levels.ts (`req:progression/fr-008#1`) (tag)
- [x] T020 [P] [US2] Write the default track with the items of the shop in apps/api/src/modules/progression/default-track.ts (`req:progression/fr-016#1`)
- [x] T021 [US2] Build and grant the bundle of a level in apps/api/src/modules/progression/level-rewards.ts (`req:progression/fr-009#1`, `req:progression/fr-010#1`) (tag)
- [x] T022 [US2] Grant every level between the XP before and after, in the transaction of the caller, in apps/api/src/modules/progression/award-xp.ts, and name them in the answer of apps/api/src/modules/progression/settlement.ts (depends on T011, T012) (`req:progression/fr-011#1`, `req:progression/fr-012#1`, `req:progression/fr-013#1`) (tag)
- [x] T023 [US2] Offer `levelOf` to other modules in apps/api/src/modules/progression/season-xp.ts (`req:progression/fr-008#1`). `seasonXp` and `seasonXpPlace` came with 016, and the standings for the closing with stage B of 026, because nothing calls them before

## Phase 5: User Story 3 - See the progress (P1)

**Goal**: A player understands level, XP and rewards. **Independent test**: prepare a player with XP from every source and compare the page.

- [x] T024 [P] [US3] Check the HTTP contract with its rights and errors in tests/integration/src/progression-http.test.ts (`req:progression/fr-019#1`)
- [x] T025 [P] [US3] Test the page and the result of a session, with axe in both themes, in tests/e2e/src/progression.spec.ts: "A player with 1250 XP sees level 5, 150 of 400 XP, all rewards and the sum of each source", "The page works on a phone without scrolling sideways" (`test:progression/fr-019`); "A player without XP sees level 1, 0 of 200 XP and what gives XP" (`test:progression/fr-019-empty`); "A guest is asked to sign in and sees no progress" (`test:progression/fr-019-guest`); "The levels and their rewards are reachable with the keyboard alone" (`test:progression/fr-019-keyboard`); "The progress cannot be read, and the page offers another try" (`test:progression/fr-019-unavailable`); "The result of a session names XP, booster, active day and the new level with its reward as text" (`test:progression/fr-020`) (`req:progression/fr-019#1`, `req:progression/fr-020#1`) (tag)
- [x] T026 [US3] Read the progress of a player in apps/api/src/modules/progression/read-progression.ts (depends on T023, T021) (`req:progression/fr-019#1`)
- [x] T027 [US3] Answer `GET /v1/progression` in apps/api/src/modules/progression/routes.ts, and add the routes in apps/api/src/main.ts (`req:progression/fr-019#1`)
- [x] T028 [US3] Write the texts in apps/web/src/texts/progression.ts (`req:progression/fr-019#1`, `req:progression/fr-020#1`)
- [x] T029 [P] [US3] Build the page in apps/web/src/features/progression/progress-page.tsx and apps/web/src/routes/progress.tsx (`req:progression/fr-019#1`) (tag)
- [x] T030 [P] [US3] Build the XP in the result of a session, with its data by props, in apps/web/src/features/progression/session-progress.tsx, for the play page of 006 (`req:progression/fr-020#1`) (tag)

## Phase 6: User Story 4 - Prepare the items of a season (P2)

**Goal**: A season has its own items. **Independent test**: publish valid and invalid tracks and reach level 5.

- [x] T031 [US4] Test definitions, reasons, the default track and started seasons in tests/integration/src/progression-tracks.test.ts: "A track with 12 items is accepted, and one with 11, a repeated or a starter item is refused with the reason" (`test:progression/fr-015`); "A season without a track of its own grants the items of the default track" (`test:progression/fr-016`); "A track is changed after its season began" (`test:progression/fr-016-started`) (`req:progression/fr-015#1`, `req:progression/fr-016#1`) (tag)
- [x] T032 [US4] Accept definitions of the kind `level-track`, and choose the track of a season, in apps/api/src/modules/progression/level-track.ts (depends on T022) (`req:progression/fr-015#1`, `req:progression/fr-016#1`) (tag)
- [x] T033 [US4] Register the kind `level-track`, and pass `LevelTracks` to seasons, in apps/api/src/definition-modules.ts (`req:progression/fr-015#1`, `req:progression/fr-016#1`)

## Phase 7: Polish

- [x] T034 Replace all stand-ins for modules that exist by now in tests/integration/src/progression-setup.ts, and run SC-001 against real balances, boosters and items (`req:progression/sc-001#1`)
- [x] T035 Describe the module as built in docs/architecture/overview.md and docs/design/foundations.md
- [ ] T036 Follow quickstart.md, and correct it where a step differs
- [ ] T037 Run `pnpm verify` with all tests, `specknit lint` and `specknit trace` until each exits 0

## Dependencies

- Setup and the foundational phase come first.
- Story 2 extends `award-xp.ts` from story 1 and therefore follows it. Story 3 shows levels and follows story 2. Story 4 follows story 2 as well, whose default track works without it.
- The result of a session needs the play page of 006. Until then the end-to-end test opens the component on a stored session.

## Work at the same time

- The four test files of story 1, then settlement, tournaments and account.
- The three test files of story 2, then levels and the default track.
- Page and result of a session after the texts.
- Stories 3 and 4 by different people after story 2.

## Smallest useful delivery

Stories 1 and 2: XP and levels with their rewards. They can be released together with the settlement of 007, before a page shows them.

## Tags that are still to be set

These requirements are built and tested, but nothing on the running platform calls them yet. They stay in the list of [spec.md](spec.md) and have no tags until the feature that
owns the cause calls `awardXp`. Its pull request sets the tags and removes the requirement from the list.

| Requirement | Missing | Place of the tags |
|---|---|---|
| FR-003 | The completed quests of 013 | `impl`: `XP_AMOUNTS` in xp-amounts.ts. `test`: "An easy and a hard quest give 50 XP each" in progression-awards.test.ts |
| FR-004 | The unlocked tiers of 012 | `impl`: `XP_AMOUNTS` in xp-amounts.ts. `test`: "Bronze, silver and gold unlocked together give 850 XP" in progression-awards.test.ts |

The XP of tournaments (FR-005) follow from the event `tournament.finalized`, which 021 has to publish as packages/contracts/src/domain-events.ts describes it.
