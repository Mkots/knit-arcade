# Edge cases: Tournaments

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| Publish at 09:00 a daily tournament that began at 00:00 of the same day | FR-002 | accepted | Refused with the reason that the window has to begin later. Nothing is visible for players | spec.md#clarifications | | | 1-b9b7babf |
| The first entry and a change of the end arrive at the same time | FR-003 | accepted | Either the new end is in force and the entry belongs to it, or the change is refused and the old end stays. Never an entry with a later change | spec.md#edge-cases | | | 1-b9892c4c |
| Enter at the exact instant of the end | FR-004 | accepted | Refused with `tournament_not_running`. Balance and pool are unchanged. One millisecond earlier the entry is accepted | spec.md#edge-cases | | | 1-900a676a |
| Enter while an administrator has switched entries off | FR-004 | accepted | Refused with `part_closed`, nothing is charged. A participant can still start an attempt | spec.md#edge-cases | | | 1-900a676a |
| Confirm the same entry in two tabs at the same time | FR-005 | accepted | One entry and one debit. Both tabs show the entry | spec.md#edge-cases | | | 1-51391aad |
| Buy an extra attempt one second after the end | FR-006 | accepted | Refused before a charge, and no normal session starts instead | spec.md#edge-cases | | | 1-c82ed082 |
| Start an attempt in the instant in which the closing begins | FR-006 | accepted | Either the attempt is charged before the end and the closing waits for it, or it is refused without a charge | spec.md#edge-cases | | | 1-c82ed082 |
| Settle 300, refund the second attempt, settle 400 | FR-007 | accepted | Tournament score 700 with 2 attempts | spec.md#user-story-1---enter-and-play-for-a-place-priority-p1 | | | 1-2e9f49f0 |
| An attempt charged one second before the end is settled 14 minutes later | FR-012 | accepted | The tournament stays in closing for 14 minutes, the attempt counts, and the places are final at most 60 seconds later | spec.md#user-story-2---receive-a-prize-priority-p1 | | | 1-96a48083 |
| The platform stops between the first and the second prize | FR-015 | accepted | No prize and no final place is visible. After the restart all three prizes are paid once | spec.md#edge-cases | | | 1-97425096 |
| One of three ranked participants is blocked at the finalization | FR-016 | accepted | The tournament is cancelled, and three entries are returned, also that of the blocked participant | spec.md#edge-cases | | | 1-1b082b6d |
| An administrator cancels while the finalization runs | FR-017 | accepted | Either all prizes are paid and cancelling is refused, or all entries are returned and no prize is paid | spec.md#edge-cases | | | 1-0dd61437 |
| A participant deletes the account and the tournament is cancelled | FR-017 | accepted | All other entries are returned. The entry of the deleted account leaves the circulation, and the pool is 0 | spec.md#edge-cases | | | 1-0dd61437 |
| Confirm an entry of 50 after the price was changed to 100 | FR-020 | accepted | Refused with `price_changed`, nothing is charged, and the page shows 100 and asks again | spec.md#edge-cases | | | 1-8c747c38 |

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
