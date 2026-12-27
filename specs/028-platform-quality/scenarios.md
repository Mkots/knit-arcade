# Scenarios: Platform quality

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| Every layer that a release needs has a passed result for the commit | success | yes | FR-001 |  | test:platform-quality/fr-001 | | no |
| A failed property is repeated with its seed and instant and fails in the same way | success | yes | FR-002 |  | test:platform-quality/fr-002 | | no |
| Two suites run at the same time with the same names of players and do not see each other | concurrency | yes | FR-003 |  | test:platform-quality/fr-003 | | no |
| Every property of value holds for all generated sequences | success | yes | FR-004 |  | test:platform-quality/fr-004 | | no |
| The same purchase arrives 20 times at once and has one effect | concurrency | yes | FR-005 |  | test:platform-quality/fr-005 | | no |
| The players of a small load run play all three games to their end through the interfaces of a browser | success | yes | FR-006 |  | test:platform-quality/fr-006 | | no |
| The report compares every response time with its limit and fails for a slow one | success | yes | FR-007 |  | test:platform-quality/fr-007 | | no |
| A service that restarted or used too much memory makes the load run fail | failure | yes | FR-008 |  | test:platform-quality/fr-008 | | no |
| All players of a burst are charged once and get their first state | concurrency | yes | FR-009 |  | test:platform-quality/fr-009 | | no |
| After the Game Server was killed, all sessions are closed and play goes on | recovery | yes | FR-010 |  | test:platform-quality/fr-010 | | no |
| A load report names commit, seed, environment, limits, measures and verdict | success | yes | FR-011 |  | test:platform-quality/fr-011 | | no |
| A page above one of its budgets fails with page, measure, budget and value | validation | yes | FR-012 |  | test:platform-quality/fr-012 | | no |
| A page with too many scripts fails with page, budget and size | validation | yes | FR-013 |  | test:platform-quality/fr-013 | | no |
| A visit is measured, and its values are counted once | success | yes | FR-014 | contracts/http-api.md | test:platform-quality/fr-014 | | no |
| A stored measurement has nothing about the visitor and is gone after 90 days | privacy | yes | FR-015 | contracts/http-api.md | test:platform-quality/fr-015 | | no |
| The operator gets the 75th percentile and an exact verdict | success | yes | FR-016 |  | test:platform-quality/fr-016 | | no |
| Simulated players follow the shares and habits of their profiles | success | yes | FR-017 |  | test:platform-quality/fr-017 | | no |
| A scripted player has the same values in the simulation and on the platform | success | yes | FR-018 |  | test:platform-quality/fr-018 | | no |
| The report shows every measure with its limit, and a far too high payout fails | success | yes | FR-019 |  | test:platform-quality/fr-019 | | no |
| A number whose change breaks a limit is named, and an exploitation that pays fails | validation | yes | FR-020 |  | test:platform-quality/fr-020 | | no |
| 130 players want a paid session, and those above the limit are refused without a charge | overload | yes | FR-021 |  | test:platform-quality/fr-021 | | no |
| The backend is released and returned while the ephemeral store is down | success | yes | FR-022 | contracts/container-check.md | test:platform-quality/fr-022 | | no |
| After a load run with burst and kill, sessions, ledger and balances agree | recovery | yes | SC-001 |  | test:platform-quality/sc-001 | | no |
| Two simulations with the same seed have equal reports | success | yes | SC-002 |  | test:platform-quality/sc-002 | | no |
| The nightly simulation stopped without a report | failure | yes | FR-001 |  | test:platform-quality/fr-001-missing | | no |
| The Game Server changed after the last full load test | validation | yes | FR-001 |  | test:platform-quality/fr-001-outdated | | no |
| A rule pays twice when a result is repeated | failure | yes | FR-004 |  | test:platform-quality/fr-004-defect | | no |
| A player of the load test has 5 beads left and starts a session | boundary | yes | FR-008 |  | test:platform-quality/fr-008-refusal | | no |
| The Game Server is killed 2 seconds after 10 stakes were charged | recovery | yes | FR-010 |  | test:platform-quality/fr-010-charged | | no |
| The load test gets https://knit-arcade.win as its target | validation | yes | FR-011 |  | test:platform-quality/fr-011-production | | no |
| The load generator sends 97 percent of its commands in time | validation | yes | FR-011 |  | test:platform-quality/fr-011-slow | | no |
| One of five runs of the lobby takes 6 seconds | boundary | yes | FR-012 |  | test:platform-quality/fr-012-median | | no |
| A new page has no type | validation | yes | FR-012 |  | test:platform-quality/fr-012-unassigned | | no |
| A visitor leaves before any interaction | empty | yes | FR-014 | contracts/http-api.md | test:platform-quality/fr-014-partial | | no |
| A sender sends 61 messages in a minute | boundary | yes | FR-014 | contracts/http-api.md | test:platform-quality/fr-014-rate | | no |
| The collection answers with an error | failure | yes | FR-014 | contracts/http-api.md | test:platform-quality/fr-014-failure | | no |
| A type of page has 199 values in 28 days | empty | yes | FR-016 |  | test:platform-quality/fr-016-few | | no |
| A player with 9 beads and a used refill wants to play | boundary | yes | FR-017 |  | test:platform-quality/fr-017-broke | | no |
| A 31st demo asks for a place while 120 paid sessions run | boundary | yes | FR-021 |  | test:platform-quality/fr-021-demo | | no |
| The database is down during a release of the backend | failure | yes | FR-022 | contracts/container-check.md | test:platform-quality/fr-022-database | | no |
| Nine of ten seeds meet a limit | boundary | yes | FR-019 |  | test:platform-quality/fr-019-seed | | no |
| Waiting for data, because this feature shows nothing to a visitor | loading | no |  |  |  | | no |
| Rights of a visitor, because a visit is measured without signing in and all other parts are commands for developers and operators | authorization | no |  |  |  | | no |
| Use without a mouse, because this feature has no interface | keyboard | no |  |  |  | | no |
| Use on a small screen, because this feature has no interface. Phones are measured by the budgets | mobile | no |  |  |  | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:platform-quality/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
