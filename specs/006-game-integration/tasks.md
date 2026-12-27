# Tasks: Game integration

**Input**: Design documents from `/specs/006-game-integration/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. A test is written before the code that makes it pass.

## Prerequisites

The owner accepts ADR-0026, ADR-0027 and ADR-0028 and the constitution 2.0.0 before the connection to the Game Server is built.

| Feature | Needed | Kind | Allows an earlier start |
|---|---|---|---|
| 022 game-server | `packages/play-protocol` with schemas and constants, later the running server | Development: the package. Runtime: the server | The package alone, built from the contract. Tests answer the WebSocket themselves |
| 007 game-sessions | Start, ticket, continue, state of a session, and the manifest of the open one | Runtime, for paid sessions | Answers of the contract in the stand-ins. Demo mode needs nothing |
| 003 player-identity | Gateway `/api`, sign-in session | Runtime, for paid sessions | Stand-ins. Demo mode needs nothing |
| 005 game-catalog | Capabilities of a game, launch panel, and whether a game comes from the catalog or the file | Runtime | The file with manifests, whose games open as a demo |
| 017 game-storage | Load and save. It also uses `saved-document.ts` from here | Runtime | Stand-in with the contract |
| 011 progression, 012 achievements, 013 daily-quests, and 007 again | The parts `SessionProgress`, `AchievementNews`, `QuestNews` and `SessionResult` with their queries, and the lists of quests and achievements | Development, for the result | The numbers of the game alone, and empty lists. Each part is added when it exists |
| 025 app-shell | Dialog, preferences, texts | Development | A native `<dialog>` and fixed preferences behind the same interface |

## Phase 1: Setup

- [x] T001 Add `@knit-arcade/play-protocol` to packages/game-host/package.json and tests/contract/package.json, allow the import from `game-host` and `tests` in fallow.toml, and add it to tests/tooling/src/boundaries.test.ts
- [x] T002 Give FR-020 of the foundation the text that plan.md proposes in specs/001-engineering-foundation/spec.md, raise it with `specknit revision bump req:engineering-foundation/fr-020`, name the new methods in specs/001-engineering-foundation/contracts/game-protocol.md, and review and retag packages/game-host/src/connection.ts, tests/contract/src/connection.test.ts and tests/e2e/src/game-connection.spec.ts for the new text

## Phase 2: Foundational

Messages, rights and limits. Every story needs them.

- [x] T003 [P] Write capabilities, payloads and codes of contracts/game-protocol-methods.md in packages/game-protocol/src/capabilities.ts, packages/game-protocol/src/functions.ts, packages/game-protocol/src/messages.ts and packages/game-protocol/src/index.ts, with the examples of the contract in packages/game-protocol/src/functions.test.ts
- [x] T004 [P] Write the rules for a saved document in packages/game-protocol/src/saved-document.ts, with tests in packages/game-protocol/src/saved-document.test.ts
- [x] T005 [P] Write stand-ins for the transport, the platform and the dialogs in tests/contract/src/play-stand-ins.ts (depends on T003)
- [x] T006 Test in tests/contract/src/functions.test.ts: "A game uses only the groups that were granted to it" (`test:game-integration/fr-002`), "The 31st command within one second" (`test:game-integration/fr-006`), "A message of 65 537 bytes" (`test:game-integration/fr-006-size`) (depends on T005) (`req:game-integration/fr-002#1`, `req:game-integration/fr-006#1`) (tag)
- [x] T007 Answer asynchronous requests for each group, send events, and drop answers of an earlier handshake in packages/game-host/src/connection.ts and packages/game-host/src/services.ts (`req:game-integration/fr-002#1`) (tag)
- [x] T008 Check the size of messages and the rate of commands in packages/game-host/src/message-limits.ts and packages/game-host/src/connection.ts, with tests in packages/game-host/src/message-limits.test.ts (`req:game-integration/fr-006#1`) (tag)
- [x] T009 Offer the five groups to games in packages/game-sdk/src/functions.ts, packages/game-sdk/src/connect.ts and packages/game-sdk/src/index.ts, with 90 seconds for a purchase (`req:game-integration/fr-002#1`)
- [x] T010 [P] Let the sandbox use every function, with a button and an output for each, in apps/game-sandbox/src/functions.ts, apps/game-sandbox/src/main.ts and apps/game-sandbox/index.html
- [x] T011 [P] Answer HTTP and WebSocket in the browser tests in tests/e2e/src/play-stand-ins.ts with `page.route` and `page.routeWebSocket`, and register the sandbox with all capabilities in tests/e2e/src/registry.ts

