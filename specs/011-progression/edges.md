# Edge cases: XP and levels of a season with their rewards

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| 200 XP in one award at level 1 | FR-008 | accepted | The player is at level 2. With 199 XP they are at level 1 | spec.md#edge-cases | | | 1-76a6af62 |
| 97 350 XP and then 1000 more | FR-008 | accepted | Level 60 with 97 350 XP, and level 60 with 98 350 XP afterwards, without another reward | spec.md#edge-cases | | | 1-76a6af62 |
| 1100 XP in one award at level 1 | FR-011 | accepted | Level 5, and the rewards of the levels 2, 3, 4 and 5 once each: 200 beads, one item and one XP booster | spec.md#edge-cases | | | 1-470efedf |
| Two awards of 150 XP at the same moment | FR-012 | accepted | 300 XP, level 2, and its reward once | spec.md#edge-cases | | | 1-cd44a94b |
| The settlement of the same session arrives twice | FR-006 | accepted | The second one returns the first result. XP, level and rewards are unchanged | spec.md#edge-cases | | | 1-83a144c7 |
| The same session is awarded with 50 XP and then with 60 | FR-006 | accepted | The second award is refused, and the player keeps 50 XP | spec.md#edge-cases | | | 1-83a144c7 |
| A session charged at 23:59:59.999 on 31 January and settled at 00:10 on 1 February | FR-007 | accepted | Its XP and that of the active day of 31 January are in the season of January. February has 0 XP | spec.md#edge-cases | | | 1-2dbfd05f |
| A tournament that ends at 00:00 on 1 February | FR-007 | accepted | Its XP is in the season of January, also if it is finalized at 00:15 | spec.md#edge-cases | | | 1-2dbfd05f |
| XP for a season that is already final | FR-014 | accepted | The award is refused, nothing of the operation is kept, and one error is reported | spec.md#edge-cases | | | 1-626d0e0f |
| The first session of a day is refunded and the second one settled | FR-002 | accepted | The second one gives its own XP and the 50 XP of the active day | spec.md#edge-cases | | | 1-1340878d |
| A level grants a booster while a session charged before is open | FR-001 | accepted | The open session is settled with a factor of 1000 permille | spec.md#edge-cases | | | 1-6c792b3a |
| The item cannot be granted after the beads were posted | FR-013 | accepted | XP, level, beads and booster are as before. Repeating the operation grants all of them once | spec.md#edge-cases | | | 1-07caffa9 |
| A track is changed after its season began | FR-016 | accepted | The change is refused with a reason, and level 5 still grants the item from before | spec.md#edge-cases | | | 1-450a6e3c |
| The XP of an achievement arrives after the account was deleted | FR-018 | accepted | Nothing is awarded or stored, and the operation counts as done | spec.md#edge-cases | | | 1-1d06a4cb |
| The awards of a tournament are interrupted after half of the players | FR-005 | accepted | After the repetition every player with a place has the XP exactly once | spec.md#edge-cases | | | 1-00c2a3d8 |

- **Case**: the input or the sequence of events, such as `Withdraw $9.99 with sufficient funds`. Do not rename it, because
  `scenarios.md` and `tasks.md` refer to it by this name.
- **Requirement**: one number such as `FR-001`.
- **Decision**: `accepted` if the expected result is defined, `open` until somebody decides, `dismissed` if the case is
  left out on purpose, `not applicable` if it cannot happen.
- **Expected**: the result that can be observed, or the question while the case is open.
- **Source**: the document that defines the result, such as `spec.md#clarifications` or `contracts/api.md`. An accepted
  case needs it.
- **Reason**: why a case is dismissed or not applicable. Both need it.
- **Decided by**: the person, with a date if you like. A dismissed case needs it.
- **Checked against**: the fingerprint of the requirement that `specknit edges` shows. If the requirement changes
  afterwards, the case needs another look.
