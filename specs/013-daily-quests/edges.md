# Edge cases: Daily Quests

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases. `specknit edges` shows where each one stands. The tests are in `scenarios.md`, on a line with the same name and
requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| 20 requests at the same moment ask for the quests of a new day | FR-002 | accepted | All answers have the same three quests, and three are stored | spec.md#edge-cases | | | 1-a189f031 |
| The first session of a day is settled after midnight, and nobody opened the quests | FR-002 | accepted | The quests of the day of the charge are created and count the session | spec.md#edge-cases | | | 1-a189f031 |
| 4 and 5 settled sessions in the 14 days before | FR-007 | accepted | With 4 the fixed trio, with 5 quests from the own habits | spec.md#edge-cases | | | 1-d4d26dc8 |
| The only offered game was never played, after 6 sessions of a withdrawn one | FR-007 | accepted | Two quests have the kinds that are always possible, and the third one is that of the fixed trio | spec.md#edge-cases | | | 1-d4d26dc8 |
| Days with 2, 3, 4 and 6 sessions | FR-005 | accepted | The usual number is 3, so a medium quest for sessions has the target 3 | spec.md#edge-cases | | | 1-cdb89f1e |
| 40 sessions a day with a performance of 1000 each | FR-005 | accepted | A hard quest for total performance has the target 5000, and one for sessions 10 | spec.md#edge-cases | | | 1-cdb89f1e |
| Only one game is offered | FR-004 | accepted | No quest asks for a rarely played game or for different games | spec.md#edge-cases | | | 1-9021cad5 |
| The game of an unfinished quest is hidden at noon | FR-009 | accepted | The next request shows another quest of the same difficulty, and the replacement is still available | spec.md#edge-cases | | | 1-47826546 |
| One session fulfils all three quests | FR-011 | accepted | All three are completed and paid once each, together 300 stitches | spec.md#edge-cases | | | 1-0cc0c4d0 |
| The XP of a quest is refused after its stitches were granted | FR-013 | accepted | Progress, completion, stitches and XP are as before. After the next delivery all four are there once | spec.md#edge-cases | | | 1-048c87ae |
| The settlement is processed 12 seconds after it was stored | FR-018 | accepted | The result says nothing about quests, and the page of the quests shows them completed when it is opened | spec.md#edge-cases | | | 1-ace5098b |
| A report waits for 36 days, and its quests were completed meanwhile | FR-013 | accepted | The day is still stored, and stitches and XP are there once | spec.md#edge-cases | | | 1-048c87ae |
| The six built-in definitions are accepted one after the other at the first start | FR-019 | accepted | All six are accepted and switched on | spec.md#edge-cases | | | 1-441c9c8a |
| A session charged at 23:55 is settled at 00:05 | FR-016 | accepted | It completes the quest of the day before, its XP belongs to that day, and the quests of the new day are unchanged | spec.md#user-story-4---start-a-new-day-priority-p2 | | | 1-dcea63ab |
| The replacement is sent twice with the same key | FR-014 | accepted | Both answers name the same new quest, and the day has one replacement | spec.md#edge-cases | | | 1-071b8078 |
| A completing session is settled just before the replacement of its quest | FR-014 | accepted | The quest is completed and paid, the replacement is refused and still available | spec.md#edge-cases | | | 1-071b8078 |
| Every other kind is switched off or impossible | FR-014 | accepted | The replacement is refused, the quest stays, and the replacement is still available | spec.md#edge-cases | | | 1-071b8078 |
| A quest is replaced while a paid session is open | FR-015 | accepted | The session counts for the two other quests and not for the new one | spec.md#edge-cases | | | 1-ee873a19 |

- **Case**: the input or the sequence of events. Its name is the same in `scenarios.md` and `tasks.md`.
- **Checked against**: the fingerprint of the requirement that `specknit edges` shows. If the requirement changes afterwards, the case needs another look.
- **Decided by**: empty, because the design chose the results and no person reviewed them yet.
