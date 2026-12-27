# Tasks: Player Profile

**Input**: Design documents from `/specs/004-player-profile/`

**Tests** are written before the code that they check, and have to fail first. What is not implemented yet is in the [last section](#tags-that-are-still-to-be-set).

## Prerequisites

| Feature | Needed | Kind | Earlier start with |
|---|---|---|---|
| player-identity | `AccountParticipant`, `requireActiveAccount`, `publicAccounts`, gateway, sign-in in the tests, the parameter `to` of `/sign-in` and `/register` | Runtime | The interface and a stand-in with two accounts |
| wallet | Optional `details` in the error envelope | Runtime | A field of this feature, merged later |
| shop | Starter set with `DEFAULT_ITEMS`, `ownedItems`, `ownsItem`, `itemsById` | Runtime | A stand-in with the 17 items of its data model |
| game-sessions | Outbox, event `game_session.settled`, `settledSessions` | Runtime | The event contract and a stand-in list of sessions |
| tournaments | Event `tournament.finalized` with ranked participants | Runtime for story 3 | The event contract |
| progression, seasons, achievements, game-catalog | `levelOf`, `runningSeason`, `highestTiers`, `gameTitles` | Runtime | Stand-ins in apps/api/src/main.ts that say what is true without these features: level 1, the name of the month, and no achievement |
| app-shell | Header, states of sections, themes, catalogs of texts | Runtime for the pages | Plain elements |
| platform-quality | `fast-check`, builders of test data, clock as an argument | Development | Own seeded generator |

The implementation waits for the acceptance of the proposed decisions that [plan.md](./plan.md) names.

`<next>` is the next free number of a migration at the time of the merge. (tag) marks the one task that sets the tag of a requirement in the code, and the one that sets it in the tests.

## Phase 1: Setup

- [x] T001 [P] Define requests and answers of contracts/http-api.md in packages/contracts/src/player-profile.ts, and export them in packages/contracts/src/index.ts
- [x] T002 [P] Create the four tables of data-model.md in packages/database/src/migrations/<next>-create-player-profile.ts, packages/database/src/migrate.ts and packages/database/src/generated/types.ts
- [x] T003 [P] Write the English texts of both pages, with one sentence for each empty and failed part, in apps/web/src/texts/player-profile.ts

## Phase 2: Foundational

**Purpose**: Every player has a profile, and other modules can show it.

- [x] T004 [P] Test "A new player has the default appearance" (`test:player-profile/fr-001`), "Export contains the profile, and deletion removes it" (`test:player-profile/fr-016`), "Report a settlement after the account was deleted" (`test:player-profile/fr-016-late`) in tests/integration/src/player-profile-account.test.ts (`req:player-profile/fr-001#1`, `req:player-profile/fr-016#1`) (tag)
- [x] T005 [P] Test "A list of 100 players gets its appearances with one request" (`test:player-profile/fr-017`) in tests/integration/src/player-profile-players.test.ts, and that unavailable accounts are missing (`req:player-profile/fr-017#1`) (tag)
- [x] T006 Create, export and delete the profile with the account in apps/api/src/modules/player-profile/account-participant.ts (`req:player-profile/fr-001#1`, `req:player-profile/fr-016#1`) (tag)
- [x] T007 Return the appearance of up to 100 players with three queries in apps/api/src/modules/player-profile/public-players.ts (`req:player-profile/fr-017#1`) (tag)
- [x] T008 Export the module in apps/api/src/modules/player-profile/index.ts, create the empty routes in apps/api/src/modules/player-profile/routes.ts, and register both and the participant in apps/api/src/main.ts and apps/api/src/app.ts

**Checkpoint**: A new account has a complete appearance.

## Phase 3: User Story 1 - Look at a player (P1)

**Goal**: Everybody can open the page of a player. **Independent test**: prepare a player with sessions in two games and compare the page with the data.

### Tests

- [x] T009 [P] [US1] Test "A guest sees the public profile with exactly the allowed fields" (`test:player-profile/fr-004`), "A player without sessions, tournaments and achievements" (`test:player-profile/fr-004-empty`), "The level of the current season is shown" (`test:player-profile/fr-005`), "Open a profile in the first minute of a new season" (`test:player-profile/fr-005-season`), "Guest, other player and owner get the same profile" (`test:player-profile/fr-006`), "Open the profile of WoollyFox0042 as woollyfox0042" (`test:player-profile/fr-006-case`), "Unknown, blocked and deleted players look the same" (`test:player-profile/fr-007`), "Open a profile during a block of one hour and after its end" (`test:player-profile/fr-007-block`), "The highest tier of each achievement is shown" (`test:player-profile/fr-012`) in tests/integration/src/player-profile-public.test.ts (`req:player-profile/fr-004#1`, `req:player-profile/fr-005#1`, `req:player-profile/fr-006#1`, `req:player-profile/fr-007#1`, `req:player-profile/fr-012#1`) (tag)
- [x] T010 [P] [US1] Test "Each played game has its three numbers" (`test:player-profile/fr-008`), "Settle a session with score 0" (`test:player-profile/fr-008-zero`), "Show the statistics of a retired game" (`test:player-profile/fr-008-retired`), "A settled session is counted within 10 seconds" (`test:player-profile/fr-009`), "Report the same settlement three times" (`test:player-profile/fr-009-twice`), "A rebuild gives the same statistics" (`test:player-profile/fr-010`), "Settle a session while the statistics are rebuilt" (`test:player-profile/fr-010-concurrent`) in tests/integration/src/player-profile-statistics.test.ts (`req:player-profile/fr-008#1`, `req:player-profile/fr-009#1`, `req:player-profile/fr-010#1`) (tag)
- [x] T011 [P] [US1] Test "Statistics are exact for 1000 random sessions" (`test:player-profile/sc-003`) in tests/integration/src/player-profile-properties.test.ts (`req:player-profile/sc-003#1`) (tag)
- [x] T012 [P] [US1] Test "Search engines are told not to index a profile" (`test:player-profile/fr-014`), "A failed part offers another try while the others are shown" (`test:player-profile/fr-015`), "A slow profile shows a placeholder" (`test:player-profile/fr-015-loading`), "Load a profile whose avatar picture is missing" (`test:player-profile/fr-015-picture`), "No private value is on the page" (`test:player-profile/sc-001`) in tests/e2e/src/player-profile.spec.ts, with axe in both themes (`req:player-profile/fr-014#1`, `req:player-profile/fr-015#1`, `req:player-profile/sc-001#1`) (tag)

### Implementation

- [x] T013 [P] [US1] Count each settled session once, and rebuild the statistics of one or all players, in apps/api/src/modules/player-profile/statistics.ts (`req:player-profile/fr-008#1`, `req:player-profile/fr-009#1`, `req:player-profile/fr-010#1`) (tag)
- [x] T014 [P] [US1] Add the command `statistics:rebuild` in apps/api/src/rebuild-statistics.ts, apps/api/tsdown.config.ts and apps/api/package.json (depends on T013) (`req:player-profile/fr-010#1`)
- [x] T015 [P] [US1] Join the parts, each with its own query and limit of 2 seconds, in apps/api/src/modules/player-profile/public-profile.ts (`req:player-profile/fr-004#1`, `req:player-profile/fr-005#1`, `req:player-profile/fr-006#1`, `req:player-profile/fr-007#1`, `req:player-profile/fr-012#1`) (tag)
- [x] T016 [US1] Register the consumer of `game_session.settled` in apps/api/src/modules/player-profile/index.ts and apps/api/src/main.ts (`req:player-profile/fr-009#1`)
- [x] T017 [US1] Answer `GET /v1/players/{nickname}` in apps/api/src/modules/player-profile/routes.ts (`req:player-profile/fr-006#1`)
- [x] T018 [P] [US1] Show pictures with a replacement of the same size, and the badge of a player, in apps/web/src/features/player-profile/item-picture.tsx and apps/web/src/features/player-profile/player-badge.tsx (`req:player-profile/fr-017#1`)
- [x] T019 [US1] Render the public page with its parts, the neutral answer and `noindex` in apps/web/src/features/player-profile/public-profile.tsx, apps/web/src/features/player-profile/get-profile.ts and apps/web/src/routes/players.$nickname.tsx (depends on T018) (`req:player-profile/fr-014#1`, `req:player-profile/fr-015#1`) (tag)

**Checkpoint**: A guest sees a complete profile. The history of tournaments is empty.

## Phase 4: User Story 2 - Choose the own appearance (P1)

**Goal**: A player wears what they own. **Independent test**: choose one item of each type with the keyboard, save, and look as a guest.

### Tests

- [x] T020 [P] [US2] Test "A saved combination is on the public profile" (`test:player-profile/fr-002`), "Save two different appearances at the same time" (`test:player-profile/fr-002-tabs`), "An item that is not owned is refused" (`test:player-profile/fr-003`), "Equip an avatar in the place of the frame" (`test:player-profile/fr-003-place`), "Save an owned avatar together with a frame that is not owned" (`test:player-profile/fr-003-whole`) in tests/integration/src/player-profile-appearance.test.ts (`req:player-profile/fr-002#1`, `req:player-profile/fr-003#1`) (tag)
- [x] T021 [P] [US2] Test "A selection is previewed and then saved" (`test:player-profile/fr-013`), "The editor works with the keyboard alone" (`test:player-profile/fr-013-keyboard`), "The editor works at 320 pixels" (`test:player-profile/fr-013-mobile`), "A selection stays after saving failed" (`test:player-profile/fr-013-failure`), "A guest reads what a profile offers and comes back after signing in" (`test:player-profile/fr-018`), "A new appearance is visible at once" (`test:player-profile/sc-002`) in tests/e2e/src/profile-editor.spec.ts (`req:player-profile/fr-013#1`, `req:player-profile/fr-018#1`, `req:player-profile/sc-002#1`) (tag)

### Implementation

- [x] T022 [US2] Store a checked appearance under the lock of the account in apps/api/src/modules/player-profile/appearance.ts (`req:player-profile/fr-002#1`, `req:player-profile/fr-003#1`) (tag)
- [x] T023 [US2] Answer `GET /v1/profile` and `PUT /v1/profile/appearance` in apps/api/src/modules/player-profile/routes.ts (`req:player-profile/fr-002#1`, `req:player-profile/fr-003#1`)
- [x] T024 [US2] Build the editor with preview and native radio buttons in apps/web/src/features/player-profile/appearance-editor.tsx and apps/web/src/routes/profile.tsx (`req:player-profile/fr-013#1`) (tag)
- [x] T025 [US2] Show a guest the explanation with links to `/sign-in?to=/profile` and `/register?to=/profile` in apps/web/src/features/player-profile/guest-profile.tsx, apps/web/src/texts/player-profile.ts and apps/web/src/routes/profile.tsx (`req:player-profile/fr-018#1`) (tag)

**Checkpoint**: A saved appearance is on the public page.

## Phase 5: User Story 3 - Look back at tournaments (P2)

**Goal**: The places of a player stay visible. **Independent test**: finalize a tournament with four players and compare their profiles.

### Tests

- [x] T026 [P] [US3] Test "The history shows places, 10 on each page" (`test:player-profile/fr-011`), "Finish a 51st tournament" (`test:player-profile/fr-011-limit`), "Enter a tournament without a valid attempt" (`test:player-profile/fr-011-unranked`), "Finish a tournament at 00:00 UTC on 27 December" (`test:player-profile/fr-011-midnight`) in tests/integration/src/player-profile-tournaments.test.ts (`req:player-profile/fr-011#1`) (tag)

### Implementation

- [x] T027 [US3] Store the places of `tournament.finalized` as one delivery, and read pages of 10, in apps/api/src/modules/player-profile/tournament-history.ts (`req:player-profile/fr-011#1`) (tag)
- [x] T028 [US3] Register the consumer in apps/api/src/main.ts, and add the part to apps/api/src/modules/player-profile/public-profile.ts (`req:player-profile/fr-011#1`)
- [x] T029 [US3] Show the history with links to its pages in apps/web/src/features/player-profile/public-profile.tsx (`req:player-profile/fr-011#1`)

**Checkpoint**: All parts of the profile have content.

## Phase 6: Polish

- [x] T030 [P] Describe the module and the command in docs/architecture/overview.md, and mark what works in docs/roadmap.md
- [x] T031 [P] Check that every field of the export and of the public answer is in the privacy page of lobby-content, and report a difference to its owner
- [ ] T032 Follow specs/004-player-profile/quickstart.md with a real account
- [x] T033 Run `pnpm check`, `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace` until each exits 0

## Dependencies

- Phase 1 and 2 come first. Story 2 and story 1 can be built at the same time, except for `routes.ts`. Story 3 adds to the files of story 1 and follows it.
- Outside of this feature, shop comes before phase 2, because every profile needs the starter set.

## Parallel work

- T001, T002 and T003 change different files.
- The test files of a story can be written at the same time.
- T013 and T015 are independent of each other.

## Smallest useful delivery

Phases 1 to 3: every player has a public page with the starter set. The editor follows with the first items of the shop.

## Tags that are still to be set

These requirements are built and tested, with stand-ins for functions that other features own. They stay in the list of [spec.md](spec.md) and have no tags until
apps/api/src/main.ts passes the real functions to `createPlayerProfile`. The pull request that connects them sets the tags and removes the requirement from the list.

| Requirement | Missing | Place of the tags |
|---|---|---|
| FR-005 | `levelOf` of 011 and `runningSeason` of 026 | `impl`: `readLevel` in public-profile.ts. `test` for `fr-005` and `fr-005-season`: "The level on the profile" in player-profile-public.test.ts |
| FR-012 | `highestTiers` of 012 | `impl`: the part `achievements` in public-profile.ts. `test`: "shows the highest tier of each achievement" in player-profile-public.test.ts |

The history of tournaments (FR-011) already takes the event `tournament.finalized`, which 021 has to publish as packages/contracts/src/domain-events.ts describes it. Rankings and tournaments
(016, 021) show players with `publicPlayers` and `PlayerBadge`.
