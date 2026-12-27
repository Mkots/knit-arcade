# Tasks: Memory Grid

**Input**: Design documents from `/specs/019-memory-grid/`: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md), [quickstart.md](./quickstart.md), [edges.md](./edges.md), [scenarios.md](./scenarios.md)

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. Each test is written first and has to fail before the code exists.

**Format**: `[P]` runs beside its neighbours, `[US1]` names the user story, `(tag)` marks the task that carries the tag of the requirement.

## Prerequisites

This is the first game that is connected from end to end. The first delivery, a demo, needs only the three features below. It needs no account, no
wallet, no game session of the platform and no CMS.

| Feature | What is needed | Kind | Earlier start with |
|---|---|---|---|
| Decisions, accepted on 2026-12-27 | Acceptance of amendment 2.0.0 of the constitution and of ADR-0026, ADR-0027, ADR-0036 and ADR-0037 by the owner | Before T004 | T001 to T003 do not depend on them |
| 022 game-server | `packages/game-module` with types, random numbers and shared tests | Development, for US1 | The [contract](../022-game-server/contracts/game-module.md) alone: the rules in T011 to T017 only need its types |
| 022 game-server | The registry of modules and the standalone host with its command | Run time, for US4 | US1 to US3 with written views |
| 006 game-integration | SDK groups `play` and `preferences`, the play page and demo mode | Run time, for US1 | The module: T004, T011 to T017 and T020 to T023 |
| 005 game-catalog | A demo of a game from the file or the catalog | Run time, for T047 only | `infrastructure/games/local.json`, which exists |
| 006 game-integration | SDK groups `purchases` and `progress` | Run time, for US5 and US6 | Answers of the stand-ins |
| 007 game-sessions, 008 wallet, 003 player-identity | Paid sessions | Run time, for T071 only | Answers of the stand-ins |
| 012 achievements, 013 daily-quests | Lists of progress | Run time, no task waits for them | Empty lists |
| 028 platform-quality | `fast-check` in the catalog of the workspace | Development, for T066 | This feature adds it, if it is the first one |

## Phase 1: Setup

- [X] T001 Add the packages games/memory-grid/package.json, games/memory-grid/tsconfig.json, games/memory-grid/vite.config.ts with port 4102, games/memory-grid/index.html, games/memory-grid/server/package.json and games/memory-grid/server/tsconfig.json, and add `games/*/server` to pnpm-workspace.yaml if game-server has not done it
- [X] T002 [P] Add games/memory-grid/vitest.config.ts and games/memory-grid/server/vitest.config.ts with the sources `memory-grid` and `memory-grid-server`, and both sources to specknit.toml
- [X] T003 [P] Add the zone of the server module, its permission for `game-module`, and the permission of the client and of the tests for the messages to fallow.toml and tools/fallow-rules.jsonc

## Phase 2: Foundational

**Purpose**: What every story needs: the messages, the shell of the client and written views for the tests.

- [X] T004 Write the schemas of command and view and the version of the module in games/memory-grid/server/src/messages.ts, after data-model.md `Command` and `View`
- [X] T005 [P] Write views for the tests, from the start to each end, in tests/e2e/src/memory-grid/views.ts (depends on T004)
- [X] T006 [P] Draw the eight motifs and the back of the cards as original SVG files in games/memory-grid/src/motifs/ and list them with their numbers in games/memory-grid/src/motifs.ts (depends on T004)
- [X] T007 [P] Write the typed catalog with its fallback in games/memory-grid/src/texts/en.ts and games/memory-grid/src/texts/index.ts
- [X] T008 Write the state of the client from the events of the SDK in games/memory-grid/src/client-state.ts, with tests in games/memory-grid/src/client-state.test.ts
- [X] T009 Connect with the SDK, ask for the capabilities and report readiness in games/memory-grid/src/main.ts, with the layout in games/memory-grid/src/style.css
- [X] T010 Build and serve the game for the browser tests in tests/e2e/playwright.config.ts and tests/e2e/src/addresses.ts, trust its origin there, and add it to tests/e2e/src/registry.ts and tests/e2e/package.json

**Checkpoint**: The client connects to the play page and says that it is loading.

## Phase 3: User Story 1 - Find all pairs (Priority: P1)

**Goal**: Turns, score and secret cards. **Independent test**: play the module with a known order, find all pairs with three mismatches, and compare the score with 820.

### Tests for User Story 1

