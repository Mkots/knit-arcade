# Scenarios: Seasons

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

Every outcome that matters, and the test that shows it. No test exists yet. Nobody reviewed the lines.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|---|---|---|---|---|---|---|---|
| Months of 28, 29, 30 and 31 days start and end at midnight UTC | success | yes | FR-001 |  | test:seasons/fr-001 |  | no |
| Charge at 23:59:59.999 and charge at 00:00:00.000 belong to different seasons | boundary | yes | FR-002 |  | test:seasons/fr-002 |  | no |
| Tournament that ends on 1 February at 00:00:00.000 | boundary | yes | FR-002 |  | test:seasons/fr-002-tournament |  | no |
| Player starts and settles a session in February while January is open | success | yes | FR-003 |  | test:seasons/fr-003 |  | no |
| Backend stopped on 30 January and started on 2 February | failure | yes | FR-003 |  | test:seasons/fr-003-stopped |  | no |
| Change of the season resets level, XP and place and nothing else | success | yes | FR-004 |  | test:seasons/fr-004 |  | no |
| Season waits for a session, a tournament and a consequence, one after the other | success | yes | FR-005 |  | test:seasons/fr-005 |  | no |
| Charge at 23:59:59.900 that is stored at 00:00:00.200 | concurrency | yes | FR-005 |  | test:seasons/fr-005-charge |  | no |
| Achievement of January that is noticed at 00:05 on 1 February | sequence | yes | FR-005 |  | test:seasons/fr-005-chain |  | no |
| Closing starts by itself within a minute | success | yes | FR-006 |  | test:seasons/fr-006 |  | no |
| Backend stopped from 20 January to 3 March | failure | yes | FR-006 |  | test:seasons/fr-006-order |  | no |
| Each player with XP has level, XP and a place of their own | success | yes | FR-007 |  | test:seasons/fr-007 |  | no |
| Two players with 500 XP reached one second apart | boundary | yes | FR-007 |  | test:seasons/fr-007-equal |  | no |
| Blocked player has a result without a place, and the next one moves up | success | yes | FR-008 |  | test:seasons/fr-008 |  | no |
| Results, multipliers and announcement take effect together | success | yes | FR-009 |  | test:seasons/fr-009 |  | no |
| Two closings of January at the same time | concurrency | yes | FR-009 |  | test:seasons/fr-009-parallel |  | no |
| Season in which nobody got XP | empty | yes | FR-009 |  | test:seasons/fr-009-empty |  | no |
| Change of a final result is refused, and the season is reported as finalized | validation | yes | FR-010 |  | test:seasons/fr-010 |  | no |
| Account on place 2 of 3 deleted after the finalization | sequence | yes | FR-010 |  | test:seasons/fr-010-deletion |  | no |
| Levels 1, 21, 50, 51 and 60 give 1000, 1200, 1490, 1500 and 1500 | success | yes | FR-011 |  | test:seasons/fr-011 |  | no |
| First season of the platform has final multipliers of 1000 | boundary | yes | FR-012 |  | test:seasons/fr-012 |  | no |
| Level 40 in January, no XP in February, session in March | sequence | yes | FR-012 |  | test:seasons/fr-012-gap |  | no |
| Multiplier is 1000 and not final until the season before is finalized | success | yes | FR-013 |  | test:seasons/fr-013 |  | no |
| Consequence of January that fails for 61 minutes | failure | yes | FR-014 |  | test:seasons/fr-014 |  | no |
| Administrator publishes a definition, and an unknown field is refused | validation | yes | FR-015 | contracts/season-definition.md | test:seasons/fr-015 |  | no |
| Second definition for 2027-02 | validation | yes | FR-015 | contracts/season-definition.md | test:seasons/fr-015-second |  | no |
| Name and theme change during the season | success | yes | FR-016 | contracts/season-definition.md | test:seasons/fr-016 |  | no |
| Level track changed 59 seconds before the start | boundary | yes | FR-016 | contracts/season-definition.md | test:seasons/fr-016-minute |  | no |
| First definition of a running season with a level track | validation | yes | FR-016 | contracts/season-definition.md | test:seasons/fr-016-late |  | no |
| Season without a definition has its month as name and the default theme | empty | yes | FR-017 | contracts/http-api.md | test:seasons/fr-017 |  | no |
| Guest sees name, end, time left, and what starts again and what stays | success | yes | FR-018 | contracts/http-api.md | test:seasons/fr-018 |  | no |
| Page shows placeholders while it waits | loading | yes | FR-018 | contracts/http-api.md | test:seasons/fr-018-loading |  | no |
| Page works with the keyboard alone | keyboard | yes | FR-018 |  | test:seasons/fr-018-keyboard |  | no |
| Page fits a phone and a width of 320 pixels | mobile | yes | FR-018 |  | test:seasons/fr-018-phone | phone | no |
| Player sees two past seasons with level, XP, place and multiplier | success | yes | FR-019 | contracts/http-api.md | test:seasons/fr-019 |  | no |
| Player without a past season, or while the last one is counted, is told so | empty | yes | FR-019 | contracts/http-api.md | test:seasons/fr-019-empty |  | no |
| Failed list offers a repeat, and the running season stays | failure | yes | FR-019 | contracts/http-api.md | test:seasons/fr-019-failure |  | no |
| Guest gets no list, and nobody reads that of another player | authorization | yes | FR-019 | contracts/http-api.md | test:seasons/fr-019-guest |  | no |
| Export has all results, and deletion removes them | success | yes | FR-020 |  | test:seasons/fr-020 |  | no |
| Account deleted while January is being closed | concurrency | yes | FR-020 |  | test:seasons/fr-020-race |  | no |
| Page has title, description and canonical address of the running season before any script | success | yes | FR-021 |  | test:seasons/fr-021 |  | no |
| Guest opens the page 10 seconds before the end of the season | boundary | yes | FR-021 |  | test:seasons/fr-021-end |  | no |
| Page from a copy that is 40 seconds old | sequence | yes | FR-021 | contracts/http-api.md | test:seasons/fr-021-copy |  | no |
| Running season cannot be read | failure | yes | FR-021 | contracts/http-api.md | test:seasons/fr-021-failure |  | no |
| Season is finalized 20 minutes after its end at the latest | success | yes | SC-001 |  | test:seasons/sc-001 |  | no |
| Season with 10 000 players is finalized within 60 seconds | success | yes | SC-002 |  | test:seasons/sc-002 |  | no |
| Closing stopped after each step leads to the same results | failure | yes | SC-003 |  | test:seasons/sc-003 |  | no |
