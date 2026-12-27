# Quickstart: Shop

**After implementation.** Nothing here works yet.

## Prepare

```sh
pnpm infra:up
pnpm db:migrate
pnpm dev
```

Expected: the web application answers on its local address, and the log of the API has no error.

## Check by hand

1. Open `/shop` as a guest. Expected: the sentence that nothing is for sale, because no item was published yet.
2. Publish the common item of the example in [item-definition.md](./contracts/item-definition.md) through the content management, with a time of sale that has started. Expected: accepted, and visible after loading the shop again with the price 1500.
3. Sign in as a player with fewer stitches. Expected: the number of missing stitches in place of the purchase.
4. Sign in as a player with at least 1500 stitches and buy it. Expected: the confirmation names price and both balances, and afterwards the item is owned and the balance is 1500 lower.
5. Open `/shop?view=collection`. Expected: the item with today's day, and the five starter items.
6. Open the history of the wallet. Expected: one purchase with −1500 stitches and the name of the item.
7. Publish the item with another rarity. Expected: refused with `not_changeable` for the field `rarity`.
8. Withdraw the item. Expected: gone from the shop, still in the collection.

## Tests

```sh
pnpm test:unit
pnpm test:integration
pnpm test:e2e
pnpm exec specknit trace --feature shop
```

Expected: each command exits with 0.