- [X] T011 [P] [US1] Test "Sixteen cards lie face down, and every order is equally likely" (test:memory-grid/fr-001) with 64 000 fixed seeds in games/memory-grid/server/src/deck.test.ts (`req:memory-grid/fr-001#1`) (tag)
- [X] T012 [P] [US1] Test "Two equal cards stay visible as a pair, and two different ones count as a mismatch" (test:memory-grid/fr-002) in games/memory-grid/server/src/turns.test.ts (`req:memory-grid/fr-002#1`) (tag)
- [X] T013 [US1] Test "Cards 1, 2 and 3 are selected before the first answer arrives" (test:memory-grid/fr-002-burst) in games/memory-grid/server/src/turns.test.ts (`req:memory-grid/fr-002#1`)
- [X] T014 [P] [US1] Test "Selecting an open or found card changes nothing" (test:memory-grid/fr-003) in games/memory-grid/server/src/refused.test.ts (`req:memory-grid/fr-003#1`) (tag)
- [X] T015 [US1] Test "Card 6 is selected twice as the second card of a turn" (test:memory-grid/fr-003-double) and "Card 17 is requested" (test:memory-grid/fr-003-unknown) in games/memory-grid/server/src/refused.test.ts (`req:memory-grid/fr-003#1`)
- [X] T016 [P] [US1] Test "No message shows the motif of a closed card, also after the end" (test:memory-grid/fr-004) on the bytes of each view and refusal in games/memory-grid/server/src/view.test.ts (`req:memory-grid/fr-004#1`) (tag)
- [X] T017 [P] [US1] Test "The last pair is found after 9 mismatches" (test:memory-grid/fr-008) and each other number of mismatches in games/memory-grid/server/src/score.test.ts (`req:memory-grid/fr-008#1`) (tag)
- [X] T018 [P] [US1] Test "A changed client cannot change the board, and the game only sends selections" (test:memory-grid/fr-010) and "The game says that it is loading until the first state arrives" (test:memory-grid/fr-010-loading) in tests/e2e/src/memory-grid/play.spec.ts (`req:memory-grid/fr-010#1`) (tag)
- [X] T019 [P] [US1] Test "The eight motifs differ without colour in both themes" (test:memory-grid/fr-018) by comparing one-coloured pictures in tests/e2e/src/memory-grid/motifs.spec.ts (`req:memory-grid/fr-018#1`) (tag)

### Implementation for User Story 1

- [X] T020 [P] [US1] Deal the cards in games/memory-grid/server/src/deck.ts (`req:memory-grid/fr-001#1`) (tag)
- [X] T021 [P] [US1] Calculate the score in games/memory-grid/server/src/score.ts (`req:memory-grid/fr-008#1`) (tag)
- [X] T022 [US1] Apply selections and refuse those without effect in games/memory-grid/server/src/turns.ts (`req:memory-grid/fr-002#1`, `req:memory-grid/fr-003#1`) (tag)
- [X] T023 [US1] Build the view without closed cards in games/memory-grid/server/src/view.ts, and offer the module in games/memory-grid/server/src/index.ts with the shared tests of game-server in games/memory-grid/server/src/module.test.ts (`req:memory-grid/fr-004#1`) (tag)
- [X] T024 [US1] Draw the board from the last view and send selections in games/memory-grid/src/board.ts (`req:memory-grid/fr-010#1`) (tag)
- [X] T025 [US1] Finish the outlines and names of the motifs for both themes in games/memory-grid/src/motifs.ts and games/memory-grid/src/style.css (`req:memory-grid/fr-018#1`) (tag)

**Checkpoint**: The module plays a whole attempt, and the client shows each written view.

## Phase 4: User Story 2 - Lose fairly (Priority: P1)

**Goal**: Limits and one result. **Independent test**: ten mismatches in one attempt, 180 steps in another one, and both results.

### Tests for User Story 2

- [X] T026 [P] [US2] Test "The tenth mismatch happens with 6 found pairs" (test:memory-grid/fr-005) in games/memory-grid/server/src/mismatches.test.ts (`req:memory-grid/fr-005#1`) (tag)
- [X] T027 [P] [US2] Test "The time runs out, and the attempt ends without an offer" (test:memory-grid/fr-006) and "Card 16 for the last pair is selected when 180 seconds are over" (test:memory-grid/fr-006-late) in games/memory-grid/server/src/time.test.ts (`req:memory-grid/fr-006#1`) (tag)
- [X] T028 [P] [US2] Test "A completed, a lost and an abandoned attempt each have one result" (test:memory-grid/fr-009) and "The player leaves with 3 found pairs" (test:memory-grid/fr-009-left) through the Game Server, which decides the outcome, in apps/game-server/src/memory-grid.test.ts (`req:memory-grid/fr-009#1`) (tag)

