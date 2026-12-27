# Scenarios: Wallet

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A wallet has one balance of beads and one of stitches | success | yes | FR-001 |  | test:wallet/fr-001 |  | no |
| Changing or removing a recorded transaction is refused | authorization | yes | FR-002 | contracts/ledger.md | test:wallet/fr-002 |  | no |
| A transaction whose amounts do not add up to 0 is refused | validation | yes | FR-003 | contracts/ledger.md | test:wallet/fr-003 |  | no |
| A debit of exactly the balance leaves 0 | boundary | yes | FR-004 | contracts/ledger.md | test:wallet/fr-004 |  | no |
| A kind with the wrong currency, direction or side, or with two players, is refused | validation | yes | FR-005 | contracts/ledger.md | test:wallet/fr-005 |  | no |
| The operation of the caller fails, and its transaction is gone as well | failure | yes | FR-006 | contracts/ledger.md | test:wallet/fr-006 |  | no |
| A repeated key returns the first result | retry | yes | FR-007 | contracts/ledger.md | test:wallet/fr-007 |  | no |
| A new account has 1000 beads and 0 stitches, and a failed registration leaves nothing | success | yes | FR-008 | contracts/ledger.md | test:wallet/fr-008 |  | no |
| The first confirmed address gives 500 beads, another one later nothing | success | yes | FR-009 | contracts/ledger.md | test:wallet/fr-009 |  | no |
| A second refill on the same day is refused with the next instant | validation | yes | FR-011 | contracts/http-api.md | test:wallet/fr-011 |  | no |
| A player sees balances, the state of the refill and that nothing has a money value, and a guest is asked to sign in | success | yes | FR-012 | contracts/http-api.md | test:wallet/fr-012 |  | no |
| 45 transactions are read in pages of 20, for both currencies or one, and never those of another player | success | yes | FR-013 | contracts/http-api.md | test:wallet/fr-013 |  | no |
| A filter without any entry | empty | yes | FR-013 | contracts/http-api.md | test:wallet/fr-013-empty |  | no |
| An entry names kind, amount, balance, time and game, and a correction names no administrator | success | yes | FR-014 | contracts/http-api.md | test:wallet/fr-014 |  | no |
| Names follow the language of the page, and are English without a translation or for an unknown language | success | yes | FR-014 | contracts/http-api.md | test:wallet/fr-014-language |  | no |
| A correction needs the right, a reason of 10 to 500 characters and an amount up to 10 000 | authorization | yes | FR-015 | contracts/http-api.md | test:wallet/fr-015 |  | no |
| An administrator reads the transactions of an active, a blocked and a deleted account | success | yes | FR-016 | contracts/http-api.md | test:wallet/fr-016 |  | no |
| A deleted account has two balances of 0, one closing transaction and no reasons | success | yes | FR-017 | contracts/ledger.md | test:wallet/fr-017 |  | no |
| The check finds a balance that is wrong by 1, raises an alarm and changes nothing, also while transactions arrive | failure | yes | FR-018 |  | test:wallet/fr-018 |  | no |
| The export has both balances and all transactions | success | yes | FR-019 | contracts/ledger.md | test:wallet/fr-019 |  | no |
| The whole page works without a mouse, and the result of a refill is announced | keyboard | yes | FR-020 |  | test:wallet/fr-020 |  | no |
| The whole page fits a width of 320 pixels | mobile | yes | FR-020 |  | test:wallet/fr-020 | phone | no |
| The page while it loads, which the app shell defines for all sections | loading | no | | | | | no |
| 10 000 random operations leave balanced books | success | yes | SC-001 | contracts/ledger.md | test:wallet/sc-001 |  | no |
| 100 debits at the same time spend 100 beads once | concurrency | yes | SC-002 | contracts/ledger.md | test:wallet/sc-002 |  | no |
| The ephemeral store is emptied | recovery | yes | SC-003 |  | test:wallet/sc-003 |  | no |
| Two debits of 50 beads at the same time with a balance of 50 | concurrency | yes | FR-004 | contracts/ledger.md | test:wallet/fr-004-concurrent | | no |
| An escrow with 100 beads should pay 101 | boundary | yes | FR-004 | contracts/ledger.md | test:wallet/fr-004-escrow | | no |
| The key of a stake arrives twice at the same time | concurrency | yes | FR-007 | contracts/ledger.md | test:wallet/fr-007-concurrent | | no |
| The key of a stake of 20 beads arrives again with 50 beads | retry | yes | FR-007 | contracts/ledger.md | test:wallet/fr-007-conflict | | no |
| The process stops after the debit and before the commit | failure | yes | FR-006 | contracts/ledger.md | test:wallet/fr-006-crash | | no |
| An operation is worth 0 beads | boundary | yes | FR-003 | contracts/ledger.md | test:wallet/fr-003-zero | | no |
| The address is confirmed twice at the same time | concurrency | yes | FR-009 | contracts/ledger.md | test:wallet/fr-009-concurrent | | no |
| Refill with 9, with 10 and with 0 beads | boundary | yes | FR-010 | contracts/http-api.md | test:wallet/fr-010 | | no |
| With 10 beads, a refill and a stake of 10 at the same time | concurrency | yes | FR-010 | contracts/http-api.md | test:wallet/fr-010-race | | no |
| Refill at 23:59:59.999 and at 00:00:00.000 UTC | boundary | yes | FR-011 | contracts/http-api.md | test:wallet/fr-011-midnight | | no |
| Two refills at the same time with different keys | concurrency | yes | FR-011 | contracts/http-api.md | test:wallet/fr-011-concurrent | | no |
| The wallet cannot be read | failure | yes | FR-012 | contracts/http-api.md | test:wallet/fr-012-unavailable | | no |
| A new transaction appears between the first and the second page | concurrency | yes | FR-013 | contracts/http-api.md | test:wallet/fr-013-paging | | no |
| An exchange is the last of 50 transactions on a page of an administrator | boundary | yes | FR-016 | contracts/http-api.md | test:wallet/fr-016-paging | | no |
| A correction of −301 beads with a balance of 300 | validation | yes | FR-015 | contracts/http-api.md | test:wallet/fr-015-refused | | no |
| A payout arrives for a deleted account | failure | yes | FR-017 | contracts/ledger.md | test:wallet/fr-017-closed | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:wallet/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
