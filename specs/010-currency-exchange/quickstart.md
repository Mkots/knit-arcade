# Quickstart: Currency Exchange

> Step 6 works as soon as content management has the switch (FR-014).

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
| `pnpm test:unit` | The rules pass |
| `pnpm test:integration` | Exchange, limit, repetition and simultaneous requests pass |
| `pnpm test:e2e` | The section passes in `desktop` and `phone` |
| `pnpm exec specknit trace --feature currency-exchange` | Exit 0 |

## By hand

1. Give a player 2000 stitches with a correction, and open `/wallet`. The section shows 5 beads for 100 stitches, 10 000 left today, and 2000 as the largest amount.
2. Choose 500. The preview says 25 beads, and both balances afterwards. It feels immediate.
3. Read the comparison: a common item costs 1500 stitches, which are 75 beads here.
4. Confirm. The dialog says that it cannot be undone. Afterwards both balances and the history have changed, and 9500 are left today.
5. Do the same with the keyboard alone, and in a window of 320 pixels.
6. Switch the exchange off in the CMS, wait 5 seconds and load the page again. The section says so, and has no button.
7. Stop the connection of the browser right after confirming, close the dialog and open the section again. It says that the result is not known and offers only the repetition. Afterwards the stitches were exchanged once.
8. Use up the limit with a richer player. The section shows when it starts again, in local time and in UTC.
