# Scenarios: Engineering Foundation

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-25

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|---|---|---|---|---|---|---|---|
| The start page shows the brand and that the platform is ready | success | yes | FR-007 | contracts/http-api.md | test:engineering-foundation/fr-007 | | no |
| The start page works while the backend is unavailable | failure | yes | FR-007 | contracts/http-api.md | test:engineering-foundation/fr-007-unavailable | | no |
| The start page fits a phone | mobile | yes | FR-007 | | test:engineering-foundation/fr-007-phone | phone | no |
| The button works with the keyboard | keyboard | yes | FR-008 | | test:engineering-foundation/fr-008 | | no |
| A game connects inside of its frame | success | yes | FR-010 | contracts/game-protocol.md | test:engineering-foundation/fr-010-browser | | no |
| A connected game survives an invalid message | validation | yes | FR-012 | contracts/game-protocol.md | test:engineering-foundation/fr-012-browser | | no |
| Closing a game removes it | success | yes | FR-018 | contracts/game-protocol.md | test:engineering-foundation/fr-018-browser | | no |
| An operator registers a game while the platform runs | success | yes | FR-019 | contracts/game-manifest.md | test:engineering-foundation/fr-019 | | no |
| A game with an invalid manifest, an untrusted origin or the origin of the platform is refused | authorization | yes | FR-019 | contracts/game-manifest.md | test:engineering-foundation/fr-019-refused | | no |
| A game that never connects is given up | failure | yes | FR-016 | contracts/game-protocol.md | test:engineering-foundation/fr-016-handshake | | no |
| A game in an unsupported version is ended with a reason | failure | yes | FR-011 | contracts/game-protocol.md | test:engineering-foundation/fr-011-browser | | no |
| There is no data yet | empty | no | | | | | no |

- **Reviewed** is for people. Record a review with `specknit scenarios approve`.
