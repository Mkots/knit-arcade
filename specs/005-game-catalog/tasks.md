# Tasks: Game Catalog

**Input**: Design documents from `/specs/005-game-catalog/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. In each story the tests are written first and fail.

`(tag)` marks the task that carries the tag of all requirements named in its line. A test with an identifier of its own carries that one instead.

## Prerequisites

Phases 1 to 5 are implemented, except for what [waits for other features](#what-waits-for-other-features). Other features are needed as follows:

| Feature | What | Kind | Earlier start |
|---|---|---|---|
| 001 engineering-foundation | Frame, manifest, API, database | Runtime, exists | |
| 025 app-shell | Layout, `Section`, `useTexts`, dialog, states of failures | Runtime | US1 and US2 need the layout and `Section` first. The API part of US1, US3 and US5 does not |
| 003 player-identity | Gateway `/api`, whether the visitor is a player, return after signing in | Runtime | The part for guests works with plain links to `/sign-in` and `/register` |
| 006 game-integration | `LaunchChoice`, the play page that reads it | Runtime | The schema in `apps/web/src/features/play/launch-choice.ts` is enough for US2. A demo that really starts also needs 022 |
| 007 game-sessions, 008 wallet | Open session, stakes, balance, the page `/sessions` | Runtime for players | Their HTTP contracts, answered by the test. Without the features the panel shows the state for guests |
| 012 achievements, 016 leaderboards, 021 tournaments | The three sections | Runtime for each section | Their HTTP contracts, answered by the test. A section is switched on when its feature is there |
| 023 content-management | Receiver of publications, proof, media | Runtime for administrators | The command `definitions:apply` of this feature calls the same functions. The schemas for localized texts and pictures are made by whichever feature comes first |
| 024 lobby-content | Function for title, description and canonical address | Runtime for US4 | US4 waits for it |

007, 012, 013, 016, 021 and 024 need this feature. Its foundational phase and US3 are enough for them.

## Phase 1: Setup

- [x] T001 Allow the API to import `packages/game-protocol`: zone rule in fallow.toml, dependency in apps/api/package.json, and the picture in docs/architecture/overview.md
- [x] T002 [P] Add `TRUSTED_GAME_ORIGINS` and `MEDIA_PUBLIC_URL` to the settings of the API in apps/api/src/config.ts with cases in apps/api/src/config.test.ts, and to .env.example, turbo.json and infrastructure/stacks/api.yaml
- [x] T003 [P] Write the schemas of the documents and of the two answers in packages/contracts/src/game-catalog.ts, and export them in packages/contracts/src/index.ts

## Phase 2: Foundational

**Purpose**: A definition can be accepted and read. All stories need this. The tests for origins and categories follow in US3, because they need the refusals.

- [x] T004 Test "A complete definition of a game is accepted, and one with a value outside of its limits is not" for each field at its limit and one step beyond in apps/api/src/modules/game-catalog/check-game.test.ts, `test:game-catalog/fr-001` (`req:game-catalog/fr-001#1`) (tag)
- [x] T005 Create the tables `game`, `game_version` and `game_category` with the constraints of data-model.md in packages/database/src/migrations/<next>-create-game-catalog.ts, list it in packages/database/src/migrate.ts, and generate packages/database/src/generated/types.ts
- [x] T006 Check category, protocol, capabilities and origin of a parsed document in apps/api/src/modules/game-catalog/check-game.ts (`req:game-catalog/fr-001#1`) (tag)
- [x] T007 Write the one rule for an offered game, published and trusted, and the warning for a published game that is not trusted, in apps/api/src/modules/game-catalog/offered.ts (`req:game-catalog/fr-003#1`) (tag)
- [x] T008 Accept a category in apps/api/src/modules/game-catalog/apply-category.ts (`req:game-catalog/fr-008#1`) (tag)
- [x] T009 Accept a complete definition of a game, with the row in `game_version` and `first_published_at`, in apps/api/src/modules/game-catalog/apply-game.ts
- [x] T010 Export the functions of the plan in apps/api/src/modules/game-catalog/index.ts and as `./game-catalog` in apps/api/package.json, and add the package to tests/integration/package.json
- [x] T011 Write the command `definitions:apply` for development and tests in apps/api/src/apply-definitions.ts, its script in apps/api/package.json, and two categories and one game that uses the sandbox as its address in infrastructure/games/definitions.local.json