### Implementation for User Story 2

- [X] T029 [US2] End the attempt with the last allowed mismatch in games/memory-grid/server/src/limits.ts and games/memory-grid/server/src/turns.ts (depends on T022) (`req:memory-grid/fr-005#1`) (tag)
- [X] T030 [US2] Count the steps and end the attempt after 180 in games/memory-grid/server/src/time.ts (`req:memory-grid/fr-006#1`) (tag)
- [X] T031 [US2] Give the result with its numbers in games/memory-grid/server/src/result.ts, and connect limits, time and result in games/memory-grid/server/src/index.ts (depends on T021, T023) (`req:memory-grid/fr-009#1`) (tag)

**Checkpoint**: The rules without continues are complete.

## Phase 5: User Story 3 - Play without a mouse or without seeing the board (Priority: P1)

**Goal**: Keyboard, small screen and announcements. **Independent test**: play written views with the keyboard only, and compare each announcement with the view.

### Tests for User Story 3

- [X] T032 [P] [US3] Test "The whole board and the status fit into 320 by 480 pixels" (test:memory-grid/fr-011) in tests/e2e/src/memory-grid/small-screen.spec.ts (`req:memory-grid/fr-011#1`) (tag)
- [X] T033 [P] [US3] Test "The board is played with arrow keys, Enter and Space" (test:memory-grid/fr-016) in tests/e2e/src/memory-grid/keyboard.spec.ts (`req:memory-grid/fr-016#1`) (tag)
- [X] T034 [P] [US3] Test "Every change is announced, and every card has a name" (test:memory-grid/fr-017) in tests/e2e/src/memory-grid/screen-reader.spec.ts (`req:memory-grid/fr-017#1`) (tag)

### Implementation for User Story 3

- [X] T035 [US3] Show pairs, mismatches, time and score beside the board without scrolling in games/memory-grid/src/status.ts and games/memory-grid/src/style.css (`req:memory-grid/fr-011#1`) (tag)
- [X] T036 [US3] Move the focus and keep it in games/memory-grid/src/focus.ts, used by games/memory-grid/src/board.ts (depends on T024) (`req:memory-grid/fr-016#1`) (tag)
- [X] T037 [US3] Announce turns, time, interruptions, offers and results once in games/memory-grid/src/announcer.ts, with tests of the sentences in games/memory-grid/src/announcer.test.ts (`req:memory-grid/fr-017#1`) (tag)

**Checkpoint**: The board works with keyboard, touch and a screen reader.

## Phase 6: User Story 4 - Play a demo, on the platform or alone (Priority: P1)

**Goal**: The first game from end to end. **Independent test**: stop the platform, start the game alone, complete an attempt and start another one.

### Tests for User Story 4

- [X] T038 [P] [US4] Test "The game is played alone while the platform is off" (test:memory-grid/fr-019) with a program that reads the names of the cards in tests/e2e/src/memory-grid/alone.spec.ts and tests/e2e/src/memory-grid/player.ts (`req:memory-grid/fr-019#1`) (tag)
- [X] T039 [US4] Test "A whole attempt is completed with the keyboard, also at 320 pixels" (test:memory-grid/sc-001) in tests/e2e/src/memory-grid/alone.spec.ts (`req:memory-grid/sc-001#1`) (tag)
- [X] T040 [P] [US4] Test "After a demo, another attempt starts without a purchase" (test:memory-grid/fr-013-demo) in tests/e2e/src/memory-grid/result.spec.ts (`req:memory-grid/fr-013#1`)
- [X] T041 [P] [US4] Test "The connection of a paid attempt returns after 20 seconds" (test:memory-grid/fr-020), "The connection of a demo attempt is lost" (test:memory-grid/fr-020-demo) and "The game is opened without a page of the platform" (test:memory-grid/fr-020-alone) in tests/e2e/src/memory-grid/interruptions.spec.ts (`req:memory-grid/fr-020#1`) (tag)

### Implementation for User Story 4

