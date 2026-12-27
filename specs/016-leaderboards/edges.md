# Edge cases: Leaderboards

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| Two players reach 500 XP in the same millisecond | FR-001 | accepted | The one with the lower account identifier is ahead, on every reading and after a rebuild | spec.md#edge-cases | | | 1-f775dac4 |
| The own places 100 and 101 | FR-003 | accepted | Place 100 is marked in the list without a second one. Place 101 is shown with the places 99 to 103 | spec.md#edge-cases | | | 1-0c9751cb |
| The own place is the last of 130 | FR-003 | accepted | The places 128 to 130 are shown | spec.md#edge-cases | | | 1-0c9751cb |
| All stored rankings are lost while XP is awarded | FR-008 | accepted | The ranking is complete again without help and contains the XP that was awarded meanwhile | spec.md#edge-cases | | | 1-3854cfd3 |
| Only the sorted entries of a season are lost | FR-008 | accepted | The loss is noticed at the next reading, which is correct, and the ranking is rebuilt | spec.md#edge-cases | | | 1-3854cfd3 |
| All rankings are lost and an award is applied before the next reading | FR-009 | accepted | The next reading shows all players with their places, not only the one with the award | spec.md#edge-cases | | | 1-5623829c |
| The rankings are lost between two pages of a rebuild | FR-008 | accepted | The unfinished ranking is never shown, and a complete one follows without help | spec.md#edge-cases | | | 1-3854cfd3 |
| The first fill stops after half of the sessions | FR-006 | accepted | After the next start the best scores of all earlier sessions of the season are there, also if an event wrote one before | spec.md#edge-cases | | | 1-9293be12 |
| An account is deleted before its old scores are taken over | FR-017 | accepted | No score of this account is stored | spec.md#edge-cases | | | 1-5c3757b7 |
| The store cannot be reached for 60 seconds | FR-009 | accepted | First places and own place are shown correctly all the time | spec.md#edge-cases | | | 1-5623829c |
| The report about 300 XP arrives after the one about 400 XP | FR-007 | accepted | The entry shows 400 XP | spec.md#edge-cases | | | 1-e69c629a |
| A best score of 900 is reached a second time | FR-005 | accepted | The entry keeps the earlier settlement and its place before a player who reached 900 between both | spec.md#edge-cases | | | 1-0d9bcf42 |
| A session is abandoned with a score of 40 | FR-006 | accepted | The score of 40 is in the ranking. A refunded session with 900 is not | spec.md#edge-cases | | | 1-9293be12 |
| A session charged on 31 January is settled on 1 February | FR-006 | accepted | The score is in the ranking of January and not in that of February | spec.md#edge-cases | | | 1-9293be12 |
| The ranking of a hidden game is opened | FR-005 | accepted | The answer is that it was not found | spec.md#edge-cases | | | 1-0d9bcf42 |
| A block of one hour ends without a report | FR-011 | accepted | The player is back on the place of their XP within 5 seconds | spec.md#edge-cases | | | 1-935a46fb |
| The ranking of January is read at 00:05 on 1 February | FR-012 | accepted | It has the state provisional and still follows late settlements. The ranking without a season is that of February and empty | spec.md#edge-cases | | | 1-7f41adbb |
| A player of the first 100 of a finished season is deleted | FR-013 | accepted | The place shows Former player without level, XP and link, and no other place changes | spec.md#edge-cases | | | 1-f605aad8 |
| The seasons 2026-13, 1999-01 and the next month are asked for | FR-013 | accepted | Each answer is that the season was not found | spec.md#edge-cases | | | 1-f605aad8 |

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
