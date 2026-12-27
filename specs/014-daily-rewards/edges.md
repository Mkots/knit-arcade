# Edge cases: Daily rewards

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| Ask for the reward of 29 February 2027 | FR-001 | accepted | Refused as an invalid request, nothing is granted, and the calendar of February 2027 has 28 days | spec.md#edge-cases | | | 1-382b671c |
| Claim the 9th one millisecond after the 9th has ended | FR-003 | accepted | Refused with `day_not_available`, nothing is granted, and the 9th is a missed day with its price | spec.md#edge-cases | | | 1-d70ccd22 |
| Claim the same day from two tabs at the same time | FR-004 | accepted | One request gets the reward, the other one `already_received`, and the ledger has one entry | spec.md#edge-cases | | | 1-aa4835e4 |
| Repeat a claim with the same key after midnight | FR-004 | accepted | The first result again, although the day has ended, and nothing more is granted | spec.md#edge-cases | | | 1-aa4835e4 |
| Register on 31 January at 23:00 UTC | FR-005 | accepted | 31 January can be claimed, days 1 to 30 are before the registration, and buying one of them back is refused | spec.md#edge-cases | | | 1-66d766c1 |
| Buy back 31 January on 1 February at 00:00 UTC | FR-006 | accepted | Refused with `day_not_available` and without a debit | spec.md#edge-cases | | | 1-82c5d1e2 |
| Buy back day 7 with 335 stitches | FR-008 | accepted | Refused with `insufficient_balance`, the balance stays 335, and no booster is granted. With 336 stitches it succeeds and 68 are left | spec.md#edge-cases | | | 1-9e55a822 |
| Buy back two days at the same time with stitches for only one | FR-008 | accepted | One day is bought with its reward, the other one is refused, and the balance is never negative | spec.md#edge-cases | | | 1-9e55a822 |
| Grant a bundle with only a booster | FR-012 | accepted | The booster starts, and the ledger has no entry for this bundle | spec.md#edge-cases | | | 1-6535226e |
| Grant the same source key with other content | FR-012 | accepted | The operation of the caller fails, and the first grant stays unchanged | contracts/reward-functions.md#errors | | | 1-6535226e |
| Grant a bundle for a player who was blocked during a session | FR-012 | accepted | Everything in the bundle is granted, and its booster runs while the block lasts | spec.md#edge-cases | | | 1-6535226e |
| Grant an XP booster at the exact end of the active one | FR-014 | accepted | It starts at this instant and lasts 24 hours, without a gap and without an overlap | spec.md#edge-cases | | | 1-337f9fb4 |
| Grant two XP boosters at the same time | FR-014 | accepted | They follow each other, and XP is boosted for exactly 48 hours | spec.md#edge-cases | | | 1-337f9fb4 |
| Grant a loyalty booster after the charge and before the settlement | FR-015 | accepted | The answer for the instant of the charge stays 1000 permille | spec.md#edge-cases | | | 1-40214854 |
| Grant the bundle of a quest after the account was deleted | FR-020 | accepted | The answer is that nothing was granted, nothing is stored, and the caller goes on | spec.md#edge-cases | | | 1-b180a8ad |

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