## Phase 3: User Story 1 - Play a session inside of the platform (P1)

**Goal**: A game is played in the frame against the Game Server. **Independent test**: the sandbox sends commands and shows states, with the stand-in as server.

- [x] T012 [P] [US1] Test start and refusals in tests/contract/src/play.test.ts: "A paid session starts after the game is ready, with one charge" (`test:game-integration/fr-003`), "The game reports a second time that it is ready" (`test:game-integration/fr-003-repeat`), "The game is connected for 60 seconds without being ready" (`test:game-integration/fr-004`), "The start of a charged session is not confirmed at first" (`test:game-integration/fr-003-unconfirmed`) (`req:game-integration/fr-003#1`, `req:game-integration/fr-004#1`) (tag)
- [x] T013 [P] [US1] Test the relay and the lifecycle in tests/contract/src/relay.test.ts, also that a demo with a lost connection ends with `failed`: "A command reaches the Game Server and its state reaches the game, both unchanged" (`test:game-integration/fr-005`), "A command during a pause" (`test:game-integration/fr-005-refused`), "The game follows a session from the start through a pause to the end" (`test:game-integration/fr-007`), "The game reloads in its frame during a session" (`test:game-integration/fr-008`) (`req:game-integration/fr-005#1`, `req:game-integration/fr-007#1`, `req:game-integration/fr-008#1`) (tag)
- [ ] T014 [P] [US1] Test the page in a browser in tests/e2e/src/play.spec.ts: "A visitor plays a game in a frame that cannot leave its place" (`test:game-integration/fr-001`), "A link to the play page is opened without a choice" (`test:game-integration/fr-003-link`), "A game from the file is opened without a choice" (`test:game-integration/fr-003-file`), "The visitor sees that the game is loading and that nothing is charged yet" (`test:game-integration/fr-003-loading`), "The player sees the result and what it is worth, outside of the frame" (`test:game-integration/fr-007-result`), "The Game Server is lost and the refund arrives after 75 seconds" (`test:game-integration/fr-007-refund`), "The player leaves a paid session and is asked first" (`test:game-integration/fr-009`), "The same session is opened in another tab" (`test:game-integration/fr-008-takeover`) (`req:game-integration/fr-001#1`, `req:game-integration/fr-009#1`) (tag)
- [x] T015 [P] [US1] Test the speed of the relay with 10 commands and 20 states in a second in tests/e2e/src/play-speed.spec.ts: "Messages are passed on within 50 milliseconds" (`test:game-integration/sc-001`) (`req:game-integration/sc-001#1`) (tag)
- [x] T016 [P] [US1] Test the focus in a browser in tests/e2e/src/play-focus.spec.ts: "A game opens and the focus stays on the page" (`test:game-integration/fr-021`), "The frame disappears while the focus is inside of it" (`test:game-integration/fr-021-closed`) (`req:game-integration/fr-021#1`) (tag)
- [x] T017 [P] [US1] Test in tests/contract/src/leaving.test.ts, also that `play.exit` works in an active and a paused session and fails without one: "The player leaves while a continue is offered" (`test:game-integration/fr-009-offer`) (`req:game-integration/fr-009#1`)
- [x] T018 [P] [US1] Write the client of the play protocol with the version of the game client, numbers, ping, reconnection, new tickets after `unavailable`, and a waiting `continueTicket` that is sent after a `welcome` in the phase `awaiting_continue`, in packages/game-host/src/play-client.ts, with tests in packages/game-host/src/play-client.test.ts (`req:game-integration/fr-005#1`) (tag)
- [x] T019 [US1] Write the state machine of plan.md, including reload, takeover and `play.exit` in `active`, `paused` and `offered`, in packages/game-host/src/play-session.ts (`req:game-integration/fr-003#1`, `req:game-integration/fr-007#1`, `req:game-integration/fr-008#1`) (tag)
- [x] T020 [US1] Close a game that is not ready after 60 seconds, and restrict the frame with `allow`, in packages/game-host/src/session.ts and export the new parts in packages/game-host/src/index.ts (`req:game-integration/fr-001#1`, `req:game-integration/fr-004#1`) (tag)
- [x] T021 [P] [US1] Send start, ticket and reading of a session through the gateway, with repetition, in apps/web/src/features/play/platform-services.ts, with tests in apps/web/src/features/play/platform-services.test.ts (`req:game-integration/fr-003#1`)
- [x] T022 [P] [US1] Write the schema of the choice, its reading from the history, and the decision between catalog and file without a choice in apps/web/src/features/play/launch-choice.ts, with tests in apps/web/src/features/play/launch-choice.test.ts (`req:game-integration/fr-003#1`)
- [x] T023 [US1] Build the page with loading, reasons and resuming in apps/web/src/features/play/play-page.tsx and apps/web/src/routes/play.$gameId.tsx, and keep apps/web/src/features/game-frame/game-frame.tsx for games without `play` (`req:game-integration/fr-003#1`, `req:game-integration/fr-008#1`)
- [x] T024 [US1] Leave the focus on the page, and move it to the heading of the message when a focused frame is removed, in apps/web/src/features/play/play-page.tsx (depends on T023) (`req:game-integration/fr-021#1`) (tag)
- [x] T025 [US1] Ask before a paid session is left in apps/web/src/features/play/leave-dialog.tsx and apps/web/src/features/play/play-page.tsx (`req:game-integration/fr-009#1`) (tag)
- [ ] T026 [US1] Read the session for up to 90 seconds and the news after 1, 2, 4, 6 and 9 seconds in apps/web/src/features/play/result-schedule.ts, with tests in apps/web/src/features/play/result-schedule.test.ts, and compose the parts of 007, 011, 012 and 013 with this data as props in apps/web/src/features/play/result-panel.tsx and apps/web/src/features/play/play-page.tsx (`req:game-integration/fr-007#1`)

