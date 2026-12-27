# Edge cases: Wallet

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| Two debits of 50 beads at the same time with a balance of 50 | FR-004 | accepted | One succeeds, the other is refused with `insufficient_balance`, and the balance is 0 | spec.md#edge-cases | | | 1-8a247bfc |
| An escrow with 100 beads should pay 101 | FR-004 | accepted | The payment is refused, and escrow and player are unchanged | spec.md#edge-cases | | | 1-8a247bfc |
| The key of a stake arrives twice at the same time | FR-007 | accepted | One transaction exists, and both calls return it | spec.md#edge-cases | | | 1-22965206 |
| The key of a stake of 20 beads arrives again with 50 beads | FR-007 | accepted | Refused with `idempotency_conflict`, and the first transaction is unchanged | contracts/ledger.md#errors | | | 1-22965206 |
| The process stops after the debit and before the commit | FR-006 | accepted | Neither a transaction nor a changed balance exists, and the repetition debits once | spec.md#edge-cases | | | 1-799710d9 |
| An operation is worth 0 beads | FR-003 | accepted | The ledger refuses it, and no transaction exists | contracts/ledger.md#post | | | 1-6547b852 |
| The address is confirmed twice at the same time | FR-009 | accepted | One bonus of 500 beads | spec.md#edge-cases | | | 1-db69a650 |
| Refill with 9, with 10 and with 0 beads | FR-010 | accepted | 500 beads, refused because of the balance, 500 beads | spec.md#edge-cases | | | 2-d60967e7 |
| With 10 beads, a refill and a stake of 10 at the same time | FR-010 | accepted | The session starts, the balance is 0, and the refill is refused in either order | spec.md#edge-cases | | | 2-d60967e7 |
| Refill at 23:59:59.999 and at 00:00:00.000 UTC | FR-011 | accepted | Both succeed, each for its own day | spec.md#edge-cases | | | 1-a5f9ca4d |
| Two refills at the same time with different keys | FR-011 | accepted | One succeeds, the other is refused with `refill_used_today` and the start of the next day | spec.md#edge-cases | | | 1-a5f9ca4d |
| The wallet cannot be read | FR-012 | accepted | The section says so, offers another try and shows no number | spec.md#edge-cases | | | 1-a69d4d4a |
| A new transaction appears between the first and the second page | FR-013 | accepted | The second page has exactly the entries that follow the first one | spec.md#edge-cases | | | 1-a2c3055c |
| An exchange is the last of 50 transactions on a page of an administrator | FR-016 | accepted | Both amounts are on this page, and the next one starts with the transaction before | spec.md#edge-cases | | | 1-5a78ebba |
| A correction of −301 beads with a balance of 300 | FR-015 | accepted | Refused with `insufficient_balance`, and the balance is still 300 | spec.md#edge-cases | | | 1-68c549fd |
| A payout arrives for a deleted account | FR-017 | accepted | Refused with `wallet_closed`, and both balances are still 0 | contracts/ledger.md#errors | | | 1-5c8594d1 |
| A balance of half a bead | FR-001 | not applicable | | | Only whole amounts exist, and every calculation rounds before it reaches the ledger | | 1-9f05a2e5 |
| A session is refunded after a refill during this session | FR-010 | not applicable | | | An open paid session excludes the refill | | 2-d60967e7 |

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
