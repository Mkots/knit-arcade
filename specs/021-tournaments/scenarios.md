# Scenarios: Tournaments

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| An administrator publishes a tournament with four games and an entry of 75, and every broken rule is named | validation | yes | FR-001 | data-model.md | test:tournaments/fr-001 |  | no |
| Weekly and free tournaments are accepted with the right length only | validation | yes | FR-002 | data-model.md | test:tournaments/fr-002 |  | no |
| Publish at 09:00 a daily tournament that began at 00:00 of the same day | boundary | yes | FR-002 |  | test:tournaments/fr-002-past |  | no |
| The end of a tournament with one entry is changed | validation | yes | FR-003 | data-model.md | test:tournaments/fr-003 |  | no |
| The first entry and a change of the end arrive at the same time | concurrency | yes | FR-003 |  | test:tournaments/fr-003-race |  | no |
| A player with 4 settled paid sessions tries to enter | authorization | yes | FR-004 | contracts/http-api.md | test:tournaments/fr-004 |  | no |
| Enter at the exact instant of the end | boundary | yes | FR-004 | contracts/http-api.md | test:tournaments/fr-004-end |  | no |
| Enter while an administrator has switched entries off | authorization | yes | FR-004 | contracts/http-api.md | test:tournaments/fr-004-off |  | no |
| A player pays the entry and is a participant | success | yes | FR-005 | contracts/http-api.md | test:tournaments/fr-005 |  | no |
| Confirm the same entry in two tabs at the same time | concurrency | yes | FR-005 | contracts/http-api.md | test:tournaments/fr-005-tabs |  | no |
| A player without an entry, or with another game, starts an attempt | authorization | yes | FR-006 | data-model.md | test:tournaments/fr-006 |  | no |
| Buy an extra attempt one second after the end | boundary | yes | FR-006 | contracts/http-api.md | test:tournaments/fr-006-extra |  | no |
| Start an attempt in the instant in which the closing begins | concurrency | yes | FR-006 | data-model.md | test:tournaments/fr-006-race |  | no |
| Settled, abandoned and continued attempts count once each | success | yes | FR-007 | data-model.md | test:tournaments/fr-007 |  | no |
| Settle 300, refund the second attempt, settle 400 | failure | yes | FR-007 | data-model.md | test:tournaments/fr-007-refund |  | no |
| Attempts in two games are converted and then added | success | yes | FR-008 | data-model.md | test:tournaments/fr-008 |  | no |
| Participants with equal scores get different places | boundary | yes | FR-009 | data-model.md | test:tournaments/fr-009 |  | no |
| A participant sees the first places and their own place | success | yes | FR-010 | contracts/http-api.md | test:tournaments/fr-010 |  | no |
| The copy of the standings is removed while a tournament runs | recovery | yes | FR-011 | contracts/http-api.md | test:tournaments/fr-011 |  | no |
| A tournament ends without an open attempt | success | yes | FR-012 | data-model.md | test:tournaments/fr-012 |  | no |
| An attempt charged one second before the end is settled 14 minutes later | boundary | yes | FR-012 | data-model.md | test:tournaments/fr-012-late |  | no |
| The leader is blocked, and the next three get the prizes | authorization | yes | FR-013 | data-model.md | test:tournaments/fr-013 |  | no |
| A pool of any size is divided without a rest | precision | yes | FR-014 | data-model.md | test:tournaments/fr-014 |  | no |
| The finalization is started twice at the same time | concurrency | yes | FR-015 | data-model.md | test:tournaments/fr-015 |  | no |
| The platform stops between the first and the second prize | failure | yes | FR-015 | data-model.md | test:tournaments/fr-015-interrupted |  | no |
| Two ranked participants when the closing is complete | boundary | yes | FR-016 | contracts/http-api.md | test:tournaments/fr-016 |  | no |
| One of three ranked participants is blocked at the finalization | authorization | yes | FR-016 | contracts/http-api.md | test:tournaments/fr-016-block |  | no |
| An administrator cancels a running tournament with 10 entries | success | yes | FR-017 | data-model.md | test:tournaments/fr-017 |  | no |
| An administrator cancels while the finalization runs | concurrency | yes | FR-017 | data-model.md | test:tournaments/fr-017-race |  | no |
| A participant deletes the account and the tournament is cancelled | failure | yes | FR-017 | data-model.md | test:tournaments/fr-017-deleted |  | no |
| A tournament that ends at 00:00 on the first of a month is finalized | boundary | yes | FR-018 | data-model.md | test:tournaments/fr-018 |  | no |
| A guest reads the list and the page of a running tournament | success | yes | FR-019 | contracts/http-api.md | test:tournaments/fr-019 |  | no |
| There is no running or scheduled tournament | empty | yes | FR-019 | contracts/http-api.md | test:tournaments/fr-019-empty |  | no |
| The tournaments cannot be loaded, and the page offers to try again | loading | yes | FR-019 | contracts/http-api.md | test:tournaments/fr-019-failure |  | no |
| A tournament whose end has passed with one open attempt is not among the running ones | boundary | yes | FR-019 | contracts/http-api.md | test:tournaments/fr-019-closing |  | no |
| A running tournament can be found by search engines, and a finalized one cannot | success | yes | FR-019 |  | test:tournaments/fr-019-listed |  | no |
| A player enters with the keyboard only | keyboard | yes | FR-019 |  | test:tournaments/fr-019-keyboard | desktop | no |
| A player reads and enters at a width of 320 pixels | mobile | yes | FR-019 |  | test:tournaments/fr-019-phone | phone | no |
| A player sees the price, the balance afterwards and the rules before confirming | success | yes | FR-020 | contracts/http-api.md | test:tournaments/fr-020 |  | no |
| Confirm an entry of 50 after the price was changed to 100 | validation | yes | FR-020 | contracts/http-api.md | test:tournaments/fr-020-price |  | no |
| A player deletes the account after a finalized tournament | success | yes | FR-021 | data-model.md | test:tournaments/fr-021 |  | no |
| The example of the economy is played and finalized | success | yes | SC-001 | data-model.md | test:tournaments/sc-001 |  | no |
| Any order of operations leaves an empty pool | precision | yes | SC-002 | data-model.md | test:tournaments/sc-002 |  | no |
| 1000 participants with 10 000 attempts are finalized | performance | yes | SC-003 | data-model.md | test:tournaments/sc-003 |  | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:tournaments/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
