# Quickstart: Leaderboards

> **After implementation.** None of these commands has a result about this feature today.

## Check it with the tests

1. `pnpm infra:up` and `pnpm db:migrate` create the tables `game_best_score` and `game_ranking_fill`.
2. `pnpm --filter @knit-arcade/api test:unit` checks the order and the gaps of a finished season.
3. `pnpm test:integration` compares the ranking with the data, loses the store, and rebuilds 10 000 players within 30 seconds. It needs Docker.
4. `pnpm test:e2e` opens the rankings as a guest and as a player, with a keyboard and at a width of 320 pixels.

Each command ends with the exit code 0.

## Check it by hand

1. Start everything with `pnpm dev`, and open `/rankings` as a guest: the page says that nobody has a place yet, and what leads to one.
2. Play a paid session as a player. After 5 seconds the ranking shows the player on place 1 with the text "You", and the page of the game shows the score.
3. Empty the store with `docker compose exec valkey valkey-cli flushall` and reload at once: the ranking is the same. The log of the API has `season ranking incomplete` and then `season ranking rebuilt`.
4. Stop the store with `docker compose stop valkey` and reload: the ranking is still the same. Start it again with `docker compose start valkey`.
5. Read the source of `/rankings` and of `/rankings?game=` with a slug: only the first one may be listed by search engines, and its canonical address has no parameters.
