# Edge cases: Content Management and Administration

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| A signed-in player opens the CMS with the cookie of the platform | FR-001 | accepted | The sign-in of the CMS is shown, and a direct request for documents answers 401 or 403 | spec.md#edge-cases | | | 1-1f99cf67 |
| The password is wrong 5 times in a row and right the sixth time | FR-002 | accepted | The sixth sign-in is refused with the same text as the others. The right password works again 15 minutes after the fifth attempt | spec.md#fr-002-sign-in-of-administrators | | | 1-7e3408f4 |
| An administrator is deactivated and sends a request with the old sign-in | FR-003 | accepted | The request is refused and changes nothing | spec.md#edge-cases | | | 1-f6dd8c4e |
| Two owners deactivate each other at the same time | FR-006 | accepted | Exactly one deactivation succeeds, and one active owner stays | spec.md#edge-cases | | | 1-68c8745c |
| Two administrators save on top of version 3 | FR-008 | accepted | The first save becomes version 4. The second one is refused, names the first administrator and the time, and its input stays in the form | spec.md#edge-cases | | | 1-59eafa1a |
| The answer to version 4 is lost and version 4 is sent again | FR-010 | accepted | The second answer is equal to the first one, and the document was applied once | contracts/publications.md#publish-or-withdraw-a-version | | | 1-3bc6d815 |
| Version 5 is accepted before the scheduled version 4 is due | FR-011 | accepted | Version 4 is never sent, its publication says outdated, and version 5 stays in force | spec.md#edge-cases | | | 1-57cdb6d4 |
| A publication is scheduled for 18:00 and the CMS is off until 18:10 | FR-011 | accepted | It is in force by 18:11 | spec.md#edge-cases | | | 1-57cdb6d4 |
| The administrator of a schedule is deactivated before it is due | FR-011 | accepted | Nothing is sent, and the document says that the right is missing | spec.md#clarifications | | | 1-57cdb6d4 |
| The proof for an adjustment of 500 beads is sent with an amount of 5000 | FR-014 | accepted | 401 `invalid_proof`, and the balance is unchanged | contracts/publications.md#proof | | | 1-32227b32 |
| The same adjustment arrives twice at the same time | FR-015 | accepted | Both answers are equal, and the ledger has one transaction | contracts/admin-api.md#commands | | | 1-8501a088 |
| Paid sessions are switched off while one is running | FR-018 | accepted | The running one is settled with its payout. A new start is refused with `part_closed` and without a charge | spec.md#user-story-5---stop-a-part-of-the-arcade-priority-p2 | | | 1-e4b3f000 |
| A text file is uploaded as banner.png | FR-019 | accepted | The upload is refused, and nothing is stored | spec.md#edge-cases | | | 1-52499297 |
| The picture of a banner in force is deleted | FR-019 | accepted | The deletion is refused and names the banner | spec.md#edge-cases | | | 1-52499297 |
| The transaction of an adjustment fails after the ledger was written | FR-020 | accepted | Neither the adjustment nor an audit entry exists, and the same command again succeeds once | contracts/admin-api.md#commands | | | 1-044cde14 |
| An account with a block and an adjustment is deleted | FR-021 | accepted | Both entries stay with action, amount, time and administrator. Their reasons are gone, and the audit says so | spec.md#edge-cases | | | 1-7169a7c2 |
| The deletion of an account fails after the reasons were erased | FR-021 | accepted | The account exists, and all reasons are unchanged | spec.md#edge-cases | | | 1-7169a7c2 |
| The answer to version 4 is lost and version 5 is published and refused | FR-009 | accepted | Version 5 waits until version 4 is answered. At the end the document says that version 4 is accepted and version 5 refused | spec.md#edge-cases | | | 1-0c1da149 |
| A scheduled publication was accepted and every answer is lost for 24 hours | FR-011 | accepted | The document says failed at first, and accepted as soon as the platform answers again | spec.md#edge-cases | | | 1-57cdb6d4 |
| A shipped item is taken over and published with a new name only | FR-012 | accepted | It is accepted, and its picture is the same as before | spec.md#edge-cases | | | 1-ff45ebfe |
| The cancelling of a tournament is not possible for the moment and is repeated with the same key | FR-015 | accepted | The first answer is 503 `unavailable` and leaves no trace. The repetition cancels the tournament once | spec.md#edge-cases | | | 1-8501a088 |
| An exchange lies at the border of a page with 50 transactions | FR-017 | accepted | Both movements are on the same page, and no transaction is missing or twice | spec.md#edge-cases | | | 1-094c5f99 |
| The picture of a withdrawn item is deleted | FR-019 | accepted | The deletion is refused and names the item | spec.md#edge-cases | | | 1-52499297 |
| A picture is 639 pixels wide | FR-022 | accepted | It is stored without a smaller version | spec.md#edge-cases | | | 1-8784a445 |
| A picture is cut off behind its header | FR-022 | accepted | The upload is refused, and nothing is stored | spec.md#edge-cases | | | 1-8784a445 |
| A phone shows a picture without a smaller version | FR-023 | accepted | It loads the picture itself | spec.md#edge-cases | | | 1-b59ac185 |
| Version 3 arrives after version 4 was accepted and is refused | FR-020 | accepted | The audit has an entry with the result `version_outdated` | spec.md#edge-cases | | | 1-044cde14 |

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
