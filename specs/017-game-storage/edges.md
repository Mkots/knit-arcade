# Edge cases: Game storage

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| A document of exactly 65 536 bytes | FR-005 | accepted | It is saved and loaded back with equal content | spec.md#edge-cases | | | 1-f25780a2 |
| A document of 65 537 bytes | FR-005 | accepted | Refused with `storage_too_large`, and the stored document is unchanged | spec.md#edge-cases | | | 1-f25780a2 |
| A document that is a list | FR-005 | accepted | Refused with `invalid_request` | spec.md#edge-cases | | | 1-f25780a2 |
| A document with 33 levels | FR-005 | accepted | Refused with `invalid_request`. One with 32 levels is saved | spec.md#edge-cases | | | 1-f25780a2 |
| Two saves with the same expected revision at the same instant | FR-003 | accepted | One succeeds, the other gets a conflict with the document of the first | spec.md#edge-cases | | | 1-cee3f7dd |
| The first two saves of a player at the same instant | FR-003 | accepted | One gets revision 1, the other a conflict | spec.md#edge-cases | | | 1-cee3f7dd |
| A repeated save after another device has saved | FR-004 | accepted | A conflict with the document of the other device | spec.md#edge-cases | | | 1-217e984f |
| A wrong revision together with an older format | FR-006 | accepted | The answer is `storage_conflict` | spec.md#edge-cases | | | 1-ad579202 |
| A sixth save at the same instant | FR-007 | accepted | Refused with `rate_limited` and a wait of 2 seconds. The fifth one is stored | spec.md#edge-cases | | | 1-d2b5224a |
| A save for a game that was retired | FR-008 | accepted | Refused with `not_found`, and the document is kept. A hidden game can save | spec.md#edge-cases | | | 1-339cdb2e |
| A save after the document was deleted | FR-009 | accepted | A conflict without a document, also when the game saved again in the meantime. Nothing comes back | spec.md#edge-cases | | | 1-28498723 |
| A document that claims a high score | FR-010 | accepted | Balance, XP, quests, achievements, rankings and items are as before | spec.md#edge-cases | | | 1-c2a51a2a |
| A save arrives while the account is being deleted | FR-011 | accepted | Refused, or deleted with the account. Afterwards no document exists | spec.md#edge-cases | | | 1-0f076346 |