- [X] T042 [US4] Show the result with its parts and start another demo in games/memory-grid/src/result.ts (`req:memory-grid/fr-013#1`)
- [X] T043 [US4] Close the board during an interruption and explain a missing page in games/memory-grid/src/interruption.ts, used by games/memory-grid/src/main.ts (`req:memory-grid/fr-020#1`) (tag)
- [X] T044 [US4] Register the module in the registry of the Game Server in apps/game-server/src/registry.ts (depends on T031) (`req:memory-grid/fr-019#1`)
- [X] T045 [US4] Add the command `demo` with the standalone host of game-server to games/memory-grid/package.json (`req:memory-grid/fr-019#1`) (tag)
- [X] T046 [US4] Add the game to infrastructure/games/local.json and its origin to .env.example (depends on T010) (`req:memory-grid/fr-019#1`)
- [X] T047 [US4] Test a whole demo as a guest through the real play page and the real Game Server, without a request about a session to the Platform API, in tests/e2e/src/memory-grid/platform-demo.spec.ts (`req:memory-grid/fr-019#1`)

**Checkpoint**: First delivery. A guest plays the game on the platform, and a developer plays it alone.

## Phase 7: User Story 5 - Go on after a defeat (Priority: P2)

**Goal**: Continue and extra attempt. **Independent test**: ten mismatches with stand-ins for a paid session, a confirmed continue, and the remaining pairs.

### Tests for User Story 5

- [X] T048 [P] [US5] Test "A confirmed continue allows three more mismatches and keeps the board" (test:memory-grid/fr-007) and "The second continue is used up by mismatch 16" (test:memory-grid/fr-007-twice) in games/memory-grid/server/src/continue.test.ts (`req:memory-grid/fr-007#1`) (tag)
- [X] T049 [P] [US5] Test "The last pair is found after one continue and 12 mismatches" (test:memory-grid/fr-008-continue) in games/memory-grid/server/src/score.test.ts (`req:memory-grid/fr-008#1`)
- [X] T050 [P] [US5] Test "The player ends the attempt with 5 found pairs while a continue is offered" (test:memory-grid/fr-009-offer) in apps/game-server/src/memory-grid.test.ts (`req:memory-grid/fr-009#1`)
- [X] T051 [P] [US5] Test "The offer names the score, the three mismatches, the limit of 400 and the time left" (test:memory-grid/fr-012) in tests/e2e/src/memory-grid/offer.spec.ts (`req:memory-grid/fr-012#1`) (tag)
- [X] T052 [P] [US5] Test "The result shows its parts, and an extra attempt deals a new board" (test:memory-grid/fr-013) and "A declined extra attempt is explained, and the result stays" (test:memory-grid/fr-013-declined) with each reason in tests/e2e/src/memory-grid/result.spec.ts (`req:memory-grid/fr-013#1`) (tag)

### Implementation for User Story 5

- [X] T053 [US5] Apply a continue in games/memory-grid/server/src/continue.ts, used by games/memory-grid/server/src/index.ts (depends on T029, T031) (`req:memory-grid/fr-007#1`) (tag)
- [X] T054 [US5] Ask for purchases and explain each answer in games/memory-grid/src/purchases.ts, with tests in games/memory-grid/src/purchases.test.ts (`req:memory-grid/fr-012#1`, `req:memory-grid/fr-013#1`)
- [X] T055 [US5] Show the offer with its time in games/memory-grid/src/offer.ts (`req:memory-grid/fr-012#1`) (tag)
- [X] T056 [US5] Offer the extra attempt after a paid session in games/memory-grid/src/result.ts (depends on T042) (`req:memory-grid/fr-013#1`) (tag)

**Checkpoint**: Both purchases work against the stand-ins.

## Phase 8: User Story 6 - See progress and own preferences in the game (Priority: P3)

**Goal**: The game fits into the platform. **Independent test**: change theme and sound during an attempt, and deliver a changed quest.

### Tests for User Story 6

- [X] T057 [P] [US6] Test "Quests and achievements show their progress and follow a change" (test:memory-grid/fr-014) in tests/e2e/src/memory-grid/progress.spec.ts (`req:memory-grid/fr-014#1`) (tag)
- [X] T058 [US6] Test "No quest and no achievement belongs to the game" (test:memory-grid/fr-014-empty), "A guest reads that progress needs an account" (test:memory-grid/fr-014-guest) and "The list of progress fails during an attempt" (test:memory-grid/fr-014-failed) in tests/e2e/src/memory-grid/progress.spec.ts (`req:memory-grid/fr-014#1`)
- [X] T059 [P] [US6] Test "Theme, sound and motion follow the platform during an attempt" (test:memory-grid/fr-015) and "The platform sets the language de" (test:memory-grid/fr-015-language) in tests/e2e/src/memory-grid/preferences.spec.ts (`req:memory-grid/fr-015#1`) (tag)