## Phase 4: User Story 2 - Buy a continue or an extra attempt (P1)

**Goal**: A player buys without leaving the game, and only knowingly. **Independent test**: the sandbox asks for both kinds, and the stand-in counts the charges.

- [ ] T027 [P] [US2] Test the rules in tests/contract/src/purchases.test.ts: "The player buys a continue and the same session goes on" (`test:game-integration/fr-012`), "The offer of a continue ends while the confirmation is open" (`test:game-integration/fr-012-expired`), "The page is loaded again after a continue was paid and before it was applied" (`test:game-integration/fr-012-reload`), "The player buys an extra attempt and a new session starts in the same frame" (`test:game-integration/fr-013`), "The tournament has ended when the extra attempt is confirmed" (`test:game-integration/fr-013-refused`), "A second purchase request while a confirmation is open" (`test:game-integration/fr-011-second`), "Every declined purchase has one reason, within 90 seconds" (`test:game-integration/fr-014`), "The answer to a confirmed purchase is lost" (`test:game-integration/fr-014-lost`) (depends on T005) (`req:game-integration/fr-012#1`, `req:game-integration/fr-013#1`, `req:game-integration/fr-014#1`) (tag)
- [ ] T028 [P] [US2] Test the confirmation in a browser in tests/e2e/src/purchases.spec.ts, with axe in both themes, and that a request alone charges nothing in tests/contract/src/purchase-request.test.ts: "A purchase is only made after the confirmation of the player" (`test:game-integration/fr-010`, `test:game-integration/fr-010-browser`), "Two quick taps at the moment when the confirmation opens" (`test:game-integration/fr-011`), "A purchase is confirmed and refused with the keyboard alone" (`test:game-integration/sc-002`), "A purchase is confirmed on a screen that is 320 pixels wide" (`test:game-integration/sc-002`) (depends on T011, T005) (`req:game-integration/fr-010#1`, `req:game-integration/fr-011#1`, `req:game-integration/sc-002#1`) (tag)
- [ ] T029 [US2] Write the rules of purchases, with occasions, reasons, time limits and a continue that was paid before a reload, in packages/game-host/src/purchases.ts and packages/game-host/src/play-session.ts (depends on T019, T018) (`req:game-integration/fr-012#1`, `req:game-integration/fr-013#1`, `req:game-integration/fr-014#1`) (tag)
- [ ] T030 [US2] Send continue and extra attempt with one key for each purchase in apps/web/src/features/play/platform-services.ts (depends on T021) (`req:game-integration/fr-014#1`)
- [ ] T031 [US2] Build the confirmation with price and balance, the delay of 500 milliseconds and the inert frame in apps/web/src/features/play/purchase-dialog.tsx and apps/web/src/features/play/play-page.tsx (depends on T023) (`req:game-integration/fr-010#1`, `req:game-integration/fr-011#1`) (tag)

