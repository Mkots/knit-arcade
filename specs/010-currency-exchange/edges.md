# Edge cases: One-way exchange of stitches into beads

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| Exchange 0, −100, 50, 150 and 100.5 stitches | FR-002 | accepted | Each is refused with `invalid_request`, and nothing changes | spec.md#edge-cases | | | 1-0c450c74 |
| Exchange 100 stitches with a balance of exactly 100 | FR-003 | accepted | The player gets 5 beads and has 0 stitches | spec.md#edge-cases | | | 1-074a058e |
| A purchase takes the stitches between preview and confirmation | FR-003 | accepted | Refused with `insufficient_balance`, and only the purchase took place | spec.md#edge-cases | | | 1-074a058e |
| 10 000 stitches on a new day, then 100 more | FR-004 | accepted | The first succeeds. The second is refused with 0 left and the start of the next day | spec.md#edge-cases | | | 1-6fb9c13b |
| Two exchanges of 6000 stitches at the same time | FR-004 | accepted | One succeeds, the other is refused with 4000 left | spec.md#edge-cases | | | 1-6fb9c13b |
| Exchanges of 10 000 stitches at 23:59:59.999 and at 00:00:00.000 UTC | FR-004 | accepted | Both succeed, each for its own day | spec.md#edge-cases | | | 1-6fb9c13b |
| An exchange of yesterday is repeated today with the same key | FR-006 | accepted | The first result is returned, and the limit of today is unchanged | spec.md#edge-cases | | | 1-5febf018 |
| The answer is lost, and the player closes the dialog and opens it again | FR-015 | accepted | The section offers only the repetition, and the stitches are exchanged once | spec.md#edge-cases | | | 1-076eba87 |
| The same key arrives with 200 instead of 100 stitches | FR-006 | accepted | Refused with `idempotency_conflict`, and the first exchange stays | spec.md#edge-cases | | | 1-5febf018 |
| The confirmation names 6 beads for 100 stitches | FR-007 | accepted | Refused with `quote_outdated` and the 5 beads of the rate in force, and nothing changes | contracts/http-api.md | | | 1-ecf465f1 |
| A player with 99 stitches opens the page | FR-008 | accepted | The section says that 100 are needed, and has no button | spec.md#edge-cases | | | 1-ebc69ad3 |
| The balances cannot be read | FR-008 | accepted | The section says so, and has no button and no number | spec.md#edge-cases | | | 1-ebc69ad3 |
| A blocked player asks for an exchange | FR-010 | accepted | Refused with `account_blocked`, and nothing changes | spec.md#edge-cases | | | 1-f9fb5288 |
| An exchange is repeated after the exchange was switched off | FR-014 | accepted | The first result is returned | spec.md#edge-cases | | | 1-acf89fa9 |
| An exchange is refunded | FR-005 | not applicable | | | An exchange is complete in one step and cannot be undone | | 1-8c3bcb25 |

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
