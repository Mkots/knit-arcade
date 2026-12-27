# Scenarios: Game storage

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A player saves in one browser and loads in another one | success | yes | FR-001 | contracts/http-api.md | test:game-storage/fr-001 |  | no |
| A player asks for a document without signing in, and for that of somebody else | authorization | yes | FR-001 | contracts/http-api.md | test:game-storage/fr-001-refused |  | no |
| A game loads and there is no saved document | empty | yes | FR-002 | contracts/http-api.md | test:game-storage/fr-002 |  | no |
| A save with the current revision replaces the document | success | yes | FR-003 | contracts/http-api.md | test:game-storage/fr-003 |  | no |
| A save whose answer was lost is repeated | retry | yes | FR-004 | contracts/http-api.md | test:game-storage/fr-004 |  | no |
| An older version of a game saves an older format | validation | yes | FR-006 | contracts/http-api.md | test:game-storage/fr-006 |  | no |
| A player deletes one saved game and the other stays | success | yes | FR-009 | contracts/http-api.md | test:game-storage/fr-009 |  | no |
| The list says that no game has saved anything | empty | yes | FR-009 |  | test:game-storage/fr-009-empty |  | no |
| The list shows a placeholder until it is loaded | loading | yes | FR-009 |  | test:game-storage/fr-009-loading |  | no |
| A saved game is deleted with the keyboard alone | keyboard | yes | FR-009 |  | test:game-storage/fr-009-keyboard |  | no |
| The list is used on a phone | mobile | yes | FR-009 |  | test:game-storage/fr-009-browser | phone | no |
| The export contains every saved document, and the deletion removes all | success | yes | FR-011 |  | test:game-storage/fr-011 |  | no |
| A document with a unique word leaves no trace in logs and public pages | authorization | yes | FR-012 |  | test:game-storage/fr-012 |  | no |
| Two devices change the same document at the same time and lose nothing | concurrency | yes | SC-001 |  | test:game-storage/sc-001 |  | no |
| The largest document is saved and loaded within 1 second | performance | yes | SC-002 |  | test:game-storage/sc-002 |  | no |
| A document of exactly 65 536 bytes | boundary | yes | FR-005 | contracts/http-api.md | test:game-storage/fr-005 |  | no |
| A document of 65 537 bytes | boundary | yes | FR-005 | contracts/http-api.md | test:game-storage/fr-005-large |  | no |
| A document that is a list | validation | yes | FR-005 | contracts/http-api.md | test:game-storage/fr-005-shape |  | no |
| A document with 33 levels | boundary | yes | FR-005 | contracts/http-api.md | test:game-storage/fr-005-depth |  | no |
| Two saves with the same expected revision at the same instant | concurrency | yes | FR-003 | contracts/http-api.md | test:game-storage/fr-003-race |  | no |
| The first two saves of a player at the same instant | concurrency | yes | FR-003 | contracts/http-api.md | test:game-storage/fr-003-first |  | no |
| A repeated save after another device has saved | retry | yes | FR-004 | contracts/http-api.md | test:game-storage/fr-004-late |  | no |
| A wrong revision together with an older format | validation | yes | FR-006 | contracts/http-api.md | test:game-storage/fr-006-order |  | no |
| A sixth save at the same instant | boundary | yes | FR-007 | contracts/http-api.md | test:game-storage/fr-007 |  | no |
| A save for a game that was retired | authorization | yes | FR-008 | contracts/http-api.md | test:game-storage/fr-008 |  | no |
| A save after the document was deleted | concurrency | yes | FR-009 | contracts/http-api.md | test:game-storage/fr-009-stale |  | no |
| A document that claims a high score | authorization | yes | FR-010 |  | test:game-storage/fr-010 |  | no |
| A save arrives while the account is being deleted | concurrency | yes | FR-011 |  | test:game-storage/fr-011-race |  | no |