## Phase 5: User Story 3 - Try a game without an account (P1)

**Goal**: A guest plays, and nothing is kept. **Independent test**: the browser records every request of a demo.

- [x] T032 [P] [US3] Test in tests/e2e/src/demo.spec.ts that the platform gets no request about the demo: "A guest plays a demo, saves, and starts another one" (`test:game-integration/fr-018`), "The lists of quests and achievements are empty in demo mode" (`test:game-integration/fr-018-empty`) (depends on T011) (`req:game-integration/fr-018#1`) (tag)
- [x] T033 [US3] Keep one document in memory, decline purchases, and start another demo after `play.ready` in packages/game-host/src/demo-storage.ts, packages/game-host/src/play-session.ts and packages/game-host/src/connection.ts (depends on T019, T004) (`req:game-integration/fr-018#1`) (tag)
- [x] T034 [US3] Offer another demo and signing in after the end in apps/web/src/features/play/result-panel.tsx (depends on T026) (`req:game-integration/fr-018#1`)

## Phase 6: User Story 4 - Keep a saved game (P2)

**Goal**: The game of the frame loads and saves for the signed-in player. **Independent test**: the stand-in for the platform compares the game in the request with the frame.

- [ ] T035 [P] [US4] Test in tests/contract/src/saved-games.test.ts: "A saved game is loaded and saved for the game of the frame" (`test:game-integration/fr-015`), "Another device saved first, and the game gets the current document" (`test:game-integration/fr-015-conflict`), "Saved games are unavailable and the game goes on" (`test:game-integration/fr-020`), "The sign-in session ends while a game is running" (`test:game-integration/fr-020-signed-out`) (depends on T005) (`req:game-integration/fr-015#1`, `req:game-integration/fr-020#1`) (tag)
- [ ] T036 [US4] Answer `storage.load` and `storage.save` in packages/game-host/src/connection.ts, and turn a failure of one function into its code (depends on T007) (`req:game-integration/fr-020#1`) (tag)
- [ ] T037 [US4] Load and save through the gateway with the identifier of the opened frame in apps/web/src/features/play/platform-services.ts (depends on T021) (`req:game-integration/fr-015#1`) (tag)

## Phase 7: User Story 5 - Feel at home in the platform (P2)

**Goal**: The game knows preferences and progress. **Independent test**: change a setting and settle a session while the sandbox is open.

