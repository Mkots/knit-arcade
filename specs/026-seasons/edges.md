# Edge cases: Seasons

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases. All of them were decided by the design, so `Decided by` stays empty until a person confirms them. The tests are in
[scenarios.md](./scenarios.md), on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|---|---|---|---|---|---|---|---|
| Tournament that ends on 1 February at 00:00:00.000 | FR-002 | accepted | Its consequences belong to 2027-01 | spec.md#edge-cases |  | | 1-9bd56f60 |
| Backend stopped on 30 January and started on 2 February | FR-003 | accepted | The first request after the start sees 2027-02. January is closed without help | spec.md#edge-cases |  | | 1-97cb55b6 |
| Charge at 23:59:59.900 that is stored at 00:00:00.200 | FR-005 | accepted | The closing waits for this session. Its XP is in the result of January | spec.md#edge-cases |  | | 1-3e404358 |
| Achievement of January that is noticed at 00:05 on 1 February | FR-005 | accepted | Its XP and the level it leads to are in the result of January, finalized afterwards | spec.md#edge-cases |  | | 1-3e404358 |
| Backend stopped from 20 January to 3 March | FR-006 | accepted | January is finalized first, then February, each with its own announcement | spec.md#edge-cases |  | | 1-695a9fcc |
| Two players with 500 XP reached one second apart | FR-007 | accepted | The earlier one has place 1, the other one place 2 | spec.md#edge-cases |  | | 1-3a34d964 |
| Two closings of January at the same time | FR-009 | accepted | One result for each player and one announcement | spec.md#edge-cases |  | | 1-3078395b |
| Season in which nobody got XP | FR-009 | accepted | Finalized without results, and the multiplier of everybody is final at 1000 | spec.md#edge-cases |  | | 1-3078395b |
| Account on place 2 of 3 deleted after the finalization | FR-010 | accepted | Places 1 and 3 stay, and no result of the deleted account exists | spec.md#edge-cases |  | | 1-042cd290 |
| Level 40 in January, no XP in February, session in March | FR-012 | accepted | Multiplier 1000 in March | spec.md#edge-cases |  | | 1-ca534ae8 |
| Consequence of January that fails for 61 minutes | FR-014 | accepted | One alarm that names 2027-01 and the waiting consequences. January is not finalized | spec.md#edge-cases |  | | 1-9a42709a |
| Second definition for 2027-02 | FR-015 | accepted | Refused with `not_unique`. The first one stays in force | spec.md#edge-cases |  | | 1-1e60c2b7 |
| Level track changed 59 seconds before the start | FR-016 | accepted | Refused with `level_track_fixed`. The one in force stays | spec.md#fr-016-changes-of-a-definition |  | | 1-0b772563 |
| First definition of a running season with a level track | FR-016 | accepted | Refused with `level_track_fixed`. The same definition without a level track is accepted | spec.md#edge-cases |  | | 1-0b772563 |
| Account deleted while January is being closed | FR-020 | accepted | No result of the account exists in the end. Either the others have places without a gap, or the deletion waited for the finalization | spec.md#edge-cases |  | | 1-8871c306 |
| Guest opens the page 10 seconds before the end of the season | FR-021 | accepted | The answer may be stored for at most 5 seconds, and for a season that ends in 5 seconds not at all | spec.md#edge-cases |  | | 1-c3463d1d |
| Page from a copy that is 40 seconds old | FR-021 | accepted | The time left follows a new answer of the platform and not the one in the copy | spec.md#edge-cases |  | | 1-c3463d1d |
| Running season cannot be read | FR-021 | accepted | Status 503, a message with a button to repeat, `private, no-store` and `noindex` | spec.md#edge-cases |  | | 1-c3463d1d |
