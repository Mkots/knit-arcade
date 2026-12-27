# Tasks: Game Server

**Input**: Design documents from `/specs/022-game-server/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. Tests come before the code of their story and must fail first.

## Prerequisites

Nothing starts before the owner has accepted the amendment 2.0.0 of the constitution and ADR-0026, ADR-0027 and ADR-0028. ADR-0036 is needed for the property test in user story 1.

| Feature | What is needed | Kind | Earlier start |
|---|---|---|---|
| 007 game-sessions | `packages/game-tickets`, the schemas in `packages/contracts/src/session-reports.ts`, and the running endpoints | Both packages for development, endpoints at run time | Phase 2 of 007 has the schemas, `signTicket` and `verifyTicket`. They are done before T012 and T022. Nothing else of 007 is needed for phases 1 to 7. The stand-in for the Platform API of T010 replaces the endpoints |
| 006 game-integration | `play-client.ts` in `packages/game-host` and the functions of the SDK, for the standalone demo and the check of production | Development of phases 8 and 9. They start after 006 has built both | None. Phases 1 to 7 use the WebSocket client of the tests, and 006 builds on them |
| 018, 019, 020 games | Their modules for the registry | Run time | The counter game of this feature. Each game adds its own line to the registry |
| 002 production-infrastructure | Stacks, inventory, credentials and releases | Exists | |

## Phase 1: Setup

- [x] T001 Create the packages packages/play-protocol/package.json, packages/game-module/package.json, apps/game-server/package.json and tests/counter-game/package.json with their settings for TypeScript, Vitest and tsdown, and add `ws`, `@types/ws` and `fast-check` to pnpm-workspace.yaml
- [x] T002 Add the zones and allowed imports of the new packages to fallow.toml, the sources `play-protocol`, `game-module`, `game-server` and `counter-game` to specknit.toml, and the settings of the plan to .env.example and turbo.json. Check that a zone for games/<id>/server is not swallowed by the one for games/<id>

## Phase 2: Foundational

- [x] T003 [P] Test the schemas and limits of the play protocol with the examples of its contract in packages/play-protocol/src/messages.test.ts
- [x] T004 [P] Test that the shared tests name the broken rule for seven broken modules, and that random numbers are repeatable and uniform, in packages/game-module/src/testing/describe-game-module.test.ts: "The same seed and commands give the same result" (test:game-server/fr-003) and "A module that breaks a rule of the contract fails the shared tests with the name of the rule" (test:game-server/fr-003-broken) (`req:game-server/fr-003#1`) (tag)
- [x] T005 [P] Write the messages and limits in packages/play-protocol/src/client-messages.ts, packages/play-protocol/src/server-messages.ts, packages/play-protocol/src/limits.ts and packages/play-protocol/src/index.ts (depends on T003)
- [x] T006 [P] Write the types and random numbers in packages/game-module/src/module.ts, packages/game-module/src/random.ts and packages/game-module/src/index.ts, and the shared tests in packages/game-module/src/testing/describe-game-module.ts (depends on T004) (`req:game-server/fr-003#1`) (tag)
- [x] T007 [P] Write the counter game with module, messages, commands that fail in each way, and its own run of the shared tests in tests/counter-game/src/module.ts, tests/counter-game/src/messages.ts and tests/counter-game/src/module.test.ts (depends on T006) (`req:game-server/fr-003#1`)
- [x] T008 Validate the settings, with tests, in apps/game-server/src/config.ts and apps/game-server/src/config.test.ts
- [x] T009 Write the messages between server and worker in apps/game-server/src/worker-messages.ts, and stand-ins for worker and Platform API in the process in apps/game-server/src/stand-ins.ts
- [x] T010 Write the stand-in for the Platform API over HTTP, the WebSocket client and the start of a real server with the counter game in tests/integration/src/game-server/platform-stand-in.ts, tests/integration/src/game-server/play-client.ts and tests/integration/src/game-server/game-server-process.ts

