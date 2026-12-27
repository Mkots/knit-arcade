# Quickstart: Check Meteor Rush

Everything but the paid session in step 4 can be checked. Paths and names are those of the [plan](./plan.md).

## 1. The rules

```sh
pnpm --filter @knit-arcade/meteor-rush-server test
```

Expected: all tests pass, among them the shared tests of game-server for modules, 1000 seeds with the best score, 1000 random runs, and the medians of the three reference players.

## 2. The game alone

Stop everything else, also Docker. Then:

```sh
pnpm --filter @knit-arcade/meteor-rush demo
```

Open the address that the command prints.

| Do | Expect |
|---|---|
| Look at the start | The controls are explained, 3 lives, 120 seconds, score 0 |
| Hold the left arrow key, then release it | The ship moves left and stops |
| Move the mouse over the field | The ship follows |
| Touch a meteor | 2 lives, and the ship is protected for a moment |
| Collect a star | 50 points more |
| Lose all lives | The result, "does not count", and no offer to buy something |
| Start another run | 0 seconds, score 0, other meteors |
| Open the address of the game itself instead of the page around it | "Open this game in the arcade" |

## 3. The demo on the platform

```sh
pnpm infra:up && pnpm db:migrate && pnpm dev
```

Open `http://localhost:3000/play/meteor-rush` as a guest. Expected: the same game. Change theme, sound and motion on the platform: the game follows within a second and the run goes on.

## 4. A paid session

This needs game-sessions and wallet. Sign in, choose a stake of 10 and lose all lives in the first minute. Expected: the offer names the score and the highest score that is left. After the confirmation on the platform the run
goes on with 1 life at the same second. After the end, an extra attempt starts a new run in the same frame. Cut the network for 20 seconds: "Paused", and then the run goes on where it was.

## 5. On a phone

Open the game on a phone, upright and sideways. Expected: the whole field is visible, the ship follows the finger, and the page does not scroll.

## 6. Everything

```sh
pnpm test:e2e
pnpm check
pnpm exec specknit trace --feature meteor-rush
```

Expected: all pass.
