# Scenarios: Player Identity

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A guest registers with address and password and is a player with a nickname | success | yes | FR-001 | contracts/http-api.md | test:player-identity/fr-001 |  | no |
| The registration is switched off | failure | yes | FR-001 | contracts/http-api.md | test:player-identity/fr-001-closed |  | no |
| The button is busy while a registration runs, and a second press sends nothing | loading | yes | FR-001 |  | test:player-identity/fr-001-pending |  | no |
| Account, nickname, wallet and starting balance exist together | success | yes | FR-002 |  | test:player-identity/fr-002 |  | no |
| The form says that an address is taken or not valid, and keeps it | validation | yes | FR-003 | contracts/http-api.md | test:player-identity/fr-003-form |  | no |
| A password is refused for each broken rule, and never stored or logged in readable form | security | yes | FR-004 |  | test:player-identity/fr-004 |  | no |
| The form names the broken rule of a password at its field | validation | yes | FR-004 | contracts/http-api.md | test:player-identity/fr-004-form |  | no |
| A nickname has two words and four digits, and at most 24 characters | success | yes | FR-005 |  | test:player-identity/fr-005 |  | no |
| A wrong password and an unknown address get the same answer | authorization | yes | FR-006 | contracts/http-api.md | test:player-identity/fr-006 |  | no |
| A guest who opens the account page signs in and returns to it | authorization | yes | FR-006 |  | test:player-identity/fr-006-required |  | no |
| Scripts and games do not see the sign-in session | security | yes | FR-007 | contracts/gateway.md | test:player-identity/fr-007 |  | no |
| The database holds nothing that signs in | security | yes | FR-007 |  | test:player-identity/fr-007-store |  | no |
| Requests reach the platform with the identity of the player, and internal interfaces do not answer | success | yes | FR-008 | contracts/gateway.md | test:player-identity/fr-008 |  | no |
| A request to the Platform API without the gateway finds nothing | security | yes | FR-008 | contracts/gateway.md | test:player-identity/fr-008-gateway |  | no |
| A sign-out ends this session, or all of them, and can be repeated | success | yes | FR-009 | contracts/http-api.md | test:player-identity/fr-009 |  | no |
| A reset with a link ends all sessions, and a request for an unknown address looks the same | success | yes | FR-010 | contracts/http-api.md | test:player-identity/fr-010 |  | no |
| The page for a used or expired link offers a new one | failure | yes | FR-010 | contracts/http-api.md | test:player-identity/fr-010-page |  | no |
| A change of the password signs out all other browsers | success | yes | FR-011 | contracts/http-api.md | test:player-identity/fr-011 |  | no |
| The address is confirmed on another device without a sign-in, and a repeated link says so | success | yes | FR-012 | contracts/http-api.md | test:player-identity/fr-012 |  | no |
| Two simultaneous confirmations grant one bonus | concurrency | yes | FR-013 |  | test:player-identity/fr-013 |  | no |
| A new address takes effect after its confirmation, and the old one gets a notice | success | yes | FR-014 | contracts/http-api.md | test:player-identity/fr-014 |  | no |
| A registration answers while the mail server is down, and the email follows | failure | yes | FR-015 |  | test:player-identity/fr-015 |  | no |
| The export has the data of all modules and no secret | success | yes | FR-016 | contracts/http-api.md | test:player-identity/fr-016 |  | no |
| One module cannot deliver its data for an export | failure | yes | FR-016 | contracts/http-api.md | test:player-identity/fr-016-incomplete |  | no |
| A deletion with the password takes effect at once in all browsers | success | yes | FR-017 | contracts/http-api.md | test:player-identity/fr-017 |  | no |
| The page of the deletion says what is lost, asks for the password, and can be cancelled | validation | yes | FR-017 |  | test:player-identity/fr-017-page |  | no |
| After a deletion only records of value remain, and the address is free | success | yes | FR-018 |  | test:player-identity/fr-018 |  | no |
| A block ends all sessions, refuses the right password, and hides the player | authorization | yes | FR-019 | contracts/http-api.md | test:player-identity/fr-019 |  | no |
| Each limit refuses the next attempt and names the time to wait | security | yes | FR-020 | contracts/http-api.md | test:player-identity/fr-020 |  | no |
| A session that was ended on another device clears the open page with its next request | authorization | yes | FR-021 |  | test:player-identity/fr-021-elsewhere |  | no |
| A guest registers with the keyboard alone | keyboard | yes | SC-001 | | test:player-identity/sc-001 |  | no |
| A guest registers on a page 320 pixels wide | mobile | yes | SC-001 | | test:player-identity/sc-001 | phone | no |
| No address and no nickname is left after a deletion | success | yes | SC-002 | | test:player-identity/sc-002 |  | no |
| Twenty guests register the same address at the same time | concurrency | yes | SC-003 | | test:player-identity/sc-003 |  | no |
| Players stay signed in and sign in without the ephemeral store | failure | yes | SC-004 | | test:player-identity/sc-004 |  | no |
| The answer of a registration is lost and the browser repeats it with the same key and inputs | retry | yes | FR-002 | contracts/http-api.md | test:player-identity/fr-002-replay | | no |
| The starting balance cannot be written during a registration | failure | yes | FR-002 |  | test:player-identity/fr-002-rollback | | no |
| An address with 254 characters, then one with 255 | boundary | yes | FR-003 | contracts/http-api.md | test:player-identity/fr-003 | | no |
| All 10 generated nicknames are taken | failure | yes | FR-005 | contracts/http-api.md | test:player-identity/fr-005-exhausted | | no |
| A session is used on days 29, 58 and 87, and again on day 90 | boundary | yes | FR-006 |  | test:player-identity/fr-006-lifetime | | no |
| The page to return to after a sign-in is //evil.example/play | security | yes | FR-006 |  | test:player-identity/fr-006-return | | no |
| A sign-out carries the origin http://knit-arcade.win instead of https | security | yes | FR-008 | contracts/gateway.md | test:player-identity/fr-008-origin | | no |
| One reset link is used by two requests at the same instant | concurrency | yes | FR-010 | contracts/http-api.md | test:player-identity/fr-010-race | | no |
| A mail scanner opens a confirmation link and never presses the button | sequence | yes | FR-012 | contracts/http-api.md | test:player-identity/fr-012-page | | no |
| An address is confirmed, changed to a second one, and that one is confirmed too | sequence | yes | FR-013 |  | test:player-identity/fr-013-change | | no |
| Two accounts request new@example.com and both confirm it | concurrency | yes | FR-014 | contracts/http-api.md | test:player-identity/fr-014-taken | | no |
| The mail server is down for 61 minutes after a reset was requested | failure | yes | FR-015 |  | test:player-identity/fr-015-outage | | no |
| A paid session starts while the account is being deleted | concurrency | yes | FR-017 | contracts/http-api.md | test:player-identity/fr-017-race | | no |
| A block until 12:00 and sign-ins one millisecond before and exactly at 12:00 | boundary | yes | FR-019 | contracts/http-api.md | test:player-identity/fr-019-end | | no |
| The store of the counters stops between two wrong passwords | failure | yes | FR-020 |  | test:player-identity/fr-020-store | | no |
| The answer to a request with the old session arrives after a new sign-in | concurrency | yes | FR-007 | contracts/gateway.md | test:player-identity/fr-007-late | | no |
| A block whose end is the present instant | boundary | yes | FR-019 |  | test:player-identity/fr-019-past | | no |
| The tenth registration of a network address is repeated because its answer was lost | retry | yes | FR-020 | contracts/http-api.md | test:player-identity/fr-020-repeat | | no |
| A player signs out in one tab while another tab shows the wallet | privacy | yes | FR-021 |  | test:player-identity/fr-021 | | no |
| There is no data yet. An account always has an address and a nickname, so its page is never empty | empty | no | | | | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:player-identity/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
