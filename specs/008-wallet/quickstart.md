# Quickstart: Wallet

> Corrections by an administrator and paid sessions need features 023 and 007. Until then, steps 3 and 4 only work with the functions of the module.

## Prepare

```sh
pnpm install
pnpm infra:up
pnpm db:migrate
pnpm dev
```

## Automated checks

| Command | Expected |
|---|---|
| `pnpm --filter @knit-arcade/api test:unit` | The rules of the kinds pass |
| `pnpm test:integration` | Ledger, refill, history, corrections, closing and check pass, also those with simultaneous requests |
| `pnpm test:e2e` | The page of the wallet passes in `desktop` and `phone` |
| `pnpm spec:trace` | Exit 0 |

## By hand

1. Register a player and open `/wallet`. It shows 1000 beads, 0 stitches, one entry "Starting balance", and that nothing here has a money value.
2. Confirm the address with the link from the local mailbox. The balance is 1500. Open the link again: still 1500.
3. Set the balance to 9 beads with corrections, or by paid sessions. The refill is offered. Use it: 500 beads, and the page says when the next one is possible.
4. Start a paid session, open `/wallet` in another tab, and look at the refill. It is refused because of the session or the balance.
5. Filter the history for stitches. Without any, it says that there is nothing yet.
6. Stop PostgreSQL and load the page again. It says that the wallet cannot be read, and shows no number.
7. Try to change the ledger with `psql`:

   ```sql
   update platform.ledger_posting set amount = amount + 1;
   ```

   PostgreSQL refuses it.

## Check of the books

```sql
select currency, sum(amount) from platform.ledger_posting group by currency;
```

Both sums are 0. `select * from platform.ledger_check` has one row for each day, with `difference_count` 0.
