# Research: Shop

The feature needs no new library, so no documentation of one was looked up. The behaviour of unique keys, row locks and `insert … on conflict` in PostgreSQL is taken from general knowledge, and the integration tests check it with two connections.

## What decides who owns an item

**Decision**: the primary key `(account_id, item_id)`.

**Rationale**: a purchase and a grant use different paths and different keys. Only a constraint that both meet decides in every order.

**Alternatives**: a lock on the account is enough for two purchases, but that relies on every caller taking the lock. A check before the insert alone leaves a gap without it.

## Order of debit and item

**Decision**: lock account and wallet, check the ownership and the balance, post the debit, then insert the item. If the insert still finds a row, the whole transaction is rolled back and answered as `already_owned`.

**Rationale**: the wallet comes before everything else in the common order of locks. Purchases and grants of one player follow each other, so both checks are exact. The constraint protects against a caller that forgot a lock.

**Alternatives**: the item first and the debit after it breaks the order of locks, and two transactions could wait for each other.

## Repetition of a purchase

**Decision**: the row of the owned item holds the operation, the price and the balance after the purchase.

**Rationale**: a success creates exactly one such row, and items are never lost, so the first answer can be given again at any time. No common table for operations is needed.

**Alternatives**: a table with stored answers for each key. It would also store refusals, and a player who got the missing stitches would hear the old answer again.

## The price in the request

**Decision**: the browser sends the price that it showed.

**Rationale**: prices are code and change with a release, while pages stay open. Without this check a player could pay more than they confirmed.

**Alternatives**: a quote with an identifier and an end. It needs a table for something that happens a few times a year.

## Prices and items of the platform in the code

**Decision**: prices are constants of one file. The 17 first items are `shipped` definitions.

**Rationale**: administrators must not enter amounts. Shipped definitions exist before the content management runs for the first time, pass the same checks as any other, and never replace a later version. This way belongs to the contract of content-management.

**Alternatives**: writing the items in a migration. They would be unknown to the versions of content-management, and their first change would look like a new document.

## Assumptions

- `lockWallets`, `balances` and `post` behave as in the [contract of the ledger](../008-wallet/contracts/ledger.md).
- Definitions arrive as in the [contract of publications](../023-content-management/contracts/publications.md), and `MEDIA_PUBLIC_URL` is the setting of game-catalog.
- `requirePartOpen` can be asked for the page as well, and its refusal is turned into `open: false`.
