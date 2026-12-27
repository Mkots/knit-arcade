# Quickstart: Seasons

## Automated

| Command | Expected |
|---|---|
| `pnpm test:unit` | Boundaries and multipliers pass |
| `pnpm test:contract` | Accepted and refused definitions pass |
| `pnpm test:integration` | Definitions, multipliers, the start of the backend, the API, the closing with its interruptions and 10 000 players pass |
| `pnpm test:e2e` | The page passes in `desktop` and `phone` |
| `pnpm spec:trace` | Exit 0 |

## By hand

1. `pnpm infra:up`, `pnpm db:migrate`, then start the applications with `pnpm dev`.
2. Open `/season` as a guest. It shows the present month, its end in local time and in UTC, and the two lists.
3. Sign in. Past seasons are empty, with an explanation.
4. Publish a definition for the present month without a level track in the CMS. Everybody sees its name with the next request.
5. Add a level track to it and publish again. The CMS shows the refusal `level_track_fixed`.

6. `curl -sI` for `/season` without a cookie. The answer has `public, max-age=60` and no `X-Robots-Tag`.

## The first closing in production

On the first of the month at 00:30 UTC, look at the logs of the API for `season finalized`. If it is missing at 01:00 UTC, the error tracking has an alarm that names the condition. Then follow [A season is not closed](../../docs/infrastructure/deployment.md#a-season-is-not-closed) in the runbook.
