# Tasks: Dungeon Run

**Input**: Design documents from `/specs/020-dungeon-run/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. Tests come before the code in each story.

## Prerequisites

| From | Needed | Kind | Earlier start |
|---|---|---|---|
| The owner | Acceptance of the amendment 2.0.0 of the constitution and of ADR-0026, ADR-0027, ADR-0036 and ADR-0037 | Decision | None |
| game-server | `packages/game-module` with types, random numbers and shared tests | Development | The types and `seedRandom` of its contract are enough to begin |
| game-server | Registry of modules and standalone demo | Runtime | User stories 1 to 4 do without, except for the task that changes the registry. User story 5 needs both |
| game-integration | Methods for games in `packages/game-protocol`, `packages/game-sdk` and `packages/game-host` | Runtime | The schemas of its contract are enough for the stand-in page |
| game-sessions, wallet, game-storage | Paid runs, continues, extra attempts, a journal that stays | Runtime | The stand-in page. Only the test of a paid run waits |
| platform-quality | `fast-check` in the repository | Development | Without it, the generated runs use the seeds of the game |

platform-quality uses the reference players of Phase 8. They only need Phase 3, so they can be written right after it.

## Phase 1: Setup

- [x] T001 Add the package of the module with its settings in games/dungeon-run/server/package.json, games/dungeon-run/server/tsconfig.json and games/dungeon-run/server/vitest.config.ts, and `games/*/server` to pnpm-workspace.yaml if game-server has not done it
- [x] T002 Add the package of the client with PixiJS in games/dungeon-run/package.json, games/dungeon-run/tsconfig.json, games/dungeon-run/vite.config.ts, games/dungeon-run/vitest.config.ts and games/dungeon-run/index.html, and the version of PixiJS to the catalog of pnpm-workspace.yaml
- [x] T003 Add the sources `dungeon-run` and `dungeon-run-server` to specknit.toml, and the zones of both packages with what they may import to fallow.toml and tools/fallow-rules.jsonc

## Phase 2: Foundational

- [x] T004 [P] Write the schemas of the commands and of the view and the version of the module in games/dungeon-run/server/src/messages.ts, as the data model says for `Command`, `View` and `Event`
- [x] T005 [P] Write the types and constants of the data model for `Run`, `Floor` and `Monster` in games/dungeon-run/server/src/run.ts
- [x] T006 [P] Write the search for distances around blocked cells in games/dungeon-run/server/src/distances.ts
- [x] T007 [P] Write the stand-in page that speaks the game protocol, sends written events or runs the real module with a fixed seed, and records every message of the game, in tests/e2e/src/host-stand-in.ts for all games, tests/e2e/src/dungeon-run/game-page.ts and tests/e2e/src/dungeon-run/rules.ts, and start the client in tests/e2e/playwright.config.ts

## Phase 3: User Story 1 - Play a run (P1)

**Goal**: The complete rules. **Independent test**: run them with a fixed seed and a written list of commands, without a platform.

- [x] T008 [P] [US1] Test "A run starts on floor 1 with 3 monsters, and floor 5 has 9" (test:dungeon-run/fr-001), "Every cell of a floor can be reached without crossing the staircase" (test:dungeon-run/fr-002), "The generator finds no valid floor in 200 tries" (test:dungeon-run/fr-002-fallback), "10 000 seeds give 50 000 valid floors" (test:dungeon-run/sc-001) in games/dungeon-run/server/src/floor.test.ts (`req:dungeon-run/fr-001#1`, `req:dungeon-run/fr-002#1`, `req:dungeon-run/sc-001#1`) (tag)
- [x] T009 [P] [US1] Test "The hero steps, attacks and waits, one action in each turn" (test:dungeon-run/fr-004), "The hero moves against a wall in the first turn" (test:dungeon-run/fr-004-blocked), "A chest opens once, and the staircase leads to the next floor" (test:dungeon-run/fr-007) in games/dungeon-run/server/src/turn.test.ts (`req:dungeon-run/fr-004#1`, `req:dungeon-run/fr-007#1`) (tag)
- [x] T010 [P] [US1] Test "A moth acts in every turn and a beetle in every second one" (test:dungeon-run/fr-005), "Two moths want the same free cell" (test:dungeon-run/fr-005-contention), "Health is kept from floor to floor" (test:dungeon-run/fr-006), "Two moths attack a hero with 1 health" (test:dungeon-run/fr-006-zero) in games/dungeon-run/server/src/monsters.test.ts (`req:dungeon-run/fr-005#1`, `req:dungeon-run/fr-006#1`) (tag)
- [x] T011 [P] [US1] Test "The end of a run on floor 1 without a chest gives 0, and the best run 1000" (test:dungeon-run/fr-008), "The player leaves on floor 4 with 3 chests and 7 health" (test:dungeon-run/fr-008-left) in games/dungeon-run/server/src/score.test.ts (`req:dungeon-run/fr-008#1`) (tag)
- [x] T012 [P] [US1] Test "A run ends after 300 turns or after 600 seconds" (test:dungeon-run/fr-009), "The hero takes the stairs of floor 5 in turn 300" (test:dungeon-run/fr-009-last-turn), "The hero loses the last health in turn 300" (test:dungeon-run/fr-009-defeat) in games/dungeon-run/server/src/run.test.ts (`req:dungeon-run/fr-009#1`) (tag)
- [x] T013 [P] [US1] Test "The client never gets the seed or a later floor" (test:dungeon-run/fr-011), by the names of all fields in games/dungeon-run/server/src/view.test.ts (`req:dungeon-run/fr-011#1`) (tag)
- [x] T014 [P] [US1] Test "The same seed and commands give the same run twice" (test:dungeon-run/fr-003), "A changed client sends a score or a position" (test:dungeon-run/fr-012), "A command arrives after the end of the run" (test:dungeon-run/fr-012-ended) in games/dungeon-run/server/src/index.test.ts (`req:dungeon-run/fr-003#1`, `req:dungeon-run/fr-012#1`) (tag)
- [x] T015 [P] [US1] Run the shared tests of game-server for modules in games/dungeon-run/server/src/module.test.ts (`req:dungeon-run/fr-003#1`)
- [x] T016 [P] [US1] Write the five fixed layouts in games/dungeon-run/server/src/fixed-floors.ts (`req:dungeon-run/fr-002#1`)
- [x] T017 [P] [US1] Make and check floors in games/dungeon-run/server/src/floor.ts (depends on T016) (`req:dungeon-run/fr-001#1`, `req:dungeon-run/fr-002#1`) (tag)
- [x] T018 [P] [US1] Let the monsters act and hurt the hero in games/dungeon-run/server/src/monsters.ts (`req:dungeon-run/fr-005#1`, `req:dungeon-run/fr-006#1`) (tag)
- [x] T019 [P] [US1] Calculate score, performance and metrics in games/dungeon-run/server/src/score.ts (`req:dungeon-run/fr-008#1`) (tag)
- [x] T020 [US1] Play one turn with step, attack, waiting, chest and staircase in games/dungeon-run/server/src/turn.ts (`req:dungeon-run/fr-004#1`, `req:dungeon-run/fr-007#1`) (tag)
- [x] T021 [US1] Start a run and end it at the limits of turns and time in games/dungeon-run/server/src/run.ts (`req:dungeon-run/fr-003#1`, `req:dungeon-run/fr-009#1`) (tag)
- [x] T022 [US1] Build the view field by field in games/dungeon-run/server/src/view.ts (`req:dungeon-run/fr-011#1`) (tag)
- [x] T023 [US1] Join the parts to the module, and accept only the two commands, in games/dungeon-run/server/src/index.ts (`req:dungeon-run/fr-012#1`) (tag)
- [x] T024 [US1] Add the module to the registry of the Game Server in apps/game-server/src/registry.ts (`req:dungeon-run/fr-012#1`)

## Phase 4: User Story 2 - Play with any device and without seeing the picture (P1)

**Goal**: The run on the screen, in words, and with every kind of input. **Independent test**: finish the same run with each kind of input on the stand-in page.

- [x] T025 [P] [US2] Test "Every action works with keys, pointer and buttons" (test:dungeon-run/fr-013), and the size of the buttons, in tests/e2e/src/dungeon-run/controls.spec.ts (`req:dungeon-run/fr-013#1`) (tag)
- [x] T026 [P] [US2] Test "A key is held down while the answer takes 1 second" (test:dungeon-run/fr-013-held) with written events in games/dungeon-run/src/controls.test.ts (`req:dungeon-run/fr-013#1`)
- [x] T027 [P] [US2] Test "The whole game fits a width of 320 pixels" (test:dungeon-run/fr-014), "The game says that it is loading until the first state arrives" (test:dungeon-run/fr-014-loading), and both warnings at 30 turns and 60 seconds, in tests/e2e/src/dungeon-run/layout.spec.ts (`req:dungeon-run/fr-014#1`) (tag)
- [x] T028 [P] [US2] Test "A turn is described once with the health that is left" (test:dungeon-run/fr-015), "The browser cannot draw the picture" (test:dungeon-run/fr-015-no-picture), with axe in both themes, in tests/e2e/src/dungeon-run/assistive.spec.ts (`req:dungeon-run/fr-015#1`) (tag)
- [x] T029 [P] [US2] Test "Language, theme, sound and motion change during a run" (test:dungeon-run/fr-020), a language that does not exist, and the tutorial that is skipped and opened again, in tests/e2e/src/dungeon-run/preferences.spec.ts (`req:dungeon-run/fr-020#1`) (tag)
- [x] T030 [P] [US2] Test "A run is finished with the keyboard only" (test:dungeon-run/sc-002), "A run is finished by touch only, and by texts and buttons only" (test:dungeon-run/sc-002) with the real module and a fixed seed in tests/e2e/src/dungeon-run/inputs.spec.ts (`req:dungeon-run/sc-002#1`) (tag)
- [x] T031 [P] [US2] Write the state of the client with loading, playing, paused and ended in games/dungeon-run/src/client-state.ts (`req:dungeon-run/fr-014#1`)
- [x] T032 [P] [US2] Write the English catalog and its fallback in games/dungeon-run/src/texts/en.ts and games/dungeon-run/src/texts/index.ts (`req:dungeon-run/fr-020#1`)
- [x] T033 [P] [US2] Draw the original pictures of the list in the specification in games/dungeon-run/src/pictures.ts, readable in both themes, and load them in games/dungeon-run/src/sprites.ts (`req:dungeon-run/fr-014#1`)
- [x] T034 [P] [US2] Make the seven original sounds from notes, and play them, in games/dungeon-run/src/sounds.ts (`req:dungeon-run/fr-020#1`)
- [x] T035 [P] [US2] Turn keys, pointer and buttons into one command at a time in games/dungeon-run/src/controls.ts (`req:dungeon-run/fr-013#1`) (tag)
- [x] T036 [US2] Draw floor, figures and animations of at most 200 ms in games/dungeon-run/src/scene.ts (`req:dungeon-run/fr-014#1`)
- [x] T037 [US2] Show state, warnings and controls, and lay them out from 320 pixels, in games/dungeon-run/src/status.ts and games/dungeon-run/src/style.css (`req:dungeon-run/fr-014#1`) (tag)
- [x] T038 [US2] Describe the floor and the last turn in words in games/dungeon-run/src/description.ts (`req:dungeon-run/fr-015#1`) (tag)
- [x] T039 [US2] Show the tutorial in games/dungeon-run/src/tutorial.ts (`req:dungeon-run/fr-020#1`)
- [x] T040 [US2] Apply language, theme, sound and motion in games/dungeon-run/src/preferences.ts (`req:dungeon-run/fr-020#1`) (tag)
- [x] T041 [US2] Show the start screen in games/dungeon-run/src/start.ts, and connect to the page and join the parts in games/dungeon-run/src/main.ts (`req:dungeon-run/fr-013#1`, `req:dungeon-run/fr-014#1`, `req:dungeon-run/fr-015#1`, `req:dungeon-run/fr-020#1`)

## Phase 5: User Story 3 - Go on or try again (P2)

**Goal**: Continue, end screen, extra attempt and leaving. **Independent test**: lose, continue, lose again, finish, and start another attempt on the stand-in page.

- [x] T042 [P] [US3] Test "A bought continue gives 5 health on the same cell" (test:dungeon-run/fr-010), "A defeat with monsters or walls on all eight cells around the hero" (test:dungeon-run/fr-010-surrounded) in games/dungeon-run/server/src/continue.test.ts (`req:dungeon-run/fr-010#1`) (tag)
- [x] T043 [P] [US3] Test "The player decides for 30 seconds after 599 seconds of play" (test:dungeon-run/fr-009-waiting) in games/dungeon-run/server/src/time.test.ts (`req:dungeon-run/fr-009#1`)
- [x] T044 [P] [US3] Test "The end screen explains the score, and another attempt starts in the same frame" (test:dungeon-run/fr-019), "The platform declines a continue because of the balance" (test:dungeon-run/fr-019-declined), "The run ends because of a technical failure" (test:dungeon-run/fr-019-failed), "A guest starts another attempt without a purchase" (test:dungeon-run/fr-019-demo), "The player ends the run while a continue is offered on floor 3 with 3 chests" (test:dungeon-run/fr-019-offer-ended), and the question before leaving, in tests/e2e/src/dungeon-run/end.spec.ts (`req:dungeon-run/fr-019#1`) (tag)
- [x] T045 [US3] Let a run go on in games/dungeon-run/server/src/continue.ts and games/dungeon-run/server/src/index.ts (`req:dungeon-run/fr-010#1`) (tag)
- [x] T046 [P] [US3] Show the offer of a continue and the answers of the platform in games/dungeon-run/src/offer.ts (`req:dungeon-run/fr-019#1`)
- [x] T047 [P] [US3] Ask before leaving in games/dungeon-run/src/leaving.ts (`req:dungeon-run/fr-019#1`)
- [x] T048 [P] [US3] Show the end screen and ask for another attempt in games/dungeon-run/src/result.ts (`req:dungeon-run/fr-019#1`) (tag)
- [x] T049 [US3] Join offer, end and leaving in games/dungeon-run/src/client-state.ts and games/dungeon-run/src/main.ts (`req:dungeon-run/fr-019#1`)

## Phase 6: User Story 5 - Play while the platform is off (P2)

**Goal**: The demo. **Independent test**: finish two runs with nothing else running.

- [x] T050 [P] [US5] Test "The demo works while the platform is off" (test:dungeon-run/sc-003), where a request to any other address fails the test, in tests/e2e/src/dungeon-run/alone.spec.ts (`req:dungeon-run/sc-003#1`) (tag)
- [x] T051 [US5] Add the command `demo` to games/dungeon-run/package.json (`req:dungeon-run/sc-003#1`)

## Phase 7: User Story 4 - Come back (P3)

**Goal**: Journal, quests and achievements. **Independent test**: finish a run, open the game again, and make saving fail.

- [x] T052 [P] [US4] Test "The journal is there again after the next start" (test:dungeon-run/fr-016), "A player without a journal gets the defaults" (test:dungeon-run/fr-016-empty), "The journal names an unknown colour" (test:dungeon-run/fr-016-invalid), "The journal cannot be loaded or saved" (test:dungeon-run/fr-017), "The journal has format 2 and the game knows format 1" (test:dungeon-run/fr-017-newer), "Another device saved 3 runs in between" (test:dungeon-run/fr-017-conflict) with a stand-in for the connection in games/dungeon-run/src/journal.test.ts (`req:dungeon-run/fr-016#1`, `req:dungeon-run/fr-017#1`) (tag)
- [x] T053 [P] [US4] Test "A quest that this run completed is shown as completed" (test:dungeon-run/fr-018), "The platform names no quest and no achievement" (test:dungeon-run/fr-018-empty) in tests/e2e/src/dungeon-run/progress.spec.ts (`req:dungeon-run/fr-018#1`) (tag)
- [x] T054 [US4] Read and check the journal, and write its fields after a run, the tutorial and a new colour, in games/dungeon-run/src/journal.ts (`req:dungeon-run/fr-016#1`) (tag)
- [x] T055 [US4] Join two journals and handle failures in games/dungeon-run/src/journal-saving.ts (`req:dungeon-run/fr-017#1`) (tag)
- [x] T056 [US4] Show quests and achievements in games/dungeon-run/src/progress.ts (`req:dungeon-run/fr-018#1`) (tag)
- [x] T057 [US4] Add journal, choice of the colour, quests and achievements to the start screen and the end screen in games/dungeon-run/src/start.ts, games/dungeon-run/src/result.ts, games/dungeon-run/src/scene.ts and games/dungeon-run/src/main.ts (`req:dungeon-run/fr-016#1`, `req:dungeon-run/fr-017#1`, `req:dungeon-run/fr-018#1`)

## Phase 8: Polish

- [x] T058 [P] Test "Three levels of skill reach three different results" (test:dungeon-run/fr-021) with 1000 seeds for each in games/dungeon-run/server/src/reference-players.test.ts (`req:dungeon-run/fr-021#1`) (tag)
- [x] T059 Write the reference players in games/dungeon-run/server/src/reference-players.ts, and export them in games/dungeon-run/server/package.json (`req:dungeon-run/fr-021#1`) (tag)
- [x] T060 [P] Add the game with its capabilities to infrastructure/games/local.json, and its origin to `TRUSTED_GAME_ORIGINS` in .env.example
- [x] T061 [P] Define the static application with the name `dungeon` in infrastructure/stacks/dungeon-run.yaml, infrastructure/stacks/static.yaml, infrastructure/operations/src/inventory.ts, infrastructure/operations/src/build.ts and infrastructure/operations/src/smoke.ts, as docs/infrastructure/deployment.md describes
- [x] T062 [P] Update games/README.md, docs/architecture/overview.md and .specify/memory/stack.md with the game, its module, its command and PixiJS
- [ ] T063 Test a paid run with one continue, an extra attempt and the journal after a new start in tests/e2e/src/dungeon-run/paid.spec.ts, once game-sessions, wallet and game-storage exist (`req:dungeon-run/fr-010#1`, `req:dungeon-run/fr-016#1`, `req:dungeon-run/fr-019#1`)
  Until it passes, FR-016, FR-017 and FR-019 are listed as not implemented, because nobody can save a journal or buy anything on the platform. Their code and tests are finished
  against the stand-in and have no tags. Set them then:

  | Tags | Place |
  |---|---|
  | `impl` of fr-016, of fr-017 and of fr-019 | `journalSchema` in games/dungeon-run/src/journal.ts, `createJournalKeeper` in games/dungeon-run/src/journal-saving.ts, `createResult` in games/dungeon-run/src/result.ts |
  | `test` of fr-016, fr-016-empty, fr-016-invalid, fr-017, fr-017-newer and fr-017-conflict | The tests in games/dungeon-run/src/journal.test.ts, in this order |
  | `test` of fr-019, fr-019-declined, fr-019-failed, fr-019-demo and fr-019-offer-ended | The describe and the four tests after it in tests/e2e/src/dungeon-run/end.spec.ts, in this order |
- [x] T064 Add the game to infrastructure/games/production.json and its origin to infrastructure/stacks/web.yaml. Ask the owner before anything is deployed
- [ ] T065 Measure the size of the client and the time of a turn, walk through specs/020-dungeon-run/quickstart.md, and report what was not checked
- [ ] T066 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature dungeon-run`, and expect all to pass

## Dependencies

- Phase 2 needs Phase 1, and all stories need Phase 2.
- User story 2 needs the module of user story 1 for its last test. Its other tests use written events.
- User story 3 needs the rules of user story 1 and the screen of user story 2.
- User story 5 needs user stories 1 to 3, and the standalone demo of game-server.
- User story 4 needs the screens of user stories 2 and 3.
- Phase 8 needs all stories, except for T058 and T059, which only need user story 1.

`specknit tasks waves` lets different stories begin at the same time. With one person, keep the order of the phases.

## Parallel Work

- User story 1: all tests from T008 to T015 together, then T016, T018 and T019.
- User story 2: the tests from T025 to T030, then state, texts, pictures, sounds and controls from T031 to T035.
- One person can write the module while another one builds the client against the stand-in page, as soon as T004 is done.

## Smallest Useful Delivery

User stories 1 and 2 on the stand-in page: a complete run with every kind of input, but without purchases and journal. With user story 5 it can be shown to others.
