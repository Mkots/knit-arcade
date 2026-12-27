# Quickstart: Loyalty

> **State**: the automated part works. Nobody has gone through the part by hand yet.

## Automated

| Command | Expected |
|---|---|
| `pnpm test:unit` | The calculation passes, among others 123 stitches for the example of the [economy](../../docs/design/economy.md#order-of-calculation-at-a-settlement) |
| `pnpm test:integration` | Settlement, tournament, correction and the API pass |
| `pnpm test:e2e` | The page passes in `desktop` and `phone` |
| `pnpm exec specknit trace --feature loyalty` | Exit 0 |

## By hand

1. `pnpm infra:up`, `pnpm db:migrate`, then start the applications with `pnpm dev`.
2. Register, and play a paid session with a stake of 20 to its end. The result shows 20 stitches for the spend and 50 for the active day.
3. Open `/loyalty`. The list has two grants with their calculation, and the active day of today is marked as granted.
4. Play a second session. Only the spend adds stitches.
5. Compare the sum of the list with the stitches in `/wallet`. They are equal if no other reward was received.
6. Sign out and open `/loyalty`. The page asks to sign in.

The turn of a month cannot be waited for. The integration tests set the clock.
