# Scenarios: Achievements

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What can be observed, and which tests show it. `specknit scenarios` puts the results next to it.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| The thresholds are reached exactly, and one less is not enough | boundary | yes | FR-001 |  | test:achievements/fr-001 |  | no |
| Each of the seven values follows from sessions, levels and tournaments | success | yes | FR-002 |  | test:achievements/fr-002 |  | no |
| Refunded, open and demo sessions and cancelled tournaments change nothing | success | yes | FR-003 |  | test:achievements/fr-003 |  | no |
| A seasonal achievement starts again, a permanent one goes on | success | yes | FR-004 |  | test:achievements/fr-004 |  | no |
| Session, level and tournament count for the period of their cause | success | yes | FR-005 |  | test:achievements/fr-005 |  | no |
| A reached tier is unlocked and stays | success | yes | FR-006 |  | test:achievements/fr-006 |  | no |
| Bronze, silver and gold pay their stitches, the booster and their XP | success | yes | FR-007 |  | test:achievements/fr-007 |  | no |
| Counting starts with the first acceptance, and a new text does not start it again | success | yes | FR-008 |  | test:achievements/fr-008 |  | no |
| Progress, tiers and rewards of a cause are stored together | success | yes | FR-009 |  | test:achievements/fr-009 |  | no |
| The 31st permanent and the seventh other achievement of a season are refused | validation | yes | FR-011 |  | test:achievements/fr-011 |  | no |
| A new text is accepted, and a new threshold is refused | validation | yes | FR-012 |  | test:achievements/fr-012 |  | no |
| A withdrawn achievement disappears, and its unlocked tiers stay | success | yes | FR-013 |  | test:achievements/fr-013 |  | no |
| A player gets values, tiers, rewards and ends, also for one game | success | yes | FR-014 | contracts/http-api.md | test:achievements/fr-014 |  | no |
| A player reads the list on the page of rewards | success | yes | FR-014 | contracts/http-api.md | test:achievements/fr-014-page |  | no |
| No achievement is published | empty | yes | FR-014 | contracts/http-api.md | test:achievements/fr-014 |  | no |
| The section waits for its data and then shows it | loading | yes | FR-014 | contracts/http-api.md | test:achievements/fr-014-page |  | no |
| A new tier is named and announced with the result of the session | success | yes | FR-016 | contracts/http-api.md | test:achievements/fr-016 |  | no |
| A guest sees goals without progress and a way to sign in | authorization | yes | FR-017 | contracts/http-api.md | test:achievements/fr-017 |  | no |
| Export and deletion of the account include achievements | success | yes | FR-018 |  | test:achievements/fr-018 |  | no |
| The profile gets only the highest tier of each achievement | success | yes | FR-019 |  | test:achievements/fr-019 |  | no |
| The ten first achievements are there after the start | success | yes | FR-020 |  | test:achievements/fr-020 |  | no |
| The list is read and narrowed with the keyboard alone | keyboard | yes | FR-014 | contracts/http-api.md | test:achievements/fr-014-page |  | no |
| The list fits a phone without scrolling sideways | mobile | yes | FR-014 | contracts/http-api.md | test:achievements/fr-014-page | phone | no |
| Any order and repetition of causes gives the same result | success | yes | SC-001 |  | test:achievements/sc-001 |  | no |
| Gold in all achievements of a season gives 8400 stitches and 6 boosters | success | yes | SC-002 |  | test:achievements/sc-002 |  | no |
| One session with a performance of 800 for the thresholds 500, 750 and 950 | boundary | yes | FR-006 |  | test:achievements/fr-006-several | | no |
| The settlement of session 10 of 10 is delivered twice | retry | yes | FR-009 |  | test:achievements/fr-009-repeat | | no |
| Two settled sessions of a player with 8 of 10 are processed at the same moment | concurrency | yes | FR-006 |  | test:achievements/fr-006-concurrent | | no |
| The XP of a tier is refused after its stitches were granted | failure | yes | FR-009 |  | test:achievements/fr-009-rollback | | no |
| Gold of one achievement leads to level 5, the bronze threshold of another one | sequence | yes | FR-006 |  | test:achievements/fr-006-chain | | no |
| A session charged on 31 January at 23:58 is settled on 1 February at 00:05 | boundary | yes | FR-005 |  | test:achievements/fr-005-season | | no |
| A tournament ends on 1 February at 00:00, together with a window | boundary | yes | FR-005 |  | test:achievements/fr-005-tournament | | no |
| A session charged one second before the acceptance is settled after it | boundary | yes | FR-008 |  | test:achievements/fr-008-before | | no |
| The thresholds are 10, 10 and 20 | validation | yes | FR-010 |  | test:achievements/fr-010 | | no |
| A seventh achievement for a season in which one of six was withdrawn | boundary | yes | FR-011 |  | test:achievements/fr-011-withdrawn | | no |
| An achievement is withdrawn while a session is open | sequence | yes | FR-013 |  | test:achievements/fr-013-open | | no |
| The game of an achievement with an unlocked bronze tier is hidden | state | yes | FR-014 | contracts/http-api.md | test:achievements/fr-014-hidden | | no |
| A window without a tier ended 30 days and one second ago | boundary | yes | FR-015 | contracts/http-api.md | test:achievements/fr-015 | | no |
| The settlement is processed 12 seconds after it was stored | timeout | yes | FR-016 |  | test:achievements/fr-016-late | | no |
| The account is deleted before its place in a tournament is processed | sequence | yes | FR-018 |  | test:achievements/fr-018-late | | no |

- **Tests**: IDs without a revision. None of these tests exists yet.
- **Projects**: the Playwright projects that have to pass. Empty means every project in which the tests run.
- **Reviewed**: `yes` only after a person has read the tests.
