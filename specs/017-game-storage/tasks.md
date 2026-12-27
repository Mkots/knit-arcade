# Tasks: Game storage

**Input**: Design documents from `/specs/017-game-storage/`

**Tests**: Every requirement whose `Needs:` line lists `test` has a test task. A test is written before the code that makes it pass.

## Prerequisites

The owner accepts ADR-0031 and ADR-0033 before the module is built.

| Feature | Needed | Kind | Allows an earlier start |
|---|---|---|---|
| 003 player-identity | Table `account`, `requireActiveAccount`, the sign-in session of a request, `AccountParticipant`, gateway, account page with its list in `sections.ts` | Runtime and development | Nothing for the table and the saves. The rules of a document and the rate limit need none of it |
| 005 game-catalog | `gameTitles` with state and capabilities | Runtime | A function with a fixed list of games, passed in by the composition root of the tests |
| 006 game-integration | `packages/game-protocol/src/saved-document.ts`. Its page is the only caller | Development: the file. Runtime: the page | The file is written here if it does not exist yet, with the content that the plan of 006 describes |
| 025 app-shell | Dialog, states of a section, texts | Development | A native `<dialog>` |
| 008, 011, 012, 013, 015, 016 | Values that the test of FR-010 compares | Only for this test | The test compares the modules that exist, and is extended with each further one |

## Phase 1: Setup

- [x] T001 Allow the import of `game-protocol` from `api` in fallow.toml, add the package to apps/api/package.json, and adapt tests/tooling/src/boundaries.test.ts

## Phase 2: Foundational

Table, schemas and pure rules.

- [x] T002 [P] Create the table of data-model.md `saved_game` in packages/database/src/migrations/<next>-create-saved-game.ts, list it in packages/database/src/migrate.ts, and generate packages/database/src/generated/types.ts
- [x] T003 [P] Write the schemas of contracts/http-api.md in packages/contracts/src/game-storage.ts, except for the document itself, whose schemas `saveSchema` and `savedDocumentSchema` are in packages/game-protocol/src/saved-document.ts, and export them in packages/contracts/src/index.ts
- [x] T004 [P] Extend packages/game-protocol/src/saved-document.test.ts with characters of 1 to 4 bytes, escapes, 32 and 33 levels, and values that are no objects (`req:game-storage/fr-005#1`)
- [x] T005 Decide between `valid`, `too_large` and `invalid` with `checkDocument` in packages/game-protocol/src/saved-document.ts, at most 32 levels deep (`req:game-storage/fr-005#1`) (tag)

## Phase 3: User Story 1 - Find a saved game again (P1)

**Goal**: A document is saved and loaded for one player and one game. **Independent test**: save in one sign-in session and load in another one.

- [x] T006 [P] [US1] Test in tests/integration/src/game-storage.test.ts: "A player saves in one browser and loads in another one" (`test:game-storage/fr-001`), "A player asks for a document without signing in, and for that of somebody else" (`test:game-storage/fr-001-refused`), "A game loads and there is no saved document" (`test:game-storage/fr-002`), "A save with the current revision replaces the document" (`test:game-storage/fr-003`), "A document of exactly 65 536 bytes" (`test:game-storage/fr-005`), "A document of 65 537 bytes" (`test:game-storage/fr-005-large`), "A document that is a list" (`test:game-storage/fr-005-shape`), "A document with 33 levels" (`test:game-storage/fr-005-depth`), "A save for a game that was retired" (`test:game-storage/fr-008`) (`req:game-storage/fr-001#1`, `req:game-storage/fr-002#1`, `req:game-storage/fr-003#1`, `req:game-storage/fr-005#1`, `req:game-storage/fr-008#1`) (tag)
- [x] T007 [P] [US1] Test in tests/integration/src/game-storage-limits.test.ts with the clock of the module: "A sixth save at the same instant" (`test:game-storage/fr-007`), "The largest document is saved and loaded within 1 second" (`test:game-storage/sc-002`) (`req:game-storage/fr-007#1`, `req:game-storage/sc-002#1`) (tag)
- [x] T008 [P] [US1] Test in tests/integration/src/game-storage-privacy.test.ts: "A document that claims a high score" (`test:game-storage/fr-010`), "A document with a unique word leaves no trace in logs and public pages" (`test:game-storage/fr-012`) (`req:game-storage/fr-010#1`, `req:game-storage/fr-012#1`) (tag)
- [x] T009 [P] [US1] Write the bucket for account and game, with removal of full ones, in apps/api/src/modules/game-storage/save-rate.ts, with tests in apps/api/src/modules/game-storage/save-rate.test.ts (`req:game-storage/fr-007#1`) (tag)
- [x] T010 [P] [US1] Load the document of an account and a game in apps/api/src/modules/game-storage/load.ts (`req:game-storage/fr-001#1`, `req:game-storage/fr-002#1`) (tag)
- [x] T011 [US1] Save in the transaction of plan.md, with the revision and the state of the game, in apps/api/src/modules/game-storage/save.ts (`req:game-storage/fr-003#1`, `req:game-storage/fr-008#1`) (tag)
- [x] T012 [US1] Parse, limit the body to 128 KB, call and answer without logging the content in apps/api/src/modules/game-storage/routes.ts, and register the module in apps/api/src/main.ts (`req:game-storage/fr-010#1`, `req:game-storage/fr-012#1`) (tag)

