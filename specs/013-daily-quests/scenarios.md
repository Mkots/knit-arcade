# Scenarios: Daily Quests

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What can be observed, and which tests show it. `specknit scenarios` puts the results next to it.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A day has one easy, one medium and one hard quest of different kinds | success | yes | FR-001 |  | test:daily-quests/fr-001 |  | no |
| The quests of a day exist after the first request or the first session | success | yes | FR-002 | contracts/http-api.md | test:daily-quests/fr-002 |  | no |
| The same player, day, history and games give the same quests | success | yes | FR-003 |  | test:daily-quests/fr-003 |  | no |
| Each possible kind is chosen about equally often | success | yes | FR-004 |  | test:daily-quests/fr-004 |  | no |
| Every target follows the table | success | yes | FR-005 |  | test:daily-quests/fr-005 |  | no |
| Favourite, rarely played and named game follow from the history | success | yes | FR-006 |  | test:daily-quests/fr-006 |  | no |
| A new player gets the fixed trio | success | yes | FR-007 |  | test:daily-quests/fr-007 |  | no |
| Sessions with the smallest stake complete quests | success | yes | FR-008 |  | test:daily-quests/fr-008 |  | no |
| No game is offered | empty | yes | FR-008 | contracts/http-api.md | test:daily-quests/fr-008 |  | no |
| Refunded, open and demo sessions do not count, and one that was left early does | success | yes | FR-010 |  | test:daily-quests/fr-010 |  | no |
| Progress is a number, a sum or the best result, and never above the target | success | yes | FR-011 |  | test:daily-quests/fr-011 |  | no |
| Completed quests pay 60, 90 and 150 stitches and their XP | success | yes | FR-012 |  | test:daily-quests/fr-012 |  | no |
| A repeated report changes nothing | retry | yes | FR-013 |  | test:daily-quests/fr-013 |  | no |
| One replacement a day, and none for a completed quest | validation | yes | FR-014 | contracts/http-api.md | test:daily-quests/fr-014 |  | no |
| The new quest has the same difficulty, another kind and no progress | success | yes | FR-015 | contracts/http-api.md | test:daily-quests/fr-015 |  | no |
| At midnight unfinished quests end and new ones are there | success | yes | FR-016 | contracts/http-api.md | test:daily-quests/fr-016 |  | no |
| A player gets quests, rewards, reasons and the end of the day | success | yes | FR-017 | contracts/http-api.md | test:daily-quests/fr-017 |  | no |
| A player reads the quests on the page of rewards | success | yes | FR-017 | contracts/http-api.md | test:daily-quests/fr-017-page |  | no |
| The section waits for its data and then shows it | loading | yes | FR-017 | contracts/http-api.md | test:daily-quests/fr-017-page |  | no |
| A guest sees an explanation and a way to sign in | authorization | yes | FR-017 | contracts/http-api.md | test:daily-quests/fr-017-page |  | no |
| A quest is replaced with the keyboard alone | keyboard | yes | FR-014 | contracts/http-api.md | test:daily-quests/fr-014-keyboard |  | no |
| The quests fit a phone without scrolling sideways | mobile | yes | FR-017 | contracts/http-api.md | test:daily-quests/fr-017-page | phone | no |
| A completed quest is named and announced with the result of the session | success | yes | FR-018 | contracts/http-api.md | test:daily-quests/fr-018 |  | no |
| A text without its target and too few kinds are refused | validation | yes | FR-019 |  | test:daily-quests/fr-019 |  | no |
| Export and deletion of the account include quests | success | yes | FR-020 |  | test:daily-quests/fr-020 |  | no |
| Every generated history gives valid quests | success | yes | SC-001 |  | test:daily-quests/sc-001 |  | no |
| No quest needs more than 10 sessions of the usual result | success | yes | SC-002 |  | test:daily-quests/sc-002 |  | no |
| 20 requests at the same moment ask for the quests of a new day | concurrency | yes | FR-002 | contracts/http-api.md | test:daily-quests/fr-002-concurrent | | no |
| The first session of a day is settled after midnight, and nobody opened the quests | sequence | yes | FR-002 |  | test:daily-quests/fr-002-late | | no |
| 4 and 5 settled sessions in the 14 days before | boundary | yes | FR-007 |  | test:daily-quests/fr-007-boundary | | no |
| The only offered game was never played, after 6 sessions of a withdrawn one | boundary | yes | FR-007 |  | test:daily-quests/fr-007-fallback | | no |
| Days with 2, 3, 4 and 6 sessions | rounding | yes | FR-005 |  | test:daily-quests/fr-005-median | | no |
| 40 sessions a day with a performance of 1000 each | boundary | yes | FR-005 |  | test:daily-quests/fr-005-limits | | no |
| Only one game is offered | boundary | yes | FR-004 |  | test:daily-quests/fr-004-one-game | | no |
| The game of an unfinished quest is hidden at noon | state | yes | FR-009 | contracts/http-api.md | test:daily-quests/fr-009 | | no |
| One session fulfils all three quests | boundary | yes | FR-011 |  | test:daily-quests/fr-011-together | | no |
| The XP of a quest is refused after its stitches were granted | failure | yes | FR-013 |  | test:daily-quests/fr-013-rollback | | no |
| The settlement is processed 12 seconds after it was stored | timeout | yes | FR-018 | contracts/http-api.md | test:daily-quests/fr-018-late | | no |
| A report waits for 36 days, and its quests were completed meanwhile | retry | yes | FR-013 |  | test:daily-quests/fr-013-retention | | no |
| The six built-in definitions are accepted one after the other at the first start | sequence | yes | FR-019 |  | test:daily-quests/fr-019-shipped | | no |
| A session charged at 23:55 is settled at 00:05 | boundary | yes | FR-016 |  | test:daily-quests/fr-016-late | | no |
| The replacement is sent twice with the same key | retry | yes | FR-014 | contracts/http-api.md | test:daily-quests/fr-014-repeat | | no |
| A completing session is settled just before the replacement of its quest | concurrency | yes | FR-014 | contracts/http-api.md | test:daily-quests/fr-014-race | | no |
| Every other kind is switched off or impossible | validation | yes | FR-014 | contracts/http-api.md | test:daily-quests/fr-014-none | | no |
| A quest is replaced while a paid session is open | sequence | yes | FR-015 |  | test:daily-quests/fr-015-open-session | | no |

- **Tests**: IDs without a revision. None of these tests exists yet.
- **Projects**: the Playwright projects that have to pass. Empty means every project in which the tests run.
- **Reviewed**: `yes` only after a person has read the tests.
