# Quickstart: Daily Quests

## Automated

```sh
pnpm infra:up && pnpm db:migrate
pnpm test:unit
pnpm test:integration
pnpm test:e2e
pnpm exec specknit scenarios --feature daily-quests
```

Expected: all suites pass, and every scenario that applies shows a passed test.

## By hand

1. Start the platform with `pnpm dev`, and open `/rewards` as a guest. The section explains quests and offers registration, without example progress.
2. Register and open `/rewards`. The fixed trio is there: 2 sessions, 1000 performance in total, a performance of 500 in one session.
3. Replace the easy quest. A dialog asks first. The new quest is easy, of another kind, and starts at 0. While fewer than two games are offered, there is no other easy quest for a new player, and the dialog says so. The replacement is then no longer offered.
4. Finish paid sessions until a quest is completed. Within 10 seconds the result names it with its reward.
5. Open `/wallet`. There is exactly one entry for the quest.
6. Load the page again. The quests are the same.
7. Look at the lobby. It shows the same quests with their progress, and whether the reward and the refill of today are there.
8. Publish a text without `{target}` in the content management, once it has a form for quests. The document shows the refusal with the field.
