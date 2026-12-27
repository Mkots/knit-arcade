# Edge cases: Shop

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What is decided about edge cases. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.
All results were chosen by the design. No person has confirmed them yet.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| Buy an item at the exact end of its time of sale | FR-005 | accepted | Refused with `item_not_for_sale`, without a debit. One millisecond earlier the purchase succeeds | spec.md#edge-cases | | | 1-0de1d83c |
| Buy a common item with exactly 1500 stitches | FR-006 | accepted | The purchase succeeds and leaves 0 stitches | spec.md#edge-cases | | | 1-1691d7ce |
| Buy two different common items at the same time with 1500 stitches | FR-006 | accepted | One succeeds. The other one is refused with `insufficient_balance` and 1500 missing stitches | spec.md#edge-cases | | | 1-1691d7ce |
| Repeat a purchase after its time of sale has ended | FR-007 | accepted | The first answer with the header of a repetition, and still one debit | spec.md#edge-cases | | | 1-821bfdc0 |
| Use the operation of a purchase for another item | FR-007 | accepted | Refused with `idempotency_conflict`. Nothing changes | spec.md#edge-cases | | | 1-821bfdc0 |
| Repeat a refused purchase after the missing stitches arrived | FR-007 | accepted | The purchase succeeds with the same operation | spec.md#clarifications | | | 1-821bfdc0 |
| Repeat a grant that gave the item | FR-009 | accepted | The first outcome "granted". No compensation, although the player owns the item now | spec.md#edge-cases | | | 1-39be6833 |
| Repeat a grant that was compensated | FR-009 | accepted | The first outcome "compensated", and 500 stitches in total | spec.md#edge-cases | | | 1-39be6833 |
| Grant an item of the starter set | FR-009 | accepted | 500 stitches, and no new row in the collection | spec.md#edge-cases | | | 1-39be6833 |
| Grant an item that was never accepted | FR-009 | accepted | The operation around it fails as a whole. Beads that it granted in the same transaction are not booked | spec.md#edge-cases | | | 1-39be6833 |
| Commit a purchase before a simultaneous grant of the same item | FR-010 | accepted | The item is owned once and paid once, and the grant gives 500 stitches | spec.md#edge-cases | | | 1-9ad1e4d1 |
| Commit a grant before a simultaneous purchase of the same item | FR-010 | accepted | The item is owned once. The purchase is refused with `already_owned`, without a debit | spec.md#edge-cases | | | 1-9ad1e4d1 |
| Withdraw an item of the starter set | FR-012 | accepted | The publication is refused with a reason, and everybody still owns the item | spec.md#edge-cases | | | 1-1e7759a3 |
| Publish the version in force with another text | FR-014 | accepted | Refused with the number of the version in force. The text for players is unchanged | spec.md#edge-cases | | | 1-43ab6303 |
| Switch purchases off while one is processed | FR-018 | accepted | The running purchase is completed. The next one is refused with `part_closed`, without a debit | spec.md#edge-cases | | | 1-10f54d3c |
