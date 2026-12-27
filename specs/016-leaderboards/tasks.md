# Tasks: Leaderboards

**Input**: Design documents from `/specs/016-leaderboards/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. Tests come before the code that they check.

## Prerequisites

The records 0033, 0034, 0036 and 0037 are accepted by the owner. From other features:

| Feature | What is needed | Kind | What allows an earlier start |
|---|---|---|---|
| 011 progression, stories 1 and 2 | `seasonXp`, `seasonXpPlace`, `levelForXp`, `xp.awarded` | Runtime | Its tables with rows written by the test |
| 003 player identity | `blockedAccounts`, `lockAccount`, `account.closed`, `AccountParticipant` | Runtime | A list that the test sets |
| 004 player profile | `publicPlayers` | Runtime | A stand-in with invented nicknames |
| 005 game catalog | `gameTitles`, page of a game | Runtime, only story 2 | A stand-in with two games |
| 007 game sessions | `game_session.settled`, `settledSessions`, outbox | Runtime, stories 2 and 3 | Events written by the test |
| 026 seasons, stage A | `seasonOf` | Runtime | Nothing else is needed for the stories 1 to 3 |
| 026 seasons, stage B | `seasonState`, `seasonResults`, `season.finalized` | Runtime, only story 4 | A stand-in with one finished season |
| 024 lobby content | `describe-page.ts`, `listing.ts` | Runtime, only for search engines | The page works without them |
| 025 app shell | Layout, states, catalogs | Development | A plain page |

026 needs `seasonOrder` from the foundational phase of this feature for its closing. It is one pure function and can be built first.

## Phase 1: Setup

- [x] T001 Add `fast-check` to pnpm-workspace.yaml and tests/integration/package.json, unless 008 or 011 has done it
- [x] T002 Write the schemas of the [HTTP contract](contracts/http-api.md) in packages/contracts/src/leaderboards.ts, and export them in packages/contracts/src/index.ts

## Phase 2: Foundational

- [x] T003 Create `game_best_score` and `game_ranking_fill` of [data-model.md](data-model.md) with their keys, index and rights in packages/database/src/migrations/<next>-leaderboards.ts, packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T004 [P] Define the types of the functions that other modules offer in apps/api/src/modules/leaderboards/dependencies.ts
- [x] T005 [P] Write `seasonOrder` in apps/api/src/modules/leaderboards/season-order.ts with its cases in apps/api/src/modules/leaderboards/season-order.test.ts, and offer it to 026 (`req:leaderboards/fr-001#1`) (tag)
- [x] T006 [P] Prepare players in bulk, a clock, a loop that runs step by step, and stand-ins for modules that do not exist yet in tests/integration/src/leaderboards-setup.ts (depends on T003, T004)

## Phase 3: User Story 1 - See the season ranking (P1)

**Goal**: Everybody sees the first 100, and a player their own place. **Independent test**: prepare 150 players and read as a guest and from three places.

- [x] T007 [P] [US1] Test order, places, neighbours and public fields in tests/integration/src/leaderboards-season.test.ts: "Players are ordered by XP, and at equal XP by who reached it first" (`test:leaderboards/fr-001`); "Two players reach 500 XP in the same millisecond" (`test:leaderboards/fr-001-tie`); "A guest sees the first 100 of 150 players with nickname, appearance, level and XP" (`test:leaderboards/fr-002`); "A player on place 130 of 150 also sees the places 128 to 132" (`test:leaderboards/fr-003`); "The own places 100 and 101" (`test:leaderboards/fr-003-border`), "The own place is the last of 130" (`test:leaderboards/fr-003-last`); "A player without XP reads that they have no place yet" (`test:leaderboards/fr-003-none`); "No answer contains an identifier, and a guest gets no own place" (`test:leaderboards/fr-014`) (`req:leaderboards/fr-001#1`, `req:leaderboards/fr-002#1`, `req:leaderboards/fr-003#1`, `req:leaderboards/fr-014#1`) (tag)
- [x] T008 [P] [US1] Test the page as a guest and as a player, with axe in both themes, in tests/e2e/src/rankings.spec.ts: "A ranking without entries says what leads to a place" (`test:leaderboards/fr-010`); "A ranking cannot be read, and only its section says so and offers another try" (`test:leaderboards/fr-010-unavailable`); "Both rankings explain in one sentence what counts, and until when" (`test:leaderboards/fr-015`); "The table is announced as a table, and the own row has a text, with the keyboard alone", "The ranking fits into 320 pixels without scrolling sideways" (`test:leaderboards/fr-016`) (`req:leaderboards/fr-010#1`, `req:leaderboards/fr-015#1`, `req:leaderboards/fr-016#1`) (tag)
- [x] T009 [US1] Read first places, own place and neighbours from PostgreSQL in one state, with names and levels, in apps/api/src/modules/leaderboards/read-season.ts (`req:leaderboards/fr-002#1`, `req:leaderboards/fr-003#1`, `req:leaderboards/fr-014#1`) (tag)
- [x] T010 [US1] Answer `GET /v1/leaderboards/season` in apps/api/src/modules/leaderboards/routes.ts, and add the routes in apps/api/src/app.ts (`req:leaderboards/fr-002#1`, `req:leaderboards/fr-014#1`)
- [x] T011 [US1] Write the texts in apps/web/src/texts/leaderboards.ts (`req:leaderboards/fr-010#1`, `req:leaderboards/fr-015#1`)
- [x] T012 [US1] Build the table with the own entry for 320 pixels in apps/web/src/features/leaderboards/ranking-table.tsx (`req:leaderboards/fr-016#1`) (tag)
- [x] T013 [US1] Build the page with explanation, empty and failed state in apps/web/src/features/leaderboards/rankings-page.tsx and apps/web/src/routes/rankings.tsx (`req:leaderboards/fr-010#1`, `req:leaderboards/fr-015#1`) (tag)

