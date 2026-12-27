# Edge cases: Loyalty

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases. All of them were decided by the design, so `Decided by` stays empty until a person confirms them. The tests are in
[scenarios.md](./scenarios.md), on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|---|---|---|---|---|---|---|---|
| Settlement fails after the stitches were posted | FR-002 | accepted | Session, balance and grants are as before the settlement. The repeated report settles everything once | spec.md#edge-cases |  | | 1-0899a4f9 |
| Unused continue of 25 with a stake of 50 | FR-003 | accepted | Base amount 50, not 75 | spec.md#edge-cases |  | | 1-091244e5 |
| Loyalty booster ends at the instant of the charge | FR-004 | accepted | Booster factor 1000, because the end of a booster is excluded. A charge 1 ms earlier counts with 1500 | spec.md#fr-004-factors-of-the-charge |  | | 1-c6485d4d |
| Session charged at 23:59:59 on 31 January and settled at 00:10 on 1 February | FR-004 | accepted | Multiplier of January, grant for the active day 2027-01-31, and the active day 2027-02-01 is still open | spec.md#edge-cases |  | | 1-c6485d4d |
| First session of a day is refunded and the second one is settled | FR-005 | accepted | One grant of 50 for the day, caused by the second session | spec.md#edge-cases |  | | 1-5cb41819 |
| Entry of 100 by a participant without an attempt | FR-006 | accepted | Grant of 100 with a multiplier of 1000 | spec.md#edge-cases |  | | 1-a0c01f79 |
| Account deleted between its entry and the finalization | FR-006 | accepted | No grant for this account. The other participants have theirs | spec.md#edge-cases |  | | 1-a0c01f79 |
| Report of a finalized tournament delivered twice at the same time | FR-007 | accepted | One grant for each entry, balances change once | spec.md#fr-007-one-grant-for-each-cause |  | | 1-48390695 |
| Session settled at the moment of the finalization of the season | FR-009 | accepted | Either a final grant of 123, or a provisional one of 112 and a correction of 11. Never 112 alone | spec.md#edge-cases |  | | 1-db5bc2af |
| Correction stops after the first of three players | FR-009 | accepted | After the restart all three have their correction, the first one only once | spec.md#edge-cases |  | | 1-db5bc2af |
| Final multiplier of 1000 for a provisional grant | FR-009 | accepted | The grant is final, and the ledger has no new entry | spec.md#fr-009-correction-after-the-finalization |  | | 1-db5bc2af |
| Level 60 in the running season | FR-013 | accepted | Forecast 1500 permille with the statement that it is the largest | spec.md#edge-cases |  | | 1-09d5fb80 |
| New grant between the first and the second page | FR-014 | accepted | The second page starts directly after the last entry of the first one | spec.md#fr-014-list-of-grants |  | | 1-6ef923cb |
| Level cannot be read | FR-016 | accepted | Forecast with an error and a repeat. Multiplier, active day and list are shown | spec.md#edge-cases |  | | 1-57eb67da |
| Session of yesterday settled after the first session of today | FR-005 | not applicable |  | spec.md#edge-cases | An account has one open paid session at a time (007-game-sessions, FR-003), so the one of yesterday ends before the first of today is charged | | 1-5cb41819 |
