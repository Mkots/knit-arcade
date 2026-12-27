# Quickstart: Achievements

Step 6 needs the form for achievements in the CMS, which comes after this feature.

## Automated

```sh
pnpm infra:up && pnpm db:migrate
pnpm test:unit
pnpm test:integration
pnpm test:e2e
pnpm exec specknit scenarios --feature achievements
```

Expected: all suites pass, and every scenario that applies shows a passed test.

## By hand

1. Start the platform with `pnpm dev`, and open `/rewards` as a guest. The achievements of the first set are there with conditions and rewards, without progress.
2. Register, and finish one paid session of a game. Within 10 seconds the result names each new tier with its reward, such as bronze of "Well Travelled", with 100 stitches. An achievement whose games are missing in the catalog is only there after the next start.
3. Open `/wallet`. There is exactly one entry for each tier.
4. Open `/rewards`. "Warming Up" shows "1 of 10 paid games".
5. Open the page of Meteor Rush. Only "Opening Week" is shown, if its window is open.
6. Publish an achievement in the content management with equal thresholds for bronze and silver. The document shows the refusal with the field.
7. Stop the Platform API and load the page of a game again. Only the section says that it is unavailable.
