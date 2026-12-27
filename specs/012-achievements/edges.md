# Edge cases: Achievements

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases. `specknit edges` shows where each one stands. The tests are in `scenarios.md`, on a line with the same name and
requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| One session with a performance of 800 for the thresholds 500, 750 and 950 | FR-006 | accepted | Bronze and silver are unlocked and paid together, gold is not | spec.md#user-story-1---unlock-a-tier-by-playing-priority-p1 | | | 1-7a4d13a1 |
| The settlement of session 10 of 10 is delivered twice | FR-009 | accepted | The value stays 10, and there is one bronze tier, one entry with 100 stitches and one award of XP | spec.md#edge-cases | | | 1-18f48322 |
| Two settled sessions of a player with 8 of 10 are processed at the same moment | FR-006 | accepted | The value is 10, and bronze is unlocked and paid once | spec.md#edge-cases | | | 1-7a4d13a1 |
| The XP of a tier is refused after its stitches were granted | FR-009 | accepted | Value, tier, stitches and XP are as before. After the next delivery all four are there once | spec.md#edge-cases | | | 1-18f48322 |
| Gold of one achievement leads to level 5, the bronze threshold of another one | FR-006 | accepted | Both tiers are unlocked and paid once, and no further report is waiting | spec.md#edge-cases | | | 1-7a4d13a1 |
| A session charged on 31 January at 23:58 is settled on 1 February at 00:05 | FR-005 | accepted | The seasonal achievement counts it for January, and its value for February is 0 | spec.md#edge-cases | | | 1-641158f6 |
| A tournament ends on 1 February at 00:00, together with a window | FR-005 | accepted | It counts for the window, and for January in a seasonal achievement | spec.md#edge-cases | | | 1-641158f6 |
| A session charged one second before the acceptance is settled after it | FR-008 | accepted | The value of this achievement stays 0 | spec.md#edge-cases | | | 1-782ccbd0 |
| The thresholds are 10, 10 and 20 | FR-010 | accepted | The definition is refused, and the answer names the thresholds | spec.md#user-story-4---publish-an-achievement-safely-priority-p2 | | | 1-934b1c76 |
| A seventh achievement for a season in which one of six was withdrawn | FR-011 | accepted | It is refused for this season, and accepted as a window in the next one | spec.md#edge-cases | | | 1-066ff916 |
| An achievement is withdrawn while a session is open | FR-013 | accepted | The session changes nothing in it. One that was settled before the withdrawal and is processed after it counts | spec.md#edge-cases | | | 1-af4ec033 |
| The game of an achievement with an unlocked bronze tier is hidden | FR-014 | accepted | Its player still sees it as ended with bronze. Another player and a guest do not see it | spec.md#edge-cases | | | 1-3daada4c |
| A window without a tier ended 30 days and one second ago | FR-015 | accepted | It is not in the list. One second after its end it was there, marked as ended | spec.md#requirements-mandatory | | | 1-27c57e91 |
| The settlement is processed 12 seconds after it was stored | FR-016 | accepted | The result says nothing about achievements, and the list has the tier when it is opened | spec.md#edge-cases | | | 1-1cdbd628 |
| The account is deleted before its place in a tournament is processed | FR-018 | accepted | Nothing is stored or granted for it, and the other participants get their tiers | spec.md#edge-cases | | | 1-f3119c30 |

- **Case**: the input or the sequence of events. Its name is the same in `scenarios.md` and `tasks.md`.
- **Checked against**: the fingerprint of the requirement that `specknit edges` shows. If the requirement changes afterwards, the case needs another look.
- **Decided by**: empty, because the design chose the results and no person reviewed them yet.
