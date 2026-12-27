# Scenarios: XP and levels of a season with their rewards

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A session with a spend of 75 and a booster gives 112 XP, and without one 75 | success | yes | FR-001 |  | test:progression/fr-001 |  | no |
| The first settled session of a day gives 50 XP more, and the second one does not | success | yes | FR-002 |  | test:progression/fr-002 |  | no |
| An easy and a hard quest give 50 XP each | success | yes | FR-003 |  | test:progression/fr-003 |  | no |
| Bronze, silver and gold unlocked together give 850 XP | success | yes | FR-004 |  | test:progression/fr-004 |  | no |
| The first four of a tournament get 1100, 700, 500 and 100 XP | success | yes | FR-005 |  | test:progression/fr-005 |  | no |
| Level 2 grants 50 beads without a claim | success | yes | FR-009 |  | test:progression/fr-009 |  | no |
| Level 10 grants its item, also if it was withdrawn from sale, and an XP booster | success | yes | FR-010 |  | test:progression/fr-010 |  | no |
| Level 5 is reached in two seasons and rewarded in both | success | yes | FR-011 |  | test:progression/fr-011 |  | no |
| A track with 12 items is accepted, and one with 11, a repeated or a starter item is refused with the reason | validation | yes | FR-015 | contracts/level-track.md | test:progression/fr-015 |  | no |
| A season without a track of its own grants the items of the default track | success | yes | FR-016 | contracts/level-track.md | test:progression/fr-016 |  | no |
| One award with two new levels leads to one report of XP and two of levels, and its repetition to none | success | yes | FR-017 |  | test:progression/fr-017 |  | no |
| An export contains XP and awards, and a deletion removes them | success | yes | FR-018 |  | test:progression/fr-018 |  | no |
| A player with 1250 XP sees level 5, 150 of 400 XP, all rewards and the sum of each source | success | yes | FR-019 | contracts/http-api.md | test:progression/fr-019 |  | no |
| A player without XP sees level 1, 0 of 200 XP and what gives XP | empty | yes | FR-019 | contracts/http-api.md | test:progression/fr-019-empty |  | no |
| A guest is asked to sign in and sees no progress | authorization | yes | FR-019 | contracts/http-api.md | test:progression/fr-019-guest |  | no |
| The progress cannot be read, and the page offers another try | failure | yes | FR-019 | contracts/http-api.md | test:progression/fr-019-unavailable |  | no |
| The levels and their rewards are reachable with the keyboard alone | keyboard | yes | FR-019 |  | test:progression/fr-019-keyboard | desktop | no |
| The page works on a phone without scrolling sideways | mobile | yes | FR-019 |  | test:progression/fr-019 | phone | no |
| The page waits for data while it is opened. It is rendered on the server with them | loading | no |  |  |  |  | no |
| The result of a session names XP, booster, active day and the new level with its reward as text | success | yes | FR-020 | contracts/http-api.md | test:progression/fr-020 |  | no |
| A reference month ends at level 19 with 900 beads, 3 items and 3 boosters | success | yes | SC-001 |  | test:progression/sc-001 |  | no |
| 1000 generated sequences of awards end with the sum of the distinct ones and one reward for each level | property | yes | SC-002 |  | test:progression/sc-002 |  | no |
| 200 XP in one award at level 1 | boundary | yes | FR-008 |  | test:progression/fr-008 | | no |
| 97 350 XP and then 1000 more | boundary | yes | FR-008 |  | test:progression/fr-008-top | | no |
| 1100 XP in one award at level 1 | boundary | yes | FR-011 |  | test:progression/fr-011-several | | no |
| Two awards of 150 XP at the same moment | concurrency | yes | FR-012 |  | test:progression/fr-012 | | no |
| The settlement of the same session arrives twice | retry | yes | FR-006 |  | test:progression/fr-006 | | no |
| The same session is awarded with 50 XP and then with 60 | conflict | yes | FR-006 |  | test:progression/fr-006-conflict | | no |
| A session charged at 23:59:59.999 on 31 January and settled at 00:10 on 1 February | boundary | yes | FR-007 |  | test:progression/fr-007 | | no |
| A tournament that ends at 00:00 on 1 February | boundary | yes | FR-007 |  | test:progression/fr-007-tournament | | no |
| XP for a season that is already final | validation | yes | FR-014 |  | test:progression/fr-014 | | no |
| The first session of a day is refunded and the second one settled | sequence | yes | FR-002 |  | test:progression/fr-002-refund | | no |
| A level grants a booster while a session charged before is open | sequence | yes | FR-001 |  | test:progression/fr-001-open | | no |
| The item cannot be granted after the beads were posted | failure | yes | FR-013 |  | test:progression/fr-013 | | no |
| A track is changed after its season began | validation | yes | FR-016 | contracts/level-track.md | test:progression/fr-016-started | | no |
| The XP of an achievement arrives after the account was deleted | sequence | yes | FR-018 |  | test:progression/fr-018-late | | no |
| The awards of a tournament are interrupted after half of the players | failure | yes | FR-005 |  | test:progression/fr-005-interrupted | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:progression/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
