# Quickstart: Tournaments

> The steps by hand were not followed yet, see T075 in [tasks.md](./tasks.md).

## Preparation

```sh
pnpm install
pnpm infra:up
pnpm db:migrate
```

Expected: PostgreSQL and Valkey are healthy, and the migration for tournaments is applied.

## Rules

```sh
pnpm test:unit
```

Expected: `ranking.test.ts`, `prizes.test.ts` and `definition.test.ts` pass. The example of the economy gives 1151, 1050, 1020 and 1000, and 200, 120, 80 and 0.

## With real stores

```sh
pnpm test:integration
```

Expected: the files `tournaments-*.test.ts` pass, with entries, races, closing, prizes, cancelling, the property of SC-002 and the large tournament of SC-003.

## In the browser

```sh
pnpm test:e2e
```

Expected: `tournaments.spec.ts` passes in the projects `desktop` and `phone`.

## By hand

1. Publish a free tournament of one hour in the CMS that starts in two minutes, with Meteor Rush and Memory Grid and an entry of 100. It is shown as scheduled.
2. Enter with three players that have 5 settled paid sessions. Each balance falls by 100, and the pool shows 300.
3. Play at least one attempt with each. The standings show it when they are read 5 seconds later.
4. Wait for the end. Without an interruption of the platform, at most 17 minutes later the places are final, and the balances of the three rise by 150, 90 and 60.
5. Repeat with two players. The tournament is cancelled, and both get 100 back.

## Evidence

```sh
pnpm exec specknit lint
pnpm exec specknit trace --feature tournaments
```

Expected: both exit with 0.