### Implementation for User Story 6

- [X] T060 [P] [US6] Show the four contents of the progress in games/memory-grid/src/progress.ts (`req:memory-grid/fr-014#1`) (tag)
- [X] T061 [P] [US6] Record or synthesize the six original sounds in games/memory-grid/src/sounds.ts and play them there (`req:memory-grid/fr-015#1`)
- [X] T062 [US6] Apply language, theme, sound and reduced motion in games/memory-grid/src/preferences.ts, used by games/memory-grid/src/main.ts and games/memory-grid/src/style.css (`req:memory-grid/fr-015#1`) (tag)

**Checkpoint**: All functions of the SDK that this game uses are visible.

## Phase 9: Polish

- [X] T063 [P] Write the reference players with three levels in games/memory-grid/server/src/reference-players.ts, with tests in games/memory-grid/server/src/reference-players.test.ts, for the simulation and the load test of platform-quality
- [X] T064 [P] Update games/README.md and docs/architecture/overview.md with the game, its server module and its command
- [X] T065 [P] Test "The check for accessibility finds nothing in any view and theme" (test:memory-grid/sc-003) in tests/e2e/src/memory-grid/accessibility.spec.ts (`req:memory-grid/sc-003#1`) (tag)
- [X] T066 [P] Test "Every generated attempt ends with exactly one correct result" (test:memory-grid/sc-002) with 1000 attempts through the Game Server in apps/game-server/src/memory-grid.test.ts (`req:memory-grid/sc-002#1`) (tag)
- [X] T067 Correct what T065 and T066 find in games/memory-grid/src/ and games/memory-grid/server/src/ (`req:memory-grid/sc-002#1`, `req:memory-grid/sc-003#1`)
- [X] T068 Define the static application in infrastructure/stacks/memory-grid.yaml, infrastructure/stacks/static.yaml, infrastructure/operations/src/inventory.ts and infrastructure/operations/src/build.ts, and its name in infrastructure/operations/src/smoke.ts, as docs/infrastructure/deployment.md describes
- [X] T069 Add the game to infrastructure/games/production.json and its origin to infrastructure/stacks/web.yaml. Ask the owner before anything is deployed
- [ ] T070 Listen to an attempt with a screen reader and walk through specs/019-memory-grid/quickstart.md, and report what was not checked
- [ ] T071 Test a paid session with one continue from the charge to the result in tests/e2e/src/memory-grid/paid.spec.ts, once game-sessions and wallet exist (`req:memory-grid/fr-007#1`)
- [ ] T072 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature memory-grid`, and expect all to pass

## Dependencies

- Phase 1 comes first, then phase 2, which blocks all stories.
- US1 has the module and the board that all other stories use. US2 adds limits to the module and US3 the client for everybody. US2 and US3 do not touch each other.
- US4 needs the module of US2 and the board of US1. It is the first point at which the game can be shown.
- US5 needs US2 for the defeat and US4 for the result. US6 only needs the client of US1.
- T071 waits for other features. If they come later, the task moves to the feature game-sessions, and T072 does not wait for it. Such a move is recorded here.

## Parallel Work

- In US1, the tests T011, T012, T014, T016 and T017 of the module, and T018 and T019 of the client.
- After US1, one person can take US2 and another one US3.
- US6 beside US5: both change the client, but only games/memory-grid/src/main.ts is shared.

## First Delivery

US1 to US4: a demo on the platform and alone, with the rules, the keyboard, the screen reader and the small screen. It needs game-server, game-integration and
game-catalog, and nothing that moves value.

## Notes

- T005 and all browser tests except T038, T039 and T047 use `tests/e2e/src/memory-grid/host-stand-in.ts` instead of the play page, see the test strategy in plan.md.
- T045: a `package.json` cannot have a tag, so `impl:memory-grid/fr-019` stands at the line of the game in apps/game-server/src/registry.ts, which the command and the platform share.
- T069: the definitions are complete, and nothing was deployed. After the merge, `memory.knit-arcade.win` needs `pnpm infra:bootstrap` and then a release.
- T070 needs a person with a screen reader. T071 waits for the purchases of game-integration (phase 4 there), game-sessions and wallet.
