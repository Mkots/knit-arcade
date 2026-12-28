# Quickstart: Platform Quality

Docker and a Chromium are needed. Step 10 needs a release of the feature in production.

| Step | Command | Expected |
|---|---|---|
| 1. Fast checks | `pnpm check` | Exit 0. Properties ran with 200 cases |
| 2. Repeat a failed property | `PROPERTY_SEED=<seed> PROPERTY_PATH=<path> pnpm --filter @knit-arcade/api test:unit` | The same failure. Do not use this report for the gate |
| 3. Small runs of all tools | `pnpm test:quality` | Exit 0 |
| 4. Script budgets | `pnpm build && pnpm quality:scripts` | A line for each page with size and budget. Exit 0 |
| 5. Full simulation | `pnpm quality:simulation` | `reports/quality/simulation.json` with 10 seeds, 22 changed numbers and 3 exploitations. Exit 0 only if every limit is met |
| 6. Full laboratory of pages | `pnpm quality:pages` | `reports/quality/pages.json` with 5 runs for each page and device |
| 7. Full load test | `pnpm quality:load --target <address of the reference environment>` | About 30 minutes, with burst, overload and kill. `reports/quality/load.json` with the verdict `passed`. On a computer without the limits of production: `invalid` |
| 8. Protection of production | `pnpm quality:load --target https://knit-arcade.win` | The program ends with 2, which `pnpm` reports before it ends with 1. The address is named, and no request was sent |
| 9. Evidence for a release | `pnpm quality:evidence --commit <commit>` | A line for each layer. Exit 0 if everything passed that a release needs. The long runs only inform |
| 10. Real visits | `pnpm infra:web-vitals` | A table of page types and devices with number, range and verdict |

Before step 9, load the results of the owner's last run with `gh run download --name quality --dir reports/quality` from the last run of the workflow Nightly.

## By hand

1. In an environment of the infrastructure tests, stop Valkey and deploy the API again. It succeeds, `/health/serving` answers 200 and `/health/ready` 503.
2. Open the lobby, use the navigation once, and switch to another tab. The network panel shows one message to `/api/v1/web-vitals` without a nickname, an address or an identifier.
3. Stop the Platform API and repeat it. The page behaves as before.