**Checkpoint**: The command prints `accepted` for each definition, and `accepted` again without a new row.

## Phase 3: User Story 1 - Find a game (P1)

**Goal**: A visitor sees what is offered and narrows it down. **Independent test**: apply three games in two categories and use the filter as a guest.

- [x] T012 [P] [US1] Test "A guest sees all published games in their order" with a hidden and a retired game beside them in tests/integration/src/game-catalog.test.ts, `test:game-catalog/fr-009` (`req:game-catalog/fr-009#1`) (tag)
- [x] T013 [P] [US1] Test "There is no published game" in tests/e2e/src/catalog.spec.ts, `test:game-catalog/fr-009-empty`, "A visitor chooses a category and shares the address", `test:game-catalog/fr-010`, "The filter works while scripts are switched off", `test:game-catalog/fr-010-scripts`, and "The address names a category that does not exist", `test:game-catalog/fr-010-unknown` (`req:game-catalog/fr-010#1`) (tag)
- [x] T014 [P] [US1] Test "The backend is down and the last copy is 61 minutes old", at 30 seconds, 60 and 61 minutes, in apps/web/src/public-copy.server.test.ts, `test:game-catalog/fr-018-expired` (`req:game-catalog/fr-018#1`)
- [x] T015 [US1] Test "Two published games have the position 10" with different and with equal titles in tests/integration/src/game-catalog.test.ts, `test:game-catalog/fr-009-order` (`req:game-catalog/fr-009#1`)
- [x] T016 [US1] Test "A visitor with reduced motion points at a card", and the movement with pointer and focus without it, in tests/e2e/src/catalog.spec.ts, `test:game-catalog/fr-009-motion` (`req:game-catalog/fr-009#1`)
- [x] T017 [US1] Read the list, the categories with an offered game, `publishedGames`, and `gameTitles` with state and capabilities in apps/api/src/modules/game-catalog/read-catalog.ts, and answer `GET /v1/games` in apps/api/src/modules/game-catalog/routes.ts, mounted in apps/api/src/app.ts and apps/api/src/main.ts (`req:game-catalog/fr-009#1`) (tag)
- [x] T018 [US1] Write `createPublicCopy`, the short copy of public answers with the clock as argument, in apps/web/src/public-copy.server.ts (shared with 024: whichever feature comes first creates it, the other one uses it), and the request of the catalog with it in apps/web/src/features/game-catalog/load-catalog.server.ts (`req:game-catalog/fr-018#1`) (tag)
- [x] T019 [US1] Build the catalog with cards and its empty state in apps/web/src/features/game-catalog/catalog.tsx, apps/web/src/features/game-catalog/game-card.tsx and apps/web/src/texts/games.ts, and the page in apps/web/src/routes/games.index.tsx with the caching of the plan (`req:game-catalog/fr-009#1`)
- [x] T020 [US1] Build the filter from links in apps/web/src/features/game-catalog/category-filter.tsx, and use it in apps/web/src/routes/games.index.tsx (`req:game-catalog/fr-010#1`) (tag)
- [x] T021 [US1] Move the cover of a card inside of its frame in apps/web/src/features/game-catalog/game-card.tsx with the durations and the rules for reduced motion of 025 (`req:game-catalog/fr-009#1`)

**Checkpoint**: `/games` works without scripts and without a player.

## Phase 4: User Story 2 - Understand and start a game (P1)

