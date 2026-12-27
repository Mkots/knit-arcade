# Scenarios: Game Sessions

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A player starts a game with a stake of 50 and the balance falls by 50 | success | yes | FR-001 | contracts/http-api.md | test:game-sessions/fr-001 |  | no |
| The browser repeats a start three times and one session exists | retry | yes | FR-002 | contracts/http-api.md | test:game-sessions/fr-002 |  | no |
| A guest asks for a paid session and is asked to sign in | authorization | yes | FR-004 | contracts/http-api.md | test:game-sessions/fr-004 |  | no |
| An administrator has switched new paid sessions off | failure | yes | FR-004 | contracts/http-api.md | test:game-sessions/fr-004-switch |  | no |
| The eleventh start within 60 seconds is refused | boundary | yes | FR-005 | contracts/http-api.md | test:game-sessions/fr-005 |  | no |
| A guest plays a demo session to its end and no record exists | success | yes | FR-006 |  | test:game-sessions/fr-006 |  | no |
| A player opens the open session in a second browser and goes on | success | yes | FR-007 | contracts/tickets.md | test:game-sessions/fr-007 |  | no |
| A second instance of the Game Server reports the start of a running session | concurrency | yes | FR-008 | contracts/session-reports.md | test:game-sessions/fr-008 |  | no |
| A player cancels before the start and gets the stake back | success | yes | FR-009 | contracts/http-api.md | test:game-sessions/fr-009 |  | no |
| A player buys a continue and the same session goes on | success | yes | FR-010 | contracts/http-api.md | test:game-sessions/fr-010 |  | no |
| A player buys an extra attempt in the same tournament | success | yes | FR-012 | contracts/http-api.md | test:game-sessions/fr-012 |  | no |
| A result with a performance of 1001 is refused | validation | yes | FR-013 | contracts/session-reports.md | test:game-sessions/fr-013 |  | no |
| A performance of 720 with a stake of 50 pays 54 beads | success | yes | FR-014 |  | test:game-sessions/fr-014 |  | no |
| A settled session has its payout, stitches, XP and tournament score | success | yes | FR-015 | contracts/session-reports.md | test:game-sessions/fr-015 |  | no |
| The connection stays lost and the session is settled with its score | failure | yes | FR-016 | contracts/session-reports.md | test:game-sessions/fr-016 |  | no |
| The Game Server gives no sign of life for 60 seconds and everything is returned | failure | yes | FR-017 | contracts/session-reports.md | test:game-sessions/fr-017 |  | no |
| No game starts within 120 seconds after the charge | failure | yes | FR-017 | contracts/session-reports.md | test:game-sessions/fr-017-start |  | no |
| A settlement is delivered to each consumer once | success | yes | FR-019 | contracts/domain-events.md | test:game-sessions/fr-019 |  | no |
| A player reads the results of 45 past sessions in three pages | success | yes | FR-020 | contracts/http-api.md | test:game-sessions/fr-020 |  | no |
| A player without a past session is led to the games | empty | yes | FR-020 | contracts/http-api.md | test:game-sessions/fr-020-empty |  | no |
| The result waits for the settlement and shows the numbers of the game meanwhile | loading | yes | FR-020 | contracts/http-api.md | test:game-sessions/fr-020-loading |  | no |
| The export contains all paid sessions of the player | success | yes | FR-021 |  | test:game-sessions/fr-021 |  | no |
| A player opens a past session with the keyboard only | keyboard | yes | FR-020 |  | test:game-sessions/fr-020-keyboard |  | no |
| The past sessions fit on a phone with a width of 320 pixels | mobile | yes | FR-020 |  | test:game-sessions/fr-020-phone | phone | no |
| Start with a stake of 30 | validation | yes | FR-001 | contracts/http-api.md | test:game-sessions/fr-001-refused |  | no |
| Start with a stake of 50 and a balance of 40 | boundary | yes | FR-001 | contracts/http-api.md | test:game-sessions/fr-001-balance |  | no |
| The same key with a stake of 10 and then of 20 | retry | yes | FR-002 | contracts/http-api.md | test:game-sessions/fr-002-conflict |  | no |
| Two tabs start at the same instant with different keys | concurrency | yes | FR-003 | contracts/http-api.md | test:game-sessions/fr-003 |  | no |
| The tournament ends between the choice of the stake and the start | failure | yes | FR-004 | contracts/http-api.md | test:game-sessions/fr-004-tournament |  | no |
| A player starts for a tournament that is being finalized while others start | concurrency | yes | FR-004 | contracts/http-api.md | test:game-sessions/fr-004-finalizing |  | no |
| Two players start while 119 sessions are open | concurrency | yes | FR-005 | contracts/http-api.md | test:game-sessions/fr-005-capacity |  | no |
| A ticket is used 60 seconds after it was issued | boundary | yes | FR-007 | contracts/tickets.md | test:game-sessions/fr-007-expired |  | no |
| The player cancels at the instant when the game starts | concurrency | yes | FR-009 | contracts/session-reports.md | test:game-sessions/fr-009-race |  | no |
| A continue costs 10 beads and the balance is 9 | boundary | yes | FR-010 | contracts/http-api.md | test:game-sessions/fr-010-balance |  | no |
| A defeat with an offer is reported 781 seconds after the charge | boundary | yes | FR-010 | contracts/session-reports.md | test:game-sessions/fr-010-late |  | no |
| A renewal arrives between the purchase of a continue and its ticket | concurrency | yes | FR-010 | contracts/session-reports.md | test:game-sessions/fr-010-renewal |  | no |
| A continue is bought and the offer has ended on the Game Server | concurrency | yes | FR-011 | contracts/session-reports.md | test:game-sessions/fr-011 |  | no |
| A game without a shortest duration is completed after 1 second | boundary | yes | FR-013 | contracts/session-reports.md | test:game-sessions/fr-013-short |  | no |
| The account is blocked while its session is active | authorization | yes | FR-015 | contracts/session-reports.md | test:game-sessions/fr-015-blocked |  | no |
| Granting the XP fails during the settlement | failure | yes | FR-015 | contracts/session-reports.md | test:game-sessions/fr-015-rollback |  | no |
| The player leaves while a continue is offered | failure | yes | FR-016 | contracts/session-reports.md | test:game-sessions/fr-016-offer |  | no |
| The platform is down for 5 minutes while a game ends | recovery | yes | FR-017 | contracts/session-reports.md | test:game-sessions/fr-017-outage |  | no |
| The start is accepted and no page waits for it | failure | yes | FR-017 | contracts/session-reports.md | test:game-sessions/fr-017-unused |  | no |
| The result arrives after the refund | failure | yes | FR-018 | contracts/session-reports.md | test:game-sessions/fr-018-late |  | no |
| Result and refund arrive at the same instant | concurrency | yes | FR-018 | contracts/session-reports.md | test:game-sessions/fr-018 |  | no |
| A session is charged at 23:59:59.999 on 31 January and settled on 1 February | boundary | yes | FR-019 | contracts/domain-events.md | test:game-sessions/fr-019-boundary |  | no |
| One of two consumers fails ten times | failure | yes | FR-019 | contracts/domain-events.md | test:game-sessions/fr-019-consumer |  | no |
| An event ends the process each time a consumer handles it | recovery | yes | FR-019 | contracts/domain-events.md | test:game-sessions/fr-019-crash |  | no |
| A session is settled before the last season was closed | boundary | yes | FR-020 | contracts/http-api.md | test:game-sessions/fr-020-provisional |  | no |
| The player deletes the account while a session is open | validation | yes | FR-021 |  | test:game-sessions/fr-021-open |  | no |
| The Game Server is killed with 20 running sessions | recovery | yes | SC-001 | contracts/session-reports.md | test:game-sessions/sc-001 |  | no |
| 1000 generated sequences leave no value unexplained | concurrency | yes | SC-002 |  | test:game-sessions/sc-002 |  | no |
| The settled result appears within 3 seconds | success | yes | SC-003 | contracts/http-api.md | test:game-sessions/sc-003 |  | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:game-sessions/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
