# Scenarios: Game integration

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A visitor plays a game in a frame that cannot leave its place | success | yes | FR-001 |  | test:game-integration/fr-001 |  | no |
| A game uses only the groups that were granted to it | authorization | yes | FR-002 | contracts/game-protocol-methods.md | test:game-integration/fr-002 |  | no |
| A paid session starts after the game is ready, with one charge | success | yes | FR-003 |  | test:game-integration/fr-003 |  | no |
| The visitor sees that the game is loading and that nothing is charged yet | loading | yes | FR-003 |  | test:game-integration/fr-003-loading |  | no |
| A command reaches the Game Server and its state reaches the game, both unchanged | success | yes | FR-005 | contracts/game-protocol-methods.md | test:game-integration/fr-005 |  | no |
| The game follows a session from the start through a pause to the end | success | yes | FR-007 | contracts/game-protocol-methods.md | test:game-integration/fr-007 |  | no |
| The player sees the result and what it is worth, outside of the frame | success | yes | FR-007 |  | test:game-integration/fr-007-result |  | no |
| The player leaves a paid session and is asked first | success | yes | FR-009 |  | test:game-integration/fr-009 |  | no |
| A purchase is only made after the confirmation of the player | authorization | yes | FR-010 | contracts/game-protocol-methods.md | test:game-integration/fr-010, test:game-integration/fr-010-browser |  | no |
| The player buys a continue and the same session goes on | success | yes | FR-012 | contracts/game-protocol-methods.md | test:game-integration/fr-012 |  | no |
| The player buys an extra attempt and a new session starts in the same frame | success | yes | FR-013 | contracts/game-protocol-methods.md | test:game-integration/fr-013 |  | no |
| Every declined purchase has one reason, within 90 seconds | failure | yes | FR-014 | contracts/game-protocol-methods.md | test:game-integration/fr-014 |  | no |
| A saved game is loaded and saved for the game of the frame | success | yes | FR-015 | contracts/game-protocol-methods.md | test:game-integration/fr-015 |  | no |
| Another device saved first, and the game gets the current document | concurrency | yes | FR-015 | contracts/game-protocol-methods.md | test:game-integration/fr-015-conflict |  | no |
| A game shows quests and achievements that belong to it | success | yes | FR-016 | contracts/game-protocol-methods.md | test:game-integration/fr-016 |  | no |
| A change of language, theme, sound or motion reaches the game within 1 second | success | yes | FR-017 | contracts/game-protocol-methods.md | test:game-integration/fr-017 |  | no |
| A game opens and the focus stays on the page | keyboard | yes | FR-021 |  | test:game-integration/fr-021 |  | no |
| A guest plays a demo, saves, and starts another one | success | yes | FR-018 | contracts/game-protocol-methods.md | test:game-integration/fr-018 |  | no |
| The lists of quests and achievements are empty in demo mode | empty | yes | FR-018 | contracts/game-protocol-methods.md | test:game-integration/fr-018-empty |  | no |
| Saved games are unavailable and the game goes on | failure | yes | FR-020 | contracts/game-protocol-methods.md | test:game-integration/fr-020 |  | no |
| Messages are passed on within 50 milliseconds | performance | yes | SC-001 |  | test:game-integration/sc-001 |  | no |
| A purchase is confirmed and refused with the keyboard alone | keyboard | yes | SC-002 |  | test:game-integration/sc-002 |  | no |
| A purchase is confirmed on a screen that is 320 pixels wide | mobile | yes | SC-002 |  | test:game-integration/sc-002 | phone | no |
| The game reports a second time that it is ready | retry | yes | FR-003 |  | test:game-integration/fr-003-repeat |  | no |
| A link to the play page is opened without a choice | validation | yes | FR-003 |  | test:game-integration/fr-003-link |  | no |
| A game from the file is opened without a choice | success | yes | FR-003 |  | test:game-integration/fr-003-file |  | no |
| The game is connected for 60 seconds without being ready | timeout | yes | FR-004 |  | test:game-integration/fr-004 |  | no |
| A command during a pause | validation | yes | FR-005 | contracts/game-protocol-methods.md | test:game-integration/fr-005-refused |  | no |
| The 31st command within one second | boundary | yes | FR-006 | contracts/game-protocol-methods.md | test:game-integration/fr-006 |  | no |
| A message of 65 537 bytes | boundary | yes | FR-006 | contracts/game-protocol-methods.md | test:game-integration/fr-006-size |  | no |
| The game reloads in its frame during a session | recovery | yes | FR-008 | contracts/game-protocol-methods.md | test:game-integration/fr-008 |  | no |
| The same session is opened in another tab | concurrency | yes | FR-008 |  | test:game-integration/fr-008-takeover |  | no |
| Two quick taps at the moment when the confirmation opens | validation | yes | FR-011 |  | test:game-integration/fr-011 |  | no |
| A second purchase request while a confirmation is open | concurrency | yes | FR-011 | contracts/game-protocol-methods.md | test:game-integration/fr-011-second |  | no |
| The offer of a continue ends while the confirmation is open | timeout | yes | FR-012 | contracts/game-protocol-methods.md | test:game-integration/fr-012-expired |  | no |
| The page is loaded again after a continue was paid and before it was applied | recovery | yes | FR-012 | contracts/game-protocol-methods.md | test:game-integration/fr-012-reload |  | no |
| The player leaves while a continue is offered | success | yes | FR-009 | contracts/game-protocol-methods.md | test:game-integration/fr-009-offer |  | no |
| The start of a charged session is not confirmed at first | retry | yes | FR-003 | contracts/game-protocol-methods.md | test:game-integration/fr-003-unconfirmed |  | no |
| The Game Server is lost and the refund arrives after 75 seconds | timeout | yes | FR-007 |  | test:game-integration/fr-007-refund |  | no |
| The frame disappears while the focus is inside of it | keyboard | yes | FR-021 |  | test:game-integration/fr-021-closed |  | no |
| The tournament has ended when the extra attempt is confirmed | failure | yes | FR-013 | contracts/game-protocol-methods.md | test:game-integration/fr-013-refused |  | no |
| The answer to a confirmed purchase is lost | retry | yes | FR-014 | contracts/game-protocol-methods.md | test:game-integration/fr-014-lost |  | no |
| An answer of the platform contains a balance | authorization | yes | FR-019 | contracts/game-protocol-methods.md | test:game-integration/fr-019 |  | no |
| The sign-in session ends while a game is running | authorization | yes | FR-020 | contracts/game-protocol-methods.md | test:game-integration/fr-020-signed-out |  | no |