## Phase 4: User Story 2 - See the ranking of a game (P1)

**Goal**: The best scores of the season are on the page of a game. **Independent test**: settle several sessions of several players and compare.

- [x] T014 [US2] Test best scores, seasons, hidden games, the first fill and the deletion of an account in tests/integration/src/leaderboards-games.test.ts: "The best of three scores of a player is listed once among the first 50 of a game" (`test:leaderboards/fr-005`); "A best score of 900 is reached a second time" (`test:leaderboards/fr-005-tie`); "The ranking of a hidden game is opened" (`test:leaderboards/fr-005-hidden`); "A session is abandoned with a score of 40" (`test:leaderboards/fr-006`), "A session charged on 31 January is settled on 1 February" (`test:leaderboards/fr-006-late`); "The first fill stops after half of the sessions" (`test:leaderboards/fr-006-fill`); "An export contains the best scores, a deletion removes them, and a late report does not bring them back" (`test:leaderboards/fr-017`); "An account is deleted before its old scores are taken over" (`test:leaderboards/fr-017-fill`) (`req:leaderboards/fr-005#1`, `req:leaderboards/fr-006#1`, `req:leaderboards/fr-017#1`) (tag)
- [x] T015 [US2] Store best scores from `game_session.settled` after `lockAccount`, and read them, in apps/api/src/modules/leaderboards/game-scores.ts (`req:leaderboards/fr-005#1`, `req:leaderboards/fr-006#1`) (tag)
- [x] T016 [US2] Take over the sessions from before this feature at the start, one account at a time after `lockAccount` and without closed ones, repeat it until `game_ranking_fill` has the season, in apps/api/src/modules/leaderboards/fill-scores.ts and apps/api/src/main.ts (depends on T015) (`req:leaderboards/fr-006#1`, `req:leaderboards/fr-017#1`)
- [x] T017 [US2] Export and delete the best scores of an account as a participant in apps/api/src/modules/leaderboards/account-participant.ts (`req:leaderboards/fr-017#1`) (tag)
- [x] T018 [US2] Answer `GET /v1/leaderboards/games/{gameId}` in apps/api/src/modules/leaderboards/routes.ts, and pass consumer and participant in apps/api/src/main.ts (depends on T010) (`req:leaderboards/fr-005#1`, `req:leaderboards/fr-017#1`)
- [x] T019 [US2] Build the section with the first 10 places in apps/web/src/features/leaderboards/game-ranking.tsx for the page of 005, and the view of a game in apps/web/src/features/leaderboards/rankings-page.tsx (depends on T013) (`req:leaderboards/fr-005#1`, `req:leaderboards/fr-015#1`)

## Phase 5: User Story 3 - Rely on the ranking (P1)

**Goal**: The copy in Valkey is current, and its loss changes nothing that a visitor sees. **Independent test**: empty the store while players get XP and compare.