**Goal**: From the page of a game to the play page. **Independent test**: open a published game as a guest and as a player, and start it in each way.

- [x] T022 [P] [US2] Test "The page of a retired game says that it is not available" in tests/integration/src/game-page.test.ts, `test:game-catalog/fr-012`, and "A game that was only ever accepted as hidden is opened" by comparing it with an unknown identifier, `test:game-catalog/fr-012-unknown` (`req:game-catalog/fr-012#1`) (tag)
- [x] T023 [P] [US2] Test "A guest reads the page of a game without scripts and pictures" in tests/e2e/src/game-page.spec.ts, `test:game-catalog/fr-011` (`req:game-catalog/fr-011#1`) (tag)
- [x] T024 [P] [US2] Test "A guest is told what a demo lacks, signs in and is back at the game" in tests/e2e/src/launch-panel.spec.ts, `test:game-catalog/fr-013` (`req:game-catalog/fr-013#1`) (tag)
- [x] T025 [P] [US2] Test "The backend stops, and the catalog and the demo stay usable" in tests/e2e/src/catalog-outage.spec.ts, `test:game-catalog/fr-018` (`req:game-catalog/fr-018#1`) (tag)
- [x] T026 [US2] Test "A player sees ranking, own progress in achievements and running tournaments" in tests/e2e/src/game-page.spec.ts, `test:game-catalog/fr-015`, and "A game has no scores, no achievements and no tournament", `test:game-catalog/fr-015-empty` (`req:game-catalog/fr-015#1`) (tag)
- [x] T027 [US2] Test "A tournament has ended and its result is not determined yet" in tests/e2e/src/game-page.spec.ts, `test:game-catalog/fr-015-closing` (`req:game-catalog/fr-015#1`)
- [x] T028 [US2] Test "The ranking does not answer for 10 seconds" with the clock of the browser in tests/e2e/src/game-page.spec.ts, `test:game-catalog/fr-016`, and "The ranking is still loading while the description is read", `test:game-catalog/fr-016-loading` (`req:game-catalog/fr-016#1`) (tag)
- [x] T029 [US2] Test "A player presses the start with a stake twice, and the play page gets one choice" in tests/e2e/src/launch-panel.spec.ts, `test:game-catalog/fr-014`, an unreadable balance that offers no stake, and the way back to an open session from the page of a hidden game (`req:game-catalog/fr-014#1`) (tag)
- [x] T030 [US2] Test "A player with 60 beads opens the launch panel" in tests/e2e/src/launch-panel.spec.ts, `test:game-catalog/fr-014-stakes`, "A player with 9 beads opens the launch panel", `test:game-catalog/fr-014-refill`, and "A player has an open paid session in another game", `test:game-catalog/fr-014-open` (`req:game-catalog/fr-014#1`)
- [x] T031 [US2] Test "A player chooses a stake on the page of a tournament" and that a demo and a choice without a tournament carry none, in apps/web/src/features/game-catalog/make-choice.test.ts, `test:game-catalog/fr-014-tournament` (`req:game-catalog/fr-014#1`)
- [ ] T032 [US2] Test "A player goes from the launch panel to the past sessions" in tests/e2e/src/launch-panel.spec.ts, `test:game-catalog/fr-014-history` (`req:game-catalog/fr-014#1`)
- [x] T033 [P] [US2] Test "Catalog and page of a game have no accessibility violation in both themes" in tests/e2e/src/catalog-accessibility.spec.ts, `test:game-catalog/sc-002`, and "Catalog and page of a game are used at a width of 320 pixels", `test:game-catalog/sc-002-narrow` (`req:game-catalog/sc-002#1`) (tag)
- [x] T034 [P] [US2] Test "A guest starts a demo from the catalog with the keyboard alone", and with the pointer, by counting activations, in tests/e2e/src/catalog-keyboard.spec.ts, `test:game-catalog/sc-003` (`req:game-catalog/sc-003#1`) (tag)
- [x] T035 [US2] Read one game as offered, withdrawn or not found in apps/api/src/modules/game-catalog/read-game.ts, and answer `GET /v1/games/{gameId}` in apps/api/src/modules/game-catalog/routes.ts (depends on T017) (`req:game-catalog/fr-012#1`) (tag)
- [x] T036 [US2] Build the page of a game for all three answers in apps/web/src/features/game-catalog/game-page.tsx and apps/web/src/routes/games.$gameId.tsx, with apps/web/src/features/game-catalog/load-catalog.server.ts on the short copy (depends on T018, T019) (`req:game-catalog/fr-011#1`) (tag)
- [x] T037 [US2] Build the launch panel for guests in apps/web/src/features/game-catalog/launch-panel.tsx (`req:game-catalog/fr-013#1`) (tag)
- [x] T038 [US2] Build the states for players, with one `LaunchChoice` for each start, made in apps/web/src/features/game-catalog/make-choice.ts, in apps/web/src/features/game-catalog/stake-choice.tsx, and use it in apps/web/src/features/game-catalog/launch-panel.tsx and, for the return to an open session, in apps/web/src/features/game-catalog/game-page.tsx (`req:game-catalog/fr-014#1`) (tag)
- [ ] T039 [US2] Export the panel with the optional `tournamentId` for the page of a tournament, and link to `/sessions`, in apps/web/src/features/game-catalog/launch-panel.tsx (`req:game-catalog/fr-014#1`)
- [x] T040 [US2] Build ranking, achievements and tournaments in apps/web/src/features/game-catalog/game-sections.tsx (`req:game-catalog/fr-015#1`) (tag)
- [x] T041 [US2] Load each section with a query of its own inside of `Section` in apps/web/src/features/game-catalog/game-section.tsx, and place them in apps/web/src/features/game-catalog/game-page.tsx (`req:game-catalog/fr-016#1`) (tag)
- [x] T042 [US2] Show an outdated copy with the demo only, and the temporary failure, in apps/web/src/features/game-catalog/game-page.tsx, apps/web/src/features/game-catalog/launch-panel.tsx and apps/web/src/features/game-catalog/catalog.tsx (`req:game-catalog/fr-018#1`)

