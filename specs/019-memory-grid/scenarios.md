# Scenarios: Memory Grid

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| Sixteen cards lie face down, and every order is equally likely | success | yes | FR-001 | | test:memory-grid/fr-001 | | no |
| Two equal cards stay visible as a pair, and two different ones count as a mismatch | success | yes | FR-002 | | test:memory-grid/fr-002 | | no |
| Selecting an open or found card changes nothing | validation | yes | FR-003 | | test:memory-grid/fr-003 | | no |
| No message shows the motif of a closed card, also after the end | authorization | yes | FR-004 | | test:memory-grid/fr-004 | | no |
| The tenth mismatch happens with 6 found pairs | success | yes | FR-005 | | test:memory-grid/fr-005 | | no |
| The time runs out, and the attempt ends without an offer | success | yes | FR-006 | | test:memory-grid/fr-006 | | no |
| A confirmed continue allows three more mismatches and keeps the board | success | yes | FR-007 | | test:memory-grid/fr-007 | | no |
| A completed, a lost and an abandoned attempt each have one result | success | yes | FR-009 | | test:memory-grid/fr-009 | | no |
| A changed client cannot change the board, and the game only sends selections | authorization | yes | FR-010 | | test:memory-grid/fr-010 | | no |
| The game says that it is loading until the first state arrives | loading | yes | FR-010 | | test:memory-grid/fr-010-loading | | no |
| The whole board and the status fit into 320 by 480 pixels | mobile | yes | FR-011 | | test:memory-grid/fr-011 | phone | no |
| The offer names the score, the three mismatches, the limit of 400 and the time left | success | yes | FR-012 | | test:memory-grid/fr-012 | | no |
| The result shows its parts, and an extra attempt deals a new board | success | yes | FR-013 | | test:memory-grid/fr-013 | | no |
| A declined extra attempt is explained, and the result stays | failure | yes | FR-013 | | test:memory-grid/fr-013-declined | | no |
| After a demo, another attempt starts without a purchase | success | yes | FR-013 | | test:memory-grid/fr-013-demo | | no |
| Quests and achievements show their progress and follow a change | success | yes | FR-014 | | test:memory-grid/fr-014 | | no |
| A guest reads that progress needs an account | authorization | yes | FR-014 | | test:memory-grid/fr-014-guest | | no |
| Theme, sound and motion follow the platform during an attempt | success | yes | FR-015 | | test:memory-grid/fr-015 | | no |
| The board is played with arrow keys, Enter and Space | keyboard | yes | FR-016 | | test:memory-grid/fr-016 | | no |
| Every change is announced, and every card has a name | success | yes | FR-017 | | test:memory-grid/fr-017 | | no |
| The eight motifs differ without colour in both themes | success | yes | FR-018 | | test:memory-grid/fr-018 | | no |
| The game is played alone while the platform is off | success | yes | FR-019 | | test:memory-grid/fr-019 | | no |
| A whole attempt is completed with the keyboard, also at 320 pixels | keyboard | yes | SC-001 | | test:memory-grid/sc-001 | | no |
| Every generated attempt ends with exactly one correct result | success | yes | SC-002 | | test:memory-grid/sc-002 | | no |
| The check for accessibility finds nothing in any view and theme | success | yes | SC-003 | | test:memory-grid/sc-003 | | no |
| Cards 1, 2 and 3 are selected before the first answer arrives | order | yes | FR-002 | | test:memory-grid/fr-002-burst | | no |
| Card 6 is selected twice as the second card of a turn | repetition | yes | FR-003 | | test:memory-grid/fr-003-double | | no |
| Card 17 is requested | validation | yes | FR-003 | | test:memory-grid/fr-003-unknown | | no |
| Card 16 for the last pair is selected when 180 seconds are over | boundary | yes | FR-006 | | test:memory-grid/fr-006-late | | no |
| The second continue is used up by mismatch 16 | boundary | yes | FR-007 | | test:memory-grid/fr-007-twice | | no |
| The last pair is found after 9 mismatches | boundary | yes | FR-008 | | test:memory-grid/fr-008 | | no |
| The last pair is found after one continue and 12 mismatches | boundary | yes | FR-008 | | test:memory-grid/fr-008-continue | | no |
| The player leaves with 3 found pairs | exit | yes | FR-009 | | test:memory-grid/fr-009-left | | no |
| The player ends the attempt with 5 found pairs while a continue is offered | exit | yes | FR-009 | | test:memory-grid/fr-009-offer | | no |
| No quest and no achievement belongs to the game | empty | yes | FR-014 | | test:memory-grid/fr-014-empty | | no |
| The list of progress fails during an attempt | failure | yes | FR-014 | | test:memory-grid/fr-014-failed | | no |
| The platform sets the language de | fallback | yes | FR-015 | | test:memory-grid/fr-015-language | | no |
| The connection of a paid attempt returns after 20 seconds | recovery | yes | FR-020 | | test:memory-grid/fr-020 | | no |
| The connection of a demo attempt is lost | failure | yes | FR-020 | | test:memory-grid/fr-020-demo | | no |
| The game is opened without a page of the platform | failure | yes | FR-020 | | test:memory-grid/fr-020-alone | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:memory-grid/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
