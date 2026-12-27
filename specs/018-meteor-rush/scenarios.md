# Scenarios: Meteor Rush

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| The ship moves to its target at 15 units a step and stops at the edges | success | yes | FR-001 | | test:meteor-rush/fr-001 |  | no |
| The waves of all four intervals come at their times with their number and speed | success | yes | FR-002 | | test:meteor-rush/fr-002 |  | no |
| Each wave leaves a passage that shares a lane with the next one | success | yes | FR-003 | | test:meteor-rush/fr-003 |  | no |
| 24 stars appear in shared lanes, and a touched one is collected once | success | yes | FR-004 | | test:meteor-rush/fr-004 |  | no |
| A hit takes one life and protects the ship for 1 second | success | yes | FR-005 | | test:meteor-rush/fr-005 |  | no |
| The score grows with time and stars, and is 0 before the first second | success | yes | FR-006 | | test:meteor-rush/fr-006 |  | no |
| A run is completed after 120 seconds and defeated without lives | success | yes | FR-007 | | test:meteor-rush/fr-007 |  | no |
| A score of 700 gives a performance of 291 | precision | yes | FR-008 | | test:meteor-rush/fr-008 |  | no |
| A continue goes on with 1 life at the same time and score | success | yes | FR-009 | | test:meteor-rush/fr-009 |  | no |
| A changed client cannot move, score or see what comes next | authorization | yes | FR-010 | | test:meteor-rush/fr-010 |  | no |
| The same seed and commands give the same run twice | success | yes | FR-011 | | test:meteor-rush/fr-011 |  | no |
| The ship is steered with keys, a mouse and a finger | keyboard | yes | FR-012 | | test:meteor-rush/fr-012 |  | no |
| The whole game fits into 320 by 480 and 480 by 320 pixels | mobile | yes | FR-013 | | test:meteor-rush/fr-013 |  | no |
| The offer shows its time, the score and the highest score that is left | success | yes | FR-014 | | test:meteor-rush/fr-014 |  | no |
| An extra attempt starts a new run in the same frame | success | yes | FR-014 | | test:meteor-rush/fr-014-attempt |  | no |
| Language, theme and sound follow the platform during a run | success | yes | FR-015 | | test:meteor-rush/fr-015 |  | no |
| An unknown language is shown in English | fallback | yes | FR-015 | | test:meteor-rush/fr-015-language |  | no |
| With reduced motion only ship, meteors and stars move | success | yes | FR-016 | | test:meteor-rush/fr-016 |  | no |
| All controls and messages work with a keyboard and a screen reader | keyboard | yes | FR-017 | | test:meteor-rush/fr-017 |  | no |
| A lost connection shows a pause, and the return shows the present state | recovery | yes | FR-018 | | test:meteor-rush/fr-018 |  | no |
| The game says that it is loading until the first state arrives | loading | yes | FR-018 | | test:meteor-rush/fr-018-loading |  | no |
| The game is played alone while the platform is off | success | yes | FR-019 | | test:meteor-rush/fr-019 |  | no |
| A lost demo shows its result without an offer and starts again | authorization | yes | FR-019 | | test:meteor-rush/fr-019-demo |  | no |
| The player leaves after a question, and the run ends with its score | success | yes | FR-020 | | test:meteor-rush/fr-020 |  | no |
| Three programs play with a weak, an average and a strong result | success | yes | FR-021 | | test:meteor-rush/fr-021 |  | no |
| The best score is reached with each of 1000 seeds | success | yes | SC-001 | | test:meteor-rush/sc-001 |  | no |
| 1000 random runs stay inside of all limits | success | yes | SC-002 | | test:meteor-rush/sc-002 |  | no |
| A run is played to its result with one kind of input alone | success | yes | SC-003 | | test:meteor-rush/sc-003 |  | no |
| There is no list that could be empty. A run always has a field | empty | no |  | |  |  | no |
| The ship has 1 life and touches a star and a meteor in the same step | order | yes | FR-004 | | test:meteor-rush/fr-004-same-step | | no |
| Two meteors touch the ship with 3 lives in the same step | boundary | yes | FR-005 | | test:meteor-rush/fr-005-two | | no |
| A meteor still touches the ship when its protection ends | boundary | yes | FR-005 | | test:meteor-rush/fr-005-touching | | no |
| The last life is lost in step 2400 | boundary | yes | FR-007 | | test:meteor-rush/fr-007-last-step | | no |
| A continue is bought while 1 star is on the field | order | yes | FR-009 | | test:meteor-rush/fr-009-star | | no |
| The last life is lost with 9.95 seconds of play left | boundary | yes | FR-009 | | test:meteor-rush/fr-009-late | | no |
| A command has the target 1e999, the target left or an unknown kind | validation | yes | FR-010 | | test:meteor-rush/fr-010-malformed | | no |
| The left key is pressed and released while the right key is held | keyboard | yes | FR-012 | | test:meteor-rush/fr-012-both-keys | | no |
| The window loses the focus while the left key is held | keyboard | yes | FR-012 | | test:meteor-rush/fr-012-focus | | no |
| A continue is declined because the balance is too low | failure | yes | FR-014 | | test:meteor-rush/fr-014-declined | | no |
| The browser refuses sound before the first input | failure | yes | FR-015 | | test:meteor-rush/fr-015-blocked | | no |
| The tab is hidden for 5 seconds during a run | recovery | yes | FR-018 | | test:meteor-rush/fr-018-hidden | | no |
| The session ends because of a technical failure | failure | yes | FR-018 | | test:meteor-rush/fr-018-failed | | no |
| The game is opened without a page around it | failure | yes | FR-019 | | test:meteor-rush/fr-019-alone | | no |
| The run ends while the game asks whether to leave | order | yes | FR-020 | | test:meteor-rush/fr-020-ended | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:meteor-rush/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