**Checkpoint**: A guest reaches the demo and a player hands over a stake. Nothing is charged by these pages.

## Phase 5: User Story 3 - Offer and withdraw a game (P1)

**Goal**: Only what is right comes into force, and open sessions survive. **Independent test**: apply definitions as the CMS does, and look at catalog and starts.

- [x] T043 [US3] Test "A refused definition leaves the version before in force" in tests/integration/src/game-definitions.test.ts, `test:game-catalog/fr-002`, and "A definition has an unknown category and an origin that is not trusted", `test:game-catalog/fr-002-several` (`req:game-catalog/fr-002#1`) (tag)
- [x] T044 [US3] Test "A published game on the origin of the platform is refused" in tests/integration/src/game-definitions.test.ts, `test:game-catalog/fr-003`, and "The origin of a published game is removed from the trusted origins", `test:game-catalog/fr-003-removed` (`req:game-catalog/fr-003#1`) (tag)
- [x] T045 [US3] Test "A second document uses the identifier of an existing game", also at the same moment, in tests/integration/src/game-definitions.test.ts, `test:game-catalog/fr-004`, and "Version 7 arrives after version 8 was accepted", with an equal version with the same and with other content, `test:game-catalog/fr-005` (`req:game-catalog/fr-004#1`, `req:game-catalog/fr-005#1`) (tag)
- [x] T046 [US3] Test "A hidden game is published, hidden again and retired, and stays retired" in tests/integration/src/game-definitions.test.ts, `test:game-catalog/fr-006`, and "An administrator renames and moves a category", `test:game-catalog/fr-008` (`req:game-catalog/fr-006#1`, `req:game-catalog/fr-008#1`) (tag)
- [x] T047 [P] [US3] Test "A hidden game refuses a paid session before anything is charged" through `requirePlayableGame` in tests/integration/src/game-withdrawal.test.ts, `test:game-catalog/fr-007`, "A game is hidden while a paid session is being charged" with two connections in both orders, `test:game-catalog/fr-007-race`, and "A player reconnects to an open paid session after the game was hidden" with a new address in between, `test:game-catalog/fr-007-open` (`req:game-catalog/fr-007#1`) (tag)
- [x] T048 [P] [US3] Test "A published change is visible within 90 seconds" in tests/e2e/src/catalog-freshness.spec.ts by waiting for the content for at most 35 seconds checking the storage time of the page, `test:game-catalog/sc-001` (`req:game-catalog/sc-001#1`) (tag)
- [x] T049 [US3] Refuse with all reasons and without a change in apps/api/src/modules/game-catalog/apply-game.ts (`req:game-catalog/fr-002#1`) (tag)
- [x] T050 [US3] Bind an identifier to its document, and repeat once after a violation of a unique key, in apps/api/src/modules/game-catalog/apply-game.ts (`req:game-catalog/fr-004#1`) (tag)
- [x] T051 [US3] Hold the order of versions in apps/api/src/modules/game-catalog/apply-game.ts and apps/api/src/modules/game-catalog/apply-category.ts (`req:game-catalog/fr-005#1`) (tag)
- [x] T052 [US3] Limit the changes of the state in apps/api/src/modules/game-catalog/apply-game.ts (`req:game-catalog/fr-006#1`) (tag)
- [x] T053 [US3] Write `requirePlayableGame` with its shared lock and `gameVersion` in apps/api/src/modules/game-catalog/playable-game.ts, and export both in apps/api/src/modules/game-catalog/index.ts (`req:game-catalog/fr-007#1`) (tag)
- [x] T054 [US3] Register the two kinds with the receiver of publications of 023 in apps/api/src/main.ts, as soon as it exists (`req:game-catalog/fr-002#1`)

