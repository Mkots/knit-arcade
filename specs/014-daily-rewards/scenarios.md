# Scenarios: Daily rewards

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A player opens the calendar and sees one reward for each day of the month | success | yes | FR-001 | contracts/http-api.md | test:daily-rewards/fr-001 |  | no |
| Days 7, 14, 21 and 28 have a booster next to the stitches | success | yes | FR-002 | contracts/http-api.md | test:daily-rewards/fr-002 |  | no |
| A player claims the reward of today | success | yes | FR-003 | contracts/http-api.md | test:daily-rewards/fr-003 |  | no |
| A guest opens the page and is led to the sign-in and the registration | authorization | yes | FR-003 | contracts/http-api.md | test:daily-rewards/fr-003-guest |  | no |
| A blocked player claims the reward of today and is refused | authorization | yes | FR-003 | contracts/http-api.md | test:daily-rewards/fr-003-blocked |  | no |
| A player buys back a missed day of this month | success | yes | FR-005 | contracts/http-api.md | test:daily-rewards/fr-005 |  | no |
| A missed day costs twice its stitches, and 200 more with a booster | success | yes | FR-007 | contracts/http-api.md | test:daily-rewards/fr-007 |  | no |
| The price is debited and the reward is granted together | success | yes | FR-008 | contracts/http-api.md | test:daily-rewards/fr-008 |  | no |
| A player sees price, reward and balance, and cancels without a debit | success | yes | FR-009 | contracts/http-api.md | test:daily-rewards/fr-009 |  | no |
| A player buys back a day with the keyboard only | keyboard | yes | FR-009 | contracts/http-api.md | test:daily-rewards/fr-009-keyboard |  | no |
| Each day shows its state in words, and the page shows the end of the day and the month | success | yes | FR-010 | contracts/http-api.md | test:daily-rewards/fr-010 |  | no |
| A placeholder stands for the calendar while it loads | loading | yes | FR-010 | contracts/http-api.md | test:daily-rewards/fr-010-loading |  | no |
| The calendar does not answer, and the player can try again | failure | yes | FR-010 | contracts/http-api.md | test:daily-rewards/fr-010-unavailable |  | no |
| The whole month can be used at 320 pixels | mobile | yes | FR-010 | contracts/http-api.md | test:daily-rewards/fr-010-phone | phone | no |
| A quest with beads is refused as a whole, and a level with beads is granted | validation | yes | FR-011 | contracts/reward-functions.md | test:daily-rewards/fr-011 |  | no |
| A bundle that is granted twice exists once | retry | yes | FR-012 | contracts/reward-functions.md | test:daily-rewards/fr-012 |  | no |
| The last part of a bundle fails, and none of its parts is granted | failure | yes | FR-012 | contracts/reward-functions.md | test:daily-rewards/fr-012-failure |  | no |
| A booster of each kind lasts 24 hours with 1500 permille | success | yes | FR-013 | contracts/reward-functions.md | test:daily-rewards/fr-013 |  | no |
| A booster starts at once, or after the last one of its kind | success | yes | FR-014 | contracts/reward-functions.md | test:daily-rewards/fr-014 |  | no |
| A booster counts at its exact start and no longer at its exact end | boundary | yes | FR-015 | contracts/reward-functions.md | test:daily-rewards/fr-015 |  | no |
| A player sees what is boosted and until when | success | yes | FR-016 | contracts/http-api.md | test:daily-rewards/fr-016 |  | no |
| A theme is accepted, and one with an amount is refused | validation | yes | FR-017 | contracts/calendar-definition.md | test:daily-rewards/fr-017 |  | no |
| A month without a theme shows the default one | empty | yes | FR-018 | contracts/http-api.md | test:daily-rewards/fr-018 |  | no |
| The export has days, bundles and boosters | success | yes | FR-019 |  | test:daily-rewards/fr-019 |  | no |
| After the deletion nothing of the player is left here | success | yes | FR-020 |  | test:daily-rewards/fr-020 |  | no |
| A player claims every day of months with 28 to 31 days | success | yes | SC-001 | contracts/http-api.md | test:daily-rewards/sc-001 |  | no |
| 50 simultaneous attempts receive one reward | concurrency | yes | SC-002 | contracts/http-api.md | test:daily-rewards/sc-002 |  | no |
| No day returns more than half of its price | success | yes | SC-003 |  | test:daily-rewards/sc-003 |  | no |
| 100 boosters in any order lose no time | order | yes | SC-004 | contracts/reward-functions.md | test:daily-rewards/sc-004 |  | no |
| Ask for the reward of 29 February 2027 | validation | yes | FR-001 | contracts/http-api.md | test:daily-rewards/fr-001-missing-day |  | no |
| Claim the 9th one millisecond after the 9th has ended | boundary | yes | FR-003 | contracts/http-api.md | test:daily-rewards/fr-003-midnight |  | no |
| Claim the same day from two tabs at the same time | concurrency | yes | FR-004 | contracts/http-api.md | test:daily-rewards/fr-004 |  | no |
| Repeat a claim with the same key after midnight | retry | yes | FR-004 | contracts/http-api.md | test:daily-rewards/fr-004-replay |  | no |
| Register on 31 January at 23:00 UTC | boundary | yes | FR-005 | contracts/http-api.md | test:daily-rewards/fr-005-registration |  | no |
| Buy back 31 January on 1 February at 00:00 UTC | boundary | yes | FR-006 | contracts/http-api.md | test:daily-rewards/fr-006 |  | no |
| Buy back day 7 with 335 stitches | boundary | yes | FR-008 | contracts/http-api.md | test:daily-rewards/fr-008-short |  | no |
| Buy back two days at the same time with stitches for only one | concurrency | yes | FR-008 | contracts/http-api.md | test:daily-rewards/fr-008-race |  | no |
| Grant a bundle with only a booster | empty | yes | FR-012 | contracts/reward-functions.md | test:daily-rewards/fr-012-booster-only |  | no |
| Grant the same source key with other content | validation | yes | FR-012 | contracts/reward-functions.md | test:daily-rewards/fr-012-conflict |  | no |
| Grant a bundle for a player who was blocked during a session | authorization | yes | FR-012 | contracts/reward-functions.md | test:daily-rewards/fr-012-blocked |  | no |
| Grant an XP booster at the exact end of the active one | boundary | yes | FR-014 | contracts/reward-functions.md | test:daily-rewards/fr-014-end |  | no |
| Grant two XP boosters at the same time | concurrency | yes | FR-014 | contracts/reward-functions.md | test:daily-rewards/fr-014-parallel |  | no |
| Grant a loyalty booster after the charge and before the settlement | order | yes | FR-015 | contracts/reward-functions.md | test:daily-rewards/fr-015-later |  | no |
| Grant the bundle of a quest after the account was deleted | order | yes | FR-020 | contracts/reward-functions.md | test:daily-rewards/fr-020-late |  | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:daily-rewards/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