- [x] T020 [P] [US3] Test changes, reports in another order, blocks and the limit of 5 seconds in tests/integration/src/leaderboards-changes.test.ts: "New XP, a better score, a block and a deletion are visible after 5 seconds" (`test:leaderboards/fr-004`); "The report about 300 XP arrives after the one about 400 XP" (`test:leaderboards/fr-007`); "A blocked and a deleted player disappear, and the others move up" (`test:leaderboards/fr-011`); "A block of one hour ends without a report" (`test:leaderboards/fr-011-expired`) (`req:leaderboards/fr-004#1`, `req:leaderboards/fr-007#1`, `req:leaderboards/fr-011#1`) (tag)
- [x] T021 [P] [US3] Test a lost, a damaged and an unreachable store, and the rebuild of 10 000 players, in tests/integration/src/leaderboards-rebuild.test.ts: "All stored rankings are lost while XP is awarded" (`test:leaderboards/fr-008`); "Only the sorted entries of a season are lost" (`test:leaderboards/fr-008-partial`), "The rankings are lost between two pages of a rebuild" (`test:leaderboards/fr-008-rebuild`); "The store cannot be reached for 60 seconds" (`test:leaderboards/fr-009`); "All rankings are lost and an award is applied before the next reading" (`test:leaderboards/fr-009-award`); "A ranking of 10 000 players is rebuilt within 30 seconds, without a wrong place meanwhile" (`test:leaderboards/sc-001`) (`req:leaderboards/fr-008#1`, `req:leaderboards/fr-009#1`, `req:leaderboards/sc-001#1`) (tag)
- [x] T022 [P] [US3] Test generated sequences against sorting in tests/integration/src/leaderboards-properties.test.ts: "1000 generated sequences end with the order of the sorted lasting data" (`test:leaderboards/sc-002`) (`req:leaderboards/sc-002#1`) (tag)
- [x] T023 [US3] Write keys and the scripts that begin, change, check and read a generation, and refuse an incomplete one, in apps/api/src/modules/leaderboards/ranking-store.ts (`req:leaderboards/fr-007#1`, `req:leaderboards/fr-008#1`)
- [x] T024 [US3] Write the loop with its consumers, blocks and rebuild in apps/api/src/modules/leaderboards/projector.ts (`req:leaderboards/fr-004#1`, `req:leaderboards/fr-007#1`, `req:leaderboards/fr-008#1`, `req:leaderboards/fr-011#1`) (tag)
- [x] T025 [US3] Read the ranking from the store, and from PostgreSQL if it is missing, incomplete or slower than 200 ms, in apps/api/src/modules/leaderboards/read-season.ts (depends on T009) (`req:leaderboards/fr-009#1`) (tag)
- [x] T026 [US3] Start and stop the loop, and pass its consumers, in apps/api/src/main.ts (`req:leaderboards/fr-004#1`, `req:leaderboards/fr-008#1`)

## Phase 6: User Story 4 - Look back at a finished season (P2)

**Goal**: A finished season stays as it ended. **Independent test**: finalize a season, award XP in the next one, and compare.

- [x] T027 [US4] Test the change of the season, final places, gaps and seasons that do not exist in tests/integration/src/leaderboards-finished.test.ts: "The ranking of January is read at 00:05 on 1 February" (`test:leaderboards/fr-012`); "A finished season shows its final places, whatever happens later" (`test:leaderboards/fr-013`); "A player of the first 100 of a finished season is deleted" (`test:leaderboards/fr-013-hidden`); "The seasons 2026-13, 1999-01 and the next month are asked for" (`test:leaderboards/fr-013-unknown`) (`req:leaderboards/fr-012#1`, `req:leaderboards/fr-013#1`) (tag)
- [x] T028 [US4] Join final results with public players in apps/api/src/modules/leaderboards/final-season.ts, with its cases in apps/api/src/modules/leaderboards/final-season.test.ts (`req:leaderboards/fr-013#1`) (tag)
- [x] T029 [US4] Follow the closing season as provisional, and drop it with `season.finalized`, in apps/api/src/modules/leaderboards/projector.ts, apps/api/src/modules/leaderboards/read-season.ts and apps/api/src/modules/leaderboards/game-scores.ts (depends on T024, T025, T015) (`req:leaderboards/fr-012#1`) (tag)
- [x] T030 [US4] Pass the functions of seasons in apps/api/src/main.ts, and add the choice of a season in apps/web/src/features/leaderboards/rankings-page.tsx (`req:leaderboards/fr-012#1`, `req:leaderboards/fr-013#1`)

## Phase 7: Search engines

- [x] T031 Test title, description, canonical address and what may be listed in tests/e2e/src/rankings.spec.ts: "The season ranking may be listed with one address, and the ranking of a game or a season asked for by name may not" (`test:leaderboards/fr-018`) (depends on T030) (`req:leaderboards/fr-018#1`) (tag)
- [x] T032 Describe the page with apps/web/src/features/search-engines/describe-page.ts, and set for each view and state in apps/web/src/features/search-engines/listing.ts whether it is listed, in apps/web/src/routes/rankings.tsx (depends on T031) (`req:leaderboards/fr-018#1`) (tag)

## Phase 8: Polish

- [x] T033 Replace all stand-ins for modules that exist by now in tests/integration/src/leaderboards-setup.ts
- [x] T034 Describe the module, its keys and its rebuild as built in docs/architecture/data.md and docs/architecture/overview.md
- [ ] T035 Follow quickstart.md, and correct it where a step differs
- [ ] T036 Run `pnpm verify` with all tests, `specknit lint` and `specknit trace` until each exits 0

## Dependencies

- Setup and the foundational phase come first.
- Story 1 works completely with PostgreSQL. Story 3 puts the copy in Valkey before it and therefore follows it.
- Story 2 shares `routes.ts` and `rankings-page.tsx` with story 1 and follows it. Story 4 extends the loop of story 3.
- The phase for search engines needs the page with all its views and 024.

## Work at the same time

- Order, interfaces and the setup of the tests in the foundational phase.
- The two test files of story 1. The three test files of story 3.
- Stories 2 and 3 by different people after story 1. Only `apps/api/src/main.ts` is changed by both.

## Smallest useful delivery

Story 1: the ranking of the season, read from PostgreSQL. It is correct without Valkey, and players miss nothing until there are many of them.
