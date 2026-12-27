# Quickstart: Check Memory Grid

**After implementation.** Nothing of this exists yet. Paths and names are those of the [plan](./plan.md).

## 1. The rules

```sh
pnpm --filter @knit-arcade/memory-grid-server test:unit
pnpm --filter @knit-arcade/memory-grid test:unit
```

Expected: all tests pass, among them the shared tests of game-server for modules and 1000 generated attempts.

## 2. The game alone

Stop everything else, also Docker. Then:

```sh
pnpm --filter @knit-arcade/memory-grid demo
```

Open the address that the command prints.

| Do | Expect |
|---|---|
| Look at the start | 16 closed cards, 10 mismatches left, 180 seconds |
| Open two different cards | Both stay visible, 9 mismatches left |
| Select one of them again | Nothing changes |
| Open a third card | The two are closed, the third is visible |
| Put the mouse away and finish the attempt with Tab, the arrow keys and Enter | The result shows the score with its parts |
| Make 10 mismatches in another attempt | Defeat at once, without an offer to buy something |
| Wait for 180 seconds in a third one | Defeat with the pairs that were found |
| Ask for another attempt | A new board |
| Look at the messages in the developer tools of the browser | No closed card has a motif |

## 3. The demo on the platform

```sh
pnpm infra:up && pnpm db:migrate && pnpm dev
```

Open `http://localhost:3000/games/memory-grid` as a guest and choose the demo. As long as the game is only in the file of games, open `/play/memory-grid` instead. Expected: the same game. Change theme, sound and motion on the platform: the game follows without a new
start. The progress says that an account is needed.

## 4. A paid session

This needs game-sessions and wallet. Sign in, choose a stake of 10, and make 10 mismatches. Expected: the offer says that at most 400 can be reached. After the confirmation on the platform
3 more mismatches are allowed, and the board is the same. Cut the network for 20 seconds: the board is closed and then goes on with the same remaining time.

## 5. By ear

Start a screen reader and look away from the screen. Expected: each opened card is announced with its position and motif, each pair and mismatch with the numbers that are left.

## 6. Everything

```sh
pnpm test:e2e
pnpm check
pnpm exec specknit trace --feature memory-grid
```

Expected: all pass.