## Phase 4: User Story 2 - Never lose a newer document (P1)

**Goal**: Simultaneous, repeated and outdated saves lose nothing. **Independent test**: two connections save at the same instant.

- [x] T013 [P] [US2] Test with a barrier and 20 rounds in tests/integration/src/game-storage-concurrency.test.ts: "Two saves with the same expected revision at the same instant" (`test:game-storage/fr-003-race`), "The first two saves of a player at the same instant" (`test:game-storage/fr-003-first`), "Two devices change the same document at the same time and lose nothing" (`test:game-storage/sc-001`) (`req:game-storage/sc-001#1`) (tag)
- [x] T014 [P] [US2] Test in tests/integration/src/game-storage-repetition.test.ts: "A save whose answer was lost is repeated" (`test:game-storage/fr-004`), "A repeated save after another device has saved" (`test:game-storage/fr-004-late`), "An older version of a game saves an older format" (`test:game-storage/fr-006`), "A wrong revision together with an older format" (`test:game-storage/fr-006-order`) (`req:game-storage/fr-004#1`, `req:game-storage/fr-006#1`) (tag)
- [x] T015 [US2] Decide between saved, repeated, conflict and outdated format in apps/api/src/modules/game-storage/decide-save.ts, with tests in apps/api/src/modules/game-storage/decide-save.test.ts, and use it in apps/api/src/modules/game-storage/save.ts (depends on T011) (`req:game-storage/fr-004#1`, `req:game-storage/fr-006#1`) (tag)

## Phase 5: User Story 3 - Control the own data (P2)

**Goal**: A player sees, exports and deletes saved games. **Independent test**: two games, one deletion.

- [x] T016 [P] [US3] Test in tests/integration/src/game-storage-deletion.test.ts: "A player deletes one saved game and the other stays" (`test:game-storage/fr-009`), "A save after the document was deleted" (`test:game-storage/fr-009-stale`), "The export contains every saved document, and the deletion removes all" (`test:game-storage/fr-011`), "A save arrives while the account is being deleted" (`test:game-storage/fr-011-race`) (`req:game-storage/fr-009#1`, `req:game-storage/fr-011#1`) (tag)
- [x] T017 [P] [US3] Test in a browser in tests/e2e/src/saved-games.spec.ts: "The list says that no game has saved anything" (`test:game-storage/fr-009-empty`), "The list shows a placeholder until it is loaded" (`test:game-storage/fr-009-loading`), "A saved game is deleted with the keyboard alone" (`test:game-storage/fr-009-keyboard`), "The list is used on a phone" (`test:game-storage/fr-009-browser`) (`req:game-storage/fr-009#1`)
- [x] T018 [P] [US3] Export and delete the documents of an account in apps/api/src/modules/game-storage/account-participant.ts, and add the participant in apps/api/src/main.ts (depends on T012) (`req:game-storage/fr-011#1`) (tag)
- [x] T019 [P] [US3] List and delete in apps/api/src/modules/game-storage/list.ts and apps/api/src/modules/game-storage/delete.ts, with their requests in apps/api/src/modules/game-storage/routes.ts (depends on T012) (`req:game-storage/fr-009#1`) (tag)
- [x] T020 [US3] Build the section with list, empty state, confirmation and deletion in apps/web/src/features/saved-games/saved-games-section.tsx (`req:game-storage/fr-009#1`)
- [x] T021 [US3] Add the section "Saved games" with its identifier, title and component to apps/web/src/features/account/sections.ts of 003, before export and deletion (depends on T020) (`req:game-storage/fr-009#1`)

## Phase 6: Polish

- [x] T022 [P] Name the module and the import of `game-protocol` in docs/architecture/overview.md
- [ ] T023 Go through specs/017-game-storage/quickstart.md, and correct what differs
- [ ] T024 Run `pnpm verify`, `pnpm exec specknit lint` and `pnpm exec specknit trace`, and expect exit code 0 from each

## Dependencies and Order

- Phases 1 and 2 come first. The rules of a document can be built before any other feature.
- User story 2 completes the save of story 1: T015 needs T011. Until then, a save with a wrong revision is only refused.
- User story 3 needs the routes of story 1, but not story 2.
- `<next>` is the next free number of a migration at the time of the implementation. `migrate.ts` and the generated types are shared with other features, so T002 is not done at the same time as a migration of another one.

## Parallel Work

- T002, T003 and T004.
- T006, T007 and T008, then T009 and T010.
- T013 and T014. T016 and T017.

## Smallest Useful Delivery

Phases 1 to 4: games can save safely. The list for the player follows, and has to be there before the first game with saved documents is published, together with export and deletion.
