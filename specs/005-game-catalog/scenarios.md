# Scenarios: Game Catalog

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A complete definition of a game is accepted, and one with a value outside of its limits is not | success | yes | FR-001 | contracts/definitions.md | test:game-catalog/fr-001 |  | no |
| A refused definition leaves the version before in force | validation | yes | FR-002 | contracts/definitions.md | test:game-catalog/fr-002 |  | no |
| A published game on the origin of the platform is refused | authorization | yes | FR-003 | contracts/definitions.md | test:game-catalog/fr-003 |  | no |
| A hidden game is published, hidden again and retired, and stays retired | success | yes | FR-006 | contracts/definitions.md | test:game-catalog/fr-006 |  | no |
| A hidden game refuses a paid session before anything is charged | authorization | yes | FR-007 |  | test:game-catalog/fr-007 |  | no |
| An administrator renames and moves a category | success | yes | FR-008 | contracts/definitions.md | test:game-catalog/fr-008 |  | no |
| A guest sees all published games in their order | success | yes | FR-009 | contracts/http-api.md | test:game-catalog/fr-009 |  | no |
| There is no published game | empty | yes | FR-009 | contracts/http-api.md | test:game-catalog/fr-009-empty |  | no |
| A visitor chooses a category and shares the address | success | yes | FR-010 |  | test:game-catalog/fr-010 |  | no |
| The filter works while scripts are switched off | degradation | yes | FR-010 |  | test:game-catalog/fr-010-scripts |  | no |
| A guest reads the page of a game without scripts and pictures | success | yes | FR-011 | contracts/http-api.md | test:game-catalog/fr-011 |  | no |
| The page of a retired game says that it is not available | authorization | yes | FR-012 | contracts/http-api.md | test:game-catalog/fr-012 |  | no |
| A guest is told what a demo lacks, signs in and is back at the game | authorization | yes | FR-013 |  | test:game-catalog/fr-013 |  | no |
| A player presses the start with a stake twice, and the play page gets one choice | retry | yes | FR-014 |  | test:game-catalog/fr-014 |  | no |
| A player chooses a stake on the page of a tournament | success | yes | FR-014 |  | test:game-catalog/fr-014-tournament |  | no |
| A player goes from the launch panel to the past sessions | success | yes | FR-014 |  | test:game-catalog/fr-014-history |  | no |
| A player sees ranking, own progress in achievements and running tournaments | success | yes | FR-015 |  | test:game-catalog/fr-015 |  | no |
| A game has no scores, no achievements and no tournament | empty | yes | FR-015 |  | test:game-catalog/fr-015-empty |  | no |
| The ranking is still loading while the description is read | loading | yes | FR-016 |  | test:game-catalog/fr-016-loading |  | no |
| A robot gets one canonical address and structured data without a rating | success | yes | FR-017 |  | test:game-catalog/fr-017 |  | no |
| A withdrawn game and a filtered catalog forbid indexing | validation | yes | FR-017 |  | test:game-catalog/fr-017-withdrawn |  | no |
| The backend stops, and the catalog and the demo stay usable | failure | yes | FR-018 |  | test:game-catalog/fr-018 |  | no |
| The sandbox opens from the file and is not in the catalog | success | yes | FR-019 |  | test:game-catalog/fr-019 |  | no |
| A file is imported twice | retry | yes | FR-020 |  | test:game-catalog/fr-020 |  | no |
| A published change is visible within 90 seconds | success | yes | SC-001 |  | test:game-catalog/sc-001 |  | no |
| Catalog and page of a game have no accessibility violation in both themes | accessibility | yes | SC-002 |  | test:game-catalog/sc-002 |  | no |
| Catalog and page of a game are used at a width of 320 pixels | mobile | yes | SC-002 |  | test:game-catalog/sc-002-narrow | phone | no |
| A guest starts a demo from the catalog with the keyboard alone | keyboard | yes | SC-003 |  | test:game-catalog/sc-003 | desktop | no |
| A definition has an unknown category and an origin that is not trusted | validation | yes | FR-002 | contracts/definitions.md | test:game-catalog/fr-002-several | | no |
| The origin of a published game is removed from the trusted origins | authorization | yes | FR-003 |  | test:game-catalog/fr-003-removed | | no |
| A second document uses the identifier of an existing game | validation | yes | FR-004 | contracts/definitions.md | test:game-catalog/fr-004 | | no |
| Version 7 arrives after version 8 was accepted | order | yes | FR-005 | contracts/definitions.md | test:game-catalog/fr-005 | | no |
| A game is hidden while a paid session is being charged | concurrency | yes | FR-007 |  | test:game-catalog/fr-007-race | | no |
| A player reconnects to an open paid session after the game was hidden | recovery | yes | FR-007 |  | test:game-catalog/fr-007-open | | no |
| Two published games have the position 10 | order | yes | FR-009 | contracts/http-api.md | test:game-catalog/fr-009-order | | no |
| A visitor with reduced motion points at a card | accessibility | yes | FR-009 |  | test:game-catalog/fr-009-motion | | no |
| The address names a category that does not exist | validation | yes | FR-010 |  | test:game-catalog/fr-010-unknown | | no |
| A game that was only ever accepted as hidden is opened | authorization | yes | FR-012 | contracts/http-api.md | test:game-catalog/fr-012-unknown | | no |
| A player with 60 beads opens the launch panel | boundary | yes | FR-014 |  | test:game-catalog/fr-014-stakes | | no |
| A player with 9 beads opens the launch panel | boundary | yes | FR-014 |  | test:game-catalog/fr-014-refill | | no |
| A player has an open paid session in another game | success | yes | FR-014 |  | test:game-catalog/fr-014-open | | no |
| A tournament has ended and its result is not determined yet | order | yes | FR-015 |  | test:game-catalog/fr-015-closing | | no |
| The ranking does not answer for 10 seconds | failure | yes | FR-016 |  | test:game-catalog/fr-016 | | no |
| The backend is down and the last copy is 61 minutes old | boundary | yes | FR-018 |  | test:game-catalog/fr-018-expired | | no |
| A game is in the file and was hidden in the catalog | validation | yes | FR-019 |  | test:game-catalog/fr-019-hidden | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:game-catalog/fr-002-several`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
