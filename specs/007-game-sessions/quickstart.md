# Quickstart: Game Sessions

> **State**: built. Stitches, XP and tournaments follow with their features.

## Check without the Game Server

1. `pnpm infra:up` and `pnpm db:migrate`. Expected: the migration for game sessions and the one for the outbox are applied.
2. `pnpm test:unit`. Expected: rules, tickets and settings pass.
3. `pnpm test:integration`. Expected: the suites `game-sessions` and `outbox` pass. A program in the test sends the reports.

## Check in a browser

1. Create the keys: `pnpm tickets:keys`. It prints `TICKET_PRIVATE_KEY`, `TICKET_KEY_ID` and `TICKET_PUBLIC_KEYS`. Put them and a random
   `GAME_SERVER_CREDENTIAL` into `.env`.
2. `pnpm dev`. Expected: web, Platform API, Game Server and the games run.
3. Sign in, open a game and start it with a stake of 50. Expected: the balance falls from 1000 to 950.
4. Finish the game. Expected: the result shows the payout within 3 seconds, with stitches and XP as soon as 009 and 011 exist, and `/sessions` lists it first.
5. Start again, and stop the Game Server with `kill -9`. Expected: after at most 75 seconds the session is refunded, and the balance is the one before the start.
6. Start again and close the tab. Expected: after about 60 seconds the session is settled as `abandoned`, and not refunded.
7. Sign out and play a demo. Expected: `select count(*) from platform.game_session` gives the same number before and after.

## Everything

`pnpm verify`. Expected: all suites pass, and the gate has evidence for each requirement of this feature.
