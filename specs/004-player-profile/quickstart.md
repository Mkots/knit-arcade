# Quickstart: Player Profile

Step 4 needs paid sessions (007). The level and the achievements are not real before 011 and 012.

## Prepare

```sh
pnpm infra:up
pnpm db:migrate
pnpm dev
```

Expected: the web application answers on its local address, and the log of the API has no error.

## Check by hand

1. Open `/profile` as a guest. Expected: the explanation with two links. Register from there. Expected: back on `/profile`, with the default avatar, frame and background of the starter set, and three avatars to choose from.
2. Choose another avatar without saving, and open `/players/<nickname>` in a private window. Expected: the default avatar.
3. Save and load the private window again. Expected: the new avatar, level 1, and a sentence for each empty list.
4. Finish one paid session of a game and load again after 10 seconds. Expected: the game with 1 session, its score and its performance.
5. Open the address in capital letters. Expected: the same page.
6. Open `/players/Nobody0000`. Expected: status 404 and the neutral page. Block the player and compare: the page is the same.

## Rebuild the statistics

```sh
pnpm --filter @knit-arcade/api statistics:rebuild
```

Expected: one line with the number of players and sessions, exit code 0, and unchanged profiles. With `--account <id>` it rebuilds one player.

## Tests

```sh
pnpm test:unit
pnpm test:integration
pnpm test:e2e
pnpm exec specknit trace --feature player-profile
```

Expected: each command exits with 0.
