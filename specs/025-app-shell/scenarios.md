# Scenarios: App Shell

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| Texts and controls are readable in the light, the dark and every season theme | success | yes | FR-001 |  | test:app-shell/fr-001 | | no |
| A visitor chooses the dark theme, and the open page changes at once | success | yes | FR-002 |  | test:app-shell/fr-002 | | no |
| The first painted frame has the theme of the device or the chosen one | loading | yes | FR-003 |  | test:app-shell/fr-003 | | no |
| Five entries at the bottom and a menu lead to every part of the platform on a phone | mobile | yes | FR-004 |  | test:app-shell/fr-004 | | no |
| A visitor collapses the sidebar, and it stays collapsed on the next page | success | yes | FR-005 |  | test:app-shell/fr-005 | | no |
| A player sees both balances and the remaining time of a booster | success | yes | FR-006 |  | test:app-shell/fr-006 | | no |
| A guest sees how to sign in and to create an account, and no balance | authorization | yes | FR-006 |  | test:app-shell/fr-006-guest | | no |
| A visitor jumps to the content and reaches every function of the shell with the keyboard alone | keyboard | yes | FR-007 |  | test:app-shell/fr-007 | | no |
| The focus is at the heading after a change of the page, and going back restores the position | keyboard | yes | FR-008 |  | test:app-shell/fr-008 | | no |
| A visitor changes a filter, and focus and position stay | keyboard | yes | FR-008 |  | test:app-shell/fr-008-filter | | no |
| A page is complete at 320 pixels and with text enlarged to 200 percent | mobile | yes | FR-009 |  | test:app-shell/fr-009 | | no |
| Escape closes a dialog without its action, and the focus returns | keyboard | yes | FR-010 |  | test:app-shell/fr-010 | | no |
| A notice is announced, leaves the focus alone and stays until it is closed | success | yes | FR-011 |  | test:app-shell/fr-011 | | no |
| A placeholder of about the later size appears after 200 milliseconds | loading | yes | FR-012 |  | test:app-shell/fr-012 | | no |
| A section answers after 150 milliseconds without a placeholder flashing up | loading | yes | FR-012 |  | test:app-shell/fr-012-fast | | no |
| A section without content says so and names a next step | empty | yes | FR-012 |  | test:app-shell/fr-012-empty | | no |
| One section fails, and its button loads it again while all others work | failure | yes | FR-013 |  | test:app-shell/fr-013 | | no |
| A service is unavailable, and the section says so | failure | yes | FR-013 |  | test:app-shell/fr-013-unavailable | | no |
| The operator closed a part, and its section says so | failure | yes | FR-013 |  | test:app-shell/fr-013-closed | | no |
| The connection is lost, the content stays, and the message disappears afterwards | failure | yes | FR-014 |  | test:app-shell/fr-014 | | no |
| The mascot has the mood of the state and is hidden from assistive technology | success | yes | FR-015 |  | test:app-shell/fr-015 | | no |
| Movements are short, change no layout, and layers of a parallax move by at most 12 pixels | success | yes | FR-016 |  | test:app-shell/fr-016 | | no |
| A visitor reduces motion, and everything stands still at once | success | yes | FR-017 |  | test:app-shell/fr-017 | | no |
| The end of a season is shown in local time and in UTC | success | yes | FR-018 |  | test:app-shell/fr-018 | | no |
| Every visible text comes from the catalog, with its plural form | success | yes | FR-019 |  | test:app-shell/fr-019 | | no |
| A text without a translation appears in English | failure | yes | FR-019 |  | test:app-shell/fr-019-fallback | | no |
| A text that is written directly into a page fails the check | validation | yes | FR-019 |  | test:app-shell/fr-019-literal | | no |
| Preferences survive a reload, signing in and signing out | success | yes | FR-020 |  | test:app-shell/fr-020 | | no |
| The notice of the operator is above the content of every page | success | yes | FR-021 |  | test:app-shell/fr-021 | | no |
| The settings of the operator cannot be read, and the page works without notice and address | failure | yes | FR-021 |  | test:app-shell/fr-021-missing | | no |
| The shell has no violation of WCAG that an automated check finds | success | yes | SC-001 |  | test:app-shell/sc-001 | | no |
| Every destination is at most two activations away | success | yes | SC-002 |  | test:app-shell/sc-002 | | no |
| The pages show only marked texts in the test language | success | yes | SC-003 |  | test:app-shell/sc-003 | | no |
| A cache answers a guest with the dark theme with a page kept from a guest with the light theme | concurrency | yes | FR-003 |  | test:app-shell/fr-003-shared | | no |
| The window goes from 1100 to 900 pixels while a field contains text | sequence | yes | FR-005 |  | test:app-shell/fr-005-resize | | no |
| A player opens a page while the wallet does not answer | failure | yes | FR-006 |  | test:app-shell/fr-006-unavailable | | no |
| A player with 1234567 beads opens a page on a phone | rounding | yes | FR-006 |  | test:app-shell/fr-006-short | | no |
| The clock of the device is 1 hour ahead and a booster ends in 2 hours | time | yes | FR-006 |  | test:app-shell/fr-006-clock | | no |
| A booster ends while the page stays open | time | yes | FR-006 |  | test:app-shell/fr-006-ended | | no |
| The element that opened a dialog is gone when the dialog closes | sequence | yes | FR-010 |  | test:app-shell/fr-010-gone | | no |
| Five notices arrive at once | boundary | yes | FR-011 |  | test:app-shell/fr-011-waiting | | no |
| A section gets no answer for 10 seconds | boundary | yes | FR-012 |  | test:app-shell/fr-012-limit | | no |
| The backend answers with the unknown code yarn_tangled | validation | yes | FR-013 |  | test:app-shell/fr-013-unknown | | no |
| The connection is lost after an action was sent and returns 5 seconds later | retry | yes | FR-014 |  | test:app-shell/fr-014-action | | no |
| The picture of the mascot cannot be loaded | failure | yes | FR-015 |  | test:app-shell/fr-015-missing | | no |
| The address starts with the language xx that is not offered | validation | yes | FR-019 |  | test:app-shell/fr-019-unknown | | no |
| The stored preferences have the theme purple and sound off | validation | yes | FR-020 |  | test:app-shell/fr-020-invalid | | no |
| The browser refuses to store preferences | failure | yes | FR-020 |  | test:app-shell/fr-020-refused | | no |
| Cards, header and dividers have their knitted decoration in both themes, hidden from assistive technology | success | yes | FR-022 |  | test:app-shell/fr-022 | | no |
| The device forces its own colors | accessibility | yes | FR-022 |  | test:app-shell/fr-022-forced | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:app-shell/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
