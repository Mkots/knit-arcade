# Scenarios: Dungeon Run

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A run starts on floor 1 with 3 monsters, and floor 5 has 9 | success | yes | FR-001 |  | test:dungeon-run/fr-001 |  | no |
| Every cell of a floor can be reached without crossing the staircase | success | yes | FR-002 |  | test:dungeon-run/fr-002 |  | no |
| The same seed and commands give the same run twice | success | yes | FR-003 |  | test:dungeon-run/fr-003 |  | no |
| The hero steps, attacks and waits, one action in each turn | success | yes | FR-004 |  | test:dungeon-run/fr-004 |  | no |
| A moth acts in every turn and a beetle in every second one | success | yes | FR-005 |  | test:dungeon-run/fr-005 |  | no |
| Health is kept from floor to floor | success | yes | FR-006 |  | test:dungeon-run/fr-006 |  | no |
| A chest opens once, and the staircase leads to the next floor | success | yes | FR-007 |  | test:dungeon-run/fr-007 |  | no |
| The end of a run on floor 1 without a chest gives 0, and the best run 1000 | success | yes | FR-008 |  | test:dungeon-run/fr-008 |  | no |
| A run ends after 300 turns or after 600 seconds | boundary | yes | FR-009 |  | test:dungeon-run/fr-009 |  | no |
| A bought continue gives 5 health on the same cell | success | yes | FR-010 |  | test:dungeon-run/fr-010 |  | no |
| The client never gets the seed or a later floor | authorization | yes | FR-011 |  | test:dungeon-run/fr-011 |  | no |
| A changed client sends a score or a position | validation | yes | FR-012 |  | test:dungeon-run/fr-012 |  | no |
| Every action works with keys, pointer and buttons | success | yes | FR-013 |  | test:dungeon-run/fr-013 |  | no |
| The game says that it is loading until the first state arrives | loading | yes | FR-014 |  | test:dungeon-run/fr-014-loading |  | no |
| The whole game fits a width of 320 pixels | mobile | yes | FR-014 |  | test:dungeon-run/fr-014 |  | no |
| A turn is described once with the health that is left | accessibility | yes | FR-015 |  | test:dungeon-run/fr-015 |  | no |
| The journal is there again after the next start | success | yes | FR-016 |  | test:dungeon-run/fr-016 |  | no |
| A player without a journal gets the defaults | empty | yes | FR-016 |  | test:dungeon-run/fr-016-empty |  | no |
| The journal cannot be loaded or saved | failure | yes | FR-017 |  | test:dungeon-run/fr-017 |  | no |
| A quest that this run completed is shown as completed | success | yes | FR-018 |  | test:dungeon-run/fr-018 |  | no |
| The end screen explains the score, and another attempt starts in the same frame | success | yes | FR-019 |  | test:dungeon-run/fr-019 |  | no |
| A guest starts another attempt without a purchase | authorization | yes | FR-019 |  | test:dungeon-run/fr-019-demo |  | no |
| Language, theme, sound and motion change during a run | success | yes | FR-020 |  | test:dungeon-run/fr-020 |  | no |
| Three levels of skill reach three different results | success | yes | FR-021 |  | test:dungeon-run/fr-021 |  | no |
| 10 000 seeds give 50 000 valid floors | success | yes | SC-001 |  | test:dungeon-run/sc-001 |  | no |
| A run is finished with the keyboard only | keyboard | yes | SC-002 |  | test:dungeon-run/sc-002 | desktop | no |
| A run is finished by touch only, and by texts and buttons only | mobile | yes | SC-002 |  | test:dungeon-run/sc-002 | phone | no |
| The demo works while the platform is off | success | yes | SC-003 |  | test:dungeon-run/sc-003 |  | no |
| The generator finds no valid floor in 200 tries | boundary | yes | FR-002 |  | test:dungeon-run/fr-002-fallback | | no |
| The hero moves against a wall in the first turn | validation | yes | FR-004 |  | test:dungeon-run/fr-004-blocked | | no |
| Two moths want the same free cell | order | yes | FR-005 |  | test:dungeon-run/fr-005-contention | | no |
| Two moths attack a hero with 1 health | boundary | yes | FR-006 |  | test:dungeon-run/fr-006-zero | | no |
| The player leaves on floor 4 with 3 chests and 7 health | boundary | yes | FR-008 |  | test:dungeon-run/fr-008-left | | no |
| The hero takes the stairs of floor 5 in turn 300 | boundary | yes | FR-009 |  | test:dungeon-run/fr-009-last-turn | | no |
| The hero loses the last health in turn 300 | boundary | yes | FR-009 |  | test:dungeon-run/fr-009-defeat | | no |
| The player decides for 30 seconds after 599 seconds of play | time | yes | FR-009 |  | test:dungeon-run/fr-009-waiting | | no |
| A defeat with monsters or walls on all eight cells around the hero | boundary | yes | FR-010 |  | test:dungeon-run/fr-010-surrounded | | no |
| A command arrives after the end of the run | order | yes | FR-012 |  | test:dungeon-run/fr-012-ended | | no |
| A key is held down while the answer takes 1 second | slow | yes | FR-013 |  | test:dungeon-run/fr-013-held | | no |
| The browser cannot draw the picture | failure | yes | FR-015 |  | test:dungeon-run/fr-015-no-picture | | no |
| The journal names an unknown colour | validation | yes | FR-016 |  | test:dungeon-run/fr-016-invalid | | no |
| The journal has format 2 and the game knows format 1 | compatibility | yes | FR-017 |  | test:dungeon-run/fr-017-newer | | no |
| Another device saved 3 runs in between | concurrency | yes | FR-017 |  | test:dungeon-run/fr-017-conflict | | no |
| The platform names no quest and no achievement | empty | yes | FR-018 |  | test:dungeon-run/fr-018-empty | | no |
| The platform declines a continue because of the balance | failure | yes | FR-019 |  | test:dungeon-run/fr-019-declined | | no |
| The run ends because of a technical failure | failure | yes | FR-019 |  | test:dungeon-run/fr-019-failed | | no |
| The player ends the run while a continue is offered on floor 3 with 3 chests | success | yes | FR-019 |  | test:dungeon-run/fr-019-offer-ended | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:dungeon-run/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
