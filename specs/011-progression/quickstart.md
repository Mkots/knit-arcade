# Quickstart: XP and levels of a season with their rewards

XP from quests and achievements need 013 and 012, and those from tournaments 021. Everything else works.

## Check it with the tests

1. `pnpm infra:up` and `pnpm db:migrate` create the tables `season_progress`, `xp_award`, `level_reward` and `level_track`.
2. `pnpm --filter @knit-arcade/api test:unit` checks thresholds, amounts and tracks.
3. `pnpm test:integration` awards XP from every source, also twice and at the same time. It prints the seed of the generated sequences. It needs Docker.
4. `pnpm test:e2e` opens the page as a player, as a guest, with a keyboard and as a phone.

Each command ends with the exit code 0.

## Check it by hand

1. Start everything with `pnpm dev`, register a player, and open `/progress`: level 1, 0 of 200 XP, and what gives XP.
2. Play a paid session with a stake of 100. Its result names 100 XP and 50 XP for the active day. The page shows 150 of 200 XP.
3. Play a second one with the same stake. The result names 100 XP and level 2 with 50 beads. `/wallet` shows a `level_reward` of 50.
4. Stop the API and reload: the page keeps its heading, says that the progress is unavailable, and offers another try.

## Look into the data

```sql
select sum(a.xp) = p.xp as explained
from platform.season_progress p join platform.xp_award a using (account_id, season_id)
group by p.account_id, p.season_id, p.xp;
```

Every row is `true`.