**Checkpoint**: both contracts exist as code, and a module can be tested without a server.

## Phase 3: User Story 1 - Play by rules that nobody can change (P1)

**Goal**: A paid session runs from its ticket to one reported result. **Independent test**: play the counter game with the stand-in for the Platform API, honestly and with forged messages.

- [x] T011 [P] [US1] Test admission in apps/game-server/src/admission.test.ts: "A connection from a foreign origin, with an old client or without a first message is refused with its reason" (test:game-server/fr-004) (`req:game-server/fr-004#1`) (tag)
- [x] T012 [P] [US1] Test tickets and the start in apps/game-server/src/start.test.ts: "A player starts a paid session with a valid ticket and gets the first state" (test:game-server/fr-005), "A used, changed or expired ticket starts no game" (test:game-server/fr-005-ticket), "The same ticket arrives twice at the same time" (test:game-server/fr-005-twice), "The Platform API does not confirm a start for 10 seconds" (test:game-server/fr-005-unconfirmed), "The Platform API confirms a start after 11 seconds" (test:game-server/fr-005-late) with a `start` and a `resume` ticket, without a new ticket, and with a page that left before the confirmation (`req:game-server/fr-005#1`) (tag)
- [x] T013 [P] [US1] Test the order in apps/game-server/src/commands.test.ts: "A repeated command has no second effect" (test:game-server/fr-007), "Command 3 arrives after command 1" (test:game-server/fr-007-gap) (`req:game-server/fr-007#1`) (tag)
- [x] T014 [P] [US1] Test limits and slow receivers in apps/game-server/src/message-limits.test.ts and apps/game-server/src/outbox.test.ts: "The 31st command within one second is refused, and the 32nd a second later is applied" (test:game-server/fr-008), "A client reads nothing while 200 states are made" (test:game-server/fr-008-slow) (`req:game-server/fr-008#1`) (tag)
- [x] T015 [P] [US1] Test game time in apps/game-server/src/game-clock.test.ts: "Game time stands still during a pause and an offer" (test:game-server/fr-010), "The worker is 8 steps late" (test:game-server/fr-010-late) (`req:game-server/fr-010#1`) (tag)
- [x] T016 [P] [US1] Test the end in apps/game-server/src/ends.test.ts: "The time limit and the last command arrive together, and there is one result" (test:game-server/fr-014), leaving during an offer, and that nothing changes a result later (`req:game-server/fr-014#1`) (tag)
- [x] T017 [P] [US1] Test reports in apps/game-server/src/reports.test.ts: "The result of a paid session is reported with all its fields" (test:game-server/fr-015), "The Platform API is down for 2 minutes when a game ends" (test:game-server/fr-015-outage), "The Platform API refuses a result as implausible" (test:game-server/fr-015-refused), and giving up after 15 minutes (`req:game-server/fr-015#1`) (tag)
- [x] T018 [P] [US1] Test the lease in apps/game-server/src/lease.test.ts: "The lease is renewed until the result is accepted" (test:game-server/fr-016), "The Platform API closes a session that is still running" (test:game-server/fr-016-closed) (`req:game-server/fr-016#1`) (tag)
- [x] T019 [P] [US1] Test "1000 generated sequences of messages give the result of the accepted commands" (test:game-server/sc-001) with fast-check in apps/game-server/src/forged-messages.test.ts (`req:game-server/sc-001#1`) (tag)
- [x] T020 [P] [US1] Test "A changed client claims a score, and the score stays" (test:game-server/fr-002) against the real server in tests/integration/src/game-server/rules.test.ts, and that no message contains the seed or the complete state (`req:game-server/fr-002#1`) (tag)
- [x] T021 [P] [US1] Implement admission in apps/game-server/src/admission.ts (depends on T011) (`req:game-server/fr-004#1`) (tag)
- [x] T022 [P] [US1] Check tickets with verifyTicket of packages/game-tickets and remember used ones in apps/game-server/src/tickets.ts (depends on T012) (`req:game-server/fr-005#1`)
- [x] T023 [P] [US1] Implement the order of commands in apps/game-server/src/commands.ts (depends on T013) (`req:game-server/fr-007#1`) (tag)
- [x] T024 [P] [US1] Implement the limits in apps/game-server/src/message-limits.ts and the newest state for slow receivers in apps/game-server/src/outbox.ts (depends on T014) (`req:game-server/fr-008#1`) (tag)
- [x] T025 [P] [US1] Implement game time in apps/game-server/src/game-clock.ts (depends on T015) (`req:game-server/fr-010#1`) (tag)
- [x] T026 [P] [US1] Implement the reports with their repetition in apps/game-server/src/reports.ts (depends on T017) (`req:game-server/fr-015#1`) (tag)
- [x] T027 [P] [US1] Implement the lease in apps/game-server/src/lease.ts (depends on T018, T026) (`req:game-server/fr-016#1`) (tag)
- [x] T028 [US1] Implement the entry of the worker, the calls of the module and the checks of its answers in apps/game-server/src/worker.ts and apps/game-server/src/worker-runtime.ts (`req:game-server/fr-002#1`) (tag)
- [x] T029 [US1] Implement the one end of a session in apps/game-server/src/ends.ts (`req:game-server/fr-014#1`) (tag)
- [x] T030 [US1] Implement the confirmed start, late confirmations and the forgotten start in apps/game-server/src/start.ts and the state machine of data-model.md in apps/game-server/src/session.ts (`req:game-server/fr-005#1`) (tag)
- [x] T031 [US1] Implement the registry in apps/game-server/src/registry.ts, startGameServer with HTTP and WebSocket in apps/game-server/src/server.ts, the start of a worker in apps/game-server/src/supervisor.ts, and the entry of the application in apps/game-server/src/main.ts (`req:game-server/fr-001#1`) (tag)

