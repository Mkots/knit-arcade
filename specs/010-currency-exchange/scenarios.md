# Scenarios: One-way exchange of stitches into beads

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| 100 stitches give 5 beads, whatever level, season and booster | success | yes | FR-001 | contracts/http-api.md | test:currency-exchange/fr-001 |  | no |
| 300 stitches become 15 beads in one transaction, and a failure changes neither balance | success | yes | FR-003 | contracts/http-api.md | test:currency-exchange/fr-003 |  | no |
| No path of the platform and no transaction leads from beads to stitches | validation | yes | FR-005 | contracts/http-api.md | test:currency-exchange/fr-005 |  | no |
| A repeated key returns the first result with the balances of the first time, also at the same time | retry | yes | FR-006 | contracts/http-api.md | test:currency-exchange/fr-006 |  | no |
| The page shows a new preview after its beads were outdated | validation | yes | FR-007 | contracts/http-api.md | test:currency-exchange/fr-007-preview |  | no |
| The section shows rate, balances, rest of the limit, its next start and the largest amount | success | yes | FR-008 | contracts/http-api.md | test:currency-exchange/fr-008 |  | no |
| The preview shows both balances afterwards and that nothing can be undone, and changes nothing | success | yes | FR-009 | contracts/http-api.md | test:currency-exchange/fr-009 |  | no |
| A guest is refused, and a player only reaches their own wallet | authorization | yes | FR-010 | contracts/http-api.md | test:currency-exchange/fr-010 |  | no |
| Every rarity of the shop is there with its price and its worth in beads | success | yes | FR-011 | contracts/http-api.md | test:currency-exchange/fr-011 |  | no |
| XP, stitches, quests, achievements and tournaments are the same after an exchange | success | yes | FR-012 |  | test:currency-exchange/fr-012 |  | no |
| Amount, preview and confirmation work without a mouse, and results are announced | keyboard | yes | FR-013 |  | test:currency-exchange/fr-013 |  | no |
| Amount, preview and confirmation fit a width of 320 pixels | mobile | yes | FR-013 |  | test:currency-exchange/fr-013 | phone | no |
| A new exchange is refused while the exchange is switched off | failure | yes | FR-014 | contracts/http-api.md | test:currency-exchange/fr-014 |  | no |
| The section says that the exchange is switched off, and has no button | failure | yes | FR-014 | contracts/http-api.md | test:currency-exchange/fr-014-page |  | no |
| The result is unknown, the section says so, and reads balances and history before the next exchange | failure | yes | FR-015 | contracts/http-api.md | test:currency-exchange/fr-015 |  | no |
| A player without any stitches, which the case with 99 stitches covers | empty | no | | | | | no |
| The section while it loads, which the app shell defines for all sections | loading | no | | | | | no |
| 50 exchanges of 1000 stitches at the same time stay within the limit | concurrency | yes | SC-001 | contracts/http-api.md | test:currency-exchange/sc-001 |  | no |
| 1000 random requests leave 20 stitches for each bead | success | yes | SC-002 | contracts/http-api.md | test:currency-exchange/sc-002 |  | no |
| Exchange 0, −100, 50, 150 and 100.5 stitches | validation | yes | FR-002 | contracts/http-api.md | test:currency-exchange/fr-002 | | no |
| Exchange 100 stitches with a balance of exactly 100 | boundary | yes | FR-003 | contracts/http-api.md | test:currency-exchange/fr-003-exact | | no |
| A purchase takes the stitches between preview and confirmation | concurrency | yes | FR-003 | contracts/http-api.md | test:currency-exchange/fr-003-outdated | | no |
| 10 000 stitches on a new day, then 100 more | boundary | yes | FR-004 | contracts/http-api.md | test:currency-exchange/fr-004 | | no |
| Two exchanges of 6000 stitches at the same time | concurrency | yes | FR-004 | contracts/http-api.md | test:currency-exchange/fr-004-concurrent | | no |
| Exchanges of 10 000 stitches at 23:59:59.999 and at 00:00:00.000 UTC | boundary | yes | FR-004 | contracts/http-api.md | test:currency-exchange/fr-004-midnight | | no |
| An exchange of yesterday is repeated today with the same key | retry | yes | FR-006 | contracts/http-api.md | test:currency-exchange/fr-006-next-day | | no |
| The answer is lost, and the player closes the dialog and opens it again | retry | yes | FR-015 | contracts/http-api.md | test:currency-exchange/fr-015-closed | | no |
| The same key arrives with 200 instead of 100 stitches | retry | yes | FR-006 | contracts/http-api.md | test:currency-exchange/fr-006-conflict | | no |
| The confirmation names 6 beads for 100 stitches | validation | yes | FR-007 | contracts/http-api.md | test:currency-exchange/fr-007 | | no |
| A player with 99 stitches opens the page | boundary | yes | FR-008 | contracts/http-api.md | test:currency-exchange/fr-008-too-few | | no |
| The balances cannot be read | failure | yes | FR-008 | contracts/http-api.md | test:currency-exchange/fr-008-unavailable | | no |
| A blocked player asks for an exchange | authorization | yes | FR-010 | contracts/http-api.md | test:currency-exchange/fr-010-blocked | | no |
| An exchange is repeated after the exchange was switched off | retry | yes | FR-014 | contracts/http-api.md | test:currency-exchange/fr-014-repeated | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:currency-exchange/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
