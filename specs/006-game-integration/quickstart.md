# Quickstart: Game integration

How to check the feature end to end.

## Prepare

```sh
pnpm install
pnpm infra:up
pnpm db:migrate
```

## Automated checks

| Command | Expected |
|---|---|
| `pnpm --filter @knit-arcade/game-protocol test:unit` | The schemas accept each example of the contract and refuse each broken one |
| `pnpm test:contract` | Relay, limits, lifecycle, purchases, saved games, progress and preferences pass between the SDK and the host |
| `pnpm test:e2e` | The counter game of the tests plays, buys and is closed in a real browser, on `desktop` and `phone` |
| `pnpm check` | Exit code 0 |

## By hand

1. Run `pnpm dev`, sign in and open the page of the sandbox game. Choose a stake of 10. The game loads, and only then the balance falls by 10.
2. Send a command in the sandbox. The view changes.
3. Let the sandbox lose, and ask for a continue. The confirmation shows the price outside of the frame. Press Escape: nothing is charged, and the sandbox shows `cancelled`.
4. Reload the page during a session. The same session goes on, and the balance is unchanged.
5. Open the address of the play page in a new private window. You get to the page of the game. For a game that is only in the file with manifests, the demo opens instead.
6. Play a demo without an account. Save, load and end it. The network panel shows no request about sessions, storage or purchases to the platform.
7. Press Tab until the game has the focus, and open the same session in another tab. In the first tab the focus is on the heading of the message.
8. Change theme and sound during a game. The sandbox shows the new values.
9. List the progress in the sandbox, then end a paid session. Within 10 seconds the sandbox shows the new progress without asking.