**Checkpoint**: the counter game can be played for a stake against the stand-in.

## Phase 4: User Story 2 - Try a game without an account (P1)

**Goal**: Demos run by the same rules and leave no trace. **Independent test**: play a demo while the stand-in for the Platform API is off.

- [x] T032 [P] [US2] Test "A guest plays a demo to its end while the Platform API is down" (test:game-server/fr-006), the end with the connection, the limit of 900 seconds, and that no request was sent, in apps/game-server/src/demo.test.ts (`req:game-server/fr-006#1`) (tag)
- [x] T033 [P] [US2] Test "The 31st demo and the sixth from one address are refused, and a paid session still starts" (test:game-server/fr-009) and the 151st session in apps/game-server/src/capacity.test.ts (`req:game-server/fr-009#1`) (tag)
- [x] T034 [P] [US2] Implement the capacity in apps/game-server/src/capacity.ts (depends on T033) (`req:game-server/fr-009#1`) (tag)
- [x] T035 [US2] Implement demo sessions in apps/game-server/src/demo.ts, and use them and the capacity in apps/game-server/src/admission.ts and apps/game-server/src/server.ts (depends on T031) (`req:game-server/fr-006#1`) (tag)

## Phase 5: User Story 3 - Keep the game through a short interruption (P1)

**Goal**: A paid session waits for its player. **Independent test**: cut the connection of the counter game, return, and compare the states.