- [ ] T038 [P] [US5] Test in tests/contract/src/player-data.test.ts: "A game shows quests and achievements that belong to it" (`test:game-integration/fr-016`), "A change of language, theme, sound or motion reaches the game within 1 second" (`test:game-integration/fr-017`), "An answer of the platform contains a balance" (`test:game-integration/fr-019`) (depends on T005) (`req:game-integration/fr-016#1`, `req:game-integration/fr-017#1`, `req:game-integration/fr-019#1`) (tag)
- [ ] T039 [US5] Build every outgoing payload by parsing it with its schema in packages/game-host/src/connection.ts (depends on T007) (`req:game-integration/fr-019#1`) (tag)
- [ ] T040 [P] [US5] Resolve and watch the preferences in apps/web/src/features/play/preferences.ts, with tests in apps/web/src/features/play/preferences.test.ts (`req:game-integration/fr-017#1`) (tag)
- [ ] T041 [P] [US5] Narrow the lists of quests and achievements to the game, fill in the texts and compare them in apps/web/src/features/play/progress.ts, with tests in apps/web/src/features/play/progress.test.ts (`req:game-integration/fr-016#1`) (tag)
- [ ] T042 [US5] Connect both with the frame, and read the lists with the steps of apps/web/src/features/play/result-schedule.ts, in apps/web/src/features/play/play-page.tsx (depends on T023, T026) (`req:game-integration/fr-016#1`, `req:game-integration/fr-017#1`)

## Phase 8: Polish

- [ ] T043 [P] Describe the functions for developers of games in games/README.md, and the relay in docs/architecture/overview.md
- [ ] T044 [P] Add the dependency of `game-host` on `play-protocol` and the evidence to .specify/memory/stack.md
- [ ] T045 Go through specs/006-game-integration/quickstart.md with the real Game Server and platform, and correct what differs
- [ ] T046 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace`, and expect exit code 0 from each

## Dependencies and Order

- Phases 1 and 2 come first. They change what every story uses.
- User story 1 is the base. T029, T033, T037 and T042 name what they need from it. Stories 2 and 3 can then be built at the same time by different people, with care for packages/game-host/src/play-session.ts.
- T028 checks first whether an inert frame gets no input. If it still does, the backdrop of the dialog covers the frame instead, and research.md is corrected.

## Parallel Work

- T003 and T004, then T010 and T011.
- T012, T013, T014, T015, T016 and T017, each in its own file.
- T040 and T041.

## Smallest Useful Delivery

Phases 1 to 3 and phase 5: a guest can play a demo of a game inside of the platform, also of one that is only in the file with manifests. It needs the Game Server, but neither the catalog, accounts nor paid sessions.

## Tags that are still to be set

FR-003 is implemented, except that the page of the catalog, to which a link without a choice leads, comes with 005-game-catalog. As soon as
`/games/<id>` exists, T014 adds the test of the scenario "A link to the play page is opened without a choice" to tests/e2e/src/play.spec.ts, takes FR-003 from the list in
spec.md, and sets all tags of the requirement:

| Tag | Place |
|---|---|
| `impl:game-integration/fr-003` | `createPlaySession` in packages/game-host/src/play-session.ts |
| `test:game-integration/fr-003` | The first `describe` in tests/contract/src/play.test.ts, about one charge after the game is ready |
| `test:game-integration/fr-003-repeat`, `-unconfirmed` | "is ready a second time" and "is not confirmed at first" in tests/contract/src/play.test.ts |
| `test:game-integration/fr-003-loading` | "The visitor sees that the game is loading and that nothing is charged yet" in tests/e2e/src/play.spec.ts |
| `test:game-integration/fr-003-file` | "A game from the file is opened as a demo without a choice" in tests/e2e/src/play.spec.ts |
| `test:game-integration/fr-003-link` | The new test |

The launch panel hands over the choice in the state of the history entry under the key `launch`, see apps/web/src/features/play/launch-choice.ts.

T026 is open, because the news about quests and achievements, and the balance in the head of the page, wait for 008, 011, 012 and 013.