**Checkpoint**: 007 can charge for a game of the catalog, and an administrator can withdraw it at any moment.

## Phase 6: User Story 4 - Come from a search engine (P2)

**Goal**: A robot understands the page of a game. **Independent test**: request a published and a hidden game without scripts.

- [ ] T055 [US4] Test "A robot gets one canonical address and structured data without a rating" in tests/e2e/src/game-search.spec.ts, also with `</script>` in a description, `test:game-catalog/fr-017`, and "A withdrawn game and a filtered catalog forbid indexing", `test:game-catalog/fr-017-withdrawn` (`req:game-catalog/fr-017#1`) (tag)
- [ ] T056 [US4] Build the structured data in apps/web/src/features/game-catalog/video-game-data.ts (`req:game-catalog/fr-017#1`) (tag)
- [ ] T057 [US4] Set title, description, canonical address, preview picture and indexing in apps/web/src/routes/games.$gameId.tsx and apps/web/src/routes/games.index.tsx with the function of 024 (depends on T036, T020) (`req:game-catalog/fr-017#1`)

## Phase 7: User Story 5 - Move from the file to the catalog (P3)

**Goal**: The change has no interruption. **Independent test**: import a file twice, then open a game that exists only in the file.

- [ ] T058 [P] [US5] Test "The sandbox opens from the file and is not in the catalog" in apps/web/src/features/game-frame/find-game.server.test.ts, `test:game-catalog/fr-019`, and "A game is in the file and was hidden in the catalog", `test:game-catalog/fr-019-hidden`, next to the cases that exist (`req:game-catalog/fr-019#1`) (tag)
- [ ] T059 [P] [US5] Test "A file is imported twice", with a game that the catalog has already, in tests/integration/src/import-games.test.ts, `test:game-catalog/fr-020` (`req:game-catalog/fr-020#1`) (tag)
- [ ] T060 [US5] Ask the catalog before the file in apps/web/src/features/game-frame/find-game.server.ts, and say with `source` whether a game came from the catalog or the file, in apps/web/src/features/game-frame/get-game.ts as well (depends on T035, T036) (`req:game-catalog/fr-019#1`) (tag)
- [ ] T061 [US5] Import named games in apps/api/src/modules/game-catalog/import-games.ts, with the command `games:import` in apps/api/src/import-games.ts and its script in apps/api/package.json (`req:game-catalog/fr-020#1`) (tag)

