# Edge cases: Player Profile

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What is decided about edge cases. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.
All results were chosen by the design. No person has confirmed them yet.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| Save two different appearances at the same time | FR-002 | accepted | Both requests succeed. The stored appearance is exactly the one of the request that was committed last, never the avatar of one and the frame of the other | spec.md#edge-cases | | | 1-6e01d344 |
| Equip an avatar in the place of the frame | FR-003 | accepted | Refused with `item_type_mismatch` and the place `frame`. The appearance is unchanged | spec.md#edge-cases | | | 1-1624de10 |
| Save an owned avatar together with a frame that is not owned | FR-003 | accepted | Refused with `item_not_owned` and the place `frame`. The avatar is unchanged as well | spec.md#edge-cases | | | 1-1624de10 |
| Open a profile in the first minute of a new season | FR-005 | accepted | Level 1 and the name of the new season. Statistics, history and achievements are as before | spec.md#edge-cases | | | 1-b772cbd8 |
| Open the profile of WoollyFox0042 as woollyfox0042 | FR-006 | accepted | The same profile, with the nickname in its stored spelling | spec.md#edge-cases | | | 1-c30b8a6a |
| Open a profile during a block of one hour and after its end | FR-007 | accepted | The neutral answer from the first request after the block, and the profile again from the first request after the hour, without any action | spec.md#edge-cases | | | 1-41303696 |
| Settle a session with score 0 | FR-008 | accepted | One session, best score 0 and best performance 0 for this game | spec.md#edge-cases | | | 1-0c37ef45 |
| Show the statistics of a retired game | FR-008 | accepted | The game is listed with its title and without a link to play | spec.md#edge-cases | | | 1-0c37ef45 |
| Report the same settlement three times | FR-009 | accepted | The number of sessions rises by 1 | spec.md#edge-cases | | | 1-c879df28 |
| Settle a session while the statistics are rebuilt | FR-010 | accepted | The session is counted once, whether the rebuild has read it already or not | spec.md#edge-cases | | | 1-58f4525b |
| Finish a 51st tournament | FR-011 | accepted | 50 entries on 5 pages. The oldest of the 51 is not shown | spec.md#edge-cases | | | 1-eb1ff49d |
| Enter a tournament without a valid attempt | FR-011 | accepted | The tournament is not in the history of this player, and the number of ranked participants does not include them | spec.md#edge-cases | | | 1-eb1ff49d |
| Finish a tournament at 00:00 UTC on 27 December | FR-011 | accepted | The history shows 26 December | spec.md#edge-cases | | | 1-eb1ff49d |
| Load a profile whose avatar picture is missing | FR-015 | accepted | A neutral picture of the same size. The nickname and all other parts are readable, and nothing moves | spec.md#edge-cases | | | 1-2e186653 |
| Report a settlement after the account was deleted | FR-016 | accepted | The event is consumed without an error, and no row of the player exists afterwards | spec.md#edge-cases | | | 1-fd04aa50 |
