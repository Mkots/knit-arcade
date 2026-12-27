# Scenarios: Shop

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What visitors, players, administrators and other features observe, and which tests show it. The second table has the edge cases of [edges.md](./edges.md).

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A published item has all its parts | success | yes | FR-001 | contracts/item-definition.md | test:shop/fr-001 |  | no |
| The price follows from the rarity | success | yes | FR-002 |  | test:shop/fr-002 |  | no |
| Only published items within their time are for sale | success | yes | FR-003 | contracts/http-api.md | test:shop/fr-003 |  | no |
| A player filters the shop and sees what they can afford | success | yes | FR-004 | contracts/http-api.md | test:shop/fr-004 |  | no |
| A guest sees prices and the offer to sign in | authorization | yes | FR-004 | contracts/http-api.md | test:shop/fr-004-guest |  | no |
| Nothing is for sale | empty | yes | FR-004 | contracts/http-api.md | test:shop/fr-004-empty |  | no |
| A slow shop shows a placeholder | loading | yes | FR-004 |  | test:shop/fr-004-loading |  | no |
| An item that is not for sale cannot be bought | validation | yes | FR-005 | contracts/http-api.md | test:shop/fr-005 |  | no |
| A purchase moves stitches and item together | success | yes | FR-006 | contracts/http-api.md | test:shop/fr-006 |  | no |
| Guests, blocked players and players with too few stitches are refused | authorization | yes | FR-006 | contracts/http-api.md | test:shop/fr-006-refused |  | no |
| A repeated purchase is paid once | success | yes | FR-007 | contracts/http-api.md | test:shop/fr-007 |  | no |
| A price that is no longer valid is refused | validation | yes | FR-008 | contracts/http-api.md | test:shop/fr-008 |  | no |
| A grant gives the item or 500 stitches | success | yes | FR-009 |  | test:shop/fr-009 |  | no |
| An owned item cannot be bought again | validation | yes | FR-010 | contracts/http-api.md | test:shop/fr-010 |  | no |
| The collection shows day and origin of each item | success | yes | FR-011 | contracts/http-api.md | test:shop/fr-011 |  | no |
| The starter set belongs to everybody | success | yes | FR-012 | contracts/http-api.md | test:shop/fr-012 |  | no |
| A withdrawn item stays with its owner | success | yes | FR-013 | contracts/http-api.md | test:shop/fr-013 |  | no |
| A wrong definition is refused with every reason | validation | yes | FR-014 | contracts/item-definition.md | test:shop/fr-014 |  | no |
| The confirmation shows price and both balances | success | yes | FR-015 | contracts/http-api.md | test:shop/fr-015 |  | no |
| A refused purchase says what the player can do | validation | yes | FR-015 | contracts/http-api.md | test:shop/fr-015-refused |  | no |
| A purchase works with the keyboard alone | keyboard | yes | FR-016 |  | test:shop/fr-016 |  | no |
| A purchase works at 320 pixels | mobile | yes | FR-016 |  | test:shop/fr-016-mobile | phone | no |
| Export contains the items, and deletion removes them | success | yes | FR-017 |  | test:shop/fr-017 |  | no |
| Purchases are switched off, and everything else works | validation | yes | FR-018 | contracts/http-api.md | test:shop/fr-018 |  | no |
| Twelve level items exist without a publication | success | yes | FR-019 |  | test:shop/fr-019 |  | no |
| Twenty simultaneous purchases give one item and one debit | success | yes | SC-001 | contracts/http-api.md | test:shop/sc-001 |  | no |
| Balance and collection agree after random sequences | success | yes | SC-002 |  | test:shop/sc-002 |  | no |
| No purchase touches beads | success | yes | SC-003 | contracts/http-api.md | test:shop/sc-003 |  | no |

## Edge cases

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| Buy an item at the exact end of its time of sale | boundary | yes | FR-005 |  | test:shop/fr-005-end | | no |
| Buy a common item with exactly 1500 stitches | boundary | yes | FR-006 |  | test:shop/fr-006-exact | | no |
| Buy two different common items at the same time with 1500 stitches | concurrency | yes | FR-006 |  | test:shop/fr-006-two | | no |
| Repeat a purchase after its time of sale has ended | retry | yes | FR-007 |  | test:shop/fr-007-ended | | no |
| Use the operation of a purchase for another item | retry | yes | FR-007 |  | test:shop/fr-007-conflict | | no |
| Repeat a refused purchase after the missing stitches arrived | retry | yes | FR-007 |  | test:shop/fr-007-again | | no |
| Repeat a grant that gave the item | retry | yes | FR-009 |  | test:shop/fr-009-given | | no |
| Repeat a grant that was compensated | retry | yes | FR-009 |  | test:shop/fr-009-compensated | | no |
| Grant an item of the starter set | boundary | yes | FR-009 |  | test:shop/fr-009-starter | | no |
| Grant an item that was never accepted | boundary | yes | FR-009 |  | test:shop/fr-009-unknown | | no |
| Commit a purchase before a simultaneous grant of the same item | concurrency | yes | FR-010 |  | test:shop/fr-010-bought | | no |
| Commit a grant before a simultaneous purchase of the same item | concurrency | yes | FR-010 |  | test:shop/fr-010-granted | | no |
| Withdraw an item of the starter set | boundary | yes | FR-012 | contracts/item-definition.md | test:shop/fr-012-withdraw | | no |
| Publish the version in force with another text | boundary | yes | FR-014 | contracts/item-definition.md | test:shop/fr-014-version | | no |
| Switch purchases off while one is processed | concurrency | yes | FR-018 |  | test:shop/fr-018-running | | no |