- [x] T036 [P] [US3] Test "A connection is lost for 40 seconds and later for 25 seconds, and the session ends as abandoned" (test:game-server/fr-011) and a silent connection in apps/game-server/src/interruptions.test.ts (`req:game-server/fr-011#1`) (tag)
- [x] T037 [P] [US3] Test in tests/integration/src/game-server/resume.test.ts: "A player returns after a lost connection and has the same state" (test:game-server/fr-012), "A session is opened in a second tab, and the first one is told" (test:game-server/fr-012-replaced), "A session is resumed after the server restarted" (test:game-server/fr-012-restart), and the result for a return after the end (`req:game-server/fr-012#1`) (tag)
- [x] T038 [P] [US3] Test "A player returns within 1 second while 150 sessions run" (test:game-server/sc-003) in tests/integration/src/game-server/capacity.test.ts (`req:game-server/sc-003#1`) (tag)
- [x] T039 [US3] Implement lost connections in apps/game-server/src/interruptions.ts, and use them in apps/game-server/src/session.ts (depends on T031) (`req:game-server/fr-011#1`) (tag)
- [x] T040 [US3] Implement resuming and the replaced connection in apps/game-server/src/resume.ts, and use it in apps/game-server/src/admission.ts and apps/game-server/src/session.ts (depends on T031) (`req:game-server/fr-012#1`) (tag)

## Phase 6: User Story 5 - Survive a broken game (P1)

**Goal**: A broken module only costs its own sessions, and they are refunded. **Independent test**: run two counter games and let one fail in each way.

- [x] T041 [P] [US5] Test in tests/integration/src/game-server/isolation.test.ts: "A module stops, and only its sessions are reported as failed" (test:game-server/fr-017), "A module runs in an endless loop" (test:game-server/fr-017-hang), "A module allocates memory without an end" (test:game-server/fr-017-memory), "A module returns a performance of 1001" (test:game-server/fr-017-result), "One game fails in three ways, and the other one never waits longer than 1 second" (test:game-server/sc-002) (`req:game-server/fr-017#1`, `req:game-server/sc-002#1`) (tag)
- [x] T042 [P] [US5] Test in tests/integration/src/game-server/shutdown.test.ts: "The server is asked to stop and reports every open paid session" (test:game-server/fr-018), "The Platform API does not answer during a shutdown" (test:game-server/fr-018-silent), "120 paid sessions are reported during a shutdown of at most 10 seconds" (test:game-server/sc-004) (`req:game-server/fr-018#1`, `req:game-server/sc-004#1`) (tag)
- [x] T043 [US5] Implement the watch over workers, their limits, their end by force and the growing pauses in apps/game-server/src/supervisor.ts, with tests of the pauses in apps/game-server/src/supervisor.test.ts (depends on T031) (`req:game-server/fr-017#1`) (tag)
- [x] T044 [US5] Implement the shutdown in apps/game-server/src/shutdown.ts, and use it in apps/game-server/src/main.ts (depends on T031) (`req:game-server/fr-018#1`) (tag)

## Phase 7: User Story 4 - Go on after a defeat (P2)

**Goal**: A paid continue is applied exactly once. **Independent test**: lose in the counter game, deliver a ticket and check the reported number.

- [x] T045 [US4] Test in apps/game-server/src/offers.test.ts: "A defeated player continues once, and the result names one applied continue" (test:game-server/fr-013), "A ticket for a continue arrives after the offer ended" (test:game-server/fr-013-late), "The connection is lost while a continue is offered" (test:game-server/fr-013-lost), an offer that is refused with `null` or not confirmed in 10 seconds, and a repeated ticket (`req:game-server/fr-013#1`) (tag)
- [x] T046 [US4] Implement offers in apps/game-server/src/offers.ts, and use them in apps/game-server/src/session.ts, apps/game-server/src/ends.ts and apps/game-server/src/lease.ts (depends on T031) (`req:game-server/fr-013#1`) (tag)

## Phase 8: User Story 6 - Develop and show one game alone (P2)

**Goal**: One command plays one game without the platform. **Independent test**: start the counter game alone and play it in a browser without a network.

