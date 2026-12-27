# Scenarios: Content Management and Administration

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reason | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|--------|----------|
| The operator creates the first administrator once, and nobody can register | success | yes | FR-001 |  | test:content-management/fr-001 |  |  | no |
| An administrator signs in and is signed out after 8 hours | success | yes | FR-002 |  | test:content-management/fr-002 |  |  | no |
| An administrator is invited, sets a password with a link and cannot use it twice | success | yes | FR-003 |  | test:content-management/fr-003 |  |  | no |
| An action without its permission is refused in the interface and as a direct request | authorization | yes | FR-004 |  | test:content-management/fr-004 |  |  | no |
| A changed role is in force at the next action, and nobody can give more than they have | authorization | yes | FR-005 |  | test:content-management/fr-005 |  |  | no |
| The last active owner cannot be deactivated or lose the role | validation | yes | FR-006 |  | test:content-management/fr-006 |  |  | no |
| A saved draft gets the next version and players see no difference | success | yes | FR-007 |  | test:content-management/fr-007 |  |  | no |
| A save on top of an older version is refused | validation | yes | FR-008 |  | test:content-management/fr-008 |  |  | no |
| A published version is accepted, a wrong one is refused with all reasons | success | yes | FR-009 | contracts/publications.md | test:content-management/fr-009 |  |  | no |
| The document shows sending, then accepted or the reasons at their fields | loading | yes | FR-009 | contracts/publications.md | test:content-management/fr-009-shown | desktop | The CMS is made for a desktop | no |
| A lower version and an equal one with other content are refused | validation | yes | FR-010 | contracts/publications.md | test:content-management/fr-010 |  |  | no |
| A scheduled publication and a withdrawal are in force within 60 seconds, a cancelled one never | success | yes | FR-011 |  | test:content-management/fr-011 |  |  | no |
| Every kind can be edited, duplicated, published and taken over | success | yes | FR-012 | contracts/publications.md | test:content-management/fr-012 |  |  | no |
| A document with an amount of the economy is refused | validation | yes | FR-013 | contracts/publications.md | test:content-management/fr-013 |  |  | no |
| A request without a valid proof or through the public address is refused | authorization | yes | FR-014 | contracts/publications.md | test:content-management/fr-014 |  |  | no |
| Block, adjustment and cancelling work once, with a reason | success | yes | FR-015 | contracts/admin-api.md | test:content-management/fr-015 |  |  | no |
| A command names its target and effect and is confirmed without a mouse | keyboard | yes | FR-015 | contracts/admin-api.md | test:content-management/fr-015-confirm | desktop | The CMS is made for a desktop | no |
| A player is found by each exact value, without the email address if the right is missing | success | yes | FR-016 | contracts/admin-api.md | test:content-management/fr-016 |  |  | no |
| Transactions and sessions appear 50 at a time, and a player without any gets an empty list | empty | yes | FR-017 | contracts/admin-api.md | test:content-management/fr-017 |  |  | no |
| Each part that is off refuses new actions within 5 seconds | success | yes | FR-018 | contracts/admin-api.md | test:content-management/fr-018 |  |  | no |
| A picture is stored, and a document needs its text alternative | success | yes | FR-019 |  | test:content-management/fr-019 |  |  | no |
| Each kind of action is in the audit and can be filtered | success | yes | FR-020 | contracts/admin-api.md | test:content-management/fr-020 |  |  | no |
| A wide picture is stored with a lighter version, and both are deleted together | success | yes | FR-022 |  | test:content-management/fr-022 |  |  | no |
| A phone loads the smaller version and a desktop the picture itself | mobile | yes | FR-023 |  | test:content-management/fr-023 |  |  | no |
| 95 of 100 publications show their result within 5 seconds | performance | yes | SC-001 | contracts/publications.md | test:content-management/sc-001 |  |  | no |
| The arcade works while the CMS is stopped | failure | yes | SC-002 |  | test:content-management/sc-002 |  |  | no |
| Each start role can do exactly what the table says | authorization | yes | SC-003 |  | test:content-management/sc-003 |  |  | no |
| A signed-in player opens the CMS with the cookie of the platform | authorization | yes | FR-001 |  | test:content-management/fr-001-player |  |  | no |
| The password is wrong 5 times in a row and right the sixth time | boundary | yes | FR-002 |  | test:content-management/fr-002-lock |  |  | no |
| An administrator is deactivated and sends a request with the old sign-in | authorization | yes | FR-003 |  | test:content-management/fr-003-deactivated |  |  | no |
| Two owners deactivate each other at the same time | concurrency | yes | FR-006 |  | test:content-management/fr-006-concurrent |  |  | no |
| Two administrators save on top of version 3 | concurrency | yes | FR-008 |  | test:content-management/fr-008-input | desktop | The CMS is made for a desktop | no |
| The answer to version 4 is lost and version 4 is sent again | retry | yes | FR-010 | contracts/publications.md | test:content-management/fr-010-repeated |  |  | no |
| Version 5 is accepted before the scheduled version 4 is due | order | yes | FR-011 |  | test:content-management/fr-011-outdated |  |  | no |
| A publication is scheduled for 18:00 and the CMS is off until 18:10 | failure | yes | FR-011 |  | test:content-management/fr-011-late |  |  | no |
| The administrator of a schedule is deactivated before it is due | authorization | yes | FR-011 |  | test:content-management/fr-011-rights |  |  | no |
| The proof for an adjustment of 500 beads is sent with an amount of 5000 | security | yes | FR-014 | contracts/publications.md | test:content-management/fr-014-changed |  |  | no |
| The same adjustment arrives twice at the same time | concurrency | yes | FR-015 | contracts/admin-api.md | test:content-management/fr-015-twice |  |  | no |
| Paid sessions are switched off while one is running | order | yes | FR-018 | contracts/admin-api.md | test:content-management/fr-018-running |  |  | no |
| A text file is uploaded as banner.png | validation | yes | FR-019 |  | test:content-management/fr-019-content |  |  | no |
| The picture of a banner in force is deleted | validation | yes | FR-019 |  | test:content-management/fr-019-used |  |  | no |
| The transaction of an adjustment fails after the ledger was written | failure | yes | FR-020 | contracts/admin-api.md | test:content-management/fr-020-together |  |  | no |
| An account with a block and an adjustment is deleted | success | yes | FR-021 | contracts/admin-api.md | test:content-management/fr-021 |  |  | no |
| The deletion of an account fails after the reasons were erased | failure | yes | FR-021 |  | test:content-management/fr-021-failed |  |  | no |
| The answer to version 4 is lost and version 5 is published and refused | retry | yes | FR-009 | contracts/publications.md | test:content-management/fr-009-lost |  |  | no |
| A scheduled publication was accepted and every answer is lost for 24 hours | failure | yes | FR-011 | contracts/publications.md | test:content-management/fr-011-unknown |  |  | no |
| A shipped item is taken over and published with a new name only | success | yes | FR-012 | contracts/publications.md | test:content-management/fr-012-shipped |  |  | no |
| The cancelling of a tournament is not possible for the moment and is repeated with the same key | retry | yes | FR-015 | contracts/admin-api.md | test:content-management/fr-015-unavailable |  |  | no |
| An exchange lies at the border of a page with 50 transactions | boundary | yes | FR-017 | contracts/admin-api.md | test:content-management/fr-017-border |  |  | no |
| The picture of a withdrawn item is deleted | validation | yes | FR-019 |  | test:content-management/fr-019-withdrawn |  |  | no |
| A picture is 639 pixels wide | boundary | yes | FR-022 |  | test:content-management/fr-022-narrow |  |  | no |
| A picture is cut off behind its header | validation | yes | FR-022 |  | test:content-management/fr-022-damaged |  |  | no |
| A phone shows a picture without a smaller version | success | yes | FR-023 |  | test:content-management/fr-023-without |  |  | no |
| Version 3 arrives after version 4 was accepted and is refused | order | yes | FR-020 | contracts/publications.md | test:content-management/fr-020-outdated |  |  | no |
| The CMS on a small screen | mobile | no |  |  |  |  | Administrators work on a desktop | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:content-management/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
