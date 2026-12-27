# Scenarios: Loyalty

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

Every outcome that matters, and the test that shows it. No test exists yet. Nobody reviewed the lines.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|---|---|---|---|---|---|---|---|
| Spend of 75 with multiplier 1100 and booster 1500 grants 123 stitches | success | yes | FR-001 |  | test:loyalty/fr-001 |  | no |
| Settlement and stitches appear together | success | yes | FR-002 |  | test:loyalty/fr-002 |  | no |
| Settlement fails after the stitches were posted | failure | yes | FR-002 |  | test:loyalty/fr-002 |  | no |
| Refunded session, demo session and cancelled tournament grant nothing | boundary | yes | FR-003 |  | test:loyalty/fr-003 |  | no |
| Unused continue of 25 with a stake of 50 | boundary | yes | FR-003 |  | test:loyalty/fr-003-continue |  | no |
| Session charged at 23:59:59 on 31 January and settled at 00:10 on 1 February | boundary | yes | FR-004 |  | test:loyalty/fr-004 |  | no |
| Loyalty booster ends at the instant of the charge | boundary | yes | FR-004 |  | test:loyalty/fr-004-end |  | no |
| First settled session of a day grants 50 stitches, the second one nothing | success | yes | FR-005 |  | test:loyalty/fr-005 |  | no |
| First session of a day is refunded and the second one is settled | sequence | yes | FR-005 |  | test:loyalty/fr-005-refund |  | no |
| Entry of 100 with multiplier 1200 grants 120 stitches after the finalization | success | yes | FR-006 |  | test:loyalty/fr-006 |  | no |
| Entry of 100 by a participant without an attempt | boundary | yes | FR-006 |  | test:loyalty/fr-006-idle |  | no |
| Account deleted between its entry and the finalization | sequence | yes | FR-006 |  | test:loyalty/fr-006-deleted |  | no |
| Repeated settlement returns the first grants | retry | yes | FR-007 |  | test:loyalty/fr-007 |  | no |
| Report of a finalized tournament delivered twice at the same time | retry | yes | FR-007 |  | test:loyalty/fr-007-event |  | no |
| Grant at the start of a season is paid at once and marked as provisional | success | yes | FR-008 |  | test:loyalty/fr-008 |  | no |
| Grant of 112 gets a correction of 11 after the finalization | success | yes | FR-009 |  | test:loyalty/fr-009 |  | no |
| Session settled at the moment of the finalization of the season | concurrency | yes | FR-009 |  | test:loyalty/fr-009-race |  | no |
| Correction stops after the first of three players | failure | yes | FR-009 |  | test:loyalty/fr-009-interrupted |  | no |
| Final multiplier of 1000 for a provisional grant | boundary | yes | FR-009 |  | test:loyalty/fr-009-zero |  | no |
| Booster and multiplier do not change active days, entries, quests, prices or exchanges | boundary | yes | FR-010 |  | test:loyalty/fr-010 |  | no |
| Amount can be calculated again from the record alone | success | yes | FR-011 |  | test:loyalty/fr-011 |  | no |
| Player sees balance, multiplier with its reason, booster and active day | success | yes | FR-012 | contracts/http-api.md | test:loyalty/fr-012 |  | no |
| Player sees the forecast for the present level | success | yes | FR-013 | contracts/http-api.md | test:loyalty/fr-013 |  | no |
| Level 60 in the running season | boundary | yes | FR-013 | contracts/http-api.md | test:loyalty/fr-013-largest |  | no |
| Player sees each grant with its calculation, 20 at a time | success | yes | FR-014 | contracts/http-api.md | test:loyalty/fr-014 |  | no |
| New grant between the first and the second page | sequence | yes | FR-014 | contracts/http-api.md | test:loyalty/fr-014-paging |  | no |
| Player reads what earns stitches and where to use them | success | yes | FR-015 |  | test:loyalty/fr-015 |  | no |
| Failed list offers a repeat, and the overview stays | failure | yes | FR-016 | contracts/http-api.md | test:loyalty/fr-016 |  | no |
| Level cannot be read | failure | yes | FR-016 | contracts/http-api.md | test:loyalty/fr-016-partial |  | no |
| Player without a grant is led to the games | empty | yes | FR-016 | contracts/http-api.md | test:loyalty/fr-016-empty |  | no |
| Sections show placeholders while they wait | loading | yes | FR-016 | contracts/http-api.md | test:loyalty/fr-016-loading |  | no |
| Damaged cursor of the list is refused | validation | yes | FR-014 | contracts/http-api.md | test:loyalty/fr-014-paging |  | no |
| Guest is asked to sign in, and nobody reads the grants of another player | authorization | yes | FR-017 | contracts/http-api.md | test:loyalty/fr-017 |  | no |
| Page works with the keyboard alone, and a provisional grant is named in words | keyboard | yes | FR-018 |  | test:loyalty/fr-018 |  | no |
| Page fits a phone and a width of 320 pixels | mobile | yes | FR-018 |  | test:loyalty/fr-018-phone | phone | no |
| Export has all grants, deletion removes them, and none comes later | success | yes | FR-019 |  | test:loyalty/fr-019 |  | no |
| Stitches of 20 players equal the formula after 1000 random events | property | yes | SC-001 |  | test:loyalty/sc-001 |  | no |
| Order of settlement and finalization does not change the total | property | yes | SC-002 |  | test:loyalty/sc-002 |  | no |
