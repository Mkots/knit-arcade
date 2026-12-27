# Tasks: Meteor Rush

**Input**: Design documents from `/specs/018-meteor-rush/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. Tests come before the code in each story.

## Prerequisites

| From | Needed | Kind | Earlier start |
|---|---|---|---|
| The owner | Acceptance of amendment 2.0.0 and of ADR-0026, ADR-0027, ADR-0036 and ADR-0037. ADR-0028 for paid sessions | Decision | None for the module. Only the shapes and texts of the client need no decision |
| game-server | `packages/game-module` with types, random numbers and shared tests | Development | The types and `seedRandom` of its contract are enough to begin |
| game-server | Registry of modules and standalone host | Runtime | User stories 1 to 3 and 5 do without. User story 4 needs them |
| game-integration | Methods for games in `packages/game-protocol`, `packages/game-sdk` and `packages/game-host` | Runtime | The schemas of its contract are enough for the stand-in page |
| game-sessions, wallet | Paid sessions, continues and extra attempts | Runtime | The stand-in page. Only the test of a paid run waits |
| platform-quality | `fast-check` in the repository | Development | Without it, the random runs use the seeds of the game |

platform-quality uses the reference players of Phase 8. They only need Phase 3, so they can be written right after it.

## Phase 1: Setup

- [x] T001 Add the package of the module with its settings in games/meteor-rush/server/package.json, games/meteor-rush/server/tsconfig.json and games/meteor-rush/server/vitest.config.ts, and `games/*/server` to pnpm-workspace.yaml if game-server has not done it
- [x] T002 Add the package of the client with Phaser in games/meteor-rush/package.json, games/meteor-rush/tsconfig.json, games/meteor-rush/vite.config.ts, games/meteor-rush/vitest.config.ts and games/meteor-rush/index.html, and the version of Phaser to the catalog of pnpm-workspace.yaml
- [x] T003 Add the sources `meteor-rush` and `meteor-rush-server` to specknit.toml, and the zones of both packages with what they may import to fallow.toml and tools/fallow-rules.jsonc

## Phase 2: Foundational

- [x] T004 [P] Write the schemas of the commands and of the view and the version of the module in games/meteor-rush/server/src/messages.ts, as the data model says for `Command` and `View`
- [x] T005 [P] Write the constants and the state `Run` of the data model, with an empty step, in games/meteor-rush/server/src/run.ts
- [x] T006 [P] Write the stand-in page that speaks the game protocol, sends written events and records every message of the game, in tests/e2e/src/host-stand-in.ts, shared with memory-grid, and tests/e2e/src/meteor-rush/host-stand-in.ts, and start the client in tests/e2e/playwright.config.ts

## Phase 3: User Story 1 - Survive the shower (P1)

**Goal**: The complete rules. **Independent test**: run them with a fixed seed and a fixed list of commands, without a platform.

- [x] T007 [P] [US1] Test "The ship moves to its target at 15 units a step and stops at the edges" (test:meteor-rush/fr-001) in games/meteor-rush/server/src/ship.test.ts (`req:meteor-rush/fr-001#1`) (tag)
- [x] T008 [P] [US1] Test "The waves of all four intervals come at their times with their number and speed" (test:meteor-rush/fr-002) in games/meteor-rush/server/src/waves.test.ts (`req:meteor-rush/fr-002#1`) (tag)
- [x] T009 [P] [US1] Test "Each wave leaves a passage that shares a lane with the next one" (test:meteor-rush/fr-003) in games/meteor-rush/server/src/passage.test.ts (`req:meteor-rush/fr-003#1`) (tag)
- [x] T010 [P] [US1] Test "24 stars appear in shared lanes, and a touched one is collected once" (test:meteor-rush/fr-004), "The ship has 1 life and touches a star and a meteor in the same step" (test:meteor-rush/fr-004-same-step) in games/meteor-rush/server/src/stars.test.ts (`req:meteor-rush/fr-004#1`) (tag)
- [x] T011 [P] [US1] Test "A hit takes one life and protects the ship for 1 second" (test:meteor-rush/fr-005), "Two meteors touch the ship with 3 lives in the same step" (test:meteor-rush/fr-005-two), "A meteor still touches the ship when its protection ends" (test:meteor-rush/fr-005-touching) in games/meteor-rush/server/src/hits.test.ts (`req:meteor-rush/fr-005#1`) (tag)
- [x] T012 [P] [US1] Test "The score grows with time and stars, and is 0 before the first second" (test:meteor-rush/fr-006), "A score of 700 gives a performance of 291" (test:meteor-rush/fr-008) in games/meteor-rush/server/src/score.test.ts (`req:meteor-rush/fr-006#1`, `req:meteor-rush/fr-008#1`) (tag)
- [x] T013 [P] [US1] Test "A run is completed after 120 seconds and defeated without lives" (test:meteor-rush/fr-007), "The last life is lost in step 2400" (test:meteor-rush/fr-007-last-step), "The same seed and commands give the same run twice" (test:meteor-rush/fr-011) in games/meteor-rush/server/src/run.test.ts (`req:meteor-rush/fr-007#1`, `req:meteor-rush/fr-011#1`) (tag)
- [x] T014 [P] [US1] Test "A changed client cannot move, score or see what comes next" (test:meteor-rush/fr-010), "A command has the target 1e999, the target left or an unknown kind" (test:meteor-rush/fr-010-malformed) in games/meteor-rush/server/src/commands.test.ts (`req:meteor-rush/fr-010#1`) (tag)
- [x] T015 [P] [US1] Test "The best score is reached with each of 1000 seeds" (test:meteor-rush/sc-001), "1000 random runs stay inside of all limits" (test:meteor-rush/sc-002) in games/meteor-rush/server/src/generated.test.ts (`req:meteor-rush/sc-001#1`, `req:meteor-rush/sc-002#1`) (tag)
- [x] T016 [P] [US1] Run the shared tests of game-server for modules in games/meteor-rush/server/src/module.test.ts (`req:meteor-rush/fr-011#1`)
- [x] T017 [P] [US1] Move the ship in games/meteor-rush/server/src/ship.ts (`req:meteor-rush/fr-001#1`) (tag)
- [x] T018 [P] [US1] Draw the passages in games/meteor-rush/server/src/passage.ts (`req:meteor-rush/fr-003#1`) (tag)
- [x] T019 [P] [US1] Let the waves appear and fall in games/meteor-rush/server/src/waves.ts (depends on T018) (`req:meteor-rush/fr-002#1`) (tag)
- [x] T020 [P] [US1] Let the stars appear and be collected in games/meteor-rush/server/src/stars.ts (depends on T018) (`req:meteor-rush/fr-004#1`) (tag)
- [x] T021 [P] [US1] Take lives and protect the ship in games/meteor-rush/server/src/hits.ts (`req:meteor-rush/fr-005#1`) (tag)
- [x] T022 [P] [US1] Calculate score, performance, metrics and the highest score that is left in games/meteor-rush/server/src/score.ts (`req:meteor-rush/fr-006#1`, `req:meteor-rush/fr-008#1`) (tag)
- [x] T023 [US1] Join the parts to one step with the end of a run in games/meteor-rush/server/src/run.ts (`req:meteor-rush/fr-007#1`, `req:meteor-rush/fr-011#1`) (tag)
- [x] T024 [US1] Build the view field by field in games/meteor-rush/server/src/view.ts, and accept only the two commands in the module of games/meteor-rush/server/src/index.ts (`req:meteor-rush/fr-010#1`) (tag)
- [x] T025 [US1] Add the module to the registry of the Game Server in apps/game-server/src/registry.ts (`req:meteor-rush/fr-010#1`)

## Phase 4: User Story 2 - Play on any device (P1)

**Goal**: The run on the screen, with every kind of input. **Independent test**: play in a browser with keys, mouse and finger.

- [x] T026 [P] [US2] Test "The left key is pressed and released while the right key is held" (test:meteor-rush/fr-012-both-keys), "The window loses the focus while the left key is held" (test:meteor-rush/fr-012-focus) with written events and a clock as an argument in games/meteor-rush/src/controls.test.ts (`req:meteor-rush/fr-012#1`)
- [x] T027 [P] [US2] Test "The ship is steered with keys, a mouse and a finger" (test:meteor-rush/fr-012) by the commands that the stand-in page receives in tests/e2e/src/meteor-rush/controls.spec.ts (`req:meteor-rush/fr-012#1`) (tag)
- [x] T028 [P] [US2] Test "The whole game fits into 320 by 480 and 480 by 320 pixels" (test:meteor-rush/fr-013), also the size of buttons and the different outlines of meteor and star, in tests/e2e/src/meteor-rush/layout.spec.ts (`req:meteor-rush/fr-013#1`) (tag)
- [x] T029 [P] [US2] Test "The game says that it is loading until the first state arrives" (test:meteor-rush/fr-018-loading) in tests/e2e/src/meteor-rush/loading.spec.ts (`req:meteor-rush/fr-018#1`)
- [x] T030 [P] [US2] Write the state of the client with loading, playing and ended in games/meteor-rush/src/client-state.ts (`req:meteor-rush/fr-018#1`)
- [x] T031 [P] [US2] Write the English catalog and its fallback in games/meteor-rush/src/texts/en.ts and games/meteor-rush/src/texts/index.ts (`req:meteor-rush/fr-015#1`)
- [x] T032 [P] [US2] Draw the original shapes for both themes in games/meteor-rush/src/textures.ts (`req:meteor-rush/fr-013#1`)
- [x] T033 [P] [US2] Turn keys, pointer and loss of focus into commands in games/meteor-rush/src/controls.ts (`req:meteor-rush/fr-012#1`) (tag)
- [x] T034 [US2] Draw the field between the two latest views in games/meteor-rush/src/field.ts (`req:meteor-rush/fr-013#1`)
- [x] T035 [US2] Show lives, seconds and score, and lay out both formats in games/meteor-rush/src/status.ts and games/meteor-rush/src/style.css (`req:meteor-rush/fr-013#1`) (tag)
- [x] T036 [US2] Show the result in games/meteor-rush/src/result.ts (`req:meteor-rush/fr-008#1`)
- [x] T037 [US2] Connect, load, explain the controls and join the parts in games/meteor-rush/src/main.ts (`req:meteor-rush/fr-012#1`, `req:meteor-rush/fr-018#1`)

## Phase 5: User Story 3 - Go on after a defeat (P2)

**Goal**: Continue, extra attempt, leaving and interruptions. **Independent test**: bring a run to a defeat with the stand-in page and answer the purchase.

- [x] T038 [P] [US3] Test "A continue goes on with 1 life at the same time and score" (test:meteor-rush/fr-009), "A continue is bought while 1 star is on the field" (test:meteor-rush/fr-009-star), "The last life is lost with 9.95 seconds of play left" (test:meteor-rush/fr-009-late) in games/meteor-rush/server/src/continue.test.ts (`req:meteor-rush/fr-009#1`) (tag)
- [x] T039 [P] [US3] Test "The offer shows its time, the score and the highest score that is left" (test:meteor-rush/fr-014), "A continue is declined because the balance is too low" (test:meteor-rush/fr-014-declined), "An extra attempt starts a new run in the same frame" (test:meteor-rush/fr-014-attempt) and every other answer to a purchase in tests/e2e/src/meteor-rush/offers.spec.ts (`req:meteor-rush/fr-014#1`) (tag)
- [x] T040 [P] [US3] Test "The player leaves after a question, and the run ends with its score" (test:meteor-rush/fr-020), "The run ends while the game asks whether to leave" (test:meteor-rush/fr-020-ended) in tests/e2e/src/meteor-rush/leaving.spec.ts (`req:meteor-rush/fr-020#1`) (tag)
- [x] T041 [P] [US3] Test "A lost connection shows a pause, and the return shows the present state" (test:meteor-rush/fr-018), "The tab is hidden for 5 seconds during a run" (test:meteor-rush/fr-018-hidden), "The session ends because of a technical failure" (test:meteor-rush/fr-018-failed) in tests/e2e/src/meteor-rush/interruption.spec.ts (`req:meteor-rush/fr-018#1`) (tag)
- [x] T042 [P] [US3] Go on with 1 life, and allow it only with 10 seconds left, in games/meteor-rush/server/src/continue.ts, used by games/meteor-rush/server/src/index.ts (depends on T024) (`req:meteor-rush/fr-009#1`) (tag)
- [x] T043 [US3] Add pause, offer and failure to the state of the client in games/meteor-rush/src/client-state.ts (`req:meteor-rush/fr-018#1`) (tag)
- [x] T044 [US3] Show offers and answers, and ask for an extra attempt, in games/meteor-rush/src/offers.ts and games/meteor-rush/src/result.ts (`req:meteor-rush/fr-014#1`) (tag)
- [x] T045 [US3] Ask before leaving in games/meteor-rush/src/leaving.ts (`req:meteor-rush/fr-020#1`) (tag)
- [x] T046 [US3] Join offers, leaving and interruptions in games/meteor-rush/src/main.ts (`req:meteor-rush/fr-014#1`, `req:meteor-rush/fr-018#1`, `req:meteor-rush/fr-020#1`)

## Phase 6: User Story 4 - Play without the platform (P2)

**Goal**: The demo alone. **Independent test**: start it while no part of the platform runs, and finish a run.

- [x] T047 [P] [US4] Test "The game is played alone while the platform is off" (test:meteor-rush/fr-019), "A lost demo shows its result without an offer and starts again" (test:meteor-rush/fr-019-demo), "The game is opened without a page around it" (test:meteor-rush/fr-019-alone) in tests/e2e/src/meteor-rush/standalone.spec.ts (`req:meteor-rush/fr-019#1`) (tag)
- [x] T048 [P] [US4] Test "A run is played to its result with one kind of input alone" (test:meteor-rush/sc-003) against the game alone in tests/e2e/src/meteor-rush/complete-run.spec.ts (`req:meteor-rush/sc-003#1`) (tag)
- [x] T049 [US4] Add the command `demo` with the standalone host of game-server to games/meteor-rush/package.json, and start it for the tests in tests/e2e/playwright.config.ts (`req:meteor-rush/fr-019#1`)
- [x] T050 [US4] Say that a demo does not count, start another one, and explain a missing page around the game in games/meteor-rush/src/main.ts and games/meteor-rush/src/result.ts (`req:meteor-rush/fr-019#1`) (tag)

## Phase 7: User Story 5 - Play in a way that suits me (P3)

**Goal**: Preferences, reduced motion and assistive technology. **Independent test**: change each preference during a run.

- [x] T051 [P] [US5] Test "Language, theme and sound follow the platform during a run" (test:meteor-rush/fr-015), "The browser refuses sound before the first input" (test:meteor-rush/fr-015-blocked) in tests/e2e/src/meteor-rush/preferences.spec.ts (`req:meteor-rush/fr-015#1`) (tag)
- [x] T052 [P] [US5] Test "An unknown language is shown in English" (test:meteor-rush/fr-015-language) in games/meteor-rush/src/texts/index.test.ts (`req:meteor-rush/fr-015#1`)
- [x] T053 [P] [US5] Test "With reduced motion only ship, meteors and stars move" (test:meteor-rush/fr-016) with two pictures of the same view in tests/e2e/src/meteor-rush/motion.spec.ts (`req:meteor-rush/fr-016#1`) (tag)
- [x] T054 [P] [US5] Test "All controls and messages work with a keyboard and a screen reader" (test:meteor-rush/fr-017), with axe in both themes, in tests/e2e/src/meteor-rush/assistive.spec.ts (`req:meteor-rush/fr-017#1`) (tag)
- [x] T055 [P] [US5] Calculate four original sounds and play them in games/meteor-rush/src/sounds.ts (`req:meteor-rush/fr-015#1`)
- [x] T056 [P] [US5] Show shaking, particles, background and blinking, or none of them, in games/meteor-rush/src/effects.ts (`req:meteor-rush/fr-016#1`) (tag)
- [x] T057 [P] [US5] Announce start, lost lives, pause, offer and result in games/meteor-rush/src/announcer.ts (`req:meteor-rush/fr-017#1`) (tag)
- [x] T058 [US5] Apply language, theme, sound and motion in games/meteor-rush/src/preferences.ts (`req:meteor-rush/fr-015#1`) (tag)
- [x] T059 [US5] Join preferences, sounds, effects and announcements in games/meteor-rush/src/main.ts, games/meteor-rush/src/field.ts and games/meteor-rush/src/style.css (`req:meteor-rush/fr-015#1`, `req:meteor-rush/fr-016#1`, `req:meteor-rush/fr-017#1`)

## Phase 8: Polish

- [x] T060 [P] Test "Three programs play with a weak, an average and a strong result" (test:meteor-rush/fr-021) with 1000 seeds for each in games/meteor-rush/server/src/reference-players.test.ts (`req:meteor-rush/fr-021#1`) (tag)
- [x] T061 Write the reference players and adjust their skill in games/meteor-rush/server/src/reference-players.ts, and export them in games/meteor-rush/server/package.json (`req:meteor-rush/fr-021#1`) (tag)
- [x] T062 [P] Add the game with its capabilities to infrastructure/games/local.json, its complete definition with the highest score 2400 and the shortest duration of 115 seconds to infrastructure/games/definitions.local.json once game-catalog exists, and its origin to `TRUSTED_GAME_ORIGINS` in .env.example
- [x] T063 [P] Define the static application with the name `meteor` in infrastructure/stacks/meteor-rush.yaml, infrastructure/stacks/static.yaml, infrastructure/operations/src/inventory.ts, infrastructure/operations/src/build.ts and infrastructure/operations/src/smoke.ts, as docs/infrastructure/deployment.md describes
- [x] T064 [P] Update games/README.md, docs/architecture/overview.md and .specify/memory/stack.md with the game, its module, its command and Phaser
- [x] T065 Test the demo through the real page of the platform in tests/e2e/src/meteor-rush/platform.spec.ts (`req:meteor-rush/fr-019#1`)
- [ ] T066 Test a paid run with one continue from the charge to the result in tests/e2e/src/meteor-rush/paid.spec.ts, once game-sessions and wallet exist (`req:meteor-rush/fr-009#1`, `req:meteor-rush/fr-014#1`)
- [ ] T067 The origin of the game is in infrastructure/stacks/web.yaml and infrastructure/stacks/api.yaml. An administrator publishes the definition with the values of the plan in the content management. Ask the owner before anything is deployed
- [ ] T068 Measure the frames per second of the client on a real phone. Its files have 1.6 MB, about 440 KB compressed. Then walk through specs/018-meteor-rush/quickstart.md, and report what was not checked
- [ ] T069 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature meteor-rush`, and expect all to pass

## Dependencies

- Phase 1, then Phase 2, then the stories. Phase 8 comes last.
- User story 1 needs no other story. User story 2 needs the messages of Phase 2 only, because the stand-in page sends written views.
- User story 3 extends the client of user story 2, and the module of user story 1. User story 4 needs both. User story 5 needs the client of user story 2.

## Parallel Work

- All tests of user story 1 are in different files, and so are ship, passages, hits and score.
- One person can build the module (user story 1) while another builds the client (user story 2).

## Smallest Useful Delivery

User stories 1 and 2 with the stand-in page show the game. The first version for visitors also needs user story 4, which is the demo.
