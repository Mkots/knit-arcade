# Scenarios: Leaderboards

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| Players are ordered by XP, and at equal XP by who reached it first | success | yes | FR-001 |  | test:leaderboards/fr-001 |  | no |
| A guest sees the first 100 of 150 players with nickname, appearance, level and XP | success | yes | FR-002 | contracts/http-api.md | test:leaderboards/fr-002 |  | no |
| A player on place 130 of 150 also sees the places 128 to 132 | success | yes | FR-003 | contracts/http-api.md | test:leaderboards/fr-003 |  | no |
| A player without XP reads that they have no place yet | empty | yes | FR-003 | contracts/http-api.md | test:leaderboards/fr-003-none |  | no |
| New XP, a better score, a block and a deletion are visible after 5 seconds | success | yes | FR-004 |  | test:leaderboards/fr-004 |  | no |
| The best of three scores of a player is listed once among the first 50 of a game | success | yes | FR-005 | contracts/http-api.md | test:leaderboards/fr-005 |  | no |
| A ranking without entries says what leads to a place | empty | yes | FR-010 |  | test:leaderboards/fr-010 |  | no |
| A ranking cannot be read, and only its section says so and offers another try | failure | yes | FR-010 | contracts/http-api.md | test:leaderboards/fr-010-unavailable |  | no |
| A blocked and a deleted player disappear, and the others move up | success | yes | FR-011 |  | test:leaderboards/fr-011 |  | no |
| A finished season shows its final places, whatever happens later | success | yes | FR-013 | contracts/http-api.md | test:leaderboards/fr-013 |  | no |
| No answer contains an identifier, and a guest gets no own place | authorization | yes | FR-014 | contracts/http-api.md | test:leaderboards/fr-014 |  | no |
| Both rankings explain in one sentence what counts, and until when | success | yes | FR-015 |  | test:leaderboards/fr-015 |  | no |
| The table is announced as a table, and the own row has a text, with the keyboard alone | keyboard | yes | FR-016 |  | test:leaderboards/fr-016 | desktop | no |
| The ranking fits into 320 pixels without scrolling sideways | mobile | yes | FR-016 |  | test:leaderboards/fr-016 | phone | no |
| The page waits for data while it is opened. It is rendered on the server with them | loading | no |  |  |  |  | no |
| An export contains the best scores, a deletion removes them, and a late report does not bring them back | success | yes | FR-017 |  | test:leaderboards/fr-017 |  | no |
| The season ranking may be listed with one address, and the ranking of a game or a season asked for by name may not | success | yes | FR-018 |  | test:leaderboards/fr-018 |  | no |
| A ranking of 10 000 players is rebuilt within 30 seconds, without a wrong place meanwhile | performance | yes | SC-001 |  | test:leaderboards/sc-001 |  | no |
| 1000 generated sequences end with the order of the sorted lasting data | property | yes | SC-002 |  | test:leaderboards/sc-002 |  | no |
| Two players reach 500 XP in the same millisecond | boundary | yes | FR-001 |  | test:leaderboards/fr-001-tie | | no |
| The own places 100 and 101 | boundary | yes | FR-003 | contracts/http-api.md | test:leaderboards/fr-003-border | | no |
| The own place is the last of 130 | boundary | yes | FR-003 | contracts/http-api.md | test:leaderboards/fr-003-last | | no |
| All stored rankings are lost while XP is awarded | failure | yes | FR-008 |  | test:leaderboards/fr-008 | | no |
| Only the sorted entries of a season are lost | failure | yes | FR-008 |  | test:leaderboards/fr-008-partial | | no |
| All rankings are lost and an award is applied before the next reading | failure | yes | FR-009 |  | test:leaderboards/fr-009-award | | no |
| The rankings are lost between two pages of a rebuild | failure | yes | FR-008 |  | test:leaderboards/fr-008-rebuild | | no |
| The first fill stops after half of the sessions | failure | yes | FR-006 |  | test:leaderboards/fr-006-fill | | no |
| An account is deleted before its old scores are taken over | sequence | yes | FR-017 |  | test:leaderboards/fr-017-fill | | no |
| The store cannot be reached for 60 seconds | failure | yes | FR-009 | contracts/http-api.md | test:leaderboards/fr-009 | | no |
| The report about 300 XP arrives after the one about 400 XP | sequence | yes | FR-007 |  | test:leaderboards/fr-007 | | no |
| A best score of 900 is reached a second time | boundary | yes | FR-005 |  | test:leaderboards/fr-005-tie | | no |
| A session is abandoned with a score of 40 | sequence | yes | FR-006 |  | test:leaderboards/fr-006 | | no |
| A session charged on 31 January is settled on 1 February | boundary | yes | FR-006 |  | test:leaderboards/fr-006-late | | no |
| The ranking of a hidden game is opened | validation | yes | FR-005 | contracts/http-api.md | test:leaderboards/fr-005-hidden | | no |
| A block of one hour ends without a report | sequence | yes | FR-011 |  | test:leaderboards/fr-011-expired | | no |
| The ranking of January is read at 00:05 on 1 February | boundary | yes | FR-012 | contracts/http-api.md | test:leaderboards/fr-012 | | no |
| A player of the first 100 of a finished season is deleted | sequence | yes | FR-013 | contracts/http-api.md | test:leaderboards/fr-013-hidden | | no |
| The seasons 2026-13, 1999-01 and the next month are asked for | validation | yes | FR-013 | contracts/http-api.md | test:leaderboards/fr-013-unknown | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:leaderboards/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
