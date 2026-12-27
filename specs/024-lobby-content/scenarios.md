# Scenarios: Lobby, Banners, Targeting, Editorial Pages and Search Engines

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A guest sees banners, tournaments, games and promo tiles in this order, without scripts | success | yes | FR-001 | contracts/http-api.md | test:lobby-content/fr-001 |  | no |
| A banner is there for its audience, levels and time only | success | yes | FR-002 | contracts/http-api.md | test:lobby-content/fr-002 |  | no |
| Six banners apply and the first five by priority, range, start and identifier are shown | boundary | yes | FR-003 | contracts/http-api.md | test:lobby-content/fr-003 |  | no |
| Without any published banner, the built-in one leads to the games | empty | yes | FR-004 | contracts/http-api.md | test:lobby-content/fr-004 |  | no |
| A banner with a title of 61 characters is refused with its reason, and one of 60 is accepted | validation | yes | FR-005 | contracts/definitions.md | test:lobby-content/fr-005 |  | no |
| A banner with an address of another site as its target is refused | validation | yes | FR-006 | contracts/definitions.md | test:lobby-content/fr-006 |  | no |
| A visitor moves through the banners with the keyboard and hears the position | keyboard | yes | FR-007 |  | test:lobby-content/fr-007 |  | no |
| Four of five promo tiles are shown, and without any the section is left out | success | yes | FR-008 | contracts/http-api.md | test:lobby-content/fr-008 |  | no |
| Running tournaments come before scheduled ones, at most four | success | yes | FR-009 |  | test:lobby-content/fr-009 |  | no |
| A player sees quests, calendar and refill of today, and a guest sees no daily block | authorization | yes | FR-010 |  | test:lobby-content/fr-010 |  | no |
| Guest pages may be stored and contain no preference, and pages of players may not be stored | authorization | yes | FR-011 |  | test:lobby-content/fr-011 |  | no |
| A withdrawn banner is gone for a player at the next load and for a guest after 90 seconds at most | success | yes | FR-012 |  | test:lobby-content/fr-012 |  | no |
| One failed section offers to try again and recovers alone | failure | yes | FR-013 |  | test:lobby-content/fr-013 |  | no |
| The backend is down: a guest sees the last content with a remark, and a player the built-in banner with a message | failure | yes | FR-014 |  | test:lobby-content/fr-014 |  | no |
| A page is published, replaced and withdrawn, and the footer follows | success | yes | FR-015 | contracts/definitions.md | test:lobby-content/fr-015 |  | no |
| Every allowed element of a page is shown, and any other one is refused | validation | yes | FR-016 | contracts/definitions.md | test:lobby-content/fr-016 |  | no |
| Each route says what the table of the specification says about its listing | success | yes | FR-017 |  | test:lobby-content/fr-017 |  | no |
| The lobby opened with additional parameters has one canonical address without them, a title, a description and data for shared links | success | yes | FR-018 |  | test:lobby-content/fr-018 |  | no |
| The site map has exactly the listed pages, and the rules for programs name it | success | yes | FR-019 |  | test:lobby-content/fr-019 |  | no |
| A draft is only visible through its preview, which says that it is one | authorization | yes | FR-020 | contracts/http-api.md | test:lobby-content/fr-020 |  | no |
| Every page gets notice, contact address and season, and works without them | success | yes | FR-021 | contracts/http-api.md | test:lobby-content/fr-021 |  | no |
| A guest and two players get only their own lobby from one shared store in 300 requests | authorization | yes | SC-001 |  | test:lobby-content/sc-001 |  | no |
| A new banner reaches players at the next load and guests within 90 seconds without a restart | success | yes | SC-002 |  | test:lobby-content/sc-002 |  | no |
| Everything in the lobby is reachable at 320 pixels with the keyboard only | mobile | yes | SC-003 |  | test:lobby-content/sc-003 |  | no |
| A player reaches level 10 while the lobby is open, with a banner for levels 10 to 20 | boundary | yes | FR-002 |  | test:lobby-content/fr-002-level |  | no |
| Two banners with priority 50, one without a range and one for levels 10 to 20 | boundary | yes | FR-003 | contracts/http-api.md | test:lobby-content/fr-003-range |  | no |
| The only banner leads to a game that was hidden an hour ago | failure | yes | FR-004 | contracts/http-api.md | test:lobby-content/fr-004-target |  | no |
| The picture of a banner answers with 404 | failure | yes | FR-005 |  | test:lobby-content/fr-005-picture |  | no |
| The first of six banners leads to a cancelled tournament | boundary | yes | FR-006 | contracts/http-api.md | test:lobby-content/fr-006-replacement |  | no |
| A visitor scrolls past a banner, once without and once with reduced motion | motion | yes | FR-005 |  | test:lobby-content/fr-005-motion |  | no |
| A tournament ended a minute ago and is still being closed | boundary | yes | FR-009 |  | test:lobby-content/fr-009-closing |  | no |
| No tournament is running or scheduled | empty | yes | FR-009 |  | test:lobby-content/fr-009-empty |  | no |
| A guest loads the lobby, signs in and goes back within 60 seconds | order | yes | FR-011 |  | test:lobby-content/fr-011-back |  | no |
| A request has an expired sign-in session | authorization | yes | FR-011 | contracts/http-api.md | test:lobby-content/fr-011-expired |  | no |
| The tournaments answer after 5 seconds | loading | yes | FR-013 |  | test:lobby-content/fr-013-slow |  | no |
| The backend has been down for 59 minutes, and then for 61 | boundary | yes | FR-014 |  | test:lobby-content/fr-014-age |  | no |
| The web application starts while the backend is down | failure | yes | FR-014 |  | test:lobby-content/fr-014-start |  | no |
| Two pages for the address help are published at the same time | concurrency | yes | FR-015 | contracts/definitions.md | test:lobby-content/fr-015-taken |  | no |
| A page has a link that starts with javascript: | validation | yes | FR-016 | contracts/definitions.md | test:lobby-content/fr-016-link |  | no |
| The site map is read while the backend is down and nothing was kept | failure | yes | FR-019 |  | test:lobby-content/fr-019-outage |  | no |
| A preview link is opened after 9 and after 11 minutes | boundary | yes | FR-020 | contracts/http-api.md | test:lobby-content/fr-020-expired |  | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:lobby-content/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
