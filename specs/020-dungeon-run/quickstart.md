# Quickstart: Dungeon Run

The part "On the platform" needs paid sessions and saved games, and does not work yet.

## Rules

```sh
pnpm --filter @knit-arcade/dungeon-run-server test:unit
```

Expected: all tests pass, among them those for 50 000 floors and 3000 runs of the reference players.

## The game alone

```sh
pnpm --filter @knit-arcade/dungeon-run demo
```

1. Open `http://127.0.0.1:4110`. Expected: the tutorial, then floor 1 with 10 health. No container runs.
2. Walk into a wall. Expected: "There is a wall", and the number of turns stays.
3. Finish a run with the keyboard. Expected: the end screen explains the score, for example `240 + 120 + 0 = 360`.
4. Start another one, and play it with the buttons only. Expected: it works without looking at the picture.
5. Set the browser to a width of 320 pixels. Expected: the floor, the state and the buttons are visible without scrolling sideways.

## On the platform

Needs game-sessions, wallet, game-storage and game-integration.

1. Sign in and start a paid run. Lose all health. Expected: a continue is offered. Buy it. Expected: the hero stands on the same cell with 5 health and nothing next to it.
2. Finish, and buy another attempt. Expected: a new run in the same frame.
3. Open the game in another browser with the same account. Expected: the journal shows both runs and the colour of the hero.

## Browser tests

```sh
pnpm test:e2e
```

Expected: `tests/e2e/src/dungeon-run/` passes in `desktop` and `phone`.
