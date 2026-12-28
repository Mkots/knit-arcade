# Quickstart: Game Server

The first command works as soon as the game and its module are in the repository. Until then, `node tests/browser/src/counter/demo.ts` starts the counter
game of the tests in the same way.

## One game alone

```sh
pnpm --filter @knit-arcade/meteor-rush demo
```

Expected: the address `http://127.0.0.1:4110` is shown within 15 seconds. The page starts a run, shows its result and offers another one. No container runs, and it also works without a network.

## The server without the platform

```sh
pnpm --filter @knit-arcade/game-server test:unit
pnpm --filter @knit-arcade/integration-tests exec vitest run src/game-server
```

Expected: all tests pass. The second command is for a quick look only, because evidence needs the whole suite: `pnpm test:integration`.

## Together with the platform

1. `pnpm infra:up && pnpm db:migrate`, fill in the settings of the Game Server in `.env`, then `pnpm dev`.
2. Sign in, start a game with a stake of 10 and play to the end. Expected: the balance changes by the payout minus 10.
3. Start another one, switch the network of the browser off for 10 seconds and on again. Expected: the game waits and goes on with the same state.
4. Start another one and end the process of the Game Server with `kill -9`. Expected: within 75 seconds the session is refunded, and the balance is as before.
5. Start another one and stop the server with Ctrl+C. Expected: it ends within 10 seconds, and the session is refunded at once.

## In production

```sh
pnpm infra:smoke
```

Expected: `play.knit-arcade.win` has a valid certificate, `/health/ready` answers 200, and a demo session connects.
