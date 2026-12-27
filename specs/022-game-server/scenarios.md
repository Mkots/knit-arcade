# Scenarios: Game Server

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A game is added to the server without access to a store or a player | success | yes | FR-001 |  | test:game-server/fr-001 | | no |
| A changed client claims a score, and the score stays | authorization | yes | FR-002 | contracts/play-protocol.md | test:game-server/fr-002 | | no |
| The same seed and commands give the same result | success | yes | FR-003 | contracts/game-module.md | test:game-server/fr-003 | | no |
| A module that breaks a rule of the contract fails the shared tests with the name of the rule | validation | yes | FR-003 | contracts/game-module.md | test:game-server/fr-003-broken | | no |
| A connection from a foreign origin, with an old client or without a first message is refused with its reason | validation | yes | FR-004 | contracts/play-protocol.md | test:game-server/fr-004 | | no |
| A player starts a paid session with a valid ticket and gets the first state | success | yes | FR-005 | contracts/play-protocol.md | test:game-server/fr-005 | | no |
| A used, changed or expired ticket starts no game | authorization | yes | FR-005 | contracts/play-protocol.md | test:game-server/fr-005-ticket | | no |
| A guest plays a demo to its end while the Platform API is down | success | yes | FR-006 | contracts/play-protocol.md | test:game-server/fr-006 | | no |
| A repeated command has no second effect | retry | yes | FR-007 | contracts/play-protocol.md | test:game-server/fr-007 | | no |
| The 31st command within one second is refused, and the 32nd a second later is applied | boundary | yes | FR-008 | contracts/play-protocol.md | test:game-server/fr-008 | | no |
| The 31st demo and the sixth from one address are refused, and a paid session still starts | boundary | yes | FR-009 | contracts/play-protocol.md | test:game-server/fr-009 | | no |
| Game time stands still during a pause and an offer | success | yes | FR-010 | contracts/game-module.md | test:game-server/fr-010 | | no |
| A connection is lost for 40 seconds and later for 25 seconds, and the session ends as abandoned | boundary | yes | FR-011 | contracts/play-protocol.md | test:game-server/fr-011 | | no |
| A player returns after a lost connection and has the same state | success | yes | FR-012 | contracts/play-protocol.md | test:game-server/fr-012 | | no |
| A session is opened in a second tab, and the first one is told | concurrency | yes | FR-012 | contracts/play-protocol.md | test:game-server/fr-012-replaced | | no |
| A defeated player continues once, and the result names one applied continue | success | yes | FR-013 | contracts/play-protocol.md | test:game-server/fr-013 | | no |
| The time limit and the last command arrive together, and there is one result | concurrency | yes | FR-014 | contracts/play-protocol.md | test:game-server/fr-014 | | no |
| The result of a paid session is reported with all its fields | success | yes | FR-015 |  | test:game-server/fr-015 | | no |
| The lease is renewed until the result is accepted | success | yes | FR-016 |  | test:game-server/fr-016 | | no |
| A module stops, and only its sessions are reported as failed | failure | yes | FR-017 | contracts/game-module.md | test:game-server/fr-017 | | no |
| The server is asked to stop and reports every open paid session | success | yes | FR-018 | contracts/play-protocol.md | test:game-server/fr-018 | | no |
| A developer starts one game alone and plays it in the browser without a network | success | yes | FR-019 | contracts/play-protocol.md | test:game-server/fr-019 | | no |
| The server is ready while the Platform API is down, and logs its numbers without a ticket | success | yes | FR-020 |  | test:game-server/fr-020 | | no |
| 1000 generated sequences of messages give the result of the accepted commands | validation | yes | SC-001 | contracts/play-protocol.md | test:game-server/sc-001 | | no |
| One game fails in three ways, and the other one never waits longer than 1 second | failure | yes | SC-002 | contracts/game-module.md | test:game-server/sc-002 | | no |
| A player returns within 1 second while 150 sessions run | success | yes | SC-003 | contracts/play-protocol.md | test:game-server/sc-003 | | no |
| 120 paid sessions are reported during a shutdown of at most 10 seconds | boundary | yes | SC-004 |  | test:game-server/sc-004 | | no |
| The same ticket arrives twice at the same time | concurrency | yes | FR-005 | contracts/play-protocol.md | test:game-server/fr-005-twice | | no |
| The Platform API does not confirm a start for 10 seconds | failure | yes | FR-005 | contracts/play-protocol.md | test:game-server/fr-005-unconfirmed | | no |
| The Platform API confirms a start after 11 seconds | failure | yes | FR-005 | contracts/play-protocol.md | test:game-server/fr-005-late | | no |
| Command 3 arrives after command 1 | order | yes | FR-007 | contracts/play-protocol.md | test:game-server/fr-007-gap | | no |
| A client reads nothing while 200 states are made | failure | yes | FR-008 | contracts/play-protocol.md | test:game-server/fr-008-slow | | no |
| The worker is 8 steps late | boundary | yes | FR-010 | contracts/game-module.md | test:game-server/fr-010-late | | no |
| A session is resumed after the server restarted | recovery | yes | FR-012 | contracts/play-protocol.md | test:game-server/fr-012-restart | | no |
| A ticket for a continue arrives after the offer ended | order | yes | FR-013 | contracts/play-protocol.md | test:game-server/fr-013-late | | no |
| The connection is lost while a continue is offered | failure | yes | FR-013 | contracts/play-protocol.md | test:game-server/fr-013-lost | | no |
| The Platform API is down for 2 minutes when a game ends | recovery | yes | FR-015 |  | test:game-server/fr-015-outage | | no |
| The Platform API refuses a result as implausible | validation | yes | FR-015 |  | test:game-server/fr-015-refused | | no |
| The Platform API closes a session that is still running | failure | yes | FR-016 | contracts/play-protocol.md | test:game-server/fr-016-closed | | no |
| A module runs in an endless loop | failure | yes | FR-017 | contracts/game-module.md | test:game-server/fr-017-hang | | no |
| A module allocates memory without an end | failure | yes | FR-017 | contracts/game-module.md | test:game-server/fr-017-memory | | no |
| A module returns a performance of 1001 | validation | yes | FR-017 | contracts/game-module.md | test:game-server/fr-017-result | | no |
| The Platform API does not answer during a shutdown | failure | yes | FR-018 | contracts/play-protocol.md | test:game-server/fr-018-silent | | no |
| The server has no session, which needs no display | empty | no | FR-020 | | | | no |
| The waiting time before the first state is shown by the page of game-integration | loading | no | FR-005 | | | | no |
| Keyboard: the only page of this feature is the tool for developers with native controls | keyboard | no | FR-019 | | | | no |
| Mobile: phones use the pages of the platform and of the games | mobile | no | FR-019 | | | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:game-server/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