- [x] T047 [US6] Write the client of the counter game with the SDK in tests/counter-game/index.html, tests/counter-game/src/client.ts and tests/counter-game/vite.config.ts (`req:game-server/fr-019#1`)
- [x] T048 [US6] Test "A developer starts one game alone and plays it in the browser without a network" (test:game-server/fr-019), and that no list of released applications contains the demo, in tests/e2e/src/standalone-demo.spec.ts (`req:game-server/fr-019#1`) (tag)
- [x] T049 [US6] Write the page and the command in apps/game-demo/package.json, apps/game-demo/index.html, apps/game-demo/vite.config.ts, apps/game-demo/src/page.ts and apps/game-demo/src/main.ts, and its zone in fallow.toml (depends on T031) (`req:game-server/fr-019#1`) (tag)

## Phase 9: Production and Polish

- [x] T050 Test "The server is ready while the Platform API is down, and logs its numbers without a ticket" (test:game-server/fr-020) in tests/integration/src/game-server/health.test.ts (`req:game-server/fr-020#1`) (tag)
- [x] T051 Implement health and numbers in apps/game-server/src/numbers.ts, and use them in apps/game-server/src/server.ts, apps/game-server/src/supervisor.ts and apps/game-server/src/reports.ts (`req:game-server/fr-020#1`) (tag)
- [x] T052 Test "A game is added to the server without access to a store or a player" (test:game-server/fr-001) in tests/infrastructure/src/game-server.test.ts: the networks and settings of the stack, that only its container is replaced by a release, that the start fails with an incomplete setting, and that fields about a player in a ticket or an answer are not passed on (`req:game-server/fr-001#1`) (tag)
- [x] T053 Test in tests/tooling/src/boundaries.test.ts that only the Game Server may import modules of games, and that a client may only import ./messages (`req:game-server/fr-001#1`)
- [x] T054 Define the stack in infrastructure/stacks/game-server.yaml, and add the application, its name, its credentials and its error project to infrastructure/operations/src/inventory.ts, infrastructure/operations/src/domains.ts and infrastructure/operations/src/credentials.ts (`req:game-server/fr-001#1`)
- [ ] T055 Measure the resident memory of the server and three workers in the Linux container, test there that a worker that allocates buffers is ended, and that a WebSocket stays open through the proxy for 60 seconds, in tests/infrastructure/src/game-server.test.ts. Correct the table in specs/022-game-server/plan.md if the values differ (`req:game-server/fr-017#1`)
- [x] T056 Add the connection of a demo session to the check of production in tests/production/src/platform.spec.ts
- [x] T057 Describe the server, its settings and its release in docs/architecture/overview.md, docs/infrastructure/architecture.md, docs/infrastructure/deployment.md and games/README.md, and add `ws` and `fast-check` to .specify/memory/stack.md
- [ ] T058 Follow specs/022-game-server/quickstart.md from top to bottom except for production, and correct what differs
- [ ] T059 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace` until all pass

## Dependencies

- Setup and foundational tasks come first. User story 1 builds the server that all other stories extend, so they wait for T031.
- User stories 2 to 5 change `session.ts` and `admission.ts` one after the other.
- Phases 1 to 7 wait only for the tickets and schemas in phase 2 of 007. They are complete without 006, and 006 needs the play protocol from them.
- Phases 8 and 9 wait for the play client and the SDK functions of 006. So 022 and 006 never wait for each other in a circle.
- Production waits for all stories, because the first release already takes stakes.

## Parallel Work

- T003 and T004, then T005 and T006.
- All tests of user story 1 from T011 to T020, and then the parts from T021 to T026.
- The tests of different stories, because each has its own file.

## Smallest Useful Delivery

Phases 1 to 3 with user story 2: a guest can play a game by rules on the server, without the economy. For stakes, user stories 3 and 5 are needed as well, because without them a player loses beads through a failure.

## What is still to be shown

- **T055**: the memory is measured in the Linux container. The test "is released alone, and keeps a connection for more than 60 seconds" needs the image of Pier, and has
  not run yet. The task is done when it passes in CI.
- **T058**: "Together with the platform" and "In production" of the quickstart need a real game in the registry.
- **T059**: follows after both.