## Phase 8: Polish

- [ ] T062 [P] Describe the catalog in docs/architecture/overview.md, the trusted origins of both applications in docs/infrastructure/deployment.md, and how a game gets into the catalog in games/README.md
- [ ] T063 [P] Say in specs/001-engineering-foundation/contracts/game-manifest.md that the file only serves games that the catalog never published
- [ ] T064 Go through specs/005-game-catalog/quickstart.md and correct what differs
- [ ] T065 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace --feature game-catalog`, and expect all of them to pass

## What waits for other features

These requirements stay in the list `Not implemented yet` of the spec, although a part of their code and most of their tests exist. Whoever finishes one sets these tags and takes it out of the list.

| Requirement | Missing | Tags to set |
|---|---|---|
| FR-007 | T060: a demo of a hidden game that is also in the file still opens. T060 also adds a test for this | `impl` above `requirePlayableGame` in playable-game.ts. `fr-007`, `fr-007-race` and `fr-007-open` above the three groups of tests in game-withdrawal.test.ts |
| FR-012 | The play page of 006 resumes the open session | `impl` above `readGame` in read-game.ts. `fr-012` and `fr-012-unknown` above the last two tests in tests/integration/src/game-page.test.ts |
| FR-014 | T032 and the link of T039 need the page `/sessions` of 007. The play page of 006 reads the choice, and 008 answers with the balance | `impl` above `LaunchPanel` in launch-panel.tsx. `fr-014`, `-stakes`, `-refill` and `-open` above the tests for players in launch-panel.spec.ts, `-tournament` in make-choice.test.ts, and `-history` with T032 |
| FR-015 | 016, 012 and 021. Each one adds its section to `OPEN_SECTIONS` in game-sections.tsx | `impl` above `GameSections`. `fr-015`, `-empty` and `-closing` in game-page.spec.ts |
| FR-016 | The first of these sections is open | `impl` above `GameSection` in game-section.tsx. `fr-016` in game-page.spec.ts, and `fr-016-loading`, whose steps are in the same test today and need one of their own |
| FR-018 | T060: the play page opens a demo from the copy | `impl` above `createPublicCopy` in public-copy.server.ts. `fr-018` in catalog-outage.spec.ts, and `fr-018-expired` in public-copy.server.test.ts |
| SC-003 | T060: a demo opens although the game is not in the file | `sc-003` in catalog-keyboard.spec.ts |

Until T060, the play page only knows the games of the file. A demo of the catalog opens if the game is in both.

## Dependencies & Execution Order

- Setup, then Foundational, then the stories. US3 and the API part of US1 can be done while 025 is not there.
- US2 needs the copy and the routes of US1 (T017, T018, T019). US4 needs the pages of US1 and US2. US5 needs the page of a game from US2 for the answers of the catalog.
- US3 depends on no other story, and 007 waits for it.

## Parallel Example

```text
T012 tests/integration/src/game-catalog.test.ts
T013 tests/e2e/src/catalog.spec.ts
T043 tests/integration/src/game-definitions.test.ts   # US3, by another person
```

## Smallest Useful Delivery

Phases 1 to 5 without the parts for players: guests find games and start demos, and games are published and withdrawn. The launch panel for players follows with 007 and 008, each section with its
feature. The trace of this feature passes only when all of them are there.
